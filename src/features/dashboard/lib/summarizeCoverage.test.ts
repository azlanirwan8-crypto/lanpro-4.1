import { summarizeCoverage } from "./summarizeCoverage";
import type { MasterData, Sprint, Task } from "../../../types";

describe("summarizeCoverage", () => {
  it("counts nested tasks once, recognizes terminal MasterData status, and counts unique epics", () => {
    const tasks = [
      { id: "e", type: "epic", release: "R1" },
      { id: "a", type: "task", parentId: "e", sprintId: "s", release: "R1", status: "todo" },
      { id: "b", type: "task", parentId: "a", sprintId: "s", release: "r1", status: "verified" },
    ] as Task[];
    const masterData = [
      { id: "epic", type: "issue_type", label: "Epic", code: "epic", color: "#653cad", order: 0 },
      { id: "complete", type: "status", label: "Verified", code: "verified", isTerminal: true, order: 0 },
      { id: "open", type: "status", label: "To Do", code: "todo", isTerminal: false, order: 1 },
      { id: "r1", type: "release", label: "R1", code: "r1", order: 0 },
    ] as MasterData[];
    const result = summarizeCoverage(
      tasks,
      [...tasks, tasks[1]],
      [{ id: "s", name: "Sprint" }] as Sprint[],
      masterData
    );
    expect(result.sprints[0]).toMatchObject({ total: 2, done: 1, epics: 1 });
    expect(result.releases[0]).toMatchObject({ total: 2, done: 1, epics: 1, id: "release-r1" });
    expect(result.releases).toHaveLength(1);
    for (const row of [result.sprints[0], result.releases[0]]) {
      const epic = row.segments.find((segment) => segment.key === "epic");
      expect(epic?.color).toBe("#653cad");
      expect(epic?.issues.map((issue) => issue.id)).toEqual(["e"]);
      expect(row.segments.find((segment) => segment.key === "task")?.issues.map((issue) => issue.id))
        .toEqual(["a", "b"]);
    }
  });
});
