import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { format, isValid, parseISO } from "date-fns";
import { StyledDropdown } from "../../../components/ui/CommonComponents";
import { LanproDatePicker } from "../../../components/ui/LanproDatePicker";
import { cariMaster } from "../../../lib/warnaLabel";
import { kunciAssigneeOrang } from "../../../lib/tugasSaya";
import { adalahLingkupTerkunci } from "../../../lib/sprintLingkup";
import type { MasterData, Sprint, Task, UserProfile } from "../../../types";
import { coverageAssigneeLabel } from "../lib/coverageAssigneeLabel";
import type { CoverageEditValue, SaveCoverageIssue } from "../types";

type PickerField =
  "status" | "priority" | "assigneeId" | "startDate" | "endDate" | "sprintId" | "release";

const skin =
  "min-w-max whitespace-nowrap rounded border border-transparent hover:border-border-divider hover:bg-surface-muted";

function dateValue(value: Task["startDate"]) {
  const date = typeof value === "string" ? parseISO(value) : value;
  return date instanceof Date && isValid(date) ? format(date, "yyyy-MM-dd") : "";
}

function memberValue(member: UserProfile) {
  return member.uid || member.id || member.email || "";
}

interface Props {
  issue: Task;
  field: PickerField;
  label: string;
  masterData?: MasterData[];
  projectMembers: UserProfile[];
  sprints: Sprint[];
  save: SaveCoverageIssue;
  disabled: boolean;
}

export function CoveragePickerCell({
  issue,
  field,
  label,
  masterData,
  projectMembers,
  sprints,
  save,
  disabled,
}: Props) {
  const { t } = useTranslation();
  const [retry, setRetry] = useState<CoverageEditValue | null>(null);
  const busy = useRef(false);
  const dates = field === "startDate" || field === "endDate";
  const accessibleName = t("dashboard.coverageEditField", { field: label, issue: issue.title });
  const persist = async (value: CoverageEditValue) => {
    if (busy.current) return;
    busy.current = true;
    setRetry(null);
    try {
      if (!(await save(issue.id, dates ? "dates" : field, value))) setRetry(value);
    } catch {
      setRetry(value);
    } finally {
      busy.current = false;
    }
  };

  if (dates) {
    return (
      <>
        <LanproDatePicker
          ariaLabel={accessibleName}
          value={dateValue(issue[field])}
          placeholder="—"
          disabled={disabled}
          className="w-fit"
          buttonClassName={skin + " bg-transparent shadow-none px-2 py-1"}
          onChange={(value) =>
            void persist({
              startDate: (field === "startDate" ? value : dateValue(issue.startDate)) || null,
              endDate: (field === "endDate" ? value : dateValue(issue.endDate)) || null,
            })
          }
        />
        {retry !== null && <RetrySave onRetry={() => void persist(retry)} disabled={disabled} />}
      </>
    );
  }

  const member = field === "assigneeId";
  const sprintField = field === "sprintId";
  const participants = member ? projectMembers : [];
  const currentKeys = member
    ? [
        issue.assigneeId,
        ...(Array.isArray(issue.assignees) ? issue.assignees : []),
        issue.assigneeEmail,
      ].filter((value): value is string => typeof value === "string" && Boolean(value.trim()))
    : [];
  const assignee = participants.find((person) => {
    const { id, email } = kunciAssigneeOrang(person);
    return currentKeys.some((key) => id.includes(key.trim()) || key.trim().toLowerCase() === email);
  });
  const selected = member || sprintField ? undefined : cariMaster(masterData, field, issue[field]);
  const value = member
    ? assignee
      ? memberValue(assignee)
      : issue.assigneeId || issue.assigneeEmail || ""
    : selected?.code || selected?.label || issue[field] || "";
  const options = member
    ? [
        { id: "", label: t("newTask.unassigned") },
        ...participants.flatMap((person) => {
          const id = memberValue(person);
          return id ? [{ id, label: person.displayName || person.name || person.email || id }] : [];
        }),
      ]
    : sprintField
      ? [
          { id: "", label: t("issueDetail.noSprintAssigned") },
          ...sprints
            .filter((sprint) => !adalahLingkupTerkunci(sprint.status))
            .map((sprint) => ({
              id: sprint.id,
              label: sprint.name,
            })),
        ]
      : [
          ...(field === "release" ? [{ id: "", label: t("planning.noRelease") }] : []),
          ...(masterData ?? [])
            .filter((item) => item.type === field && (field !== "release" || item.code))
            .map(({ code, label, color, icon }) => ({ id: code || label, label, color, icon })),
        ];

  return (
    <>
      <StyledDropdown
        ariaLabel={accessibleName}
        displayLabel={member && assignee ? coverageAssigneeLabel(projectMembers)(issue) : undefined}
        value={value}
        options={options}
        onChange={(next) => {
          if (next !== value) void persist(next);
        }}
        type={member ? "member" : sprintField ? "sprint" : field}
        members={participants}
        masterData={masterData}
        disabled={disabled}
        className="w-fit min-w-max"
        buttonClassName={skin}
        polos
      />
      {retry !== null && <RetrySave onRetry={() => void persist(retry)} disabled={disabled} />}
    </>
  );
}

function RetrySave({ onRetry, disabled }: { onRetry: () => void; disabled: boolean }) {
  const { t } = useTranslation();
  return (
    <span role="alert" className="flex items-center gap-2 whitespace-normal text-danger-text">
      {t("dashboard.coverageSaveFailed")}
      <button
        type="button"
        disabled={disabled}
        className="text-primary underline"
        onClick={onRetry}
      >
        {t("dashboard.coverageRetry")}
      </button>
    </span>
  );
}
