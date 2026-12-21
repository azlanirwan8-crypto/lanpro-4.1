import express from "express";
import crypto from "crypto";
import { authenticateJWT, verifyGlobalAdmin } from "../middleware/auth";
import { createAuditLog } from "../services/audit.service";
import {
  broadcastProjectNotification,
  sendProjectActivityNotification,
  checkUpcomingDueDates,
  createAutomatedNotification,
  createNotification,
} from "../services/notification.service";
import { optimisticLockingConflicts } from "../config/metrics";
import { GoogleGenAI } from "@google/genai";
import xss from "xss";
import { generateContentWithFallback } from "../services/ai.service";
import { checkUserPermissionBackend, isTaskParticipant } from "../services/task.service";
import { jagaProyek } from "../middleware/jagaProyek";
import {
  flowchartIssueReferences,
  meetingIssueReferences,
} from "../controllers/issue-references.controller";
import { identitasWajib } from "../middleware/identitas";
import { validasiBody, validasiQuery } from "../middleware/validate";
import { paginationQuerySchema, taskListQuerySchema } from "../schemas/pagination.schema";
import { respondWithProjectList } from "../lib/listResponse";
import { listSuccessPayload, parsePaginationQuery } from "../lib/pagination";
import {
  createTaskSchema,
  updateTaskSchema,
  reorderTaskIdsSchema,
  addAttachmentSchema,
  createTaskLinkSchema,
} from "../schemas/task.schema";
import { AuthenticatedRequest } from "../types/express";
import { taskRepository } from "../repositories/task.repository";
import { projectRepository } from "../repositories/project.repository";
import { userRepository } from "../repositories/user.repository";
import { qaRepository } from "../repositories/qa.repository";
import { adalahWaterfall } from "../lib/methodology";
import { isLegacyQaBug, resolveQaCompletion } from "../lib/qaCompletion";
import { statusSelesai, tanggalAkhirTransisi } from "../lib/statusSelesai";
import { hitungTenggat } from "../lib/tenggat";
import { cekPindahLingkupSprint } from "../lib/sprintLingkup";
import { sprintRepository } from "../repositories/sprint.repository";
import { masterDataRepository } from "../repositories/master-data.repository";
import { normalkanPeran } from "../../src/types/roles";
import type { IssueListFilterQuery } from "../lib/issueListFilters";
import { kunciPenugasanPemanggil } from "../lib/kunciPenugasanPemanggil";
import { openTaskAttachment } from "../controllers/task-attachment.controller";
import { taskFilterController } from "../controllers/task-filter.controller";

import { listMoveTargets, moveBody, moveIssue } from "../controllers/issue-move.controller";

const router = express.Router();
router.get(
  "/api/projects/:projectId/issue-hierarchy",
  authenticateJWT,
  jagaProyek("list", "R"),
  listMoveTargets
);
router.put(
  "/api/projects/:projectId/issue-hierarchy",
  authenticateJWT,
  jagaProyek("list", "U"),
  validasiBody(moveBody),
  moveIssue
);
const jagaTautKasusQa = jagaProyek("qa", "U");
router.get(
  "/api/projects/:projectId/tasks/:taskId/references/meeting-points",
  jagaProyek("list", "R"),
  jagaProyek("meetingNotes", "R"),
  meetingIssueReferences
);
router.get(
  "/api/projects/:projectId/tasks/:taskId/references/flowcharts",
  jagaProyek("list", "R"),
  jagaProyek("flowchart", "R"),
  jagaProyek("wiki", "R"),
  flowchartIssueReferences
);

const identitasTaskPemanggil = (jwtUser: any, user: any): string[] =>
  Array.from(
    new Set(
      [
        jwtUser?.id,
        jwtUser?.uid,
        jwtUser?.username,
        jwtUser?.email,
        jwtUser?.displayName,
        user?.id,
        user?.uid,
        user?.username,
        user?.email,
        user?.displayName,
        user?.nama_lengkap,
      ]
        .filter(
          (identifier) => identifier !== undefined && identifier !== null && identifier !== ""
        )
        .map(String)
    )
  );

const bolehUbahTask = (task: any, jwtUser: any, user: any): boolean =>
  normalkanPeran(user?.role) === "admin" ||
  isTaskParticipant(task, identitasTaskPemanggil(jwtUser, user));

/**
 * #688 — kunci "tugas siapa ini" untuk menyaring daftar.
 *
 * SENGAJA lebih sempit dari `identitasTaskPemanggil` (#675). Yang di sana boleh
 * (username, displayName, nama_lengkap) dipakai untuk membandingkan relasi
 * penugasan di kolom yang historisnya bisa terisi label. Di sini tidak: kolom
 * `assigneeId`/`assigneeEmail` diisi uid ATAU email
 * (`src/services/taskService.ts:11-21`), dan membandingkannya dengan nama
 * tampilan akan membuat dua orang bernama sama saling memiliki tugas.
 *
 * Identitasnya HANYA dari JWT yang sudah diverifikasi plus baris Users. Nilai
 * query/body tidak pernah dipakai — itu pelajaran #674.
 */
router.get(
  "/api/projects/:projectId/tasks/filter-options",
  jagaProyek("list", "R"),
  validasiQuery(taskListQuerySchema),
  taskFilterController.listFilterOptions
);

router.get(
  "/api/projects/:projectId/tasks",
  jagaProyek("list", "R"),
  validasiQuery(taskListQuerySchema),
  async (req: AuthenticatedRequest, res) => {
    try {
      const { projectId } = req.params;
      const search = req.query.search as string | undefined;
      const rootsOnlyRaw = String(req.query.rootsOnly || "");
      const rootsOnly = rootsOnlyRaw === "1" || rootsOnlyRaw === "true";
      // #688 — "My Tasks". Nilanya hanya menyalakan filter; siapa "saya" diambil
      // dari JWT + baris Users, tidak pernah dari query.
      const mineOnlyRaw = String(req.query.mineOnly || "");
      const mineOnly = mineOnlyRaw === "1" || mineOnlyRaw === "true";
      const pagination = parsePaginationQuery(req.query as Record<string, unknown>);
      const filters = req.query.filters as IssueListFilterQuery | undefined;

      // Issue List: page root + keturunan. Board tanpa page/limit → penuh.
      if (rootsOnly && pagination) {
        const penugasan = mineOnly ? await kunciPenugasanPemanggil(req) : undefined;
        const { items, total } = await taskRepository.findIssueListPage(
          projectId,
          pagination,
          search,
          penugasan,
          filters
        );
        return res.json(listSuccessPayload(items, pagination, total));
      }

      const tasks = await taskRepository.findTasksWithRelations(projectId, null);
      return res.json({ status: "success", data: tasks });
    } catch (error: any) {
      console.error("LOG ANOMALI CRITICAL: GET /api/projects/:projectId/tasks error:", error);
      res.status(500).json({
        status: "error",
        code: "srv.terjadi_kesalahan_internal_server",
        message: "Terjadi kesalahan internal server",
      });
    }
  }
);

router.get(
  "/api/projects/:projectId/team-tasks",
  jagaProyek("list", "R"),
  async (req: any, res) => {
    try {
      const { projectId } = req.params;
      const tasks = await taskRepository.findTasksWithRelations(projectId, null);
      res.json({ status: "success", data: tasks });
    } catch (error: any) {
      console.error("LOG ANOMALI CRITICAL: GET /api/projects/:projectId/team-tasks error:", error);
      res.status(500).json({
        status: "error",
        code: "srv.terjadi_kesalahan_internal_server",
        message: "Terjadi kesalahan internal server",
      });
    }
  }
);

