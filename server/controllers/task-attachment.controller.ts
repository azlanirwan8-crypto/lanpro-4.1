import type { RequestHandler } from "express";
import { generatePresignedUrl, verifyStoredAttachmentSignature } from "../../src/lib/fileSecurity";
import { identitasWajib } from "../middleware/identitas";
import { taskRepository } from "../repositories/task.repository";

export const openTaskAttachment: RequestHandler = async (req, res, next) => {
  try {
    const userId = identitasWajib(req, res);
    if (!userId) return;

    const { projectId, id, attachmentId } = req.params;
    const task = await taskRepository.findTaskOwnership(id, projectId);
    const attachment = task && (await taskRepository.findAttachmentById(attachmentId));
    if (!attachment || attachment.taskId !== id) {
      res.status(404).json({
        status: "error",
        code: "srv.dokumen_tidak_ditemukan",
        message: "Dokumen tidak ditemukan.",
      });
      return;
    }

    if (!verifyStoredAttachmentSignature(attachment.url, attachment.filename)) {
      res.status(403).json({
        status: "error",
        code: "srv.akses_ditolak_presigned_url",
        message: "Tautan lampiran tidak dapat diverifikasi.",
      });
      return;
    }

    res.setHeader("Cache-Control", "private, no-store");
    res.json({
      status: "success",
      data: { url: generatePresignedUrl(attachment.filename, userId, 10) },
    });
  } catch (error) {
    next(error);
  }
};
