import db from "../../src/lib/db";
import { BATAS_DAFTAR_TANPA_PAGINATION, type PaginationParams } from "../lib/pagination";
import crypto from "crypto";
import { qaRepository } from "./qa.repository";
import { validateTimelineBoundaries } from "../services/task.service";
import { adalahTabelTidakAda, adalahKolomTidakAda } from "../helpers/pgErrors";
import {
  buildIssueListFilterWhere,
  issueFilterOptionExpression,
  issueFilterOptionValues,
  type IssueListFilterQuery,
} from "../lib/issueListFilters";
import { hasIssueColumnFilters, type IssueFilterField } from "../../src/types/issueListFilters";

/**
 * #469 — hapus anak opsional di dalam transaksi PG.
 * try/catch biasa tidak cukup: error SQL meng-abort transaksi (25P02).
 * Tabel "TaskWorkLogs" tidak di auto-quote db.ts — wajib dikutip di SQL.
 * Kolom live = "taskId" (camelCase); migrate lama sempat snake_case — hapus
 * tetap tidak boleh gagalkan delete Tasks.
 */
async function hapusAnakOpsional(
  connection: { query: (sql: string, params?: unknown) => Promise<unknown> },
  savepoint: string,
  sql: string,
  params: unknown
): Promise<void> {
  await connection.query(`SAVEPOINT ${savepoint}`);
  try {
    await connection.query(sql, params);
    await connection.query(`RELEASE SAVEPOINT ${savepoint}`);
  } catch (err) {
    await connection.query(`ROLLBACK TO SAVEPOINT ${savepoint}`);
    if (!adalahTabelTidakAda(err) && !adalahKolomTidakAda(err)) throw err;
  }
}

export interface TaskEntity {
  id: string;
  projectId: string;
  sprintId?: string | null;
  taskKey: string;
  title: string;
  description?: string | null;
  status: string;
  priority: string;
  type: string;
  assigneeId?: string | null;
  reporterId?: string | null;
  parentId?: string | null;
  acceptanceCriteria?: string | null;
  storyPoints?: number | null;
  projectRisk?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  orderIndex?: number;
  version?: number;
  isBlocked?: boolean | number;
  createdAt?: string;
  updatedAt?: string;
}

export class TaskRepository {
  async findTasksWithRelations(
    projectId: string,
    allowedTaskIds: Set<string> | null = null
  ): Promise<any[]> {
    const connection = await db.getConnection();
    try {
      if (allowedTaskIds?.size === 0) return [];
      const [tasksRows]: any = await connection.query(
        allowedTaskIds
          ? "SELECT * FROM Tasks WHERE projectId = ? AND id IN (?) ORDER BY orderIndex ASC, createdAt DESC, id ASC"
          : "SELECT * FROM Tasks WHERE projectId = ? ORDER BY orderIndex ASC, createdAt DESC LIMIT 2000",
        allowedTaskIds ? [projectId, [...allowedTaskIds]] : [projectId]
      );
      const filteredTasks = tasksRows || [];

      const [linksRows]: any = await connection.query(
        "SELECT * FROM LinkedTasks WHERE sourceTaskId IN (SELECT id FROM Tasks WHERE projectId = ?)",
        [projectId]
      );

      const linksMap = new Map<string, any[]>();
      (linksRows || []).forEach((link: any) => {
        if (!linksMap.has(link.sourceTaskId)) {
          linksMap.set(link.sourceTaskId, []);
        }
        linksMap.get(link.sourceTaskId)!.push(link);
      });

      const [attachmentsRows]: any = await connection.query(
        'SELECT * FROM Attachments WHERE "taskId" IN (SELECT id FROM Tasks WHERE projectId = ?) ORDER BY "createdAt" ASC',
        [projectId]
      );

      const attachmentsMap = new Map<string, any[]>();
      (attachmentsRows || []).forEach((att: any) => {
        const tId = att.taskId || att.taskid;
        if (!attachmentsMap.has(tId)) {
          attachmentsMap.set(tId, []);
        }
        attachmentsMap.get(tId)!.push({
          id: att.id,
          taskId: tId,
          name: att.name || att.filename || "Attachment",
          originalName: att.originalName || att.name || att.filename,
          filename: att.filename,
          url: att.url,
          type: att.type || att.fileType || "file",
          fileType: att.fileType || att.type || "file",
          size: Number(att.size || att.fileSize || 0),
          uploadedByName: att.uploadedByName || null,
          uploadedByUserId: att.uploadedByUserId || null,
          createdAt: att.createdAt || att.uploadedAt || new Date().toISOString(),
        });
      });

      const subtasksMap = new Map<string, any[]>();
      (filteredTasks || []).forEach((t: any) => {
        if (t.parentId) {
          if (!subtasksMap.has(t.parentId)) {
            subtasksMap.set(t.parentId, []);
          }
          subtasksMap.get(t.parentId)!.push(t);
        }
      });

      const userIds = new Set<string>();
      (filteredTasks || []).forEach((t: any) => {
        if (t.reporterId) userIds.add(String(t.reporterId));
        if (t.assigneeId) userIds.add(String(t.assigneeId));
      });

      // Pakai IN (?) + array JS agar convertToPostgres → ANY($n) benar.
      // Bentuk IN (?,?,…) dengan 1 id jadi IN (?) + string → ANY gagal
      // (malformed array literal) — gejala #329 QA 02 Sep.
      const ids = Array.from(userIds);
      const [userRows]: any =
        ids.length > 0
          ? await connection.query(
              `SELECT id, uid, displayName, nama_lengkap, username, email, photoURL FROM Users WHERE id IN (?) OR uid IN (?)`,
              [ids, ids]
            )
          : [[]];
      const usersMap = new Map<string, any>();
      (userRows || []).forEach((u: any) => {
        const uObj = {
          id: u.id,
          uid: u.uid,
          name: u.displayName || u.nama_lengkap || u.username || u.email,
          displayName: u.displayName || u.nama_lengkap || u.username || u.email,
          avatar: u.photoURL || "",
          photoURL: u.photoURL || "",
          email: u.email || "",
        };
        if (u.id) usersMap.set(u.id, uObj);
        if (u.uid) usersMap.set(u.uid, uObj);
      });

      const [commentCountRows]: any = await connection.query(
        "SELECT taskId, COUNT(*)::int AS count FROM Comments WHERE taskId IN (SELECT id FROM Tasks WHERE projectId = ?) GROUP BY taskId",
        [projectId]
      );
      const commentsCountMap = new Map<string, number>();
      (commentCountRows || []).forEach((row: any) => {
        const tId = row.taskId || row.taskid;
        if (tId) {
          commentsCountMap.set(tId, Number(row.count || 0));
        }
      });

      return filteredTasks.map((t: any) => {
        const reporterUser = t.reporterId ? usersMap.get(t.reporterId) : null;
        return {
          ...t,
          key: t.taskKey,
          reporter: reporterUser || null,
          linkedTasks: linksMap.get(t.id) || [],
          subtasks: subtasksMap.get(t.id) || [],
          attachments: attachmentsMap.get(t.id) || [],
          commentsCount: commentsCountMap.get(t.id) || 0,
        };
      });
    } finally {
      connection.release();
    }
  }

