import { useEffect, useRef, useState } from "react";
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
  const [saved, setSaved] = useState(false);
  const [title, setTitle] = useState(issue.title);
  const [dates, setDates] = useState({
    startDate: dateInput(issue.startDate),
    endDate: dateInput(issue.endDate),
  });
  const busy = useRef(false);
  const titleSaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closeAfterSave = useRef(false);
  useEffect(
    () => () => {
      if (titleSaveTimer.current) clearTimeout(titleSaveTimer.current);
    },
    []
  );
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
  const [selectedValue, setSelectedValue] = useState(initial ?? "");

  const persist = async (value: CoverageEditValue, closeOnSuccess = true) => {
    if (busy.current) return false;
    busy.current = true;
    setPending(true);
    setFailed(false);
    setSaved(false);
    try {
      if (await save(issue.id, field, value)) {
        setSaved(true);
        if (closeOnSuccess || closeAfterSave.current) {
          closeAfterSave.current = false;
          onClose();
        }
        return true;
      }
      setFailed(true);
      return false;
    } catch {
      setFailed(true);
      return false;
    } finally {
      busy.current = false;
      setPending(false);
    }
  };
  const retry = () => {
    if (field === "dates") {
      void persist(
        {
          startDate: dates.startDate || null,
          endDate: dates.endDate || null,
        },
        false
      );
    } else if (field === "title") {
      void persist(title.trim());
    } else {
      void persist(selectedValue);
    }
  };

  return (
    <form
      className="flex min-w-max flex-col items-start gap-2"
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.stopPropagation();
          if (titleSaveTimer.current) {
            clearTimeout(titleSaveTimer.current);
            titleSaveTimer.current = null;
          }
          if (!busy.current) onClose();
        }
      }}
      onSubmit={(event) => {
        event.preventDefault();
        if (field === "title") {
          if (titleSaveTimer.current) {
            clearTimeout(titleSaveTimer.current);
            titleSaveTimer.current = null;
          }
          const value = title.trim();
          if (value && value !== issue.title) void persist(value);
          else if (!busy.current) onClose();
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
              value={dates.startDate}
              disabled={pending}
              onChange={(event) => {
                const next = { ...dates, startDate: event.target.value };
                setDates(next);
                void persist(
                  {
                    startDate: next.startDate || null,
                    endDate: next.endDate || null,
                  },
                  false
                );
              }}
            />
          </label>
          <label className="flex flex-col gap-1">
            {t("issueColumns.endDate")}
            <input
              className={inputClass}
              type="date"
              name="endDate"
              value={dates.endDate}
              disabled={pending}
              onChange={(event) => {
                const next = { ...dates, endDate: event.target.value };
                setDates(next);
                void persist(
                  {
                    startDate: next.startDate || null,
                    endDate: next.endDate || null,
                  },
                  false
                );
              }}
            />
          </label>
        </div>
      ) : field === "title" ? (
        <input
          autoFocus
          className={inputClass}
          aria-label={label}
          name="value"
          value={title}
          required
          disabled={pending}
          onFocus={() => {
            closeAfterSave.current = false;
          }}
          onChange={(event) => {
            const nextTitle = event.target.value;
            setTitle(nextTitle);
            if (titleSaveTimer.current) clearTimeout(titleSaveTimer.current);
            titleSaveTimer.current = setTimeout(() => {
              titleSaveTimer.current = null;
              const value = nextTitle.trim();
              if (value && value !== issue.title) void persist(value, false);
            }, 500);
          }}
          onBlur={() => {
            if (titleSaveTimer.current) {
              clearTimeout(titleSaveTimer.current);
              titleSaveTimer.current = null;
            }
            const value = title.trim();
            if (value && value !== issue.title) {
              if (busy.current) closeAfterSave.current = true;
              else void persist(value);
            } else if (!busy.current) onClose();
          }}
        />
      ) : (
        <select
          autoFocus
          className={inputClass}
          aria-label={label}
          name="value"
          value={selectedValue}
          disabled={pending}
          onChange={(event) => {
            setSelectedValue(event.target.value);
            void persist(event.target.value);
          }}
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
      {pending && (
        <p role="status" className="text-content-muted">
          {t("dashboard.coverageSaving")}
        </p>
      )}
      {saved && !pending && field === "dates" && (
        <p role="status" className="text-success-text">
          {t("dashboard.coverageSaved")}
        </p>
      )}
      {failed && (
        <div>
          <p role="alert" className="text-danger-text">
            {t("dashboard.coverageSaveFailed")}
          </p>
          <button
            type="button"
            className="text-primary underline"
            onClick={retry}
            disabled={pending}
          >
            {t("dashboard.coverageRetry")}
          </button>
        </div>
      )}
    </form>
  );
}