router.post(
  "/api/projects/:projectId/tasks",
  authenticateJWT,
  jagaProyek("list", "C"),
  validasiBody(createTaskSchema),
  (req, res, next) => (req.body.qaOriginCaseId ? jagaTautKasusQa(req, res, next) : next()),
  async (req, res) => {
    try {
      const { projectId } = req.params;
      const {
        title,
        description,
        status,
        type,
        priority,
        assigneeId,
        reporterId,
        sprintId,
        parentId,
        acceptanceCriteria,
        storyPoints,
        projectRisk,
        startDate,
        endDate,
        attachments,
        qaOriginCaseId,
      } = req.body;

      // #674 — identitas dari token saja; `x-user-id` kiriman klien tidak dibaca.
      // Dibaca SEBELUM createTask supaya task tidak lahir dengan reporter "guest".
      const authenticatedUserStr = identitasWajib(req, res);
      if (!authenticatedUserStr) return;

      // #461 — jangan buat tugas langsung ke sprint aktif/selesai
      if (sprintId) {
        const target = await sprintRepository.findById(sprintId);
        const cek = cekPindahLingkupSprint({
          statusLama: null,
          statusBaru: target?.status ?? null,
          sprintIdLama: null,
          sprintIdBaru: sprintId,
          unlockScope: false,
        });
        if (!cek.ok) {
          return res.status(400).json({
            status: "error",
            code: cek.code,
            message: cek.message,
          });
        }
      }

      const {
        id: newId,
        taskKey,
        reporterId: resolvedReporterId,
        reporterObj,
      } = await taskRepository.createTask(projectId, authenticatedUserStr, {
        title,
        description,
        status,
        type,
        priority,
        assigneeId,
        reporterId,
        sprintId,
        parentId,
        acceptanceCriteria,
        storyPoints,
        projectRisk,
        startDate,
        endDate,
        attachments,
        qaOriginCaseId,
      });

      res.json({
        status: "success",
        data: {
          id: newId,
          projectId,
          title,
          description,
          status: status || "To Do",
          type: type || "task",
          priority: priority || "Medium",
          assigneeId: assigneeId || null,
          reporterId: resolvedReporterId,
          reporter: reporterObj,
          sprintId: sprintId || null,
          parentId: parentId || null,
          taskKey,
          key: taskKey,
          startDate: startDate || null,
          endDate: endDate || null,
        },
      });

      // Audit & notifikasi tidak menahan respons create — sub-issue harus tampil cepat (#317).
      void createAuditLog(
        authenticatedUserStr,
        projectId,
        "CREATE",
        "Tasks",
        newId,
        null,
        req.body
      ).catch((err) => console.error("[TASK CREATE] audit log gagal:", err));

      void sendProjectActivityNotification(projectId, authenticatedUserStr, "create_task", {
        taskId: newId,
      }).catch((err) => console.error("Create task notification broadcast failed:", err));
    } catch (error: any) {
      if (error?.isValidationError) {
        return res.status(400).json({
          status: "error",
          code: error.code,
          message: error.message,
        });
      }
      console.error("LOG ANOMALI CRITICAL: POST /api/projects/:projectId/tasks error:", error);
      res.status(500).json({
        status: "error",
        code: "srv.terjadi_kesalahan_internal_server",
        message: "Terjadi kesalahan internal server",
      });
    }
  }
);

/**
 * Saran story point dari AI (Item #292).
 *
 * KENAPA RUTE INI ADA. Sebelumnya panggilan Gemini dilakukan LANGSUNG DARI
 * PERAMBAN di `AppContainer.tsx`, memakai `process.env.GEMINI_API_KEY`. Karena
 * `vite.config.ts` mengganti rujukan itu dengan nilai harfiahnya saat build,
 * kunci API ikut terpanggang ke dalam berkas JavaScript publik — siapa pun
 * yang membuka aplikasi bisa membacanya. Dibuktikan dengan mencari nilai kunci
 * di `dist/assets/*.js` dan menemukannya.
 *
 * Ini satu-satunya pemanggil Gemini di sisi klien; tujuh pemanggil lain sudah
 * benar di sisi server. Rute ini menutup yang terakhir, sehingga blok `define`
 * di `vite.config.ts` bisa dihapus dan kuncinya tidak pernah meninggalkan
 * server.
 *
 * Dijaga `jagaProyek("list", "U")`: menyarankan story point mengubah task,
 * jadi izinnya sama dengan mengubah task — bukan sekadar membaca. Tanpa
 * penjaga, siapa pun yang punya akun bisa menghabiskan kuota Gemini atas nama
 * proyek mana pun (pelajaran #281).
 */
router.post(
  "/api/projects/:projectId/tasks/:taskId/saran-story-point",
  authenticateJWT,
  jagaProyek("list", "U"),
  async (req: AuthenticatedRequest, res) => {
    try {
      const { judul, deskripsi, tipe } = req.body || {};

      if (!judul || typeof judul !== "string") {
        return res.status(400).json({
          status: "error",
          code: "srv.judul_task_wajib",
          message: "Judul task wajib diisi untuk meminta saran.",
        });
      }

      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        return res.status(400).json({
          status: "error",
          code: "srv.kunci_api_gemini_tidak_2",
          message: "Kunci API Gemini tidak dikonfigurasi pada server.",
        });
      }

      const ai = new GoogleGenAI({ apiKey });

      const response = await generateContentWithFallback(ai, {
        model: "gemini-flash-latest",
        contents: `Analisis task berikut dan sarankan story point (Fibonacci: 1, 2, 3, 5, 8, 13).
Judul: ${judul}
Deskripsi: ${deskripsi || "-"}
Tipe: ${tipe || "-"}

Jawab HANYA dengan satu objek JSON: {"points": number, "reasoning": "string"}`,
        config: { responseMimeType: "application/json" },
      });

      let hasil: any = {};
      try {
        hasil = JSON.parse(response.text || "{}");
      } catch {
        // Model kadang membalas dengan teks di luar JSON. Dianggap gagal
        // dengan pesan yang jelas, BUKAN dilempar sebagai galat 500 -- ini
        // kegagalan yang diharapkan, bukan kerusakan server.
        hasil = {};
      }

      if (typeof hasil.points !== "number") {
        return res.status(422).json({
          status: "error",
          code: "srv.balasan_ai_tidak_valid",
          message: "Balasan AI tidak dapat dibaca. Silakan coba lagi.",
        });
      }

      return res.json({
        status: "success",
        data: { points: hasil.points, reasoning: String(hasil.reasoning || "") },
      });
    } catch (error: any) {
      console.error("LOG ANOMALI: saran story point gagal:", error?.message);
      return res.status(500).json({
        status: "error",
        code: "srv.terjadi_kesalahan_internal_server_2",
        message: "Terjadi kesalahan internal server.",
      });
    }
  }
);

