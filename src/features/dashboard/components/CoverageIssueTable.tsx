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
}

export function CoverageIssueTable({ issues, masterData, projectMembers = [] }: Props) {
  const { t } = useTranslation();
  const assigneeLabel = coverageAssigneeLabel(projectMembers);

  return (
    <div className="max-h-[65vh] min-h-0 overflow-auto">
      <ResponsiveTable
        scroll={false}
        className="text-xs [border-collapse:separate] border-spacing-0"
      >
        <thead>
          <tr>
            <th scope="col">{t("dashboard.coverageIssueName")}</th>
            <th scope="col">{t("issueColumns.status")}</th>
            <th scope="col">{t("issueColumns.priority")}</th>
            <th scope="col">{t("issueColumns.startDate")}</th>
            <th scope="col">{t("issueColumns.endDate")}</th>
            <th scope="col">{t("issueColumns.assignee")}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border-divider">
          {issues.map((issue) => {
            return (
              <tr key={issue.id}>
                <th scope="row" className="max-w-72 break-words">
                  {issue.title}
                </th>
                <td>
                  <LabelChip
                    kelompok="status"
                    nilai={issue.status}
                    masterData={masterData}
                    kosong={empty}
                  />
                </td>
                <td>
                  <LabelChip
                    kelompok="priority"
                    nilai={issue.priority}
                    masterData={masterData}
                    kosong={empty}
                  />
                </td>
                <td className="whitespace-nowrap tabular-nums">{formatDate(issue.startDate)}</td>
                <td className="whitespace-nowrap tabular-nums">{formatDate(issue.endDate)}</td>
                <td className="whitespace-nowrap">{assigneeLabel(issue)}</td>
              </tr>
            );
          })}
        </tbody>
      </ResponsiveTable>
    </div>
  );
}
