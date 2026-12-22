import { hasIssueColumnFilters } from "../../types/issueListFilters";
import i18n from "../../i18n";
import { useEffect, useMemo, useRef, useState } from "react";
import { Task } from "../../types";
import { IssueListViewProps } from "./types";
import { toast } from "sonner";
import { createTask } from "./services/issues.service";
import { useAppStore } from "../../store/useAppStore";
import { suppressTaskDataRefresh } from "../../lib/taskRefreshControl";
import {
  DEFAULT_ISSUE_FILTER_SNAPSHOT,
  loadSessionFilters,
  saveSessionFilters,
  type IssueFilterSnapshot,
} from "./lib/issueFilterSnapshot";
import type { IssueDateField, IssueFilterField } from "../../types/issueListFilters";
import { kunciJenisIsu } from "../../lib/jenisIsu";
import { indeksAnak, indeksId, keturunanCocok, rantaiLeluhur } from "./lib/cariKedalaman";
import { matchesIssueFilters } from "./lib/matchesIssueFilters";

export const useIssueList = (props: IssueListViewProps) => {
  const { tasks, roots, selectedProject, user, masterData, userRole } = props;
  const setTasks = useAppStore((s) => s.setTasks);
  const projectId = selectedProject?.id || "";

  // UI state
  const [issueSearch, setIssueSearch] = useState("");
  const [filterSnapshot, setFilterSnapshot] = useState(DEFAULT_ISSUE_FILTER_SNAPSHOT);
  const [listPage, setListPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(50);
  const [expandedTasks, setExpandedTasks] = useState<Set<string>>(new Set());
  const [selectedTaskIds, setSelectedTaskIds] = useState<Set<string>>(new Set());
  const sessionHydratedRef = useRef<string | null>(null);

  // Columns state
  const [issueTableColumns, setIssueTableColumns] = useState([
    { id: "work", label: "issueColumns.work", width: 450, visible: true },
    { id: "assignee", label: "issueColumns.assignee", width: 150, visible: true },
    { id: "reporter", label: "issueColumns.reporter", width: 150, visible: true },
    { id: "priority", label: "issueColumns.priority", width: 120, visible: true },
    { id: "status", label: "issueColumns.status", width: 130, visible: true },
    { id: "progress", label: "issueColumns.progress", width: 130, visible: true },
    { id: "storyPoints", label: "issueColumns.storyPoints", width: 100, visible: true },
    { id: "sprint", label: "issueColumns.sprint", width: 130, visible: true },
    { id: "labels", label: "issueColumns.labels", width: 160, visible: false },
    { id: "resolution", label: "issueColumns.resolution", width: 120, visible: true },
    { id: "category", label: "issueColumns.category", width: 120, visible: true },
    { id: "environment", label: "issueColumns.environment", width: 130, visible: false },
    { id: "projectRisk", label: "issueColumns.projectRisk", width: 130, visible: false },
    { id: "startDate", label: "issueColumns.startDate", width: 120, visible: true },
    { id: "endDate", label: "issueColumns.endDate", width: 120, visible: true },
    { id: "release", label: "issueColumns.release", width: 120, visible: true },
    { id: "dueDate", label: "issueColumns.dueDate", width: 120, visible: true },
    { id: "updated", label: "issueColumns.updated", width: 120, visible: true },
    { id: "created", label: "issueColumns.created", width: 120, visible: true },
  ]);
  const [isConfigureColumnsOpen, setIsConfigureColumnsOpen] = useState(false);

  // Inline add state
  const [inlineAddingTaskId, setInlineAddingTaskId] = useState<string | null>(null);
  const [inlineAddTitle, setInlineAddTitle] = useState("");
  // #604 — isu baru dari bilah cepat lahir di PUNCAK pohon, jadi Epic yang
  // benar sebagai bawaan; "Task" adalah nilai lama yang membuat setiap entri
  // pertama pengguna selalu jadi tugas biasa.
  const [inlineAddType, setInlineAddType] = useState("Epic");
  const [inlineAddPriority, setInlineAddPriority] = useState("Medium");
  const [inlineAddStatus, setInlineAddStatus] = useState("To Do");
  const [inlineAddAssigneeId, setInlineAddAssigneeId] = useState("");
  const [inlineAddReporterId, setInlineAddReporterId] = useState("");
  const [inlineAddCategory, setInlineAddCategory] = useState("");
  const [inlineAddDueDate, setInlineAddDueDate] = useState("");
  const [inlineAddRelease, setInlineAddRelease] = useState("");
  const [isInlineTypeOpen, setIsInlineTypeOpen] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const createInFlightRef = useRef(false);

  const applyFilterSnapshot = (snap: IssueFilterSnapshot) => {
    setIssueSearch(snap.search || "");
    setFilterSnapshot({ ...DEFAULT_ISSUE_FILTER_SNAPSHOT, ...snap });
    setListPage(1);
  };

  const currentFilterSnapshot = useMemo(
    (): IssueFilterSnapshot => ({ ...filterSnapshot, search: issueSearch }),
    [filterSnapshot, issueSearch]
  );

  const setFilterValues = (field: IssueFilterField, values: string[]) => {
    setFilterSnapshot((prev) => ({
      ...prev,
      filters: { ...prev.filters, [field]: values },
    }));
    setListPage(1);
  };
  const setDateRange = (field: IssueDateField, from: string, to: string) => {
    setFilterSnapshot((prev) => ({
      ...prev,
      legacyDateRange: undefined,
      dateRanges: { ...prev.dateRanges, [field]: { from, to } },
    }));
    setListPage(1);
  };
  const setOverdue = (value: boolean) => {
    setFilterSnapshot((prev) => ({ ...prev, overdue: value }));
    setListPage(1);
  };

  // #468 — pulihkan filter sesi per proyek
  useEffect(() => {
    if (!projectId) return;
    if (sessionHydratedRef.current === projectId) return;
    sessionHydratedRef.current = projectId;
    const saved = loadSessionFilters(projectId);
    if (saved) applyFilterSnapshot(saved);
    else applyFilterSnapshot(DEFAULT_ISSUE_FILTER_SNAPSHOT);
  }, [projectId]);

  // #468 — persist sesi (debounce)
  useEffect(() => {
    if (!projectId || sessionHydratedRef.current !== projectId) return;
    const timer = setTimeout(() => {
      saveSessionFilters(projectId, currentFilterSnapshot);
    }, 250);
    return () => clearTimeout(timer);
  }, [projectId, currentFilterSnapshot]);

  const currentUserId =
    props.currentUserProfile?.uid ||
    props.currentUserProfile?.id ||
    props.user?.uid ||
    props.user?.id;
  const currentUsername = props.currentUserProfile?.username || props.user?.username;
  const currentEmail = props.currentUserProfile?.email || props.user?.email;
  const currentDisplayName = props.currentUserProfile?.displayName || props.user?.displayName;
  const currentNamaLengkap =
    (props.currentUserProfile as any)?.nama_lengkap || (props.user as any)?.nama_lengkap;

  const validIdentifiers = [
    currentUserId,
    currentUsername,
    currentEmail,
    currentDisplayName,
    currentNamaLengkap,
  ].filter(Boolean);

  const rawTasks = Array.isArray(tasks) ? tasks : [];
  const isAdminOrManager = ["admin", "manager", "head"].includes(userRole || "");
  const mArr = Array.isArray(masterData) ? masterData : [];

  const tArr = useMemo(() => {
    return rawTasks;
  }, [rawTasks]);

  const strictColumnResults = hasIssueColumnFilters(currentFilterSnapshot);

  const displayRoots = useMemo(() => {
    if (strictColumnResults) {
      return tArr.filter((task) => matchesIssueFilters(task, mArr, currentFilterSnapshot));
    }
    const rawRootList =
      roots || tArr.filter((t) => !t.parentId || !tArr.some((p) => p.id === t.parentId));
    const rootList = Array.from(
      new Map((rawRootList || []).filter((t) => t && t.id).map((t) => [t.id, t])).values()
    );
    if (props.issueListMeta) return rootList;
    const anakIndeks = indeksAnak(tArr);
    const byId = indeksId(tArr);
    const hasFilters =
      Object.values(filterSnapshot.filters).some((values) => values?.length) ||
      Object.values(filterSnapshot.dateRanges).some((range) => range.from || range.to) ||
      Boolean(filterSnapshot.legacyDateRange?.from || filterSnapshot.legacyDateRange?.to) ||
      filterSnapshot.overdue ||
      Boolean(currentFilterSnapshot.search.trim());

    return rootList.filter((root: Task) => {
      const matches = (task: Task) => matchesIssueFilters(task, mArr, currentFilterSnapshot);
      const rootMatches = matches(root);
      const descendants = hasFilters ? keturunanCocok(root.id, anakIndeks, matches) : [];
      if (descendants.length) {
        const ancestors = new Set<string>([root.id]);
        for (const task of descendants) {
          for (const ancestorId of rantaiLeluhur(task.id, byId)) ancestors.add(ancestorId);
        }
        setExpandedTasks((previous) => {
          const missing = [...ancestors].filter((id) => !previous.has(id));
          if (!missing.length) return previous;
          const next = new Set(previous);
          missing.forEach((id) => next.add(id));
          return next;
        });
      }
      return rootMatches || descendants.length > 0;
    });
  }, [
    roots,
    tArr,
    filterSnapshot,
    props.issueListMeta,
    strictColumnResults,
    mArr,
    currentFilterSnapshot,
  ]);

  useEffect(() => {
    const hasFilters =
      Object.values(filterSnapshot.filters).some((values) => values?.length) ||
      Object.values(filterSnapshot.dateRanges).some((range) => range.from || range.to) ||
      Boolean(
        filterSnapshot.legacyDateRange?.from ||
        filterSnapshot.legacyDateRange?.to ||
        filterSnapshot.overdue ||
        currentFilterSnapshot.search.trim()
      );
    if (!props.issueListMeta || !hasFilters || strictColumnResults) return;
    const byId = indeksId(tArr);
    setExpandedTasks((previous) => {
      const next = new Set(previous);
      for (const task of tArr) {
        if (!task.parentId) continue;
        next.add(task.parentId);
        for (const ancestorId of rantaiLeluhur(task.parentId, byId)) next.add(ancestorId);
      }
      return next.size === previous.size ? previous : next;
    });
  }, [props.issueListMeta, tArr, filterSnapshot, currentFilterSnapshot, strictColumnResults]);

  const handleToggleSelectAll = () => {
    if (selectedTaskIds.size === displayRoots.length && displayRoots.length > 0) {
      setSelectedTaskIds(new Set());
    } else {
      setSelectedTaskIds(new Set(displayRoots.map((r) => r.id)));
    }
  };

  const handleToggleSelectOne = (id: string) => {
    const next = new Set(selectedTaskIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelectedTaskIds(next);
  };

  const toggleTaskExpansion = (id: string) => {
    const next = new Set(expandedTasks);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setExpandedTasks(next);
  };

  const handleInlineAdd = async (
    parentId: string | null = null,
    customTitle?: string,
    tipe?: string
  ) => {
    // #605 — tipe baris anak dipegang baris itu sendiri dan dikirim ke sini; yang
    // tidak mengirim apa pun (bilah cepat) tetap memakai state bersama.
    const tipeDipakai = tipe || inlineAddType;
    if (createInFlightRef.current) return;
    const activeUid = user?.uid;
    const titleToUse = customTitle !== undefined ? customTitle : inlineAddTitle;
    if (!selectedProject || !titleToUse.trim() || !activeUid) {
      if (selectedProject && !titleToUse.trim()) toast.error(i18n.t("toast.bulkTitleEmpty"));
      setInlineAddingTaskId(null);
      if (customTitle === undefined) {
        setInlineAddTitle("");
      }
      return;
    }

    createInFlightRef.current = true;
    setIsCreating(true);
    const effectiveUserId = user?.uid || "guest";
    const tempId = `temp-${crypto.randomUUID()}`;
    // #609 — pemilih mengirim LABEL MasterData apa adanya ("Sub-task"), dan dulu
    // nilai itu hanya dilowerkan sebelum disimpan, jadi kolom `type` memuat label
    // padahal §3 AGENTS.md mewajibkan `code`. Yang dipakai sekarang adalah kunci
    // kanonik yang SAMA dengan jalur baca (#705/#730).
    const taskType = kunciJenisIsu(mArr, tipeDipakai) as Task["type"];
    const placeholder: Task = {
      id: tempId,
      projectId: selectedProject.id,
      title: titleToUse,
      status: inlineAddStatus || "To Do",
      type: taskType,
      parentId: parentId || undefined,
      priority: inlineAddPriority || "Medium",
      assigneeId: inlineAddAssigneeId || undefined,
      reporterId: inlineAddReporterId || activeUid,
      key: "…",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    if (parentId && !expandedTasks.has(parentId)) {
      setExpandedTasks((prev) => {
        const next = new Set(prev);
        next.add(parentId);
        return next;
      });
    }

    setTasks((prev) => [placeholder, ...prev.filter((t) => t.id !== tempId)]);

    suppressTaskDataRefresh(8000);

    try {
      const response = await createTask(selectedProject.id, effectiveUserId, {
        title: titleToUse,
        status: inlineAddStatus || "To Do",
        type: taskType,
        parentId: parentId,
        priority: inlineAddPriority || "Medium",
        release: inlineAddRelease || "",
        assigneeId: inlineAddAssigneeId || null,
        reporterId: inlineAddReporterId || activeUid,
        category: inlineAddCategory || null,
        dueDate: inlineAddDueDate || null,
      });

      if (response.status !== "success" || !response.data) {
        throw new Error(response.message || "Create failed");
      }

      const created = response.data as Task;
      setTasks((prev) =>
        prev.map((t) =>
          t.id === tempId ? { ...created, parentId: parentId || created.parentId } : t
        )
      );
      toast.success(i18n.t("toast.taskAdded"));

      if (customTitle === undefined) {
        setInlineAddTitle("");
      }
      if (parentId === null) setInlineAddType("Epic");
      setInlineAddPriority("Medium");
      setInlineAddStatus("To Do");
      setInlineAddAssigneeId("");
      setInlineAddReporterId("");
      setInlineAddCategory("");
      setInlineAddDueDate("");
      setInlineAddRelease("");
      setInlineAddingTaskId(null);
    } catch (error) {
      setTasks((prev) => prev.filter((t) => t.id !== tempId));
      console.error(error);
      toast.error(i18n.t("toast.subtaskAddFailed"));
    } finally {
      createInFlightRef.current = false;
      setIsCreating(false);
    }
  };

  const handleReorderColumns = (result: any) => {
    if (!result.destination) return;
    const items = Array.from(issueTableColumns);
    const [reorderedItem] = items.splice(result.source.index, 1);
    items.splice(result.destination.index, 0, reorderedItem);
    setIssueTableColumns(items);
  };

  const handleColumnResize = (id: string, newWidth: number) => {
    setIssueTableColumns((prev) =>
      prev.map((c) => (c.id === id ? { ...c, width: Math.max(80, newWidth) } : c))
    );
  };

  return {
    displayRoots,
    strictColumnResults,
    handleToggleSelectAll,
    handleToggleSelectOne,
    setFilterValues,
    dateRanges: currentFilterSnapshot.dateRanges,
    setDateRange,
    setOverdue,
    clearAllFilters: () => {
      setIssueSearch("");
      setFilterSnapshot(DEFAULT_ISSUE_FILTER_SNAPSHOT);
      setListPage(1);
    },
    currentFilterSnapshot,
    applyFilterSnapshot,
    issueSearch,
    setIssueSearch,
    listPage,
    setListPage,
    itemsPerPage,
    setItemsPerPage,
    expandedTasks,
    setExpandedTasks,
    selectedTaskIds,
    setSelectedTaskIds,
    issueTableColumns,
    setIssueTableColumns,
    isConfigureColumnsOpen,
    setIsConfigureColumnsOpen,
    inlineAddingTaskId,
    setInlineAddingTaskId,
    inlineAddTitle,
    setInlineAddTitle,
    inlineAddType,
    setInlineAddType,
    inlineAddPriority,
    setInlineAddPriority,
    inlineAddStatus,
    setInlineAddStatus,
    inlineAddAssigneeId,
    setInlineAddAssigneeId,
    inlineAddReporterId,
    setInlineAddReporterId,
    inlineAddCategory,
    setInlineAddCategory,
    inlineAddDueDate,
    setInlineAddDueDate,
    inlineAddRelease,
    setInlineAddRelease,
    isInlineTypeOpen,
    setIsInlineTypeOpen,
    isCreating,
    toggleTaskExpansion,
    handleInlineAdd,
    handleReorderColumns,
    handleColumnResize,
    validIdentifiers,
    isAdminOrManager,
  };
};
