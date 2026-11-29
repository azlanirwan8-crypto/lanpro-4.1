import type {
  IssueDateField,
  IssueFilterField,
  IssueFilterValues,
} from "../../src/types/issueListFilters";
import { ISSUE_PROGRESS_STAGES } from "../../src/lib/issueProgress";

export type IssueListFilterQuery = {
  filters?: IssueFilterValues;
  dateRanges?: Partial<Record<IssueDateField, { from: string; to: string }>>;
  legacyDateRange?: { from: string; to: string };
  overdue?: boolean;
  terminalStatuses?: string[];
};

const KOLOM_FILTER: Partial<Record<IssueFilterField, string>> = {
  status: "status",
  priority: "priority",
  type: "type",
  assignee: "assigneeId",
  reporter: "reporterId",
  category: "category",
  sprint: "sprintId",
  environment: "environment",
  projectRisk: "projectRisk",
  release: "release",
  resolution: "resolution",
  storyPoints: "storyPoints",
  progress: "status",
};

const KOLOM_TANGGAL: Record<IssueDateField, string> = {
  startDate: "startDate",
  endDate: "endDate",
  dueDate: "dueDate",
  updated: "updatedAt",
  created: "createdAt",
};

function tambahDaftarNilai(
  kolom: string,
  values: string[],
  params: unknown[],
  unassignedValue = false
): string {
  const normal = values.filter((value) => value !== "unassigned");
  const conditions: string[] = [];
  if (normal.length) {
    conditions.push(`${kolom} IN (?)`);
    params.push(normal);
  }
  if (unassignedValue && values.includes("unassigned")) {
    conditions.push(`(${kolom} IS NULL OR ${kolom} = '')`);
  }
  return conditions.length ? `(${conditions.join(" OR ")})` : "";
}

