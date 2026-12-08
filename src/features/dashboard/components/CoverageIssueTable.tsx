import { useState, type ReactNode } from "react";
import { Pencil } from "lucide-react";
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

  const cell = (issue: Task, field: CoverageEditField, label: string, value: ReactNode) => {
    if (!saveIssue || !canEditIssue?.(issue, field)) return value;
    if (active?.id === issue.id && active.label === label) {
      return (
        <CoverageCellEditor
          issue={issue}
          field={field}
          label={label}
          masterData={masterData}
          projectMembers={projectMembers}
          save={saveIssue}
          onClose={() => setActive(null)}
        />
      );
    }
    return (
      <button
        type="button"
        className="group/cell inline-flex items-center gap-2 text-left"
        aria-label={t("dashboard.coverageEditField", { field: label, issue: issue.title })}
        disabled={Boolean(active)}
        onClick={() => setActive({ id: issue.id, label })}
      >
        {value}
        <Pencil
          aria-hidden="true"
          className="size-3 shrink-0 text-content-muted opacity-0 group-hover/cell:opacity-100 group-focus-visible/cell:opacity-100"
        />
      </button>
    );
  };

  return (
    <div className="max-h-[65vh] min-h-0 overflow-auto">
      <ResponsiveTable
        scroll={false}
        className="text-xs [border-collapse:separate] border-spacing-0"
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
                  {cell(issue, "dates", t("issueColumns.startDate"), formatDate(issue.startDate))}
                </td>
                <td className="whitespace-nowrap tabular-nums">
                  {cell(issue, "dates", t("issueColumns.endDate"), formatDate(issue.endDate))}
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
