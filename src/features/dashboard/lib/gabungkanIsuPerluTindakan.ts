import type { Task } from "../../../types";

export type IsuPerluTindakan = Task & {
  isBlocked: boolean;
  isOverdue: boolean;
};

export function gabungkanIsuPerluTindakan(
  blockedTasks: Task[],
  overdueTasks: Task[]
): IsuPerluTindakan[] {
  const issuesById = new Map<string, IsuPerluTindakan>();

  for (const issue of blockedTasks) {
    const existing = issuesById.get(issue.id);
    issuesById.set(issue.id, {
      ...existing,
      ...issue,
      isBlocked: true,
      isOverdue: existing?.isOverdue ?? false,
    });
  }

  for (const issue of overdueTasks) {
    const existing = issuesById.get(issue.id);
    issuesById.set(issue.id, {
      ...existing,
      ...issue,
      isBlocked: existing?.isBlocked ?? Boolean(issue.isBlocked),
      isOverdue: true,
    });
  }

  return [...issuesById.values()];
}