  /**
   * Halaman Issue List: akar yang dipilih + keturunannya (#318).
   * Board/Kanban tetap memakai findTasksWithRelations penuh.
   *
   * #701 — fungsi ini sekarang HANYA jalur "semua tugas". Jalur "My Tasks"
   * pindah ke `rantaiTugasSaya()` karena ia tidak bisa lagi berbagi syarat akar
   * dengan jalur ini: lihat catatan di sana.
   */
  private async halamanAkar(
    connection: any,
    projectId: string,
    pagination: PaginationParams,
    search?: string
  ): Promise<{ allowedIds: Set<string>; total: number }> {
    const params: unknown[] = [projectId];
    let rootWhere = "projectId = ? AND (parentId IS NULL OR parentId = '')";
    if (search?.trim()) {
      const cocok = "(LOWER(COALESCE(title, '')) LIKE ? OR LOWER(COALESCE(taskKey, '')) LIKE ?)";
      const term = `%${search.trim().toLowerCase()}%`;
      // #864: UNION menyimpan setiap pasangan id/parentId sekali. Rantai
      // melingkar berhenti saat simpul lama ditemukan, tanpa batas kedalaman.
      // Kedua langkah dibatasi pada proyek yang sedang dicari.
      const [naikRows]: any = await connection.query(
        `WITH RECURSIVE naik AS (
           SELECT t.id, t.parentId
             FROM Tasks t
            WHERE t.projectId = ? AND ${cocok}
           UNION
           SELECT p.id, p.parentId
             FROM Tasks p INNER JOIN naik n ON p.id = n.parentId
            WHERE p.projectId = ?
         )
         SELECT DISTINCT id FROM naik WHERE parentId IS NULL OR parentId = ''`,
        [projectId, term, term, projectId]
      );
      const akarLewatKeturunan: string[] = (naikRows || []).map((r: any) => r.id).filter(Boolean);
      rootWhere += ` AND (${cocok}${akarLewatKeturunan.length ? " OR id IN (?)" : ""})`;
      params.push(term, term);
      // `IN (?)` + array, bukan `IN (?,?,…)`: lihat catatan di bawah.
      if (akarLewatKeturunan.length) params.push(akarLewatKeturunan);
    }

    const [countRows]: any = await connection.query(
      `SELECT COUNT(*)::int AS total FROM Tasks WHERE ${rootWhere}`,
      params
    );
    const total = countRows?.[0]?.total ?? 0;

    const [rootRows]: any = await connection.query(
      `SELECT id FROM Tasks WHERE ${rootWhere} ORDER BY orderIndex ASC, createdAt DESC LIMIT ? OFFSET ?`,
      [...params, pagination.limit, pagination.offset]
    );
    const rootIds: string[] = (rootRows || []).map((r: any) => r.id).filter(Boolean);
    if (rootIds.length === 0) {
      return { allowedIds: new Set<string>(), total };
    }

    // `IN (?)` + SATU parameter array, bukan `IN (?,?,…)`: satu id dalam bentuk
    // panjang itu diterjemahkan `convertToPostgres` jadi `= ANY($1)` dengan nilai
    // string, dan Postgres menolaknya (`malformed array literal`). Konvensi yang
    // sama sudah dipakai `findTasksWithRelations` di atas — lihat #329.
    const [treeRows]: any = await connection.query(
      `WITH RECURSIVE tree AS (
         SELECT id FROM Tasks WHERE id IN (?)
         UNION ALL
         SELECT c.id FROM Tasks c INNER JOIN tree p ON c.parentId = p.id
       )
       SELECT id FROM tree`,
      [rootIds]
    );
    return { allowedIds: new Set<string>((treeRows || []).map((r: any) => r.id)), total };
  }

