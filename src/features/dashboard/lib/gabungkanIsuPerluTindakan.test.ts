import type { Task } from "../../../types";
import { gabungkanIsuPerluTindakan } from "./gabungkanIsuPerluTindakan";

const task = (id: string): Task =>
  ({
    id,
    projectId: "project-1",
    key: id.toUpperCase(),
    title: id,
    status: "Open",
    type: "task",
    priority: "Low",
    createdAt: "",
    updatedAt: "",
  }) as Task;

describe("gabungkanIsuPerluTindakan", () => {
  it("deduplicates tasks present in both lists while preserving both reasons", () => {
    const result = gabungkanIsuPerluTindakan(
      [task("shared"), task("blocked")],
      [task("shared"), task("overdue")]
    );

    expect(result.map(({ id, isBlocked, isOverdue }) => ({ id, isBlocked, isOverdue }))).toEqual([
      { id: "shared", isBlocked: true, isOverdue: true },
      { id: "blocked", isBlocked: true, isOverdue: false },
      { id: "overdue", isBlocked: false, isOverdue: true },
    ]);
  });
});
