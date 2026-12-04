import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Filter, Search } from "lucide-react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import type { MasterData, Sprint, UserProfile } from "../../../../types";
import type {
  IssueDateField,
  IssueDateRange,
  IssueFilterField,
  IssueListFilterPayload,
} from "../../../../types/issueListFilters";
import { fetchIssueListFilterOptions } from "../../../../services/taskService";
import { cn } from "../../../../lib/utils";

type IssueColumnFilterProps = {
  label: string;
  projectId?: string;
  search: string;
  filters: IssueListFilterPayload;
  mineOnly: boolean;
  field?: IssueFilterField;
  selectedValues?: string[];
  onValuesChange?: (values: string[]) => void;
  dateField?: IssueDateField;
  dateRange?: IssueDateRange;
  onDateRangeChange?: (from: string, to: string) => void;
  overdue?: boolean;
  onOverdueChange?: (value: boolean) => void;
  masterData: MasterData[];
  members: UserProfile[];
  sprints: Sprint[];
};

type Position = { top: number; left: number; width: number };
const EMPTY_SELECTED_VALUES: string[] = [];

export const IssueColumnFilter: React.FC<IssueColumnFilterProps> = ({
  label,
  projectId,
  search,
  filters,
  mineOnly,
  field,
  selectedValues = EMPTY_SELECTED_VALUES,
  onValuesChange,
  dateField,
  dateRange,
  onDateRangeChange,
  overdue = false,
  onOverdueChange,
  masterData,
  members,
  sprints,
}) => {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [draftValues, setDraftValues] = useState<string[]>(selectedValues);
  const [draftFrom, setDraftFrom] = useState(dateRange?.from || "");
  const [draftTo, setDraftTo] = useState(dateRange?.to || "");
  const [draftOverdue, setDraftOverdue] = useState(overdue);
  const [searchValue, setSearchValue] = useState("");
  const [options, setOptions] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [position, setPosition] = useState<Position | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const requestIdRef = useRef(0);
  const serializedFilters = JSON.stringify(filters);
  const isActive = field
    ? selectedValues.length > 0
    : Boolean(dateRange?.from || dateRange?.to || overdue);

  useEffect(() => {
    if (!open || !field || !projectId) return;
    const requestId = ++requestIdRef.current;
    setLoading(true);
    setError(false);
    fetchIssueListFilterOptions(projectId, field, search, filters, mineOnly)
      .then((response) => {
        if (requestId !== requestIdRef.current) return;
        if (response?.status !== "success" || !Array.isArray(response.data)) {
          throw new Error(response?.message || "Filter options could not be loaded");
        }
        setOptions(
          response.data.filter((value: unknown): value is string => typeof value === "string")
        );
      })
      .catch((cause) => {
        if (requestId !== requestIdRef.current) return;
        setError(true);
        console.error("Issue List filter options failed:", cause);
        toast.error(t("issues.loadFailedTitle"));
      })
      .finally(() => {
        if (requestId === requestIdRef.current) setLoading(false);
      });
    return () => {
      requestIdRef.current += 1;
    };
  }, [open, field, projectId, search, serializedFilters, mineOnly, t]);

  useEffect(() => {
    if (!open) return;
    setDraftValues(selectedValues);
    setDraftFrom(dateRange?.from || "");
    setDraftTo(dateRange?.to || "");
    setDraftOverdue(overdue);
    setSearchValue("");
  }, [open, selectedValues, dateRange?.from, dateRange?.to, overdue]);

  useLayoutEffect(() => {
    if (!open) return;
    const updatePosition = () => {
      const rect = buttonRef.current?.getBoundingClientRect();
      if (!rect) return;
      const width = Math.min(320, window.innerWidth - 16);
      const left = Math.min(Math.max(8, rect.right - width), window.innerWidth - width - 8);
      const menuHeight = Math.min(400, window.innerHeight - 24);
      const top =
        rect.bottom + menuHeight <= window.innerHeight
          ? rect.bottom + 4
          : Math.max(8, rect.top - menuHeight - 4);
      setPosition({ top, left, width });
    };
    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (!menuRef.current?.contains(target) && !buttonRef.current?.contains(target)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const labelByValue = useMemo(() => {
    const map = new Map<string, string>();
    for (const member of members || []) {
      const id = member.uid || member.id;
      if (id) map.set(id, member.displayName || member.username || member.email || id);
    }
    for (const sprint of sprints || []) map.set(sprint.id, sprint.name);
    for (const item of masterData || []) {
      if (item.code) map.set(item.code.toLowerCase(), item.label);
      if (item.label) map.set(item.label, item.label);
    }
    map.set("unassigned", t("newTask.unassigned"));
    map.set("Backlog", "Backlog");
    return map;
  }, [members, sprints, masterData, t]);

  const visibleOptions = useMemo(() => {
    const all = Array.from(new Set([...options, ...draftValues]));
    const query = searchValue.trim().toLowerCase();
    return all
      .filter((value) => !query || (labelByValue.get(value) || value).toLowerCase().includes(query))
      .sort((a, b) => (labelByValue.get(a) || a).localeCompare(labelByValue.get(b) || b));
  }, [options, draftValues, searchValue, labelByValue]);

  const toggleValue = (value: string) => {
    setDraftValues((current) =>
      current.includes(value) ? current.filter((entry) => entry !== value) : [...current, value]
    );
  };

  const apply = () => {
    if (field) onValuesChange?.(draftValues);
    if (dateField) onDateRangeChange?.(draftFrom, draftTo);
    if (dateField === "dueDate") onOverdueChange?.(draftOverdue);
    setOpen(false);
  };

  const menu =
    open && position
      ? createPortal(
          <div
            ref={menuRef}
            role="dialog"
            aria-label={t("filters.columnFilter", { name: label })}
            className="fixed z-[44] flex max-h-[min(25rem,calc(100dvh-1rem))] flex-col overflow-hidden rounded-md border border-border-panel-divider bg-surface shadow-lg"
            style={{ top: position.top, left: position.left, width: position.width }}
          >
            {field ? (
              <>
                <label className="relative block border-b border-border-faint p-2">
                  <Search className="absolute left-4 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-content-subtle" />
                  <input
                    autoFocus
                    value={searchValue}
                    onChange={(event) => setSearchValue(event.target.value)}
                    placeholder={t("filters.searchIssues")}
                    className="w-full rounded border border-border-panel-divider bg-surface-sunken py-1.5 pl-8 pr-2 text-xs text-content-body"
                  />
                </label>
                <div className="min-h-16 overflow-y-auto p-2" role="list">
                  {loading ? (
                    <p className="p-2 text-xs text-content-subtle" role="status">
                      {t("issues.refreshPending")}
                    </p>
                  ) : error ? (
                    <p className="p-2 text-xs text-danger-text" role="alert">
                      {t("issues.loadFailedTitle")}
                    </p>
                  ) : visibleOptions.length ? (
                    visibleOptions.map((value) => (
                      <label
                        key={value}
                        className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-xs text-content-body hover:bg-surface-muted"
                      >
                        <input
                          type="checkbox"
                          checked={draftValues.includes(value)}
                          onChange={() => toggleValue(value)}
                          className="h-4 w-4 rounded border-border-panel-divider text-primary focus:ring-primary"
                        />
                        <span className="truncate">{labelByValue.get(value) || value}</span>
                      </label>
                    ))
                  ) : (
                    <p className="p-2 text-xs text-content-subtle">
                      {t("filters.noFilterOptions")}
                    </p>
                  )}
                </div>
                <div className="flex justify-between gap-2 border-t border-border-faint p-2">
                  <button
                    type="button"
                    onClick={() => setDraftValues([])}
                    className="rounded px-2 py-1 text-xs text-content-secondary hover:bg-surface-muted"
                  >
                    {t("filters.reset")}
                  </button>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setOpen(false)}
                      className="rounded px-2 py-1 text-xs text-content-secondary hover:bg-surface-muted"
                    >
                      {t("common.cancel")}
                    </button>
                    <button
                      type="button"
                      disabled={loading || error}
                      onClick={apply}
                      className="rounded bg-primary-surface px-2.5 py-1 text-xs font-medium text-content-inverse disabled:opacity-50"
                    >
                      {t("filters.apply")}
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <>
                <div className="space-y-3 p-3">
                  <label className="flex flex-col gap-1 text-xs text-content-secondary">
                    {t("filters.fromDate")}
                    <input
                      type="date"
                      value={draftFrom}
                      onChange={(event) => setDraftFrom(event.target.value)}
                      className="rounded border border-border-panel-divider bg-surface-sunken px-2 py-1.5 text-content-body"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-xs text-content-secondary">
                    {t("filters.toDate")}
                    <input
                      type="date"
                      value={draftTo}
                      onChange={(event) => setDraftTo(event.target.value)}
                      className="rounded border border-border-panel-divider bg-surface-sunken px-2 py-1.5 text-content-body"
                    />
                  </label>
                  {dateField === "dueDate" && (
                    <label className="flex items-center gap-2 text-xs text-content-body">
                      <input
                        type="checkbox"
                        checked={draftOverdue}
                        onChange={(event) => setDraftOverdue(event.target.checked)}
                        className="h-4 w-4 rounded border-border-panel-divider text-primary focus:ring-primary"
                      />
                      {t("filters.overdueOnly")}
                    </label>
                  )}
                </div>
                <div className="flex justify-between gap-2 border-t border-border-faint p-2">
                  <button
                    type="button"
                    onClick={() => {
                      setDraftFrom("");
                      setDraftTo("");
                      if (dateField === "dueDate") setDraftOverdue(false);
                    }}
                    className="rounded px-2 py-1 text-xs text-content-secondary hover:bg-surface-muted"
                  >
                    {t("filters.reset")}
                  </button>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setOpen(false)}
                      className="rounded px-2 py-1 text-xs text-content-secondary hover:bg-surface-muted"
                    >
                      {t("common.cancel")}
                    </button>
                    <button
                      type="button"
                      onClick={apply}
                      className="rounded bg-primary-surface px-2.5 py-1 text-xs font-medium text-content-inverse"
                    >
                      {t("filters.apply")}
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>,
          document.body
        )
      : null;

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        title={t("filters.columnFilter", { name: label })}
        aria-label={t("filters.columnFilter", { name: label })}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className={cn(
          "inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-content-subtle hover:bg-surface-muted hover:text-primary focus-visible:outline-2 focus-visible:outline-primary",
          isActive && "text-primary"
        )}
      >
        <Filter className="h-3.5 w-3.5" aria-hidden="true" />
        {isActive && <span className="sr-only">{t("filters.active")}</span>}
      </button>
      {menu}
    </>
  );
};
