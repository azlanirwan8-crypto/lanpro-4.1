import { useTranslation } from "react-i18next";
import { confirmDeleteAlert, showSuccessAlert } from "../../lib/sweetalert";
import React, { useState, useEffect, Suspense } from "react";
import {
  Plus,
  Trash2,
  Edit2,
  MessageSquare,
  Calendar,
  ExternalLink,
  Search,
  FileText,
  Video,
  Clock,
  X,
  Eye,
  Download,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { toast } from "sonner";
import {
  createMeeting,
  updateMeeting,
  deleteMeeting,
  getUsers,
} from "../../services/meetingService";
import {
  type Meeting,
  type UserProfile,
  type AppRole,
  type PeranEfektif,
  type UserPermissions,
  type Task,
} from "../../types";
import { UserAvatar } from "../../components/ui/UserAvatar";
import { NamaBerkas } from "../../components/ui/NamaBerkas";
import { ThSortir } from "../../components/ui/KepalaSortir";
import { useSetelanSortir, paramSortir } from "../../hooks/useSetelanSortir";
import {
  downloadMeetingFile,
  fetchReferencedPoint,
  resolveUserId,
} from "./services/meeting.service";
import { ReferencedPointDetail } from "./components/ReferencedPointDetail";
import { useAppStore } from "../../store/useAppStore";
import { hasPermission } from "../../lib/permissions";
import { ResponsiveTable } from "../../components/ResponsiveTable";
import { LanproDatePicker } from "../../components/ui/LanproDatePicker";
import { LanproTimePicker } from "../../components/ui/LanproTimePicker";
import { MeetingMobileCardView } from "./components/MeetingMobileCardView";
import { useMobileAction } from "../../contexts/MobileActionContext";
import { PageHeader } from "../../components/ui/PageHeader";
import { DetailViewChrome } from "../../components/ui/DetailViewChrome";
import {
  ListPageShell,
  LIST_SEARCH_INPUT_CLASS,
  LIST_TABLE_WRAP_CLASS,
  LIST_THEAD_ROW_CLASS,
} from "../../components/ui/ListPageShell";
import { ListPerPageSelect } from "../../components/ui/ListPerPageSelect";
import {
  loadProjectMeetings,
  peekProjectMeetings,
  writeProjectMeetings,
  invalidateProjectMeetings,
} from "../../lib/moduleDataCache";
import { lazyWithRetry } from "../../lib/lazyWithRetry";

/**
 * #460 — DiscussionPointsTable (beserta AI/FFmpeg di dalamnya)
 * hanya dibutuhkan di detail. Impor statis membuat daftar ikut menunggu
 * chunk FFmpeg dan bisa meninggalkan area utama putih.
 */
const DiscussionPointsTable = lazyWithRetry(() =>
  import("./DiscussionPointsTable").then((m) => ({ default: m.DiscussionPointsTable }))
);

interface MeetingNotesProps {
  projectId: string;
  userRole: PeranEfektif;
  currentUser: UserProfile | null;
  permissions?: Partial<UserPermissions>;
  projectMembers?: UserProfile[];
  masterData?: any[];
  /**
   * #799 — pintu ke rincian isu. Poin Diskusi menyimpan tag sebagai
   * `TagIsu = { id, label }` (#703), dan chipnya sudah berona ikut prioritas
   * (#765) — tetapi tidak ada satu pun jalur untuk MEMBUKA isunya, karena
   * kedua setter ini belum pernah diteruskan ke modul ini sama sekali.
   */
  setSelectedTaskForDetail: (task: Task) => void;
  setIsTaskDetailModalOpen: (isOpen: boolean) => void;
}

export const MeetingNotes: React.FC<MeetingNotesProps> = ({
  projectId,
  userRole,
  currentUser,
  permissions,
  projectMembers = [],
  masterData = [],
  setSelectedTaskForDetail,
  setIsTaskDetailModalOpen,
}) => {
  const { t } = useTranslation();
  const effectiveUserId = currentUser?.uid || "guest";

  const syncMeetingsCache = (next: Meeting[]) => {
    writeProjectMeetings(projectId, effectiveUserId, next);
  };

  const [meetings, setMeetings] = useState<Meeting[]>(() => {
    return peekProjectMeetings<Meeting>(projectId, effectiveUserId) ?? [];
  });
  const [users, setUsers] = useState<UserProfile[]>(projectMembers);
  const [loading, setLoading] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [newMeetingLink, setNewMeetingLink] = useState("");
  const [newMeetingDate, setNewMeetingDate] = useState("");
  const [newMeetingTime, setNewMeetingTime] = useState("");
  const [newMeetingFile, setNewMeetingFile] = useState<File | null>(null);
  const [shouldRemoveMeetingFile, setShouldRemoveMeetingFile] = useState(false);
  const [selectedAttendees, setSelectedAttendees] = useState<string[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingMeeting, setEditingMeeting] = useState<Meeting | null>(null);
  const [activeMeetingId, setActiveMeetingId] = useState<string | null>(null);
  const [linkedMeeting, setLinkedMeeting] = useState<Meeting | null>(null);
  const [linkedPoint, setLinkedPoint] = useState<
    Awaited<ReturnType<typeof fetchReferencedPoint>>["point"] | null
  >(null);
  const referenceTarget = useAppStore((store) => store.issueReferenceTarget);
  const clearReference = useAppStore((store) => store.clearIssueReference);
  const [workspaceTab, setWorkspaceTab] = useState<"manual" | "ai">("manual");

  const isMeetingAuthor = (meeting: Meeting | null) => {
    if (!meeting || !currentUser) return false;
    const author = String(meeting.authorId || "")
      .trim()
      .toLowerCase();
    const curId = String(currentUser?.id || "")
      .trim()
      .toLowerCase();
    const curUid = String(currentUser?.uid || "")
      .trim()
      .toLowerCase();
    const curUser = String(currentUser?.username || "")
      .trim()
      .toLowerCase();
    const curEmail = String(currentUser?.email || "")
      .trim()
      .toLowerCase();
    const curName = String(currentUser?.name || "")
      .trim()
      .toLowerCase();
    const curDisplay = String(currentUser?.displayName || "")
      .trim()
      .toLowerCase();

    return (
      author !== "" &&
      (author === curId ||
        author === curUid ||
        author === curUser ||
        author === curEmail ||
        author === curName ||
        author === curDisplay)
    );
  };

  const isEditing = !!editingMeeting;
  const isAuthor = isEditing ? isMeetingAuthor(editingMeeting) : true;
  const isUserAdmin = currentUser
    ? ["SADM", "ADMN", "ADMIN"].includes(
        ((currentUser as any).system_role || currentUser.role || "").toUpperCase()
      )
    : false;
  const canModify = !isEditing || isAuthor || isUserAdmin;

  const fileToBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = (error) => reject(error);
    });
  };

  const handleDownloadMeeting = async (meetingId: string, fName: string) => {
    toast.info(t("toast.downloadingAttachment"));
    try {
      const data = await downloadMeetingFile(projectId, meetingId, resolveUserId(currentUser));
      if (data.status === "success" && data.data && data.data.fileData) {
        const { fileData, fileName } = data.data;
        const link = document.createElement("a");
        link.href = fileData;
        link.download = fileName || fName || "document";
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        showSuccessAlert(t("alerts.successTitle"), t("alerts.fileDownloaded"));
      } else {
        toast.error(t("toast.attachmentNotFound"));
      }
    } catch (error: any) {
      toast.error(error.message || "Gagal mengunduh berkas.");
    }
  };

  const [currentPage, setCurrentPage] = useState(1);
  const { sortir, tukar: pilihSortir } = useSetelanSortir();
  const [searchQuery, setSearchQuery] = useState("");
  const [totalMeetings, setTotalMeetings] = useState(0);
  /** #639 — dulu 8 dan tidak bisa diubah; kini 10 + pemilih seperti daftar lain. */
  const [itemsPerPage, setItemsPerPage] = useState(10); // disesuaikan untuk kerapatan daftar berdampingan

  const currentUserProfile = users.find((u) => u.uid === currentUser?.uid) || currentUser;

  const userRoleStr = currentUser?.role || (currentUser as any)?.system_role || userRole || "user";
  const isAdmin = ["admin", "sadm", "admn"].includes(String(userRoleStr).toLowerCase());
  const currentUserId = currentUser?.id || currentUser?.uid;

  const canDeleteMeeting = (meeting: Meeting) => {
    return isUserAdmin || isMeetingAuthor(meeting);
  };

  const canAdd = hasPermission(userRole, "meetingNotes", "create", false, permissions);

  const { registerAction, unregisterAction } = useMobileAction();

  useEffect(() => {
    if (!activeMeetingId && canAdd) {
      registerAction({
        id: "meeting-add-new",
        label: t("meetings.addMeeting") || "Buat Notula Baru",
        onClick: startAddMeeting,
        canCreate: canAdd,
      });
    } else if (!activeMeetingId) {
      unregisterAction("meeting-add-new");
    }
    return () => unregisterAction("meeting-add-new");
  }, [canAdd, activeMeetingId, registerAction, unregisterAction, t]);

  const totalPages = Math.max(1, Math.ceil(totalMeetings / itemsPerPage) || 1);
  const paginatedMeetings = meetings;

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, projectId, sortir]);

  useEffect(() => {
    setActiveMeetingId(null);
    setLinkedMeeting(null);
    setLinkedPoint(null);
  }, [projectId]);

  useEffect(() => {
    if (referenceTarget?.kind !== "meeting" || referenceTarget.projectId !== projectId) return;
    const request = new AbortController();
    fetchReferencedPoint(referenceTarget.meetingId, referenceTarget.id, request.signal)
      .then(({ meeting, point }) => {
        if (request.signal.aborted) return;
        if (meeting.projectId !== projectId || point.meetingId !== meeting.id) {
          throw new Error("Mismatched meeting reference");
        }
        setLinkedMeeting(meeting);
        setActiveMeetingId(referenceTarget.meetingId);
        setMobileViewMode("detail");
        setLinkedPoint(point);
      })
      .catch(() => {
        if (!request.signal.aborted) toast.error(t("issueReferences.openFailed"));
      })
      .finally(() => {
        if (!request.signal.aborted) clearReference(referenceTarget);
      });
    return () => request.abort();
  }, [referenceTarget, projectId, clearReference, t]);

  useEffect(() => {
    fetchMeetings();
    if (projectMembers.length > 0) {
      setUsers(projectMembers);
    } else {
      fetchUsers();
    }
    // `sortir` ikut sebagai sumber muat ulang: daftar ini di-page server, jadi
    // menukar urutan berarti meminta halaman yang sama dengan urutan baru.
  }, [projectId, projectMembers, currentPage, searchQuery, itemsPerPage, sortir]);

  useEffect(() => {
    setWorkspaceTab("manual");
  }, [activeMeetingId]);

  // #460 — ID detail basi (hapus / halaman berubah / cache tidak punya baris)
  // sebelumnya merender `null` → area utama putih tanpa PageHeader.
  useEffect(() => {
    if (loading || activeMeetingId === null) return;
    if (linkedMeeting?.id !== activeMeetingId && !meetings.some((m) => m.id === activeMeetingId)) {
      setActiveMeetingId(null);
    }
  }, [loading, activeMeetingId, meetings, linkedMeeting]);

  const fetchUsers = async () => {
    try {
      const fetchedUsers = await getUsers(currentUser?.uid);
      setUsers(fetchedUsers);
    } catch (error: any) {
      console.error("Failed to fetch users:", error);
      toast.error(error.message || "Failed to load users");
    }
  };

  const fetchMeetings = async (opts?: { force?: boolean; silent?: boolean }) => {
    const userId = currentUser?.uid || "guest";
    const listOpts = {
      page: currentPage,
      limit: itemsPerPage,
      search: searchQuery,
      /* #772 — urutan adalah bagian dari IDENTITAS halaman ini, bukan hiasan:
       * `cacheKey` moduleDataCache ikut memakainya, jadi menekan kepala tabel
       * tidak akan membaca kembali entri berurutan lama dari memori. */
      ...paramSortir(sortir),
    };
    const cached = peekProjectMeetings<Meeting>(projectId, userId);
    if (
      cached &&
      !opts?.force &&
      currentPage === 1 &&
      !searchQuery &&
      /* peek = cache "tampilan bawaan" (tanpa page/search/SORTIR); memakainya
       * saat pengguna sudah memilih urutan akan menyajikan daftar yang salah
       * urut sambil tetap terlihat sukses. */
      !sortir.kolom
    ) {
      setMeetings(cached);
      if (!opts?.silent) setLoading(false);
    } else if (!opts?.silent && !cached) {
      setLoading(true);
    }

    try {
      const result = await loadProjectMeetings(projectId, userId, {
        ...listOpts,
        force: opts?.force,
      });
      setMeetings(result.data as Meeting[]);
      setTotalMeetings(result.meta?.total ?? result.data.length);
    } catch (error: any) {
      console.error("Failed to fetch meetings:", error);
      if (!cached) toast.error(error.message || "Failed to load meetings");
    } finally {
      if (!opts?.silent) setLoading(false);
    }
  };

  const handleCreateMeeting = async () => {
    const trimmedTitle = newTitle.trim();
    if (!trimmedTitle) {
      toast.error(t("toast.meetingTitleEmpty"));
      return;
    }
    if (!currentUser) {
      toast.error(t("toast.pleaseLoginFirst"));
      return;
    }

    const isEdit = !!editingMeeting;
    const isOwner = isEdit ? editingMeeting!.authorId === currentUser.uid : false;
    const permissionAction = isEdit ? "update" : "create";

    if (!hasPermission(userRole, "meetingNotes", permissionAction, isOwner, permissions)) {
      toast.error(
        t("toast.noPermMeeting", {
          aksi: isEdit ? t("toast.meetingActionUpdate") : t("toast.meetingActionAdd"),
        })
      );
      return;
    }

    if (!projectId) {
      toast.error(t("toast.projectIdNotFound"));
      return;
    }
    setLoading(true);
    try {
      let fileData = null;
      let fileName = shouldRemoveMeetingFile
        ? ""
        : editingMeeting
          ? editingMeeting.fileName || ""
          : "";
      let fileTypeStr = shouldRemoveMeetingFile
        ? ""
        : editingMeeting
          ? editingMeeting.fileType || ""
          : "";

      if (newMeetingFile) {
        if (newMeetingFile.size > 5 * 1024 * 1024) {
          toast.error(t("toast.fileTooLarge5"));
          setLoading(false);
          return;
        }
        fileData = await fileToBase64(newMeetingFile);
        fileName = newMeetingFile.name;
        fileTypeStr = newMeetingFile.type || "application/octet-stream";
      }

      if (editingMeeting) {
        const meetingId = editingMeeting.id!;
        const payload: Partial<Meeting> = {
          title: trimmedTitle,
          description: newDescription.trim(),
          meetingLink: newMeetingLink.trim(),
        };
        if (newMeetingFile) {
          payload.fileData = fileData;
          payload.fileName = fileName;
          payload.fileType = fileTypeStr;
        } else if (shouldRemoveMeetingFile) {
          payload.fileData = null;
          payload.fileName = "";
          payload.fileType = "";
        }

        setMeetings((prev) => {
          const next = prev.map((m) => (m.id === meetingId ? { ...m, ...payload } : m));
          syncMeetingsCache(next);
          return next;
        });
        setNewTitle("");
        setNewDescription("");
        setNewMeetingLink("");
        setNewMeetingFile(null);
        setShouldRemoveMeetingFile(false);
        setIsModalOpen(false);
        setEditingMeeting(null);
        setLoading(false);
        toast.success(t("alerts.meetingUpdated"));

        try {
          await updateMeeting(projectId, meetingId, payload, currentUser.uid);
        } catch (error) {
          invalidateProjectMeetings(projectId, effectiveUserId);
          fetchMeetings({ force: true, silent: true });
          console.error("Failed to save meeting:", error);
          toast.error(t("toast.meetingSaveFailed") + (error as Error).message);
        }
        return;
      } else {
        const tempId = `temp-meeting-${crypto.randomUUID()}`;
        const payload: Partial<Meeting> = {
          projectId,
          title: trimmedTitle,
          description: newDescription.trim(),
          meetingLink: newMeetingLink.trim(),
          authorId: currentUser.uid,
        };
        if (newMeetingFile) {
          payload.fileData = fileData;
          payload.fileName = fileName;
          payload.fileType = fileTypeStr;
        }

        const optimistic: Meeting = {
          id: tempId,
          projectId,
          title: trimmedTitle,
          description: newDescription.trim(),
          meetingLink: newMeetingLink.trim(),
          authorId: currentUser.uid,
          createdAt: new Date().toISOString(),
          ...(newMeetingFile ? { fileName, fileType: fileTypeStr } : {}),
        };

        setMeetings((prev) => {
          const next = [optimistic, ...prev];
          syncMeetingsCache(next);
          return next;
        });
        setNewTitle("");
        setNewDescription("");
        setNewMeetingLink("");
        setNewMeetingFile(null);
        setShouldRemoveMeetingFile(false);
        setIsModalOpen(false);
        setEditingMeeting(null);
        setLoading(false);
        toast.success(t("alerts.meetingAdded"));

        try {
          const realId = await createMeeting(
            projectId,
            trimmedTitle,
            currentUser.uid,
            payload,
            currentUser.uid
          );
          setMeetings((prev) => {
            const next = prev.map((m) => (m.id === tempId ? { ...m, id: realId } : m));
            syncMeetingsCache(next);
            return next;
          });
        } catch (error) {
          setMeetings((prev) => {
            const next = prev.filter((m) => m.id !== tempId);
            syncMeetingsCache(next);
            return next;
          });
          console.error("Failed to save meeting:", error);
          toast.error(t("toast.meetingSaveFailed") + (error as Error).message);
        }
        return;
      }
      setNewTitle("");
      setNewDescription("");
      setNewMeetingLink("");
      setNewMeetingFile(null);
      setShouldRemoveMeetingFile(false);
      setIsModalOpen(false);
      setEditingMeeting(null);
      await fetchMeetings();
    } catch (error) {
      console.error("Failed to save meeting:", error);
      toast.error(t("toast.meetingSaveFailed") + (error as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const startAddMeeting = () => {
    setEditingMeeting(null);
    setNewTitle("");
    setNewDescription("");
    setNewMeetingLink("");
    setNewMeetingFile(null);
    setShouldRemoveMeetingFile(false);
    setIsModalOpen(true);
  };

  const startEdit = (meeting: Meeting) => {
    setEditingMeeting(meeting);
    setNewTitle(meeting.title || "");
    setNewDescription(meeting.description || "");
    setNewMeetingLink(meeting.meetingLink || "");
    setNewMeetingFile(null);
    setShouldRemoveMeetingFile(false);
    setIsModalOpen(true);
  };

  const handleDeleteMeeting = async (meetingId: string) => {
    const isConfirmed = await confirmDeleteAlert(
      t("alerts.confirmTitle"),
      t("alerts.confirmMeetingText")
    );
    if (!isConfirmed) return;

    setMeetings((prev) => {
      const next = prev.filter((m) => m.id !== meetingId);
      syncMeetingsCache(next);
      return next;
    });
    if (activeMeetingId === meetingId) {
      setActiveMeetingId(null);
    }
    toast.success(t("alerts.meetingDeleted"));

    try {
      await deleteMeeting(projectId, meetingId, currentUser?.uid);
    } catch (error: any) {
      invalidateProjectMeetings(projectId, effectiveUserId);
      fetchMeetings({ force: true, silent: true });
      toast.error(error.message || "Failed to delete meeting.");
    } finally {
      setLoading(false);
    }
  };

  const getAuthorDisplay = (authorId: string) => {
    const list = Array.isArray(users) ? users : [];
    const user = list.find(
      (u) =>
        u &&
        (u.uid === authorId || u.id === authorId || u.username === authorId || u.email === authorId)
    );
    if (!user) {
      if (authorId === "admin") return { name: "Admin Manager", initial: "AM" };
      return { name: authorId || "Unknown", initial: "U" };
    }
    const name = user?.displayName || user?.username || "User";
    const initial = name
      .split(" ")
      .map((n) => n[0])
      .join("")
      .substring(0, 2)
      .toUpperCase();
    return { name, initial };
  };

  const formatDate = (date: any) => {
    if (!date) return "-";
    try {
      if (date.toDate && typeof date.toDate === "function") {
        return date.toDate().toLocaleDateString("en-US");
      }
      return new Date(date).toLocaleDateString("en-US");
    } catch (e) {
      return "-";
    }
  };

  const [mobileViewMode, setMobileViewMode] = useState<"list" | "detail">("list");

  const toggleMeeting = (meetingId: string) => {
    setActiveMeetingId(meetingId);
    setMobileViewMode("detail");
  };

  const activeMeeting =
    meetings.find((m) => m.id === activeMeetingId) ??
    (linkedMeeting?.id === activeMeetingId ? linkedMeeting : undefined);
  const focusedPoint = linkedPoint?.meetingId === activeMeetingId ? linkedPoint : null;

  return (
    <>
      {activeMeetingId === null ? (
        <ListPageShell
          header={<PageHeader title={t("meetings.title")} />}
          toolbar={
            <div className="flex items-center gap-2 w-full min-w-0 justify-between">
              <div className="relative flex-1 min-w-0 sm:w-64 sm:flex-none sm:max-w-[16rem]">
                <input
                  type="text"
                  placeholder={t("meetings.searchPlaceholder")}
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setCurrentPage(1);
                  }}
                  className={LIST_SEARCH_INPUT_CLASS}
                />
                <Search className="w-3.5 h-3.5 text-content-subtle absolute left-3 top-1/2 -translate-y-1/2" />
              </div>

              {canAdd && (
                <button
                  onClick={startAddMeeting}
                  className="btn-animation waves-effect waves-light btn-primary h-9 px-2.5 sm:px-4 ml-auto rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer shrink-0 shadow-xs whitespace-nowrap"
                  title={t("meetings.addMeeting")}
                >
                  <Plus className="w-4 h-4" />
                  <span className="hidden sm:inline">{t("meetings.addMeeting")}</span>
                </button>
              )}
            </div>
          }
        >
          {/* DataTable Container (Desktop sm+) */}
          <div className={LIST_TABLE_WRAP_CLASS}>
            <ResponsiveTable
              className="w-full text-left border-collapse min-w-[900px]"
              scroll={false}
            >
              <thead>
                <tr className={LIST_THEAD_ROW_CLASS}>
                  <th className="w-14 text-center">{t("meetings.thNo")}</th>
                  <ThSortir
                    kolom="title"
                    label={t("meetings.thTitle")}
                    sortir={sortir}
                    onSortir={pilihSortir}
                    className="min-w-[220px] max-w-[320px]"
                  />
                  <ThSortir
                    kolom="createdAt"
                    label={t("meetings.thDatetime")}
                    sortir={sortir}
                    onSortir={pilihSortir}
                    className="w-32"
                  />
                  <th className="w-28">{t("meetings.thLink")}</th>
                  <ThSortir
                    kolom="fileName"
                    label={t("meetings.thDocument")}
                    sortir={sortir}
                    onSortir={pilihSortir}
                    className="w-40"
                  />
                  <ThSortir
                    kolom="authorId"
                    label={t("meetings.thAuthor")}
                    sortir={sortir}
                    onSortir={pilihSortir}
                    className="w-32"
                  />
                  <ThSortir
                    kolom="description"
                    label={t("meetings.thDescription")}
                    sortir={sortir}
                    onSortir={pilihSortir}
                    className="min-w-[220px] max-w-[320px]"
                  />
                  <th className="w-28 text-center">{t("meetings.thAction")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-faint text-content-body">
                {paginatedMeetings.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="text-center py-16 text-content-subtle">
                      <div className="w-12 h-12 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center mx-auto mb-3 shadow-2xs">
                        <MessageSquare className="w-6 h-6 text-primary" />
                      </div>
                      <p className="font-medium text-content-strong text-sm">
                        {t("meetings.emptyTitle")}
                      </p>
                      <p className="text-xs text-content-subtle mt-1">{t("meetings.emptyHint")}</p>
                      {canAdd && (
                        <button
                          type="button"
                          onClick={startAddMeeting}
                          className="btn-primary mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium shadow-xs cursor-pointer"
                        >
                          <Plus className="w-4 h-4" /> {t("meetings.addMeeting")}
                        </button>
                      )}
                    </td>
                  </tr>
                ) : (
                  paginatedMeetings.map((meeting, index) => {
                    const srNo = (currentPage - 1) * itemsPerPage + index + 1;
                    const author = getAuthorDisplay(meeting.authorId);
                    return (
                      <tr
                        key={meeting.id}
                        onClick={() => {
                          setActiveMeetingId(meeting.id!);
                          setMobileViewMode("detail");
                        }}
                        className="hover:bg-surface-sunken/70 transition-colors duration-200 group cursor-pointer"
                      >
                        <td className="text-center text-content-subtle">
                          {String(srNo).padStart(2, "0")}
                        </td>
                        <td className="font-normal text-content group-hover:text-primary transition-colors">
                          {/* #647 — empat NILAI DATA di layar ini dipotong dan
                              tidak bisa dibuka: judul (`line-clamp-1`), nama
                              berkas rekaman (`truncate max-w-[140px]`), nama
                              pembuat (`truncate`), dan keterangan
                              (`line-clamp-1 max-w-xs`). Kolomnya sudah punya
                              `min-w-[180px] max-w-[260px]` dan pembungkus tabel
                              bisa menggulir, jadi yang hilang bukan karena
                              ruangnya habis — hanya karena dipotong. Baris yang
                              memanjang ke bawah adalah konsekuensi yang benar. */}
                          <div className="whitespace-normal break-words text-justify">
                            {meeting.title}
                          </div>
                        </td>
                        <td className="text-content-muted">
                          <div className="flex items-center gap-1.5">
                            <Calendar className="w-3.5 h-3.5 text-content-subtle shrink-0" />
                            <span>{formatDate(meeting.createdAt)}</span>
                          </div>
                        </td>
                        <td onClick={(e) => e.stopPropagation()}>
                          {meeting.meetingLink ? (
                            <a
                              href={
                                meeting.meetingLink.startsWith("http")
                                  ? meeting.meetingLink
                                  : `https://${meeting.meetingLink}`
                              }
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-primary/10 text-primary hover:bg-primary/15 rounded-md font-medium truncate max-w-[150px] transition-all text-[10px] leading-none border border-primary/20"
                              title={meeting.meetingLink}
                            >
                              <Video className="w-3.5 h-3.5 shrink-0" />
                              <span className="truncate">{t("meetings.joinRoom")}</span>
                            </a>
                          ) : (
                            <span className="px-2 py-0.5 bg-surface-muted text-content-muted rounded-md text-[11px] font-medium">
                              {t("meetings.noLink")}
                            </span>
                          )}
                        </td>
                        <td onClick={(e) => e.stopPropagation()}>
                          {meeting.fileName ? (
                            <button
                              onClick={() => handleDownloadMeeting(meeting.id!, meeting.fileName!)}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-success/10 hover:bg-success/15 text-success-text border border-success/30 rounded-md text-xs font-medium transition-all cursor-pointer group/file shadow-2xs"
                              title={t("meetings.clickToDownload")}
                            >
                              <Download className="w-3.5 h-3.5 shrink-0 text-success-text group-hover/file:scale-110 transition-transform" />
                              <NamaBerkas nama={meeting.fileName} />
                            </button>
                          ) : (
                            <span className="text-content-subtle italic text-xs">—</span>
                          )}
                        </td>
                        <td className="text-content-body">
                          <div className="flex items-center gap-2">
                            <UserAvatar
                              uid={meeting.authorId}
                              members={users && users.length > 0 ? users : projectMembers}
                              name={author.name}
                              className="w-6 h-6"
                            />
                            <span className="whitespace-nowrap">{author.name}</span>
                          </div>
                        </td>
                        <td className="text-content-muted font-normal">
                          {/* #647 — keterangan rapat adalah paragraf; satu baris
                              dengan elipsis menyembunyikan sisanya tanpa cara
                              membukanya. Sama seperti #645. */}
                          <div className="whitespace-pre-wrap break-words text-justify">
                            {meeting.description || (
                              <span className="text-content-subtle text-[11px] italic">
                                {t("meetings.noDescription")}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="text-center" onClick={(e) => e.stopPropagation()}>
                          <div className="inline-flex items-center justify-center gap-1">
                            <button
                              onClick={() => {
                                setActiveMeetingId(meeting.id!);
                                setMobileViewMode("detail");
                              }}
                              className="p-1.5 text-content-muted hover:text-primary hover:bg-primary/10 rounded-md transition-all cursor-pointer"
                              title={t("meetings.viewDetails")}
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                            {(isUserAdmin || isMeetingAuthor(meeting)) && (
                              <button
                                onClick={() => startEdit(meeting)}
                                className="p-1.5 text-content-muted hover:text-primary hover:bg-primary/10 rounded-md transition-all cursor-pointer"
                                title={t("meetings.editMeeting")}
                              >
                                <Edit2 className="w-4 h-4" />
                              </button>
                            )}
                            {canDeleteMeeting(meeting) && (
                              <button
                                onClick={() => handleDeleteMeeting(meeting.id!)}
                                className="p-1.5 text-content-muted hover:text-danger-text hover:bg-danger/10 rounded-md transition-all cursor-pointer"
                                title={t("meetings.deleteMeeting")}
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </ResponsiveTable>
          </div>

          {/* Mobile Card List View (< 640px) */}
          <div className="sm:hidden flex-1 overflow-y-auto p-4 space-y-3">
            <MeetingMobileCardView
              meetings={paginatedMeetings}
              users={users}
              projectMembers={projectMembers}
              onSelectMeeting={(id) => {
                setActiveMeetingId(id);
                setMobileViewMode("detail");
              }}
              onEditMeeting={(meeting) => startEdit(meeting)}
              onDeleteMeeting={(meeting) => handleDeleteMeeting(meeting.id!)}
              onDownloadAttachment={(meetingId, fileName) =>
                handleDownloadMeeting(meetingId, fileName)
              }
              canEdit={canAdd}
              canDelete={true}
              isMeetingAuthor={isMeetingAuthor}
              isAdmin={isUserAdmin}
            />
          </div>

          {/* Table Footer / Pagination */}
          <div className="data-table-footer px-4 py-2.5 flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0 md:pr-20">
            <div className="flex items-center gap-3">
              <span className="text-[11px] text-content-subtle font-normal">
                {t("common.showing")}{" "}
                {totalMeetings === 0 ? 0 : (currentPage - 1) * itemsPerPage + 1} {t("common.to")}{" "}
                {Math.min(currentPage * itemsPerPage, totalMeetings)} {t("common.of")}{" "}
                {totalMeetings} {t("common.entries")}
              </span>
              <ListPerPageSelect
                value={itemsPerPage}
                onChange={(jumlah) => {
                  setItemsPerPage(jumlah);
                  setCurrentPage(1);
                }}
              />
            </div>

            {totalPages > 1 && (
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={currentPage === 1}
                  className="data-table-page-control px-3 py-1.5 bg-surface border border-border-panel-divider text-content-body hover:bg-surface-muted rounded-md text-[11px] font-normal disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer shadow-2xs flex items-center gap-1"
                >
                  <ChevronLeft className="w-3.5 h-3.5" /> {t("meetingExtra.previous")}
                </button>
                <span
                  aria-current="page"
                  className="data-table-current-page px-3 py-1 bg-surface border border-border-panel-divider rounded-md text-primary shadow-2xs text-[11px] font-normal"
                >
                  {t("rakit.pageOf", { kini: currentPage, total: totalPages })}
                </span>
                <button
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  disabled={currentPage === totalPages}
                  className="data-table-page-control px-3 py-1.5 bg-surface border border-border-panel-divider text-content-body hover:bg-surface-muted rounded-md text-[11px] font-normal disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer shadow-2xs flex items-center gap-1"
                >
                  {t("meetingExtra.next")} <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        </ListPageShell>
      ) : (
        /* DETAIL VIEW — #422: tanpa PageHeader dalam card; panel detail di kartu */
        <div className="w-full flex-1 flex flex-col p-3 md:p-6 min-h-0 overflow-hidden bg-surface-muted text-left">
          <div className="surface-panel flex-1 flex flex-col min-h-0 bg-surface border border-border-panel-divider/80 rounded-lg shadow-soft overflow-hidden">
            <div className="flex-1 flex flex-col min-h-0 bg-surface-sunken/50 w-full">
              {activeMeeting ? (
                <div className="flex-1 flex flex-col min-h-0 overflow-y-auto p-4 md:p-6 space-y-4">
                  {/* #425 — DetailViewChrome: Back+Edit+Delete kiri, judul Velzon 15px */}
                  <DetailViewChrome
                    backLabel={t("meetings.backToList")}
                    onBack={() => {
                      setLinkedPoint(null);
                      setActiveMeetingId(null);
                    }}
                    title={activeMeeting.title}
                    canEdit={!focusedPoint && (isUserAdmin || isMeetingAuthor(activeMeeting))}
                    canDelete={!focusedPoint && canDeleteMeeting(activeMeeting)}
                    onEdit={() => startEdit(activeMeeting)}
                    onDelete={() => handleDeleteMeeting(activeMeeting.id!)}
                    editTitle={t("meetings.edit")}
                    deleteTitle={t("meetings.delete")}
                    description={
                      !focusedPoint && activeMeeting.description ? (
                        <div className="mt-3 p-4 border border-primary/30 bg-primary/10 rounded-lg border-l-4 border-l-primary flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                          <div className="flex-1 min-w-0">
                            <span className="text-xs font-medium text-primary block mb-1">
                              {t("meetings.meetingDescriptionAgenda")}
                            </span>
                            <div className="flex items-center gap-2 text-xs text-content-muted mb-2">
                              <Calendar className="w-3.5 h-3.5 text-content-subtle" />
                              <span className="text-content-secondary font-medium">
                                {formatDate(activeMeeting.createdAt)}
                              </span>
                            </div>
                            <p className="text-xs text-content-body leading-relaxed whitespace-pre-wrap text-justify">
                              {activeMeeting.description}
                            </p>
                          </div>
                          {activeMeeting.fileName && (
                            <button
                              type="button"
                              onClick={() =>
                                handleDownloadMeeting(activeMeeting.id!, activeMeeting.fileName!)
                              }
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-success/10 hover:bg-success/15 text-success-text rounded-md text-xs font-medium transition-all border border-success/30 cursor-pointer shadow-2xs shrink-0 self-start sm:self-center"
                              title={t("meetingExtra.downloadAttachment")}
                            >
                              <FileText className="w-3.5 h-3.5 text-success-text" />
                              <NamaBerkas nama={activeMeeting.fileName} />
                              <span className="text-[10px] bg-success/15 text-success-text px-1.5 py-0.5 rounded font-medium">
                                {t("meetingExtra.download")}
                              </span>
                            </button>
                          )}
                        </div>
                      ) : undefined
                    }
                    trailing={
                      !focusedPoint && activeMeeting.meetingLink ? (
                        <a
                          href={
                            activeMeeting.meetingLink.startsWith("http")
                              ? activeMeeting.meetingLink
                              : `https://${activeMeeting.meetingLink}`
                          }
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-primary-surface hover:bg-primary-surface-hover text-content-inverse rounded-md text-xs font-medium transition-all shadow-xs cursor-pointer"
                        >
                          <Video className="w-3.5 h-3.5" /> {t("rakit.joinMeeting")}{" "}
                          <ExternalLink className="w-3 h-3 opacity-80" />
                        </a>
                      ) : undefined
                    }
                  />

                  {/* Discussion Points Table — lazy (#460): FFmpeg/AI tidak masuk chunk daftar */}
                  {focusedPoint ? (
                    <ReferencedPointDetail
                      point={focusedPoint}
                      onShowAll={() => setLinkedPoint(null)}
                    />
                  ) : (
                    <div className="flex-1 flex flex-col min-h-0">
                      <Suspense
                        fallback={
                          <div className="flex-1 flex flex-col items-center justify-center p-8">
                            <div className="h-8 w-8 animate-spin rounded-full border-2 border-border-subtle border-t-primary" />
                            <p className="mt-3 text-sm text-content-muted">
                              {t("appShell.loading")}
                            </p>
                          </div>
                        }
                      >
                        <DiscussionPointsTable
                          projectId={projectId}
                          meetingId={activeMeeting.id!}
                          userRole={userRole}
                          currentUser={currentUser}
                          permissions={permissions}
                          projectMembers={projectMembers}
                          masterData={masterData}
                          setSelectedTaskForDetail={setSelectedTaskForDetail}
                          setIsTaskDetailModalOpen={setIsTaskDetailModalOpen}
                        />
                      </Suspense>
                    </div>
                  )}
                </div>
              ) : (
                /* #460 — jangan `null`: putih tanpa chrome saat ID basi / masih memuat */
                <div className="flex-1 flex flex-col items-center justify-center gap-3 p-8 text-center">
                  {loading ? (
                    <>
                      <div className="h-8 w-8 animate-spin rounded-full border-2 border-border-subtle border-t-primary" />
                      <p className="text-sm text-content-muted">{t("appShell.loading")}</p>
                    </>
                  ) : (
                    <>
                      <p className="font-medium text-content-strong text-sm">
                        {t("meetings.emptyTitle")}
                      </p>
                      <p className="text-xs text-content-subtle">{t("meetings.emptyHint")}</p>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveMeetingId(null);
                          setMobileViewMode("list");
                        }}
                        className="btn-primary mt-2 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium shadow-xs cursor-pointer"
                      >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        {t("meetings.backToList")}
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* POPUP MODAL: Add / Edit Meeting */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-overlay/40 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-surface p-5 sm:p-6 rounded-lg shadow-xl w-full max-w-lg border border-border-panel-divider text-left relative">
            <button
              onClick={() => {
                setIsModalOpen(false);
                setEditingMeeting(null);
                setNewTitle("");
                setNewDescription("");
                setNewMeetingLink("");
                setNewMeetingDate("");
                setNewMeetingTime("");
                setSelectedAttendees([]);
              }}
              className="absolute top-4 right-4 sm:top-5 sm:right-5 p-1.5 text-content-subtle hover:text-content-body hover:bg-surface-muted rounded-md transition-all cursor-pointer"
              title={t("common.close")}
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3 mb-5 pr-10">
              <div className="w-9 h-9 rounded-md bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shrink-0">
                <Calendar className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-medium text-content tracking-tight">
                  {editingMeeting ? t("meetings.editNote") : t("meetings.createNewNote")}
                </h3>
              </div>
            </div>

            <div className="space-y-4 mb-5">
              <div>
                <label className="block text-content-body font-normal text-xs tracking-normal uppercase mb-1.5">
                  {t("meetings.meetingTitle")} <span className="text-danger-text">*</span>
                </label>
                <input
                  disabled={!canModify}
                  className="w-full px-3.5 py-2 bg-surface disabled:bg-surface-sunken disabled:text-content-muted border border-border-panel-divider focus:border-primary focus:ring-1 focus:ring-primary/20 rounded-md text-xs font-normal text-content-strong outline-none transition-all placeholder:text-content-subtle shadow-2xs"
                  placeholder={t("meetings.titlePlaceholder")}
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-content-body font-normal text-xs tracking-normal uppercase mb-1.5 flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-content-subtle" />
                    {t("meetings.meetingDate")}
                  </label>
                  <LanproDatePicker
                    disabled={!canModify}
                    value={newMeetingDate}
                    onChange={(val) => setNewMeetingDate(val)}
                  />
                </div>

                <div>
                  <label className="block text-content-body font-normal text-xs tracking-normal uppercase mb-1.5 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-content-subtle" />
                    {t("meetings.meetingTime")}
                  </label>
                  <LanproTimePicker
                    disabled={!canModify}
                    value={newMeetingTime}
                    onChange={(val) => setNewMeetingTime(val)}
                  />
                </div>
              </div>

              <div>
                <label className="block text-content-body font-normal text-xs tracking-normal uppercase mb-1.5 flex items-center gap-1.5">
                  <Video className="w-3.5 h-3.5 text-content-subtle" />
                  {t("meetings.meetingLink")}
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-content-subtle">
                    <Video className="w-4 h-4" />
                  </div>
                  <input
                    disabled={!canModify}
                    className="w-full pl-9 pr-3.5 py-2 bg-surface disabled:bg-surface-sunken disabled:text-content-muted border border-border-panel-divider focus:border-primary focus:ring-1 focus:ring-primary/20 rounded-md text-xs font-normal text-content-strong outline-none transition-all placeholder:text-content-subtle shadow-2xs"
                    placeholder={t("meetings.linkPlaceholder")}
                    value={newMeetingLink}
                    onChange={(e) => setNewMeetingLink(e.target.value)}
                  />
                </div>
              </div>

              <div>
                <label className="block text-content-body font-normal text-xs tracking-normal uppercase mb-1.5">
                  {t("meetings.descriptionAgenda")}
                </label>
                <textarea
                  disabled={!canModify}
                  className="w-full px-3.5 py-2 bg-surface disabled:bg-surface-sunken disabled:text-content-muted border border-border-panel-divider focus:border-primary focus:ring-1 focus:ring-primary/20 rounded-md text-xs font-normal text-content-strong outline-none transition-all resize-none min-h-[80px] placeholder:text-content-subtle shadow-2xs"
                  placeholder={t("meetings.agendaPlaceholder")}
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                />
              </div>

              {/* Upload Document Section */}
              <div>
                <label className="block text-content-body font-normal text-xs tracking-normal uppercase mb-1.5 flex items-center justify-between">
                  <span>{t("meetings.uploadDocument")}</span>
                  {newMeetingFile && canModify && (
                    <button
                      type="button"
                      onClick={() => setNewMeetingFile(null)}
                      className="text-[11px] text-danger-text hover:underline font-medium"
                    >
                      {t("meetingExtra.remove")}
                    </button>
                  )}
                </label>

                <div className="border-2 border-dashed border-border-panel-divider hover:border-primary rounded-md p-3 text-center bg-surface-sunken/50 transition-all relative">
                  <input
                    type="file"
                    disabled={!canModify}
                    accept=".pdf,.doc,.docx,.xls,.xlsx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                    className="absolute inset-0 opacity-0 cursor-pointer w-full h-full disabled:cursor-not-allowed"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) {
                        if (file.size > 5 * 1024 * 1024) {
                          toast.error(t("toast.fileMax5"));
                          return;
                        }
                        setNewMeetingFile(file);
                        setShouldRemoveMeetingFile(false);
                      }
                    }}
                  />
                  {newMeetingFile ? (
                    <div className="flex items-center justify-center gap-2">
                      <FileText className="w-4 h-4 text-success-text" />
                      <span className="text-xs font-medium text-content-strong whitespace-normal break-words">
                        {newMeetingFile.name}
                      </span>
                      <span className="text-[11px] text-content-subtle">
                        ({(newMeetingFile.size / 1024 / 1024).toFixed(2)} MB)
                      </span>
                    </div>
                  ) : editingMeeting?.fileName && !shouldRemoveMeetingFile ? (
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <FileText className="w-4 h-4 text-primary shrink-0" />
                        <span className="text-xs font-medium text-content-strong whitespace-normal break-words">
                          {editingMeeting.fileName}
                        </span>
                        <span className="text-[11px] text-content-subtle">
                          {t("meetings.existing")}
                        </span>
                      </div>
                      {canModify && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setShouldRemoveMeetingFile(true);
                          }}
                          className="text-[10px] leading-none bg-danger/10 hover:bg-danger/15 text-danger-text px-2 py-1 rounded font-medium transition-all"
                        >
                          {t("meetingExtra.deleteFile")}
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-1">
                      <p className="text-xs font-medium text-content-secondary">
                        {t("meetings.uploadHint")}
                      </p>
                      <p className="text-[11px] text-content-subtle">
                        {t("meetings.uploadFormats")}
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-border-faint">
              <button
                type="button"
                className="px-4 py-2 text-xs font-medium text-content-secondary hover:bg-surface-muted rounded-md transition-all cursor-pointer"
                onClick={() => {
                  setIsModalOpen(false);
                  setEditingMeeting(null);
                  setNewTitle("");
                  setNewDescription("");
                  setNewMeetingLink("");
                  setNewMeetingDate("");
                  setNewMeetingTime("");
                  setSelectedAttendees([]);
                }}
              >
                {t("common.close")}
              </button>
              {!canModify ? (
                <div className="text-xs font-medium text-danger-text flex items-center gap-1.5 bg-danger/10 px-3.5 py-2 rounded-md border border-danger/30 shadow-2xs">
                  <Eye className="w-4 h-4 text-danger-text" />
                  <span>{t("meetingExtra.readOnlyMode")}</span>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={handleCreateMeeting}
                  disabled={loading || !newTitle.trim()}
                  className="btn-primary px-5 py-2 active:bg-primary-active disabled:opacity-50 rounded-lg text-xs font-medium shadow-xs transition-all flex items-center gap-2 cursor-pointer"
                >
                  {loading ? (
                    <>
                      <div className="w-3.5 h-3.5 border-2 border-border-glass/30 border-t-border-glass rounded-full animate-spin"></div>
                      <span>{t("meetingExtra.saving")}</span>
                    </>
                  ) : (
                    <span>{t("meetings.saveMeeting")}</span>
                  )}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
