import { useId, useState } from "react";
import { Modal } from "../../../components/ui/Modal";
import type { MasterData, Task, UserProfile } from "../../../types";
import { CoverageIssueTable } from "./CoverageIssueTable";
import { IssueBarPreview } from "./IssueBarPreview";

interface Props {
  label: string;
  issues: Task[];
  pct: number;
  color: string;
  canViewIssues: boolean;
  onOpenIssues?: (title: string, issues: Task[]) => void;
  masterData?: MasterData[];
  projectMembers?: UserProfile[];
}

export function BreakdownIssueBar({
  label,
  issues,
  pct,
  color,
  canViewIssues,
  onOpenIssues,
  masterData,
  projectMembers,
}: Props) {
  const id = useId();
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null);
  const [open, setOpen] = useState(false);
  const dismiss = () => setAnchor(null);
  const title = label + " · " + issues.length;
  const track = (
    <span className="block h-1.5 w-full overflow-hidden rounded-full bg-surface-muted">
      <span
        className="block h-full rounded-full transition-all duration-500 motion-reduce:transition-none"
        style={{ width: pct + "%", backgroundColor: color }}
      />
    </span>
  );
  if (!canViewIssues || !issues.length) return track;
  return (
    <>
      <button
        type="button"
        aria-label={title}
        aria-describedby={anchor ? id : undefined}
        aria-haspopup="dialog"
        className="block w-full cursor-pointer rounded-sm hover:opacity-80 focus-visible:outline-2 focus-visible:outline-primary"
        onPointerEnter={(event) => {
          if (event.pointerType !== "touch") setAnchor(event.currentTarget);
        }}
        onPointerLeave={dismiss}
        onFocus={(event) => setAnchor(event.currentTarget)}
        onBlur={dismiss}
        onKeyDown={(event) => {
          if (event.key === "Escape") dismiss();
        }}
        onClick={() => {
          dismiss();
          if (onOpenIssues) onOpenIssues(title, issues);
          else setOpen(true);
        }}
      >
        {track}
      </button>
      {anchor && (
        <IssueBarPreview
          id={id}
          anchor={anchor}
          issues={issues}
          projectMembers={projectMembers}
          onDismiss={dismiss}
        />
      )}
      {open && (
        <Modal
          isOpen
          onClose={() => setOpen(false)}
          title={title}
          maxWidth="max-w-[100rem]"
          bodyClassName="coverage-issue-modal-body flex min-h-0 flex-col overflow-hidden"
        >
          <CoverageIssueTable
            issues={issues}
            masterData={masterData}
            projectMembers={projectMembers}
          />
        </Modal>
      )}
    </>
  );
}
