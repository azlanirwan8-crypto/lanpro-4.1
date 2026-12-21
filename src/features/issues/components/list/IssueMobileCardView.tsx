import { indeksAnak, keturunanCocok } from "../../lib/cariKedalaman";
import { MoveHandle } from "./IssueMove";
import React from "react";
import { useTranslation } from "react-i18next";
import { motion } from "motion/react";
import { ChevronRight, MoreVertical, CheckCircle2, Clock, Layers } from "lucide-react";
import { format } from "date-fns";
import { cn, ensureDate } from "../../../../lib/utils";
import { TypeIcon } from "../../../../components/ui/CommonComponents";
import { UserAvatar } from "../../../../components/ui/UserAvatar";
import { cariMaster, gayaLabel, warnaDariMaster } from "../../../../lib/warnaLabel";
import { Task, MasterData, UserProfile, Sprint } from "../../../../types";

interface IssueMobileCardViewProps {
  tasks: Task[];
  tree?: Task[];
  /**
   * #689 butir (d) — kunci kamus per sebab layar kosong, dihitung di
   * `IssueListView`. Diterima sebagai KUNCI, bukan teks jadi, supaya komponen
   * ini tetap menerjemahkannya sendiri saat bahasa berganti.
   */
  kunciKosong?: { judul: string; petunjuk: string };
  masterData: MasterData[];
  projectMembers: UserProfile[];
  sprints: Sprint[];
  isUserReporter: (issue: Task) => boolean;
  canDeleteIssue: (issue: Task) => boolean;
  canEditIssue: (issue: Task) => boolean;
  canManageIssue: (issue: Task) => boolean;
  deleteTask?: (id: string) => void;
  setSelectedTaskForDetail: (task: Task) => void;
  setIsTaskDetailModalOpen: (open: boolean) => void;
  updateTaskField: (id: string, field: string, value: any) => void;
  selectedTaskIds: Set<string>;
  handleToggleSelectOne: (id: string) => void;
}