router.put(
  "/api/projects/:projectId/tasks/reorder",
  authenticateJWT,
  jagaProyek("list", "U"),
  validasiBody(reorderTaskIdsSchema),
  async (req, res) => {
    try {
      const { projectId } = req.params;
      const { orderedIds } = req.body;

      // #684 — `orderedIds` adalah daftar kiriman klien dan dulu seluruhnya
      // ditulis ke `orderIndex`, jadi anggota biasa bisa menggeser urutan task
      // milik orang lain (dan melihat urutan orang lain lewat selisihnya).
      // Yang boleh bergeser hanya task milik pemanggil: sisanya disaring keluar
      // sebelum sampai ke transaksi, sehingga slot yang mereka tempati tidak
      // pernah disentuh. Admin sistem tetap boleh semuanya.
      const userId = identitasWajib(req, res);
      if (!userId) return;

      const user = await userRepository.findByIdOrUid(userId);
      const isAdminSistem = normalkanPeran(user?.role) === "admin";

      const diminta = Array.from(new Set((orderedIds as unknown[]).map(String)));
      let bolehDigeser = diminta;
      if (!isAdminSistem) {
        const baris = await taskRepository.findTasksByIds(diminta, projectId);
        const identitas = identitasTaskPemanggil((req as any).user, user);
        const milikPemanggil = new Set(
          baris
            .filter((task: any) => isTaskParticipant(task, identitas))
            .map((task: { id: string }) => task.id)
        );
        bolehDigeser = diminta.filter((id) => milikPemanggil.has(id));
        if (bolehDigeser.length === 0) {
          return res.status(403).json({
            status: "error",
            code: "srv.akses_ditolak",
            message: "Akses ditolak",
          });
        }
      }

      await taskRepository.reorderTasks(projectId, bolehDigeser);

      const io = req.app.get("io");
      if (io) {
        io.to(projectId).emit("project_updated", { type: "tasks_reordered", projectId });
      }
      res.json({
        status: "success",
        code: "srv.tasks_reordered_successfully",
        message: "Tasks reordered successfully",
      });
    } catch (error: any) {
      console.error("Reorder tasks error:", error);
      res.status(500).json({
        status: "error",
        code: "srv.terjadi_kesalahan_internal_server",
        message: "Terjadi kesalahan internal server",
      });
    }
  }
);

