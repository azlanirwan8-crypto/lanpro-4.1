import type { RequestHandler } from "express";
import { z } from "zod";
import db from "../../src/lib/db";
import type { MasterData } from "../../src/types";
import { kunciJenisIsu } from "../../src/lib/jenisIsu";
import { normalkanPeran } from "../../src/types/roles";
import { identitasWajib } from "../middleware/identitas";
import { masterDataRepository } from "../repositories/master-data.repository";
import { userRepository } from "../repositories/user.repository";
import { isTaskParticipant, validateTimelineBoundaries } from "../services/task.service";
import { planMove } from "../services/issue-move";
import crypto from "crypto";

const id = z.string().trim().min(1).max(128);
export const moveBody = z
  .object({
    id,
    parentId: id.nullable(),
    version: z.number().int().optional(),
    targetId: id.nullable(),
    targetParentId: id.nullable(),
    position: z.enum(["before", "inside", "after", "root"]),
  })
  .strict();

export const listMoveTargets: RequestHandler = async (req, res, next) => {
  try {
    const [data] = await db.query(
      "SELECT id, taskKey, title, parentId FROM Tasks WHERE projectId = ? ORDER BY taskKey, id",
      [req.params.projectId]
    );
    res.json({ status: "success", data });
  } catch (error) {
    next(error);
  }
};

export const moveIssue: RequestHandler = async (req, res, next) => {
  try {
    const userId = identitasWajib(req, res);
    if (!userId) return;
    const projectId = String(req.params.projectId);
    const user = await userRepository.findByIdOrUid(userId);
    if (!user?.id) {
      res.status(403).json({ status: "error", reason: "denied" });
      return;
    }
    const admin = normalkanPeran(user?.role) === "admin";
    const identities = [userId, user?.id, user?.uid, user?.username, user?.email];
    const master = await masterDataRepository.findAll();
    const input = moveBody.parse(req.body);
    const connection = await db.getConnection();
    let open = false;
    try {
      await connection.beginTransaction();
      open = true;
      // Lock in a consistent order before walking ancestors, including rows off the current page.
      const [tasks]: any = await connection.query(
        `SELECT id, parentId, type, orderIndex, version, assigneeId, reporterId,
                sprintId, startDate, endDate
           FROM Tasks WHERE projectId = ?
           ORDER BY orderIndex ASC, createdAt DESC, id ASC FOR UPDATE`,
        [projectId]
      );
      const plan = planMove(
        tasks,
        input,
        (row) => admin || isTaskParticipant(row, identities),
        (type) => kunciJenisIsu(master as MasterData[], type) === "epic"
      );
      if ("error" in plan) {
        res.status(plan.status).json({ status: "error", reason: plan.error });
        return;
      }
      const { source, parentId, orderIndex, shifts, undo } = plan;
      if (parentId !== (source.parentId || null) && parentId) {
        const invalid = await validateTimelineBoundaries(
          connection,
          projectId,
          source.sprintId,
          parentId,
          source.startDate,
          source.endDate
        );
        if (invalid) {
          res.status(400).json({
            status: "error",
            reason: "dates",
            code: invalid.code,
            message: invalid.message,
          });
          return;
        }
      }
      for (let offset = 0; offset < shifts.length; offset += 250) {
        const batch = shifts.slice(offset, offset + 250);
        const values = batch.map(() => "(CAST(? AS varchar),CAST(? AS integer))").join(", ");
        await connection.query(
          "UPDATE Tasks AS t SET orderIndex = v.slot, version = t.version + 1 FROM (VALUES " +
            values +
            ") AS v(ref,slot) WHERE t.id = v.ref AND t.projectId = ?",
          [...batch.flatMap((row) => [row.id, row.orderIndex]), projectId]
        );
      }
      await connection.query(
        "UPDATE Tasks SET parentId = ?, orderIndex = ?, version = version + 1, updatedAt = NOW() WHERE projectId = ? AND id = ?",
        [parentId, orderIndex, projectId, source.id]
      );
      await connection.query(
        `INSERT INTO AuditLogs (id, userId, projectId, actionType, entityName, entityId, oldValues, newValues)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          crypto.randomUUID(),
          user.id,
          projectId,
          "UPDATE",
          "Tasks",
          source.id,
          JSON.stringify({ parentId: source.parentId || null, orderIndex: source.orderIndex }),
          JSON.stringify({ parentId, orderIndex }),
        ]
      );
      await connection.commit();
      open = false;
      req.app
        .get("io")
        ?.to(projectId)
        .emit("project_updated", { type: "tasks_reordered", projectId });
      res.json({ status: "success", data: { undo, parentId } });
    } finally {
      try {
        if (open) await connection.rollback();
      } finally {
        connection.release();
      }
    }
  } catch (error) {
    next(error);
  }
};
