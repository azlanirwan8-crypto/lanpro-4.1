import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { format, isValid, parseISO } from "date-fns";
import type { MasterData, Task, UserProfile } from "../../../types";
import { cariMaster } from "../../../lib/warnaLabel";
import { kunciAssigneeOrang } from "../../../lib/tugasSaya";
import type { CoverageEditField, CoverageEditValue, SaveCoverageIssue } from "../types";

const inputClass = "min-h-8 rounded border border-border-divider bg-surface px-2 text-content-body";

function dateInput(value: Task["startDate"]): string {
  const date = typeof value === "string" ? parseISO(value) : value;
  return date instanceof Date && isValid(date) ? format(date, "yyyy-MM-dd") : "";
}

interface Props {
  issue: Task;
  field: CoverageEditField;
  label: string;
  masterData?: MasterData[];
  projectMembers: UserProfile[];
  save: SaveCoverageIssue;
  onClose: () => void;
}

export function CoverageCellEditor({
  issue,
  field,
  label,
  masterData,
  projectMembers,
  save,
  onClose,
}: Props) {
  const { t } = useTranslation();
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const busy = useRef(false);
  const canonicalAssignee = (() => {
    if (field !== "assigneeId") return "";
    const keys = [
      issue.assigneeId,
      ...(Array.isArray(issue.assignees) ? issue.assignees : []),
      issue.assigneeEmail,
    ].filter((value): value is string => typeof value === "string" && value.trim() !== "");
    for (const member of projectMembers) {
      const { id, email } = kunciAssigneeOrang(member);
      if (
        keys.some((key) => {
          const normalized = key.trim();
          return id.includes(normalized) || (email !== null && normalized.toLowerCase() === email);
        })
      ) {
        return id[0] || "";
      }
    }
    return issue.assigneeId || issue.assigneeEmail || "";
  })();
  const choices =
    field === "assigneeId"
      ? [
          { value: "", label: t("newTask.unassigned") },
          ...projectMembers.flatMap((member) => {
            const value = member.uid || member.id || member.email;
            return value
              ? [{ value, label: member.displayName || member.name || member.email || value }]
              : [];
          }),
        ]
      : (masterData ?? [])
          .filter((item) => item.type === field)
          .map((item) => ({
            value: item.code || item.label,
            label: item.label,
          }));
  const current = field === "dates" ? undefined : issue[field];
  const selected =
    field === "status" || field === "priority" ? cariMaster(masterData, field, current) : undefined;
  const initial =
    selected?.code || selected?.label || (field === "assigneeId" ? canonicalAssignee : current);

  const persist = async (value: CoverageEditValue) => {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    setFailed(false);
    try {
      if (await save(issue.id, field, value)) onClose();
      else setFailed(true);
    } catch {
      setFailed(true);
    } finally {
      busy.current = false;
      setPending(false);
    }
  };

  return (
    <form
      className="flex min-w-max flex-col items-start gap-2"
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.stopPropagation();
          if (!busy.current) onClose();
        }
      }}
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        if (field === "dates") {
          void persist({
            startDate: String(form.get("startDate") || "") || null,
            endDate: String(form.get("endDate") || "") || null,
          });
        } else {
          const value = String(form.get("value") || "").trim();
          if (value || field === "assigneeId") void persist(value);
        }
      }}
    >
      {field === "dates" ? (
        <div className="flex flex-wrap gap-2">
          <label className="flex flex-col gap-1">
            {t("issueColumns.startDate")}
            <input
              autoFocus
              className={inputClass}
              type="date"
              name="startDate"
              defaultValue={dateInput(issue.startDate)}
              disabled={pending}
            />
          </label>
          <label className="flex flex-col gap-1">
            {t("issueColumns.endDate")}
            <input
              className={inputClass}
              type="date"
              name="endDate"
              defaultValue={dateInput(issue.endDate)}
              disabled={pending}
            />
          </label>
        </div>
      ) : field === "title" ? (
        <input
          autoFocus
          className={inputClass}
          aria-label={label}
          name="value"
          defaultValue={issue.title}
          required
          disabled={pending}
        />
      ) : (
        <select
          autoFocus
          className={inputClass}
          aria-label={label}
          name="value"
          defaultValue={initial}
          disabled={pending}
        >
          {!choices.some((option) => option.value === initial) && (
            <option value={initial} disabled>
              {initial || "—"}
            </option>
          )}
          {choices.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      )}
      <div className="flex items-center gap-3">
        <button type="submit" className="min-h-8 font-medium text-primary" disabled={pending}>
          {pending ? t("dashboard.coverageSaving") : t("dashboard.coverageSave")}
        </button>
        <button
          type="button"
          className="min-h-8 text-content-muted"
          onClick={onClose}
          disabled={pending}
        >
          {t("dashboard.coverageCancel")}
        </button>
      </div>
      {failed && (
        <p role="alert" className="text-danger-text">
          {t("dashboard.coverageSaveFailed")}
        </p>
      )}
    </form>
  );
}