router.put(
  "/api/projects/:projectId/tasks/:id",
  authenticateJWT,
  jagaProyek("list", "U"),
  validasiBody(updateTaskSchema),
  async (req, res) => {
    try {
      const { id, projectId } = req.params;
      const {
        status,
        type,
        priority,
        assigneeId,
        reporterId,
        sprintId,
        parentId,
        dueDate,
        storyPoints,
        startDate,
        endDate,
        estimatedHours,
        loggedHours,
        acceptanceCriteria,
        expectedAcceptanceCriteria,
        version,
        isBlocked,
        // Item #139 — lima field ini punya dropdown di Daftar Isu tetapi tidak
        // pernah ikut di-destructure, sehingga nilainya berhenti di sini tanpa
        // satu pun pesan galat.
        resolution,
        release,
        milestoneId,
        category,
        environment,
        projectRisk,
        unlockScope,
      } = req.body;
      const title = req.body.title !== undefined ? xss(req.body.title || "") : undefined;
      const description =
        req.body.description !== undefined ? xss(req.body.description || "") : undefined;
      const userId = (req as any).user?.id || (req as any).user?.uid;
      if (!userId) {
        return res.status(401).json({
          status: "error",
          code: "srv.akses_ditolak",
          message: "Akses ditolak",
        });
      }

      const oldTask = await taskRepository.findTaskWithProjectCategory(id, projectId);
      if (!oldTask) {
        return res.status(404).json({
          status: "error",
          code: "srv.tugas_tidak_ditemukan",
          message: "Tugas tidak ditemukan.",
        });
      }

      const user = await userRepository.findByIdOrUid(userId);
      const userRole = normalkanPeran(user?.role || "viewer");
      const userPerms = user?.permissions || null;

      const actorIdentifiers = identitasTaskPemanggil((req as any).user, user);
      const isDirectReporter = actorIdentifiers.includes(String(oldTask.reporterId ?? ""));
      const isWorkspaceAdmin = userRole === "admin";
      const isAdmin = isWorkspaceAdmin;

      // #482 — ganti Reporter hanya Administrator sistem (Users.role)
      if (
        reporterId !== undefined &&
        String(reporterId ?? "") !== String(oldTask.reporterId ?? "")
      ) {
        if (!isAdmin) {
          return res.status(403).json({
            status: "error",
            code: "srv.reporter_hanya_admin",
            message: "Hanya Administrator yang boleh mengubah Reporter.",
          });
        }
      }

      if (
        assigneeId !== undefined &&
        String(assigneeId ?? "") !== String(oldTask.assigneeId ?? "") &&
        !isDirectReporter &&
        !isAdmin
      ) {
        return res.status(403).json({
          status: "error",
          code: "srv.akses_ditolak",
          message: "Akses ditolak",
        });
      }

      const hasRolePermission = checkUserPermissionBackend(userRole, userPerms, "update");
      if (!hasRolePermission) {
        return res.status(403).json({
          status: "error",
          code: "srv.role_anda_tidak_memiliki",
          message: "Role Anda tidak memiliki akses untuk tindakan ini",
        });
      }

      if (sprintId !== undefined) {
        const isAuthorizedSprint = isDirectReporter || isAdmin;
        if (!isAuthorizedSprint) {
          return res.status(403).json({
            status: "error",
            code: "srv.akses_ditolak_anda_tidak_2",
            message: "Akses ditolak: Anda tidak memiliki wewenang untuk memindahkan task ini.",
          });
        }

        // #461 — penguncian lingkup sprint aktif/selesai
        let statusLama: string | null = null;
        let statusBaru: string | null = null;
        if (oldTask.sprintId) {
          const sprintLama = await sprintRepository.findById(oldTask.sprintId);
          statusLama = sprintLama?.status ?? null;
        }
        if (sprintId) {
          const sprintBaru = await sprintRepository.findById(sprintId);
          statusBaru = sprintBaru?.status ?? null;
        }
        const cek = cekPindahLingkupSprint({
          statusLama,
          statusBaru,
          sprintIdLama: oldTask.sprintId,
          sprintIdBaru: sprintId,
          unlockScope: unlockScope === true,
        });
        if (!cek.ok) {
          return res.status(400).json({
            status: "error",
            code: cek.code,
            message: cek.message,
          });
        }
      } else {
        const isAuthorizedGeneral = isTaskParticipant(oldTask, actorIdentifiers) || isAdmin;
        if (!isAuthorizedGeneral) {
          return res.status(403).json({
            status: "error",
            code: "srv.hanya_reporter_pembuat_task",
            message:
              "Hanya Reporter pembuat task ini, Assignee, atau Admin/Manager yang diizinkan melakukan perubahan",
          });
        }
      }

      const isDateOrRelUpdated =
        parentId !== undefined ||
        sprintId !== undefined ||
        startDate !== undefined ||
        endDate !== undefined ||
        dueDate !== undefined;
      const effectiveParentId = parentId !== undefined ? parentId : oldTask?.parentId;
      const effectiveSprintId = sprintId !== undefined ? sprintId : oldTask?.sprintId;
      const effectiveStartDate = startDate !== undefined ? startDate : oldTask?.startDate;
      const effectiveEndDate =
        endDate !== undefined ? endDate : dueDate !== undefined ? dueDate : oldTask?.endDate;

      if (isDateOrRelUpdated) {
        const validationError = await taskRepository.validateTimeline(
          projectId,
          effectiveSprintId,
          effectiveParentId,
          effectiveStartDate,
          effectiveEndDate
        );
        if (validationError) {
          return res.status(400).json({
            status: "error",
            code: validationError.code,
            message: validationError.message,
          });
        }
      }

      const isWaterfall = adalahWaterfall(oldTask.projectCategory);

      if (version !== undefined && oldTask.version !== version) {
        optimisticLockingConflicts.inc();
        await createAuditLog(
          userId as string,
          projectId,
          "UPDATE",
          "Tasks",
          id,
          { version: oldTask.version },
          { version: version, status: "409 CONFLICT" }
        );
        return res.status(409).json({
          status: "error",
          code: "srv.konflik_versi_tugas_silakan",
          message: "Konflik versi tugas. Silakan refresh.",
        });
      }

      if (
        acceptanceCriteria !== undefined &&
        expectedAcceptanceCriteria !== undefined &&
        (oldTask.acceptanceCriteria ?? "") !== expectedAcceptanceCriteria
      ) {
        return res.status(409).json({
          status: "error",
          code: "srv.acceptance_criteria_conflict",
          message: "Kriteria penerimaan telah berubah. Muat ulang isu sebelum menyimpan.",
        });
      }

      const masterStatus = await masterDataRepository.findAll();
      const taskKey = oldTask.taskKey || oldTask.key || id;
      const legacyQaBug = !oldTask.qaOriginCaseId && isLegacyQaBug(oldTask.description);
      const relatedCases =
        status && (oldTask.qaOriginCaseId || legacyQaBug)
          ? await qaRepository.findLinkedTestCasesByBug(taskKey, id, projectId)
          : [];
      const originCases = oldTask.qaOriginCaseId
        ? relatedCases.filter((test) => test.id === oldTask.qaOriginCaseId)
        : relatedCases;
      const completion = resolveQaCompletion(
        status,
        oldTask.status,
        Boolean(oldTask.qaOriginCaseId || (legacyQaBug && originCases.length)),
        originCases,
        masterStatus
      );
      if (completion.error) {
        const errors = {
          missingTest: ["srv.qa_origin_case_unavailable", "Test case QA asal tidak tersedia."],
          notPassed: ["srv.qa_retest_not_passed", "Tutup isu setelah retest QA berstatus Passed."],
          missingStatus: [
            "srv.qa_retest_status_unavailable",
            "Status Ready for Retest belum tersedia di Data Master.",
          ],
        };
        const [code, message] = errors[completion.error];
        return res.status(400).json({ status: "error", code, message });
      }
      const effectiveStatus = completion.status;
      const menujuTerminal =
        !!effectiveStatus &&
        statusSelesai(effectiveStatus, masterStatus) &&
        !statusSelesai(oldTask.status, masterStatus);

      if (isWaterfall && menujuTerminal) {
        const deps = await taskRepository.getLinkedDependencies(id);
        const unfinishedDeps = deps.filter((d: any) => !statusSelesai(d.status, masterStatus));

        if (unfinishedDeps.length > 0) {
          await createAuditLog(
            userId as string,
            projectId,
            "UPDATE",
            "Tasks",
            id,
            { status: oldTask.status },
            { status: status, constraintFailure: "WATERFALL_PHASE_GATE_VIOLATION" }
          );

          return res.status(403).json({
            status: "error",
            code: "srv.phase_gate_constraint_anda",
            message:
              "Phase Gate Constraint: Anda tidak dapat menyelesaikan tugas Tahap ini. Terdapat dependensi prasyarat yang belum mencapai 100% ('Done').",
          });
        }
      }

      if (menujuTerminal) {
        const subtasks = await taskRepository.getUnfinishedSubtasks(id);
        if (subtasks.length > 0) {
          const unfinishedKeys = subtasks.map((s: any) => s.taskKey || s.title || s.id).join(", ");
          await createAuditLog(
            userId as string,
            projectId,
            "UPDATE",
            "Tasks",
            id,
            { status: oldTask.status },
            { status: status, constraintFailure: "SUBTASK_INTEGRITY_VIOLATION" }
          );

          return res.status(400).json({
            status: "error",
            message: `Integritas Hirarki: Tidak dapat menyelesaikan tugas utama ini karena masih memiliki sub-task yang belum selesai (${unfinishedKeys}). Silakan selesaikan semua sub-task terlebih dahulu.`,
          });
        }
      }

      const endDateToSave =
        tanggalAkhirTransisi(oldTask.status, effectiveStatus, masterStatus) ?? endDate;

      const updates: { field: string; val: any }[] = [];
      const changedFields: any = {};
      const newValues: any = {};

      const checkUpdate = (field: string, val: any) => {
        if (val !== undefined && val !== oldTask[field]) {
          updates.push({ field, val });
          changedFields[field] = val;
          newValues[field] = val;
        }
      };

      checkUpdate("title", title);
      checkUpdate("description", description);
      checkUpdate("status", effectiveStatus);
      checkUpdate("type", type);
      checkUpdate("priority", priority);
      checkUpdate("assigneeId", assigneeId);
      checkUpdate("reporterId", reporterId);
      checkUpdate("sprintId", sprintId);
      checkUpdate("parentId", parentId);
      checkUpdate("dueDate", dueDate);
      checkUpdate("storyPoints", storyPoints);
      checkUpdate("startDate", startDate);
      checkUpdate("endDate", endDateToSave);
      checkUpdate("estimatedHours", estimatedHours);
      checkUpdate("loggedHours", loggedHours);
      checkUpdate("acceptanceCriteria", acceptanceCriteria);
      checkUpdate("resolution", resolution);
      checkUpdate("release", release);
      checkUpdate("milestoneId", milestoneId);
      checkUpdate("category", category);
      checkUpdate("environment", environment);
      checkUpdate("projectRisk", projectRisk);

      if (isBlocked !== undefined) {
        const oldBlockedVal = oldTask.isBlocked === true || oldTask.isBlocked === 1;
        const newBlockedVal = !!isBlocked;
        if (newBlockedVal !== oldBlockedVal) {
          updates.push({ field: "isBlocked", val: newBlockedVal });
          changedFields.isBlocked = newBlockedVal;
          newValues.isBlocked = newBlockedVal;
        }
      }

      if (updates.length > 0) {
        const updated = await taskRepository.updateTaskWithVersionLock(
          id,
          projectId,
          updates,
          version ??
            (effectiveStatus !== undefined || acceptanceCriteria !== undefined
              ? oldTask.version
              : undefined),
          completion.qaAction && effectiveStatus
            ? {
                mode: completion.qaAction,
                caseIds: originCases.map((test) => test.id),
                taskKey,
                userId: String(userId),
                updaterName: user?.displayName || user?.username || "Developer",
                status: effectiveStatus,
              }
            : undefined
        );
        if (!updated) {
          optimisticLockingConflicts.inc();
          return res.status(409).json({
            status: "error",
            code: "srv.gagal_memperbarui_data_mungkin",
            message: "Gagal memperbarui: Data mungkin sudah berubah. Silakan coba lagi.",
          });
        }

        await createAuditLog(
          userId as string,
          projectId,
          "UPDATE",
          "Tasks",
          id,
          oldTask,
          newValues
        );

        const io = req.app.get("io");
        if (io) {
          io.to(projectId).emit("task_updated", {
            taskId: id,
            projectId,
            changes: changedFields,
            updatedBy: userId,
          });

          if (changedFields.status) {
            io.to(projectId).emit("TASK_MOVE", {
              taskId: id,
              oldStatus: oldTask.status,
              newStatus: changedFields.status,
              updatedBy: userId,
            });
          }
        }

        const isNowBlockedStatus =
          changedFields.status &&
          changedFields.status.toLowerCase() === "blocked" &&
          (!oldTask.status || oldTask.status.toLowerCase() !== "blocked");
        const isNowBlockedFlag =
          changedFields.isBlocked !== undefined &&
          changedFields.isBlocked === true &&
          (!oldTask.isBlocked || oldTask.isBlocked === false);

        if (isNowBlockedStatus || isNowBlockedFlag) {
          const recipientId =
            changedFields.assigneeId !== undefined ? changedFields.assigneeId : oldTask.assigneeId;
          if (recipientId) {
            const updater = await userRepository.findByIdOrUid(userId);
            const updaterName = updater
              ? updater.displayName || updater.username
              : "Seorang pengguna";
            const taskKey = oldTask.taskKey || oldTask.key || id;
            const taskTitle = oldTask.title || "Tugas";

            const notifTitle = "⚠️ Tugas Terblokir (Blocked)";
            const notifMessage = `Tugas "${taskTitle}" (${taskKey}) telah ditandai sebagai Terblokir (Blocked) oleh ${updaterName}.`;
            await createAutomatedNotification(
              recipientId,
              userId,
              notifTitle,
              notifMessage,
              "blocked",
              id
            );
          }
        }

        if (completion.qaAction === "retest" && changedFields.status) {
          const updater = await userRepository.findByIdOrUid(userId);
          const updaterName = updater ? updater.displayName || updater.username : "Developer";

          for (const tc of originCases) {
            const reporterUserId = oldTask.reporterId || tc.activeTesterId || userId;
            if (reporterUserId) {
              const notifTitle = "🔄 Test Case Ready for Retest";
              const notifMsg = `Issue #${taskKey} (${oldTask.title || "Bug"}) telah [${changedFields.status}] oleh ${updaterName}. Test Case "${tc.judul || tc.title}" kini siap diuji ulang (Retest).`;
              await createAutomatedNotification(
                reporterUserId,
                userId as string,
                notifTitle,
                notifMsg,
                "bug_retest",
                tc.id
              ).catch((error) => console.error("QA retest notification failed:", error));
            }

            if (io) {
              io.to(projectId).emit("QA_TESTCASE_UPDATED", {
                testCaseId: tc.id,
                projectId,
                status: "Retest",
                linkedBugKey: taskKey,
              });
            }
          }
        }

        const ioInstance = req.app.get("io");
        const notificationPromises = [];

        if (changedFields.status) {
          notificationPromises.push(
            createNotification(ioInstance, projectId, id, userId as string, "update_task", {
              field: "status",
              oldValue: oldTask.status,
              newValue: changedFields.status,
            }).catch((err) => console.error("Update status notification failed:", err))
          );
        }
        // #341 — jangan else-if: status + assignee dalam satu PUT harus keduanya notifikasi
        if (changedFields.assigneeId !== undefined) {
          notificationPromises.push(
            createNotification(ioInstance, projectId, id, userId as string, "update_task", {
              field: "assigneeId",
              oldValue: oldTask.assigneeId,
              newValue: changedFields.assigneeId,
            }).catch((err) => console.error("Update assignee notification failed:", err))
          );
        }
        if (changedFields.description !== undefined) {
          notificationPromises.push(
            createNotification(ioInstance, projectId, id, userId as string, "update_task", {
              field: "deskripsi",
              newValue: "Deskripsi diperbarui",
            }).catch((err) => console.error("Update description notification failed:", err))
          );
        }
        if (changedFields.acceptanceCriteria !== undefined) {
          notificationPromises.push(
            createNotification(ioInstance, projectId, id, userId as string, "update_task", {
              field: "acceptanceCriteria",
              newValue: "Acceptance Criteria diperbarui",
            }).catch((err) => console.error("Update AC notification failed:", err))
          );
        }

        if (notificationPromises.length > 0) {
          await Promise.allSettled(notificationPromises);
        }

        if (changedFields.dueDate) {
          setImmediate(() => checkUpcomingDueDates());
        }
      }

      res.json({ status: "success", data: { id, ...changedFields } });
    } catch (error: any) {
      console.error("LOG ANOMALI CRITICAL: PUT /api/projects/:projectId/tasks/:id error:", error);
      res.status(500).json({
        status: "error",
        code: "srv.terjadi_kesalahan_internal_server",
        message: "Terjadi kesalahan internal server",
      });
    }
  }
);

