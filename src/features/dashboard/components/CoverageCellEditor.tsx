import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { Task } from "../../../types";
import type { SaveCoverageIssue } from "../types";

const inputClass = "min-h-8 rounded border border-border-divider bg-surface px-2 text-content-body";

interface Props {
  issue: Task;
  label: string;
  save: SaveCoverageIssue;
  onClose: () => void;
}

export function CoverageCellEditor({ issue, label, save, onClose }: Props) {
  const { t } = useTranslation();
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const [title, setTitle] = useState(issue.title);
  const busy = useRef(false);
  const titleSaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closeAfterSave = useRef(false);
  useEffect(
    () => () => {
      if (titleSaveTimer.current) clearTimeout(titleSaveTimer.current);
    },
    []
  );
  const persist = async (value: string, closeOnSuccess = true) => {
    if (busy.current) return false;
    busy.current = true;
    setPending(true);
    setFailed(false);
    try {
      if (await save(issue.id, "title", value)) {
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
        if (titleSaveTimer.current) {
          clearTimeout(titleSaveTimer.current);
          titleSaveTimer.current = null;
        }
        const value = title.trim();
        if (value && value !== issue.title) void persist(value);
        else if (!busy.current) onClose();
      }}
    >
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
      {pending && (
        <p role="status" className="text-content-muted">
          {t("dashboard.coverageSaving")}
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
            onClick={() => void persist(title.trim())}
            disabled={pending}
          >
            {t("dashboard.coverageRetry")}
          </button>
        </div>
      )}
    </form>
  );
}
