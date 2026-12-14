import { useRef, useState, type TouchEvent } from "react";
import { differenceInCalendarDays, isValid, parseISO } from "date-fns";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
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
  const completed = sprint.status === "completed";
  const days = deadline && !completed ? differenceInCalendarDays(deadline, new Date()) : undefined;
  const date = deadline
    ? new Intl.DateTimeFormat(i18n.resolvedLanguage, { day: "numeric", month: "short" }).format(
        deadline
      )
    : undefined;
  const countdown = completed
    ? t("dashboard.sprintFinished")
    : days === undefined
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
      <div className="flex items-start justify-between gap-2" aria-live="polite">
        <div className="min-w-0">
          <h3 className="text-[11px] font-normal uppercase tracking-normal text-content-subtle">
            {t("dashboard.sprintTimeLeft")}
          </h3>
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
        <div className="w-8 h-8 sm:w-10 sm:h-10 shrink-0 rounded-lg bg-primary/10 flex items-center justify-center text-primary border border-primary/20">
          <CalendarDays className="w-4 h-4 sm:w-5 sm:h-5" aria-hidden="true" />
        </div>
      </div>
      <div className="mt-4 min-h-11 border-t border-border-faint pt-3 text-xs text-content-muted">
        <div
          className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1"
          aria-live="polite"
        >
          <span className="min-w-0 truncate font-medium" title={sprint.name}>
            {sprint.name}
          </span>
          <span>
            {date
              ? t("dashboard.sprintEndDate", { date })
              : t("dashboard.sprintEndDateUnavailable")}
          </span>
        </div>
        {ordered.length > 1 && (
          <div className="mt-1 flex items-center justify-between gap-2">
            <span className="tabular-nums text-[11px]">
              {index + 1} / {ordered.length}
            </span>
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
          </div>
        )}
      </div>
    </Card>
  );
}
