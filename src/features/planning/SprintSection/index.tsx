import { useTranslation } from "react-i18next";
import React, { useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  Calendar,
  ChevronDown,
  ChevronRight,
  Edit2,
  Trash2,
  CheckCircle2,
  Rocket,
  MoreVertical,
  Zap,
} from "lucide-react";
import { format } from "date-fns";
import { cn, ensureDate } from "../../../lib/utils";
import { getAllDescendants, getTaskDepth } from "../../../lib/taskTree";
import { TypeIcon } from "../../../components/ui/CommonComponents";
import { gayaLabel, warnaDariMaster } from "../../../lib/warnaLabel";
import { Task, Sprint, MasterData, UserProfile } from "../../../types";
import { statusSelesai } from "../../../lib/statusSelesai";
import { RingkasanSprint } from "./RingkasanSprint";
import { Droppable as _Droppable } from "@hello-pangea/dnd";

const Droppable = _Droppable as any;

interface SprintSectionProps {
  sprints: Sprint[];
  tasks: Task[];
  masterData?: MasterData[];
  /** Dipakai panel "beban per anggota" untuk menampilkan nama + avatar. */
  projectMembers?: UserProfile[];
  expandedSprintId: string | null;
  setExpandedSprintId: (id: string) => void;
  renderDraggableTask: (task: Task, index: number, variant: "card" | "row", sprintAktif?: boolean) => React.ReactNode;
  handleStartSprint: (id: string) => void;
  handleCompleteSprint: (id: string) => void;
  handleDeleteSprint: (id: string) => void;
  canEditPlanning: boolean;
  setEditingSprint: (sprint: Sprint) => void;
  setIsEditSprintModalOpen: (open: boolean) => void;
}