  /**
   * #701 (S2) — "My Tasks" untuk Issue List: kartu milik pemanggil + mata rantai
   * INDUKNYA, dan hanya itu.
   *
   * BUG ASLI. Syarat "milik saya" dulu ditempel ke `rootWhere`, yaitu ke baris
   * AKAR saja. Kartu milik saya yang bergendong di bawah epik milik orang lain
   * jadi tidak pernah dimuat — epiknya gugur di syarat akar, dan anak hanya bisa
   * datang sebagai keturunannya. Gejala di layar: "My Tasks" kosong melompong
   * padahal pengguna punya tugas.
   *
   * KENAPA DI SERVER. Issue List memakai halaman sisi server (`rootsOnly=1`),
   * jadi leluhur itu tidak pernah sampai ke klien untuk ditutup di sana. Kanban
   * dan Planning menyelesaikan masalah yang sama lewat `tutupLeluhur()`
   * (`src/lib/tugasSaya.ts`). Ini aturan yang sama, diturunkan ke SQL, supaya
   * satu tombol tidak berarti tiga hal tergantung modul yang dibuka.
   *
   * BATAS YANG DISENGAJA: subtree halaman DIPANGKAS ke rantai. Epik milik saya
   * tidak menarik keluar semua anak orang lain — itu kebalikan dari "My Tasks".
   * Konsekuensinya, epik milik saya yang anak-anaknya bukan milik saya tampil
   * sebagai baris tunggal. Itu aturan, bukan cacat.
   */
  private async rantaiTugasSaya(
    connection: any,
    projectId: string,
    pagination: PaginationParams,
    search: string | undefined,
    penugasanKepada: string[]
  ): Promise<{ allowedIds: Set<string>; total: number }> {
    const kosong = { allowedIds: new Set<string>(), total: 0 };
    // Array KOSONG = identitas pemanggil tidak berhasil ditegakkan. Jawabannya
    // harus kosong, bukan seluruh isi proyek (#688).
    if (penugasanKepada.length === 0) return kosong;

    const params: unknown[] = [projectId];
    let milikWhere = "projectId = ?";
    if (search?.trim()) {
      milikWhere +=
        " AND (LOWER(COALESCE(title, '')) LIKE ? OR LOWER(COALESCE(taskKey, '')) LIKE ?)";
      const term = `%${search.trim().toLowerCase()}%`;
      params.push(term, term);
    }
    // Kolom camelCase mengikuti konvensi yang SUDAH dipakai berkas ini
    // (`projectId`, `parentId`, `orderIndex`, `taskKey`) — §5 AGENTS.md.
    // `IN (?)` + array, bukan `IN (?,?,…)`: lihat catatan di `halamanAkar()`.
    milikWhere += " AND (assigneeId IN (?) OR assigneeEmail IN (?)";
    params.push(penugasanKepada, penugasanKepada);
    // Multi-assignee disimpan sebagai JSONB array-of-string; kecocokan pada
    // elemen TERKUTIP supaya id yang kebetulan bagian dari id lain tidak ikut.
    // Metakarakter LIKE di-escape + `ESCAPE '\'`: tanpa itu email ber-% berubah
    // jadi wildcard "apa saja" dan filter ini memulangkan tugas orang lain.
    for (const kunci of penugasanKepada) {
      milikWhere += " OR assignees::text LIKE ? ESCAPE '\\'";
      params.push(`%"${kunci.replace(/[\\%_]/g, (c) => `\\${c}`)}"%`);
    }
    milikWhere += ")";

    const [milikRows]: any = await connection.query(
      `SELECT id FROM Tasks WHERE ${milikWhere}`,
      params
    );
    const milikIds: string[] = (milikRows || []).map((r: any) => r.id).filter(Boolean);
    if (milikIds.length === 0) return kosong;

    // Naik dari setiap kartu milik saya sampai induk tertingginya. `kedalaman`
    // dibatasi: `parentId` yang melingkar (hasil impor yang buruk) akan membuat
    // RECURSIVE berjalan tanpa akhir dan menahan satu dari 20 koneksi pool.
    const [naikRows]: any = await connection.query(
      `WITH RECURSIVE naik AS (
         SELECT id, parentId, "orderIndex", "createdAt", 0 AS kedalaman
           FROM Tasks WHERE id IN (?)
         UNION ALL
         SELECT p.id, p.parentId, p."orderIndex", p."createdAt", n.kedalaman + 1
           FROM Tasks p INNER JOIN naik n ON p.id = n.parentId
          WHERE n.kedalaman < 20
       )
       SELECT id, parentId, "orderIndex", "createdAt" FROM naik`,
      [milikIds]
    );
    const rantai = (naikRows || []).filter((r: any) => r?.id);
    const dalamRantai = new Set<string>(rantai.map((r: any) => r.id));

    // Akar rantai = simpul yang induknya tidak ikut di dalam rantai. `parentId`
    // yang menggantung (induknya tidak ada sama sekali) juga berhenti di sini,
    // sama seperti aturan `akarDaftar()` di klien.
    const akar = rantai.filter((r: any) => !r.parentId || !dalamRantai.has(r.parentId));
    // Urutan harus sama dengan jalur "semua tugas": orderIndex ASC, createdAt
    // DESC. Id jadi penentu terakhir supaya halaman tidak bertukar isi saat dua
    // akar dibuat pada detik yang sama.
    akar.sort((a: any, b: any) => {
      const oa = Number(a.orderIndex || 0);
      const ob = Number(b.orderIndex || 0);
      if (oa !== ob) return oa - ob;
      const ca = new Date(a.createdAt || 0).getTime();
      const cb = new Date(b.createdAt || 0).getTime();
      if (ca !== cb) return cb - ca;
      return String(a.id).localeCompare(String(b.id));
    });

    const rootIds = akar
      .slice(pagination.offset, pagination.offset + pagination.limit)
      .map((r: any) => r.id);
    if (rootIds.length === 0) return { allowedIds: new Set<string>(), total: akar.length };

    // Turun dari akar halaman ini, lalu POTONG ke rantai.
    const [treeRows]: any = await connection.query(
      `WITH RECURSIVE tree AS (
         SELECT id FROM Tasks WHERE id IN (?)
         UNION ALL
         SELECT c.id FROM Tasks c INNER JOIN tree p ON c.parentId = p.id
       )
       SELECT id FROM tree`,
      [rootIds]
    );
    const allowedIds = new Set<string>(
      (treeRows || []).map((r: any) => r.id).filter((id: string) => !!id && dalamRantai.has(id))
    );
    return { allowedIds, total: akar.length };
  }

  private async halamanFilterIssueList(
    connection: any,
    projectId: string,
    pagination: PaginationParams,
    search: string | undefined,
    filters: IssueListFilterQuery,
    penugasanKepada?: string[]
  ): Promise<{ allowedIds: Set<string>; total: number }> {
    if (penugasanKepada && penugasanKepada.length === 0) {
      return { allowedIds: new Set<string>(), total: 0 };
    }

    const params: unknown[] = [projectId];
    const where = ["projectId = ?"];
    if (search?.trim()) {
      where.push("(LOWER(COALESCE(title, '')) LIKE ? OR LOWER(COALESCE(taskKey, '')) LIKE ?)");
      const term = `%${search.trim().toLowerCase()}%`;
      params.push(term, term);
    }
    where.push(...buildIssueListFilterWhere(filters, params));
    if (penugasanKepada) {
      const assigned = ["assigneeId IN (?)", "assigneeEmail IN (?)"];
      params.push(penugasanKepada, penugasanKepada);
      for (const key of penugasanKepada) {
        assigned.push("assignees::text LIKE ? ESCAPE '\\'");
        params.push(`%\"${key.replace(/[\\%_]/g, (char) => `\\${char}`)}\"%`);
      }
      where.push(`(${assigned.join(" OR ")})`);
    }

    const whereSql = where.join(" AND ");
    const [countRows]: any = await connection.query(
      `SELECT COUNT(*)::int AS total FROM Tasks WHERE ${whereSql}`,
      params
    );
    const total = Number(countRows?.[0]?.total || 0);

    const [pageRows]: any = await connection.query(
      `SELECT id FROM Tasks WHERE ${whereSql}
       ORDER BY orderIndex ASC, createdAt DESC, id ASC LIMIT ? OFFSET ?`,
      [...params, pagination.limit, pagination.offset]
    );
    return { allowedIds: new Set<string>((pageRows || []).map((row: any) => row.id)), total };
  }

