import { taskListQuerySchema } from "./pagination.schema";

describe("task list filter query schema (#888)", () => {
  it("leaves an omitted filter payload undefined so the repository keeps its unfiltered path", () => {
    const parsed = taskListQuerySchema.parse({ rootsOnly: "1" });

    expect(parsed.filters).toBeUndefined();
  });

  it("accepts multi-select values and date ranges", () => {
    const parsed = taskListQuerySchema.parse({
      filters: JSON.stringify({
        filters: { status: ["todo", "doing"] },
        dateRanges: { dueDate: { from: "2026-01-01", to: "2026-01-31" } },
      }),
    });

    expect(parsed.filters?.filters.status).toEqual(["todo", "doing"]);
    expect(parsed.filters?.dateRanges.dueDate).toEqual({
      from: "2026-01-01",
      to: "2026-01-31",
    });
  });

  it("rejects unknown columns and malformed filter JSON", () => {
    expect(
      taskListQuerySchema.safeParse({
        filters: JSON.stringify({ filters: { unknown: ["value"] } }),
      }).success
    ).toBe(false);
    expect(taskListQuerySchema.safeParse({ filters: "{" }).success).toBe(false);
    expect(
      taskListQuerySchema.safeParse({
        filters: JSON.stringify({ dateRanges: { dueDate: { from: "2026-02-31" } } }),
      }).success
    ).toBe(false);
  });
});
