import { useEffect, useMemo, useState } from "react";
import { CalendarRange, Diamond, ArrowUpRight } from "lucide-react";
import { differenceInCalendarDays, addDays, startOfDay } from "date-fns";
import { useTranslation } from "react-i18next";
import { Card } from "../../../components/ui/CoreUI";
import { fetchMilestones, type Milestone } from "../../timeline/milestone.service";
import { calendarDate, roadmapRows, type RoadmapScope } from "../lib/miniRoadmap";

export function MiniRoadmap({
  onOpen,
  onOpenTask,
  ...scope
}: RoadmapScope & {
  onOpen: () => void;
  onOpenTask?: (task: RoadmapScope["tasks"][number]) => void;
}) {
  const { t, i18n } = useTranslation();
  const { projectId, tasks, master, sprintId, mine } = scope;
  const [marks, setMarks] = useState<Milestone[]>([]);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let current = true;
    setMarks([]);
    setFailed(false);
    if (projectId)
      fetchMilestones(projectId)
        .then((list) => {
          if (current) setMarks(list);
        })
        .catch(() => {
          if (current) setFailed(true);
        });
    return () => {
      current = false;
    };
  }, [projectId]);
  const rows = useMemo(
    () => roadmapRows({ projectId, tasks, master, sprintId, mine }, marks),
    [projectId, tasks, master, sprintId, mine, marks]
  );
  const days = rows
    .flatMap((r) => [r.start, r.end, ...r.milestones.map((m) => calendarDate(m.dueDate))])
    .filter((d): d is Date => !!d)
    .sort((a, b) => +a - +b);
  const today = startOfDay(new Date());
  const first = days[0] ?? today;
  const last = days[days.length - 1] ?? today;
  const span = Math.max(6, differenceInCalendarDays(last, first));
  const origin = addDays(first, -Math.floor((span - differenceInCalendarDays(last, first)) / 2));
  const left = (date: Date) => (100 * differenceInCalendarDays(date, origin)) / span;
  const now = left(today);
  const format = new Intl.DateTimeFormat(i18n.language, {
    day: "numeric",
    month: "short",
    ...(origin.getFullYear() !== addDays(origin, span).getFullYear() ? { year: "2-digit" } : {}),
  });
  const layout = "grid grid-cols-[minmax(9rem,38%)_1fr] items-center gap-4";
  function track(start?: Date, end?: Date, progress?: number | null) {
    const day = start ?? end;
    const bar = start && end && end > start;
    return (
      <div className="relative mx-2 h-full min-h-8">
        {[0, 1, 2, 3, 4].map((n) => (
          <span
            aria-hidden="true"
            key={n}
            className="absolute inset-y-0 border-l border-border-divider"
            style={{ left: n * 25 + "%" }}
          />
        ))}
        {bar ? (
          <div
            className="absolute top-1/2 h-3 min-w-1 -translate-y-1/2 overflow-hidden rounded-md bg-primary/20"
            style={{ left: left(start) + "%", width: left(end) - left(start) + "%" }}
          >
            <div
              className={progress === 100 ? "h-full bg-success" : "h-full bg-primary"}
              style={{ width: progress + "%" }}
            />
          </div>
        ) : day ? (
          <Diamond
            aria-hidden="true"
            className="absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 fill-current text-primary"
            style={{ left: left(day) + "%" }}
          />
        ) : null}
        {days.length > 0 && now >= 0 && now <= 100 && (
          <span
            title={t("roadmap.today")}
            className="absolute inset-y-0 border-l border-dashed border-danger"
            style={{ left: now + "%" }}
          />
        )}
      </div>
    );
  }
  function dates(start?: Date, end?: Date) {
    if (start && end && +start !== +end) return format.format(start) + " – " + format.format(end);
    const day = start ?? end;
    return day ? format.format(day) : t("planning.noDates");
  }
  return (
    <Card variant="panel" className="min-w-0 space-y-3 p-5 shadow-2xs">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-semibold text-content-strong">
            <CalendarRange className="size-4 text-primary" />
            {t("dashboard.epicTitle")}
          </h3>
          <p className="mt-1 text-xs text-content-muted">{t("dashboard.epicSubtitle")}</p>
        </div>
        <button
          type="button"
          onClick={onOpen}
          className="inline-flex min-h-11 items-center gap-1 text-xs text-primary hover:underline"
        >
          {t("dashboard.viewRoadmap")}
          <ArrowUpRight className="size-4" />
        </button>
      </header>
      {failed && (
        <p role="status" className="text-xs text-content-muted">
          {t("dashboard.roadmapUnavailable")}
        </p>
      )}
      {!rows.length ? (
        <p className="py-4 text-center text-xs text-content-muted">{t("dashboard.roadmapEmpty")}</p>
      ) : (
        <div className="max-h-96 overflow-auto">
          <div className="min-w-[30rem]">
            {days.length > 0 && (
              <div className={layout + "  bg-surface py-2 text-[11px] text-content-muted"}>
                <span className="flex items-center gap-2">
                  {now >= 0 && now <= 100 && (
                    <>
                      <span className="h-3 border-l border-dashed border-danger" />
                      {t("roadmap.today")} · {format.format(today)}
                    </>
                  )}
                </span>
                <div className="flex justify-between">
                  {[0, 1, 2, 3, 4].map((n) => (
                    <span key={n}>
                      {format.format(addDays(origin, Math.round((n * span) / 4)))}
                    </span>
                  ))}
                </div>
              </div>
            )}
            {rows.map((row) => (
              <div key={row.id} className="border-t border-border-divider">
                <div className={layout}>
                  <div className="min-w-0 py-3">
                    <div className="flex items-center gap-2 text-xs">
                      {row.progress === null && (
                        <Diamond className="size-3 shrink-0 text-primary" />
                      )}
                      {row.epic && onOpenTask ? (
                        <button
                          type="button"
                          title={row.name}
                          className="truncate text-left font-medium text-content-strong hover:underline focus-visible:underline"
                          onClick={() => row.epic && onOpenTask(row.epic)}
                        >
                          {row.name}
                        </button>
                      ) : (
                        <span className="truncate font-medium text-content-strong" title={row.name}>
                          {row.name}
                        </span>
                      )}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 text-[11px] tabular-nums text-content-muted">
                      <span>{dates(row.start, row.end)}</span>
                      {row.progress !== null && (
                        <span title={t("dashboard.childTasks")}>
                          {row.total > 0 && row.done + "/" + row.total + " · "}
                          {row.progress}%
                        </span>
                      )}
                    </div>
                  </div>
                  {track(row.start, row.end, row.progress)}
                </div>
                {row.milestones.map((m) => (
                  <div className={layout} key={m.id}>
                    <div className="flex min-w-0 items-center gap-2 pb-2 pl-4 text-[11px] text-content-muted">
                      <Diamond className="size-3 shrink-0 text-primary" />
                      <span className="truncate" title={m.name}>
                        {m.name}
                      </span>
                      <span className="shrink-0">{dates(undefined, calendarDate(m.dueDate))}</span>
                    </div>
                    {track(undefined, calendarDate(m.dueDate))}
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}
    </Card>
  );
}