  /**
   * Halaman Issue List. #701: mode "My Tasks" memakai `rantaiTugasSaya()`,
   * sisanya memakai `halamanAkar()`.
   */
  async findIssueListPage(
    projectId: string,
    pagination: PaginationParams,
    search?: string,
    /**
     * #688 — kunci milik pemanggil untuk mode "My Tasks". `undefined` = tidak
     * memfilter. Array KOSONG berarti identitas pemanggil tidak berhasil ditegakkan,
     * dan jawabannya harus kosong, bukan seluruh isi proyek.
     */
    penugasanKepada?: string[],
    filters?: IssueListFilterQuery
  ): Promise<{ items: any[]; total: number }> {
    const connection = await db.getConnection();
    let total = 0;
    let allowedIds = new Set<string>();
    try {
      const hasil =
        filters && hasIssueColumnFilters(filters)
          ? await this.halamanFilterIssueList(
              connection,
              projectId,
              pagination,
              search,
              filters,
              penugasanKepada
            )
          : penugasanKepada === undefined
            ? await this.halamanAkar(connection, projectId, pagination, search)
            : await this.rantaiTugasSaya(
                connection,
                projectId,
                pagination,
                search,
                penugasanKepada
              );
      allowedIds = hasil.allowedIds;
      total = hasil.total;
    } finally {
      connection.release();
    }

    if (allowedIds.size === 0) {
      return { items: [], total };
    }
    const items = await this.findTasksWithRelations(projectId, allowedIds);
    return { items, total };
  }

  async findIssueListFilterOptions(
    projectId: string,
    field: IssueFilterField,
    search: string | undefined,
    filters: IssueListFilterQuery,
    penugasanKepada?: string[]
  ): Promise<string[]> {
    if (penugasanKepada && penugasanKepada.length === 0) return [];
    const expression = issueFilterOptionExpression(field);
    if (!expression) return [];

    const connection = await db.getConnection();
    try {
      const params: unknown[] = [projectId];
      const where = ["projectId = ?"];
      if (search?.trim()) {
        where.push("(LOWER(COALESCE(title, '')) LIKE ? OR LOWER(COALESCE(taskKey, '')) LIKE ?)");
        const term = `%${search.trim().toLowerCase()}%`;
        params.push(term, term);
      }
      where.push(...buildIssueListFilterWhere(filters, params, field));
      if (penugasanKepada) {
        const assigned = ["assigneeId IN (?)", "assigneeEmail IN (?)"];
        params.push(penugasanKepada, penugasanKepada);
        for (const key of penugasanKepada) {
          assigned.push("assignees::text LIKE ? ESCAPE '\\'");
          params.push(`%\"${key.replace(/[\\%_]/g, (char) => `\\${char}`)}\"%`);
        }
        where.push(`(${assigned.join(" OR ")})`);
      }

      const fromLabels =
        field === "label"
          ? "CROSS JOIN LATERAL jsonb_array_elements_text(labels::jsonb) AS option(value)"
          : "";
      const valueExpression = field === "label" ? "option.value" : expression;
      const [rows]: any = await connection.query(
        `SELECT DISTINCT ${valueExpression} AS value
           FROM Tasks ${fromLabels}
          WHERE ${where.join(" AND ")}
          ORDER BY value`,
        params
      );
      const values = (rows || []).map((row: any) => row.value);
      if (["assignee", "reporter", "storyPoints"].includes(field)) {
        const column =
          field === "assignee" ? "assigneeId" : field === "reporter" ? "reporterId" : "storyPoints";
        const [emptyRows]: any = await connection.query(
          `SELECT 1 FROM Tasks WHERE ${where.join(" AND ")} AND ${
            field === "storyPoints" ? `${column} IS NULL` : `(${column} IS NULL OR ${column} = '')`
          } LIMIT 1`,
          params
        );
        if (emptyRows?.length) values.push("unassigned");
      }
      if (field === "sprint") {
        const [backlogRows]: any = await connection.query(
          `SELECT 1 FROM Tasks WHERE ${where.join(" AND ")} AND (sprintId IS NULL OR sprintId = '') LIMIT 1`,
          params
        );
        if (backlogRows?.length) values.push("Backlog");
      }
      return issueFilterOptionValues(field, values);
    } finally {
      connection.release();
    }
  }

  async findRawProjectTasks(projectId: string): Promise<any[]> {
    const connection = await db.getConnection();
    try {
      const [rows]: any = await connection.query(
        "SELECT * FROM Tasks WHERE projectId = ? ORDER BY orderIndex ASC, createdAt DESC LIMIT 2000",
        [projectId]
      );
      return rows || [];
    } finally {
      connection.release();
    }
  }

  /**
   * #563 — tugas milik SATU ORANG yang jatuh temponya sudah lewat atau tinggal
   * beberapa hari, di proyek yang boleh ia lihat.
   *
   * Status sengaja TIDAK disaring di SQL: "sudah selesai" ditentukan `statusSelesai`
   * dari master data, dan daftar kunci terminal bisa berubah tanpa deploy.
   * Menyaring kata status di sini akan melahirkan definisi kedua — persis penyakit
   * yang sudah dua kali kita berantas (kartu dasbor vs daftar, asisten vs dasbor).
   */
  async findTenggatOlehOrang(idOrang: string, idProyekTerlihat: string[]): Promise<any[]> {
    if (!idOrang || !idProyekTerlihat.length) return [];
    const connection = await db.getConnection();
    try {
      const [rows]: any = await connection.query(
        `SELECT t.id, t."taskKey", t.title, t.status, t.type, t."startDate", t."endDate", t."dueDate", t."projectId", t."assigneeId", t."reporterId", p.name AS "projectName"
           FROM "Tasks" t
           LEFT JOIN "Projects" p ON p.id = t."projectId"
          WHERE (t."assigneeId" = ? OR t."reporterId" = ?)
            AND t."projectId" IN (?)
            AND ((t."endDate" IS NOT NULL AND t."endDate" <> '') OR (t."startDate" IS NOT NULL AND t."startDate" <> ''))
          LIMIT 400`,
        [idOrang, idOrang, idProyekTerlihat]
      );
      return rows || [];
    } finally {
      connection.release();
    }
  }

  async validateTimeline(
    projectId: string,
    sprintId: string | null,
    parentId: string | null,
    startDate: string | null,
    endDate: string | null
  ): Promise<{ code: string; message: string } | null> {
    const connection = await db.getConnection();
    try {
      return await validateTimelineBoundaries(
        connection,
        projectId,
        sprintId,
        parentId,
        startDate,
        endDate
      );
    } finally {
      connection.release();
    }
  }