export const SprintSection: React.FC<SprintSectionProps> = ({
  sprints,
  tasks,
  masterData = [],
  projectMembers = [],
  expandedSprintId,
  setExpandedSprintId,
  renderDraggableTask,
  handleStartSprint,
  handleCompleteSprint,
  handleDeleteSprint,
  canEditPlanning,
  setEditingSprint,
  setIsEditSprintModalOpen,
}) => {
  const { t } = useTranslation();
  const [activeSprintMenuId, setActiveSprintMenuId] = useState<string | null>(null);
  // Permintaan pemilik 15 Okt: kelompok (epic/standalone) default TERTUTUP —
  // pengguna sendiri yang membuka lewat chevron; simpul pohon di dalamnya tetap
  // default terbuka. Yang disimpan hanya kunci yang di-toggle dari defaultnya,
  // jadi satu Set per sprint cukup untuk kedua arah.
  const [collapsedParents, setCollapsedParents] = useState<Record<string, Set<string>>>({});

  const toggleExpand = (sprintId: string, parentId: string) => {
    setCollapsedParents((prev) => {
      const sprintSet = prev[sprintId] || new Set();
      const next = new Set(sprintSet);
      if (next.has(parentId)) {
        next.delete(parentId);
      } else {
        next.add(parentId);
      }
      return { ...prev, [sprintId]: next };
    });
  };

  /* `indukTerbuka`, bukan `isExpanded`: di dalam `.map(sprint => ...)` di bawah
   * ada `const isExpanded` boolean untuk sprint-nya sendiri, dan nama yang sama
   * di lingkup dalam menutupi fungsi ini — itulah yang membuat `tsc --noEmit`
   * merah di `main` ("Type 'Boolean' has no call signatures"). */
  const indukTerbuka = (sprintId: string, parentId: string) => {
    const diToggle = collapsedParents[sprintId]?.has(parentId) ?? false;
    return parentId.startsWith("node-") ? !diToggle : diToggle;
  };

  return (
    <div className="flex-1 overflow-auto space-y-3.5 pb-16 pr-1 min-h-0 custom-scrollbar">
      {/* #689 — `sprints.sort()` di sini MEMUTASI array yang datang dari props:
          urutan di store berubah tanpa setState, dan render berikutnya melihat
          array yang sudah dibalik. Disalin dulu. */}
      {[...sprints]
        .sort((a, b) => ensureDate(b.startDate).getTime() - ensureDate(a.startDate).getTime())
        .map((sprint) => {
          const sprintTasks = tasks.filter(
            (t) => t.sprintId === sprint.id && (t.type || "").toLowerCase() !== "epic"
          );
          const totalTasks = sprintTasks.length;
          const doneTaskList = sprintTasks.filter((t) => statusSelesai(t.status, masterData));
          const doneTasks = doneTaskList.length;
          const totalPoints = sprintTasks.reduce((acc, t) => acc + (t.storyPoints || 0), 0);
          const donePoints = doneTaskList.reduce((acc, t) => acc + (t.storyPoints || 0), 0);
          // #313 — samakan metrik: pakai poin bila ada, else hitungan tugas
          const completionPercentage =
            totalPoints > 0
              ? Math.round((donePoints / totalPoints) * 100)
              : totalTasks > 0
                ? Math.round((doneTasks / totalTasks) * 100)
                : 0;

          const isExpanded =
            expandedSprintId === sprint.id ||
            (expandedSprintId === null && sprint.status === "active");

          const isOverdue =
            sprint.status === "active" &&
            sprint.endDate &&
            ensureDate(sprint.endDate) < new Date(new Date().setHours(0, 0, 0, 0));

          return (
            <div
              key={sprint.id}
              className={cn(
                "content-card bg-surface border overflow-hidden transition-all duration-200 shadow-2xs",
                sprint.status === "active"
                  ? isOverdue
                    ? "border-red-400 ring-2 ring-red-50"
                    : "border-primary ring-2 ring-primary/10"
                  : sprint.status === "planned"
                    ? "border-border-panel-divider/90 hover:border-primary/40"
                    : "border-border-panel-divider/60 bg-surface-sunken/40 opacity-95",
                isExpanded && sprint.status !== "active" ? "border-primary/30" : ""
              )}
            >
              {/* Header Sprint (Presisi Gambar 1) */}
              <div
                className="p-4 sm:p-5 flex flex-col gap-4 cursor-pointer hover:bg-surface-sunken/40 transition border-b border-border-divider"
                onClick={() => setExpandedSprintId(isExpanded ? "" : sprint.id)}
              >
                {/* #364 — judul + fase + aksi sejajar 1 baris; tanggal di bawah */}
                <div className="flex items-center justify-between gap-2 sm:gap-4">
                  {/* Sisi Kiri: Icon Roket + Name + Status + Date */}
                  <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
                    <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-full bg-primary text-content-inverse flex items-center justify-center shadow-xs shrink-0">
                      <Rocket className="w-4 h-4 sm:w-5 sm:h-5 text-content-inverse" />
                    </div>
                    <div className="flex flex-col min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                        <h3 className="font-semibold text-content-strong text-sm truncate min-w-0">
                          {sprint.name?.trim() || t("planning.untitledSprint")}
                        </h3>
                        <span
                          className={cn(
                            "text-[10px] font-normal px-2 py-0.5 rounded-full border shrink-0",
                            sprint.status === "active"
                              ? isOverdue
                                ? "bg-red-500/10 text-red-600 border-red-500/20"
                                : "bg-emerald-500/10 text-emerald-600 border-emerald-500/20"
                              : sprint.status === "planned"
                                ? "bg-blue-500/10 text-blue-600 border-blue-500/20"
                                : "bg-surface-sunken text-content-muted border-border-panel-divider"
                          )}
                        >
                          {sprint.status === "active"
                            ? t("planning.active")
                            : sprint.status === "planned"
                              ? t("planning.planned")
                              : t("planning.completed")}
                        </span>
                        {(sprint.status === "active" || sprint.status === "completed") && (
                          <span
                            className="text-[10px] font-normal px-2 py-0.5 rounded-full border shrink-0 bg-warning-surface/20 text-warning-text border-warning/30"
                            title={t("toast.sprintScopeLocked")}
                          >
                            {t("planning.scopeLocked", "Lingkup terkunci")}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 text-xs text-content-subtle font-normal mt-0.5 min-w-0">
                        <Calendar className="w-3.5 h-3.5 text-content-subtle shrink-0" />
                        <span className="truncate">
                          {sprint.startDate && sprint.endDate
                            ? `${format(ensureDate(sprint.startDate), "MMM d, yyyy")} - ${format(ensureDate(sprint.endDate), "MMM d, yyyy")} ${
                                Math.ceil(
                                  (ensureDate(sprint.endDate).getTime() -
                                    ensureDate(sprint.startDate).getTime()) /
                                    (1000 * 60 * 60 * 24)
                                ) > 0
                                  ? `(${Math.ceil((ensureDate(sprint.endDate).getTime() - ensureDate(sprint.startDate).getTime()) / (1000 * 60 * 60 * 24))} days)`
                                  : ""
                              }`
                            : t("planning.noDates", "Belum ada tanggal")}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Sisi Tengah: Sprint Goal (Pemisah Garis Vertikal - Tanpa Ikon Pensil) */}
                  <div className="hidden md:flex flex-col min-w-0 flex-1 border-l border-border-divider/80 pl-5 my-0.5 max-w-md">
                    <div className="text-xs font-normal text-primary">Sprint Goal</div>
                    <p className="text-xs text-content-body font-normal leading-relaxed line-clamp-2 mt-0.5">
                      {sprint.goal ||
                        t(
                          "planning.defaultGoal",
                          "Selesaikan alur pendaftaran dan siapkan modul dependensi transaksi."
                        )}
                    </p>
                  </div>

                  {/* Sisi Kanan: Action Buttons — sejajar judul/fase */}
                  <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                    {canEditPlanning && (
                      <>
                        {sprint.status === "planned" && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleStartSprint(sprint.id);
                            }}
                            className="btn-animation waves-effect waves-light btn-primary h-8 px-3 text-xs font-normal rounded-lg flex items-center gap-1.5 shadow-xs shrink-0 cursor-pointer"
                          >
                            <Zap className="w-3.5 h-3.5 fill-current" />{" "}
                            <span>{t("planning.start")}</span>
                          </button>
                        )}
                        {sprint.status === "active" && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleCompleteSprint(sprint.id);
                            }}
                            className="btn-animation waves-effect waves-light btn-success h-8 px-3 text-xs font-normal rounded-lg flex items-center gap-1.5 shadow-xs shrink-0 cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />{" "}
                            <span>{t("planning.complete")}</span>
                          </button>
                        )}

                        {/* Tombol Opsi Titik 3 Dropdown Popover */}
                        <div className="relative">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setActiveSprintMenuId(
                                activeSprintMenuId === sprint.id ? null : sprint.id
                              );
                            }}
                            className="btn-animation waves-effect waves-light p-2 text-content-subtle hover:text-content-strong hover:bg-surface border border-border-panel-divider rounded-lg transition-colors cursor-pointer"
                            title={t("planning.sprintOptions", "Opsi Sprint")}
                          >
                            <MoreVertical className="w-4 h-4" />
                          </button>

                          {activeSprintMenuId === sprint.id && (
                            <div
                              className="absolute right-0 mt-1.5 w-36 bg-surface border border-border-panel-divider rounded-xl shadow-lg z-50 overflow-hidden py-1"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                onClick={() => {
                                  setActiveSprintMenuId(null);
                                  setEditingSprint(sprint);
                                  setIsEditSprintModalOpen(true);
                                }}
                                className="w-full px-3 py-2 text-left text-xs font-normal text-content-strong hover:bg-surface-sunken flex items-center gap-2 transition-colors cursor-pointer"
                              >
                                <Edit2 className="w-3.5 h-3.5 text-primary" />
                                <span>{t("planning.editSprint", "Edit Sprint")}</span>
                              </button>
                              <button
                                onClick={() => {
                                  setActiveSprintMenuId(null);
                                  handleDeleteSprint(sprint.id);
                                }}
                                className="w-full px-3 py-2 text-left text-xs font-normal text-red-600 hover:bg-red-500/10 flex items-center gap-2 transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5 text-red-500" />
                                <span>{t("planning.deleteSprint", "Hapus Sprint")}</span>
                              </button>
                            </div>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                </div>

                {isExpanded ? (
                  <RingkasanSprint
                    sprintTasks={sprintTasks}
                    masterData={masterData}
                    projectMembers={projectMembers}
                    totalTasks={totalTasks}
                    doneTasks={doneTasks}
                    totalPoints={totalPoints}
                    donePoints={donePoints}
                    completionPercentage={completionPercentage}
                  />
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-content-secondary">
                    {sprint.goal && <span className="md:hidden">{sprint.goal}</span>}
                    <span>
                      {t("planning.progress")} · {completionPercentage}%
                    </span>
                  </div>
                )}
              </div>

              <AnimatePresence>
                {isExpanded && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{
                      height: "auto",
                      opacity: 1,
                      transition: {
                        height: { type: "spring", stiffness: 150, damping: 22 },
                        opacity: { duration: 0.2 },
                      },
                    }}
                    exit={{
                      height: 0,
                      opacity: 0,
                      transition: { height: { duration: 0.2 }, opacity: { duration: 0.15 } },
                    }}
                    className="overflow-hidden bg-surface-sunken/30"
                  >
                    <div className="p-3.5 pt-2">
                      <Droppable droppableId={sprint.id}>
                        {(provided: any, snapshot: any) => {
                          const sprintEpics = tasks.filter(
                            (t) =>
                              (t.type || "").toLowerCase() === "epic" &&
                              sprintTasks.some((st) => st.parentId === t.id)
                          );

                          const sprintIds = new Set(sprintTasks.map((t) => t.id));
                          // #812 — "yatim": tugas sprint yang induknya (non-epik)
                          // TIDAK ikut sprint dan tidak tercakup epik mana pun.
                          // Metrik Isu dan panel beban menghitungnya, tapi
                          // sebelum #812 tidak ada pintu render untuknya — ia
                          // terlihat sebagai baris beban (mis. "0/1") tanpa
                          // kartunya di daftar. `terlaporEpik` = id yang sudah
                          // tercakup bagian epik, supaya yatim yang jatuh ke
                          // "standalone" tidak ikut menggandakan yang sudah
                          // tampil di bagian epik.
                          const terlaporEpik = new Set<string>();
                          for (const epic of sprintEpics) {
                            for (const d of getAllDescendants(epic.id, tasks)) {
                              if (sprintIds.has(d.id)) terlaporEpik.add(d.id);
                            }
                          }

                          /* `string`, bukan `string | null`: kedua pemanggil
                           * mengirim `epic.id` atau penanda "standalone", dan
                           * `getAllDescendants` di bawah hanya menerima string.
                           * Tipe yang lebih lebar dari kenyataannya inilah yang
                           * membuat `tsc --noEmit` merah di `main`. */
                          const getSprintTasksForParent = (parentId: string) => {
                            if (parentId === "standalone") {
                              // Standalone: tanpa parent, DITAMBAH yatim (#812):
                              // ber-parent tetapi induknya tidak ikut sprint dan
                              // tidak tercakup epik — tanpa penampung ini kartu
                              // terhitung di metrik tapi tak pernah tampil.
                              return sprintTasks
                                .filter(
                                  (t) =>
                                    !t.parentId ||
                                    (!sprintIds.has(t.parentId as string) &&
                                      !terlaporEpik.has(t.id))
                                )
                                .map((t) => ({ task: t, depth: getTaskDepth(t, tasks) }));
                            }

                            // Untuk epic/parent: kumpulkan SEMUA descendant secara rekursif
                            const allDescendants = getAllDescendants(parentId, tasks);
                            const sprintDescendants = allDescendants.filter((t) =>
                              sprintTasks.some((st) => st.id === t.id)
                            );

                            return sprintDescendants.map((t) => ({
                              task: t,
                              depth: getTaskDepth(t, tasks),
                            }));
                          };

                          const anakPeta = new Map<string, Task[]>();
                          for (const t of sprintTasks) {
                            if (!t.parentId || (t.type || "").toLowerCase() === "epic") continue;
                            const wadah = anakPeta.get(t.parentId);
                            if (wadah) wadah.push(t);
                            else anakPeta.set(t.parentId, [t]);
                          }

                          let _draggablesRenderedCount = 0;

                          const garisTepi = (depth: number) =>
                            depth === 1
                              ? "rgb(var(--color-primary) / 0.4)"
                              : depth === 2
                                ? "rgb(var(--color-primary) / 0.25)"
                                : "rgb(var(--color-primary) / 0.15)";

                          // Pohon rekursif: tiap task ber-anak mendapat chevron
                          // sendiri sehingga sub-sub bisa dibuka/tutup per induk.
                          // Chevron DI LUAR Draggable agar toggle tidak mulai drag.
                          const renderPohon = (task: Task, depth: number): React.ReactNode => {
                            const anak = anakPeta.get(task.id) ?? [];
                            const kunci = `node-${task.id}`;
                            const terbuka = indukTerbuka(sprint.id, kunci);
                            const dndIndex = _draggablesRenderedCount++;

                            return (
                              <div key={task.id}>
                                <div
                                  className="mb-1.5 max-w-full overflow-hidden relative flex items-center gap-1"
                                  style={{
                                    paddingLeft: `${depth * 8}px`,
                                    borderLeft:
                                      depth > 0 ? `2px solid ${garisTepi(depth)}` : undefined,
                                  }}
                                >
                                  {anak.length > 0 ? (
                                    <button
                                      type="button"
                                      onClick={() => toggleExpand(sprint.id, kunci)}
                                      className="w-4 h-4 shrink-0 flex items-center justify-center text-content-muted hover:text-content-strong cursor-pointer rounded-sm"
                                    >
                                      {terbuka ? (
                                        <ChevronDown className="w-3.5 h-3.5" aria-hidden />
                                      ) : (
                                        <ChevronRight className="w-3.5 h-3.5" aria-hidden />
                                      )}
                                    </button>
                                  ) : depth >= 2 ? (
                                    <span
                                      className="w-4 shrink-0 flex items-center justify-center"
                                      aria-hidden
                                    >
                                      <span className="w-1 h-1 rounded-full bg-primary/40" />
                                    </span>
                                  ) : (
                                    <span className="w-4 shrink-0" aria-hidden />
                                  )}
                                  <div className="flex-1 min-w-0">
                                    {renderDraggableTask(task, dndIndex, "row", sprint.status === "active")}
                                  </div>
                                </div>
                                {terbuka && anak.map((a) => renderPohon(a, depth + 1))}
                              </div>
                            );
                          };

                          return (
                            <div
                              {...provided.droppableProps}
                              ref={provided.innerRef}
                              className={cn(
                                "min-h-[80px] transition-all duration-200 rounded-md p-2.5 border border-dashed",
                                snapshot.isDraggingOver
                                  ? "bg-primary-surface/10 border-primary shadow-2xs"
                                  : "border-border-panel-divider/80 bg-surface",
                                sprintTasks.length === 0 &&
                                  !snapshot.isDraggingOver &&
                                  "border-border-panel-divider"
                              )}
                            >
                              {sprintTasks.length === 0 && !snapshot.isDraggingOver ? (
                                <div className="flex items-center justify-center p-6 text-center">
                                  <p className="text-xs font-medium text-content-subtle">
                                    {t("planning.sprintEmptyDrag")}
                                  </p>
                                </div>
                              ) : (
                                <>
                                  {sprintEpics.flatMap((epic) => {
                                    const items = getSprintTasksForParent(epic.id);
                                    if (items.length === 0) return [];

                                    const epicExpanded = indukTerbuka(sprint.id, `epic-${epic.id}`);
                                    // #564 — warna baris epik mengikuti PRIORITY
                                    // epiknya sendiri; hex issue_type hanya jatuh
                                    // balik untuk epik tanpa priority.
                                    const jenisEpic = epic.type || "epic";
                                    const hexEpic = epic.priority
                                      ? warnaDariMaster(masterData, "priority", epic.priority)
                                      : warnaDariMaster(masterData, "issue_type", jenisEpic);

                                    return [
                                      <div
                                        key={`sprint-header-${epic.id}`}
                                        className="label-edge flex items-center justify-between px-2.5 py-1 border border-l-4 border-border-panel-divider rounded-md mb-1.5 mt-1.5 first:mt-0 cursor-pointer hover:bg-surface-muted/60 transition-colors"
                                        style={gayaLabel(hexEpic)}
                                        onClick={() => toggleExpand(sprint.id, `epic-${epic.id}`)}
                                      >
                                        <div className="flex items-center gap-2">
                                          {epicExpanded ? (
                                            <ChevronDown
                                              className="w-3.5 h-3.5 shrink-0"
                                              style={{ color: hexEpic }}
                                            />
                                          ) : (
                                            <ChevronRight
                                              className="w-3.5 h-3.5 shrink-0"
                                              style={{ color: hexEpic }}
                                            />
                                          )}
                                          <TypeIcon
                                            type={jenisEpic}
                                            className="w-3.5 h-3.5 shrink-0"
                                            masterData={masterData}
                                            warna={hexEpic}
                                          />
                                          <span
                                            className="text-xs font-normal leading-none"
                                            style={{ color: hexEpic }}
                                          >
                                            {epic.title}
                                          </span>
                                        </div>
                                        <div
                                          className="label-chip text-[10px] font-normal px-1.5 py-1 rounded-md border"
                                          style={gayaLabel(hexEpic)}
                                        >
                                          {items.length}
                                        </div>
                                      </div>,
                                      ...(epicExpanded
                                        ? items
                                            .filter(
                                              (i) =>
                                                i.task.parentId === epic.id ||
                                                !sprintIds.has(i.task.parentId as string)
                                            )
                                            .map((i) => renderPohon(i.task, i.depth))
                                        : []),
                                    ];
                                  })}

                                  {(() => {
                                    const items = getSprintTasksForParent("standalone");
                                    if (items.length === 0) return [];

                                    const standaloneExpanded = indukTerbuka(
                                      sprint.id,
                                      "standalone"
                                    );

                                    return [
                                      <div
                                        key="sprint-header-standalone"
                                        className="flex items-center justify-between px-2.5 py-1 bg-surface-muted/70 border border-border-panel-divider/60 rounded-md mb-1.5 mt-1.5 first:mt-0 cursor-pointer hover:bg-surface-muted transition-colors"
                                        onClick={() => toggleExpand(sprint.id, "standalone")}
                                      >
                                        <div className="flex items-center gap-2">
                                          {standaloneExpanded ? (
                                            <ChevronDown className="w-3.5 h-3.5 shrink-0 text-content-muted" />
                                          ) : (
                                            <ChevronRight className="w-3.5 h-3.5 shrink-0 text-content-muted" />
                                          )}
                                          <TypeIcon
                                            type="task"
                                            className="w-3.5 h-3.5 shrink-0"
                                            masterData={masterData}
                                          />
                                          <span className="text-xs font-normal text-content-secondary leading-none">
                                            {t("planning.standaloneTasks")}
                                          </span>
                                        </div>
                                        <div className="text-[10px] font-normal text-content-secondary bg-surface border border-border-panel-divider/60 px-1.5 py-1 rounded-md">
                                          {items.length}
                                        </div>
                                      </div>,
                                      ...(standaloneExpanded
                                        ? items.map((i) => renderPohon(i.task, i.depth))
                                        : []),
                                    ];
                                  })()}
                                </>
                              )}
                              {provided.placeholder}
                            </div>
                          );
                        }}
                      </Droppable>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        })}
    </div>
  );
};
