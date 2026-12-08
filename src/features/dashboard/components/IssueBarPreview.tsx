import { useLayoutEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import type { Task, UserProfile } from "../../../types";
import { coverageAssigneeLabel } from "../lib/coverageAssigneeLabel";

interface Props {
  id: string;
  anchor: HTMLButtonElement;
  issues: Task[];
  projectMembers?: UserProfile[];
  onDismiss: () => void;
}

export function IssueBarPreview({ id, anchor, issues, projectMembers, onDismiss }: Props) {
  const { t } = useTranslation();
  const tooltipRef = useRef<HTMLDivElement>(null);
  const assigneeLabel = coverageAssigneeLabel(projectMembers);
  useLayoutEffect(() => {
    const tooltip = tooltipRef.current;
    if (!anchor || !tooltip) return;
    tooltip.showPopover?.();
    const bounds = anchor.getBoundingClientRect();
    const { width, height } = tooltip.getBoundingClientRect();
    const left = Math.max(8, Math.min(bounds.left, window.innerWidth - width - 8));
    const top =
      bounds.bottom + height + 16 <= window.innerHeight
        ? bounds.bottom + 8
        : Math.max(8, bounds.top - height - 8);
    tooltip.style.left = `${left}px`;
    tooltip.style.top = `${top}px`;

    const dismiss = onDismiss;
    window.addEventListener("scroll", dismiss, true);
    window.addEventListener("resize", dismiss);
    return () => {
      tooltip.hidePopover?.();
      window.removeEventListener("scroll", dismiss, true);
      window.removeEventListener("resize", dismiss);
    };
  }, [anchor, issues, onDismiss]);

  return (
    <div
      ref={tooltipRef}
      id={id}
      role="tooltip"
      popover="manual"
      className="pointer-events-none fixed inset-auto m-0 w-96 max-w-[calc(100vw-1rem)] rounded-lg border border-border-divider bg-surface p-3 text-xs text-content-body shadow-lg"
    >
      <div className="grid grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-x-3 gap-y-2">
        <span className="text-content-muted">{t("dashboard.coverageIssueName")}</span>
        <span className="text-content-muted">{t("dashboard.coveragePic")}</span>
        {issues.slice(0, 3).map((issue) => (
          <div className="col-span-2 grid grid-cols-subgrid" key={issue.id}>
            <span className="whitespace-normal [overflow-wrap:anywhere]">{issue.title}</span>
            <span className="whitespace-normal [overflow-wrap:anywhere]">
              {assigneeLabel(issue)}
            </span>
          </div>
        ))}
      </div>
      {issues.length > 3 && (
        <p className="mt-2 text-content-muted">
          {t("dashboard.coverageMoreIssues", { count: issues.length - 3 })}
        </p>
      )}
    </div>
  );
}
