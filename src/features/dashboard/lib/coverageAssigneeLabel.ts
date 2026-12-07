import { kunciAssigneeOrang } from "../../../lib/tugasSaya";
import type { Task, UserProfile } from "../../../types";

export function coverageAssigneeLabel(projectMembers: UserProfile[] = []) {
  const membersByKey = new Map<string, UserProfile>();
  for (const member of projectMembers) {
    const { id, email } = kunciAssigneeOrang(member);
    for (const key of id) membersByKey.set(key, member);
    if (email) membersByKey.set(email, member);
  }

  return (issue: Task) => {
    const keys = [
      issue.assigneeId,
      ...(Array.isArray(issue.assignees) ? issue.assignees : []),
      issue.assigneeEmail,
    ];
    const members = new Set<UserProfile>();
    for (const key of keys) {
      if (typeof key !== "string") continue;
      const value = key.trim();
      const member =
        membersByKey.get(value) ??
        (value.includes("@") ? membersByKey.get(value.toLowerCase()) : undefined);
      if (member) members.add(member);
    }

    return (
      [...members]
        .map((member) => member.displayName || member.name || member.username)
        .filter(Boolean)
        .join(", ") || "—"
    );
  };
}
