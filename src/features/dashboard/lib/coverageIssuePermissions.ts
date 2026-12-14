import {
  canEditIssue,
  canManageIssue,
  isUserAssignee,
  isUserReporter,
} from "../../issues/issuePermissions";
import type { Task } from "../../../types";
import type { CoverageEditField } from "../types";
import type { IssuePermissionContext } from "../../issues/issuePermissions";

export function canEditCoverageIssue(
  issue: Task | null | undefined,
  field: CoverageEditField,
  context: IssuePermissionContext
): boolean {
  if (!issue) return false;

  const isOwner = isUserAssignee(issue, context) || isUserReporter(issue, context);
  if (
    !context.hasPermission(
      context.userRole,
      "issueList",
      "update",
      isOwner,
      context.currentUserProfile?.permissions
    )
  ) {
    return false;
  }

  return field === "assigneeId" || field === "sprintId"
    ? canManageIssue(issue, context)
    : canEditIssue(issue, context);
}
