export const ISSUE_FILTER_FIELDS = [
  "status",
  "priority",
  "type",
  "assignee",
  "reporter",
  "category",
  "sprint",
  "label",
  "environment",
  "projectRisk",
  "release",
  "resolution",
  "storyPoints",
  "progress",
] as const;

export type IssueFilterField = (typeof ISSUE_FILTER_FIELDS)[number];

export const ISSUE_DATE_FIELDS = [
  "startDate",
  "endDate",
  "dueDate",
  "updated",
  "created",
] as const;

export type IssueDateField = (typeof ISSUE_DATE_FIELDS)[number];

export type IssueDateRange = {
  from: string;
  to: string;
};

export type IssueFilterValues = Partial<Record<IssueFilterField, string[]>>;
export type IssueDateRanges = Partial<Record<IssueDateField, IssueDateRange>>;

export type IssueListFilterPayload = {
  filters?: IssueFilterValues;
  dateRanges?: IssueDateRanges;
  legacyDateRange?: IssueDateRange;
  overdue?: boolean;
  terminalStatuses?: string[];
};
