import { useRef, useState, type TouchEvent } from "react";
import { differenceInCalendarDays, isValid, parseISO } from "date-fns";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Card } from "../../../components/ui/CoreUI";
import type { Sprint } from "../../../types";

function sprintDeadline(value: Sprint["endDate"]): Date | undefined {
  if (!value) return undefined;
  const date =
    typeof value === "string"
      ? parseISO(value)
      : typeof value.toDate === "function"
        ? value.toDate()
        : new Date(value);
  return isValid(date) ? date : undefined;
}

export function SprintDurationCard({ sprints }: { sprints: Sprint[] }) {
  const { t, i18n } = useTranslation();
  const [selectedId, setSelectedId] = useState<string>();
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const ordered = sprints
    .map((sprint) => ({ sprint, deadline: sprintDeadline(sprint.endDate) }))
    .sort(
      (a, b) =>
        (a.deadline?.getTime() ?? Infinity) - (b.deadline?.getTime() ?? Infinity) ||
        a.sprint.name.localeCompare(b.sprint.name)
    );
  const index = Math.max(
    0,
    ordered.findIndex(({ sprint }) => sprint.id === selectedId)
  );
  const current = ordered[index];
  if (!current) return null;

  const { sprint, deadline } = current;
  const days = deadline ? differenceInCalendarDays(deadline, new Date()) : undefined;
  const date = deadline
    ? new Intl.DateTimeFormat(i18n.resolvedLanguage, { day: "numeric", month: "short" }).format(
        deadline
      )
    : undefined;
  const countdown =
    days === undefined
      ? "—"
      : days === 0
        ? t("dashboard.sprintEndsToday")
        : days < 0
          ? t("dashboard.sprintDaysOverdue", { count: -days })
          : t("dashboard.sprintDaysRemaining", { count: days });

  const goTo = (next: number) => {
    if (next >= 0 && next < ordered.length) setSelectedId(ordered[next].sprint.id);
  };
  const buttonClass =
    "inline-flex min-h-9 min-w-9 items-center justify-center rounded-md text-primary hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary disabled:text-content-subtle disabled:opacity-50";

  return (
    <Card
      variant="panel"
      hoverLift
      className="min-w-0 touch-pan-y p-3 sm:p-5 shadow-2xs flex flex-col justify-between"
      onTouchStart={(event: TouchEvent<HTMLDivElement>) => {
        const touch = event.touches[0];
        touchStart.current =
          event.touches.length === 1 ? { x: touch.clientX, y: touch.clientY } : null;
      }}
      onTouchEnd={(event: TouchEvent<HTMLDivElement>) => {
        const start = touchStart.current;
        touchStart.current = null;
        if (!start) return;
        const touch = event.changedTouches[0];
        if (!touch) return;
        const x = touch.clientX - start.x;
        const y = touch.clientY - start.y;
        if (Math.abs(x) > 40 && Math.abs(x) > Math.abs(y)) goTo(index + (x < 0 ? 1 : -1));
      }}
      onTouchCancel={() => {
        touchStart.current = null;
      }}
    >
      <div aria-live="polite">
        <div className="flex items-center justify-between gap-1">
          <h3 className="text-[11px] uppercase font-normal text-content-subtle">
            {t("dashboard.sprintTimeLeft")}
          </h3>
          {ordered.length > 1 && (
            <span className="shrink-0 tabular-nums text-[11px] text-content-muted">
              {index + 1} / {ordered.length}
            </span>
          )}
        </div>
        <p className="truncate text-xs font-medium text-content-muted mt-1" title={sprint.name}>
          {sprint.name}
        </p>
        <p
          className={`mt-1 text-lg sm:text-2xl font-semibold leading-tight tabular-nums ${
            days !== undefined && days <= 0
              ? "text-danger-text"
              : days !== undefined && days <= 2
                ? "text-warning-text"
                : "text-content-strong"
          }`}
        >
          {countdown}
        </p>
      </div>
      <div className="mt-3 flex min-h-11 items-center justify-between gap-1 border-t border-border-faint pt-2">
        <span className="min-w-0 text-[11px] leading-tight text-content-muted">
          {date ? t("dashboard.sprintEndDate", { date }) : t("dashboard.sprintEndDateUnavailable")}
        </span>
        {ordered.length > 1 && (
          <div className="flex shrink-0">
            <button
              type="button"
              className={buttonClass}
              aria-label={t("dashboard.previousSprint")}
              disabled={index === 0}
              onClick={() => goTo(index - 1)}
            >
              <ChevronLeft className="size-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              className={buttonClass}
              aria-label={t("dashboard.nextSprint")}
              disabled={index === ordered.length - 1}
              onClick={() => goTo(index + 1)}
            >
              <ChevronRight className="size-4" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
    </Card>
  );
}
