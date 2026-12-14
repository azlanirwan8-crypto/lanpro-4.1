import type { Task } from "../../../types";
import type { IssuePermissionContext } from "../../issues/issuePermissions";
import { canEditCoverageIssue } from "./coverageIssuePermissions";

const issue = { id: "task-1", assigneeId: "legacy-user-name" } as Task;

function context(username: string, hasPermission: IssuePermissionContext["hasPermission"]) {
  return {
    userRole: "user",
    currentUserProfile: { uid: "user-1", username, role: "user" },
    user: { uid: "user-1", username, role: "user" },
    hasPermission,
  } as IssuePermissionContext;
}

it("uses the Issue List identity match for legacy username assignees", () => {
  const hasPermission = jest.fn((_role, _module, _action, isOwner) => isOwner);

  expect(canEditCoverageIssue(issue, "status", context("legacy-user-name", hasPermission))).toBe(
    true
  );
  expect(hasPermission).toHaveBeenCalledWith("user", "issueList", "update", true, undefined);
});

it("keeps assignment changes restricted to issue managers", () => {
  const hasPermission = jest.fn((_role, _module, _action, isOwner) => isOwner);

  expect(
    canEditCoverageIssue(issue, "assigneeId", context("legacy-user-name", hasPermission))
  ).toBe(false);
});

it("lets the assignee update Release while reserving Sprint reassignment for the reporter or system admin", () => {
  const hasPermission = jest.fn((_role, _module, _action, isOwner) => isOwner);
  const actor = context("legacy-user-name", hasPermission);
  expect(canEditCoverageIssue(issue, "release", actor)).toBe(true);
  expect(canEditCoverageIssue(issue, "sprintId", actor)).toBe(false);
  expect(
    canEditCoverageIssue({ ...issue, reporterId: "legacy-user-name" }, "sprintId", actor)
  ).toBe(true);
});
