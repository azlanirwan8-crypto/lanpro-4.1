jest.mock("../repositories/task.repository", () => ({
  taskRepository: { findIssueListFilterOptions: jest.fn() },
}));

jest.mock("../repositories/user.repository", () => ({
  userRepository: { findByIdOrUid: jest.fn() },
}));

import type { Response } from "express";
import { taskFilterController } from "./task-filter.controller";
import { taskRepository } from "../repositories/task.repository";
import { userRepository } from "../repositories/user.repository";
import type { AuthenticatedRequest } from "../types/express";

const mockTaskFilterOptions = taskRepository.findIssueListFilterOptions as jest.Mock;
const mockFindUser = userRepository.findByIdOrUid as jest.Mock;

function responseMock() {
  const res = {
    status: jest.fn().mockReturnThis(),
    json: jest.fn(),
  };
  return res as unknown as Response & typeof res;
}

afterEach(() => jest.clearAllMocks());

describe("taskFilterController.listFilterOptions", () => {
  it("uses the verified caller's identity when My Tasks is enabled", async () => {
    mockFindUser.mockResolvedValue({
      id: "user-1",
      uid: "uid-1",
      email: "user@example.test",
    });
    mockTaskFilterOptions.mockResolvedValue(["Open"]);
    const req = {
      params: { projectId: "project-1" },
      query: {
        filterOptionsFor: "status",
        mineOnly: "true",
        filters: { filters: { priority: ["high"] } },
      },
      user: { id: "user-1", uid: "uid-1", email: "user@example.test" },
    } as unknown as AuthenticatedRequest;
    const res = responseMock();

    await taskFilterController.listFilterOptions(req, res);

    expect(mockFindUser).toHaveBeenCalledWith("user-1");
    expect(mockTaskFilterOptions).toHaveBeenCalledWith(
      "project-1",
      "status",
      undefined,
      req.query.filters,
      ["user-1", "uid-1", "user@example.test"]
    );
    expect(res.json).toHaveBeenCalledWith({ status: "success", data: ["Open"] });
  });

  it("rejects a request without a filter column", async () => {
    const req = {
      params: { projectId: "project-1" },
      query: {},
    } as unknown as AuthenticatedRequest;
    const res = responseMock();

    await taskFilterController.listFilterOptions(req, res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(mockTaskFilterOptions).not.toHaveBeenCalled();
  });
});