router.get(
  "/api/projects/:projectId/tasks/:id/attachments/:attachmentId/open",
  authenticateJWT,
  jagaProyek("list", "R"),
  openTaskAttachment
);

router.post(
  "/api/projects/:projectId/tasks/:id/attachments",
  authenticateJWT,
  jagaProyek("list", "U"),
  validasiBody(addAttachmentSchema),
  async (req: AuthenticatedRequest, res) => {
    try {
      const { id, projectId } = req.params;
      const userId = req.user?.id || req.user?.uid;
      if (!userId) {
        return res.status(401).json({
          status: "error",
          code: "srv.akses_ditolak",
          message: "Akses ditolak",
        });
      }
      const user = userId ? await userRepository.findByIdOrUid(String(userId)) : null;
      const uploadedByName =
        user?.displayName || user?.nama_lengkap || user?.username || req.user?.name || "User";

      const task = await taskRepository.findTaskWithProjectCategory(id, projectId);
      if (!task) {
        return res.status(404).json({
          status: "error",
          code: "srv.tugas_tidak_ditemukan",
          message: "Tugas tidak ditemukan.",
        });
      }
      if (!user || !bolehUbahTask(task, req.user, user)) {
        return res.status(403).json({
          status: "error",
          code: "srv.akses_ditolak",
          message: "Akses ditolak",
        });
      }
      const userRole = normalkanPeran(user.role);
      if (
        userRole !== "admin" &&
        !checkUserPermissionBackend(userRole, user.permissions, "update")
      ) {
        return res.status(403).json({
          status: "error",
          code: "srv.role_anda_tidak_memiliki",
          message: "Role Anda tidak memiliki akses untuk tindakan ini",
        });
      }

      const { filename, name, originalName, mimetype, type, size, url } = req.body;
      const attachmentId = crypto.randomUUID();

      const created = await taskRepository.addAttachment({
        id: attachmentId,
        taskId: id,
        filename,
        name,
        originalName: originalName || name || filename,
        mimetype: mimetype || "application/octet-stream",
        type: type || "file",
        size: Number(size || 0),
        url,
        uploadedByName,
        uploadedByUserId: userId ? String(userId) : undefined,
      });

      await createAuditLog(
        userId as string,
        projectId,
        "UPDATE",
        "Tasks",
        id,
        { action: "add_attachment", name },
        null
      );

      return res.status(201).json({
        status: "success",
        data: created,
      });
    } catch (error: any) {
      console.error("POST /api/projects/:projectId/tasks/:id/attachments error:", error);
      return res.status(500).json({
        status: "error",
        code: "srv.terjadi_kesalahan_internal_server",
        message: "Terjadi kesalahan internal server",
      });
    }
  }
);

