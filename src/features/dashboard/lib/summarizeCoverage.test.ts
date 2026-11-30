import { summarizeCoverage } from "./summarizeCoverage";
import type { MasterData, Sprint, Task } from "../../../types";

describe("summarizeCoverage", () => {
  it("counts tasks once and their parent epic separately for sprint and release", () => {
    const tasks = [
      { id: "e", type: "epic", release: "R1" },
      { id: "a", type: "task", parentId: "e", sprintId: "s", release: "R1", status: "todo" },
      { id: "b", type: "task", parentId: "a", sprintId: "s", release: "R1", status: "todo" },
    ] as Task[];
    const result = summarizeCoverage(tasks, [...tasks, tasks[1]], [{ id: "s", name: "Sprint" }] as Sprint[], [] as MasterData[]);
    expect(result.sprints[0]).toMatchObject({ total: 2, epics: 1 });
    expect(result.releases[0]).toMatchObject({ total: 2, epics: 1 });
  });
});
