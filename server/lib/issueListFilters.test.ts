import { buildIssueListFilterWhere } from "./issueListFilters";

describe("issue list filters (#888)", () => {
  it("uses OR within a column and AND between columns", () => {
    const params: unknown[] = [];

    const clauses = buildIssueListFilterWhere(
      {
        filters: {
          status: ["todo", "doing"],
          priority: ["high"],
        },
      },
      params
    );

    expect(clauses).toEqual(["(status IN (?))", "(priority IN (?))"]);
    expect(params).toEqual([["todo", "doing"], ["high"]]);
  });

  it("omits the opened column from cascading options but keeps other filters", () => {
    const params: unknown[] = [];

    const clauses = buildIssueListFilterWhere(
      {
        filters: {
          status: ["todo"],
          priority: ["high", "medium"],
        },
      },
      params,
      "status"
    );

    expect(clauses).toEqual(["(priority IN (?))"]);
    expect(params).toEqual([["high", "medium"]]);
  });

  it("keeps date bounds and overdue conditions in the same filter conjunction", () => {
    const params: unknown[] = [];

    const clauses = buildIssueListFilterWhere(
      {
        dateRanges: { dueDate: { from: "2026-01-01", to: "2026-01-31" } },
        overdue: true,
        terminalStatuses: ["done", "closed"],
      },
      params
    );

    expect(clauses).toEqual([
      "(NULLIF(dueDate::text, '')::date >= ?::date AND NULLIF(dueDate::text, '')::date <= ?::date)",
      "(NULLIF(dueDate::text, '')::date < CURRENT_DATE AND LOWER(TRIM(COALESCE(status, ''))) NOT IN (?))",
    ]);
    expect(params).toEqual(["2026-01-01", "2026-01-31", ["done", "closed"]]);
  });
});
