/**
 * Lapisan akses data Meeting Notes.
 *
 * Diekstrak dari AiMeetingCompanion.tsx dan MeetingNotes.tsx
 * (Fase 3 — Anti-God-Object).
 *
 * Bentuk respons backend (`{ status, data, message }`) diteruskan apa adanya,
 * konsisten dengan service fitur lain.
 */

import { apiRequest } from "../../../lib/api";
import type { DiscussionPoint, DiscussionPointComment, Meeting } from "../../../types/meeting";

export async function fetchReferencedPointComments(
  pointId: string,
  signal: AbortSignal
): Promise<DiscussionPointComment[]> {
  const result = await apiRequest(
    `/api/discussion-points/${encodeURIComponent(pointId)}/comments`,
    { signal },
    0
  );
  if (!Array.isArray(result.data)) throw new Error("Invalid discussion comments response");
  return result.data;
}
import type { UserProfile } from "../../../types";

/** Bentuk respons standar backend. */
export interface MeetingApiResponse {
  status: string;
  data?: any;
  message?: string;
}

export async function fetchReferencedPoint(
  meetingId: string,
  pointId: string,
  signal: AbortSignal
) {
  const [meeting, point] = await Promise.all([
    apiRequest(`/api/v1/meetings/${encodeURIComponent(meetingId)}`, { signal }, 0),
    apiRequest(`/api/discussion-points/${encodeURIComponent(pointId)}/reference`, { signal }, 0),
  ]);
  return { meeting: meeting.data as Meeting, point: point.data as DiscussionPoint };
}

/**
 * Menentukan ID pengguna untuk header `x-user-id`.
 *
 * Backend menerima "guest" sebagai penanda pengguna tak dikenal, jadi
 * perilaku fallback-nya dipertahankan persis seperti sebelumnya.
 */
export function resolveUserId(currentUser: UserProfile | null): string {
  return (currentUser as any)?.id || (currentUser as any)?.uid || "guest";
}

/**
 * Mengirim transkrip rapat untuk dianalisis Asisten AI.
 *
 * Endpoint ini berjalan lama: backend memanggil layanan AI dan memancarkan
 * progres lewat Socket.IO (`meeting_ai_status`) selama prosesnya.
 */
export async function analyzeTranscript(
  projectId: string,
  meetingId: string,
  transcript: string,
  meetingLink?: string
): Promise<MeetingApiResponse> {
  return apiRequest(`/api/projects/${projectId}/meetings/${meetingId}/analyze-transcript`, {
    method: "POST",
    body: { transcript, meetingLink },
  });
}

/**
 * Membuat task di backlog dari temuan rapat.
 *
 * Memakai endpoint task umum, sehingga aturan validasi dan penomoran key-nya
 * sama dengan task yang dibuat dari layar lain.
 */
export async function createTaskFromMeeting(
  projectId: string,
  payload: unknown
): Promise<MeetingApiResponse> {
  return apiRequest(`/api/projects/${projectId}/tasks`, {
    method: "POST",
    body: payload,
  });
}

/**
 * Mengunduh berkas lampiran sebuah rapat.
 *
 * Backend mengembalikan `data.fileData` (base64) beserta `data.fileName`.
 */
export async function downloadMeetingFile(
  projectId: string,
  meetingId: string,
  userId: string
): Promise<MeetingApiResponse> {
  return apiRequest(`/api/projects/${projectId}/meetings/${meetingId}/download`, {
    headers: { "x-user-id": userId },
  });
}
