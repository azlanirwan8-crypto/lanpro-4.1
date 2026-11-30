import { useTranslation } from "react-i18next";
import React, { useRef } from "react";
import {
  DragDropContext,
  Droppable as _Droppable,
  Draggable as _Draggable,
} from "@hello-pangea/dnd";
const Droppable = _Droppable as any;
const Draggable = _Draggable as any;

import { cn } from "../../lib/utils";
import { cariMaster, gayaLabel, warnaDariMaster } from "../../lib/warnaLabel";
import { Task } from "../../types";
import { UserAvatar, AvatarKosong } from "../../components/ui/UserAvatar";
import { LabelChip, ChipTanggal, StyledDropdown } from "../../components/ui/CommonComponents";
import { PageHeader } from "../../components/ui/PageHeader";
import { PlanningViewProps } from "./types";
import { usePlanning } from "./hooks";
import { useAppStore } from "../../store/useAppStore";
import { BacklogSection } from "./BacklogSection";
import { SprintSection } from "./SprintSection";
import { useMobileAction } from "../../contexts/MobileActionContext";
import { TugasScopeToggle } from "../../components/ui/TugasScopeToggle";
import { useLingkupTugas } from "../../hooks/useLingkupTugas";
import { tutupLeluhur } from "../../lib/tugasSaya";
import { canEditIssue } from "../issues/issuePermissions";