export function buildIssueListFilterWhere(
  query: IssueListFilterQuery,
  params: unknown[],
  excludeField?: IssueFilterField
): string[] {
  const clauses: string[] = [];
  const filters = query.filters || {};

  for (const [field, values] of Object.entries(filters) as [
    IssueFilterField,
    string[] | undefined,
  ][]) {
    if (field === excludeField || !values?.length) continue;

    if (field === "label") {
      clauses.push(
        `(${values
          .map(() => {
            params.push(null);
            return "labels::jsonb @> ?::jsonb";
          })
          .join(" OR ")})`
      );
      const start = params.length - values.length;
      values.forEach((value, index) => {
        params[start + index] = JSON.stringify([value]);
      });
      continue;
    }

    if (field === "sprint") {
      const hasBacklog = values.includes("Backlog");
      const sprintIds = values.filter((value) => value !== "Backlog");
      const parts: string[] = [];
      if (sprintIds.length) {
        parts.push("sprintId IN (?)");
        params.push(sprintIds);
      }
      if (hasBacklog) parts.push("(sprintId IS NULL OR sprintId = '')");
      if (parts.length) clauses.push(`(${parts.join(" OR ")})`);
      continue;
    }

    if (field === "progress") {
      const cases = ISSUE_PROGRESS_STAGES.filter((item) => values.includes(String(item.value)));
      const conditions = cases.map((item) => {
        params.push(item.statuses);
        return `LOWER(TRIM(COALESCE(status, ''))) IN (?)`;
      });
      if (values.includes("0")) {
        const allProgressStatuses = ISSUE_PROGRESS_STAGES.flatMap((item) => item.statuses);
        params.push(allProgressStatuses);
        conditions.push(
          `(status IS NULL OR LOWER(TRIM(COALESCE(status, ''))) NOT IN (?))`
        );
      }
      if (conditions.length) clauses.push(`(${conditions.join(" OR ")})`);
      continue;
    }

    if (field === "type") {
      const codes = values.map((value) => value.toLowerCase().replace(/[^a-z0-9]/g, ""));
      clauses.push("REGEXP_REPLACE(LOWER(COALESCE(type, '')), '[^a-z0-9]', '', 'g') IN (?)");
      params.push(codes);
      continue;
    }
    if (field === "storyPoints") {
      const clause = tambahDaftarNilai("storyPoints::text", values, params);
      const withUnassigned = values.includes("unassigned")
        ? [clause, "storyPoints IS NULL"].filter(Boolean).join(" OR ")
        : clause;
      if (withUnassigned) clauses.push(`(${withUnassigned})`);
      continue;
    }

    const column = KOLOM_FILTER[field];
    if (!column) continue;
    const clause = tambahDaftarNilai(column, values, params, field === "assignee" || field === "reporter");
    if (clause) clauses.push(clause);
  }

  for (const [field, range] of Object.entries(query.dateRanges || {}) as [
    IssueDateField,
    { from: string; to: string },
  ][]) {
    const column = KOLOM_TANGGAL[field];
    const clausesRange: string[] = [];
    if (range.from) {
      clausesRange.push(`NULLIF(${column}::text, '')::date >= ?::date`);
      params.push(range.from);
    }
    if (range.to) {
      clausesRange.push(`NULLIF(${column}::text, '')::date <= ?::date`);
      params.push(range.to);
    }
    if (clausesRange.length) clauses.push(`(${clausesRange.join(" AND ")})`);
  }

  if (query.legacyDateRange && (query.legacyDateRange.from || query.legacyDateRange.to)) {
    const anyDates = ["startDate", "endDate", "dueDate", "createdAt"];
    const perField = anyDates.map((column) => {
      const bounds: string[] = [];
      if (query.legacyDateRange?.from) {
        bounds.push(`NULLIF(${column}::text, '')::date >= ?::date`);
        params.push(query.legacyDateRange.from);
      }
      if (query.legacyDateRange?.to) {
        bounds.push(`NULLIF(${column}::text, '')::date <= ?::date`);
        params.push(query.legacyDateRange.to);
      }
      return `(${bounds.join(" AND ")})`;
    });
    clauses.push(`(${perField.join(" OR ")})`);
  }

  if (query.overdue) {
    const terminalStatuses = (query.terminalStatuses || []).map((status) =>
      status.toLowerCase()
    );
    const notTerminal = terminalStatuses.length
      ? "LOWER(TRIM(COALESCE(status, ''))) NOT IN (?)"
      : "TRUE";
    if (terminalStatuses.length) params.push(terminalStatuses);
    clauses.push(
      `(NULLIF(dueDate::text, '')::date < CURRENT_DATE AND ${notTerminal})`
    );
  }

  return clauses;
}

export function issueFilterOptionExpression(field: IssueFilterField): string | null {
  if (field === "label") return "jsonb_array_elements_text(labels::jsonb)";
  if (field === "type") {
    return "REGEXP_REPLACE(LOWER(COALESCE(type, '')), '[^a-z0-9]', '', 'g')";
  }
  if (field === "progress") {
    const stages = ISSUE_PROGRESS_STAGES.map(
      (stage) =>
        `WHEN LOWER(TRIM(COALESCE(status, ''))) IN (${stage.statuses
          .map((status) => `'${status}'`)
          .join(", ")}) THEN '${stage.value}'`
    );
    return `CASE ${stages.join(" ")} ELSE '0' END`;
  }
  if (field === "storyPoints") return "storyPoints::text";
  if (field === "sprint") return "COALESCE(NULLIF(sprintId, ''), 'Backlog')";
  return KOLOM_FILTER[field] || null;
}

export function issueFilterOptionValues(
  field: IssueFilterField,
  values: Array<string | null | undefined>
): string[] {
  const normalized = values
    .filter((value): value is string => value !== null && value !== undefined && value !== "")
    .map(String);
  const includesUnassigned =
    ["assignee", "reporter", "storyPoints"].includes(field) &&
    values.some((value) => value === null || value === undefined || value === "");
  return Array.from(new Set([...normalized, ...(includesUnassigned ? ["unassigned"] : [])])).sort(
    (a, b) => a.localeCompare(b)
  );
}
