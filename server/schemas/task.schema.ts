import { z } from "zod";
import { BATAS_DAFTAR_TANPA_PAGINATION } from "../lib/pagination";

export const createTaskSchema = z.object({
  title: z.string().min(1, "Judul task tidak boleh kosong"),
  description: z.string().optional().nullable(),
  status: z.string().optional(),
  type: z.string().optional(),
  priority: z.string().optional(),
  assigneeId: z.string().optional().nullable(),
  reporterId: z.string().optional().nullable(),
  sprintId: z.string().optional().nullable(),
  parentId: z.string().optional().nullable(),
  startDate: z.string().optional().nullable(),
  endDate: z.string().optional().nullable(),
  dueDate: z.string().optional().nullable(),
  storyPoints: z.any().optional(),
  projectRisk: z.string().optional().nullable(),
  acceptanceCriteria: z.string().nullable().optional(),
  customFields: z.any().optional(),
  tags: z.array(z.string()).optional(),
  labels: z.array(z.string()).optional(),
  attachments: z.array(z.any()).optional(),
  linkedTaskIds: z.array(z.any()).optional(),
  qaOriginCaseId: z.string().trim().min(1).max(36).optional(),
});

export const updateTaskSchema = z.object({
  title: z.string().min(1, "Judul task tidak boleh kosong").optional(),
  description: z.string().optional().nullable(),
  status: z.string().optional(),
  type: z.string().optional(),
  priority: z.string().optional(),
  assigneeId: z.string().optional().nullable(),
  reporterId: z.string().optional().nullable(),
  sprintId: z.string().optional().nullable(),
  parentId: z.string().optional().nullable(),
  startDate: z.string().optional().nullable(),
  endDate: z.string().optional().nullable(),
  dueDate: z.string().optional().nullable(),
  storyPoints: z.any().optional(),
  estimatedHours: z.any().optional(),
  loggedHours: z.any().optional(),
  acceptanceCriteria: z.string().nullable().optional(),
  expectedAcceptanceCriteria: z.string().optional(),
  version: z.any().optional(),
  isBlocked: z.boolean().optional(),
  /** #461 — izinkan pindah dari sprint aktif saat tutup sprint */
  unlockScope: z.boolean().optional(),
  tags: z.array(z.string()).optional(),
  labels: z.array(z.string()).optional(),
  orderIndex: z.number().optional(),
  attachments: z.array(z.any()).optional(),
  linkedTaskIds: z.array(z.any()).optional(),
  // Item #139 — tanpa entri di sini, validasiBody membuang kelima field ini
  // (req.body diganti hasil parse zod) sebelum rute sempat melihatnya. Jadi
  // memperluas allowlist rute saja tidak cukup.
  resolution: z.string().optional().nullable(),
  release: z.string().optional().nullable(),
  milestoneId: z.string().max(64).optional().nullable(),
  category: z.string().optional().nullable(),
  environment: z.string().optional().nullable(),
  projectRisk: z.string().optional().nullable(),
});

// #684 — tanpa batas atas, satu permintaan bisa membuka transaksi berisi
// ribuan UPDATE. Angkanya sama dengan jendela slot yang memang dibaca
// `reorderTasks` (`task.repository.ts`), jadi id di luar batas itu tidak akan
// pernah punya slot untuk digeser.
export const reorderTaskIdsSchema = z.object({
  orderedIds: z
    .array(z.string())
    .min(1, "Daftar urutan tidak boleh kosong")
    .max(
      BATAS_DAFTAR_TANPA_PAGINATION,
      `Daftar urutan maksimal ${BATAS_DAFTAR_TANPA_PAGINATION} task`
    ),
});

/** #675 — relasi yang dikenal `src/types/task.ts`; nilai lain ditolak sebelum DB. */
export const createTaskLinkSchema = z.object({
  targetTaskId: z.string().min(1, "Tugas target wajib diisi"),
  relationType: z.enum(["blocks", "is_blocked_by", "relates_to", "clones", "is_cloned_by"]),
});

export const addTaskCommentSchema = z.object({
  content: z.string().min(1, "Konten komentar tidak boleh kosong"),
  userId: z.string().optional(),
  authorId: z.string().optional(),
});

export const addAttachmentSchema = z.object({
  filename: z.string().min(1, "Nama file tidak boleh kosong"),
  name: z.string().min(1, "Nama tampilan tidak boleh kosong"),
  originalName: z.string().optional(),
  mimetype: z.string().optional(),
  type: z.string().optional(),
  size: z.number().optional(),
  url: z.string().min(1, "URL file tidak boleh kosong"),
});