  async createTask(
    projectId: string,
    authenticatedUserStr: string | undefined,
    taskData: {
      title: string;
      description?: string;
      status?: string;
      type?: string;
      priority?: string;
      assigneeId?: string | null;
      reporterId?: string | null;
      sprintId?: string | null;
      parentId?: string | null;
      acceptanceCriteria?: string;
      storyPoints?: number | null;
      projectRisk?: string;
      startDate?: string | null;
      endDate?: string | null;
      attachments?: any[];
      qaOriginCaseId?: string;
    }
  ): Promise<{ id: string; taskKey: string; reporterId: string | null; reporterObj: any }> {
    const connection = await db.getConnection();
    let transaksiTerbuka = false;
    try {
      await connection.beginTransaction();
      transaksiTerbuka = true;

      const [counterRows]: any = await connection.query(
        `UPDATE Projects SET taskCounter = COALESCE(taskCounter, 0) + 1 WHERE id = ? RETURNING id, projectKey, taskCounter`,
        [projectId]
      );

      let taskKey = "TASK-1";
      if (counterRows && counterRows.length > 0) {
        const proj = counterRows[0];
        const newCounter = proj.taskCounter || 1;
        const prefix = proj.projectKey || "TASK";
        taskKey = `${prefix}-${newCounter}`;
      }

      let resolvedReporterId = taskData.reporterId;
      if (
        !resolvedReporterId ||
        resolvedReporterId === "guest" ||
        resolvedReporterId === "Unknown"
      ) {
        if (authenticatedUserStr && authenticatedUserStr !== "guest") {
          const [uCheck]: any = await connection.query(
            "SELECT id, uid FROM Users WHERE id = ? OR uid = ?",
            [authenticatedUserStr, authenticatedUserStr]
          );
          if (uCheck && uCheck.length > 0) {
            resolvedReporterId = uCheck[0].id || uCheck[0].uid;
          } else {
            resolvedReporterId = authenticatedUserStr;
          }
        }
      }

      if (
        !resolvedReporterId ||
        resolvedReporterId === "guest" ||
        resolvedReporterId === "Unknown"
      ) {
        const [projOwner]: any = await connection.query(
          "SELECT ownerId FROM Projects WHERE id = ?",
          [projectId]
        );
        if (projOwner && projOwner.length > 0 && projOwner[0].ownerId) {
          resolvedReporterId = projOwner[0].ownerId;
        } else {
          const [firstUser]: any = await connection.query(
            "SELECT id, uid FROM Users ORDER BY createdAt ASC LIMIT 1"
          );
          if (firstUser && firstUser.length > 0) {
            resolvedReporterId = firstUser[0].id || firstUser[0].uid;
          }
        }
      }

      const validationError = await validateTimelineBoundaries(
        connection,
        projectId,
        taskData.sprintId || null,
        taskData.parentId || null,
        taskData.startDate || null,
        taskData.endDate || null
      );
      if (validationError) {
        await connection.rollback();
        transaksiTerbuka = false;
        const err: any = new Error(validationError.message);
        err.code = validationError.code;
        err.isValidationError = true;
        throw err;
      }

      const newId = crypto.randomUUID();
      const qaOriginColumn = taskData.qaOriginCaseId ? ', "qaOriginCaseId"' : "";
      const qaOriginPlaceholder = taskData.qaOriginCaseId ? ", ?" : "";

      await connection.query(
        `INSERT INTO Tasks (id, projectId, sprintId, taskKey, title, description, status, priority, type, assigneeId, reporterId, parentId, acceptanceCriteria, storyPoints, projectRisk, startDate, endDate${qaOriginColumn})
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?${qaOriginPlaceholder})`,
        [
          newId,
          projectId,
          taskData.sprintId || null,
          taskKey,
          taskData.title,
          taskData.description || "",
          taskData.status || "To Do",
          taskData.priority || "Medium",
          taskData.type || "task",
          taskData.assigneeId || null,
          resolvedReporterId || null,
          taskData.parentId || null,
          taskData.acceptanceCriteria || "",
          taskData.storyPoints || null,
          taskData.projectRisk || "Low",
          taskData.startDate || null,
          taskData.endDate || null,
          ...(taskData.qaOriginCaseId ? [taskData.qaOriginCaseId] : []),
        ]
      );

      if (taskData.qaOriginCaseId) {
        const [linked]: any = await connection.query(
          `UPDATE QATestCases
           SET "linkedTaskId" = ?, linkedBugKey = ?
           WHERE id = ? AND projectId = ?
             AND "linkedTaskId" IS NULL AND COALESCE(linkedBugKey, '') = ''
           RETURNING id`,
          [newId, taskKey, taskData.qaOriginCaseId, projectId]
        );
        if (!linked?.length) {
          throw Object.assign(
            new Error("Test case QA tidak ditemukan atau sudah memiliki isu terkait."),
            {
              code: "srv.qa_origin_case_unavailable",
              isValidationError: true,
            }
          );
        }
      }

      if (
        taskData.attachments &&
        Array.isArray(taskData.attachments) &&
        taskData.attachments.length > 0
      ) {
        for (const att of taskData.attachments) {
          const urlLampiran = att.url || "";
          const namaTersimpan =
            urlLampiran.split("?")[0].split("/").filter(Boolean).pop() || att.name || "lampiran";

          await connection.query(
            `INSERT INTO Attachments (id, "taskId", filename, name, "originalName", url, "fileType", type, size, "uploadedByName", "createdAt")
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
            [
              att.id || crypto.randomUUID(),
              newId,
              namaTersimpan,
              att.name || "Attachment",
              att.originalName || att.name || namaTersimpan,
              urlLampiran,
              att.type || "file",
              att.type || "file",
              att.size || 0,
              att.uploadedByName || "User",
            ]
          );
        }
      }

      await connection.commit();
      transaksiTerbuka = false;

      return { id: newId, taskKey, reporterId: resolvedReporterId || null, reporterObj: null };
    } catch (err) {
      if (transaksiTerbuka) {
        try {
          await connection.rollback();
        } catch {}
        transaksiTerbuka = false;
      }
      throw err;
    } finally {
      if (connection && transaksiTerbuka) {
        try {
          await connection.rollback();
        } catch {}
      }
      connection.release();
    }
  }

  /**
   * #689 — urutan baru diterapkan dengan menempati ulang SLOT yang sudah
   * diami id yang dikirim, bukan dengan menulis posisi 0..n-1.
   *
   * Pemanggilnya (Issue List backlog) mengirim SATU HALAMAN saat paging aktif.
   * Versi posisional yang lama membuat `d` di halaman dua mengambil nomor 0
   * yang sudah dipegang `a`, sehingga dua akar berbagi `orderIndex`, urutan
   * proyek jatuh ke `createdAt`, dan akar yang tidak pernah disentuh pengguna
   * ikut tergeser. Dengan slot: yang tidak dikirim tidak disentuh, dan
   * kiriman daftar LENGKAP memberi hasil yang sama persis dengan sebelumnya
   * (slot-nya memang 0..n-1).
   *
   * Batas yang ditulis apa adanya: hanya akar dalam `BATAS_DAFTAR_TANPA_PAGINATION`
   * teratas yang punya slot, jadi id di luar jendela itu diabaikan, dan id yang
   * bukan akar proyek ini (termasuk `undefined` dari cacat klien) tidak pernah
   * sampai ke UPDATE.
   */
  async reorderTasks(projectId: string, orderedIds: string[]): Promise<void> {
    const connection = await db.getConnection();
    let transaksiTerbuka = false;
    try {
      await connection.beginTransaction();
      transaksiTerbuka = true;

      const [akar]: any = await connection.query(
        `SELECT id FROM Tasks
         WHERE projectId = ? AND (parentId IS NULL OR parentId = '')
         ORDER BY orderIndex ASC, createdAt DESC
         LIMIT ${BATAS_DAFTAR_TANPA_PAGINATION}`,
        [projectId]
      );

      const slotOlehId = new Map<string, number>();
      (Array.isArray(akar) ? akar : []).forEach((baris: any, posisi: number) => {
        const id = baris?.id;
        if (typeof id === "string" && !slotOlehId.has(id)) slotOlehId.set(id, posisi);
      });

      const yangDikenal: { id: string; urutan: number }[] = [];
      const sudahDipakai = new Set<string>();
      for (const mentah of Array.isArray(orderedIds) ? orderedIds : []) {
        const id = typeof mentah === "string" ? mentah : "";
        if (!id || sudahDipakai.has(id)) continue;
        const urutan = slotOlehId.get(id);
        if (urutan === undefined) continue;
        sudahDipakai.add(id);
        yangDikenal.push({ id, urutan });
      }

      // Slot dipakai naik dari kecil ke besar, TAPI isinya ikut urutan permintaan:
      // itulah "pindahkan dalam halaman ini" yang dimaksud pengguna.
      const slotBersama = yangDikenal.map((entry) => entry.urutan).sort((a, b) => a - b);
      for (let i = 0; i < yangDikenal.length; i++) {
        await connection.query("UPDATE Tasks SET orderIndex = ? WHERE id = ? AND projectId = ?", [
          slotBersama[i],
          yangDikenal[i].id,
          projectId,
        ]);
      }

      await connection.commit();
      transaksiTerbuka = false;
    } catch (err) {
      if (transaksiTerbuka) {
        await connection.rollback();
      }
      throw err;
    } finally {
      connection.release();
    }
  }

  async findTaskWithProjectCategory(id: string, projectId: string): Promise<any | null> {
    const connection = await db.getConnection();
    try {
      const [rows]: any = await connection.query(
        `SELECT t.*, p.category as projectCategory, pt.reporterId as parentEpicReporterId 
         FROM Tasks t 
         JOIN Projects p ON t.projectId = p.id 
         LEFT JOIN Tasks pt ON t.parentId = pt.id 
         WHERE t.id = ? AND t.projectId = ?`,
        [id, projectId]
      );
      return rows && rows.length > 0 ? rows[0] : null;
    } finally {
      connection.release();
    }
  }

  async getLinkedDependencies(id: string): Promise<any[]> {
    const connection = await db.getConnection();
    try {
      const [deps]: any = await connection.query(
        `SELECT tl.sourceId, t_dep.status 
         FROM LinkedTasks tl 
         JOIN Tasks t_dep ON tl.sourceId = t_dep.id 
         WHERE tl.targetId = ? AND tl.type = 'blocks'`,
        [id]
      );
      return deps || [];
    } finally {
      connection.release();
    }
  }

  async getUnfinishedSubtasks(id: string): Promise<any[]> {
    const connection = await db.getConnection();
    try {
      const { muatKunciTerminal, sqlStatusBukanTerminal } = await import("../lib/statusSelesai");
      const kunci = await muatKunciTerminal();
      const predikat = sqlStatusBukanTerminal("status", kunci);
      const [subtasks]: any = await connection.query(
        `SELECT id, taskKey, title, status FROM Tasks WHERE parentId = ? AND ${predikat}`,
        [id]
      );
      return subtasks || [];
    } finally {
      connection.release();
    }
  }

  async updateTaskWithVersionLock(
    id: string,
    projectId: string,
    updates: { field: string; val: any }[],
    version?: number,
    qa?: {
      mode: "retest" | "complete";
      caseIds: string[];
      taskKey: string;
      userId: string;
      updaterName: string;
      status: string;
    }
  ): Promise<boolean> {
    const connection = await db.getConnection();
    let transactionOpen = false;
    try {
      if (qa) {
        await connection.beginTransaction();
        transactionOpen = true;
        const [cases]: any = await connection.query(
          `SELECT id, status FROM QATestCases
           WHERE projectId = ? AND id IN (?)
             AND ("linkedTaskId" IN (?, ?) OR linkedBugKey IN (?, ?))
           ORDER BY id FOR UPDATE`,
          [projectId, qa.caseIds, id, qa.taskKey, qa.taskKey, id]
        );
        if (
          cases.length !== qa.caseIds.length ||
          (qa.mode === "complete" &&
            cases.some(
              (test: { status: string }) =>
                String(test.status ?? "")
                  .trim()
                  .toLowerCase() !== "passed"
            ))
        )
          return false;
      }
      const sqlParts = updates.map((u) => `${u.field} = ?`);
      const values = updates.map((u) => u.val);

      sqlParts.push("version = version + 1");
      values.push(id, projectId);

      let sql = `UPDATE Tasks SET ${sqlParts.join(", ")} WHERE id = ? AND projectId = ?`;
      if (version !== undefined) {
        sql += " AND version = ?";
        values.push(version);
      }
      sql += " RETURNING id";

      const [barisTersentuh]: any = await connection.query(sql, values);
      if (!Array.isArray(barisTersentuh) || barisTersentuh.length === 0) return false;
      if (qa?.mode === "retest") {
        for (const caseId of qa.caseIds) {
          await qaRepository.transitionTestCaseToRetest(
            connection,
            projectId,
            caseId,
            qa.taskKey,
            qa.userId,
            qa.updaterName,
            qa.status
          );
        }
      }
      if (transactionOpen) {
        await connection.commit();
        transactionOpen = false;
      }
      return true;
    } finally {
      try {
        if (transactionOpen) await connection.rollback();
      } finally {
        connection.release();
      }
    }
  }

  async findTaskOwnership(id: string, projectId: string): Promise<any | null> {
    const connection = await db.getConnection();
    try {
      const [taskRows]: any = await connection.query(
        "SELECT assigneeId, reporterId FROM Tasks WHERE id = ? AND projectId = ?",
        [id, projectId]
      );
      return taskRows && taskRows.length > 0 ? taskRows[0] : null;
    } finally {
      connection.release();
    }
  }

  async findTasksByIds(taskIds: string[], projectId: string): Promise<any[]> {
    const connection = await db.getConnection();
    try {
      const [taskRows]: any = await connection.query(
        "SELECT id, projectId, reporterId, assigneeId FROM Tasks WHERE id IN (?) AND projectId = ?",
        [taskIds, projectId]
      );
      return taskRows || [];
    } finally {
      connection.release();
    }
  }

  async deleteTasksByIds(taskIds: string[], projectId: string): Promise<void> {
    // #444 — bulk harus cascade sama seperti delete satuan; sebelumnya hanya
    // DELETE Tasks sehingga Comments/Attachments/LinkedTasks/WorkLogs orphan.
    // #469 — "TaskWorkLogs" dikutip + SAVEPOINT (try/catch saja abort transaksi PG).
    const connection = await db.getConnection();
    try {
      await connection.beginTransaction();
      await connection.query("DELETE FROM Comments WHERE taskId IN (?)", [taskIds]);
      await connection.query("DELETE FROM Attachments WHERE taskId IN (?)", [taskIds]);
      await connection.query(
        "DELETE FROM LinkedTasks WHERE sourceTaskId IN (?) OR targetTaskId IN (?)",
        [taskIds, taskIds]
      );
      await connection.query("DELETE FROM TaskCustomFields WHERE taskId IN (?)", [taskIds]);
      await hapusAnakOpsional(
        connection,
        "sp_worklogs",
        'DELETE FROM "TaskWorkLogs" WHERE "taskId" IN (?)',
        [taskIds]
      );
      await hapusAnakOpsional(
        connection,
        "sp_extlinks",
        "DELETE FROM TaskExternalLinks WHERE taskId IN (?)",
        [taskIds]
      );
      // #477 — ActivityLogs by taskId; Notifications terkait task (relatedId)
      await connection.query('DELETE FROM ActivityLogs WHERE "taskId" IN (?)', [taskIds]);
      await hapusAnakOpsional(
        connection,
        "sp_notif_task",
        "DELETE FROM Notifications WHERE relatedId IN (?)",
        [taskIds]
      );
      await connection.query("DELETE FROM Tasks WHERE id IN (?) AND projectId = ?", [
        taskIds,
        projectId,
      ]);
      await connection.commit();
    } catch (err) {
      await connection.rollback();
      throw err;
    } finally {
      connection.release();
    }
  }

  async deleteTaskCascade(id: string, projectId: string): Promise<void> {
    // #469 — kutip "TaskWorkLogs" + SAVEPOINT agar 500 toast delete tidak kembali.
    const connection = await db.getConnection();
    try {
      await connection.beginTransaction();
      await connection.query("DELETE FROM Comments WHERE taskId = ?", [id]);
      await connection.query("DELETE FROM Attachments WHERE taskId = ?", [id]);
      await connection.query("DELETE FROM LinkedTasks WHERE sourceTaskId = ? OR targetTaskId = ?", [
        id,
        id,
      ]);
      await connection.query("DELETE FROM TaskCustomFields WHERE taskId = ?", [id]);
      await hapusAnakOpsional(
        connection,
        "sp_worklogs",
        'DELETE FROM "TaskWorkLogs" WHERE "taskId" = ?',
        [id]
      );
      await hapusAnakOpsional(
        connection,
        "sp_extlinks",
        "DELETE FROM TaskExternalLinks WHERE taskId = ?",
        [id]
      );
      // #477 — bersihkan ActivityLogs + notifikasi terkait task
      await connection.query('DELETE FROM ActivityLogs WHERE "taskId" = ?', [id]);
      await hapusAnakOpsional(
        connection,
        "sp_notif_task",
        "DELETE FROM Notifications WHERE relatedId = ?",
        [id]
      );
      await connection.query("DELETE FROM Tasks WHERE id = ? AND projectId = ?", [id, projectId]);
      await connection.commit();
    } catch (err) {
      await connection.rollback();
      throw err;
    } finally {
      connection.release();
    }
  }

  async findCommentsByTaskId(taskId: string): Promise<any[]> {
    const connection = await db.getConnection();
    try {
      const [rows]: any = await connection.query(
        `SELECT c.*, 
                COALESCE(u."displayName", u.username, 'Pengguna') AS "authorName", 
                COALESCE(u.avatar_url, u."photoURL") AS "authorAvatar",
                COALESCE(u.username, '') AS "authorUsername"
         FROM Comments c
         LEFT JOIN Users u ON (c."authorId" = u.uid OR c."authorId" = u.id OR c."userId" = u.uid OR c."userId" = u.id)
         WHERE c.taskId = ? 
         ORDER BY c.createdAt ASC 
         LIMIT 200`,
        [taskId]
      );
      return rows || [];
    } finally {
      connection.release();
    }
  }

  async createComment(comment: {
    id: string;
    taskId: string;
    userId: string;
    content: string;
    parentId?: string | null;
  }): Promise<void> {
    const connection = await db.getConnection();
    try {
      await connection.query(
        'INSERT INTO Comments (id, taskId, text, content, authorId, "parentId") VALUES (?, ?, ?, ?, ?, ?)',
        [
          comment.id,
          comment.taskId,
          comment.content,
          comment.content,
          comment.userId,
          comment.parentId || null,
        ]
      );
    } finally {
      connection.release();
    }
  }

  async findActivityLogs(projectId: string): Promise<any[]> {
    const connection = await db.getConnection();
    try {
      const [rows]: any = await connection.query(
        `SELECT * FROM ActivityLogs WHERE projectId = ? ORDER BY createdAt DESC LIMIT ${BATAS_DAFTAR_TANPA_PAGINATION}`,
        [projectId]
      );
      return rows || [];
    } finally {
      connection.release();
    }
  }

  async findActivityLogsPaged(
    projectId: string,
    pagination: PaginationParams
  ): Promise<{ items: any[]; total: number }> {
    const connection = await db.getConnection();
    try {
      const [countRows]: any = await connection.query(
        "SELECT COUNT(*)::int AS total FROM ActivityLogs WHERE projectId = ?",
        [projectId]
      );
      const total = countRows?.[0]?.total ?? 0;
      const [rows]: any = await connection.query(
        "SELECT * FROM ActivityLogs WHERE projectId = ? ORDER BY createdAt DESC LIMIT ? OFFSET ?",
        [projectId, pagination.limit, pagination.offset]
      );
      return { items: rows || [], total };
    } finally {
      connection.release();
    }
  }

  async createActivityLog(activity: {
    id: string;
    projectId: string;
    userId?: string | null;
    action: string;
    details?: string;
    taskId?: string | null;
  }): Promise<void> {
    const connection = await db.getConnection();
    try {
      await connection.query(
        `INSERT INTO ActivityLogs (id, projectId, userId, action, details, "taskId")
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          activity.id,
          activity.projectId,
          activity.userId || null,
          activity.action,
          activity.details || "",
          activity.taskId || null,
        ]
      );
    } finally {
      connection.release();
    }
  }

  async hasCycle(startNode: string, targetNode: string): Promise<boolean> {
    const connection = await db.getConnection();
    try {
      const visited = new Set<string>();
      const stack = [targetNode];

      while (stack.length > 0) {
        const current = stack.pop()!;
        if (current === startNode) return true;
        if (visited.has(current)) continue;

        visited.add(current);

        const [edges]: any = await connection.query(
          "SELECT targetTaskId FROM LinkedTasks WHERE sourceTaskId = ?",
          [current]
        );

        for (const edge of edges) {
          stack.push(edge.targetTaskId);
        }
      }
      return false;
    } finally {
      connection.release();
    }
  }

  async createLink(link: {
    id: string;
    sourceTaskId: string;
    targetTaskId: string;
    relationType: string;
  }): Promise<void> {
    const connection = await db.getConnection();
    try {
      await connection.query(
        "INSERT INTO LinkedTasks (id, sourceTaskId, targetTaskId, relationType) VALUES (?, ?, ?, ?)",
        [link.id, link.sourceTaskId, link.targetTaskId, link.relationType]
      );
    } finally {
      connection.release();
    }
  }

  /**
   * #675 — baca satu tautan untuk keperluan otorisasi SEBELUM menghapus.
   *
   * `deleteLink` sudah membaca baris ini lebih dulu tetapi membuang hasilnya,
   * sehingga rute tidak punya cara untuk tahu tautan mana yang sedang
   * dihapus. SQL-nya identik dengan yang dipakai `deleteLink` hari ini.
   */
  async findLinkById(linkId: string): Promise<any | null> {
    const connection = await db.getConnection();
    try {
      const [rows]: any = await connection.query("SELECT * FROM LinkedTasks WHERE id = ?", [
        linkId,
      ]);
      return rows && rows.length > 0 ? rows[0] : null;
    } finally {
      connection.release();
    }
  }

  async deleteLink(linkId: string): Promise<void> {
    const connection = await db.getConnection();
    try {
      const [linkRows]: any = await connection.query("SELECT * FROM LinkedTasks WHERE id = ?", [
        linkId,
      ]);
      if (linkRows && linkRows.length > 0) {
        const link = linkRows[0];
        await connection.query("DELETE FROM LinkedTasks WHERE id = ?", [linkId]);
        await connection.query(
          "DELETE FROM LinkedTasks WHERE sourceTaskId = ? AND targetTaskId = ?",
          [link.targetTaskId, link.sourceTaskId]
        );
      }
    } finally {
      connection.release();
    }
  }

  /** #343 — daftar entri jam kerja (snake_case kolom). #469 — kutip nama tabel. */
  async listWorkLogs(taskId: string): Promise<any[]> {
    const connection = await db.getConnection();
    try {
      const [rows]: any = await connection.query(
        'SELECT * FROM "TaskWorkLogs" WHERE "taskId" = ? ORDER BY "loggedAt" DESC LIMIT 100',
        [taskId]
      );
      return rows || [];
    } finally {
      connection.release();
    }
  }

  async createWorkLog(entry: {
    id: string;
    taskId: string;
    userId: string | null;
    hours: number;
    note: string;
    loggedAt: string;
  }): Promise<void> {
    const connection = await db.getConnection();
    try {
      await connection.query(
        'INSERT INTO "TaskWorkLogs" (id, "taskId", "userId", hours, note, "loggedAt") VALUES (?, ?, ?, ?, ?, ?)',
        [entry.id, entry.taskId, entry.userId, entry.hours, entry.note, entry.loggedAt]
      );
      const [sumRows]: any = await connection.query(
        'SELECT COALESCE(SUM(hours), 0) AS total FROM "TaskWorkLogs" WHERE "taskId" = ?',
        [entry.taskId]
      );
      const total = Number(sumRows?.[0]?.total || 0);
      await connection.query("UPDATE Tasks SET loggedHours = ?, updatedAt = NOW() WHERE id = ?", [
        total,
        entry.taskId,
      ]);
    } finally {
      connection.release();
    }
  }

  async addAttachment(data: {
    id: string;
    taskId: string;
    filename: string;
    name: string;
    originalName?: string;
    mimetype?: string;
    type?: string;
    size?: number;
    url: string;
    uploadedByName?: string;
    uploadedByUserId?: string;
  }): Promise<any> {
    const connection = await db.getConnection();
    try {
      await connection.query(
        `INSERT INTO Attachments (id, "taskId", filename, name, "originalName", mimetype, type, size, url, "uploadedByName", "uploadedByUserId", "createdAt")
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
        [
          data.id,
          data.taskId,
          data.filename,
          data.name,
          data.originalName || data.name,
          data.mimetype || "application/octet-stream",
          data.type || "file",
          data.size || 0,
          data.url,
          data.uploadedByName || "User",
          data.uploadedByUserId || null,
        ]
      );
      return {
        id: data.id,
        taskId: data.taskId,
        filename: data.filename,
        name: data.name,
        originalName: data.originalName || data.name,
        type: data.type || "file",
        size: data.size || 0,
        url: data.url,
        uploadedByName: data.uploadedByName || "User",
        createdAt: new Date().toISOString(),
      };
    } finally {
      connection.release();
    }
  }

  async deleteAttachment(attachmentId: string, taskId: string): Promise<boolean> {
    const connection = await db.getConnection();
    try {
      const [result]: any = await connection.query(
        'DELETE FROM Attachments WHERE id = ? AND "taskId" = ?',
        [attachmentId, taskId]
      );
      return (
        result?.affectedRows > 0 || (typeof result?.rowCount === "number" && result.rowCount > 0)
      );
    } finally {
      connection.release();
    }
  }

  async findAttachmentById(attachmentId: string): Promise<any | null> {
    const connection = await db.getConnection();
    try {
      const [rows]: any = await connection.query("SELECT * FROM Attachments WHERE id = ? LIMIT 1", [
        attachmentId,
      ]);
      return rows && rows.length > 0 ? rows[0] : null;
    } finally {
      connection.release();
    }
  }
}

export const taskRepository = new TaskRepository();
