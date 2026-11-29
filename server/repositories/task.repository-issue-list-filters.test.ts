jest.mock("../../src/lib/db", () => ({
  __esModule: true,
  default: { getConnection: jest.fn(), query: jest.fn() },
}));

import db from "../../src/lib/db";
import { taskRepository } from "./task.repository";

const baris = (rows: any[]) => [rows, []];

afterEach(() => jest.restoreAllMocks());

describe("Issue List server filters (#888)", () => {
  it("counts matching roots before pagination and returns their matching paths", async () => {
    const calls: { sql: string; params: unknown[] }[] = [];
    (db.getConnection as jest.Mock).mockResolvedValue({
      query: async (sql: string, params: unknown[]) => {
        calls.push({ sql, params: params ?? [] });
        if (/COUNT\(\*\)/i.test(sql)) return baris([{ total: 3 }]);
        if (/ORDER BY t\.orderIndex/i.test(sql)) return baris([{ id: "root-1" }]);
        if (/SELECT DISTINCT up\.nodeId AS id/i.test(sql)) {
          return baris([{ id: "root-1" }, { id: "child-1" }]);
        }
        return baris([]);
      },
      release: jest.fn(),
    });
    const selected = jest.spyOn(taskRepository, "findTasksWithRelations").mockResolvedValue([]);

    const result = await taskRepository.findIssueListPage(
      "project-1",
      { page: 2, limit: 1, offset: 1 },
      undefined,
      undefined,
      { filters: { status: ["todo", "doing"], priority: ["high"] } }
    );

    const count = calls.find((call) => /COUNT\(\*\)/i.test(call.sql))!;
    const page = calls.find((call) => /ORDER BY t\.orderIndex/i.test(call.sql))!;
    expect(count.sql).toContain("status IN (?)");
    expect(count.sql).toContain("priority IN (?)");
    expect(count.params).toEqual([
      "project-1",
      ["todo", "doing"],
      ["high"],
      "project-1",
    ]);
    expect(page.params.slice(-2)).toEqual([1, 1]);
    expect(result.total).toBe(3);
    expect(selected).toHaveBeenCalledWith(
      "project-1",
      new Set(["root-1", "child-1"])
    );
  });

  it("returns cascading options with the current column excluded", async () => {
    const calls: { sql: string; params: unknown[] }[] = [];
    (db.getConnection as jest.Mock).mockResolvedValue({
      query: async (sql: string, params: unknown[]) => {
        calls.push({ sql, params: params ?? [] });
        return baris([{ value: "todo" }, { value: "doing" }]);
      },
      release: jest.fn(),
    });

    const options = await taskRepository.findIssueListFilterOptions(
      "project-1",
      "status",
      undefined,
      { filters: { status: ["todo"], priority: ["high"] } }
    );

    expect(options).toEqual(["doing", "todo"]);
    expect(calls).toHaveLength(1);
    expect(calls[0].sql).not.toContain("status IN (?)");
    expect(calls[0].sql).toContain("priority IN (?)");
    expect(calls[0].params).toEqual(["project-1", ["high"]]);
  });
});
