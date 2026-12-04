import { z } from "zod";
import { MAX_LIMIT } from "../lib/pagination";
import { ISSUE_FILTER_FIELDS } from "../../src/types/issueListFilters";

const issueFilterFieldNames = ISSUE_FILTER_FIELDS;

const dateOnlySchema = z.string().refine((value) => {
  if (!value) return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000")) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
});
const issueDateRangeSchema = z.object({
  from: dateOnlySchema.optional().default(""),
  to: dateOnlySchema.optional().default(""),
});

const issueFilterValuesSchema = z.array(z.string().max(255)).max(100).optional();

const issueListFilterSchema = z.object({
  filters: z
    .object({
      status: issueFilterValuesSchema,
      priority: issueFilterValuesSchema,
      type: issueFilterValuesSchema,
      assignee: issueFilterValuesSchema,
      reporter: issueFilterValuesSchema,
      category: issueFilterValuesSchema,
      sprint: issueFilterValuesSchema,
      label: issueFilterValuesSchema,
      environment: issueFilterValuesSchema,
      projectRisk: issueFilterValuesSchema,
      release: issueFilterValuesSchema,
      resolution: issueFilterValuesSchema,
      storyPoints: issueFilterValuesSchema,
      progress: issueFilterValuesSchema,
    })
    .strict()
    .optional()
    .default({}),
  dateRanges: z
    .object({
      startDate: issueDateRangeSchema.optional(),
      endDate: issueDateRangeSchema.optional(),
      dueDate: issueDateRangeSchema.optional(),
      updated: issueDateRangeSchema.optional(),
      created: issueDateRangeSchema.optional(),
    })
    .strict()
    .optional()
    .default({}),
  legacyDateRange: issueDateRangeSchema.optional(),
  overdue: z.boolean().optional().default(false),
  terminalStatuses: z.array(z.string().max(255)).max(100).optional().default([]),
});

const issueListFilterQuerySchema = z
  .string()
  .max(16000)
  .optional()
  .transform((value, context) => {
    if (!value) return undefined;
    try {
      const parsed = issueListFilterSchema.safeParse(JSON.parse(value));
      if (parsed.success) return parsed.data;
    } catch {
      // The validation response below reports malformed JSON without leaking parser details.
    }
    context.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Format filter Issue List tidak valid",
    });
    return z.NEVER;
  });

/** Query pagination opsional — dipakai bersama filter modul lain. */
export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(MAX_LIMIT).optional(),
});

/** Pagination + pencarian teks untuk daftar modul. */
export const listSearchQuerySchema = paginationQuerySchema.extend({
  search: z.string().max(200).optional(),
  /**
   * #772 — pengurutan daftar yang di-page server (rapat dan dokumentasi).
   *
   * Sengaja string bebas, BUKAN enum: nilai yang tidak dikenal harus jatuh ke
   * urutan bawaan, bukan membalas 400 pada URL lama atau tautan yang dibagikan.
   * Yang membatasi nilainya bukan schema ini, melainkan peta allow-list di
   * `server/lib/sortirDaftar.ts` — string klien tidak pernah masuk ke SQL sebagai
   * teks, ia hanya dipakai sebagai kunci untuk memilih ekspresi yang sudah tetap.
   */
  sort: z.string().max(40).optional(),
  dir: z.enum(["asc", "desc"]).optional(),
});

/** Daftar dokumen: pagination + search + filter tipe. */
export const documentListQuerySchema = listSearchQuerySchema.extend({
  type: z.string().max(255).optional(),
});

/** Daftar QA test case: pagination + search + suite. */
export const qaCaseListQuerySchema = listSearchQuerySchema.extend({
  suiteId: z.string().max(255).optional(),
});

/** Daftar tugas Issue List: pagination root + search (#318). */
export const taskListQuerySchema = listSearchQuerySchema.extend({
  filters: issueListFilterQuerySchema,
  filterOptionsFor: z.enum(issueFilterFieldNames).optional(),
  rootsOnly: z
    .union([z.literal("1"), z.literal("true"), z.literal("0"), z.literal("false")])
    .optional(),
  /**
   * #688 — "My Tasks" pada daftar yang di-page server.
   *
   * Nilanya HANYA mengaktifkan filter; siapa "saya"-nya tidak pernah datang dari
   * sini. Identitas selalu diambil dari JWT yang sudah diverifikasi + baris Users,
   * karena kalau tidak, `?mineOnly=1&assigneeId=...` berubah menjadi alat untuk
   * membaca tugas orang lain (pelajaran #674).
   */
  mineOnly: z
    .union([z.literal("1"), z.literal("true"), z.literal("0"), z.literal("false")])
    .optional(),
});

export type PaginationQuery = z.infer<typeof paginationQuerySchema>;
export type ListSearchQuery = z.infer<typeof listSearchQuerySchema>;
