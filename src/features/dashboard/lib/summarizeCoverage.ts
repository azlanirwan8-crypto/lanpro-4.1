import type { MasterData, Sprint, Task } from "../../../types";
import { kunciJenisIsu } from "../../../lib/jenisIsu";
import { statusSelesai } from "../../../lib/statusSelesai";
import { cariMaster } from "../../../lib/warnaLabel";

export interface CoverageRow {
  id: string;
  label: string;
  status?: Sprint["status"];
  isUnassigned?: boolean;
  releaseValues: string[];
  total: number;
  done: number;
  epics: number;
}

export function summarizeCoverage(
  projectTasks: Task[],
  sprintTasks: Task[],
  sprints: Sprint[],
  masterData: MasterData[]
) {
  const taskById = new Map(projectTasks.map((task) => [task.id, task]));
  const epicIds = new Set(
    [...taskById.values()]
      .filter((task) => kunciJenisIsu(masterData, task.type) === "epic")
      .map((task) => task.id)
  );
  const epicByTask = new Map<string, string | undefined>();
  const nearestEpic = (task: Task) => {
    const visited = new Set<string>();
    let current: Task | undefined = task;
    let epic: string | undefined;
    while (current && !visited.has(current.id)) {
      if (epicIds.has(current.id)) {
        epic = current.id;
        break;
      }
      if (epicByTask.has(current.id)) {
        epic = epicByTask.get(current.id);
        break;
      }
      visited.add(current.id);
      current = current.parentId ? taskById.get(current.parentId) : undefined;
    }
    for (const id of visited) epicByTask.set(id, epic);
    return epic;
  };

  const group = (id: string, label: string, status?: Sprint["status"]) => ({
    id, label, status, total: 0, done: 0, epicIds: new Set<string>(), releaseValues: new Set<string>(),
  });
  const add = (row: ReturnType<typeof group>, task: Task) => {
    const epic = nearestEpic(task);
    if (epic) row.epicIds.add(epic);
    if (epicIds.has(task.id)) return;
    row.total += 1;
    if (statusSelesai(task.status, masterData)) row.done += 1;
  };
  const finish = ({ epicIds, releaseValues, ...row }: ReturnType<typeof group>): CoverageRow => ({
    ...row,
    epics: epicIds.size,
    releaseValues: [...releaseValues],
    isUnassigned: row.id === "unassigned",
  });

  const sprintRows = new Map(sprints.map((sprint) => [sprint.id, group(sprint.id, sprint.name, sprint.status)]));
  const seenSprintTasks = new Set<string>();
  for (const task of sprintTasks) {
    if (seenSprintTasks.has(task.id)) continue;
    seenSprintTasks.add(task.id);
    const row = task.sprintId ? sprintRows.get(task.sprintId) : undefined;
    if (row) add(row, task);
  }

  const releaseRows = new Map<string, ReturnType<typeof group>>();
  for (const task of taskById.values()) {
    const raw = task.release || "";
    const release = raw.trim();
    if (!release && epicIds.has(task.id)) continue;
    const master = cariMaster(masterData, "release", release);
    const id = release ? "release-" + (master?.code || master?.label || release).trim().toLowerCase() : "unassigned";
    const existing = releaseRows.get(id) ?? group(id, master?.label || release);
    if (release) existing.releaseValues.add(raw);
    add(existing, task);
    releaseRows.set(id, existing);
  }

  return {
    sprints: [...sprintRows.values()].map(finish),
    releases: [...releaseRows.values()].map(finish).sort((a, b) =>
      Number(a.isUnassigned) - Number(b.isUnassigned) || a.label.localeCompare(b.label, undefined, { numeric: true })
    ),
  };
}

