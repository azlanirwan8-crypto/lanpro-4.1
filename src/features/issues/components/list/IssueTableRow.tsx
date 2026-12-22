import { MoveHandle } from "./IssueMove";
import { useTranslation } from "react-i18next";
import React from "react";
import { motion, AnimatePresence } from "motion/react";
import { ListTree, Plus, MoreVertical, Trash, ShieldAlert, Eye, X } from "lucide-react";
import { format, formatDistanceToNow } from "date-fns";
import { cn, ensureDate } from "../../../../lib/utils";
import {
  StyledDropdown,
  TypeIcon,
  UncontrolledInput,
} from "../../../../components/ui/CommonComponents";
import { LanproDatePicker } from "../../../../components/ui/LanproDatePicker";
import { cariMaster, gayaLabel, warnaDariMaster } from "../../../../lib/warnaLabel";
import { Task, MasterData, UserProfile, Sprint } from "../../../../types";
import { styles } from "../../styles";
import { IssueTableInlineAddRow } from "./IssueTableInlineAddRow";
import { cocokDenganSaringanBaris, indeksAnak, keturunanCocok } from "../../lib/cariKedalaman";
import { matchesIssueFilters } from "../../lib/matchesIssueFilters";
import { issueProgressForStatus } from "../../../../lib/issueProgress";
import type { IssueFilterSnapshot } from "../../lib/issueFilterSnapshot";

interface IssueTableRowProps {
  task: Task;
  depth?: number;
  canReorder: boolean;
  isCompact: boolean;
  isSelected: boolean;
  handleToggleSelectOne: (id: string) => void;
  issueTableColumns: any[];
  expandedTasks: Set<string>;
  toggleTaskExpansion: (id: string) => void;
  inlineAddingTaskId: string | null;
  setInlineAddingTaskId: (id: string | null) => void;
  inlineTitleMap: Record<string, string>;
  setInlineTitleMap: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  isInlineTypeOpen: string | null;
  setIsInlineTypeOpen: (open: string | null) => void;
  inlineAddPriority: string;
  setInlineAddPriority: (val: string) => void;
  inlineAddAssigneeId: string;
  setInlineAddAssigneeId: (val: string) => void;
  isCreating: boolean;
  createSubtask: (parentId: string, tipe?: string) => Promise<void>;
  tasks: Task[];
  masterData: MasterData[];
  projectMembers: UserProfile[];
  sprints: Sprint[];
  isUserReporter: (issue: Task) => boolean;
  canDeleteIssue: (issue: Task) => boolean;
  canEditIssue: (issue: Task) => boolean;
  canManageIssue: (issue: Task) => boolean;
  /** #482 — hanya Administrator sistem */
  canChangeReporter: (issue: Task) => boolean;
  deleteTask?: (id: string) => void;
  setSelectedTaskForDetail: (task: Task) => void;
  setIsTaskDetailModalOpen: (open: boolean) => void;
  setCurrentView: (view: any) => void;
  updateTaskField: (id: string, field: string, value: any) => void;
  activeContextMenuTaskId: string | null;
  setActiveContextMenuTaskId: (id: string | null) => void;
  issueSearch?: string;
  listFilterStatus?: string;
  listFilterPriority?: string;
  listFilterAssignee?: string;
  listFilterCategory?: string;
  listFilterSprint?: string;
  listFilterEnvironment?: string;
  listFilterProjectRisk?: string;
  listFilterRelease?: string;
  listFilterResolution?: string;
  listFilterType?: string;
  listFilterLabel?: string;
  listFilterStartDate?: string;
  listFilterEndDate?: string;
  listFilterDateType?: string;
  filterSnapshot?: IssueFilterSnapshot;
  skipClientFiltering?: boolean;
}

