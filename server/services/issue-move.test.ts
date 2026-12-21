import { planMove, type MoveRow } from "./issue-move";
const task = (
  id: string,
  parentId: string | null = null,
  type = "task",
  orderIndex = 0
): MoveRow => ({
  id,
  parentId,
  type,
  orderIndex,
  version: 1,
  sprintId: "s",
  startDate: null,
  endDate: null,
});
const a = task("a", null, "epic"),
  b = task("b", null, "epic"),
  c = task("c", "a"),
  d = task("d", "c", "subtask"),
  e = task("e", "b"),
  f = task("f", "b");
const rows = [a, b, c, d, e, f];
const input = {
  id: "c",
  parentId: "a",
  targetId: "b",
  targetParentId: null,
  position: "inside" as const,
  version: 1,
};
const plan = (
  change: Partial<Parameters<typeof planMove>[1]> = {},
  allowed = (row: MoveRow) => Boolean(row)
) => planMove(rows, { ...input, ...change }, allowed, (t) => t === "epic");
it("moves a branch across epics and returns a versioned inverse", () => {
  const result = plan();
  expect(result).toMatchObject({
    parentId: "b",
    orderIndex: 1,
    undo: { position: "inside", targetId: "a", version: 2, parentId: "b" },
  });
  expect(d.parentId).toBe("c");
  if ("error" in result) throw Error();
  const updated = [a, b, d, e, f, { ...c, version: 2, parentId: "b", orderIndex: 1 }];
  expect(
    planMove(
      updated,
      result.undo,
      () => true,
      () => false
    )
  ).toMatchObject({ parentId: "a" });
});
it("moves a subtask to another branch or root", () => {
  expect(plan({ id: "d", parentId: "c", targetId: "e", targetParentId: "b" })).toMatchObject({
    parentId: "e",
  });
  expect(plan({ id: "d", parentId: "c", targetId: null, position: "root" })).toMatchObject({
    parentId: null,
  });
});
it.each(["before", "after"] as const)("inserts %s a sibling with tied positions", (position) => {
  const r = plan({ position, targetId: position === "before" ? "f" : "e", targetParentId: "b" });
  expect(r).toMatchObject({ parentId: "b", orderIndex: 1, shifts: [{ id: "f", orderIndex: 2 }] });
});
it("reorders epics only at root", () => {
  expect(plan({ id: "b", parentId: null, position: "before", targetId: "a" })).toMatchObject({
    parentId: null,
    orderIndex: -1,
  });
  expect(plan({ id: "a", parentId: null })).toMatchObject({ error: "epic" });
});
it("guards identity, project, stale revisions and ancestry", () => {
  expect(plan({}, () => false)).toMatchObject({ status: 403 });
  expect(plan({ targetId: "foreign" })).toMatchObject({ status: 409 });
  expect(plan({ version: 2 })).toMatchObject({ status: 409 });
  expect(plan({ parentId: "b" })).toMatchObject({ status: 409 });
  expect(plan({ targetId: "c" })).toMatchObject({ error: "cycle" });
  expect(plan({ targetId: "d", targetParentId: "c" })).toMatchObject({ error: "cycle" });
  expect(plan({ targetId: "d", targetParentId: "c", position: "after" })).toMatchObject({
    error: "cycle",
  });
});
it("does not renumber another user's protected slots", () => {
  expect(
    plan({ targetId: "e", targetParentId: "b", position: "after" }, (row) => row === c)
  ).toMatchObject({ status: 403 });
});
