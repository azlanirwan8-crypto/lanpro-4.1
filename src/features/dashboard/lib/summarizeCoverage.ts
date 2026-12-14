import type { MasterData, Sprint, Task } from "../../../types";
import { kunciJenisIsu } from "../../../lib/jenisIsu";
import { statusSelesai } from "../../../lib/statusSelesai";
import { cariMaster, warnaDariMaster } from "../../../lib/warnaLabel";

export interface CoverageSegment {
  key: string;
  label: string;
  color: string;
  issues: Task[];
}

export interface CoverageRow {
  id: string;
  label: string;
  status?: Sprint["status"];
  isUnassigned?: boolean;
  total: number;
  done: number;
  epics: number;
  segments: CoverageSegment[];
}

export function summarizeCoverage(
  projectTasks: Task[],
  sprintTasks: Task[],
  sprints: Sprint[],
  masterData: MasterData[],
  sprintIdTerpilih?: string | null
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
    id,
    label,
    status,
    total: 0,
    done: 0,
    epicIds: new Set<string>(),
    issues: [] as Task[],
  });
  const add = (row: ReturnType<typeof group>, task: Task) => {
    const epic = nearestEpic(task);
    if (epic && (!sprintIdTerpilih || taskById.get(epic)?.sprintId === sprintIdTerpilih)) {
      row.epicIds.add(epic);
    }
    if (epicIds.has(task.id)) return;
    row.issues.push(task);
    row.total += 1;
    if (statusSelesai(task.status, masterData)) row.done++;
  };
  const finish = ({ epicIds, issues, ...row }: ReturnType<typeof group>): CoverageRow => {
    const segments = new Map<string, CoverageSegment>();
    const epics = [...epicIds].flatMap((id) => taskById.get(id) ?? []);
    for (const issue of [...epics, ...issues]) {
      const key = kunciJenisIsu(masterData, issue.type);
      const existing = segments.get(key);
      if (existing) {
        existing.issues.push(issue);
      } else {
        segments.set(key, {
          key,
          label: cariMaster(masterData, "issue_type", issue.type)?.label ?? issue.type ?? "",
          color: warnaDariMaster(masterData, "issue_type", issue.type),
          issues: [issue],
        });
      }
    }
    return {
      ...row,
      epics: epicIds.size,
      isUnassigned: row.id === "unassigned" || row.id === "sprint-analysis",
      segments: [...segments.values()].sort((a, b) => a.label.localeCompare(b.label)),
    };
  };

  const sprintRows = new Map(
    sprints.map((sprint) => [sprint.id, group(sprint.id, sprint.name, sprint.status)])
  );
  const sprintAnalysisRow = group("sprint-analysis", "");
  const seenSprintTasks = new Set<string>();
  for (const task of sprintTasks) {
    if (seenSprintTasks.has(task.id)) continue;
    seenSprintTasks.add(task.id);
    const row = task.sprintId ? sprintRows.get(task.sprintId) : undefined;
    if (row) {
      add(row, task);
    } else if (!epicIds.has(task.id)) {
      add(sprintAnalysisRow, task);
    }
  }
  const sprintCoverage = [...sprintRows.values()].map(finish);
  if (sprintAnalysisRow.total > 0) sprintCoverage.push(finish(sprintAnalysisRow));

  const releaseRows = new Map<string, ReturnType<typeof group>>();
  const releaseTasks = sprintIdTerpilih
    ? new Map(sprintTasks.map((task) => [task.id, task])).values()
    : taskById.values();
  for (const task of releaseTasks) {
    const release = (task.release || "").trim();
    if (!release && epicIds.has(task.id)) continue;
    const master = cariMaster(masterData, "release", release);
    const id = release
      ? "release-" + (master?.code || master?.label || release).trim().toLowerCase()
      : "unassigned";
    const existing = releaseRows.get(id) ?? group(id, master?.label || release);
    add(existing, task);
    releaseRows.set(id, existing);
  }

  return {
    sprints: sprintCoverage,
    releases: [...releaseRows.values()]
      .map(finish)
      .sort(
        (a, b) =>
          Number(a.isUnassigned) - Number(b.isUnassigned) ||
          a.label.localeCompare(b.label, undefined, { numeric: true })
      ),
  };
}
