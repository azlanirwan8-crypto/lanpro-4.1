import { Meeting, DiscussionPoint } from "../types";
import { apiRequest } from "../lib/api";

const getHeaders = (userId?: string) => {
  const h: any = {};
  if (userId) h["x-user-id"] = userId;
  return h;
};

export const createMeeting = async (
  projectId: string,
  title: string,
  authorId?: string,
  payload?: Partial<Meeting>,
  userId?: string
) => {
  try {
    const data = await apiRequest(`/api/projects/${projectId}/meetings`, {
      method: "POST",
      headers: getHeaders(userId || authorId),
      body: { ...payload, title, authorId },
    });
    if (data.status === "success") {
      return data.data.id;
    }
    throw new Error(data.message || "Failed to create meeting");
  } catch (error) {
    console.error("createMeeting service error:", error);
    throw error;
  }
};

export const createDiscussionPoint = async (
  projectId: string,
  meetingId: string,
  point: Omit<DiscussionPoint, "id" | "meetingId" | "createdAt">,
  userId?: string
) => {
  try {
    const data = await apiRequest(
      `/api/projects/${projectId}/meetings/${meetingId}/discussionPoints`,
      {
        method: "POST",
        headers: getHeaders(userId || point.authorId),
        body: point,
      }
    );
    if (data.status === "success") {
      return data.data.id;
    }
    throw new Error(data.message || "Failed to create discussion point");
  } catch (error) {
    console.error("createDiscussionPoint service error:", error);
    throw error;
  }
};

export const getDiscussionPoints = async (
  projectId: string,
  meetingId: string,
  userId?: string,
  /**
   * #765 — `sort`/`dir` adalah nama kolom dan arah yang SUDAH dibatasi di server
   * (`server/lib/sortirDiskusi.ts`); di sini keduanya string biasa karena papan
   * hanya mengirim nilai yang datang dari kepala kolomnya sendiri.
   */
  options?: {
    page?: number;
    limit?: number;
    search?: string;
    status?: "pending" | "completed";
    sort?: string;
    dir?: string;
  }
) => {
  try {
    const params = new URLSearchParams();
    if (options?.page !== undefined) params.set("page", String(options.page));
    if (options?.limit !== undefined) params.set("limit", String(options.limit));
    if (options?.search?.trim()) params.set("search", options.search.trim());
    if (options?.status) params.set("status", options.status);
    if (options?.sort) params.set("sort", options.sort);
    if (options?.dir) params.set("dir", options.dir);
    const qs = params.toString();
    const data = await apiRequest(
      `/api/projects/${projectId}/meetings/${meetingId}/discussionPoints${qs ? `?${qs}` : ""}`,
      {
        headers: getHeaders(userId),
      }
    );
    if (data.status !== "success") return { data: [], meta: undefined };
    return { data: data.data || [], meta: data.meta };
  } catch (error) {
    console.error("getDiscussionPoints service error:", error);
    throw error;
  }
};

export const updateDiscussionPoint = async (
  projectId: string,
  meetingId: string,
  pointId: string,
  updates: Partial<DiscussionPoint>,
  userId?: string
) => {
  try {
    const data = await apiRequest(
      `/api/projects/${projectId}/meetings/${meetingId}/discussionPoints/${pointId}`,
      {
        method: "PUT",
        headers: getHeaders(userId),
        body: updates,
      }
    );
    if (data && data.status !== "success") {
      throw new Error(data.message || "Failed to update discussion point");
    }
    return data;
  } catch (error) {
    console.error("updateDiscussionPoint service error:", error);
    throw error;
  }
};

export const deleteDiscussionPoint = async (
  projectId: string,
  meetingId: string,
  pointId: string,
  userId?: string
) => {
  try {
    const data = await apiRequest(
      `/api/projects/${projectId}/meetings/${meetingId}/discussionPoints/${pointId}`,
      {
        method: "DELETE",
        headers: getHeaders(userId),
      }
    );
    if (data && data.status !== "success") {
      throw new Error(data.message || "Failed to delete discussion point");
    }
    return data;
  } catch (error) {
    console.error("deleteDiscussionPoint service error:", error);
    throw error;
  }
};

