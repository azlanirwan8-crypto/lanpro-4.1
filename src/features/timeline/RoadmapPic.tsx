import React from "react";
import { UserRound } from "lucide-react";
import { useTranslation } from "react-i18next";
import { UserAvatar } from "../../components/ui/UserAvatar";
import type { Task, User } from "../../types";

const key = (id: string) => (id.includes("@") ? id.toLowerCase() : id);

export function indexMembers(projectMembers: User[] = [], allUsers: User[] = []) {
  const members = new Map<string, User>();
  for (const user of [...allUsers, ...projectMembers]) {
    for (const id of [user.uid, user.id, user.email, user.username]) {
      if (id) members.set(key(String(id).trim()), user);
    }
  }
  return members;
}

export function RoadmapPic({ task, members }: { task: Task; members: Map<string, User> }) {
  const { t } = useTranslation();
  const primary = task.assigneeId?.trim();
  const email = task.assigneeEmail?.trim();
  const ids = [
    primary && members.has(key(primary)) ? primary : email || primary,
    ...(Array.isArray(task.assignees) ? task.assignees : []),
  ];
  const people = new Map<string, User | undefined>();
  for (const id of ids) {
    if (typeof id !== "string" || !id.trim()) continue;
    const identifier = key(id.trim());
    const user = members.get(identifier);
    people.set(user?.uid || user?.id || identifier, user);
  }
  if (!people.size) {
    const label = t("roadmap.unassigned");
    return (
      <span
        role="img"
        aria-label={label}
        title={label}
        className="flex size-[24px] items-center justify-center rounded-full border border-dashed border-border-divider text-content-muted"
      >
        <UserRound className="size-3.5" aria-hidden="true" />
      </span>
    );
  }
  const entries = [...people];
  const limit = entries.length > 2 ? 1 : 2;
  return (
    <div className="flex -space-x-1">
      {entries.slice(0, limit).map(([id, user]) => (
        <UserAvatar key={id} uid={id} user={user} size="sm" className="w-[24px] h-[24px]" />
      ))}
      {entries.length > limit && (
        <span
          className="flex size-[24px] items-center justify-center rounded-full bg-surface-muted text-[10px] text-content-secondary"
          title={entries
            .slice(limit)
            .map(([, u]) => u?.displayName || u?.name || u?.username || u?.email || "User")
            .join(", ")}
        >
          +{entries.length - limit}
        </span>
      )}
    </div>
  );
}