router.delete(
  "/api/projects/:projectId/tasks/:id/attachments/:attachmentId",
  authenticateJWT,
  jagaProyek("list", "D"),
  async (req: AuthenticatedRequest, res) => {
    try {
      const { id, projectId, attachmentId } = req.params;
      const userId = req.user?.id || req.user?.uid;
      if (!userId) {
        return res.status(401).json({
          status: "error",
          code: "srv.akses_ditolak",
          message: "Akses ditolak",
        });
      }

      const task = await taskRepository.findTaskWithProjectCategory(id, projectId);
      if (!task) {
        return res.status(404).json({
          status: "error",
          code: "srv.tugas_tidak_ditemukan",
          message: "Tugas tidak ditemukan.",
        });
      }

      const user = await userRepository.findByIdOrUid(String(userId));
      if (!user || !bolehUbahTask(task, req.user, user)) {
        return res.status(403).json({
          status: "error",
          code: "srv.akses_ditolak",
          message: "Akses ditolak",
        });
      }
      const userRole = normalkanPeran(user.role);
      if (
        userRole !== "admin" &&
        !checkUserPermissionBackend(userRole, user.permissions, "delete")
      ) {
        return res.status(403).json({
          status: "error",
          code: "srv.role_anda_tidak_memiliki",
          message: "Role Anda tidak memiliki akses untuk tindakan ini",
        });
      }

      const deleted = await taskRepository.deleteAttachment(attachmentId, id);
      if (!deleted) {
        return res.status(404).json({
          status: "error",
          code: "srv.lampiran_tidak_ditemukan",
          message: "Lampiran tidak ditemukan.",
        });
      }

      await createAuditLog(
        userId as string,
        projectId,
        "UPDATE",
        "Tasks",
        id,
        { action: "delete_attachment", attachmentId },
        null
      );

      return res.json({
        status: "success",
        message: "Lampiran berhasil dihapus.",
      });
    } catch (error: any) {
      console.error(
        "DELETE /api/projects/:projectId/tasks/:id/attachments/:attachmentId error:",
        error
      );
      return res.status(500).json({
        status: "error",
        code: "srv.terjadi_kesalahan_internal_server",
        message: "Terjadi kesalahan internal server",
      });
    }
  }
);

router.delete(
  "/api/projects/:projectId/tasks/:id",
  authenticateJWT,
  jagaProyek("list", "D"),
  async (req, res) => {
    try {
      const { id, projectId } = req.params;
      const userId = (req as any).user?.id || (req as any).user?.uid;
      if (!userId) {
        return res.status(401).json({
          status: "error",
          code: "srv.akses_ditolak",
          message: "Akses ditolak",
        });
      }

      const task = await taskRepository.findTaskOwnership(id, projectId);
      if (!task) {
        return res
          .status(404)
          .json({ status: "error", code: "srv.task_not_found", message: "Task not found" });
      }

      const user = await userRepository.findByIdOrUid(userId);
      const userRole = normalkanPeran(user?.role || "viewer");
      const userPerms = user?.permissions || null;

      const isWorkspaceAdmin = userRole === "admin";
      if (
        !isWorkspaceAdmin &&
        !isTaskParticipant(task, identitasTaskPemanggil((req as any).user, user))
      ) {
        return res.status(403).json({
          status: "error",
          code: "srv.akses_ditolak",
          message: "Akses ditolak",
        });
      }
      // #483 — Administrator sistem full akses; non-admin wajib checklist list.delete
      // (bukan jalur project lead / reporter yang mengabaikan Users.permissions).
      if (!isWorkspaceAdmin) {
        const hasRolePermission = checkUserPermissionBackend(userRole, userPerms, "delete");
        if (!hasRolePermission) {
          return res.status(403).json({
            status: "error",
            code: "srv.role_anda_tidak_memiliki",
            message: "Role Anda tidak memiliki akses untuk tindakan ini",
          });
        }
      }

      await createAuditLog(userId as string, projectId, "DELETE", "Tasks", id, null, null);
      await taskRepository.deleteTaskCascade(id, projectId);

      res.json({ status: "success", code: "srv.task_deleted", message: "Task deleted" });
    } catch (error: any) {
      console.error(
        "LOG ANOMALI CRITICAL: DELETE /api/projects/:projectId/tasks/:id error:",
        error
      );
      res.status(500).json({
        status: "error",
        code: "srv.terjadi_kesalahan_internal_server",
        message: "Terjadi kesalahan internal server",
      });
    }
  }
);

router.post(
  "/api/projects/:projectId/tasks/bulk-delete",
  authenticateJWT,
  jagaProyek("list", "D"),
  async (req, res) => {
    try {
      const { projectId } = req.params;
      let taskIds = req.body?.taskIds;
      if (typeof taskIds === "string") {
        try {
          taskIds = JSON.parse(taskIds);
        } catch (e) {}
      }
      const userId = (req as any).user?.id || (req as any).user?.uid;
      if (!userId) {
        return res.status(401).json({
          status: "error",
          code: "srv.akses_ditolak",
          message: "Akses ditolak",
        });
      }

      if (!Array.isArray(taskIds) || taskIds.length === 0) {
        return res.status(400).json({
          status: "error",
          code: "srv.taskids_must_be_a",
          message: "taskIds must be a non-empty array",
        });
      }

      const user = await userRepository.findByIdOrUid(userId);
      const userRole = normalkanPeran(user?.role || "viewer");
      const userPerms = user?.permissions || null;
      const isWorkspaceAdmin = userRole === "admin";

      // #483 — selaras delete satuan: admin sistem full; non-admin wajib checklist
      if (!isWorkspaceAdmin) {
        const hasRolePermission = checkUserPermissionBackend(userRole, userPerms, "delete");
        if (!hasRolePermission) {
          return res.status(403).json({
            status: "error",
            code: "srv.role_anda_tidak_memiliki",
            message: "Role Anda tidak memiliki akses untuk tindakan ini",
          });
        }
      }

      const requestedTaskIds = Array.from(new Set(taskIds.map(String)));
      const taskRows = await taskRepository.findTasksByIds(requestedTaskIds, projectId);
      const deletableTaskIds = taskRows.map((t: { id: string }) => t.id);

      const containsUnauthorizedTask =
        !isWorkspaceAdmin &&
        taskRows.some(
          (task: any) => !isTaskParticipant(task, identitasTaskPemanggil((req as any).user, user))
        );
      if (
        deletableTaskIds.length === 0 ||
        taskRows.length !== requestedTaskIds.length ||
        containsUnauthorizedTask
      ) {
        return res.status(403).json({
          status: "error",
          code: "srv.akses_ditolak",
          message: "Akses ditolak",
        });
      }

      await taskRepository.deleteTasksByIds(deletableTaskIds, projectId);

      for (const deletedId of deletableTaskIds) {
        await createAuditLog(userId as string, projectId, "DELETE", "Tasks", deletedId, null, null);
      }

      res.json({
        status: "success",
        message: `Successfully deleted ${deletableTaskIds.length} tasks`,
        deletedIds: deletableTaskIds,
      });
    } catch (error: any) {
      console.error(
        "LOG ANOMALI CRITICAL: POST /api/projects/:projectId/tasks/bulk-delete error:",
        error
      );
      res.status(500).json({
        status: "error",
        code: "srv.terjadi_kesalahan_internal_server",
        message: "Terjadi kesalahan internal server",
      });
    }
  }
);

// Comments API
router.get(
  "/api/projects/:projectId/tasks/:taskId/comments",
  jagaProyek("list", "R"),
  async (req, res) => {
    try {
      const { projectId, taskId } = req.params;
      // #675 — `:taskId` tidak pernah diuji terhadap `:projectId`, sehingga
      // komentar task di proyek lain bisa dibaca memakai proyek yang kita ikuti.
      const task = await taskRepository.findTaskOwnership(taskId, projectId);
      if (!task) {
        return res.status(404).json({
          status: "error",
          code: "srv.tugas_tidak_ditemukan",
          message: "Tugas tidak ditemukan.",
        });
      }
      const rows = await taskRepository.findCommentsByTaskId(taskId);
      res.json({ status: "success", data: rows });
    } catch (error: any) {
      console.error(
        "LOG ANOMALI CRITICAL: GET /api/projects/:projectId/tasks/:taskId/comments error:",
        error
      );
      res.status(500).json({
        status: "error",
        code: "srv.terjadi_kesalahan_internal_server",
        message: "Terjadi kesalahan internal server",
      });
    }
  }
);

