/**
 * #468 — snapshot filter Issues: session + named views di localStorage.
 * Bukan JQL / share / DB. SLA penuh tidak di sini.
 */
import type { MasterData, Task } from "../../../types";
import type {
  IssueDateField,
  IssueDateRanges,
  IssueFilterField,
  IssueFilterValues,
} from "../../../types/issueListFilters";

export type IssueFilterSnapshot = {
  search: string;
  filters: IssueFilterValues;
  dateRanges: IssueDateRanges;
  /** Rentang lintas tanggal dari filter tersimpan versi lama. */
  legacyDateRange?: { from: string; to: string };
  overdue: boolean;
};

export function hasIssueColumnFilters(snapshot: IssueFilterSnapshot): boolean {
  return Boolean(
    Object.values(snapshot.filters).some((values) => values?.length) ||
      Object.values(snapshot.dateRanges).some((range) => range.from || range.to) ||
      snapshot.legacyDateRange?.from ||
      snapshot.legacyDateRange?.to ||
      snapshot.overdue
  );
}

export type SavedIssueFilter = {
  id: string;
  name: string;
  createdAt: string;
  snapshot: IssueFilterSnapshot;
};

export const DEFAULT_ISSUE_FILTER_SNAPSHOT: IssueFilterSnapshot = {
  search: "",
  filters: {},
  dateRanges: {},
  overdue: false,
};

export const STATUS_TERMINAL_FALLBACK = new Set([
  "done",
  "selesai",
  "completed",
  "closed",
  "canceled",
  "cancelled",
  "archive",
  "archived",
]);

export function terminalStatusValues(masterData: MasterData[]): string[] {
  const values = new Set<string>(STATUS_TERMINAL_FALLBACK);
  for (const item of masterData || []) {
    if (item.type?.toLowerCase() !== "status") continue;
    if (item.isTerminal === true || (item as { isTerminal?: number }).isTerminal === 1) {
      if (item.label) values.add(item.label.toLowerCase());
      if (item.code) values.add(item.code.toLowerCase());
    }
  }
  return Array.from(values);
}

export function sessionKey(projectId: string): string {
  return `lanpro.issueFilters.session.${projectId}`;
}

export function namedKey(projectId: string): string {
  return `lanpro.issueFilters.named.${projectId}`;
}

export function isStatusTerminal(status: string | undefined, masterData: MasterData[]): boolean {
  const raw = (status || "").trim();
  if (!raw) return false;
  const hit = (masterData || []).find(
    (m) =>
      m.type?.toLowerCase() === "status" &&
      (m.label === raw || m.code === raw || m.label?.toLowerCase() === raw.toLowerCase())
  );
  if (hit && (hit.isTerminal === true || (hit as { isTerminal?: number }).isTerminal === 1)) {
    return true;
  }
  return STATUS_TERMINAL_FALLBACK.has(raw.toLowerCase());
}

/** Overdue = dueDate sebelum hari ini (lokal) dan status belum terminal. */
export function isIssueOverdue(
  task: Task,
  masterData: MasterData[],
  now: Date = new Date()
): boolean {
  if (!task?.dueDate) return false;
  const due = new Date(task.dueDate);
  if (Number.isNaN(due.getTime())) return false;
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (due.getTime() >= todayStart.getTime()) return false;
  if (isStatusTerminal(task.status, masterData)) return false;
  return true;
}

