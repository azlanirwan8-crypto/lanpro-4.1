import type { MasterData, Task } from "../../../types";
import type { IssueDateField } from "../../../types/issueListFilters";
import { cocokJenisIsu } from "../../../lib/jenisIsu";
import { issueProgressForStatus } from "../../../lib/issueProgress";
import { isIssueOverdue, type IssueFilterSnapshot } from "./issueFilterSnapshot";

const FIELD_TO_TASK_DATE: Record<IssueDateField, keyof Task> = {
  startDate: "startDate",
  endDate: "endDate",
  dueDate: "dueDate",
  updated: "updatedAt",
  created: "createdAt",
};

function dateMatches(value: unknown, from: string, to: string): boolean {
  if (!value) return false;
  const date = new Date(value as string | number | Date);
  if (Number.isNaN(date.getTime())) return false;
  const fromTime = from ? new Date(`${from}T00:00:00`).getTime() : Number.NEGATIVE_INFINITY;
  const toTime = to ? new Date(`${to}T23:59:59.999`).getTime() : Number.POSITIVE_INFINITY;
  return date.getTime() >= fromTime && date.getTime() <= toTime;
}

export function matchesIssueFilters(
  task: Task,
  masterData: MasterData[],
  snapshot: IssueFilterSnapshot
): boolean {
  const query = snapshot.search.trim().toLowerCase();
  if (
    query &&
    !(task.title || "").toLowerCase().includes(query) &&
    !(task.key || "").toLowerCase().includes(query)
  ) {
    return false;
  }

  const selected = (field: keyof NonNullable<IssueFilterSnapshot["filters"]>) =>
    snapshot.filters[field] || [];
  if (selected("status").length && !selected("status").includes(task.status)) return false;
  if (selected("priority").length && !selected("priority").includes(task.priority)) return false;
  if (
    selected("type").length &&
    !selected("type").some((type) => cocokJenisIsu(masterData, task.type, type))
  )
    return false;
  if (selected("assignee").length) {
    const values = selected("assignee");
    if (
      !(values.includes("unassigned") && !task.assigneeId) &&
      !values.some((id) => id !== "unassigned" && task.assigneeId === id)
    )
      return false;
  }
  if (
    selected("reporter").length &&
    !selected("reporter").includes(task.reporterId || "unassigned")
  )
    return false;
  if (selected("category").length && !selected("category").includes(task.category || ""))
    return false;
  if (selected("sprint").length) {
    const values = selected("sprint");
    if (
      !(values.includes("Backlog") && !task.sprintId) &&
      !values.some((id) => id !== "Backlog" && task.sprintId === id)
    )
      return false;
  }
  if (
    selected("label").length &&
    !selected("label").some((label) => Array.isArray(task.labels) && task.labels.includes(label))
  )
    return false;
  if (
    selected("environment").length &&
    !selected("environment").includes(task.environment || "")
  )
    return false;
  if (
    selected("projectRisk").length &&
    !selected("projectRisk").includes(task.projectRisk || "")
  )
    return false;
  if (selected("release").length && !selected("release").includes(task.release || "")) return false;
  if (
    selected("resolution").length &&
    !selected("resolution").includes(task.resolution || "")
  )
    return false;
  if (
    selected("storyPoints").length &&
    !selected("storyPoints").includes(
      task.storyPoints === null || task.storyPoints === undefined
        ? "unassigned"
        : String(task.storyPoints)
    )
  )
    return false;
  if (
    selected("progress").length &&
    !selected("progress").includes(String(issueProgressForStatus(task.status)))
  )
    return false;

  for (const [field, range] of Object.entries(snapshot.dateRanges)) {
    if (!range.from && !range.to) continue;
    const taskField = FIELD_TO_TASK_DATE[field as IssueDateField];
    if (!dateMatches(task[taskField], range.from, range.to)) return false;
  }
  if (snapshot.legacyDateRange && (snapshot.legacyDateRange.from || snapshot.legacyDateRange.to)) {
    const legacyFields: IssueDateField[] = ["startDate", "endDate", "dueDate", "created"];
    if (
      !legacyFields.some((field) => {
        const range = snapshot.legacyDateRange!;
        return dateMatches(task[FIELD_TO_TASK_DATE[field]], range.from, range.to);
      })
    )
      return false;
  }
  return !snapshot.overdue || isIssueOverdue(task, masterData);
}