router.post(
  "/api/projects/:projectId/tasks/:taskId/comments",
  jagaProyek("list", "C"),
  async (req, res) => {
    try {
      const { projectId, taskId } = req.params;
      // #675 — komentar hanya boleh ditulis pada task di proyek URL.
      const task = await taskRepository.findTaskOwnership(taskId, projectId);
      if (!task) {
        return res.status(404).json({
          status: "error",
          code: "srv.tugas_tidak_ditemukan",
          message: "Tugas tidak ditemukan.",
        });
      }
      const rawContent = req.body.text ?? req.body.content ?? "";
      const content =
        typeof rawContent === "string" ? rawContent.trim() : String(rawContent || "").trim();
      if (!content) {
        return res.status(400).json({ status: "fail", message: "Comment text is required" });
      }

      const { parentId } = req.body;
      // #674 — `authorId` dari body diabaikan: kolom `Comments.userId` menentukan
      // siapa yang boleh mengubah/menghapus komentarnya nanti.
      const effectiveAuthorId = identitasWajib(req, res);
      if (!effectiveAuthorId) return;

      const newId = crypto.randomUUID();
      await taskRepository.createComment({
        id: newId,
        taskId,
        userId: effectiveAuthorId,
        content,
        parentId: parentId || null,
      });

      sendProjectActivityNotification(projectId, effectiveAuthorId, "comment_task", {
        taskId,
        commentContent: content,
      }).catch((err) => console.error("Comment notification broadcast failed:", err));

      res.json({
        status: "success",
        data: {
          id: newId,
          taskId,
          content,
          text: content,
          authorId: effectiveAuthorId,
          parentId: parentId || null,
        },
      });
    } catch (error: any) {
      console.error(
        "LOG ANOMALI CRITICAL: POST /api/projects/:projectId/tasks/:taskId/comments error:",
        error
      );
      res.status(500).json({
        status: "error",
        code: "srv.terjadi_kesalahan_internal_server",
        message: "Terjadi kesalahan internal server",
      });
    }
  }
);

// ActivityLogs API
router.get(
  "/api/projects/:projectId/activity",
  jagaProyek("list", "R"),
  validasiQuery(paginationQuerySchema),
  async (req, res) => {
    try {
      const { projectId } = req.params;
      await respondWithProjectList(
        res,
        req.query as Record<string, unknown>,
        () => taskRepository.findActivityLogs(projectId),
        (pagination) => taskRepository.findActivityLogsPaged(projectId, pagination)
      );
    } catch (error: any) {
      console.error("LOG ANOMALI CRITICAL: GET /api/projects/:projectId/activity error:", error);
      res.status(500).json({
        status: "error",
        code: "srv.terjadi_kesalahan_internal_server",
        message: "Terjadi kesalahan internal server",
      });
    }
  }
);

router.post("/api/projects/:projectId/activity", jagaProyek("list", "U"), async (req, res) => {
  try {
    const { projectId } = req.params;
    const { action, details, userId, taskId } = req.body;
    const newId = crypto.randomUUID();

    await taskRepository.createActivityLog({
      id: newId,
      projectId,
      userId: userId || null,
      action,
      details: details || "",
      taskId: taskId || null,
    });

    const notificationTitle = `Aktivitas Proyek: ${action}`;
    const notificationMessage = details || `Terdapat aktivitas "${action}" pada proyek ini.`;

    broadcastProjectNotification(
      projectId,
      userId || null,
      notificationTitle,
      notificationMessage,
      "project_activity",
      newId
    ).catch((err) => console.error("Async broadcast error:", err));

    res.json({ status: "success", data: { id: newId } });
  } catch (error: any) {
    console.error("LOG ANOMALI CRITICAL: POST /api/projects/:projectId/activity error:", error);
    res.status(500).json({
      status: "error",
      code: "srv.terjadi_kesalahan_internal_server",
      message: "Terjadi kesalahan internal server",
    });
  }
});

// Task Links API
router.post(
  "/api/projects/:projectId/tasks/:taskId/links",
  authenticateJWT,
  jagaProyek("list", "C"),
  validasiBody(createTaskLinkSchema),
  async (req: AuthenticatedRequest, res) => {
    try {
      const { projectId, taskId } = req.params;
      const { targetTaskId, relationType } = req.body;

      const userId = req.user?.id || req.user?.uid;
      if (!userId) {
        return res.status(401).json({
          status: "error",
          code: "srv.akses_ditolak",
          message: "Akses ditolak",
        });
      }

      // #675 — `jagaProyek` hanya menguji keanggotaan proyek yang tertulis di
      // URL, jadi kedua ujung tautan harus diuji sendiri. Tanpa ini `:projectId`
      // bisa dipinjam dari proyek yang kita ikuti untuk menyentuh task di luar.
      const sumber = await taskRepository.findTaskOwnership(taskId, projectId);
      if (!sumber) {
        return res.status(404).json({
          status: "error",
          code: "srv.tugas_tidak_ditemukan",
          message: "Tugas tidak ditemukan.",
        });
      }
      const target = await taskRepository.findTaskOwnership(targetTaskId, projectId);
      if (!target) {
        return res.status(400).json({
          status: "error",
          code: "srv.akses_ditolak",
          message: "Akses ditolak",
        });
      }

      const user = await userRepository.findByIdOrUid(String(userId));
      if (
        !user ||
        !bolehUbahTask(sumber, req.user, user) ||
        !bolehUbahTask(target, req.user, user)
      ) {
        return res.status(403).json({
          status: "error",
          code: "srv.akses_ditolak",
          message: "Akses ditolak",
        });
      }

      if (relationType === "precedes" || relationType === "blocks") {
        const cycleDetected = await taskRepository.hasCycle(taskId, targetTaskId);
        if (cycleDetected) {
          return res.status(400).json({
            status: "error",
            code: "srv.circular_dependency_terdeteksi_tugas",
            message:
              "Circular Dependency Terdeteksi! Tugas ini tidak bisa dihubungkan karena akan menyebabkan looping (saling menunggu).",
          });
        }
      }

      const newId = crypto.randomUUID();
      await taskRepository.createLink({
        id: newId,
        sourceTaskId: taskId,
        targetTaskId,
        relationType,
      });

      res.json({
        status: "success",
        data: { id: newId, sourceTaskId: taskId, targetTaskId, relationType },
      });
    } catch (error: any) {
      console.error(
        "LOG ANOMALI CRITICAL: POST /api/projects/:projectId/tasks/:taskId/links error:",
        error
      );
      res.status(500).json({
        status: "error",
        code: "srv.terjadi_kesalahan_internal_server",
        message: "Terjadi kesalahan internal server",
      });
    }
  }
);

