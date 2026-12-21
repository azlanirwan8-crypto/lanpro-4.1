import { isValid, parseISO, startOfDay } from "date-fns";
import { kunciJenisIsu } from "../../../lib/jenisIsu";
import { statusSelesai } from "../../../lib/statusSelesai";
import type { MasterData, Task } from "../../../types";
import type { Milestone } from "../../timeline/milestone.service";

export interface RoadmapScope {
  projectId?: string;
  tasks: Task[];
  master: MasterData[];
  sprintId: string | null;
  mine: boolean;
}
export interface RoadmapRow {
  id: string;
  name: string;
  key?: string;
  start?: Date;
  end?: Date;
  progress: number | null;
  done: number;
  total: number;
  milestones: Milestone[];
}
export function calendarDate(value: Task["startDate"]): Date | undefined {
  if (!value) return;
  const date =
    typeof value === "string" ? parseISO(value.slice(0, 10)) : (value.toDate?.() ?? value);
  if (isValid(date)) return startOfDay(date);
}

export function roadmapRows(
  { projectId, tasks, master, sprintId, mine }: RoadmapScope,
  milestones: Milestone[]
) {
  if (!projectId) return [];
  const scoped = tasks.filter((t) => t.projectId === projectId);
  const epics = scoped.filter(
    (t) => kunciJenisIsu(master, t.type) === "epic" || t.category?.toLowerCase() === "epic"
  );
  const lookup = new Map<string, Task>();
  const normalize = (id: string) => id.trim().toLowerCase();
  for (const epic of epics) {
    lookup.set(normalize(epic.id), epic);
    if (epic.key) lookup.set(normalize(epic.key), epic);
  }
  const byId = new Map(milestones.filter((m) => m.projectId === projectId).map((m) => [m.id, m]));
  const visible = new Set<string>();
  const groups = new Map<string, Task[]>();

  const epicSet = new Set(epics);
  for (const task of scoped) {
    if (sprintId && task.sprintId !== sprintId) continue;
    if (task.milestoneId) visible.add(task.milestoneId);
    if (epicSet.has(task)) continue;
    const legacy = task as Task & { epicId?: string; linkedEpicId?: string };
    const parent = [task.parentId, legacy.epicId, legacy.linkedEpicId]
      .map((id) => id && lookup.get(normalize(String(id))))
      .find((e): e is Task => !!e);
    if (!parent) continue;
    const children = groups.get(parent.id) ?? [];
    children.push(task);
    groups.set(parent.id, children);
  }
  const linked = new Set<string>();
  const rows: RoadmapRow[] = [];
  for (const epic of epics) {
    const children = groups.get(epic.id) ?? [];
    if (sprintId && epic.sprintId !== sprintId && !children.length) continue;
    const total = children.length;
    const done = children.filter((t) => statusSelesai(t.status, master)).length;
    const progress = total
      ? Math.round((100 * done) / total)
      : statusSelesai(epic.status, master)
        ? 100
        : 0;
    const dates: Date[] = [];
    const marks = new Set<Milestone>();
    for (const task of [epic, ...children]) {
      const mark = task.milestoneId && byId.get(task.milestoneId);
      if (mark) {
        marks.add(mark);
        linked.add(mark.id);
      }
      if (task === epic) continue;
      for (const d of [task.startDate, task.endDate ?? task.dueDate]) {
        const day = calendarDate(d);
        if (day) dates.push(day);
      }
    }
    dates.sort((a, b) => a.getTime() - b.getTime());
    const start = calendarDate(epic.startDate) ?? dates[0];
    const end = calendarDate(epic.endDate ?? epic.dueDate) ?? dates[dates.length - 1];
    rows.push({
      id: "epic:" + epic.id,
      key: epic.key,
      name: epic.title,
      start,
      end,
      done,
      total,
      progress,
      milestones: [...marks],
    });
  }
  for (const milestone of byId.values()) {
    if (linked.has(milestone.id) || ((mine || sprintId) && !visible.has(milestone.id))) continue;
    rows.push({
      id: "milestone:" + milestone.id,
      name: milestone.name,
      end: calendarDate(milestone.dueDate),
      done: 0,
      total: 0,
      progress: null,
      milestones: [],
    });
  }
  return rows;
}
