import { useId, useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Modal } from "../../../components/ui/Modal";
import type { MasterData, UserProfile } from "../../../types";
import type { CoverageRow } from "../lib/summarizeCoverage";
import { coverageAssigneeLabel } from "../lib/coverageAssigneeLabel";
import { CoverageIssueTable } from "./CoverageIssueTable";

interface Props {
  title: string;
  rows: CoverageRow[];
  maximum: number;
  canViewIssues: boolean;
  masterData?: MasterData[];
  projectMembers?: UserProfile[];
}

export function CoverageChart({
  title,
  rows,
  maximum,
  canViewIssues,
  masterData,
  projectMembers,
}: Props) {
  const { t } = useTranslation();
  const [selection, setSelection] = useState<{ rowId: string; type: string } | null>(null);
  const [preview, setPreview] = useState<{
    rowId: string;
    type: string;
    anchor: HTMLButtonElement;
  } | null>(null);
  const tooltipId = useId();
  const tooltipRef = useRef<HTMLDivElement>(null);
  const rowName = (row: CoverageRow) =>
    row.isUnassigned ? t("dashboard.coverageUnassigned") : row.label;
  const selectedRow = rows.find((row) => row.id === selection?.rowId);
  const selectedSegment = selectedRow?.segments.find((segment) => segment.key === selection?.type);
  const previewSegment = canViewIssues
    ? rows
        .find((row) => row.id === preview?.rowId)
        ?.segments.find((segment) => segment.key === preview?.type)
    : undefined;
  const assigneeLabel = previewSegment ? coverageAssigneeLabel(projectMembers) : undefined;
  const titleFor = (label: string) => label || t("dashboard.coverageUnknownType");
  const legend = new Map(
    rows.flatMap((row) => row.segments.map((segment) => [segment.key, segment] as const))
  );
  const step = Math.max(1, Math.ceil(maximum / 4));
  const ticks = [0, step, 2 * step, 3 * step, 4 * step];
  const axisMaximum = 4 * step;
  const tickPosition = (value: number) => `${100 - (value / axisMaximum) * 100}%`;

  useLayoutEffect(() => {
    const tooltip = tooltipRef.current;
    if (!preview || !previewSegment || !tooltip) return;
    tooltip.showPopover?.();
    const anchor = preview.anchor.getBoundingClientRect();
    const { width, height } = tooltip.getBoundingClientRect();
    const left = Math.max(8, Math.min(anchor.left, window.innerWidth - width - 8));
    const top =
      anchor.bottom + height + 16 <= window.innerHeight
        ? anchor.bottom + 8
        : Math.max(8, anchor.top - height - 8);
    tooltip.style.left = `${left}px`;
    tooltip.style.top = `${top}px`;

    const dismiss = () => setPreview(null);
    window.addEventListener("scroll", dismiss, true);
    window.addEventListener("resize", dismiss);
    return () => {
      tooltip.hidePopover?.();
      window.removeEventListener("scroll", dismiss, true);
      window.removeEventListener("resize", dismiss);
    };
  }, [preview, previewSegment]);

  return (
    <section aria-label={title} className="flex h-full min-w-0 flex-col gap-3">
      <h2 className="text-sm font-medium text-content-strong">{title}</h2>
      {!rows.length && <p className="text-xs text-content-muted">{t("dashboard.coverageEmpty")}</p>}
      {rows.length > 0 && (
        <>
          <div className="flex grow items-start pt-2">
            <div
              aria-hidden="true"
              className="relative h-60 w-10 shrink-0 text-right text-xs tabular-nums text-content-muted"
            >
              {ticks.map((value) => (
                <span
                  key={value}
                  className="absolute right-2 -translate-y-1/2"
                  style={{ top: tickPosition(value) }}
                >
                  {value}
                </span>
              ))}
            </div>
            <div className="min-w-0 flex-1 overflow-x-auto pb-2">
              <div className="relative" style={{ minWidth: `${rows.length * 7}rem` }}>
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-0 h-60"
                >
                  {ticks.map((value) => (
                    <div
                      key={value}
                      className={
                        value === 0
                          ? "absolute inset-x-0 border-t border-border-divider"
                          : "absolute inset-x-0 border-t border-dashed border-border-faint"
                      }
                      style={{ top: tickPosition(value) }}
                    />
                  ))}
                </div>
                <ul className="flex">
                  {rows.map((row) => (
                    <li
                      key={row.id}
                      className="relative flex min-w-28 flex-1 flex-col items-center px-2 text-center"
                    >
                      <div className="flex h-60 w-full items-end justify-center gap-1">
                        {row.segments.map((segment) => {
                          const label = `${rowName(row)} · ${titleFor(segment.label)} · ${segment.issues.length}`;
                          const style = {
                            height: `${(segment.issues.length / axisMaximum) * 100}%`,
                            backgroundColor: segment.color,
                          };
                          return canViewIssues ? (
                            <button
                              key={segment.key}
                              type="button"
                              aria-label={label}
                              aria-describedby={
                                preview?.rowId === row.id && preview.type === segment.key
                                  ? tooltipId
                                  : undefined
                              }
                              className="w-3 shrink-0 cursor-pointer rounded-t-sm hover:opacity-80 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
                              style={style}
                              onPointerEnter={(event) => {
                                if (event.pointerType !== "touch") {
                                  setPreview({
                                    rowId: row.id,
                                    type: segment.key,
                                    anchor: event.currentTarget,
                                  });
                                }
                              }}
                              onPointerLeave={() => setPreview(null)}
                              onFocus={(event) =>
                                setPreview({
                                  rowId: row.id,
                                  type: segment.key,
                                  anchor: event.currentTarget,
                                })
                              }
                              onBlur={() => setPreview(null)}
                              onKeyDown={(event) => {
                                if (event.key === "Escape") setPreview(null);
                              }}
                              onClick={() => {
                                setPreview(null);
                                setSelection({ rowId: row.id, type: segment.key });
                              }}
                            />
                          ) : (
                            <div
                              key={segment.key}
                              role="img"
                              aria-label={label}
                              className="w-3 shrink-0 rounded-t-sm"
                              style={style}
                            />
                          );
                        })}
                      </div>
                      <p
                        className="mt-2 break-words text-xs font-medium text-content-strong"
                        title={t("dashboard.coverageCounts", {
                          done: row.done,
                          total: row.total,
                          percent: row.total ? Math.round((row.done * 100) / row.total) : 0,
                          epics: row.epics,
                        })}
                      >
                        {rowName(row)}
                      </p>
                      <p className="mt-0.5 text-xs tabular-nums text-content-muted">
                        {t("dashboard.coverageIssueTotal", {
                          count: row.segments.reduce<number>(
                            (total, segment) => total + segment.issues.length,
                            0
                          ),
                        })}
                      </p>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
          <ul className="flex flex-wrap justify-center gap-x-4 gap-y-2 text-xs text-content-secondary">
            {[...legend.values()].map((segment) => (
              <li key={segment.key} className="flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="size-2.5 rounded-sm"
                  style={{ backgroundColor: segment.color }}
                />
                {titleFor(segment.label)}
              </li>
            ))}
          </ul>
        </>
      )}
      {previewSegment && assigneeLabel && (
        <div
          ref={tooltipRef}
          id={tooltipId}
          role="tooltip"
          popover="manual"
          className="pointer-events-none fixed inset-auto m-0 w-80 max-w-[calc(100vw-1rem)] rounded-lg border border-border-divider bg-surface p-3 text-xs text-content-body shadow-lg"
        >
          <div className="grid grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-x-3 gap-y-2">
            <span className="text-content-muted">{t("dashboard.coverageIssueName")}</span>
            <span className="text-content-muted">{t("dashboard.coveragePic")}</span>
            {previewSegment.issues.slice(0, 3).map((issue) => (
              <div className="col-span-2 grid grid-cols-subgrid" key={issue.id}>
                <span className="truncate">{issue.title}</span>
                <span className="truncate">{assigneeLabel(issue)}</span>
              </div>
            ))}
          </div>
          {previewSegment.issues.length > 3 && (
            <p className="mt-2 text-content-muted">
              {t("dashboard.coverageMoreIssues", { count: previewSegment.issues.length - 3 })}
            </p>
          )}
        </div>
      )}
      {canViewIssues && selectedRow && selectedSegment && (
        <Modal
          isOpen
          onClose={() => setSelection(null)}
          title={`${rowName(selectedRow)} · ${titleFor(selectedSegment.label)} · ${selectedSegment.issues.length}`}
          maxWidth="max-w-5xl"
          bodyClassName="max-h-[65vh] overflow-auto"
        >
          <CoverageIssueTable
            issues={selectedSegment.issues}
            masterData={masterData}
            projectMembers={projectMembers}
          />
        </Modal>
      )}
    </section>
  );
}
