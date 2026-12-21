import { moveIssue, moveBody, listMoveTargets } from "./issue-move.controller";
import db from "../../src/lib/db";
import { userRepository } from "../repositories/user.repository";
jest.mock("../../src/lib/db", () => ({
  __esModule: true,
  default: { getConnection: jest.fn(), query: jest.fn() },
}));
jest.mock("../repositories/user.repository", () => ({
  userRepository: { findByIdOrUid: jest.fn() },
}));
jest.mock("../repositories/master-data.repository", () => ({
  masterDataRepository: { findAll: async () => [] },
}));

const body = {
  id: "t",
  parentId: "p",
  version: 1,
  targetId: "q",
  targetParentId: null,
  position: "inside",
};
async function setup({ fail = false, actor = "me", target = "q", dated = false } = {}) {
  const emit = jest.fn();
  const req = {
    app: { get: () => ({ to: () => ({ emit }) }) },
    params: { projectId: "project" },
    user: { uid: actor },
    body: { ...body, targetId: target },
  };
  const res = { json: jest.fn(), status: jest.fn().mockReturnThis() };
  const next = jest.fn();
  const conn = {
    beginTransaction: jest.fn(),
    query: jest.fn(async (sql: string, _params: unknown[]) => {
      if (sql.includes("FOR UPDATE"))
        return [
          [
            { id: "p", type: "epic" },
            { id: "q", type: "epic" },
            {
              id: "t",
              type: "task",
              assigneeId: "me",
              parentId: "p",
              version: 1,
              orderIndex: 1,
              startDate: dated ? "2026-01-01" : null,
            },
          ],
        ];
      if (sql.includes("INSERT INTO AuditLogs") && fail) throw new Error("audit failed");
      if (sql.startsWith("SELECT")) return [[{ startDate: "2026-02-01" }]];
      return [[]];
    }),
    commit: jest.fn(),
    rollback: jest.fn(),
    release: jest.fn(),
  };
  (db.getConnection as jest.Mock).mockResolvedValue(conn);
  (userRepository.findByIdOrUid as jest.Mock).mockResolvedValue({
    id: "internal",
    uid: actor,
    role: "user",
  });
  await moveIssue(req as any, res as any, next);
  return { res, conn, next, emit };
}
it("records the resolved actor and parent change before committing and broadcasting", async () => {
  const { conn, res, emit, next } = await setup();
  expect(next).not.toHaveBeenCalled();
  expect(conn.query).toHaveBeenCalledWith(expect.stringContaining("FOR UPDATE"), ["project"]);
  expect(conn.query).toHaveBeenCalledWith(expect.stringContaining("SET parentId"), [
    "q",
    0,
    "project",
    "t",
  ]);
  expect(conn.query).toHaveBeenCalledWith(
    expect.stringContaining("INSERT INTO AuditLogs"),
    expect.arrayContaining(["internal", "project", "t"])
  );
  expect(conn.commit).toHaveBeenCalledTimes(1);
  expect(conn.commit.mock.invocationCallOrder[0]).toBeLessThan(emit.mock.invocationCallOrder[0]);
  expect(res.json).toHaveBeenCalledWith(
    expect.objectContaining({ data: expect.objectContaining({ parentId: "q" }) })
  );
});
it("rolls back both changes on audit failure", async () => {
  const { conn, next, emit } = await setup({ fail: true });
  expect(next).toHaveBeenCalledWith(expect.any(Error));
  expect(conn.rollback).toHaveBeenCalled();
  expect(conn.release).toHaveBeenCalled();
  expect(conn.commit).not.toHaveBeenCalled();
  expect(emit).not.toHaveBeenCalled();
});
it.each([
  [{ actor: "other" }, 403],
  [{ target: "foreign" }, 409],
  [{ dated: true }, 400],
] as const)("rejects %j without writing", async (params, status) => {
  const { conn, res } = await setup(params);
  expect(res.status).toHaveBeenCalledWith(status);
  expect(conn.query.mock.calls.some(([sql]) => sql.startsWith("UPDATE"))).toBe(false);
  expect(conn.rollback).toHaveBeenCalled();
});
it("does not accept project or sprint overrides", () => {
  expect(moveBody.safeParse({ ...body, projectId: "other", sprintId: "foreign" }).success).toBe(
    false
  );
});
it("restricts destination results to the current project", async () => {
  (db.query as jest.Mock).mockResolvedValue([[]]);
  await listMoveTargets(
    { params: { projectId: "project" } } as any,
    { json: jest.fn() } as any,
    jest.fn()
  );
  expect(db.query).toHaveBeenCalledWith(expect.stringContaining("WHERE projectId = ?"), [
    "project",
  ]);
});
