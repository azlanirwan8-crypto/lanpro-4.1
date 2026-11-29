import type { Response } from "express";
import { taskRepository } from "../repositories/task.repository";
import { kunciPenugasanPemanggil } from "../lib/kunciPenugasanPemanggil";
import type { AuthenticatedRequest } from "../types/express";
import type { IssueFilterField } from "../../src/types/issueListFilters";
import type { IssueListFilterQuery } from "../lib/issueListFilters";

export const taskFilterController = {
  async listFilterOptions(req: AuthenticatedRequest, res: Response) {
    try {
      const { projectId } = req.params;
      const field = req.query.filterOptionsFor as IssueFilterField | undefined;
      if (!field) {
        return res.status(400).json({
          status: "error",
          message: "Kolom filter wajib ditentukan",
        });
      }

      const mineOnly = ["1", "true"].includes(String(req.query.mineOnly || ""));
      const assignees = mineOnly ? await kunciPenugasanPemanggil(req) : undefined;
      const options = await taskRepository.findIssueListFilterOptions(
        projectId,
        field,
        req.query.search as string | undefined,
        (req.query.filters as IssueListFilterQuery | undefined) || {},
        assignees
      );
      return res.json({ status: "success", data: options });
    } catch (error: any) {
      console.error("LOG ANOMALI CRITICAL: GET issue-list filter options error:", error);
      return res.status(500).json({
        status: "error",
        code: "srv.terjadi_kesalahan_internal_server",
        message: "Terjadi kesalahan internal server",
      });
    }
  },
};
