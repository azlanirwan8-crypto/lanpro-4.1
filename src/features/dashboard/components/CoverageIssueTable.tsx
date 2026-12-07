import { format, isValid, parseISO } from "date-fns";
import { useTranslation } from "react-i18next";
import { ResponsiveTable } from "../../../components/ResponsiveTable";
import { LabelChip } from "../../../components/ui/CommonComponents";
import { kunciAssigneeOrang } from "../../../lib/tugasSaya";
import type { MasterData, Task, UserProfile } from "../../../types";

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
  const membersByKey = new Map<string, UserProfile>();
  for (const member of projectMembers) {
    const { id, email } = kunciAssigneeOrang(member);
    for (const key of id) membersByKey.set(key, member);
    if (email) membersByKey.set(email, member);
  }

  return (
    <div className="min-w-[48rem]">
      <ResponsiveTable scroll={false} className="text-xs">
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
            const keys = [
              issue.assigneeId,
              ...(Array.isArray(issue.assignees) ? issue.assignees : []),
              issue.assigneeEmail,
            ];
            const members = new Set<UserProfile>();
            for (const key of keys) {
              if (typeof key !== "string") continue;
              const value = key.trim();
              const member =
                membersByKey.get(value) ??
                (value.includes("@") ? membersByKey.get(value.toLowerCase()) : undefined);
              if (member) members.add(member);
            }
            const names = [...members]
              .map((member) => member.displayName || member.name || member.username)
              .filter(Boolean);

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
                <td className="max-w-56 break-words">{names.join(", ") || empty}</td>
              </tr>
            );
          })}
        </tbody>
      </ResponsiveTable>
    </div>
  );
}