export const PlanningView: React.FC<PlanningViewProps> = (props) => {
  const { t } = useTranslation();
  const {
    tasks: tasksProyek,
    sprints,
    masterData,
    projectMembers,
    expandedSprintId,
    setExpandedSprintId,
    setSelectedTaskForDetail,
    setIsTaskDetailModalOpen,
    setIsNewSprintModalOpen,
    setIsEditSprintModalOpen,
    setEditingSprint,
    handleStartSprint,
    handleCompleteSprint,
    handleDeleteSprint,
    handleDragEndPlanning,
    hasPermission,
    updateTaskField,
    isUpdatingTask,
    userRole,
    currentUserProfile,
    user,
  } = props;

  // #688 — backlog, sprint, dan epics di layar ini dibaca dari SATU array.
  // Menyaring di kedua section akan membiarkan salah satunya lupa menyaring.
  const { lingkup, setLingkup, saring } = useLingkupTugas(currentUserProfile || user);
  const tasksTerpilih = React.useMemo(() => saring(tasksProyek), [tasksProyek, saring]);
  // #689 — layar ini MENGELAMPOKKAN kartu per induk. Epic milik orang lain yang
  // menjadi induk kartu saya harus tetap ikut, tidak peduli apakah ia "milik
  // saya": tanpa baris induk, kartunya tidak punya tempat duduk sementara
  // badge jumlah tetap menghitungnya — "ada 3 tugas" di atas dua kartu.
  const tasks = React.useMemo(
    () => tutupLeluhur(tasksTerpilih, tasksProyek),
    [tasksTerpilih, tasksProyek]
  );

  const { canEditPlanning } = usePlanning(props);

  const { registerAction, unregisterAction } = useMobileAction();

  React.useEffect(() => {
    if (canEditPlanning && setIsNewSprintModalOpen) {
      registerAction({
        id: "sprint-add-new",
        label: t("planning.createSprint") || "Buat Sprint Baru",
        onClick: () => setIsNewSprintModalOpen(true),
        canCreate: canEditPlanning,
      });
    } else {
      unregisterAction("sprint-add-new");
    }
    return () => unregisterAction("sprint-add-new");
  }, [canEditPlanning, setIsNewSprintModalOpen, registerAction, unregisterAction, t]);

  const isUserMatch = (fieldVal: string | null | undefined) => {
    if (!fieldVal) return false;
    const f = fieldVal.toLowerCase().trim();
    const options = [currentUserProfile?.uid, currentUserProfile?.id, currentUserProfile?.username]
      .filter((s): s is string => Boolean(s))
      .map((s) => s.toLowerCase().trim());
    return options.includes(f);
  };

  const canDragTask = (task: Task) => {
    // 3. User is Admin or Manager
    if (["admin", "manager"].includes(userRole)) {
      return true;
    }
    // 1. User is the direct creator (Reporter) of the task/sub-task
    if (isUserMatch(task.reporterId)) {
      return true;
    }
    // 2. User is the Reporter of the PARENT ISSUE (Epic)
    if (task.parentId) {
      // #688 — pencarian induknya di array SEBELUM disaring. Keputusan boleh-tidak
      // boleh diseret bukan hak tampilan: kalau induknya ikut tersaring oleh
      // "My Tasks", task yang seharusnya bisa digeser tiba-tiba terkunci.
      const parentEpic = tasksProyek.find((t) => t.id === task.parentId);
      if (parentEpic && isUserMatch(parentEpic.reporterId)) {
        return true;
      }
    }
    return false;
  };

  const statusRequests = useRef(new Set<string>());
  const statusOptions = masterData.flatMap(({ type, code, label, color, icon }) =>
    type === "status" && code ? [{ id: code, label, color, icon }] : []
  );

  const renderSprintStatus = (task: Task) => {
    const isOwner = task.assigneeId === user?.uid || task.reporterId === user?.uid;
    if (
      !hasPermission ||
      !updateTaskField ||
      !statusOptions.length ||
      !hasPermission(userRole, "issueList", "update", isOwner, currentUserProfile?.permissions) ||
      !canEditIssue(task, { userRole, currentUserProfile, user, hasPermission })
    ) {
      return <LabelChip kelompok="status" nilai={task.status} masterData={masterData} />;
    }

    const currentStatus = cariMaster(masterData, "status", task.status)?.code || task.status;
    return (
      <div
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => event.stopPropagation()}
        onMouseDown={(event) => event.stopPropagation()}
        onTouchStart={(event) => event.stopPropagation()}
      >
        <StyledDropdown
          alignEnd
          type="status"
          masterData={masterData}
          options={statusOptions}
          value={currentStatus}
          disabled={isUpdatingTask?.[task.id]}
          onChange={async (status) => {
            if (status === currentStatus || statusRequests.current.has(task.id)) return;
            statusRequests.current.add(task.id);
            try {
              await updateTaskField(task.id, "status", status);
            } finally {
              statusRequests.current.delete(task.id);
            }
          }}
        />
      </div>
    );
  };

  const renderDraggableTask = (task: Task, index: number, variant: "card" | "row" = "card", sprintAktif = false) => {
    const isDragDisabled = !canDragTask(task);
    // #564 — warna garis kiri & rona kartu datang dari MasterData, bukan kamus
    // Tailwind lokal: kartu = hex priority, baris = hex status.
    const hexPrioritas = warnaDariMaster(masterData, "priority", task.priority);
    const hexStatus = warnaDariMaster(masterData, "status", task.status);
    return (
      <Draggable key={task.id} draggableId={task.id} index={index} isDragDisabled={isDragDisabled}>
        {(provided: any, snapshot: any) => (
          <div
            ref={provided.innerRef}
            {...provided.draggableProps}
            {...provided.dragHandleProps}
            style={{ ...provided.draggableProps.style }}
            className="outline-none"
          >
            <div
              onClick={() => {
                setSelectedTaskForDetail(task);
                setIsTaskDetailModalOpen(false);
                useAppStore.getState().setCurrentView("issueDetail" as any);
              }}
              style={
                task.isBlocked
                  ? undefined
                  : gayaLabel(variant === "card" ? hexPrioritas : hexStatus)
              }
              className={cn(
                "transition-all duration-200 ease-out select-none border border-border-panel-divider/80 border-l-4",
                !task.isBlocked && "label-edge label-wash",
                variant === "card"
                  ? "group p-3 rounded-lg shadow-2xs cursor-pointer hover:shadow-xs hover:brightness-[0.985]"
                  : "group flex items-center px-2.5 py-1.5 rounded-lg shadow-2xs cursor-pointer hover:brightness-[0.985]",
                task.isBlocked &&
                  "border-l-danger bg-danger/5 border-danger/30 ring-1 ring-danger/50",
                snapshot.isDragging &&
                  "shadow-xl ring-2 ring-primary/20 scale-[1.02] z-50 bg-surface border-primary"
              )}
            >
              {variant === "card" ? (
                <div className="flex flex-col gap-1.5">
                  <h4 className="text-xs font-normal text-content-body leading-snug line-clamp-2">
                    {task.title}
                  </h4>
                  <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 mt-1 pt-1 border-t border-border-faint">
                    <div className="flex items-center gap-2">
                      {task.assigneeId ? (
                        <UserAvatar
                          uid={task.assigneeId}
                          members={projectMembers}
                          className="w-5 h-5"
                        />
                      ) : (
                        <AvatarKosong className="w-5 h-5" />
                      )}
                      <ChipTanggal tanggal={task.dueDate} />
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {task.priority && (
                        <LabelChip
                          kelompok="priority"
                          nilai={task.priority}
                          masterData={masterData}
                          ikon
                        />
                      )}
                      <LabelChip kelompok="status" nilai={task.status} masterData={masterData} />
                    </div>
                  </div>
                </div>
              ) : (
                <div className="grid w-full min-w-0 items-center gap-x-2 gap-y-1 sm:grid-cols-[minmax(0,1fr)_minmax(0,19rem)]">
                  <h4
                    className="min-w-0 max-w-full break-words text-[11px] font-normal leading-4 text-content-strong sm:truncate"
                    title={task.title}
                  >
                    {task.title}
                  </h4>
                  <div className="grid w-full max-w-[19rem] grid-cols-[minmax(0,6rem)_minmax(0,7.5rem)_1.25rem_minmax(0,3rem)] items-center gap-x-1.5">
                    <div className="min-w-0">
                      <LabelChip
                        kelompok="priority"
                        nilai={task.priority}
                        masterData={masterData}
                        ikon
                        className="max-w-full whitespace-normal [overflow-wrap:anywhere]"
                      />
                    </div>
                    <div className="min-w-0">
                      {sprintAktif ? renderSprintStatus(task) : (
                        <LabelChip
                          kelompok="status"
                          nilai={task.status}
                          masterData={masterData}
                          className="max-w-full whitespace-normal [overflow-wrap:anywhere]"
                        />
                      )}
                    </div>
                    {task.assigneeId ? (
                      <UserAvatar
                        uid={task.assigneeId}
                        members={projectMembers}
                        className="w-5 h-5"
                      />
                    ) : (
                      <AvatarKosong className="w-5 h-5" />
                    )}
                    <ChipTanggal tanggal={task.dueDate} className="justify-self-start" />
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </Draggable>
    );
  };

  return (
    <div className="flex-1 overflow-y-auto md:overflow-hidden bg-surface-muted flex flex-col h-[calc(100dvh-64px)] text-left">
      <PageHeader
        title={t("planning.sprintPlanning")}
        actions={<TugasScopeToggle value={lingkup} onChange={setLingkup} />}
      />
      <DragDropContext onDragEnd={handleDragEndPlanning}>
        <div className="flex flex-col md:flex-row flex-1 gap-5 w-full h-full min-h-0 px-2 sm:px-4 md:px-5 pt-3 md:pt-4 pb-20 sm:pb-4 md:pb-5">
          <div className="w-full md:w-[320px] lg:w-[360px] xl:w-[380px] h-[220px] sm:h-[280px] md:h-full surface-panel shrink-0 flex flex-col bg-surface border border-border-panel-divider/80 rounded-lg overflow-hidden shadow-2xs">
            <Droppable droppableId="backlog">
              {(provided: any) => (
                <div
                  {...provided.droppableProps}
                  ref={provided.innerRef}
                  className="h-full flex flex-col"
                >
                  <BacklogSection
                    tasks={tasks}
                    masterData={masterData}
                    renderDraggableTask={renderDraggableTask}
                    canEditPlanning={canEditPlanning}
                    onAddSprint={() => setIsNewSprintModalOpen(true)}
                  />
                  {provided.placeholder}
                </div>
              )}
            </Droppable>
          </div>
          <div className="flex-1 flex flex-col h-full overflow-hidden min-w-0">
            <SprintSection
              sprints={sprints}
              tasks={tasks}
              masterData={masterData}
              projectMembers={projectMembers}
              expandedSprintId={expandedSprintId}
              setExpandedSprintId={setExpandedSprintId}
              renderDraggableTask={renderDraggableTask}
              handleStartSprint={handleStartSprint}
              handleCompleteSprint={handleCompleteSprint}
              handleDeleteSprint={handleDeleteSprint}
              canEditPlanning={canEditPlanning}
              setEditingSprint={setEditingSprint}
              setIsEditSprintModalOpen={setIsEditSprintModalOpen}
            />
          </div>
        </div>
      </DragDropContext>
    </div>
  );
};