function asSnapshot(raw: unknown): IssueFilterSnapshot | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const filters: IssueFilterValues = {};
  const rawFilters =
    o.filters && typeof o.filters === "object"
      ? (o.filters as Record<string, unknown>)
      : (o as Record<string, unknown>);
  const fieldAliases: Record<IssueFilterField, string> = {
    status: "status",
    priority: "priority",
    type: "type",
    assignee: "assignee",
    reporter: "reporter",
    category: "category",
    sprint: "sprint",
    label: "label",
    environment: "environment",
    projectRisk: "projectRisk",
    release: "release",
    resolution: "resolution",
    storyPoints: "storyPoints",
    progress: "progress",
  };
  for (const [field, alias] of Object.entries(fieldAliases) as [
    IssueFilterField,
    string,
  ][]) {
    const value = rawFilters[field] ?? rawFilters[alias];
    if (Array.isArray(value)) {
      filters[field] = value.filter((item): item is string => typeof item === "string");
    } else if (typeof value === "string" && value !== "All") {
      filters[field] = [value];
    }
  }

  const dateRanges: IssueDateRanges = {};
  const rawRanges =
    o.dateRanges && typeof o.dateRanges === "object"
      ? (o.dateRanges as Record<string, unknown>)
      : {};
  for (const field of ["startDate", "endDate", "dueDate", "updated", "created"] as const) {
    const value = rawRanges[field];
    if (value && typeof value === "object") {
      const range = value as Record<string, unknown>;
      dateRanges[field] = {
        from: typeof range.from === "string" ? range.from : "",
        to: typeof range.to === "string" ? range.to : "",
      };
    }
  }

  const legacyDateType = typeof o.dateType === "string" ? o.dateType : "";
  const legacyStart = typeof o.startDate === "string" ? o.startDate : "";
  const legacyEnd = typeof o.endDate === "string" ? o.endDate : "";
  const dateFieldAliases: Record<string, IssueDateField> = {
    startDate: "startDate",
    endDate: "endDate",
    dueDate: "dueDate",
    updatedAt: "updated",
    createdAt: "created",
  };
  if ((legacyStart || legacyEnd) && legacyDateType !== "any") {
    const field = dateFieldAliases[legacyDateType] || "dueDate";
    dateRanges[field] = { from: legacyStart, to: legacyEnd };
  }

  return {
    search: typeof o.search === "string" ? o.search : "",
    filters,
    dateRanges,
    ...(legacyDateType === "any" && (legacyStart || legacyEnd)
      ? { legacyDateRange: { from: legacyStart, to: legacyEnd } }
      : {}),
    overdue: o.overdue === true,
  };
}

export function loadSessionFilters(projectId: string): IssueFilterSnapshot | null {
  if (typeof localStorage === "undefined" || !projectId) return null;
  try {
    const raw = localStorage.getItem(sessionKey(projectId));
    if (!raw) return null;
    return asSnapshot(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function saveSessionFilters(projectId: string, snapshot: IssueFilterSnapshot): void {
  if (typeof localStorage === "undefined" || !projectId) return;
  try {
    localStorage.setItem(sessionKey(projectId), JSON.stringify(snapshot));
  } catch {
    /* quota / private mode — abaikan */
  }
}

export function loadNamedFilters(projectId: string): SavedIssueFilter[] {
  if (typeof localStorage === "undefined" || !projectId) return [];
  try {
    const raw = localStorage.getItem(namedKey(projectId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((row: unknown) => {
        if (!row || typeof row !== "object") return null;
        const r = row as Record<string, unknown>;
        const snap = asSnapshot(r.snapshot);
        if (!snap || typeof r.id !== "string" || typeof r.name !== "string") return null;
        return {
          id: r.id,
          name: r.name,
          createdAt: typeof r.createdAt === "string" ? r.createdAt : new Date().toISOString(),
          snapshot: snap,
        } satisfies SavedIssueFilter;
      })
      .filter((x): x is SavedIssueFilter => Boolean(x));
  } catch {
    return [];
  }
}

function saveNamedFilters(projectId: string, list: SavedIssueFilter[]): void {
  if (typeof localStorage === "undefined" || !projectId) return;
  try {
    localStorage.setItem(namedKey(projectId), JSON.stringify(list));
  } catch {
    /* abaikan */
  }
}

export function upsertNamedFilter(
  projectId: string,
  name: string,
  snapshot: IssueFilterSnapshot
): SavedIssueFilter[] {
  const trimmed = name.trim();
  if (!trimmed) return loadNamedFilters(projectId);
  const list = loadNamedFilters(projectId);
  const existing = list.find((f) => f.name.toLowerCase() === trimmed.toLowerCase());
  if (existing) {
    existing.snapshot = snapshot;
    existing.createdAt = new Date().toISOString();
  } else {
    list.push({
      id: crypto.randomUUID(),
      name: trimmed,
      createdAt: new Date().toISOString(),
      snapshot,
    });
  }
  saveNamedFilters(projectId, list);
  return list;
}

export function deleteNamedFilter(projectId: string, id: string): SavedIssueFilter[] {
  const next = loadNamedFilters(projectId).filter((f) => f.id !== id);
  saveNamedFilters(projectId, next);
  return next;
}
