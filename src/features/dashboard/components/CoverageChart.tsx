import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Modal } from "../../../components/ui/Modal";
import type { CoverageRow } from "../lib/summarizeCoverage";

interface Props {
  title: string;
  rows: CoverageRow[];
  maximum: number;
  canViewIssues: boolean;
}

export function CoverageChart({ title, rows, maximum, canViewIssues }: Props) {
  const { t } = useTranslation();
  const [selection, setSelection] = useState<{ rowId: string; type: string } | null>(null);
  const rowName = (row: CoverageRow) =>
    row.isUnassigned ? t("dashboard.coverageUnassigned") : row.label;
  const selectedRow = rows.find((row) => row.id === selection?.rowId);
  const selectedSegment = selectedRow?.segments.find((segment) => segment.key === selection?.type);
  const titleFor = (label: string) => label || t("dashboard.coverageUnknownType");
  const legend = new Map(rows.flatMap((row) => row.segments.map((segment) => [segment.key, segment] as const)));

  return (
    <section aria-label={title} className="flex h-full min-w-0 flex-col gap-3">
      <h2 className="text-sm font-medium text-content-strong">{title}</h2>
      {!rows.length && <p className="text-xs text-content-muted">{t("dashboard.coverageEmpty")}</p>}
      {rows.length > 0 && (
        <>
          <ul className="flex grow overflow-x-auto pb-2">
            {rows.map((row) => (
              <li key={row.id} className="flex min-w-28 flex-1 flex-col items-center px-2 text-center">
                <div className="flex h-40 w-full max-w-12 flex-col-reverse border-b border-border-subtle">
                  {row.segments.map((segment) => {
                    const label = `${rowName(row)} · ${titleFor(segment.label)} · ${segment.issues.length}`;
                    const style = {
                      height: `${(segment.issues.length / maximum) * 100}%`,
                      backgroundColor: segment.color,
                    };
                    return canViewIssues ? (
                      <button
                        key={segment.key}
                        type="button"
                        aria-label={label}
                        title={label}
                        className="relative w-full shrink-0 hover:opacity-80 focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-primary"
                        style={style}
                        onClick={() => setSelection({ rowId: row.id, type: segment.key })}
                      />
                    ) : (
                      <div key={segment.key} role="img" aria-label={label} style={style} />
                    );
                  })}
                </div>
                <p className="mt-2 break-words text-xs font-medium text-content-strong">{rowName(row)}</p>
                {row.status && <p className="text-xs text-content-muted">{t("planning." + row.status)}</p>}
                <p className="text-xs text-content-muted">
                  {t("dashboard.coverageCounts", {
                    done: row.done,
                    total: row.total,
                    percent: row.total ? Math.round((row.done * 100) / row.total) : 0,
                    epics: row.epics,
                  })}
                </p>
              </li>
            ))}
          </ul>
          <ul className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-content-secondary">
            {[...legend.values()].map((segment) => (
              <li key={segment.key} className="flex items-center gap-1.5">
                <span aria-hidden="true" className="size-2.5 rounded-sm" style={{ backgroundColor: segment.color }} />
                {titleFor(segment.label)}
              </li>
            ))}
          </ul>
        </>
      )}
      {canViewIssues && selectedRow && selectedSegment && (
        <Modal
          isOpen
          onClose={() => setSelection(null)}
          title={`${rowName(selectedRow)} · ${titleFor(selectedSegment.label)} · ${selectedSegment.issues.length}`}
          bodyClassName="max-h-[60vh] overflow-y-auto"
        >
          <ul className="divide-y divide-border-subtle">
            {selectedSegment.issues.map((issue) => (
              <li key={issue.id} className="break-words py-3 text-sm text-content-strong">{issue.title}</li>
            ))}
          </ul>
        </Modal>
      )}
    </section>
  );
}