/**
 * #704 — unggah bayt sebuah gambar/berkas.
 *
 * Sengaja memakai endpoint yang SAMA dengan lampiran tugas (`/api/v1/upload-document`):
 * hanya di sana `validateFileBuffer()` (magic byte + daftar putih + batas ukuran)
 * dan penulisan lewat `storage.service.ts` berjalan. Membuat jalur unggah kedua
 * berarti membuat penjaga kedua — dan yang selalu kalah adalah yang baru.
 * Fungsi ini ditulis ulang di sini, bukan diimpor dari fitur Isu, karena §4
 * melarang dua fitur saling menggergaji foldernya sendiri.
 */
export const uploadDiscussionPointFile = async (file: File) => {
  const formData = new FormData();
  formData.append("file", file);
  return apiRequest("/api/v1/upload-document", { method: "POST", body: formData });
};

export const attachDiscussionPointFile = async (
  projectId: string,
  meetingId: string,
  pointId: string,
  payload: {
    fileRef: string;
    name?: string | null;
    originalName?: string | null;
    mimetype?: string | null;
    size?: number | null;
    url?: string | null;
  },
  userId?: string
) => {
  const data = await apiRequest(
    `/api/projects/${projectId}/meetings/${meetingId}/discussionPoints/${pointId}/files`,
    { method: "POST", headers: getHeaders(userId), body: payload }
  );
  if (data && data.status !== "success") {
    throw new Error(data.message || "Failed to attach file");
  }
  return data.data;
};

export const deleteDiscussionPointFile = async (
  projectId: string,
  meetingId: string,
  pointId: string,
  fileId: string,
  userId?: string
) => {
  const data = await apiRequest(
    `/api/projects/${projectId}/meetings/${meetingId}/discussionPoints/${pointId}/files/${fileId}`,
    { method: "DELETE", headers: getHeaders(userId) }
  );
  if (data && data.status !== "success") {
    throw new Error(data.message || "Failed to delete file");
  }
  return data;
};

export const getDiscussionPointComments = async (pointId: string, userId?: string) => {
  try {
    const data = await apiRequest(`/api/discussion-points/${pointId}/comments`, {
      headers: getHeaders(userId),
    });
    return data.status === "success" ? data.data : [];
  } catch (error) {
    console.error("getDiscussionPointComments error:", error);
    return [];
  }
};

export const createDiscussionPointComment = async (
  pointId: string,
  payload: { userId?: string; userName?: string; commentText: string },
  userId?: string
) => {
  try {
    const data = await apiRequest(`/api/discussion-points/${pointId}/comments`, {
      method: "POST",
      headers: getHeaders(userId),
      body: payload,
    });
    if (data && data.status !== "success") {
      throw new Error(data.message || "Failed to create comment");
    }
    return data.data;
  } catch (error) {
    console.error("createDiscussionPointComment error:", error);
    throw error;
  }
};

export const getUsers = async (userId?: string) => {
  try {
    const data = await apiRequest("/api/users", {
      headers: getHeaders(userId),
    });
    return data.status === "success" ? data.data : [];
  } catch (error) {
    console.error("getUsers service error:", error);
    throw error;
  }
};

export const updateMeeting = async (
  projectId: string,
  meetingId: string,
  updates: Partial<Meeting>,
  userId?: string
) => {
  try {
    const data = await apiRequest(`/api/projects/${projectId}/meetings/${meetingId}`, {
      method: "PUT",
      headers: getHeaders(userId),
      body: updates,
    });
    if (data && data.status !== "success") {
      throw new Error(data.message || "Failed to update meeting");
    }
    return data;
  } catch (error) {
    console.error("updateMeeting service error:", error);
    throw error;
  }
};

export const deleteMeeting = async (projectId: string, meetingId: string, userId?: string) => {
  try {
    const data = await apiRequest(`/api/projects/${projectId}/meetings/${meetingId}`, {
      method: "DELETE",
      headers: getHeaders(userId),
    });
    if (data && data.status !== "success") {
      throw new Error(data.message || "Failed to delete meeting");
    }
    return data;
  } catch (error) {
    console.error("deleteMeeting service error:", error);
    throw error;
  }
};
