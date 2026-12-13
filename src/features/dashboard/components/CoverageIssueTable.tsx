import "./CoverageIssueTable.css";
import { useRef, useState, type ReactNode } from "react";
import { CoveragePickerCell } from "./CoveragePickerCell";
import { CoverageCellEditor } from "./CoverageCellEditor";
import type { CoverageEditField, CanEditCoverageIssue, SaveCoverageIssue } from "../types";
import { format, isValid, parseISO } from "date-fns";
import { useTranslation } from "react-i18next";
import { ResponsiveTable } from "../../../components/ResponsiveTable";
import { LabelChip } from "../../../components/ui/CommonComponents";
import type { MasterData, Task, UserProfile } from "../../../types";
import { coverageAssigneeLabel } from "../lib/coverageAssigneeLabel";

const empty = "—";

function formatDate(value: unknown) {
  const date =
    typeof value === "string"
      ? parseISO(value)
      : typeof value === "number"
        ? new Date(value)
        : value;
  return date instanceof Date && isValid(date) ? format(date, "dd/MM/yyyy") : empty;
}

interface Props {
  issues: Task[];
  masterData?: MasterData[];
  projectMembers?: UserProfile[];
  canEditIssue?: CanEditCoverageIssue;
  saveIssue?: SaveCoverageIssue;
}

export function CoverageIssueTable({
  issues,
  masterData,
  projectMembers = [],
  canEditIssue,
  saveIssue,
}: Props) {
  const { t } = useTranslation();
  const assigneeLabel = coverageAssigneeLabel(projectMembers);
  const [active, setActive] = useState<{ id: string; label: string } | null>(null);

  const saving = useRef(false);
  const [pending, setPending] = useState(false);
  const save: SaveCoverageIssue = async (id, field, value) => {
    if (!saveIssue || saving.current) return false;
    saving.current = true;
    setPending(true);
    try {
      return await saveIssue(id, field, value);
    } finally {
      saving.current = false;
      setPending(false);
    }
  };

  const cell = (
    issue: Task,
    field: CoverageEditField,
    label: string,
    value: ReactNode,
    dateField?: "startDate" | "endDate"
  ) => {
    if (!saveIssue || !canEditIssue?.(issue, field)) return value;
    const picker =
      dateField ??
      (field === "status" || field === "priority" || field === "assigneeId" ? field : null);
    if (picker) {
      return (
        <CoveragePickerCell
          issue={issue}
          field={picker}
          label={label}
          masterData={masterData}
          projectMembers={projectMembers}
          save={save}
          disabled={pending || Boolean(active)}
        />
      );
    }
    if (active?.id === issue.id && active.label === label) {
      return (
        <CoverageCellEditor
          issue={issue}
          label={label}
          save={save}
          onClose={() => setActive(null)}
        />
      );
    }
    return (
      <button
        type="button"
        className="rounded text-left hover:text-primary hover:underline focus-visible:outline-2 focus-visible:outline-primary"
        aria-label={t("dashboard.coverageEditField", { field: label, issue: issue.title })}
        disabled={pending || Boolean(active)}
        onClick={() => setActive({ id: issue.id, label })}
      >
        {value}
      </button>
    );
  };

  return (
    <div className="isolate max-h-[65vh] min-h-0 overflow-auto">
      <ResponsiveTable
        scroll={false}
        className="coverage-issue-table text-xs [border-collapse:separate] border-spacing-0"
      >
        <thead>
          <tr>
            <th scope="col" className="whitespace-nowrap">
              {t("dashboard.coverageIssueName")}
            </th>
            <th scope="col" className="whitespace-nowrap">
              {t("issueColumns.status")}
            </th>
            <th scope="col" className="whitespace-nowrap">
              {t("issueColumns.priority")}
            </th>
            <th scope="col" className="whitespace-nowrap">
              {t("issueColumns.startDate")}
            </th>
            <th scope="col" className="whitespace-nowrap">
              {t("issueColumns.endDate")}
            </th>
            <th scope="col" className="whitespace-nowrap">
              {t("issueColumns.assignee")}
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border-divider">
          {issues.map((issue) => {
            return (
              <tr key={issue.id}>
                <th scope="row" className="max-w-72 break-words">
                  {cell(issue, "title", t("dashboard.coverageIssueName"), issue.title)}
                </th>
                <td className="whitespace-nowrap">
                  {cell(
                    issue,
                    "status",
                    t("issueColumns.status"),
                    <LabelChip
                      kelompok="status"
                      nilai={issue.status}
                      masterData={masterData}
                      kosong={empty}
                    />
                  )}
                </td>
                <td className="whitespace-nowrap">
                  {cell(
                    issue,
                    "priority",
                    t("issueColumns.priority"),
                    <LabelChip
                      kelompok="priority"
                      nilai={issue.priority}
                      masterData={masterData}
                      kosong={empty}
                    />
                  )}
                </td>
                <td className="whitespace-nowrap tabular-nums">
                  {cell(
                    issue,
                    "dates",
                    t("issueColumns.startDate"),
                    formatDate(issue.startDate),
                    "startDate"
                  )}
                </td>
                <td className="whitespace-nowrap tabular-nums">
                  {cell(
                    issue,
                    "dates",
                    t("issueColumns.endDate"),
                    formatDate(issue.endDate),
                    "endDate"
                  )}
                </td>
                <td className="whitespace-nowrap">
                  {cell(issue, "assigneeId", t("issueColumns.assignee"), assigneeLabel(issue))}
                </td>
              </tr>
            );
          })}
        </tbody>
      </ResponsiveTable>
    </div>
  );
}