export const IssueTableRow: React.FC<IssueTableRowProps> = (props) => {
  const { t } = useTranslation();
  const {
    task,
    depth = 0,
    canReorder,
    isCompact,
    isSelected,
    handleToggleSelectOne,
    issueTableColumns,
    expandedTasks,
    toggleTaskExpansion,
    inlineAddingTaskId,
    setInlineAddingTaskId,
    inlineTitleMap,
    setInlineTitleMap,
    isInlineTypeOpen,
    setIsInlineTypeOpen,
    inlineAddPriority,
    setInlineAddPriority,
    inlineAddAssigneeId,
    setInlineAddAssigneeId,
    isCreating,
    createSubtask,
    tasks = [],
    masterData = [],
    projectMembers = [],
    sprints = [],
    isUserReporter,
    canDeleteIssue,
    canEditIssue,
    canManageIssue,
    canChangeReporter,
    deleteTask,
    setSelectedTaskForDetail,
    setIsTaskDetailModalOpen,
    setCurrentView,
    updateTaskField,
    activeContextMenuTaskId,
    setActiveContextMenuTaskId,
    issueSearch,
    listFilterStatus,
    listFilterPriority,
    listFilterAssignee,
    listFilterCategory,
    listFilterSprint,
    listFilterEnvironment,
    listFilterProjectRisk,
    listFilterRelease,
    listFilterResolution,
    listFilterType,
    listFilterLabel,
    listFilterStartDate,
    listFilterEndDate,
    listFilterDateType,
    filterSnapshot,
    skipClientFiltering = false,
  } = props;

  const mArr = masterData || [];
  const tArr = tasks || [];

  const isExpanded = expandedTasks.has(task.id);
  const saringanBaris = {
    issueSearch,
    listFilterStatus,
    listFilterPriority,
    listFilterAssignee,
    listFilterCategory,
    listFilterSprint,
    listFilterEnvironment,
    listFilterProjectRisk,
    listFilterRelease,
    listFilterResolution,
    listFilterType,
    listFilterLabel,
    listFilterStartDate,
    listFilterEndDate,
    listFilterDateType,
  };
  const cocokBaris = (s: Task) =>
    filterSnapshot
      ? matchesIssueFilters(s, mArr, filterSnapshot)
      : cocokDenganSaringanBaris(s, mArr, saringanBaris);
  const anakIndeks = React.useMemo(() => indeksAnak(tArr), [tArr]);

  // #864 — anak yang tidak cocok TETAP tampil selama salah satu KETURUNANNYA
  // cocok. Aturan ini dulu mustahil: saringan di bawah ini berhenti di anak
  // langsung, padahal render baris rekursif (`IssueTableRow` `depth + 1`), jadi
  // cucu tidak pernah tersentuh walau datanya ada di layar.
  const adaCari = filterSnapshot
    ? Boolean(
        filterSnapshot.search.trim() ||
        Object.values(filterSnapshot.filters).some((values) => values?.length) ||
        Object.values(filterSnapshot.dateRanges).some((range) => range.from || range.to) ||
        filterSnapshot.legacyDateRange?.from ||
        filterSnapshot.legacyDateRange?.to ||
        filterSnapshot.overdue
      )
    : Boolean(issueSearch && issueSearch.trim());
  const rawSubtasks = tArr
    .filter((t) => t.parentId === task.id)
    .filter(
      (s) =>
        skipClientFiltering ||
        cocokBaris(s) ||
        (adaCari && keturunanCocok(s.id, anakIndeks, cocokBaris).length > 0)
    );

  const subtasks = Array.from(
    new Map(rawSubtasks.filter((s) => s && s.id).map((s) => [s.id, s])).values()
  );
  const hasSubtasks = subtasks.length > 0;
  // Item #200 — sebelumnya `isEditable`/`canDelete` dihitung dari
  // `isDirectOwner` mentah, mengabaikan `canEditIssue`/`canDeleteIssue`
  // (prop yang sudah menerapkan izin task) yang bahkan sudah diteruskan tapi
  // tidak dipakai. Akibatnya batas reporter/assignee dan admin sistem bisa
  // berbeda antara tombol dan server.
  const isEditable = canEditIssue(task);
  const canDelete = canDeleteIssue(task);
  // Item #201 — Assignee (dan Reporter, di sidebar detail) cuma boleh diubah
  // Reporter task atau Administrator sistem — bukan sekadar "isEditable"
  // umum, supaya assignee yang cuma diberi tugas TIDAK bisa melimpahkannya
  // ke orang lain.
  const canManage = canManageIssue(task);
  const canEditReporter = canChangeReporter(task);

  return (
    <React.Fragment key={task.id ? `tr-${task.id}-${depth}` : `tr-rnd-${Math.random()}`}>
      {/*
        #604 — `layout` dilepas. Dengan 50 baris per halaman (itemsPerPage di
        hooks.ts) setiap baris terdaftar sebagai node proyeksi motion, dan satu
        baris masuk/keluar memaksa framer mengukur ulang SEMUA baris itu.
        Ditambah lagi `scale` pada <tr>: baris tabel bukan containing block,
        jadi penskalaan menyayat sel-sel di dalamnya — itulah "patah-patah"
        yang dilaporkan, bukan kurva animasinya. Yang tersisa hanya opacity +
        geser 6px selama 120 ms, sama persis rasanya dengan animate-dropdown.
      */}
      <motion.tr
        data-issue-id={task.id}
        initial={{ opacity: 0, y: -6 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -6 }}
        transition={{
          duration: 0.12,
          ease: [0.16, 1, 0.3, 1],
        }}
        className={cn(
          styles.tableRow,
          "data-[drop=inside]:[&>td]:bg-primary/10 data-[drop=before]:[&>td]:inset-shadow-[0_2px_0_var(--color-primary)] data-[drop=after]:[&>td]:inset-shadow-[0_-2px_0_var(--color-primary)]",
          // #699 butir-A — latar hover hanya satu sumber, yaitu
          // `styles.tableRow`. Di sini dulu ada `hover:bg-primary-surface/5`
          // KEDUA: `cn()` di repo ini hanyalah gabung spasi
          // (src/lib/utils.ts:4), jadi yang tampil ditentukan urutan
          // stylesheet, bukan niat penulisnya — dan keduanya 1,03–1,08:1.
          // Garis tepi hover tetap di sini karena ia properti lain.
          "hover:border-primary/20 transition-all duration-200",
          isSelected && styles.selectedTableRow
        )}
      >
        {canReorder && (
          <td className="w-8 px-1 text-center border-r border-border-faint/50 bg-surface">
            {isEditable && (
              <div className="-mx-1 opacity-70 hover:opacity-100 group-hover:opacity-100 focus-within:opacity-100">
                <MoveHandle task={task} />
              </div>
            )}
          </td>
        )}
        <td className={cn("w-12 border-r border-border-faint/50", isCompact && "py-0.5")}>
          <div className="flex items-center justify-center">
            <input
              type="checkbox"
              checked={isSelected}
              onChange={() => handleToggleSelectOne(task.id)}
              className="w-4 h-4 rounded border-border-subtle text-blue-600 focus:ring-blue-500 shadow-soft transition-all cursor-pointer"
            />
          </div>
        </td>

        {issueTableColumns
          .filter((c) => c.visible)
          .map((col: any) => {
            let content: React.ReactNode = null;

            switch (col.id) {
              case "work":
                const hexJenis = warnaDariMaster(mArr, "issue_type", task.type);
                content = (
                  <div
                    className="flex items-center gap-2 min-w-0"
                    style={{ position: "relative", paddingLeft: `${depth * 24}px` }}
                  >
                    <span className="pointer-events-none absolute right-0 hidden max-w-full truncate rounded bg-surface px-2 py-1 text-[11px] font-medium text-primary shadow-xs group-data-[drop=lift]:block">
                      {t("issueMove.lift")}
                    </span>
                    <span className="pointer-events-none absolute right-0 hidden max-w-full truncate rounded bg-surface px-2 py-1 text-[11px] font-medium text-primary shadow-xs group-data-[drop=inside]:block">
                      {t("issueMove.nestHint")}
                    </span>
                    {/*
                      #604 — Hapus dulu duduk di sel PALING UJUNG baris, jadi pada
                      layar sempit ia baru terlihat setelah tabel digulir ke kanan:
                      aksi yang paling sering justru yang paling jauh. Sekarang di
                      DEPAN judul dan baru muncul saat baris di-hover (sama seperti
                      tombol "+" di ujung cell ini). Wadahnya selalu dipesan
                      (w-6 shrink-0) supaya judul tidak bergeser saat hover.
                    */}
                    {canDelete && (
                      <span className="w-6 h-6 flex items-center justify-center shrink-0">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteTask?.(task.id);
                          }}
                          className="p-1 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 bg-rose-500/10 hover:bg-rose-600 text-rose-600 hover:text-content-inverse border border-rose-500/30 rounded-lg transition-all cursor-pointer shadow-xs font-medium"
                          title={t("issueRow.deleteIssue")}
                          aria-label={t("issueRow.deleteIssue")}
                        >
                          <Trash className="w-3.5 h-3.5 shrink-0" />
                        </button>
                      </span>
                    )}
                    <div className="w-4 h-4 flex items-center justify-center shrink-0">
                      <TypeIcon
                        type={task.type || ""}
                        className="w-3.5 h-3.5 saturate-150"
                        masterData={mArr}
                      />
                    </div>

                    {!!task.isBlocked && (
                      <ShieldAlert className="w-3.5 h-3.5 text-red-500 shrink-0 animate-pulse" />
                    )}

                    <span
                      onClick={() => {
                        setSelectedTaskForDetail(task);
                        setIsTaskDetailModalOpen(false);
                        setCurrentView("issueDetail" as any);
                      }}
                      className="font-normal text-content-body hover:text-blue-600 transition-colors cursor-pointer whitespace-nowrap block truncate"
                      title={`${task.title || (task as any).summary || (task as any).name || ""} — ${t(
                        "issueRow.openDetail"
                      )}`}
                    >
                      {task.title || (task as any).summary || (task as any).name || ""}
                    </span>

                    {hasSubtasks && (
                      <button
                        type="button"
                        aria-expanded={isExpanded}
                        aria-label={t(
                          isExpanded ? "issueRow.collapseSubtasks" : "issueRow.expandSubtasks",
                          { count: subtasks.length }
                        )}
                        onClick={(event) => {
                          event.stopPropagation();
                          toggleTaskExpansion(task.id);
                        }}
                        className={cn(
                          "inline-flex min-h-7 shrink-0 items-center gap-1 rounded-md px-1.5 text-[11px] tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-primary",
                          isExpanded
                            ? "bg-primary/10 text-primary"
                            : "text-content-subtle hover:bg-surface-muted hover:text-primary"
                        )}
                      >
                        <ListTree className="size-3.5" aria-hidden="true" />
                        <span>{subtasks.length}</span>
                      </button>
                    )}

                    {!!task.parentId && (
                      <span
                        style={gayaLabel(hexJenis)}
                        className="label-chip text-[11px] font-normal px-1.5 py-0.5 rounded border shrink-0"
                      >
                        {cariMaster(mArr, "issue_type", task.type)?.label ||
                          t(
                            `issueRow.type${task.type ? task.type.charAt(0).toUpperCase() + task.type.slice(1).toLowerCase() : "Subtask"}`,
                            {
                              defaultValue:
                                task.type
                                  ?.replace(/_\d+$/, "")
                                  .replace(/_/g, " ")
                                  .replace(/\b\w/g, (c) => c.toUpperCase()) ||
                                t("issueRow.typeSubtask"),
                            }
                          )}
                      </span>
                    )}

                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setInlineTitleMap((prev) => ({ ...prev, [task.id]: "" }));
                        setInlineAddingTaskId(task.id);
                        if (!expandedTasks.has(task.id)) {
                          toggleTaskExpansion(task.id);
                        }
                      }}
                      className="p-1 opacity-0 group-hover:opacity-100 text-content-subtle hover:text-blue-600 hover:bg-blue-500/10 rounded-md transition-all shrink-0 border border-transparent hover:border-blue-500/30"
                      title={t("issueRow.addSubtask")}
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
                break;

              case "assignee":
                const memberOptions = [
                  { id: "", label: t("newTask.unassigned") },
                  ...projectMembers.map((m) => ({
                    id: m?.uid || "",
                    label: m?.displayName || m?.email || "Unknown",
                  })),
                ];
                content = (
                  <StyledDropdown
                    value={task.assigneeId || ""}
                    onChange={(val) => updateTaskField(task.id, "assigneeId", val)}
                    options={memberOptions}
                    members={projectMembers}
                    type="member"
                    polos
                    masterData={mArr}
                    disabled={!canManage}
                    className={cn("max-w-[150px]", !canManage && "pointer-events-none opacity-85")}
                  />
                );
                break;

              case "reporter": {
                // #482 — hanya Administrator sistem (Users.role), bukan canManage
                const reporterOptions = [
                  { id: "", label: t("common.linkNone") },
                  ...projectMembers.map((m) => ({
                    id: m?.uid || "",
                    label: m?.displayName || m?.email || "Unknown",
                  })),
                ];
                content = (
                  <StyledDropdown
                    value={task.reporterId || ""}
                    onChange={(val) => updateTaskField(task.id, "reporterId", val)}
                    options={reporterOptions}
                    members={projectMembers}
                    type="member"
                    polos
                    masterData={mArr}
                    disabled={!canEditReporter}
                    className={cn(
                      "max-w-[150px]",
                      !canEditReporter && "pointer-events-none opacity-85"
                    )}
                  />
                );
                break;
              }

              case "priority":
                const priorityOptions = mArr
                  .filter((m) => m.type === "priority")
                  .map((m) => ({ id: m.label, label: m.label, color: m.color, icon: m.icon }));
                content = (
                  <StyledDropdown
                    value={task.priority}
                    onChange={(val) => updateTaskField(task.id, "priority", val)}
                    options={priorityOptions}
                    masterData={mArr}
                    type="priority"
                    polos
                    disabled={!isEditable}
                    className="w-fit"
                  />
                );
                break;

              case "status":
                const statusOptions = mArr
                  .filter((m) => m.type === "status")
                  .map((m) => ({ id: m.label, label: m.label, color: m.color, icon: m.icon }));
                content = (
                  <StyledDropdown
                    value={task.status}
                    onChange={(val) => updateTaskField(task.id, "status", val)}
                    options={statusOptions}
                    masterData={mArr}
                    type="status"
                    polos
                    disabled={!isEditable}
                    className="w-fit"
                  />
                );
                break;

              case "progress":
                const progressValue = issueProgressForStatus(task.status);
                content = (
                  <div className="flex items-center gap-2 w-full max-w-[120px] select-none pr-1">
                    <div className="flex-1 h-1.5 bg-surface-muted rounded-full overflow-hidden border border-border-panel-divider/40 relative">
                      <div
                        className={cn(
                          "h-full rounded-full transition-all duration-500",
                          progressValue === 100
                            ? "bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.4)]"
                            : progressValue === 75
                              ? "bg-violet-500 shadow-[0_0_8px_rgba(139,92,246,0.4)]"
                              : progressValue === 50
                                ? "bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.4)]"
                                : "bg-surface-marker"
                        )}
                        style={{ width: `${progressValue}%` }}
                      />
                    </div>
                    <span
                      className={cn(
                        "font-normal font-mono w-8 text-right shrink-0",
                        progressValue === 100
                          ? "text-emerald-600"
                          : progressValue === 75
                            ? "text-violet-600"
                            : progressValue === 50
                              ? "text-amber-600"
                              : "text-content-subtle"
                      )}
                    >
                      {progressValue}%
                    </span>
                  </div>
                );
                break;

              case "resolution":
                const resOptions = [
                  { id: "Unresolved", label: "Unresolved", color: "#94a3b8" },
                  ...mArr
                    .filter((m) => m.type === "resolution")
                    .map((m) => ({ id: m.label, label: m.label, color: m.color, icon: m.icon })),
                ];
                content = (
                  <StyledDropdown
                    value={task.resolution || "Unresolved"}
                    onChange={(val) => updateTaskField(task.id, "resolution", val)}
                    options={resOptions}
                    masterData={mArr}
                    polos
                    disabled={!isEditable}
                    className="max-w-[120px]"
                  />
                );
                break;

              case "category":
                const catOptions = [
                  { id: "", label: "No Category", color: "#94a3b8" },
                  ...mArr
                    .filter((m) => m.type === "category")
                    .map((m) => ({ id: m.label, label: m.label, color: m.color, icon: m.icon })),
                ];
                content = (
                  <StyledDropdown
                    value={task.category || ""}
                    onChange={(val) => updateTaskField(task.id, "category", val)}
                    options={catOptions}
                    masterData={mArr}
                    polos
                    disabled={!isEditable}
                    className="max-w-[120px]"
                  />
                );
                break;

              case "environment":
                content = <span className="text-content-secondary">{task.environment || "-"}</span>;
                break;

              case "projectRisk":
                content = <span className="text-content-secondary">{task.projectRisk || "-"}</span>;
                break;

              case "storyPoints":
                content = (
                  <UncontrolledInput
                    type="number"
                    disabled={!isEditable}
                    initialValue={task.storyPoints === 0 ? "0" : task.storyPoints || ""}
                    onSave={(val: any) => {
                      // #689 — `val ? Number(val) : null` membuat angka 0
                      // tersimpan sebagai null: "0 poin" tidak bisa diisi, dan
                      // setelah diisi ulang barisnya kembali kosong. Nilai kosong
                      // tetap null; yang bukan angka batal.
                      const teks = String(val ?? "").trim();
                      const angka = teks === "" ? null : Number(teks);
                      updateTaskField(
                        task.id,
                        "storyPoints",
                        angka === null || Number.isFinite(angka) ? angka : null
                      );
                    }}
                    className="bg-transparent border border-transparent hover:border-border-panel-divider focus:border-primary rounded px-2 py-1 text-xs font-normal text-content-body w-full outline-none transition-colors"
                    placeholder="-"
                  />
                );
                break;

              case "sprint":
                content = (
                  <StyledDropdown
                    disabled={!isEditable}
                    value={task.sprintId || ""}
                    onChange={(val) => updateTaskField(task.id, "sprintId", val)}
                    options={[
                      { id: "", label: "Backlog", icon: "Box" },
                      ...(sprints?.map((s) => ({
                        id: s.id,
                        label: s.name,
                        icon: "IterationCcw",
                      })) || []),
                    ]}
                    type="sprint"
                    polos
                    masterData={mArr}
                  />
                );
                break;

              case "labels":
                content = (
                  <div className="flex gap-1 items-center">
                    {task.labels?.length ? (
                      task.labels.map((L, lIdx) => (
                        <span
                          key={`${L}-${lIdx}`}
                          title={L}
                          className="text-[11px] font-normal rounded border border-border-panel-divider bg-surface-muted text-content-secondary px-1.5 py-0.5 whitespace-nowrap"
                        >
                          {L}
                        </span>
                      ))
                    ) : (
                      <span className="text-[11px] text-content-subtle">-</span>
                    )}
                  </div>
                );
                break;

              case "startDate":
              case "endDate":
              case "dueDate":
                const dateVal = task[col.id as keyof Task];
                content = (
                  <LanproDatePicker
                    disabled={!isEditable}
                    value={dateVal ? format(ensureDate(dateVal), "yyyy-MM-dd") : ""}
                    onChange={(val) => updateTaskField(task.id, col.id, val)}
                    buttonClassName="bg-transparent border-none text-[11px] font-medium text-content-muted w-full px-0"
                  />
                );
                break;

              case "release":
                const relOptions = [
                  { id: "", label: t("planning.noRelease"), color: "#94a3b8" },
                  ...mArr
                    .filter((m) => m.type === "release")
                    .map((m) => ({ id: m.label, label: m.label, color: m.color, icon: m.icon })),
                ];
                content = (
                  <StyledDropdown
                    value={cariMaster(mArr, "release", task.release)?.label || task.release || ""}
                    onChange={(val) => updateTaskField(task.id, "release", val)}
                    options={relOptions}
                    masterData={mArr}
                    polos
                    disabled={!isEditable}
                    className="text-[11px]"
                  />
                );
                break;

              case "updated":
                content = (
                  <span className="font-medium text-content-subtle whitespace-nowrap">
                    {task.updatedAt
                      ? formatDistanceToNow(ensureDate(task.updatedAt), { addSuffix: true })
                      : "-"}
                  </span>
                );
                break;

              case "created":
                content = (
                  <span className="font-medium text-content-subtle whitespace-nowrap">
                    {task.createdAt ? format(ensureDate(task.createdAt), "d MMM yyyy") : "-"}
                  </span>
                );
                break;
            }

            return (
              <td
                key={col.id}
                className={cn(
                  "border-r border-border-faint/50 whitespace-nowrap overflow-hidden text-ellipsis",
                  isCompact && "py-0.5"
                )}
                style={{ width: col.width }}
              >
                {content}
              </td>
            );
          })}

        <td className={cn("relative", isCompact && "py-0.5")}>
          <div className="flex items-center justify-center gap-1.5">
            {/* #604 — tombol Hapus pindah ke DEPAN judul (sel "work"). */}
            <div className="relative">
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveContextMenuTaskId(activeContextMenuTaskId === task.id ? null : task.id);
                }}
                className="p-1 bg-surface-muted hover:bg-primary-surface text-content-secondary hover:text-content-inverse border border-border-panel-divider rounded-lg transition-all cursor-pointer shadow-xs font-medium"
                title={t("issueRow.actionMenu")}
              >
                <MoreVertical className="w-3.5 h-3.5 shrink-0" />
              </button>
              {activeContextMenuTaskId === task.id && (
                <>
                  <div
                    className="fixed inset-0 z-[100]"
                    onClick={(e) => {
                      e.stopPropagation();
                      setActiveContextMenuTaskId(null);
                    }}
                  />
                  <div className="absolute right-0 mt-1 w-36 bg-surface border border-border-panel-divider rounded-lg shadow-xl z-[101] overflow-hidden py-1">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedTaskForDetail(task);
                        setCurrentView("issueDetail");
                        setActiveContextMenuTaskId(null);
                      }}
                      className="w-full text-left px-3 py-1.5 text-[11px] font-medium text-content-secondary hover:bg-surface-sunken flex items-center gap-2 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5 text-content-subtle" />
                      <span>{t("issueRow.viewDetails")}</span>
                    </button>
                    {isEditable && (
                      <MoveHandle task={task} onChoose={() => setActiveContextMenuTaskId(null)} />
                    )}
                    {canDelete && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteTask?.(task.id);
                          setActiveContextMenuTaskId(null);
                        }}
                        className="w-full text-left px-3 py-1.5 text-[11px] font-medium text-red-600 hover:bg-red-500/10 flex items-center gap-2 cursor-pointer border-t border-border-faint"
                      >
                        <Trash className="w-3.5 h-3.5 text-red-400" />
                        <span>{t("issueRow.deleteIssue")}</span>
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </td>
      </motion.tr>

      {/* Inline Add Row */}
      {expandedTasks.has(task.id) && inlineAddingTaskId === task.id && (
        <IssueTableInlineAddRow
          taskId={task.id}
          tipeInduk={task.type}
          depth={depth}
          canReorder={canReorder}
          isCompact={isCompact}
          issueTableColumns={issueTableColumns}
          inlineTitleMap={inlineTitleMap}
          setInlineTitleMap={setInlineTitleMap}
          setInlineAddingTaskId={setInlineAddingTaskId}
          isInlineTypeOpen={isInlineTypeOpen}
          setIsInlineTypeOpen={setIsInlineTypeOpen}
          inlineAddPriority={inlineAddPriority}
          setInlineAddPriority={setInlineAddPriority}
          inlineAddAssigneeId={inlineAddAssigneeId}
          setInlineAddAssigneeId={setInlineAddAssigneeId}
          isCreating={isCreating}
          createSubtask={createSubtask}
          masterData={mArr}
          projectMembers={projectMembers}
        />
      )}

      <AnimatePresence initial={false}>
        {isExpanded &&
          subtasks.map((s) => (
            <IssueTableRow
              {...props}
              key={s.id}
              task={s}
              depth={depth + 1}
              isSelected={props.isSelected}
            />
          ))}
      </AnimatePresence>
    </React.Fragment>
  );
};
