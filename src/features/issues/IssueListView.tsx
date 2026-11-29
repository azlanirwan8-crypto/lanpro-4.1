import { useTranslation } from "react-i18next";
import React, { useState, useMemo, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Search, List, RefreshCw } from "lucide-react";
import { DragDropContext, Droppable, Draggable, DropResult } from "@hello-pangea/dnd";
import { cn } from "../../lib/utils";
import { reorderTasks } from "./services/issues.service";
import { susunUrutanAkar } from "./lib/urutanAkar";
import { akarDaftar } from "./lib/akarDaftar";
import { keadaanDaftar, kunciPesanKosong } from "./lib/keadaanKosong";
import { toast } from "sonner";
import { Task } from "../../types";
import { useAppStore } from "../../store/useAppStore";
import { IssueListViewProps } from "./types";
import { useIssueList } from "./hooks";
import { styles } from "./styles";
import { ConfigureColumnsModal } from "./ConfigureColumnsModal";
import { IssueHeaderFiltersToolbar } from "./components/list/IssueHeaderFiltersToolbar";
import { IssueColumnFilter } from "./components/list/IssueColumnFilter";
import { IssueTableRow } from "./components/list/IssueTableRow";
import { IssueQuickCreateBar } from "./components/list/IssueQuickCreateBar";
import { IssueBulkActionsBar } from "./components/list/IssueBulkActionsBar";
import { IssueMobileCardView } from "./components/list/IssueMobileCardView";
import {
  isUserReporter as isUserReporterFn,
  canDeleteIssue as canDeleteIssueFn,
  canManageIssue as canManageIssueFn,
  canChangeReporter as canChangeReporterFn,
  canEditIssue as canEditIssueFn,
  IssuePermissionContext,
} from "./issuePermissions";
import { useMobileAction } from "../../contexts/MobileActionContext";
import { PageHeader } from "../../components/ui/PageHeader";
import { ListPageShell } from "../../components/ui/ListPageShell";
import { TugasScopeToggle } from "../../components/ui/TugasScopeToggle";
import { useLingkupTugas } from "../../hooks/useLingkupTugas";
import { useProjectStore } from "../../store/stores";
import { terminalStatusValues } from "./lib/issueFilterSnapshot";
import type { IssueFilterField, IssueDateField, IssueListFilterPayload } from "../../types/issueListFilters";

const FILTER_FIELD_BY_COLUMN: Partial<Record<string, IssueFilterField>> = {
  work: "type",
  assignee: "assignee",
  reporter: "reporter",
  priority: "priority",
  status: "status",
  progress: "progress",
  storyPoints: "storyPoints",
  sprint: "sprint",
  labels: "label",
  resolution: "resolution",
  category: "category",
  environment: "environment",
  projectRisk: "projectRisk",
  release: "release",
};

const DATE_FIELD_BY_COLUMN: Partial<Record<string, IssueDateField>> = {
  startDate: "startDate",
  endDate: "endDate",
  dueDate: "dueDate",
  updated: "updated",
  created: "created",
};