export const IssueMobileCardView: React.FC<IssueMobileCardViewProps> = ({
  tasks,
  tree,
  kunciKosong,
  canEditIssue,
  masterData,
  projectMembers,
  sprints,
  setSelectedTaskForDetail,
  setIsTaskDetailModalOpen,
  updateTaskField,
  selectedTaskIds,
  handleToggleSelectOne,
}) => {
  const { t } = useTranslation();
  const groups = React.useMemo(() => indeksAnak(tree ?? []), [tree]);

  if (!tasks || tasks.length === 0) {
    const kunci = kunciKosong || { judul: "issues.emptyTitle", petunjuk: "issues.emptyHint" };
    return (
      <div
        data-testid="isu-mobile-kosong"
        className="sm:hidden flex flex-col items-center justify-center gap-3 py-16 px-6 text-center mobile-nav-pb"
      >
        <Layers className="w-10 h-10 text-content-subtle" />
        <p className="text-sm font-medium text-content-strong">{t(kunci.judul)}</p>
        <p className="text-xs text-content-muted max-w-xs">{t(kunci.petunjuk)}</p>
      </div>
    );
  }

  return (
    <div className="sm:hidden flex flex-col divide-y divide-border-divider/60 pb-20">
      {tasks.map((task) => {
        const movable = keturunanCocok(task.id, groups, canEditIssue);
        const isSelected = selectedTaskIds.has(task.id);
        const assignee = projectMembers.find(
          (m) => m.id === task.assigneeId || (m as any).uid === task.assigneeId
        );
        /** #564 — satu hex untuk titik DAN chip; lookup toleran code/label/id. */
        const statusMeta = cariMaster(masterData, "status", task.status);
        const priorityMeta = cariMaster(masterData, "priority", task.priority);
        const typeMeta = cariMaster(masterData, "issue_type", task.type);
        const hexStatus = warnaDariMaster(masterData, "status", task.status);
        const hexPrioritas = warnaDariMaster(masterData, "priority", task.priority);
        const sprint = sprints.find((s) => s.id === task.sprintId);

        return (
          <div
            key={task.id}
            onClick={() => {
              setSelectedTaskForDetail(task);
              setIsTaskDetailModalOpen(true);
            }}
            className={cn(
              "p-3.5 bg-surface hover:bg-surface-sunken/60 active:bg-surface-sunken transition-all cursor-pointer flex flex-col gap-2.5",
              isSelected && "bg-primary/5"
            )}
          >
            {/* Header: Type icon, Key, Status Chip, Story Points */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <div className="shrink-0">
                  <TypeIcon type={task.type || ""} className="w-4 h-4" masterData={masterData} />
                </div>

                {canEditIssue(task) && (
                  <span className="w-8">
                    <MoveHandle task={task} mobile />
                  </span>
                )}
                {sprint && (
                  <span
                    title={sprint.name}
                    className="text-[10px] px-1.5 py-0.5 rounded bg-surface-sunken text-content-muted border border-border-panel-divider truncate max-w-[90px]"
                  >
                    {sprint.name}
                  </span>
                )}
              </div>

              {/* Status Badge */}
              <div className="shrink-0 flex items-center gap-1.5">
                {task.storyPoints !== undefined && task.storyPoints !== null && (
                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-surface-strong text-content-body">
                    {task.storyPoints} pts
                  </span>
                )}
                <span
                  style={gayaLabel(hexStatus)}
                  className="label-chip text-[10px] font-medium px-2 py-0.5 rounded-full border inline-flex items-center gap-1"
                >
                  <span
                    className="w-1.5 h-1.5 rounded-full"
                    style={{ backgroundColor: hexStatus }}
                  />
                  {statusMeta?.label || task.status}
                </span>
              </div>
            </div>

            {/* Title / Summary */}
            <h4
              title={task.title}
              className="text-sm font-medium text-content-strong leading-snug line-clamp-2"
            >
              {task.title}
            </h4>

            {movable.length > 0 && <MobileMoves movable={movable} />}
            {/* Footer info: Priority, Assignee Avatar, Due date */}
            <div className="flex items-center justify-between pt-1 border-t border-border-faint text-xs text-content-muted">
              {/* Priority badge */}
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-medium inline-flex items-center gap-1 text-content-body">
                  <span
                    className="w-2 h-2 rounded-full"
                    style={{ backgroundColor: hexPrioritas }}
                  />
                  {priorityMeta?.label || task.priority || "Normal"}
                </span>
                {task.dueDate && (
                  <span className="inline-flex items-center gap-1 text-[10px] text-content-muted ml-2">
                    <Clock className="w-3 h-3 text-content-subtle" />
                    {format(ensureDate(task.dueDate), "dd MMM")}
                  </span>
                )}
              </div>

              {/* Assignee Avatar */}
              <div className="flex items-center gap-1.5">
                {assignee ? (
                  <div className="flex items-center gap-1">
                    <UserAvatar user={assignee} className="w-5 h-5" />
                    <span
                      title={assignee.name || assignee.displayName}
                      className="text-[11px] text-content-body truncate max-w-[80px]"
                    >
                      {assignee.name || assignee.displayName}
                    </span>
                  </div>
                ) : (
                  <span className="text-[11px] text-content-subtle italic">
                    {t("newTask.unassigned")}
                  </span>
                )}
                <ChevronRight className="w-4 h-4 text-content-subtle ml-1" />
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
};

function MobileMoves({ movable }: { movable: Task[] }) {
  const { t } = useTranslation();
  const [open, setOpen] = React.useState(false);
  return (
    <details
      onToggle={(event) => setOpen(event.currentTarget.open)}
      onClick={(e) => e.stopPropagation()}
      className="text-xs text-content-secondary"
    >
      <summary className="cursor-pointer py-1">
        {t("issueMove.children")} ({movable.length})
      </summary>
      {open &&
        movable.map((child) => (
          <div key={child.id} className="flex items-center justify-between gap-2 py-1">
            <span className="truncate">{child.title}</span>
            <span className="w-8 shrink-0">
              <MoveHandle task={child} mobile />
            </span>
          </div>
        ))}
    </details>
  );
}
