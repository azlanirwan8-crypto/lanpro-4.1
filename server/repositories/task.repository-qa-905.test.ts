jest.mock("../../src/lib/db", () => ({
  __esModule: true,
  default: { getConnection: jest.fn() },
}));

import db from "../../src/lib/db";
import { qaRepository } from "./qa.repository";
import { taskRepository } from "./task.repository";

const qa = {
  caseIds: ["case-1"],
  taskKey: "PRJ-1",
  userId: "tester",
  updaterName: "Tester",
};

function connection(caseStatus: string, updated = true) {
  const mock = {
    beginTransaction: jest.fn().mockResolvedValue(undefined),
    commit: jest.fn().mockResolvedValue(undefined),
    rollback: jest.fn().mockResolvedValue(undefined),
    release: jest.fn(),
    query: jest
      .fn()
      .mockResolvedValueOnce([[{ id: "case-1", status: caseStatus }]])
      .mockResolvedValueOnce([updated ? [{ id: "task-1" }] : []]),
  };
  (db.getConnection as jest.Mock).mockResolvedValue(mock);
  return mock;
}

afterEach(() => jest.restoreAllMocks());

test("stores Retest and its execution log in the same transaction as the task", async () => {
  const mock = connection("Failed");
  const retest = jest.spyOn(qaRepository, "transitionTestCaseToRetest").mockResolvedValue();
  await expect(
    taskRepository.updateTaskWithVersionLock(
      "task-1",
      "project-1",
      [{ field: "status", val: "ready_for_retest" }],
      1,
      { ...qa, mode: "retest", status: "ready_for_retest" }
    )
  ).resolves.toBe(true);
  expect(retest).toHaveBeenCalledWith(
    mock,
    "project-1",
    "case-1",
    "PRJ-1",
    "tester",
    "Tester",
    "ready_for_retest"
  );
  expect(mock.commit).toHaveBeenCalledTimes(1);
  expect(mock.rollback).not.toHaveBeenCalled();
});

test("does not close the task if the locked QA result is no longer Passed", async () => {
  const mock = connection("Failed");
  await expect(
    taskRepository.updateTaskWithVersionLock(
      "task-1",
      "project-1",
      [{ field: "status", val: "done" }],
      1,
      { ...qa, mode: "complete", status: "done" }
    )
  ).resolves.toBe(false);
  expect(mock.query).toHaveBeenCalledTimes(1);
  expect(mock.rollback).toHaveBeenCalledTimes(1);
  expect(mock.commit).not.toHaveBeenCalled();
});

test("leaves the QA case intact on a task version conflict", async () => {
  const mock = connection("Failed", false);
  const retest = jest.spyOn(qaRepository, "transitionTestCaseToRetest");
  await expect(
    taskRepository.updateTaskWithVersionLock(
      "task-1",
      "project-1",
      [{ field: "status", val: "ready_for_retest" }],
      1,
      { ...qa, mode: "retest", status: "ready_for_retest" }
    )
  ).resolves.toBe(false);
  expect(retest).not.toHaveBeenCalled();
  expect(mock.rollback).toHaveBeenCalledTimes(1);
});

test("creates ordinary issues without depending on the new QA column", async () => {
  const mock = connection("Pending");
  mock.query.mockReset().mockResolvedValue([[]]);
  await taskRepository.createTask("project-1", "tester", {
    title: "Ordinary bug",
    reporterId: "tester",
  });
  const insert = mock.query.mock.calls.find(([sql]) => sql.includes("INSERT INTO Tasks"));
  expect(insert?.[0]).not.toContain("qaOriginCaseId");
  expect(mock.commit).toHaveBeenCalledTimes(1);
});

test("rolls back a QA bug if its originating case could not be linked", async () => {
  const mock = connection("Pending");
  mock.query.mockReset().mockResolvedValue([[]]);
  await expect(
    taskRepository.createTask("project-1", "tester", {
      title: "QA bug",
      reporterId: "tester",
      qaOriginCaseId: "case-1",
    })
  ).rejects.toMatchObject({ code: "srv.qa_origin_case_unavailable" });
  const insert = mock.query.mock.calls.find(([sql]) => sql.includes("INSERT INTO Tasks"));
  expect(insert?.[0]).toContain("qaOriginCaseId");
  expect(insert?.[1]).toContain("case-1");
  expect(mock.rollback).toHaveBeenCalledTimes(1);
  expect(mock.commit).not.toHaveBeenCalled();
});