export const IssueListView: React.FC<IssueListViewProps> = (props) => {
  const { t } = useTranslation();
  const { density, setCurrentView } = useAppStore();
  const isCompact = density === "compact";
  // #688 — identitas lewat prop yang SUDAH diterima modul ini, bukan dari
  // `useAuth` (hook itu bukan context; memanggilnya di sini menghasilkan
  // sesi kosong). `currentUserProfile` lebih kaya daripada `user`.
  const { lingkup, setLingkup, punyaIdentitas } = useLingkupTugas(
    props.currentUserProfile || props.user
  );
  const {
    projectRole,
    tasks = [],
    projectMembers = [],
    masterData = [],
    userRole,
    currentUserProfile,
    setSelectedTaskForDetail,
    setIsTaskDetailModalOpen,
    hasPermission,
    deleteTask,
    bulkDeleteTasks,
    selectedProject,
    user,
    fetchTasks,
    sprints = [],
    updateTaskField,
    issueListPage: serverListPage,
    setIssueListPage: setServerListPage,
    issueListSearch: serverListSearch,
    setIssueListSearch: setServerListSearch,
    setIssueListFilters: setServerListFilters,
    issueListMeta,
  } = props;

  const isProjectMember = projectRole?.toLowerCase() === "member";
  const canReorder =
    (userRole === "admin" || userRole === "head" || userRole === "manager") && !isProjectMember;

  const {
    displayRoots,
    handleToggleSelectAll,
    handleToggleSelectOne,
    dateRanges,
    setDateRange,
    setFilterValues,
    setOverdue,
    clearAllFilters,
    currentFilterSnapshot,
    applyFilterSnapshot,
    issueSearch,
    setIssueSearch,
    listPage,
    setListPage,
    itemsPerPage,
    setItemsPerPage,
    expandedTasks,
    selectedTaskIds,
    setSelectedTaskIds,
    issueTableColumns,
    setIssueTableColumns,
    isConfigureColumnsOpen,
    setIsConfigureColumnsOpen,
    inlineAddingTaskId,
    setInlineAddingTaskId,
    inlineAddType,
    setInlineAddType,
    inlineAddPriority,
    setInlineAddPriority,
    inlineAddAssigneeId,
    setInlineAddAssigneeId,
    isInlineTypeOpen,
    setIsInlineTypeOpen,
    isCreating,
    toggleTaskExpansion,
    handleInlineAdd,
    handleReorderColumns,
  } = useIssueList({ ...props, updateTaskField });

  const useServerPaging = Boolean(issueListMeta);
  const effectiveListPage = useServerPaging ? serverListPage || 1 : listPage;
  const effectiveSetListPage = useServerPaging
    ? (page: number | ((p: number) => number)) => {
        const next = typeof page === "function" ? page(serverListPage || 1) : page;
        setServerListPage?.(next);
      }
    : setListPage;

  const effectiveItemsPerPage = useServerPaging ? issueListMeta?.limit || 25 : itemsPerPage;
  const pageRoots = useServerPaging
    ? displayRoots
    : displayRoots.slice(
        (effectiveListPage - 1) * effectiveItemsPerPage,
        effectiveListPage * effectiveItemsPerPage
      );

  useEffect(() => {
    if (!setServerListSearch) return;
    const timer = setTimeout(() => {
      setServerListSearch(issueSearch);
      setServerListPage?.(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [issueSearch, setServerListSearch, setServerListPage]);

  const [inlineAddSprintId, setInlineAddSprintId] = useState("");

  // Item #200/#201/#675 — pengelolaan: Reporter atau Administrator sistem.
  // Item #482 — Reporter: hanya Administrator sistem.
  // Item #483 — Hapus: admin sistem full; non-admin ikut checklist list.delete.
  const permCtx: IssuePermissionContext = { userRole, currentUserProfile, user, hasPermission };
  const isUserReporter = (issue: Task) => isUserReporterFn(issue, permCtx);
  const canDeleteIssue = (issue: Task) => canDeleteIssueFn(issue, permCtx);
  const canManageIssue = (issue: Task) => canManageIssueFn(issue, permCtx);
  const canChangeReporter = (issue: Task) => canChangeReporterFn(issue, permCtx);
  const canEditIssue = (issue: Task) => canEditIssueFn(issue, permCtx);

  const canCreateIssue = hasPermission ? hasPermission(userRole, "list", "create") : true;
  const { registerAction, unregisterAction } = useMobileAction();

  React.useEffect(() => {
    if (canCreateIssue && props.setIsNewTaskModalOpen) {
      registerAction({
        id: "issue-add-new",
        label: t("navigation.mobileAdd") || "Buat Issue Baru",
        onClick: () => props.setIsNewTaskModalOpen?.(true),
        canCreate: canCreateIssue,
      });
    } else {
      unregisterAction("issue-add-new");
    }
    return () => unregisterAction("issue-add-new");
  }, [canCreateIssue, props.setIsNewTaskModalOpen, registerAction, unregisterAction, t]);

  const rawTasks = Array.isArray(tasks) ? tasks : [];
  const mArr = Array.isArray(masterData) ? masterData : [];
  const filterPayload: IssueListFilterPayload = {
    filters: currentFilterSnapshot.filters,
    dateRanges: currentFilterSnapshot.dateRanges,
    ...(currentFilterSnapshot.legacyDateRange
      ? { legacyDateRange: currentFilterSnapshot.legacyDateRange }
      : {}),
    overdue: currentFilterSnapshot.overdue,
    terminalStatuses: terminalStatusValues(mArr),
  };

  useEffect(() => {
    if (!setServerListFilters) return;
    const hasColumnFilters =
      Object.values(currentFilterSnapshot.filters).some((values) => values?.length) ||
      Object.values(currentFilterSnapshot.dateRanges).some((range) => range.from || range.to) ||
      Boolean(
        currentFilterSnapshot.legacyDateRange?.from ||
          currentFilterSnapshot.legacyDateRange?.to ||
          currentFilterSnapshot.overdue
      );
    setServerListFilters(hasColumnFilters ? filterPayload : undefined);
    setServerListPage?.(1);
  }, [setServerListFilters, setServerListPage, currentFilterSnapshot, props.masterData]);

  // #689 butir (d) — empat sebab daftar ini kosong harus bisa dibedakan, jadi
  // keempatnya dibaca dari pipa yang sebenarnya: total menurut server → baris
  // yang datang untuk halaman ini → sisa setelah empat belas filter klien →
  // irisan halaman yang benar-benar dirender. Menghilangkan satu mata rantai
  // membuat "proyeknya kosong" dan "filtermu terlalu sempit" tampak identik.
  const akarTersedia = useMemo(
    () =>
      akarDaftar(Array.isArray(props.roots) && props.roots.length > 0 ? props.roots : rawTasks)
        .length,
    [props.roots, rawTasks]
  );

  const muatDaftarIsu = useProjectStore((s) => s.muatDaftarIsu);

  const keadaan = keadaanDaftar({
    tampil: pageRoots.length,
    sebelumSaring: akarTersedia,
    hasilSaring: displayRoots.length,
    total: useServerPaging ? (issueListMeta?.total ?? akarTersedia) : akarTersedia,
    adaQueryServer: useServerPaging && Boolean(serverListSearch?.trim()),
    mine: lingkup === "mine",
    punyaIdentitas,
  });
  const pesanKosong = kunciPesanKosong(keadaan);

  const cobaMuatUlang = () => {
    if (!fetchTasks) return;
    void fetchTasks(
      useServerPaging
        ? {
            rootsOnly: true,
            page: effectiveListPage,
            limit: effectiveItemsPerPage,
            search: issueSearch,
            filters: filterPayload,
          }
        : { rootsOnly: false }
    );
  };

  const [activeContextMenuTaskId, setActiveContextMenuTaskId] = useState<string | null>(null);

  const [inlineTitleMap, setInlineTitleMap] = useState<Record<string, string>>({});
  const [quickCreateTitle, setQuickCreateTitle] = useState("");

  const createSubtask = async (parentId: string, tipe?: string) => {
    const title = inlineTitleMap[parentId] || "";
    if (!title.trim()) {
      toast.error(t("toast.bulkTitleEmpty"));
      return;
    }
    setInlineTitleMap((prev) => ({ ...prev, [parentId]: "" }));
    await handleInlineAdd(parentId, title, tipe);
  };

  const createGlobalIssue = async () => {
    if (!quickCreateTitle.trim()) {
      toast.error(t("toast.bulkTitleEmpty"));
      return;
    }
    await handleInlineAdd(null, quickCreateTitle);
    setQuickCreateTitle("");
  };

  const handleDragEnd = async (result: DropResult) => {
    if (!result.destination) return;
    if (result.destination.index === result.source.index) return;

    // #689 — indeks dari perpustakaan seret-dan-lepas itu relatif terhadap apa
    // yang TAMPIL, sedangkan payload harus memotong array yang sama. Dulu kedua
    // hal ini dicampur (offset halaman dipakai memotong `displayRoots` yang saat
    // paging server sudah satu halaman), jadi halaman dua menghasilkan id
    // `undefined` dan TypeError mentah sampai ke pengguna. Sekarang: kalau tidak
    // sah, berhenti — mengirim apa pun di sini berarti menulis urutan yang tidak
    // pernah diminta pengguna.
    const orderedIds = susunUrutanAkar({
      daftar: displayRoots,
      memakaiServerPaging: useServerPaging,
      halaman: effectiveListPage,
      perHalaman: effectiveItemsPerPage,
      sumber: result.source.index,
      tujuan: result.destination.index,
    });
    if (!orderedIds) return;

    const toastId = toast.loading(t("toast.reorderingBacklog"));
    try {
      const response = await reorderTasks(selectedProject.id, orderedIds);

      if (response.status === "success") {
        toast.success(t("toast.backlogPrioritized"), { id: toastId });
      } else {
        throw new Error(response.message || "Failed to reorder");
      }
    } catch (err: any) {
      console.error("Failed to reorder tasks:", err);
      // #689 — `err.message` pernah tampil utuh di toast (pesan internal React:
      // "Cannot read properties of undefined"). Detailnya sudah ada di konsol;
      // yang dilihat pengguna hanya kegagalan yang bisa ia ulangi.
      toast.error(t("toast.reorderGagal"), { id: toastId });
    }
  };

  const hasActiveFilters =
    Object.values(currentFilterSnapshot.filters).some((values) => values?.length) ||
    Object.values(currentFilterSnapshot.dateRanges).some((range) => range.from || range.to) ||
    Boolean(
      currentFilterSnapshot.search.trim() ||
        currentFilterSnapshot.legacyDateRange?.from ||
        currentFilterSnapshot.legacyDateRange?.to ||
        currentFilterSnapshot.overdue
    );

  const filterableColumns = issueTableColumns.filter(
    (column) => FILTER_FIELD_BY_COLUMN[column.id] || DATE_FIELD_BY_COLUMN[column.id]
  );
  const renderColumnFilter = (column: (typeof issueTableColumns)[number]) => {
    const field = FILTER_FIELD_BY_COLUMN[column.id];
    const dateField = DATE_FIELD_BY_COLUMN[column.id];
    return (
      <IssueColumnFilter
        key={column.id}
        label={t(column.label)}
        projectId={selectedProject?.id}
        search={serverListSearch || issueSearch}
        filters={filterPayload}
        mineOnly={lingkup === "mine"}
        field={field}
        selectedValues={field ? currentFilterSnapshot.filters[field] || [] : []}
        onValuesChange={field ? (values) => setFilterValues(field, values) : undefined}
        dateField={dateField}
        dateRange={dateField ? currentFilterSnapshot.dateRanges[dateField] : undefined}
        onDateRangeChange={
          dateField ? (from, to) => setDateRange(dateField, from, to) : undefined
        }
        overdue={dateField === "dueDate" && currentFilterSnapshot.overdue}
        onOverdueChange={dateField === "dueDate" ? setOverdue : undefined}
        masterData={mArr}
        members={projectMembers}
        sprints={sprints}
      />
    );
  };

  return (
    <ListPageShell
      className="h-full"
      header={
        <PageHeader
          title={t("sidebar.issueList")}
          actions={<TugasScopeToggle value={lingkup} onChange={setLingkup} />}
        />
      }
    >
      <div className={cn(styles.container, "rounded-none border-0 shadow-none flex-auto min-h-0")}>
        <IssueHeaderFiltersToolbar
          search={issueSearch}
          setSearch={setIssueSearch}
          projectId={selectedProject?.id}
          snapshot={currentFilterSnapshot}
          onApplySavedFilter={applyFilterSnapshot}
          hasActiveFilters={hasActiveFilters}
          clearAll={clearAllFilters}
          openColumnSettings={() => setIsConfigureColumnsOpen(true)}
        />
        <div className="flex sm:hidden items-center gap-2 overflow-x-auto border-b border-border-faint py-1">
          {filterableColumns.map((column) => (
            <div
              key={column.id}
              className="flex shrink-0 items-center gap-1 rounded border border-border-faint bg-surface px-2 py-1"
            >
              <span className="text-[11px] text-content-secondary">{t(column.label)}</span>
              {renderColumnFilter(column)}
            </div>
          ))}
        </div>

        {/* #689 butir (d) — permintaan yang sedang jalan atau yang gagal harus
            kelihatan. Sebelum ini `fetchTasks` menelan galatnya (`catch` isi
            `console` saja), jadi halaman yang gagal dimuat tetap menampilkan
            baris respons sebelumnya seolah-olah itu data baru. */}
        {muatDaftarIsu === "galat" ? (
          <div
            role="alert"
            data-testid="isu-galat-muat"
            className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 mb-2 rounded-md border border-border-panel-divider bg-surface-sunken"
          >
            <div>
              <p className="text-xs font-medium text-content-strong">
                {t("issues.loadFailedTitle")}
              </p>
              <p className="text-[11px] text-content-subtle">{t("issues.loadFailedHint")}</p>
            </div>
            <button
              type="button"
              data-testid="isu-coba-lgi"
              onClick={cobaMuatUlang}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-border-panel-divider bg-surface text-xs font-medium text-content-strong hover:bg-surface-muted cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              {t("issues.retry")}
            </button>
          </div>
        ) : muatDaftarIsu === "memuat" ? (
          <p data-testid="isu-memuat" className="py-2 mb-2 text-[11px] text-content-subtle">
            {t("issues.refreshPending")}
          </p>
        ) : null}

        {/* Mobile View: Card List (< 640px) */}
        <IssueMobileCardView
          tasks={pageRoots}
          kunciKosong={pesanKosong}
          masterData={mArr}
          projectMembers={projectMembers}
          sprints={sprints}
          isUserReporter={isUserReporter}
          canDeleteIssue={canDeleteIssue}
          canEditIssue={canEditIssue}
          canManageIssue={canManageIssue}
          deleteTask={deleteTask}
          setSelectedTaskForDetail={setSelectedTaskForDetail}
          setIsTaskDetailModalOpen={setIsTaskDetailModalOpen}
          updateTaskField={updateTaskField}
          selectedTaskIds={selectedTaskIds}
          handleToggleSelectOne={handleToggleSelectOne}
        />

        {/* Desktop Table Content Area (>= 640px) */}
        <div className="hidden sm:flex overflow-x-auto w-full flex-auto flex-col min-h-0">
          <div className={styles.tableWrapper}>
            <DragDropContext onDragEnd={handleDragEnd}>
              <div className="min-w-max flex flex-col">
                <Droppable droppableId="backlog-droppable" type="backlog-tasks">
                  {(providedDroppable) => (
                    <table
                      className={cn("data-table", styles.table, !isCompact && "table-compact")}
                      style={{
                        minWidth: issueTableColumns
                          .filter((c) => c.visible)
                          .reduce(
                            (acc: number, c: any) => acc + (acc > 0 ? c.width || 100 : 0),
                            100
                          ),
                      }}
                      ref={providedDroppable.innerRef}
                      {...providedDroppable.droppableProps}
                    >
                      <thead>
                        <tr className={styles.tableHeader}>
                          {canReorder && <th className="w-8 px-1 text-center bg-surface-sunken" />}
                          <th className={cn("w-12", isCompact && "py-1")}>
                            <div className="flex justify-center">
                              <input
                                type="checkbox"
                                checked={
                                  selectedTaskIds.size === displayRoots.length &&
                                  displayRoots.length > 0
                                }
                                onChange={handleToggleSelectAll}
                                className="w-4 h-4 rounded border-border-subtle text-primary focus:ring-primary shadow-soft transition-all cursor-pointer"
                              />
                            </div>
                          </th>
                          {issueTableColumns
                            .filter((c: any) => c.visible)
                            .map((col: any) => (
                              <th
                                key={col.id}
                                className={cn(styles.tableHeaderCell, isCompact && "py-1")}
                                style={{ width: col.width }}
                              >
                                <div className="flex items-center justify-between gap-1">
                                  <span className="min-w-0 truncate">{t(col.label)}</span>
                                  {renderColumnFilter(col)}
                                </div>
                              </th>
                            ))}
                          <th
                            className={cn(
                              "w-12 sticky right-0 bg-surface-sunken z-[30]",
                              isCompact && "py-1"
                            )}
                          >
                            <List className="w-4 h-4 text-content-subtle mx-auto" />
                          </th>
                        </tr>
                      </thead>
                      {pageRoots.length === 0 ? (
                        <tbody className="divide-y divide-border-faint italic-rows text-xs font-normal">
                          <tr>
                            <td
                              colSpan={
                                issueTableColumns.filter((c: any) => c.visible).length +
                                2 +
                                (canReorder ? 1 : 0)
                              }
                              className="px-10 py-20 text-center"
                            >
                              <div className="flex flex-col items-center gap-3 opacity-40">
                                <Search className="w-8 h-8 text-content-subtle" />
                                {/* #689 — empat sebab layar kosong sekarang punya
                                    nama sendiri. Yang lama cuma membedakan
                                    "mine", jadi filter yang terlalu sempit
                                    masih disebut "tidak ada tugas untukmu". */}
                                <p
                                  data-testid={`isu-kosong-${keadaan}`}
                                  className="text-xs font-normal text-content-muted uppercase tracking-normal"
                                >
                                  {t(pesanKosong.judul)}
                                </p>
                                <p className="text-[11px] font-normal text-content-subtle normal-case max-w-md">
                                  {t(pesanKosong.petunjuk)}
                                </p>
                                {lingkup === "mine" && !punyaIdentitas && (
                                  <p className="text-[11px] font-normal text-content-subtle normal-case">
                                    {t("filters.myTasksTanpaLogin")}
                                  </p>
                                )}
                                {keadaan === "halamanLewat" && (
                                  <button
                                    type="button"
                                    data-testid="isu-ke-halaman-pertama"
                                    onClick={() => effectiveSetListPage(1)}
                                    className="px-3 py-1.5 rounded-md border border-border-panel-divider bg-surface text-[11px] font-medium text-content-strong hover:bg-surface-muted cursor-pointer"
                                  >
                                    {t("issues.backToFirstPage")}
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        </tbody>
                      ) : (
                        <AnimatePresence mode="popLayout" initial={false}>
                          {pageRoots.map((root: Task, index: number) => (
                            <Draggable
                              key={root.id ? `drag-${root.id}-${index}` : `drag-${index}`}
                              draggableId={root.id || `drag-${index}`}
                              index={index}
                              isDragDisabled={!canReorder}
                            >
                              {(providedDraggable, snapshot) => (
                                <tbody
                                  ref={providedDraggable.innerRef}
                                  {...providedDraggable.draggableProps}
                                  className={cn(
                                    "divide-y divide-border-faint italic-rows text-xs font-normal",
                                    snapshot.isDragging &&
                                      "bg-surface-muted/50 shadow-soft border border-primary/30"
                                  )}
                                  style={providedDraggable.draggableProps.style}
                                >
                                  <IssueTableRow
                                    task={root}
                                    depth={0}
                                    dragHandleProps={providedDraggable.dragHandleProps}
                                    canReorder={canReorder}
                                    isCompact={isCompact}
                                    isSelected={selectedTaskIds.has(root.id)}
                                    handleToggleSelectOne={handleToggleSelectOne}
                                    issueTableColumns={issueTableColumns}
                                    expandedTasks={expandedTasks}
                                    toggleTaskExpansion={toggleTaskExpansion}
                                    inlineAddingTaskId={inlineAddingTaskId}
                                    setInlineAddingTaskId={setInlineAddingTaskId}
                                    inlineTitleMap={inlineTitleMap}
                                    setInlineTitleMap={setInlineTitleMap}
                                    isInlineTypeOpen={isInlineTypeOpen}
                                    setIsInlineTypeOpen={setIsInlineTypeOpen}
                                    inlineAddPriority={inlineAddPriority}
                                    setInlineAddPriority={setInlineAddPriority}
                                    inlineAddAssigneeId={inlineAddAssigneeId}
                                    setInlineAddAssigneeId={setInlineAddAssigneeId}
                                    isCreating={isCreating}
                                    createSubtask={createSubtask}
                                    tasks={rawTasks}
                                    masterData={mArr}
                                    projectMembers={projectMembers}
                                    sprints={sprints}
                                    isUserReporter={isUserReporter}
                                    canDeleteIssue={canDeleteIssue}
                                    canEditIssue={canEditIssue}
                                    canManageIssue={canManageIssue}
                                    canChangeReporter={canChangeReporter}
                                    deleteTask={deleteTask}
                                    setSelectedTaskForDetail={setSelectedTaskForDetail}
                                    setIsTaskDetailModalOpen={setIsTaskDetailModalOpen}
                                    setCurrentView={setCurrentView}
                                    updateTaskField={updateTaskField}
                                    activeContextMenuTaskId={activeContextMenuTaskId}
                                    setActiveContextMenuTaskId={setActiveContextMenuTaskId}
                                    filterSnapshot={currentFilterSnapshot}
                                    skipClientFiltering={useServerPaging}
                                  />
                                </tbody>
                              )}
                            </Draggable>
                          ))}
                        </AnimatePresence>
                      )}

                      {providedDroppable.placeholder}
                    </table>
                  )}
                </Droppable>
              </div>
            </DragDropContext>
          </div>
        </div>

        {/* #689 — kolom tambah cepat hanya untuk yang berhak membuat. Penjaga
            `canCreateIssue` sudah dihitung di :176 tetapi sebelumnya cuma dipakai
            aksi mobile, jadi pengguna tanpa hak tetap melihat baris ini dan baru
            tahu ia ditolak setelah server membalas galat. */}
        {canCreateIssue && (
          <IssueQuickCreateBar
            quickCreateTitle={quickCreateTitle}
            setQuickCreateTitle={setQuickCreateTitle}
            createGlobalIssue={createGlobalIssue}
            isCreating={isCreating}
            inlineAddType={inlineAddType}
            setInlineAddType={setInlineAddType}
            isInlineTypeOpen={isInlineTypeOpen}
            setIsInlineTypeOpen={setIsInlineTypeOpen}
            inlineAddPriority={inlineAddPriority}
            setInlineAddPriority={setInlineAddPriority}
            inlineAddAssigneeId={inlineAddAssigneeId}
            setInlineAddAssigneeId={setInlineAddAssigneeId}
            inlineAddSprintId={inlineAddSprintId}
            setInlineAddSprintId={setInlineAddSprintId}
            masterData={mArr}
            projectMembers={projectMembers}
            sprints={sprints}
          />
        )}

        {/* Pagination & Bulk Action Bar */}
        <IssueBulkActionsBar
          displayRoots={displayRoots}
          listPage={effectiveListPage}
          setListPage={effectiveSetListPage}
          itemsPerPage={effectiveItemsPerPage}
          setItemsPerPage={setItemsPerPage}
          selectedTaskIds={selectedTaskIds}
          setSelectedTaskIds={setSelectedTaskIds}
          tasks={rawTasks}
          masterData={mArr}
          projectMembers={projectMembers}
          sprints={sprints}
          updateTaskField={updateTaskField}
          deleteTask={deleteTask}
          bulkDeleteTasks={bulkDeleteTasks}
          canDeleteIssue={canDeleteIssue}
          totalRoots={issueListMeta?.total}
          serverPaged={useServerPaging}
        />

        <ConfigureColumnsModal
          isOpen={isConfigureColumnsOpen}
          onClose={() => setIsConfigureColumnsOpen(false)}
          issueTableColumns={issueTableColumns}
          setIssueTableColumns={setIssueTableColumns}
          handleReorderColumns={handleReorderColumns}
        />
      </div>
    </ListPageShell>
  );
};

export default IssueListView;
