/**
 * Lapisan akses data Issue List.
 *
 * Diekstrak dari hooks.ts dan index.tsx (Fase 3 — Anti-God-Object).
 */

import { apiRequest } from "../../../lib/api";
import type { Attachment } from "../../../types";

/** Bentuk respons standar backend. */
export interface IssuesApiResponse {
  status: string;
  data?: any;
  message?: string;
}

/**
 * Menentukan ID pengguna untuk header `x-user-id`.
 * Backend menerima "guest" sebagai penanda pengguna tak dikenal.
 */
export function resolveUserId(user: any): string {
  return user?.uid || user?.id || "guest";
}

/** Membuat task baru dari baris tambah-cepat di Issue List. */
export async function createTask(
  projectId: string,
  userId: string,
  payload: unknown
): Promise<IssuesApiResponse> {
  return apiRequest(`/api/projects/${projectId}/tasks`, {
    method: "POST",
    headers: { "x-user-id": userId },
    body: payload,
  });
}

/** Menambahkan lampiran ke tugas (#489). */
export async function addTaskAttachment(
  projectId: string,
  taskId: string,
  payload: unknown
): Promise<{ status: string; data?: Attachment }> {
  return apiRequest(`/api/projects/${projectId}/tasks/${taskId}/attachments`, {
    method: "POST",
    body: payload,
  });
}

export async function openTaskAttachment(
  projectId: string,
  taskId: string,
  attachmentId: string
): Promise<string> {
  const response: { status: string; data?: { url: string } } = await apiRequest(
    `/api/projects/${encodeURIComponent(projectId)}/tasks/${encodeURIComponent(taskId)}/attachments/${encodeURIComponent(attachmentId)}/open`
  );
  if (response.status !== "success" || !response.data?.url) {
    throw new Error("Attachment URL missing");
  }
  return response.data.url;
}

/** Mengunggah berkas lampiran ke endpoint penyimpanan (#489). */
export async function uploadAttachmentDocument(file: File): Promise<{
  status: string;
  data: { filename: string; originalName: string; size: number; url: string };
}> {
  const formData = new FormData();
  formData.append("file", file);
  return apiRequest("/api/v1/upload-document", {
    method: "POST",
    body: formData,
  });
}

export type Position = "before" | "inside" | "after";
export type Target = {
  id: string;
  parentId?: string | null;
  title: string;
  taskKey?: string;
  key?: string;
};
export type Move = {
  id: string;
  parentId: string | null;
  version?: number;
  targetId: string | null;
  targetParentId: string | null;
  position: Position | "root";
};

const hierarchyUrl = (projectId: string) =>
  "/api/projects/" + encodeURIComponent(projectId) + "/issue-hierarchy";

export function listMoveTargets(projectId: string): Promise<{ data: Target[] }> {
  return apiRequest(hierarchyUrl(projectId));
}

export function moveIssue(
  projectId: string,
  input: Move
): Promise<{ data: { undo: Move; parentId: string | null } }> {
  return apiRequest(hierarchyUrl(projectId), { method: "PUT", body: input }, 0);
}
