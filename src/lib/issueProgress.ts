export const ISSUE_PROGRESS_STAGES = [
  { value: 100, statuses: ["done", "selesai", "completed", "closed"] },
  { value: 75, statuses: ["code review", "review", "testing"] },
  { value: 50, statuses: ["in progress", "dikerjakan", "doing"] },
] as const;

export function issueProgressForStatus(status: string | undefined | null): number {
  const normalized = (status || "").toLowerCase().trim();
  const stage = ISSUE_PROGRESS_STAGES.find((entry) =>
    entry.statuses.some((value) => value === normalized)
  );
  return stage?.value ?? 0;
}
