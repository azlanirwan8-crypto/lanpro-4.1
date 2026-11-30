import { useTranslation } from "react-i18next";
import type { CoverageRow } from "../lib/summarizeCoverage";

interface Props {
  title: string;
  rows: CoverageRow[];
  onSelect?: (row: CoverageRow) => void;
}

export function CoverageChart({ title, rows, onSelect }: Props) {
  const { t } = useTranslation();
  const maximum = rows.reduce((max, row) => Math.max(max, row.total), 1);
  return (
    <section aria-label={title} className="min-w-0 space-y-3">
      <h3 className="text-xs font-medium text-content-strong">{title}</h3>
      {rows.length === 0 ? (
        <p className="text-xs text-content-muted">{t("dashboard.coverageEmpty")}</p>
      ) : (
        <>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-content-secondary">
            <span className="flex items-center gap-1.5"><span className="size-2 rounded-sm bg-success" />{t("dashboard.coverageDone")}</span>
            <span className="flex items-center gap-1.5"><span className="size-2 rounded-sm bg-primary" />{t("dashboard.coverageRemaining")}</span>
          </div>
          <ul className="max-h-72 space-y-3 overflow-y-auto pr-1">
            {rows.map((row) => {
              const name = row.isUnassigned ? t("dashboard.coverageUnassigned") : row.label;
              const summary = t("dashboard.coverageCounts", { done: row.done, total: row.total, epics: row.epics, percent: row.total ? Math.round(row.done * 100 / row.total) : 0 });
              const details = (
                <>
                  <span className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                    <span className="min-w-0 break-words font-medium text-content-strong">{name}</span>
                    <span className="text-content-secondary">{summary}</span>
                  </span>
                  {row.status && <span className="block text-content-muted">{t("planning." + row.status)}</span>}
                  <span aria-hidden="true" className="mt-1.5 flex h-2 overflow-hidden rounded-full bg-surface-sunken">
                    <span className="bg-success" style={{ width: (row.done / maximum) * 100 + "%" }} />
                    <span className="bg-primary" style={{ width: ((row.total - row.done) / maximum) * 100 + "%" }} />
                  </span>
                </>
              );
              return (
                <li key={row.id} className="text-[11px]">
                  {onSelect && !row.isUnassigned ? (
                    <button type="button" className="w-full rounded-sm text-left focus-visible:outline-2 focus-visible:outline-primary cursor-pointer hover:bg-surface-muted" onClick={() => onSelect(row)}>
                      {details}
                    </button>
                  ) : details}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}