router.delete(
  "/api/projects/:projectId/tasks/:taskId/links/:linkId",
  authenticateJWT,
  jagaProyek("list", "D"),
  async (req: AuthenticatedRequest, res) => {
    try {
      const { projectId, taskId, linkId } = req.params;
      const userId = req.user?.id || req.user?.uid;
      if (!userId) {
        return res.status(401).json({
          status: "error",
          code: "srv.akses_ditolak",
          message: "Akses ditolak",
        });
      }

      // #675 — `deleteLink` bekerja lewat id tautan saja, jadi `:projectId` dan
      // `:taskId` di URL dulu tidak pernah dibaca. Tautan harus benar-benar
      // menyentuh task yang disebut URL, kalau tidak id tautan mana pun dari
      // proyek lain bisa dihapus oleh anggota proyek mana pun.
      const link = await taskRepository.findLinkById(linkId);
      const menyeteli =
        !!link &&
        (String(link.sourceTaskId) === String(taskId) ||
          String(link.targetTaskId) === String(taskId));
      if (!menyeteli) {
        return res.status(404).json({
          status: "error",
          code: "srv.tugas_tidak_ditemukan",
          message: "Tugas tidak ditemukan.",
        });
      }

      const task = await taskRepository.findTaskOwnership(taskId, projectId);
      if (!task) {
        return res.status(404).json({
          status: "error",
          code: "srv.tugas_tidak_ditemukan",
          message: "Tugas tidak ditemukan.",
        });
      }

      // Berbeda dari pembuatan tautan yang menuntut kedua ujung: melepas
      // tautan justru melepaskan beban pada task pihak lain, sehingga cukup
      // jika pemanggil berpihak pada task yang ia buka.
      const user = await userRepository.findByIdOrUid(String(userId));
      if (!user || !bolehUbahTask(task, req.user, user)) {
        return res.status(403).json({
          status: "error",
          code: "srv.akses_ditolak",
          message: "Akses ditolak",
        });
      }

      await taskRepository.deleteLink(linkId);
      res.json({ status: "success", code: "srv.task_link_deleted", message: "Task link deleted" });
    } catch (error: any) {
      console.error(
        "LOG ANOMALI CRITICAL: DELETE /api/projects/:projectId/tasks/:taskId/links/:linkId error:",
        error
      );
      res.status(500).json({
        status: "error",
        code: "srv.terjadi_kesalahan_internal_server",
        message: "Terjadi kesalahan internal server",
      });
    }
  }
);

router.post("/api/tasks/trigger-digest", verifyGlobalAdmin, async (req, res) => {
  try {
    const { targetUserId } = req.body || {};
    const { kirimDailyTaskDigestEmail } = await import("../services/taskDigest.service");
    const result = await kirimDailyTaskDigestEmail(targetUserId);
    res.json({
      status: "success",
      message: `Digest email diproses: ${result.emailsSent} email terkirim, ${result.failedCount} gagal dari ${result.totalUsersChecked} pengguna.`,
      data: result,
    });
  } catch (error: any) {
    console.error("[TASK DIGEST] Gagal memicu digest email:", error);
    res
      .status(500)
      .json({ status: "error", message: error?.message || "Gagal memicu digest email" });
  }
});

// #343 — work log tipis
router.get(
  "/api/projects/:projectId/tasks/:taskId/work-logs",
  jagaProyek("list", "R"),
  async (req, res) => {
    try {
      const { projectId, taskId } = req.params;
      // #675 — sama seperti komentar: jalur baca juga harus tetap di dalam proyek.
      const task = await taskRepository.findTaskOwnership(taskId, projectId);
      if (!task) {
        return res.status(404).json({
          status: "error",
          code: "srv.tugas_tidak_ditemukan",
          message: "Tugas tidak ditemukan.",
        });
      }
      const rows = await taskRepository.listWorkLogs(taskId);
      res.json({ status: "success", data: rows });
    } catch (error: any) {
      console.error("GET work-logs error:", error);
      res.status(500).json({ status: "error", message: error?.message || "Gagal memuat work log" });
    }
  }
);

router.post(
  "/api/projects/:projectId/tasks/:taskId/work-logs",
  jagaProyek("list", "U"),
  async (req: any, res) => {
    try {
      const userId = req.user?.id || req.user?.uid;
      if (!userId) {
        return res.status(401).json({
          status: "error",
          code: "srv.akses_ditolak",
          message: "Akses ditolak",
        });
      }
      const task = await taskRepository.findTaskOwnership(req.params.taskId, req.params.projectId);
      if (!task) {
        return res.status(404).json({
          status: "error",
          code: "srv.tugas_tidak_ditemukan",
          message: "Tugas tidak ditemukan.",
        });
      }
      const user = await userRepository.findByIdOrUid(String(userId));
      if (!user || !bolehUbahTask(task, req.user, user)) {
        return res.status(403).json({
          status: "error",
          code: "srv.akses_ditolak",
          message: "Akses ditolak",
        });
      }
      const userRole = normalkanPeran(user.role);
      if (
        userRole !== "admin" &&
        !checkUserPermissionBackend(userRole, user.permissions, "update")
      ) {
        return res.status(403).json({
          status: "error",
          code: "srv.role_anda_tidak_memiliki",
          message: "Role Anda tidak memiliki akses untuk tindakan ini",
        });
      }
      const hours = Number(req.body?.hours);
      if (!Number.isFinite(hours) || hours <= 0) {
        return res.status(400).json({ status: "error", message: "hours harus angka > 0" });
      }
      const id = crypto.randomUUID();
      const loggedAt = req.body?.loggedAt
        ? new Date(req.body.loggedAt).toISOString()
        : new Date().toISOString();
      await taskRepository.createWorkLog({
        id,
        taskId: req.params.taskId,
        userId: String(userId),
        hours,
        note: String(req.body?.note || "").slice(0, 2000),
        loggedAt,
      });
      const rows = await taskRepository.listWorkLogs(req.params.taskId);
      res.status(201).json({ status: "success", data: rows });
    } catch (error: any) {
      console.error("POST work-logs error:", error);
      res
        .status(500)
        .json({ status: "error", message: error?.message || "Gagal menambah work log" });
    }
  }
);

/**
 * #563 — daftar tenggat milik pemanggil, untuk modal saat login pertama.
 *
 * Dua hal yang menentukan bentuknya:
 *  - Jatuh tempo = `endDate`, dan hanya kalau itu kosong dipakai `startDate`.
 *    (Keputusan pemilik proyek 28 Sep. `dueDate` TIDAK dipakai di sini karena
 *    kartu jumlah di dasbor juga tidak memakainya — dua angka yang berdampingan
 *    harus lahir dari kolom yang sama.)
 *  - Yang dihitung cuma yang BELUM selesai menurut `statusSelesai` (master data),
 *    dan miliknya: assignee ATAU reporter, di proyek yang boleh ia lihat.
 * Balasannya tanpa `taskKey`: pemilik proyek dua kali minta kode tugas tidak
 * ditampilkan di daftar.
 */
router.get("/api/tasks/tenggat-saya", async (req: any, res) => {
  const idOrang = req.user?.id || req.user?.uid;
  if (!idOrang) {
    return res
      .status(401)
      .json({ status: "error", code: "srv.sesi_tidak_valid", message: "Sesi tidak valid." });
  }
  try {
    const proyek = await projectRepository.findProjectsForCaller(
      String(idOrang),
      req.user?.role || "viewer"
    );
    const baris = await taskRepository.findTenggatOlehOrang(
      String(idOrang),
      (proyek || []).map((p: any) => String(p.id))
    );

    res.json({ status: "success", data: hitungTenggat(baris) });
  } catch (error: any) {
    console.error("GET /api/tasks/tenggat-saya error:", error);
    res.status(500).json({
      status: "error",
      code: "srv.gagal_mengambil_tenggat_saya",
      message: "Gagal mengambil tenggat tugas Anda.",
    });
  }
});

export default router;
