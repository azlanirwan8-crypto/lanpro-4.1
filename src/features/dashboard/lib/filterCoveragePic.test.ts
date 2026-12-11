import type { MasterData, Task, UserProfile } from "../../../types";
import type { CoverageRow } from "./summarizeCoverage";
import {
  coveragePicKey,
  filterCoverageRows,
  selectCoveragePic,
  updateCoveragePicSelection,
} from "./filterCoveragePic";

const member = {
  uid: "uid-reny",
  id: "profile-reny",
  email: "reny@example.test",
  displayName: "Reny Pratama",
} as UserProfile;

it("keeps per-card selections independent and resets them when the project changes", () => {
  const sprint = updateCoveragePicSelection({ cards: {} }, "project-1", "sprint", "uid-reny");
  const release = updateCoveragePicSelection(sprint, "project-1", "release", "uid-andi");
  const newProject = updateCoveragePicSelection(release, "project-2", "status", "uid-andi");
  const cleared = updateCoveragePicSelection(newProject, "project-2", "status", "");

  expect(release.cards).toEqual({ sprint: "uid-reny", release: "uid-andi" });
  expect(newProject.cards).toEqual({ status: "uid-andi" });
  expect(cleared.cards).toEqual({});
});

it("uses a stable member key and includes multi-assigned issues only once", () => {
  const issues = [
    { id: "multi", assignees: ["uid-reny", "profile-reny"] },
    { id: "email", assigneeEmail: "RENY@example.test" },
    { id: "other", assigneeId: "uid-andi" },
  ] as Task[];

  expect(coveragePicKey(member)).toBe("uid-reny");
  expect(selectCoveragePic(issues, member).map((issue) => issue.id)).toEqual(["multi", "email"]);
});

it("recomputes filtered chart counts without mutating the source rows", () => {
  const done = { id: "done", type: "task", status: "done", assigneeId: "uid-reny" } as Task;
  const other = { id: "other", type: "task", status: "todo", assigneeId: "uid-andi" } as Task;
  const epic = { id: "epic", type: "epic", status: "todo", assigneeId: "uid-reny" } as Task;
  const row: CoverageRow = {
    id: "sprint-1",
    label: "Sprint 1",
    total: 2,
    done: 1,
    epics: 1,
    segments: [
      { key: "task", label: "Task", color: "blue", issues: [done, other] },
      { key: "epic", label: "Epic", color: "purple", issues: [epic] },
    ],
  };
  const masterData = [
    { type: "status", code: "done", label: "Done", isTerminal: true },
    { type: "status", code: "todo", label: "To Do", isTerminal: false },
  ] as MasterData[];

  const [filtered] = filterCoverageRows([row], member, masterData);

  expect(filtered.total).toBe(1);
  expect(filtered.done).toBe(1);
  expect(filtered.epics).toBe(1);
  expect(filtered.segments.flatMap((segment) => segment.issues.map((issue) => issue.id))).toEqual([
    "done",
    "epic",
  ]);
  expect(row.segments[0].issues).toEqual([done, other]);
});
