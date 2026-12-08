import { useTranslation } from "react-i18next";
import { LanguageSwitcher } from "./i18n/LanguageSwitcher";
import { ModalTenggatLogin } from "./components/ModalTenggatLogin";
import { WebAppsDropdown } from "./components/navigation/WebAppsDropdown";
import {
  shouldSuppressSprintDataRefresh,
  shouldSuppressTaskDataRefresh,
  shouldSuppressUsersRefresh,
  suppressSprintDataRefresh,
  suppressTaskDataRefresh,
} from "./lib/taskRefreshControl";
import { safeLocalStorage, safeSessionStorage } from "./lib/safeStorage";
import remarkGfm from "remark-gfm";
import React, { useState, useEffect, useRef, useMemo, useCallback, Suspense } from "react";
import { lazyWithRetry } from "./lib/lazyWithRetry";
import io from "socket.io-client";

import {
  Project,
  Task,
  Sprint,
  MasterData,
  Comment,
  Attachment,
  ActivityLog,
  LinkedTask,
  AppNotification,
  PeranEfektif,
} from "./types";
import type { IssueListFilterPayload } from "./types/issueListFilters";
import { hasPermission, resolveProjectRole } from "./lib/permissions";
import { canDeleteIssue, isUserAssignee, isUserReporter } from "./features/issues/issuePermissions";
import { adalahWaterfall } from "./lib/methodology";
import { kunciJenisIsu } from "./lib/jenisIsu";
import { validateFileClient } from "./lib/fileSecurity";
import {
  confirmDeleteAlert,
  confirmCompleteSprintAlert,
  showSuccessAlert,
  showErrorAlert,
} from "./lib/sweetalert";
import { statusSelesai } from "./lib/statusSelesai";
import { adalahLingkupTerkunci } from "./lib/sprintLingkup";
import {
  buatDetailAssignee,
  buatDetailFieldDiff,
  buatDetailStatusDiperbarui,
} from "./features/issues/lib/formatActivityHistory";
import { useAppStore } from "./store/useAppStore";
import { CacheManager } from "./lib/cache";
import { useMasterData } from "./hooks/useMasterData";
import { useAuth as useAuthHook } from "./hooks/useAuth";
import { useAppModals } from "./hooks/useAppModals";
import { useAppTheme } from "./hooks/useAppTheme";
import { useAppNotifications } from "./hooks/useAppNotifications";
import { useProjectStore, useNotificationStore } from "./store";
import { useAppUI } from "./hooks/useAppUI";
import { useAppPagination } from "./hooks/useAppPagination";
import { useNewTaskForm } from "./hooks/useNewTaskForm";
import { useNewSprintForm } from "./hooks/useNewSprintForm";
import { useNewProjectForm } from "./hooks/useNewProjectForm";
import { useTaskSelection } from "./hooks/useTaskSelection";
import { useAppSync } from "./hooks/useAppSync";
import { useAppNavigation } from "./hooks/useAppNavigation";
/**
 * Lima tampilan besar di bawah dimuat SAAT DIBUTUHKAN (#293).
 *
 * Kelimanya dirender bersyarat di berkas ini, dan sebelumnya diimpor secara
 * STATIS — sehingga ikut terkirim pada permintaan pertama walaupun pengguna
 * hanya membuka Dashboard. Yang paling menipu: `MasterDataPanel` sudah dimuat
 * malas di `AppRoutes.tsx`, tetapi impor statis di sini MENGALAHKANNYA tanpa
 * satu pun galat maupun peringatan build.
 *
 * Diimpor dari berkasnya langsung, bukan dari barrel `./features/issues` atau
 * `./features/users`: barrel mencampur ekspor yang malas dan yang tidak, dan
 * Rollup menarik seluruh isinya ke potongan masuk begitu satu saja dipakai
 * secara statis.
 */
const TaskDetailModal = lazyWithRetry(() =>
  import("./features/issues/TaskDetailModal").then((m) => ({ default: m.TaskDetailModal }))
);
const UserDetailView = lazyWithRetry(() =>
  import("./features/users/UserDetailView").then((m) => ({ default: m.UserDetailView }))
);
import { Sidebar } from "./features/sidebar";
const AdminUserPanel = lazyWithRetry(() =>
  import("./features/users/AdminUserPanel").then((m) => ({ default: m.AdminUserPanel }))
);
const UserSessionsPanel = lazyWithRetry(() =>
  import("./features/users/UserSessionsPanel").then((m) => ({ default: m.UserSessionsPanel }))
);
const MasterDataPanel = lazyWithRetry(() =>
  import("./features/master/MasterDataPanel").then((m) => ({ default: m.MasterDataPanel }))
);
import { WelcomeScreen } from "./components/WelcomeScreen";
import { LiveChatWidget } from "./components/LiveChatWidget";
import { PresenceProvider } from "./contexts/PresenceContext";
import { HeaderAvatarGroup } from "./components/HeaderAvatarGroup";
import { UserProfileDropdown } from "./components/UserProfileDropdown";
import { MobileBottomNav } from "./components/navigation/MobileBottomNav";
import { SingleLoginCollisionModal } from "./components/SingleLoginCollisionModal";
import { apiRequest, getAuthToken, isNetworkOrAuthError } from "./lib/api";
import { WajibGantiKataSandiModal } from "./features/auth/components/WajibGantiKataSandiModal";
import {
  verifyAuth,
  fetchUsers,
  sendHeartbeat,
  createNotification,
  markNotificationRead,
} from "./services/userService";
// Akhiran Api dipakai karena AppContainer sudah punya binding lokal bernama
// sama (fetchTasks, fetchSprints, deleteProject) yang membungkus panggilan ini
// beserta penanganan state-nya. Tanpa pembeda, import akan terbayangi binding
// lokal dan pemanggilan mengenai fungsi yang salah.
import {
  fetchSprints as fetchSprintsApi,
  createSprint,
  updateSprint,
  deleteSprint,
} from "./services/sprintService";
import {
  createProject,
  updateProject,
  deleteProject as deleteProjectApi,
  updateMemberRoles,
  addMember,
  removeMember,
  inviteMember,
  fetchActivity,
  logActivity as logActivityApi,
} from "./services/projectService";
import {
  fetchTasks as fetchTasksApi,
  createTask,
  updateTask,
  updateTaskAsUser,
  deleteTask as deleteTaskApi,
  bulkDeleteTasks as bulkDeleteTasksApi,
  fetchTaskComments,
  createTaskComment,
  createTaskLink,
  deleteTaskLink,
} from "./services/taskService";
import { fetchMasterDataAll, updateMasterDataOrder } from "./services/masterDataService";
import { SessionExpiryWarning } from "./components/SessionExpiryWarning";
import { GlobalSkeleton } from "./components/GlobalSkeleton";
import { NotificationsDropdown } from "./components/NotificationsDropdown";
import { KeyboardShortcutsModal } from "./components/KeyboardShortcutsModal";
import { RateLimitIndicator } from "./components/RateLimitIndicator";
import { AppRoutes } from "./routes/AppRoutes";
import { StyledDropdown } from "./components/ui/CommonComponents";
import { NewSprintModal } from "./components/modals/NewSprintModal";
import { EditSprintModal } from "./components/modals/EditSprintModal";
import { NewProjectModal } from "./components/modals/NewProjectModal";
import { EditProjectModal } from "./components/modals/EditProjectModal";
import { NewTaskModal } from "./components/modals/NewTaskModal";

import {
  Trash2,
  FolderKanban,
  Bug,
  Sun,
  PieChart as PieIcon,
  Moon,
  Monitor,
  Menu,
  Maximize,
  Map as MapIcon,
  Link as LinkIcon,
  Database as DBIcon,
  Bell,
  Plus,
  Minimize2,
  ArrowLeft,
  Lock as LockIcon,
  Link2 as Link2Icon,
  MoreHorizontal,
  Settings,
  ShieldAlert,
} from "lucide-react";
import { Toaster, toast } from "sonner";
import { useAuthNotification } from "./components/AuthToastContainer";
import { motion, AnimatePresence } from "motion/react";
import { format } from "date-fns";
import { Droppable as _Droppable, Draggable as _Draggable } from "@hello-pangea/dnd";
import { Modal } from "./components/ui/Modal";
import { TopbarMenuPortal } from "./components/ui/TopbarMenuPortal";
import { ConfirmationModal } from "./components/ui/ConfirmationModal";
const Droppable = _Droppable as any;
const Draggable = _Draggable as any;

const chunkArray = <T,>(arr: T[], size: number): T[][] => {
  const chunks: T[][] = [];
  if (!arr) return chunks;
  for (let i = 0; i < arr.length; i += size) {
    chunks.push(arr.slice(i, i + size));
  }
  return chunks;
};

// --- Recharts ---
import { ensureDate, safeFormat, Button, Input, Textarea } from "./components/ui/CoreUI";
import {
  AuthLayout,
  RegisterScreen,
  LoginScreen,
  CompleteRegistrationScreen,
} from "./features/auth";
import { bacaHasilSso, bersihkanQuerySso, type HasilSso } from "./features/auth/lib/ssoCallback";
import { ProfileEditModal } from "./features/users/ProfileEditModal";
const BROWSER_SESSION_ID = Math.random().toString(36).substring(2, 15) + Date.now().toString(36);

function AppContainer() {
  const { t } = useTranslation();
  // Store & Notification Hooks
  const {
    currentView,
    setCurrentView,
    projects,
    setProjects,
    selectedProject,
    setSelectedProject,
    tasks,
    setTasks,
    sprints,
    setSprints,
    activityLogs,
    setActivityLogs,
    masterData,
    setMasterData,
    allUsers,
    setAllUsers,
    density,
    setDensity,
  } = useAppStore();

  const [issueListPage, setIssueListPage] = useState(1);
  const [issueListSearch, setIssueListSearch] = useState("");
  const [issueListFilters, setIssueListFilters] = useState<IssueListFilterPayload | undefined>();
  const [issueListMeta, setIssueListMeta] = useState<{
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  } | null>(null);
  const ISSUE_LIST_PAGE_SIZE = 25;
  const { handleAuthApiResponse, triggerNotification } = useAuthNotification();
  useAppNavigation();

  // Dideklarasikan sebelum useAuthHook karena hook itu menerimanya sebagai argumen.
  // Bila dideklarasikan di bawah, pemanggilan useAuthHook mengaksesnya dalam
  // temporal dead zone dan AppContainer gagal render.
  const projectMembers = useProjectStore((s) => s.projectMembers);
  const setProjectMembers = useProjectStore((s) => s.setProjectMembers);
  // #688 — "All Tasks" / "My Tasks" SATU status untuk semua modul.
  const lingkupTugas = useProjectStore((s) => s.lingkupTugas);
  // #689 butir (d) — pencatat permintaan daftar isu. Sengaja TIDAK mengubah
  // array task: ia hanya memberi tahu layar bahwa yang sedang dibaca mungkin
  // basi, dan bahwa mengulang masih mungkin dilakukan.
  const setMuatDaftarIsu = useProjectStore((s) => s.setMuatDaftarIsu);
  // Permintaan tumpang tindih (debas 300 ms, ganti halaman, kejadian socket). Hanya
  // permintaan TERAKHIR yang boleh menutup status; kalau tidak, respons lama
  // yang tiba belakangan memadamkan indikator "memuat" milik yang baru.
  const nomorMuatDaftarIsu = useRef(0);

  const [confirmAction, setConfirmAction] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    onConfirm: () => void;
    variant?: "danger" | "warning" | "info";
    confirmText?: string;
    cancelText?: string;
    isAlert?: boolean;
    isLoading?: boolean;
    closeOnBackdropClick?: boolean;
    iconSrc?: string;
    iconColors?: string;
    // #738 — pengirim menyatakan niatnya sendiri. ConfirmationModal dulu
    // memilih ikon dengan mencium teks judul, dan judul Inggris "Log Out
    // Account" (dua kata) luput dari daftarnya sehingga jatuh ke ikon tong
    // sampah — menyiratkan ada data terhapus padahal logout tidak menghapus
    // apa pun. Field ini menang atas penciuman judul.
    kind?: "logout";
  } | null>(null);

  // useMasterData butuh isLoggedIn yang justru dihasilkan useAuthHook, sehingga
  // setternya tidak bisa dideklarasikan lebih dulu. useAuthHook hanya memakainya
  // di dalam callback (bukan saat render), jadi indirection lewat ref aman:
  // wrapper di bawah stabil, dan isinya diisi setelah useMasterData dipanggil.
  const masterDataSettersRef = useRef<{
    setNewTaskStatus?: (status: string) => void;
    setNewTaskPriority?: (priority: string) => void;
  }>({});

  // Auth Hook - handles all authentication logic
  const {
    isLoggedIn,
    currentUser,
    userRole,
    currentUserProfile,
    authView,
    setAuthView,
    socket,
    setSocket,
    showCollisionModal,
    activeSessionData,
    pendingLoginCredentials,
    isAuthLoading: hookIsAuthLoading,
    loginStatusText: hookLoginStatusText,
    setLoginStatusText: setHookLoginStatusText,
    effectiveRole,
    handleLogout,
    handleLogoutRequest,
    handleManualLogin,
    handleRegister,
    setIsLoggedIn,
    setCurrentUser,
    setUserRole,
    setCurrentUserProfile,
    setShowCollisionModal,
    setPendingLoginCredentials,
    fetchAllUsers,
  } = useAuthHook(
    setSelectedProject,
    setProjects,
    setTasks,
    setSprints,
    setProjectMembers,
    setActivityLogs,
    setCurrentView,
    setAllUsers,
    (status) => masterDataSettersRef.current.setNewTaskStatus?.(status),
    (priority) => masterDataSettersRef.current.setNewTaskPriority?.(priority),
    setMasterData,
    setConfirmAction
  );

  // Alias currentUser. Harus tepat setelah useAuthHook karena useAppNotifications
  // di bawah membacanya saat render.
  const user: any = currentUser;

  // Resolusi peran proyek anggota di dalam proyek aktif (§19.27 / #87)
  const effectiveProjectRole = useMemo(() => {
    if (!selectedProject || !currentUser) return null;
    return resolveProjectRole(currentUser, selectedProject);
  }, [selectedProject, currentUser]);

  const userRoleForProject = useMemo(() => {
    return (effectiveProjectRole || effectiveRole) as PeranEfektif;
  }, [effectiveProjectRole, effectiveRole]);

  // Kembalian SSO. Dibaca sekali saat mount; token sudah ditangani lebih awal di
  // main.tsx, jadi yang tersisa di sini hanya dua keadaan yang butuh tampilan:
  // pesan penolakan, dan layar pemilihan username.
  const [hasilSso, setHasilSso] = useState<HasilSso>(() =>
    bacaHasilSso(typeof window !== "undefined" ? window.location.search : "")
  );

  const bersihkanSso = () => {
    if (typeof window !== "undefined") {
      const sisa = bersihkanQuerySso(window.location.search);
      window.history.replaceState({}, "", window.location.pathname + sisa);
    }
    setHasilSso({ jenis: "tidak_ada" });
  };

  // Penolakan SSO ditampilkan sebagai notifikasi, bukan layar tersendiri:
  // pengguna tetap berada di layar masuk sehingga bisa langsung mencoba
  // username+password tanpa berpindah halaman.
  useEffect(() => {
    if (hasilSso.jenis !== "galat") return;
    showErrorAlert(t("alerts.cannotSignIn"), hasilSso.pesan);
    bersihkanSso();
  }, [hasilSso]);

  // Item #207 — sebelumnya `email`/`nama` (PII) tertinggal di address bar
  // SELAMA layar "Lengkapi Pendaftaran" terbuka — baru dibersihkan lewat
  // `bersihkanSso` saat pengguna menyelesaikan/membatalkan form (`onSelesai`/
  // `onBatal` di bawah). Prinsip yang sudah ditegakkan untuk `sso_token`
  // ("token tidak boleh tertinggal di address bar", `ssoCallback.ts`) berlaku
  // sama untuk email: ikut tersalin ke riwayat peramban dan tertangkap kalau
  // pengguna screenshot/share link SEBELUM sempat menutup form. Dibersihkan
  // dari URL SEGERA di sini, TANPA mereset `hasilSso` — form tetap perlu
  // `hasilSso.email` untuk pra-isi field, jadi hanya address bar-nya yang
  // dirapikan, bukan state React-nya.
  useEffect(() => {
    if (hasilSso.jenis !== "lengkapi") return;
    if (typeof window === "undefined") return;
    const sisa = bersihkanQuerySso(window.location.search);
    window.history.replaceState({}, "", window.location.pathname + sisa);
  }, [hasilSso]);

  // #311 — jangan biarkan view Sprint terbuka pada proyek Waterfall.
  useEffect(() => {
    if (currentView === "sprints" && adalahWaterfall(selectedProject?.category)) {
      setCurrentView("timeline");
    }
  }, [currentView, selectedProject?.category, setCurrentView]);

  // Modal & Detail Panel Management
  const {
    isNewProjectModalOpen,
    setIsNewProjectModalOpen,
    isNewTaskModalOpen,
    setIsNewTaskModalOpen,
    isNewSprintModalOpen,
    setIsNewSprintModalOpen,
    isInviteModalOpen,
    setIsInviteModalOpen,
    isInviteSuccessModalOpen,
    setIsInviteSuccessModalOpen,
    isEditSprintModalOpen,
    setIsEditSprintModalOpen,
    isEditProjectModalOpen,
    setIsEditProjectModalOpen,
    isProfileModalOpen,
    setIsProfileModalOpen,
    isShortcutsModalOpen,
    setIsShortcutsModalOpen,
    editingSprint,
    setEditingSprint,
    editingProject,
    setEditingProject,
    selectedTaskForDetail,
    setSelectedTaskForDetail,
    selectedUserForDetail,
    setSelectedUserForDetail,
    lastInvitedEmail,
    setLastInvitedEmail,
    previousView,
    setPreviousView,
    openNewProjectModal,
    closeNewProjectModal,
    openNewTaskModal,
    closeNewTaskModal,
    openNewSprintModal,
    closeNewSprintModal,
    openInviteModal,
    closeInviteModal,
    openInviteSuccessModal,
    closeInviteSuccessModal,
    openEditSprintModal,
    closeEditSprintModal,
    openEditProjectModal,
    closeEditProjectModal,
    openTaskDetail,
    closeTaskDetail,
    openUserDetail,
    closeUserDetail,
    toggleProfileModal,
    openProfileModal,
    closeProfileModal,
    toggleShortcutsModal,
    openShortcutsModal,
    closeShortcutsModal,
    closeAllModals,
  } = useAppModals();

  // Theme & Appearance Management
  const {
    theme,
    setTheme,
    isThemeOpen,
    setIsThemeOpen,
    isFullscreen,
    setIsFullscreen,
    toggleTheme,
    getEffectiveTheme,
    isDarkMode,
    isLightMode,
    toggleThemeDropdown,
    openThemeDropdown,
    closeThemeDropdown,
    toggleFullscreen,
    enterFullscreen,
    exitFullscreen,
  } = useAppTheme();

  // UI States & Controls
  const [swimlaneType, setSwimlaneType] = useState<"epics" | "assignees" | "none">("epics");
  const [loading, setLoading] = useState(true);
  // Auth-related state now managed by useAuth hook
  const loginStatusText = hookLoginStatusText;
  const setLoginStatusText = setHookLoginStatusText;
  const isAuthLoading = hookIsAuthLoading;
  const [isInitialDataLoading, setIsInitialDataLoading] = useState(false);
  // #392 — overflow Settings/bahasa/tema di bawah md. Buka-tutup dan klik-di-luar
  // menu More dipindah ke TopbarMenuPortal (#672): panel di-portal ke document.body.
  const [isHeaderMoreOpen, setIsHeaderMoreOpen] = useState(false);
  const headerMoreRef = useRef<HTMLDivElement>(null);

  const {
    notifications,
    setNotifications,
    isNotificationsOpen,
    setIsNotificationsOpen,
    qaInitialStatusFilter,
    setQaInitialStatusFilter,
    notificationsRef,
    fetchNotifications,
  } = useAppNotifications({
    userId: user?.uid,
    currentUserId: currentUser?.uid,
  });

  const {
    isSidebarCollapsed,
    setIsSidebarCollapsed,
    isMobileMenuOpen,
    setIsMobileMenuOpen,
    isQuickCreateOpen,
    setIsQuickCreateOpen,
  } = useAppUI();

  const {
    listPage,
    setListPage,
    masterPage,
    setMasterPage,
    backlogPage,
    setBacklogPage,
    auditLogSearch,
    setAuditLogSearch,
    backlogSearch,
    setBacklogSearch,
    backlogPriorityFilter,
    setBacklogPriorityFilter,
  } = useAppPagination();

  const themeDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = document.documentElement;

    const applyTheme = (currentTheme: "light" | "dark" | "system") => {
      if (currentTheme === "dark") {
        root.classList.add("dark");
      } else if (currentTheme === "light") {
        root.classList.remove("dark");
      } else {
        const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
        if (mediaQuery.matches) {
          root.classList.add("dark");
        } else {
          root.classList.remove("dark");
        }
      }
    };

    applyTheme(theme);
    try {
      safeLocalStorage.setItem("theme", theme);
    } catch {}

    if (theme === "system") {
      const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
      const listener = () => applyTheme("system");
      mediaQuery.addEventListener("change", listener);
      return () => mediaQuery.removeEventListener("change", listener);
    }
  }, [theme]);

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };

    document.addEventListener("fullscreenchange", handleFullscreenChange);
    document.addEventListener("webkitfullscreenchange", handleFullscreenChange);
    document.addEventListener("mozfullscreenchange", handleFullscreenChange);
    document.addEventListener("MSFullscreenChange", handleFullscreenChange);

    return () => {
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
      document.removeEventListener("webkitfullscreenchange", handleFullscreenChange);
      document.removeEventListener("mozfullscreenchange", handleFullscreenChange);
      document.removeEventListener("MSFullscreenChange", handleFullscreenChange);
    };
  }, []);

  useEffect(() => {
    // Initial Auth Restoration (LanPro v1.3)
    const token = getAuthToken();

    if (!token) {
      setIsLoggedIn(false);
      setLoading(false);
      return;
    }

    // Restoration logic from session user if exists
    let sessionPayload = null;
    try {
      sessionPayload =
        safeSessionStorage.getItem("sessionUser") || safeLocalStorage.getItem("sessionUser");
    } catch (e) {}

    let localUser = null;
    if (sessionPayload) {
      try {
        localUser = JSON.parse(sessionPayload);
        setCurrentUser(localUser);
        setCurrentUserProfile(localUser);
        setUserRole(localUser.role);
        setIsLoggedIn(true);
      } catch (e) {
        console.error("Failed to restore session", e);
      }
    }

    // Verify token with backend to prevent expired/invalid session and parallel error toasts
    const verifySession = async () => {
      const token = getAuthToken();
      if (!token) {
        setLoading(false);

        return;
      }
      try {
        const data = await verifyAuth();
        if (data && data.status === "success") {
          const verifiedUser = data.user || data.data || localUser;
          if (verifiedUser) {
            if (verifiedUser.permissions && typeof verifiedUser.permissions === "string") {
              try {
                verifiedUser.permissions = JSON.parse(verifiedUser.permissions);
              } catch (e) {
                console.error("Failed to parse verifiedUser permissions:", e);
              }
            }
            const rawAvatar =
              verifiedUser.avatar_url || verifiedUser.photoURL || verifiedUser.avatarUrl || null;
            const normalizedUser = {
              ...verifiedUser,
              avatar_url: rawAvatar,
              photoURL: rawAvatar,
              avatarUrl: rawAvatar,
            };
            setCurrentUser(normalizedUser);
            setCurrentUserProfile(normalizedUser);
            setUserRole(normalizedUser.role);
            setIsLoggedIn(true);
            try {
              const isRemember = safeLocalStorage.getItem("rememberUser") === "true";
              if (isRemember) {
                safeLocalStorage.setItem("sessionUser", JSON.stringify(normalizedUser));
              } else {
                safeSessionStorage.setItem("sessionUser", JSON.stringify(normalizedUser));
              }
            } catch (e) {}
          }
        } else {
          console.warn("Token verification returned non-success state");
          await handleLogout(true);
        }
      } catch (e: any) {
        /**
         * Item #252 — `catch` ini dulu memanggil `handleLogout(true)` untuk
         * SEMUA kegagalan, tanpa membedakan dua hal yang sama sekali berbeda:
         *
         *   token DITOLAK server  -> sesi memang sudah tidak sah, keluar benar
         *   server TIDAK TERJAWAB -> sesi tidak diketahui, keluar itu keliru
         *
         * Bedanya bukan teoretis di proyek ini. Log server memuat
         * `read ECONNRESET` pada pool PostgreSQL dan kegagalan koneksi Neon,
         * jadi satu kedipan basis data saat aplikasi dibuka sudah cukup untuk
         * membuang pengguna ke layar Masuk dengan token yang masih sah — dan
         * karena putusnya acak, gejalanya terbaca "kadang bisa kadang tidak".
         *
         * `apiRequest` SUDAH mengulang tiga kali dengan backoff sebelum
         * menyerah (`src/lib/api.ts:108`). Jadi galat yang sampai ke sini
         * bukan kedipan sekejap, dan justru karena itu membuang sesinya makin
         * tidak beralasan: keadaan jaringan tidak mengatakan apa pun tentang
         * keabsahan token.
         *
         * PEMBEDAANNYA memakai bentuk galat yang memang sudah disediakan
         * `api.ts`, bukan mencocokkan teks pesan:
         *   - gagal menghubungi server -> `ApiError` status 503 + `networkError`
         *   - server menjawab tapi rusak -> status 5xx
         *   - dibatasi laju             -> status 429
         *   - token ditolak             -> status 401
         *
         * Yang TIDAK diubah: token sengaja tidak dihapus pada jalur jaringan,
         * sehingga muat ulang berikutnya masih membawa sesi yang sama.
         */
        const status = typeof e?.status === "number" ? e.status : null;
        const serverTidakTerjawab =
          e?.data?.networkError === true ||
          status === 503 ||
          status === 429 ||
          (status !== null && status >= 500);

        if (serverTidakTerjawab) {
          console.warn(
            "Verifikasi token tidak sampai ke server; sesi DIPERTAHANKAN:",
            e?.message || e
          );
        } else {
          console.warn("Token verification failed (session expired or invalid):", e?.message || e);
          // Silent logout - clear state and go back to login without throwing loud error toasts
          await handleLogout(true);
        }
      } finally {
        setLoading(false);
      }
    };

    verifySession();
  }, []);

  // Auth functions now managed by useAuth hook - see hooks/useAuth.ts

  useEffect(() => {
    const handleAuthExpired = () => {
      handleLogout();
    };
    window.addEventListener("auth_expired", handleAuthExpired);
    return () => window.removeEventListener("auth_expired", handleAuthExpired);
  }, []);

  // 'user' dideklarasikan di atas, tepat setelah useAuthHook.

  // User fetching and profile updates now handled by useAuth hook
  // See src/hooks/useAuth.ts for fetchAllUsers and profile update listeners

  const [expandedSprintId, setExpandedSprintId] = useState<string | null>(null);
  const [isUpdatingTask, setIsUpdatingTask] = useState<Record<string, boolean>>({});

  const {
    newSprintName,
    setNewSprintName,
    newSprintGoal,
    setNewSprintGoal,
    newSprintStartDate,
    setNewSprintStartDate,
    newSprintEndDate,
    setNewSprintEndDate,
    resetForm: resetNewSprintForm,
  } = useNewSprintForm();

  const [selectedSprintBacklog, setSelectedSprintBacklog] = useState<Set<string>>(new Set());
  const [inviteEmail, setInviteEmail] = useState("");

  const {
    newProjectName,
    setNewProjectName,
    newProjectKey,
    setNewProjectKey,
    newProjectDescription,
    setNewProjectDescription,
    resetForm: resetNewProjectForm,
  } = useNewProjectForm();

  const {
    newTaskTitle,
    setNewTaskTitle,
    newTaskAssigneeId,
    setNewTaskAssigneeId,
    newTaskType,
    setNewTaskType,
    newTaskCategory,
    setNewTaskCategory,
    newTaskRelease,
    setNewTaskRelease,
    newTaskParentId,
    setNewTaskParentId,
    newTaskSprintId,
    setNewTaskSprintId,
    newTaskStartDate,
    setNewTaskStartDate,
    newTaskEndDate,
    setNewTaskEndDate,
    newTaskDueDate,
    setNewTaskDueDate,
    newTaskDescription,
    setNewTaskDescription,
    newTaskAttachments,
    setNewTaskAttachments,
    newTaskBusinessValue,
    setNewTaskBusinessValue,
    newTaskProjectRisk,
    setNewTaskProjectRisk,
    newTaskStoryPoints,
    setNewTaskStoryPoints,
    newTaskAcceptanceCriteria,
    setNewTaskAcceptanceCriteria,
    newTaskLabels,
    setNewTaskLabels,
    newTaskFigmaUrl,
    setNewTaskFigmaUrl,
    newTaskEnvironment,
    setNewTaskEnvironment,
    resetForm: resetNewTaskForm,
  } = useNewTaskForm();

  const { newTaskStatus, setNewTaskStatus, newTaskPriority, setNewTaskPriority } = useMasterData(
    isLoggedIn,
    currentUser?.uid
  );

  // Menghubungkan setter asli ke wrapper stabil yang sudah diberikan ke useAuthHook.
  masterDataSettersRef.current.setNewTaskStatus = setNewTaskStatus;
  masterDataSettersRef.current.setNewTaskPriority = setNewTaskPriority;

  const [allProjectTasksForStats, setAllProjectTasksForStats] = useState<Task[]>([]);

  const [isSubmitting, setIsSubmitting] = useState<Record<string, boolean>>({});

  const wrapAppSubmit = (key: string, fn: () => Promise<void> | void) => async () => {
    setIsSubmitting((prev) => ({ ...prev, [key]: true }));
    try {
      await fn();
    } finally {
      setIsSubmitting((prev) => ({ ...prev, [key]: false }));
    }
  };
  // We keep a history of the last view before opening issue detail so we can go back

  const setIsTaskDetailModalOpen = (open: boolean) => {
    if (open) {
      if (currentView !== "issueDetail") {
        setPreviousView(currentView);
      }
      setCurrentView("issueDetail" as any);
    } else {
      setCurrentView(previousView as any);
    }
  };

  const handleSetIsTaskDetailModalOpen = setIsTaskDetailModalOpen;

  /**
   * Membuka detail pengguna sambil MENGINGAT asalnya — item #161.
   *
   * `onBack` di `UserDetailView` dulu dikeraskan ke `"users"`, jadi tombol
   * Kembali selalu bermuara di panel admin Manajemen Pengguna, dari mana pun
   * layar itu dibuka. Untuk pengguna biasa yang membuka profilnya sendiri
   * lewat footer sidebar atau layar sambutan, satu klik Kembali melemparkannya
   * ke daftar SELURUH pengguna — layar yang menunya sendiri disembunyikan
   * untuknya. Dipakai pola yang sudah ada untuk `issueDetail`, bukan state
   * baru.
   */
  const bukaDetailPengguna = (target: any) => {
    if (currentView !== "userDetail") {
      setPreviousView(currentView);
    }
    setSelectedUserForDetail(target);
    setCurrentView("userDetail" as any);
  };

  const {
    socketConnected,
    setSocketConnected,
    apiLatency,
    setApiLatency,
    latencyStatus,
    setLatencyStatus,
    isSyncing,
    setIsSyncing,
    cacheStats,
    setCacheStats,
    lastSyncedTime,
    setLastSyncedTime,
    checkLatency,
  } = useAppSync();

  // Global Keyboard Shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const activeEl = document.activeElement;
      const isInputActive =
        activeEl &&
        (activeEl.tagName === "INPUT" ||
          activeEl.tagName === "TEXTAREA" ||
          (activeEl instanceof HTMLElement && activeEl.isContentEditable) ||
          activeEl.getAttribute("role") === "textbox");

      if (isInputActive) {
        return;
      }

      // 1. ? -> Keyboard Shortcuts Modal
      if (e.key === "?") {
        e.preventDefault();
        setIsShortcutsModalOpen((prev) => !prev);
        return;
      }

      // 2. n -> New Issue / Task modal
      if ((e.key === "n" || e.key === "N") && !e.ctrlKey && !e.altKey && !e.metaKey) {
        e.preventDefault();
        setIsNewTaskModalOpen(true);
        return;
      }

      // 3. p -> Create Project modal
      if ((e.key === "p" || e.key === "P") && !e.ctrlKey && !e.altKey && !e.metaKey) {
        e.preventDefault();
        setIsNewProjectModalOpen(true);
        return;
      }

      // 4. / -> Focus Search Input
      if (e.key === "/") {
        e.preventDefault();
        const searchInput = document.querySelector(
          'input[placeholder*="Search" i], input[placeholder*="search" i], input[type="search"]'
        );
        if (searchInput) {
          (searchInput as HTMLInputElement).focus();
          (searchInput as HTMLInputElement).select();
        }
        return;
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  // Sync selectedTaskForDetail when tasks state changes (e.g. from real-time socket refresh)
  useEffect(() => {
    if (currentView === "issueDetail" && selectedTaskForDetail) {
      const updatedTask = tasks.find((t) => t.id === selectedTaskForDetail.id);
      if (updatedTask && JSON.stringify(updatedTask) !== JSON.stringify(selectedTaskForDetail)) {
        setSelectedTaskForDetail(updatedTask);
      }
    }
  }, [tasks, currentView, selectedTaskForDetail]);

  // Attachments & Links states
  const [newLinkTitle, setNewLinkTitle] = useState("");
  const [newExternalLinkTitle, setNewExternalLinkTitle] = useState("");
  const [newExternalLinkUrl, setNewExternalLinkUrl] = useState("");
  const [isAddingExternalLink, setIsAddingExternalLink] = useState(false);
  const [newLinkUrl, setNewLinkUrl] = useState("");
  const [isAddingLink, setIsAddingLink] = useState(false);

  // Use store for upload progress
  const uploadProgress = useNotificationStore((s) => s.uploadProgress);
  const setUploadProgress = useNotificationStore((s) => s.setUploadProgress);
  const updateUploadProgress = useNotificationStore((s) => s.updateUploadProgress);

  // Linked Tasks states
  const [isAddingTaskLink, setIsAddingTaskLink] = useState(false);
  const [taskLinkRelation, setTaskLinkRelation] = useState<
    "blocks" | "is_blocked_by" | "relates_to" | "clones" | "is_cloned_by"
  >("blocks");
  const [taskLinkTargetId, setTaskLinkTargetId] = useState("");

  const { selectedTaskIds, setSelectedTaskIds } = useTaskSelection();

  // projectMembers dideklarasikan di atas, sebelum useAuthHook.
  const comments = useNotificationStore((s) => s.comments);
  const newCommentText = useNotificationStore((s) => s.newCommentText);
  const setComments = useNotificationStore((s) => s.setComments);
  const setNewCommentText = useNotificationStore((s) => s.setNewCommentText);
  const [mentionState, setMentionState] = useState<{
    active: boolean;
    query: string;
    index: number;
  }>({ active: false, query: "", index: -1 });
  // confirmAction dideklarasikan di atas, sebelum useAuthHook.

  const exportTasksToCSV = () => {
    if (!selectedProject || tasks.length === 0) {
      toast.error(t("toast.noTasksToExport"));
      return;
    }
    const headers = [
      "Task ID",
      "Type",
      "Title",
      "Status",
      "Priority",
      "Category",
      "Assignee",
      "Reporter",
      "Sprint ID",
      "Created At",
      "End Date",
    ];
    const csvContent = [
      headers.join(","),
      ...tasks.map((t) => {
        // Ekspor CSV sengaja seluruhnya berbahasa Inggris, tidak mengikuti tombol
        // bahasa: seluruh headernya Inggris dan sel lain memakai "Unknown", jadi
        // satu sel berbahasa Indonesia membuat berkasnya campur. Menerjemahkan
        // headernya pun bukan pilihan — alat yang mem-parsing kolom akan pecah.
        const assigneeName =
          projectMembers.find((m) => m.uid === t.assigneeId)?.displayName || "Unassigned";
        const reporterName =
          (t as any).reporter?.name ||
          (t as any).reporter?.displayName ||
          projectMembers.find((m) => m.uid === t.reporterId || (m as any).id === t.reporterId)
            ?.displayName ||
          "Unknown";
        const createdDate = t.createdAt ? format(ensureDate(t.createdAt), "yyyy-MM-dd HH:mm") : "";
        const endDate = t.endDate ? format(ensureDate(t.endDate), "yyyy-MM-dd") : "";
        return [
          t.key,
          t.type || "Task",
          '"' + (t.title || "").replace(/"/g, '""') + '"',
          t.status,
          t.priority,
          t.category || "",
          '"' + assigneeName + '"',
          '"' + reporterName + '"',
          t.sprintId || "",
          createdDate,
          endDate,
        ].join(",");
      }),
    ].join("\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute(
      "download",
      `Tasks_${selectedProject.key}_${format(new Date(), "yyyyMMdd")}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success(t("toast.exportCsvOk"));
  };

  // Auth functions (handleManualLogin, handleRegister) are now managed by useAuth hook
  // See src/hooks/useAuth.ts for implementation

  /**
   * #74 — penjaga respons BASI.
   *
   * Efek pengambil data bergantung pada `[selectedProject?.id]` dan memakai
   * jeda 300 ms dengan `clearTimeout` di cleanup. Jeda itu menahan permintaan
   * yang BELUM berangkat — tetapi tidak membatalkan yang SUDAH berangkat, dan
   * hasilnya tetap ditulis ke state tanpa memeriksa apakah proyeknya masih
   * sama.
   *
   * Akibatnya berpindah dari proyek A ke B di dalam jendela permintaan membuat
   * data A menimpa data B, dan pengguna melihat isi proyek yang salah tanpa
   * satu pun galat.
   *
   * Ref ini menyimpan proyek yang SEDANG dilihat. Tiap pengambil menangkap id
   * saat permintaan berangkat, lalu membandingkannya sebelum menulis state —
   * pola yang sama dengan penjaga `isMounted` pada `fetchMembers`, tetapi
   * menjaga hal yang berbeda: bukan komponen yang sudah dilepas, melainkan
   * proyek yang sudah berganti.
   */
  const proyekAktifRef = React.useRef<string | undefined>(undefined);
  React.useEffect(() => {
    proyekAktifRef.current = selectedProject?.id;
  }, [selectedProject?.id]);

  /** `true` bila proyeknya belum berganti sejak permintaan berangkat. */
  const masihProyekSama = (idSaatBerangkat: string | undefined) =>
    proyekAktifRef.current === idSaatBerangkat;

  const fetchProjects = async () => {
    if (!getAuthToken()) return;
    const effectiveUserId = currentUser?.uid || user?.uid;
    const canSeeAllProjects = userRole === "admin" || userRole === "head";
    if (!effectiveUserId && !canSeeAllProjects) return;

    try {
      const url = canSeeAllProjects ? "/api/projects" : `/api/projects?userId=${effectiveUserId}`;
      const data = await apiRequest(url);

      if (data.status === "success") {
        const projs = data.data as Project[];
        setProjects(projs);
        setSelectedProject((prev) => {
          if (projs.length === 0) return null;
          if (!prev) return projs[0];
          const updated = projs.find((p) => p.id === prev.id);
          return updated || projs[0];
        });
      }
    } catch (e: any) {
      const msg = e?.message || String(e);
      if (msg.includes("429") || msg.includes("Server error: 429")) {
        console.warn(
          "fetchProjects: Terlalu banyak permintaan (429). Mencoba lagi dalam 5 detik..."
        );
        setTimeout(fetchProjects, 5000);
        return;
      }
      if (isNetworkOrAuthError(e)) {
        console.warn("fetchProjects: Sesi pengguna berakhir atau jaringan tidak tersedia.");
      } else {
        console.error("fetchProjects error:", e);
      }
    }
  };

  useEffect(() => {
    if (!isLoggedIn) return;
    if (projects.length === 0) {
      setIsInitialDataLoading(true);
    }
    const timer = setTimeout(async () => {
      try {
        await fetchProjects();
      } catch (e) {
        console.error("Error fetching projects during initial load:", e);
      } finally {
        setIsInitialDataLoading(false);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [currentUser?.uid, userRole, isLoggedIn]);

  const fetchMasterData = async () => {
    if (!getAuthToken()) return;
    try {
      const data = await fetchMasterDataAll();
      if (data.status === "success") {
        const result = data.data as MasterData[];
        const uniqueData = Array.from(
          new Map(result.map((m) => [`${m.type}-${m.label}`, m])).values()
        );
        setMasterData(uniqueData);

        if (uniqueData.length > 0) {
          const statuses = uniqueData.filter((d) => d.type === "status");
          const priorities = uniqueData.filter((d) => d.type === "priority");
          if (statuses.length > 0 && !newTaskStatus) {
            setNewTaskStatus(statuses[0].label);
          }
          if (priorities.length > 0 && !newTaskPriority) {
            setNewTaskPriority(priorities[0].label);
          }
        }
      }
    } catch (error: any) {
      const msg = error?.message || String(error);
      if (isNetworkOrAuthError(error)) {
        console.warn("fetchMasterData: Sesi pengguna berakhir atau jaringan tidak tersedia.");
      } else {
        console.error("fetchMasterData error", error);
      }
    }
  };

  useEffect(() => {
    if (!isLoggedIn) return;
    const timer = setTimeout(() => {
      fetchMasterData();
    }, 300);
    return () => clearTimeout(timer);
  }, [currentUser?.uid, isLoggedIn]);

  const fetchTasks = async (opts?: {
    page?: number;
    limit?: number;
    search?: string;
    rootsOnly?: boolean;
    filters?: IssueListFilterPayload;
    /** #688 — default ikut status global; panggilan eksplisit boleh menimpa. */
    mineOnly?: boolean;
  }) => {
    const proyekSaatBerangkat = selectedProject?.id;
    if (!getAuthToken()) return;
    if (!selectedProject) {
      setTasks([]);
      return;
    }
    const isAdmin = hasPermission(
      effectiveRole,
      "configuration",
      "update",
      false,
      currentUserProfile?.permissions
    );
    const effectiveUserId = currentUser?.uid || user?.uid;

    const useIssueListPage =
      opts?.rootsOnly === true || (currentView === "list" && opts?.rootsOnly !== false);

    const penanda = ++nomorMuatDaftarIsu.current;
    setMuatDaftarIsu("memuat");

    try {
      const data = await fetchTasksApi(
        selectedProject.id,
        useIssueListPage
          ? {
              page: opts?.page ?? issueListPage,
              limit: opts?.limit ?? ISSUE_LIST_PAGE_SIZE,
              search: opts?.search ?? issueListSearch,
              filters: opts?.filters ?? issueListFilters,
              rootsOnly: true,
              // #688 — halaman dan jumlahnya dihitung server, jadi "mine" harus
              // ikut ke query; menyaring di klien akan meninggalkan total yang
              // masih milik semua orang.
              mineOnly: opts?.mineOnly ?? lingkupTugas === "mine",
            }
          : undefined
      );
      if (penanda !== nomorMuatDaftarIsu.current || !masihProyekSama(proyekSaatBerangkat)) return;
      if (data.status !== "success") {
        // Sebelum #689 respons non-success dibuang diam-diam: layar tetap
        // menampilkan baris dari respons sebelumnya seolah-olah itu data baru.
        setMuatDaftarIsu("galat");
        return;
      }
      const allTasks = data.data as Task[];
      const uniqueAllTasks = Array.from(
        new Map((allTasks || []).filter((t) => t && t.id).map((t) => [t.id, t])).values()
      );

      if (!useIssueListPage) {
        setAllProjectTasksForStats(uniqueAllTasks);
        setIssueListMeta(null);
      } else if (data.meta) {
        setIssueListMeta(data.meta);
      }

      setMuatDaftarIsu("diam");
      setTasks(uniqueAllTasks);
    } catch (e: any) {
      if (penanda === nomorMuatDaftarIsu.current) setMuatDaftarIsu("galat");
      const errorMsg = e?.message || String(e);
      if (isNetworkOrAuthError(e)) {
        console.warn("fetchTasks: Server is temporarily unavailable or connection is offline.");
      } else {
        console.error("fetchTasks error:", e);
      }
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      if (currentView === "list") {
        fetchTasks({
          rootsOnly: true,
          page: issueListPage,
          limit: ISSUE_LIST_PAGE_SIZE,
          search: issueListSearch,
          filters: issueListFilters,
        });
      } else {
        fetchTasks({ rootsOnly: false });
      }
    }, 300);
    return () => {
      clearTimeout(timer);
      nomorMuatDaftarIsu.current += 1;
    };
  }, [
    selectedProject?.id,
    userRole,
    currentUser?.uid,
    currentView,
    issueListPage,
    issueListSearch,
    issueListFilters,
    lingkupTugas,
  ]);

  /**
   * #688 — pindah ke "My Tasks" dari halaman 4 tidak boleh mendarat di halaman 4
   * hasil yang tersaring: di Jira dan Linear, mengganti filter besar selalu
   * mengembalikan pengguna ke halaman pertama. Tanpa ini pengguna melihat layar
   * kosong dan menyangka tidak ada tugas, padahal ada di halaman 1.
   */
  useEffect(() => {
    setIssueListPage(1);
  }, [lingkupTugas]);

  const realTimeRefs = useRef<any>({});
  const taskDataRefreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activityLogsRefreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const scheduleTaskDataRefresh = useCallback(() => {
    if (shouldSuppressTaskDataRefresh()) {
      return;
    }
    if (taskDataRefreshTimerRef.current) {
      clearTimeout(taskDataRefreshTimerRef.current);
    }
    taskDataRefreshTimerRef.current = setTimeout(() => {
      taskDataRefreshTimerRef.current = null;
      const refs = realTimeRefs.current;
      if (refs.selectedProject) {
        refs.fetchTasks();
        refs.fetchSprints();
        refs.fetchActivityLogs();
      }
    }, 400);
  }, []);

  const scheduleActivityLogsRefresh = useCallback(() => {
    if (activityLogsRefreshTimerRef.current) {
      clearTimeout(activityLogsRefreshTimerRef.current);
    }
    activityLogsRefreshTimerRef.current = setTimeout(() => {
      activityLogsRefreshTimerRef.current = null;
      const refs = realTimeRefs.current;
      if (refs.selectedProject) {
        refs.fetchActivityLogs();
      }
    }, 400);
  }, []);

  const projectsRefreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const usersRefreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // #516 — daftar proyek dan daftar pengguna dulunya ditarik ulang SETIAP event
  // realtime, tanpa penggabungan: N rekan kerja yang mengubah apa pun berarti
  // N permintaan penuh. Polanya disamakan dengan scheduleTaskDataRefresh.
  const scheduleProjectsRefresh = useCallback(() => {
    if (projectsRefreshTimerRef.current) clearTimeout(projectsRefreshTimerRef.current);
    projectsRefreshTimerRef.current = setTimeout(() => {
      projectsRefreshTimerRef.current = null;
      realTimeRefs.current.fetchProjects();
    }, 400);
  }, []);

  const scheduleUsersRefresh = useCallback(() => {
    if (usersRefreshTimerRef.current) clearTimeout(usersRefreshTimerRef.current);
    usersRefreshTimerRef.current = setTimeout(() => {
      usersRefreshTimerRef.current = null;
      if (shouldSuppressUsersRefresh()) return;
      realTimeRefs.current.fetchAllUsers();
    }, 400);
  }, []);

  useEffect(() => {
    realTimeRefs.current = {
      fetchProjects,
      fetchAllUsers,
      fetchMasterData,
      fetchTasks,
      fetchSprints,
      fetchActivityLogs,
      fetchComments,
      fetchNotifications,
      scheduleTaskDataRefresh,
      scheduleActivityLogsRefresh,
      scheduleProjectsRefresh,
      scheduleUsersRefresh,
      setTasks,
      selectedProject,
      currentUser,
    };
  });

  useEffect(() => {
    // #50 — server kini mewajibkan token pada handshake Socket.IO.
    //
    // Efek ini DULU berdependensi `[]`, artinya socket dibuat sekali saat
    // aplikasi mount — yaitu di layar login, saat token belum ada — dan tidak
    // pernah dibuat ulang setelah login berhasil. Dengan gerbang autentikasi di
    // server, dependensi kosong itu akan mematikan seluruh realtime bagi
    // pengguna sah. Karena itu efek ini sekarang bergantung pada token dan
    // dijalankan ulang begitu token berubah (login, force-logout, keluar).
    const jwtToken = getAuthToken();

    // Tanpa token, jangan menyambung sama sekali. Menyambung lalu ditolak hanya
    // menghasilkan percobaan ulang dan kebisingan di console layar login.
    if (!jwtToken) {
      setSocketConnected(false);
      return;
    }

    // Vercel friendly socket config
    let socket: any;
    try {
      socket = io({
        auth: { token: jwtToken },
        reconnectionAttempts: 3,
        timeout: 5000,
        transports: ["polling", "websocket"],
      });

      // Safe handlers to prevent unhandled rejections
      socket.on("error", (err: any) => {
        console.warn("[SOCKET ERROR] Safe socket error caught internally:", err);
      });
      socket.on("connect_error", (err: any) => {
        console.warn("[SOCKET ERROR] Safe socket connect_error caught internally:", err);
      });

      socket.onerror = (err: any) => {
        console.warn("[SOCKET ERROR] Native-like socket onerror caught internally:", err);
      };
      socket.onclose = () => {};

      if (socket.io) {
        socket.io.on("error", (err: any) => {
          console.warn("[SOCKET IO ERROR] Engine.io error suppressed:", err);
        });
      }
      if (socket.io && socket.io.engine) {
        socket.io.engine.on("error", (err: any) => {
          console.warn("[SOCKET ENGINE ERROR] Engine error suppressed:", err);
        });
        socket.io.engine.onerror = (err: any) => {
          console.warn("[SOCKET ENGINE ERROR] Engine onerror suppressed:", err);
        };
        socket.io.engine.onclose = () => {};
      }
    } catch (err) {
      console.error("[SOCKET FATAL] Failed to initialize socket safely:", err);
      return;
    }

    setSocket(socket);

    socket.on("FORCE_LOGOUT_EVENT", async (data: any) => {
      if (data.browserSessionId === BROWSER_SESSION_ID) {
        return;
      }
      const storedUser = safeLocalStorage.getItem("sessionUser");
      let activeUser = currentUser;
      if (!activeUser && storedUser) {
        try {
          activeUser = JSON.parse(storedUser);
        } catch (e) {
          activeUser = null;
        }
      }
      const currentUserId = activeUser?.id || activeUser?.uid;
      const currentToken = getAuthToken();

      if (!currentUserId || currentUserId.toString() !== data.userId || !currentToken) {
        return;
      }

      // #51 — server tidak lagi mengirim token sesi baru; ia mengirim SIDIK
      // JARI-nya. Yang perlu dijawab di sini cuma satu: apakah sesi baru itu
      // aku sendiri? Kalau ya, jangan keluarkan diri sendiri.
      //
      // Bila sidik jari tak bisa dihitung (crypto.subtle tidak tersedia, atau
      // server versi lama tidak mengirimkannya), pilihannya jatuh ke TIDAK
      // mengeluarkan pengguna. Gagal dengan membiarkan orang tetap bekerja jauh
      // lebih baik daripada gagal dengan melempar semua orang ke layar login.
      let sidikTokenSaya: string | null = null;
      try {
        if (globalThis.crypto?.subtle) {
          const bytes = new TextEncoder().encode(currentToken);
          const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
          sidikTokenSaya = Array.from(new Uint8Array(digest))
            .map((b) => b.toString(16).padStart(2, "0"))
            .join("");
        }
      } catch {
        sidikTokenSaya = null;
      }

      if (!data.sidikTokenBaru || !sidikTokenSaya) {
        return;
      }

      if (sidikTokenSaya !== data.sidikTokenBaru) {
        toast.error(t("toast.sessionEndedElsewhere"));
        handleLogout(true);
      }
    });

    socket.on("connect", () => {
      setSocketConnected(true);
    });

    socket.on("connect_error", (err: any) => {
      // Suppress loud socket errors to avoid Vercel console spam
      setSocketConnected(false);
    });

    socket.on("disconnect", () => {
      setSocketConnected(false);
    });

    socket.on("project_updated", (event: any) => {
      const refs = realTimeRefs.current;
      if (event && event.projectId === refs.selectedProject?.id) {
        refs.scheduleTaskDataRefresh?.();
      }
    });

    socket.on("task_updated", (event: any) => {
      const refs = realTimeRefs.current;
      if (!event || event.projectId !== refs.selectedProject?.id) return;
      const { taskId, changes } = event;
      if (taskId && changes && typeof refs.setTasks === "function") {
        refs.setTasks((prev: Task[]) =>
          prev.map((t) => (t.id === taskId ? { ...t, ...changes } : t))
        );
        return;
      }
      refs.scheduleTaskDataRefresh?.();
    });

    socket.on("data_changed", (event: any) => {
      const path = event.path || "";
      const refs = realTimeRefs.current;

      // #322 — abaikan event proyek lain (server kini mengirim projectId bila ada)
      if (
        event?.projectId &&
        refs.selectedProject?.id &&
        event.projectId !== refs.selectedProject.id
      ) {
        return;
      }

      if (path.includes("/tasks") || path.includes("/sprint-tasks")) {
        if (refs.selectedProject) {
          refs.scheduleTaskDataRefresh?.();
        }
      }
      if (path.includes("/activity")) {
        if (refs.selectedProject) refs.scheduleActivityLogsRefresh?.();
      }
      if (path.includes("/comments")) {
        if (refs.selectedProject) {
          refs.fetchComments();
          refs.scheduleActivityLogsRefresh?.();
        }
      }
      if (path.includes("/projects") && !path.includes("/tasks") && !path.includes("/sprints")) {
        refs.scheduleProjectsRefresh?.();
      }
      if (path.includes("/users") || path.includes("/project-members")) {
        refs.scheduleUsersRefresh?.();
      }
      if (path.includes("/sprints")) {
        if (refs.selectedProject && !shouldSuppressSprintDataRefresh()) {
          refs.fetchSprints();
          refs.scheduleActivityLogsRefresh?.();
        }
      }
      if (path.includes("/master-data")) {
        // Debounce master data fetch
        if (!refs.masterDataDebounceTimer) {
          refs.masterDataDebounceTimer = setTimeout(() => {
            refs.fetchMasterData();
            refs.masterDataDebounceTimer = null;
          }, 1000);
        }
      }
      if (path.includes("/notifications")) {
        // Debounce notifications fetch
        if (!refs.notificationsDebounceTimer) {
          refs.notificationsDebounceTimer = setTimeout(() => {
            refs.fetchNotifications();
            refs.notificationsDebounceTimer = null;
          }, 1000);
        }
      }
      if (path.includes("/db-query")) {
        // A raw query might have modified anything. Safest is to refresh all.
        refs.scheduleProjectsRefresh?.();
        refs.scheduleUsersRefresh?.();

        // Debounce master data
        if (!refs.masterDataDebounceTimer) {
          refs.masterDataDebounceTimer = setTimeout(() => {
            refs.fetchMasterData();
            refs.masterDataDebounceTimer = null;
          }, 1000);
        }

        if (refs.selectedProject) {
          refs.scheduleTaskDataRefresh?.();
          refs.fetchComments();
        }

        // Debounce notifications
        if (!refs.notificationsDebounceTimer) {
          refs.notificationsDebounceTimer = setTimeout(() => {
            refs.fetchNotifications();
            refs.notificationsDebounceTimer = null;
          }, 1000);
        }
      }
    });

    socket.on("user_avatar_updated", (event: any) => {
      const refs = realTimeRefs.current;
      if (refs && typeof refs.fetchAllUsers === "function") {
        refs.fetchAllUsers();
      }
      if (event && event.userId) {
        if (
          refs &&
          refs.currentUser &&
          (refs.currentUser.id === event.userId || refs.currentUser.uid === event.userId)
        ) {
          const updated = {
            ...refs.currentUser,
            photoURL: event.avatar_url || event.photoURL,
            avatar_url: event.avatar_url || event.photoURL,
            avatarUrl: event.avatar_url || event.photoURL,
          };
          setCurrentUser(updated);
          setCurrentUserProfile(updated);
          safeLocalStorage.setItem("sessionUser", JSON.stringify(updated));
        }
      }
    });

    socket.on("user_cover_updated", (event: any) => {
      const refs = realTimeRefs.current;
      if (refs && typeof refs.fetchAllUsers === "function") {
        refs.fetchAllUsers();
      }
      if (event && event.userId) {
        if (
          refs &&
          refs.currentUser &&
          (refs.currentUser.id === event.userId || refs.currentUser.uid === event.userId)
        ) {
          const updated = {
            ...refs.currentUser,
            coverUrl: event.cover_url,
          };
          setCurrentUser(updated);
          setCurrentUserProfile(updated);
          safeLocalStorage.setItem("sessionUser", JSON.stringify(updated));
        }
      }
    });

    socket.on("PRESENCE_UPDATE", (users: any[]) => {
      // Deprecated in favor of global presence_sync
    });

    return () => {
      if (socket) {
        socket.disconnect();
      }
    };
    // Bergantung pada identitas pengguna, bukan pada token mentah: nilai token
    // tidak disimpan di state React, jadi perubahannya tidak memicu render.
    // `currentUser?.id` berubah tepat pada dua peristiwa yang penting di sini —
    // login berhasil dan keluar — dan pada saat itulah socket perlu dibuat ulang
    // membawa token yang baru.
  }, [currentUser?.id]);

  // Serverless Heartbeat Fallback
  useEffect(() => {
    if (!currentUser) return;
    if (!socketConnected) {
      sendHeartbeat().catch(() => {});
    }
  }, [socketConnected, currentUser]);

  useEffect(() => {
    if (!socket || !selectedProject || !currentUser) return;

    // Join Project Room for real-time presence (v1.3)
    socket.emit("join_project", {
      projectId: selectedProject.id,
      user: currentUser,
    });

    return () => {
      socket.emit("leave_project", {
        projectId: selectedProject.id,
        userId: currentUser.uid || currentUser.id,
      });
    };
  }, [socket, selectedProject?.id, currentUser?.id]);

  useEffect(() => {
    let isMounted = true;

    const fetchMembers = async () => {
      if (!isLoggedIn || !getAuthToken()) return;
      try {
        const data = await fetchUsers();
        if (data.status === "success") {
          const allUsersList = data.data || [];
          if (
            selectedProject &&
            Array.isArray(selectedProject.members) &&
            selectedProject.members.length > 0
          ) {
            const m = allUsersList.filter(
              (u: any) =>
                selectedProject.members.includes(u.uid) || selectedProject.members.includes(u.id)
            );
            if (isMounted) setProjectMembers(m.length > 0 ? m : allUsersList);
          } else {
            if (isMounted) setProjectMembers(allUsersList);
          }
        }
      } catch (error: any) {
        const msg = error?.message || String(error);
        if (isNetworkOrAuthError(error)) {
          console.warn("fetchMembers: Sesi pengguna berakhir atau jaringan tidak tersedia.");
        } else {
          console.error("fetchMembers error:", error);
        }
      }
    };
    fetchMembers();
    return () => {
      isMounted = false;
    };
  }, [selectedProject?.members?.join(","), selectedProject?.id, isLoggedIn]);

  const fetchSprints = async () => {
    const proyekSaatBerangkat = selectedProject?.id;
    if (!getAuthToken()) return;
    if (!selectedProject) {
      setSprints([]);
      return;
    }

    try {
      const data = await fetchSprintsApi(selectedProject.id);
      if (data.status === "success") {
        if (!masihProyekSama(proyekSaatBerangkat)) return;
        setSprints(data.data as Sprint[]);
      }
    } catch (e: any) {
      const msg = e?.message || String(e);
      if (msg.includes("429") || msg.includes("Server error: 429")) {
        console.warn(
          "fetchSprints: Terlalu banyak permintaan (429). Mencoba lagi dalam 5 detik..."
        );
        setTimeout(fetchSprints, 5000);
        return;
      }
      if (isNetworkOrAuthError(e)) {
        console.warn("fetchSprints: Sesi pengguna berakhir atau jaringan tidak tersedia.");
      } else {
        console.error("fetchSprints error:", e);
      }
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchSprints();
    }, 300);
    return () => clearTimeout(timer);
  }, [selectedProject?.id]);

  useEffect(() => {
    if (newProjectName && !newProjectKey) {
      const suggestedKey = newProjectName
        .split(" ")
        .filter((word) => word.length > 0)
        .map((word) => word[0])
        .filter((char) => char && char.match(/[a-zA-Z]/))
        .join("")
        .toUpperCase()
        .slice(0, 5);
      if (suggestedKey) {
        setNewProjectKey(suggestedKey);
      }
    }
  }, [newProjectName]);

  const fetchComments = async () => {
    const proyekSaatBerangkat = selectedProject?.id;
    if (!getAuthToken()) return;
    if (!selectedProject || !selectedTaskForDetail) {
      setComments([]);
      return;
    }
    try {
      const data = await fetchTaskComments(selectedProject.id, selectedTaskForDetail.id);
      if (data.status === "success") {
        if (!masihProyekSama(proyekSaatBerangkat)) return;
        setComments(data.data as Comment[]);
      }
    } catch (error: any) {
      const msg = error?.message || String(error);
      if (isNetworkOrAuthError(error)) {
        console.warn("fetchComments: Sesi pengguna berakhir atau jaringan tidak tersedia.");
      } else {
        console.error("fetchComments error:", error);
      }
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchComments();
    }, 300);
    return () => clearTimeout(timer);
  }, [selectedProject?.id, selectedTaskForDetail?.id]);

  const fetchActivityLogs = async () => {
    const proyekSaatBerangkat = selectedProject?.id;
    if (!getAuthToken()) return;
    if (!selectedProject) {
      setActivityLogs([]);
      return;
    }
    try {
      const data = await fetchActivity(selectedProject.id);
      if (data.status === "success") {
        if (!masihProyekSama(proyekSaatBerangkat)) return;
        setActivityLogs(data.data as ActivityLog[]);
      }
    } catch (error: any) {
      const msg = error?.message || String(error);
      if (msg.includes("429") || msg.includes("Server error: 429")) {
        console.warn(
          "fetchActivityLogs: Terlalu banyak permintaan (429). Mencoba lagi dalam 5 detik..."
        );
        setTimeout(fetchActivityLogs, 5000);
        return;
      }
      if (isNetworkOrAuthError(error)) {
        console.warn("fetchActivityLogs: Sesi pengguna berakhir atau jaringan tidak tersedia.");
      } else {
        console.error("fetchActivityLogs error:", error);
      }
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchActivityLogs();
    }, 300);
    return () => clearTimeout(timer);
  }, [selectedProject?.id]);

  const handleSyncAll = async () => {
    setIsSyncing(true);
    toast.info(t("toast.syncStarting"));
    try {
      await Promise.all([fetchProjects(), fetchMasterData(), fetchAllUsers()]);
      if (selectedProject) {
        await Promise.all([fetchTasks(), fetchSprints(), fetchActivityLogs()]);
      }
      setLastSyncedTime(new Date().toLocaleTimeString());
      setCacheStats(CacheManager.getStats());
      toast.success(t("toast.syncDone"));
    } catch (e: any) {
      toast.error(t("toast.syncFailed") + (e?.message || e));
    } finally {
      setIsSyncing(false);
    }
  };

  useEffect(() => {
    // Initialize modal states when modals open
    if (isNewSprintModalOpen && !newSprintName) {
      setNewSprintName(`Fase ${sprints.length + 1}`);
    }
  }, [isNewSprintModalOpen, sprints.length]);

  const handleCreateSprint = async () => {
    if (!selectedProject) return;
    const finalSprintName = newSprintName.trim() || `Fase ${sprints.length + 1}`;

    if (newSprintStartDate && newSprintEndDate) {
      if (new Date(newSprintStartDate) > new Date(newSprintEndDate)) {
        setConfirmAction({
          isOpen: true,
          title: t("appShell.dateValidation"),
          message:
            "Tanggal selesari target fase tidak boleh sebelum tanggal mulai target fase (tidak bisa backdate).",
          onConfirm: () => {},
          isAlert: true,
        });
        return;
      }
    }

    const tempId = `temp-sprint-${crypto.randomUUID()}`;
    const backlogIds = Array.from(selectedSprintBacklog as Set<string>);
    const placeholder: Sprint = {
      id: tempId,
      projectId: selectedProject.id,
      name: finalSprintName,
      goal: newSprintGoal,
      startDate: newSprintStartDate || null,
      endDate: newSprintEndDate || null,
      status: "planned",
      createdAt: new Date().toISOString(),
    };

    suppressSprintDataRefresh(8000);
    suppressTaskDataRefresh(8000);
    setSprints((prev) => [placeholder, ...prev.filter((s) => s.id !== tempId)]);
    resetNewSprintForm();
    setSelectedSprintBacklog(new Set());
    setIsNewSprintModalOpen(false);
    // #689 — placeholder sudah tampil di layar, jadi "berhasil" TIDAK boleh
    // dibunyikan di sini: sebelumnya toast sukses jalan sebelum `createSprint`
    // dan kegagalan hanya menjadi snap-back + toast error di atas kata
    // "berhasil" yang sudah dibaca pengguna.
    const toastDibuat = toast.loading(t("toast.sprintCreated"));

    try {
      const data = await createSprint(selectedProject.id, {
        name: finalSprintName,
        goal: newSprintGoal,
        startDate: newSprintStartDate,
        endDate: newSprintEndDate,
        status: "planned",
      });

      const sprintId = data.data.id;
      setSprints((prev) => prev.map((s) => (s.id === tempId ? { ...data.data, id: sprintId } : s)));
      toast.success(t("toast.sprintCreated"), { id: toastDibuat });

      if (backlogIds.length > 0) {
        // #689 — penugasan backlog ke fase baru dulu DITITIPKAN (void Promise)
        // dan kegagalannya hanya masuk console, lalu SEMUA id dipasang lokal.
        // Hasilnya: kartu yang ditolak server tetap tampil berada di fase baru
        // sampai refresh berikutnya memulangkannya ke backlog.
        const hasil = await Promise.allSettled(
          backlogIds.map((taskId) => updateTask(selectedProject.id, taskId, { sprintId }))
        );
        const masuk = backlogIds.filter((_, i) => hasil[i].status === "fulfilled");
        const gagal = backlogIds.length - masuk.length;

        if (masuk.length > 0) {
          setTasks((prevTasks) =>
            prevTasks.map((task) => (masuk.includes(task.id) ? { ...task, sprintId } : task))
          );
        }
        if (gagal > 0) {
          toast.error(t("toast.sprintBacklogPartial", { count: gagal }));
        }
      }
    } catch (e: any) {
      setSprints((prev) => prev.filter((s) => s.id !== tempId));
      console.error(e);
      toast.error(e.message || "Failed to create sprint", { id: toastDibuat });
    }
  };

  const handleUpdateSprint = async () => {
    if (!selectedProject || !editingSprint) return;

    if (editingSprint.startDate && editingSprint.endDate) {
      if (ensureDate(editingSprint.startDate) > ensureDate(editingSprint.endDate)) {
        setConfirmAction({
          isOpen: true,
          title: t("appShell.dateValidation"),
          message:
            "Tanggal selesai target fase tidak boleh sebelum tanggal mulai target fase (tidak bisa backdate).",
          onConfirm: () => {},
          isAlert: true,
        });
        return;
      }
    }

    try {
      const sprintSnapshot = editingSprint;
      suppressSprintDataRefresh(8000);
      setSprints((prev) =>
        prev.map((s) => (s.id === sprintSnapshot.id ? { ...s, ...sprintSnapshot } : s))
      );
      setIsEditSprintModalOpen(false);

      const data = await updateSprint(selectedProject.id, sprintSnapshot.id, {
        name: sprintSnapshot.name,
        goal: sprintSnapshot.goal,
        startDate: sprintSnapshot.startDate,
        endDate: sprintSnapshot.endDate,
        status: sprintSnapshot.status,
      });
      if (data.status !== "success") throw new Error(data.message);
      // #689 — sukses diumumkan sesudah server mengiyakan, bukan sebelumnya.
      toast.success(t("toast.sprintUpdated"));
    } catch (e: any) {
      fetchSprints();
      console.error(e);
      toast.error(t("toast.sprintUpdateFailed") + (e.message || e));
    }
  };

  const handleStartSprint = async (sprintId: string) => {
    if (!selectedProject) return;
    if (
      !hasPermission(
        userRoleForProject,
        "planning",
        "update",
        false,
        currentUserProfile?.permissions
      )
    ) {
      toast.error(t("toast.noPermStartSprint"));
      return;
    }

    suppressSprintDataRefresh(8000);
    // #462 — satu aktif: turunkan yang lain di UI lebih dulu
    setSprints((prev) =>
      prev.map((s) => {
        if (s.id === sprintId) return { ...s, status: "active" as const };
        if (
          ["active", "in_progress", "ongoing", "in progress"].includes(
            String(s.status || "").toLowerCase()
          )
        ) {
          return { ...s, status: "planned" as const };
        }
        return s;
      })
    );
    // #689 — "Fase berhasil dimulai" dulu dibunyikan SEBELUM `updateSprint`
    // sama sekali jalan; kalau server menolak, pengguna sudah membaca sukses dan
    // hanya melihat papan snap-back. Sukses sekarang menyusul konfirmasi.
    try {
      const data = await updateSprint(selectedProject.id, sprintId, { status: "active" });
      if (data.status !== "success") throw new Error(data.message || "Failed");
      toast.success(t("toast.sprintStarted"));
    } catch (e: any) {
      fetchSprints();
      console.error(e);
      toast.error(e.message || "Failed to start sprint");
    }
  };

  const handleCompleteSprint = async (sprintId: string) => {
    if (!selectedProject) return;
    if (
      !hasPermission(
        userRoleForProject,
        "planning",
        "update",
        false,
        currentUserProfile?.permissions
      )
    ) {
      toast.error(t("toast.noPermCompleteSprint"));
      return;
    }

    const sprintToComplete = sprints.find((s) => s.id === sprintId);
    if (!sprintToComplete) return;

    const nextSprint =
      sprints
        .filter(
          (s) =>
            s.id !== sprintId && (s.status === "planned" || s.status === "active") && s.startDate
        )
        .sort((a, b) => String(a.startDate).localeCompare(String(b.startDate)))[0] ||
      sprints.find((s) => s.id !== sprintId && (s.status === "planned" || s.status === "active")) ||
      null;

    const pilihan = await confirmCompleteSprintAlert(
      t("alerts.completeSprintTitle"),
      t("alerts.completeSprintText", { name: sprintToComplete.name }),
      nextSprint ? { id: nextSprint.id, name: nextSprint.name } : null
    );

    if (!pilihan) return;

    const sprintTasks = tasks.filter((t) => t.sprintId === sprintId);
    const undoneTasks = sprintTasks.filter((t) => !statusSelesai(t.status, masterData));

    const targetSprintId =
      pilihan === "backlog" ? null : pilihan === "next" && nextSprint ? nextSprint.id : undefined;

    suppressSprintDataRefresh(8000);
    suppressTaskDataRefresh(8000);
    setSprints((prev) =>
      prev.map((s) => (s.id === sprintId ? { ...s, status: "completed" as const } : s))
    );
    if (undoneTasks.length > 0 && targetSprintId !== undefined) {
      setTasks((prev) =>
        prev.map((t) =>
          t.sprintId === sprintId && !statusSelesai(t.status, masterData)
            ? { ...t, sprintId: targetSprintId }
            : t
        )
      );
    }
    const loadingToast = toast.loading(t("toast.completingSprint"));

    try {
      if (undoneTasks.length > 0 && targetSprintId !== undefined) {
        const promises = undoneTasks.map((t) =>
          updateTask(selectedProject.id, t.id, {
            sprintId: targetSprintId,
            unlockScope: true,
          })
        );
        await Promise.all(promises);
      }

      const data = await updateSprint(selectedProject.id, sprintId, { status: "completed" });

      if (data.status !== "success") throw new Error(data.message || "Failed");

      // #689 — pesan "berhasil diselesaikan" dulu dibunyikan SEBELUM loading ini
      // dan sebelum satu panggilan network pun jalan. Sekarang ia menyusul
      // konfirmasi server dan memakai kembali toast loading yang sama, jadi
      // pengguna hanya punya satu kartu status yang berubah isi.
      toast.success(t("alerts.sprintCompleted", { name: sprintToComplete.name }), {
        id: loadingToast,
      });
      void logActivity("sprint_completed", `Fase ${sprintToComplete.name} telah diselesaikan.`);
    } catch (e: any) {
      fetchSprints();
      fetchTasks();
      console.error(e);
      toast.error(e.message || "Gagal menyelesaikan fase", { id: loadingToast });
    } finally {
      toast.dismiss(loadingToast);
    }
  };

  const handleDeleteSprint = async (sprintId: string) => {
    if (!selectedProject) return;

    // Check if there are tasks in this sprint
    const sprintTasks = tasks.filter((t) => t.sprintId === sprintId);

    const isConfirmed = await confirmDeleteAlert(
      t("alerts.deleteSprintTitle"),
      t("alerts.deleteSprintText", {
        extra:
          sprintTasks.length > 0
            ? t("alerts.deleteSprintExtra", { count: sprintTasks.length })
            : "",
      })
    );

    if (!isConfirmed) return;

    suppressSprintDataRefresh(8000);
    suppressTaskDataRefresh(8000);
    setSprints((prev) => prev.filter((s) => s.id !== sprintId));
    setTasks((prev) => prev.map((t) => (t.sprintId === sprintId ? { ...t, sprintId: null } : t)));
    toast.success(t("alerts.sprintDeleted"));

    const loadingToast = toast.loading(t("toast.deletingSprint"));

    try {
      const promises = sprintTasks.map((t) =>
        updateTask(selectedProject.id, t.id, { sprintId: null, unlockScope: true })
      );
      await Promise.all(promises);
      await deleteSprint(selectedProject.id, sprintId);
    } catch (e: any) {
      fetchSprints();
      fetchTasks();
      console.error(e);
      toast.error(e.message || "Gagal menghapus fase");
    } finally {
      toast.dismiss(loadingToast);
    }
  };

  const moveTaskToSprint = async (taskId: string, sprintId: string | null) => {
    if (!selectedProject) return;

    const task = tasks.find((t) => t.id === taskId);
    if (task) {
      const isUserMatch = (fieldVal: string | null | undefined) => {
        if (!fieldVal) return false;
        const f = fieldVal.toLowerCase().trim();
        const options = [
          currentUser?.uid,
          currentUser?.id,
          currentUser?.username,
          currentUserProfile?.uid,
          currentUserProfile?.id,
          currentUserProfile?.username,
          user?.uid,
          user?.id,
          user?.username,
        ]
          .filter(Boolean)
          .map((s: string) => s.toLowerCase().trim());
        return options.includes(f);
      };

      const parentTask = task.parentId ? tasks.find((t) => t.id === task.parentId) : null;
      const isParentReporter = parentTask && isUserMatch(parentTask.reporterId);

      const isDirectReporter = isUserMatch(task.reporterId);
      const isAdmin = ["admin", "manager", "owner"].includes(userRoleForProject);

      const isAuthorizedSprint = isDirectReporter || isParentReporter || isAdmin;

      if (!isAuthorizedSprint) {
        toast.error(t("toast.noPermMoveTask"));
        return;
      }

      // #461 — cek lingkup di klien (server tetap berwenang)
      const fromSprint = task.sprintId ? sprints.find((s) => s.id === task.sprintId) : null;
      const toSprint = sprintId ? sprints.find((s) => s.id === sprintId) : null;
      if (
        (fromSprint && adalahLingkupTerkunci(fromSprint.status)) ||
        (toSprint && adalahLingkupTerkunci(toSprint.status))
      ) {
        toast.error(t("toast.sprintScopeLocked"));
        return;
      }

      if (sprintId) {
        const targetSprint = sprints.find((s) => s.id === sprintId);
        if (targetSprint && targetSprint.startDate && targetSprint.endDate) {
          const sprintStart = ensureDate(targetSprint.startDate);
          const sprintEnd = ensureDate(targetSprint.endDate);

          if (task.startDate || task.endDate || task.dueDate) {
            const tStart = task.startDate ? ensureDate(task.startDate) : null;
            const tEnd = task.endDate
              ? ensureDate(task.endDate)
              : task.dueDate
                ? ensureDate(task.dueDate)
                : null;

            // Set boundaries for sprint times (start of day, end of day)
            sprintStart.setHours(0, 0, 0, 0);
            sprintEnd.setHours(23, 59, 59, 999);

            if (tStart && tEnd) {
              if (tStart < sprintStart || tEnd > sprintEnd) {
                setConfirmAction({
                  isOpen: true,
                  title: t("appShell.dateValidation"),
                  message: `Tanggal task (${format(tStart, "dd MMM")} - ${format(tEnd, "dd MMM")}) di luar periode fase ini (${format(sprintStart, "dd MMM")} - ${format(sprintEnd, "dd MMM")}).`,
                  onConfirm: () => {},
                  isAlert: true,
                });
                return;
              }
            } else if (tStart) {
              if (tStart < sprintStart || tStart > sprintEnd) {
                setConfirmAction({
                  isOpen: true,
                  title: t("appShell.dateValidation"),
                  message: `Waktu mulai task (${format(tStart, "dd MMM")}) di luar periode fase ini (${format(sprintStart, "dd MMM")} - ${format(sprintEnd, "dd MMM")}).`,
                  onConfirm: () => {},
                  isAlert: true,
                });
                return;
              }
            } else if (tEnd) {
              if (tEnd < sprintStart || tEnd > sprintEnd) {
                setConfirmAction({
                  isOpen: true,
                  title: t("appShell.dateValidation"),
                  message: `Eksekusi task melebih timeline fase ini (${format(sprintStart, "dd MMM")} - ${format(sprintEnd, "dd MMM")}).`,
                  onConfirm: () => {},
                  isAlert: true,
                });
                return;
              }
            }
          }
        }
      }
    }

    try {
      const data = await updateTask(selectedProject.id, taskId, { sprintId });
      if (data.status !== "success") throw new Error(data.message);

      // Update local state immediately
      setTasks((prevTasks) => prevTasks.map((t) => (t.id === taskId ? { ...t, sprintId } : t)));
    } catch (e: any) {
      console.error(e);
      toast.error(e.message || "Failed to move task");
    }
  };

  const bulkMoveTasksToSprint = async (taskIds: string[], sprintId: string | null) => {
    if (!selectedProject) return;

    if (
      !hasPermission(
        userRoleForProject,
        "planning",
        "update",
        false,
        currentUserProfile?.permissions
      )
    ) {
      toast.error(t("toast.noPermAction"));
      return;
    }

    if (sprintId) {
      const targetSprint = sprints.find((s) => s.id === sprintId);
      if (targetSprint && targetSprint.startDate && targetSprint.endDate) {
        const sprintStart = ensureDate(targetSprint.startDate);
        const sprintEnd = ensureDate(targetSprint.endDate);
        sprintStart.setHours(0, 0, 0, 0);
        sprintEnd.setHours(23, 59, 59, 999);

        for (const taskId of taskIds) {
          const task = tasks.find((t) => t.id === taskId);
          if (task && (task.startDate || task.endDate || task.dueDate)) {
            const tStart = task.startDate ? ensureDate(task.startDate) : null;
            const tEnd = task.endDate
              ? ensureDate(task.endDate)
              : task.dueDate
                ? ensureDate(task.dueDate)
                : null;

            if (tStart && tEnd && (tStart < sprintStart || tEnd > sprintEnd)) {
              setConfirmAction({
                isOpen: true,
                title: t("appShell.dateValidation"),
                message: `Ada task yang melewati timeline fase ini (${format(sprintStart, "dd MMM")} - ${format(sprintEnd, "dd MMM")}).`,
                onConfirm: () => {},
                isAlert: true,
              });
              return;
            } else if (tStart && (tStart < sprintStart || tStart > sprintEnd)) {
              setConfirmAction({
                isOpen: true,
                title: t("appShell.dateValidation"),
                message: `Waktu mulai task di luar periode fase ini (${format(sprintStart, "dd MMM")} - ${format(sprintEnd, "dd MMM")}).`,
                onConfirm: () => {},
                isAlert: true,
              });
              return;
            } else if (tEnd && (tEnd < sprintStart || tEnd > sprintEnd)) {
              setConfirmAction({
                isOpen: true,
                title: t("appShell.dateValidation"),
                message: `Eksekusi task melebih timeline fase ini (${format(sprintStart, "dd MMM")} - ${format(sprintEnd, "dd MMM")}).`,
                onConfirm: () => {},
                isAlert: true,
              });
              return;
            }
          }
        }
      }
    }

    try {
      const promises = taskIds.map((taskId) =>
        updateTask(selectedProject.id, taskId, { sprintId })
      );
      await Promise.all(promises);
      setTasks((prev) => prev.map((t) => (taskIds.includes(t.id) ? { ...t, sprintId } : t)));
      toast.success(t("toast.tasksMoved", { count: taskIds.length }));
      setSelectedTaskIds(new Set());
    } catch (e: any) {
      console.error(e);
      toast.error(e.message || "Failed to move tasks");
    }
  };

  const handleCreateProject = async () => {
    const effectiveUserId = currentUser?.uid || user?.uid;
    if (!effectiveUserId || !newProjectName.trim() || !newProjectKey.trim()) {
      if (!effectiveUserId) toast.error(t("toast.sessionNotFound"));
      return;
    }
    try {
      const data = await createProject({
        name: newProjectName,
        projectKey: newProjectKey.toUpperCase(),
        description: newProjectDescription,
        ownerId: effectiveUserId,
        status: "Active",
      });

      if (data.status === "success") {
        resetNewProjectForm();
        setIsNewProjectModalOpen(false);
        toast.success(t("toast.projectCreated"));
        fetchProjects();
      }
    } catch (e: any) {
      console.error(e);
      toast.error(e.message || "Failed to create project");
    }
  };

  const handleCreateTask = async () => {
    const activeUid = currentUser?.uid || user?.uid;
    if (!selectedProject || !newTaskTitle.trim() || !activeUid) return;

    if (
      !hasPermission(
        userRoleForProject,
        "issueList",
        "create",
        false,
        currentUserProfile?.permissions
      )
    ) {
      toast.error(t("toast.noPermAddTask"));
      return;
    }

    if (newTaskParentId && (newTaskStartDate || newTaskEndDate)) {
      const parentEpic = tasks.find((t) => t.id === newTaskParentId);
      if (parentEpic && (parentEpic.startDate || parentEpic.endDate)) {
        const epicStart = parentEpic.startDate ? new Date(parentEpic.startDate).getTime() : null;
        const epicEnd = parentEpic.endDate ? new Date(parentEpic.endDate).getTime() : null;
        const taskStart = newTaskStartDate ? new Date(newTaskStartDate).getTime() : null;
        const taskEnd = newTaskEndDate ? new Date(newTaskEndDate).getTime() : null;

        if (epicStart && taskStart && taskStart < epicStart) {
          setConfirmAction({
            isOpen: true,
            title: t("appShell.epicTimelineLimit"),
            message:
              "Peringatan: Tanggal mulai task tidak boleh lebih awal dari rentang tanggal Epic induk.",
            onConfirm: () => {},
            isAlert: true,
          });
          return;
        }
        if (epicEnd && taskStart && taskStart > epicEnd) {
          setConfirmAction({
            isOpen: true,
            title: t("appShell.epicTimelineLimit"),
            message:
              "Peringatan: Tanggal mulai task tidak boleh melebihi rentang tanggal Epic induk.",
            onConfirm: () => {},
            isAlert: true,
          });
          return;
        }
        if (epicStart && taskEnd && taskEnd < epicStart) {
          setConfirmAction({
            isOpen: true,
            title: t("appShell.epicTimelineLimit"),
            message:
              "Peringatan: Tanggal selesai task tidak boleh lebih awal dari rentang tanggal Epic induk.",
            onConfirm: () => {},
            isAlert: true,
          });
          return;
        }
        if (epicEnd && taskEnd && taskEnd > epicEnd) {
          setConfirmAction({
            isOpen: true,
            title: t("appShell.epicTimelineLimit"),
            message:
              "Peringatan: Tanggal selesai task tidak boleh melebihi rentang tanggal Epic induk.",
            onConfirm: () => {},
            isAlert: true,
          });
          return;
        }
      }
    }

    if (newTaskStartDate && newTaskEndDate) {
      if (new Date(newTaskStartDate) > new Date(newTaskEndDate)) {
        setConfirmAction({
          isOpen: true,
          title: t("appShell.dateValidation"),
          message:
            "Tanggal selesai tugas tidak boleh sebelum tanggal mulai tugas (tidak bisa backdate).",
          onConfirm: () => {},
          isAlert: true,
        });
        return;
      }
    }

    const tempId = `temp-${crypto.randomUUID()}`;
    suppressTaskDataRefresh(8000);

    // #609 — yang disimpan ke database adalah `code` MasterData, bukan label
    // yang dilowerkan. Penerjemahnya `kunciJenisIsu`, fungsi yang SAMA dengan
    // yang dipakai jalur baca (#705/#730), supaya tulis dan baca tidak lagi
    // punya definisi sendiri-sendiri.
    const jenisKanonik = (kunciJenisIsu(masterData, newTaskType) || "task") as Task["type"];

    const payload = {
      title: newTaskTitle,
      description: newTaskDescription,
      acceptanceCriteria: newTaskAcceptanceCriteria,
      storyPoints: newTaskStoryPoints,
      projectRisk: newTaskProjectRisk,
      status: newTaskStatus || "todo",
      type: jenisKanonik,
      parentId: newTaskParentId || null,
      sprintId: newTaskSprintId || null,
      assigneeId: newTaskAssigneeId,
      priority: newTaskPriority || "medium",
      startDate: newTaskStartDate || null,
      endDate: newTaskEndDate || null,
    };

    const placeholder: Task = {
      id: tempId,
      projectId: selectedProject.id,
      title: payload.title,
      description: payload.description,
      acceptanceCriteria: payload.acceptanceCriteria,
      storyPoints: payload.storyPoints,
      projectRisk: payload.projectRisk,
      status: payload.status,
      type: (payload.type || "task") as Task["type"],
      parentId: payload.parentId || undefined,
      sprintId: payload.sprintId || undefined,
      assigneeId:
        payload.assigneeId && !payload.assigneeId.includes("@") ? payload.assigneeId : undefined,
      reporterId: activeUid,
      priority: payload.priority,
      startDate: payload.startDate || undefined,
      endDate: payload.endDate || undefined,
      key: "…",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    setTasks((prev) => [placeholder, ...prev.filter((t) => t.id !== tempId)]);
    setAllProjectTasksForStats((prev) => [placeholder, ...prev.filter((t) => t.id !== tempId)]);
    resetNewTaskForm();
    setIsNewTaskModalOpen(false);
    toast.success(t("toast.dataAdded"));

    try {
      const assigneeIsEmail = payload.assigneeId.includes("@");

      const data = await createTask(selectedProject.id, {
        title: payload.title,
        description: payload.description,
        acceptanceCriteria: payload.acceptanceCriteria,
        storyPoints: payload.storyPoints,
        projectRisk: payload.projectRisk,
        status: payload.status,
        type: payload.type,
        parentId: payload.parentId,
        sprintId: payload.sprintId,
        assigneeId: assigneeIsEmail ? null : payload.assigneeId || null,
        reporterId: activeUid,
        priority: payload.priority,
        startDate: payload.startDate,
        endDate: payload.endDate,
      });

      const createdTaskKey = data.data.taskKey;

      if (data && data.data) {
        const createdTask = data.data;
        setTasks((prev) =>
          prev.map((t) =>
            t.id === tempId ? { ...createdTask, key: createdTask.key || createdTask.taskKey } : t
          )
        );
        setAllProjectTasksForStats((prev) =>
          prev.map((t) =>
            t.id === tempId ? { ...createdTask, key: createdTask.key || createdTask.taskKey } : t
          )
        );
      }

      void logActivity("task_created", `Created task ${createdTaskKey}: ${payload.title}`);
    } catch (e: any) {
      setTasks((prev) => prev.filter((t) => t.id !== tempId));
      setAllProjectTasksForStats((prev) => prev.filter((t) => t.id !== tempId));
      console.error(e, "error", `projects/${selectedProject.id}/tasks`);
      const errMessage = e?.message || "";
      const errCode = e?.data?.code || "";
      if (
        errCode.startsWith("EPIC_TIMELINE_EXCEEDED") ||
        errMessage.includes("Epic") ||
        errMessage.includes("melebihi")
      ) {
        setConfirmAction({
          isOpen: true,
          title: t("appShell.epicTimelineLimit"),
          message: "Peringatan: Tanggal task tidak boleh melewati rentang tanggal Epic induk!",
          onConfirm: () => {},
          isAlert: true,
        });
      } else {
        toast.error(errMessage || "Failed to create task");
      }
    }
  };

  const handleQuickCreate = async (title: string, type?: string) => {
    const activeUid = currentUser?.uid || user?.uid;
    if (!selectedProject || !title.trim() || !activeUid) return;
    const tempId = `temp-${crypto.randomUUID()}`;
    // #609 — dulu `type` diteruskan apa adanya dari pemanggil; kini lewat
    // penerjemah yang sama dengan jalur tulis lain. (Prop `handleQuickCreate`
    // saat ini tidak punya situs pemanggil, jadi jalur ini belum terjangkau UI.)
    const taskType = (kunciJenisIsu(masterData, type) || "task") as Task["type"];
    const placeholder: Task = {
      id: tempId,
      projectId: selectedProject.id,
      title,
      status: "To Do",
      type: taskType,
      reporterId: activeUid,
      priority: "Medium",
      key: "…",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    suppressTaskDataRefresh(8000);
    setTasks((prev) => [placeholder, ...prev.filter((t) => t.id !== tempId)]);
    setAllProjectTasksForStats((prev) => [placeholder, ...prev.filter((t) => t.id !== tempId)]);
    toast.success(t("toast.taskCreated", { key: "…" }));

    try {
      const data = await createTask(selectedProject.id, {
        title: title,
        status: "To Do",
        type: taskType,
        assigneeId: null,
        priority: "Medium",
        reporterId: activeUid,
      });

      if (data.status === "success" && data.data) {
        const newTask = data.data;
        setTasks((prev) =>
          prev.map((t) =>
            t.id === tempId ? { ...newTask, key: newTask.key || newTask.taskKey } : t
          )
        );
        setAllProjectTasksForStats((prev) =>
          prev.map((t) =>
            t.id === tempId ? { ...newTask, key: newTask.key || newTask.taskKey } : t
          )
        );
      }
    } catch (e: any) {
      setTasks((prev) => prev.filter((t) => t.id !== tempId));
      setAllProjectTasksForStats((prev) => prev.filter((t) => t.id !== tempId));
      console.error(e);
      toast.error(e.message || "Failed to create task");
    }
  };

  const handleSuggestStoryPoints = async (task: Task) => {
    if (!task.title || !task.description) {
      toast.warning(t("toast.aiNeedTitleDesc"));
      return;
    }

    const toastId = toast.loading(t("toast.aiCalculating"));
    try {
      /**
       * Item #292 — permintaan ini dikirim ke SERVER, bukan langsung ke Gemini.
       *
       * Sebelumnya blok ini memanggil `new GoogleGenAI({ apiKey:
       * process.env.GEMINI_API_KEY })` dari peramban. `vite.config.ts`
       * mengganti rujukan itu dengan nilai harfiahnya saat build, sehingga
       * kunci API ikut terpanggang ke JavaScript publik dan bisa dibaca siapa
       * pun yang membuka aplikasi. Dibuktikan dengan mencari nilai kuncinya di
       * `dist/assets/*.js` dan menemukannya.
       *
       * Sekarang kuncinya tidak pernah meninggalkan server, dan rutenya
       * dijaga izin proyek — bukan sekadar "punya akun".
       */
      const balasan = await apiRequest(
        `/api/projects/${selectedProject!.id}/tasks/${task.id}/saran-story-point`,
        {
          method: "POST",
          body: {
            judul: task.title,
            deskripsi: task.description,
            tipe: task.type,
          },
        }
      );

      if (balasan?.status !== "success") {
        throw new Error(balasan?.message || t("appShell.aiInvalidResponse"));
      }

      const result = balasan.data;
      if (result.points) {
        toast.success(
          t("toast.aiSuggestion", { points: result.points, reasoning: result.reasoning }),
          {
            duration: 5000,
          }
        );

        // Simpan hasil estimasi AI ke task.
        //
        // Sebelumnya ada cabang khusus "bila sedang dalam mode edit" yang
        // memperbarui state editingTask alih-alih memanggil API. Cabang itu
        // tidak pernah menyala karena modal edit task tak terjangkau, dan ikut
        // dihapus bersama modalnya.
        const effectiveUserId = currentUser?.uid || user?.uid || "guest";
        const poinLama = task.storyPoints;
        await updateTask(selectedProject!.id, task.id, { storyPoints: result.points });
        setTasks((prev) =>
          prev.map((t) => (t.id === task.id ? { ...t, storyPoints: result.points } : t))
        );
        const detailPoin = buatDetailFieldDiff("storyPoints", poinLama, result.points);
        if (detailPoin) {
          await logActivity("task_points_updated", detailPoin, task.id);
        }
      } else {
        throw new Error(t("appShell.aiInvalidResponse"));
      }
    } catch (e) {
      console.error(e);
      toast.error(t("toast.aiEstimationFailed"));
    } finally {
      toast.dismiss(toastId);
    }
  };

  const handleAddExternalLink = async () => {
    if (!selectedTaskForDetail || !newExternalLinkTitle || !newExternalLinkUrl) return;

    const newLink = {
      id: crypto.randomUUID(),
      title: newExternalLinkTitle,
      url: newExternalLinkUrl,
      createdAt: new Date(),
    };

    const updatedLinks = [...(selectedTaskForDetail.externalLinks || []), newLink];
    await updateTaskField(selectedTaskForDetail.id, "externalLinks", updatedLinks);
    setNewExternalLinkTitle("");
    setNewExternalLinkUrl("");
    setIsAddingExternalLink(false);
  };

  const removeExternalLink = async (taskId: string, linkId: string) => {
    const task = tasks.find((t) => t.id === taskId);
    if (!task || !task.externalLinks) return;
    const updatedLinks = task.externalLinks.filter((l) => l.id !== linkId);
    await updateTaskField(taskId, "externalLinks", updatedLinks);
  };

  const toggleBlockedStatus = async (taskId: string) => {
    const task = tasks.find((t) => t.id === taskId);
    if (!task) return;
    await updateTaskField(taskId, "isBlocked", !task.isBlocked);
  };

  const updateProjectRole = async (userId: string, role: string) => {
    if (!selectedProject) return;
    try {
      const roles = { ...(selectedProject.memberRoles || {}), [userId]: role };
      await updateMemberRoles(selectedProject.id, roles);
      fetchProjects();
    } catch (e: any) {
      console.error(e);
      toast.error(t("toast.memberRoleUpdateFailed") + (e.message || e));
    }
  };

  const removeProjectMember = async (userId: string) => {
    if (!selectedProject) return;
    try {
      const data = await removeMember(selectedProject.id, userId);
      if (data.status === "success") {
        toast.success(t("toast.memberRemoved"));
        fetchProjects();
      } else {
        toast.error(data.message || "Failed to remove member");
      }
    } catch (e: any) {
      console.error(e);
      toast.error(t("toast.memberRemoveFailed") + (e.message || e));
    }
  };

  const handleInviteMember = async (emailArg?: string) => {
    if (!selectedProject) {
      toast.error(t("toast.noProjectSelected"));
      return;
    }
    const rawEmail = (emailArg ?? inviteEmail).trim();
    if (!rawEmail) {
      toast.error(t("toast.enterEmail"));
      return;
    }

    const toastId = toast.loading(t("toast.sendingInvite"));
    try {
      const emailToInvite = rawEmail.toLowerCase();
      // allUsers is available locally from the /api/users fetch
      const userToInvite = allUsers.find((u) => u.email === emailToInvite);

      if (!userToInvite) {
        // User not found, add to pending invites
        const pending = selectedProject.pendingInvites || [];
        if (pending.includes(emailToInvite)) {
          toast.error(t("toast.inviteAlreadyPending"), {
            id: toastId,
          });
          return;
        }
        await inviteMember(selectedProject.id, emailToInvite);
        await logActivity(
          "user_invited",
          `Invited ${emailToInvite} to the project (pending registration)`
        );

        toast.success(t("toast.inviteSaved", { email: emailToInvite }), {
          id: toastId,
        });
        setLastInvitedEmail(emailToInvite);
        setIsInviteModalOpen(false);
        setIsInviteSuccessModalOpen(true);
        setInviteEmail("");
        fetchProjects(); // Refresh!
        return;
      }

      const uid = userToInvite.uid;

      if ((selectedProject.members || []).includes(uid)) {
        toast.error(t("toast.userAlreadyMember"), { id: toastId });
        return;
      }

      const effectiveUserId = currentUser?.uid || user?.uid || "guest";
      await addMember(selectedProject.id, effectiveUserId, uid);
      await logActivity("user_added", `Added ${emailToInvite} to the project`);

      toast.success(t("toast.memberAdded", { email: emailToInvite }), { id: toastId });
      setLastInvitedEmail(emailToInvite);
      setIsInviteModalOpen(false);
      setIsInviteSuccessModalOpen(true);
      setInviteEmail("");
      fetchProjects();
    } catch (e) {
      console.error("Invite error:", e);
      toast.error(t("toast.inviteFailed"), {
        id: toastId,
      });
    }
  };

  const sendInviteEmail = (email: string) => {
    if (!selectedProject) return;
    const inviteLink = window.location.origin;
    const subject = encodeURIComponent(`Invitation to join project: ${selectedProject.name}`);
    const body = encodeURIComponent(
      `Hello,\n\nYou have been invited to join the project "${selectedProject.name}".\n\nPlease click the link below to sign in and join the project:\n${inviteLink}\n\nBest regards,\nYour Team`
    );
    window.open(`mailto:${email}?subject=${subject}&body=${body}`, "_blank");
  };

  const logActivity = async (action: string, details: string, taskId?: string) => {
    const activeUid = currentUser?.uid || user?.uid;
    if (!selectedProject || !activeUid) return;
    try {
      await logActivityApi(selectedProject.id, {
        userId: activeUid,
        action,
        details,
        taskId: taskId || null,
      });
      scheduleActivityLogsRefresh();
    } catch (e) {
      console.error("Failed to log activity", e);
    }
  };

  const handleUpdateProject = async () => {
    if (!editingProject) return;
    try {
      const data = await updateProject(editingProject.id, {
        name: editingProject.name,
        description: editingProject.description || "",
        status: editingProject.status || "Active",
        // Item #138 — tanpa baris ini dropdown Metodologi tampil dan bisa
        // diubah, tapi nilainya tidak pernah sampai ke backend.
        category: editingProject.category || "Agile",
      });

      if (data.status === "success") {
        setIsEditProjectModalOpen(false);
        setEditingProject(null);
        toast.success(t("toast.projectUpdated"));
        fetchProjects();
      }
    } catch (e: any) {
      console.error(e);
      toast.error(e.message || "Failed to update project");
    }
  };

  const handleAddLink = async () => {
    if (!selectedTaskForDetail || !newLinkTitle || !newLinkUrl) return;
    try {
      const activeUid = currentUserProfile?.uid || currentUser?.uid || user?.uid;
      const activeUserName =
        currentUserProfile?.displayName ||
        currentUserProfile?.username ||
        currentUser?.displayName ||
        user?.displayName ||
        "Unknown";
      const urlWithProtocol = newLinkUrl.startsWith("http") ? newLinkUrl : `https://${newLinkUrl}`;
      const newAttachment: Attachment = {
        id: crypto.randomUUID(),
        name: newLinkTitle,
        url: urlWithProtocol,
        type: "link",
        createdAt: new Date().toISOString(),
        uploadedByUserId: activeUid,
        uploadedByName: activeUserName,
      };
      const updatedAttachments = [...(selectedTaskForDetail.attachments || []), newAttachment];
      await updateTaskField(selectedTaskForDetail.id, "attachments", updatedAttachments);
      setSelectedTaskForDetail({
        ...selectedTaskForDetail,
        attachments: updatedAttachments,
      });
      setNewLinkTitle("");
      setNewLinkUrl("");
      setIsAddingLink(false);
      toast.success(t("toast.linkAdded"));
    } catch (error) {
      console.error(error);
      toast.error(t("toast.linkAddFailed"));
    }
  };

  const handleRemoveAttachment = async (attachmentId: string) => {
    if (!selectedTaskForDetail) return;
    const attachment = (selectedTaskForDetail.attachments || []).find((a) => a.id === attachmentId);
    if (!attachment) return;

    const isConfirmed = await confirmDeleteAlert(
      t("alerts.deleteAttachmentTitle"),
      t("alerts.deleteAttachmentText", { name: attachment.name })
    );

    if (!isConfirmed) return;

    try {
      if (selectedProject?.id) {
        await apiRequest(
          `/api/projects/${selectedProject.id}/tasks/${selectedTaskForDetail.id}/attachments/${attachmentId}`,
          { method: "DELETE" }
        ).catch((err) => console.warn("Delete attachment API warning:", err));
      }
      const updatedAttachments = (selectedTaskForDetail.attachments || []).filter(
        (a) => a.id !== attachmentId
      );
      await updateTaskField(selectedTaskForDetail.id, "attachments", updatedAttachments);
      setSelectedTaskForDetail({
        ...selectedTaskForDetail,
        attachments: updatedAttachments,
      });
      showSuccessAlert(t("alerts.successTitle"), t("alerts.attachmentDeleted"));
    } catch (error: any) {
      console.error(error);
      toast.error(t("toast.attachmentDeleteFailed") + (error.message || error));
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    toast.error(t("toast.attachmentsDisabled"));
    e.target.value = "";
  };

  const handleTaskCompletionDependencies = async (completedTaskId: string) => {
    // Find tasks that are blocked by this task
    const blockedTasks = tasks.filter((t) =>
      t.linkedTasks?.some(
        (lt) => lt.targetTaskId === completedTaskId && lt.relationType === "is_blocked_by"
      )
    );

    for (const task of blockedTasks) {
      await logActivity(
        "task_dependency_updated",
        `Task ${task.key} is now unblocked by completion of ${completedTaskId}`
      );
      // Notify via toast
      toast.info(t("toast.taskUnblocked", { key: task.key, selesai: completedTaskId }));
    }
  };

  const triggerBugDoneFlow = async (taskToUpdate: Task, newStatusVal: string): Promise<string> => {
    if (!selectedProject) return newStatusVal;

    const taskAny = taskToUpdate as any;
    const isBug =
      (taskToUpdate.type && taskToUpdate.type.toLowerCase() === "bug") ||
      (taskAny.taskKey && String(taskAny.taskKey).toUpperCase().startsWith("BUG")) ||
      (taskToUpdate.key && String(taskToUpdate.key).toUpperCase().startsWith("BUG")) ||
      (taskToUpdate.title && taskToUpdate.title.toLowerCase().includes("bug"));

    const isDoneStatus =
      newStatusVal.toUpperCase() === "DONE" || newStatusVal.toLowerCase() === "selesai";
    const targetStatus = isBug && isDoneStatus ? "Ready for Retest" : newStatusVal;

    const devName =
      currentUserProfile?.displayName ||
      user?.displayName ||
      currentUser?.displayName ||
      "Developer";
    const bugKey = taskAny.taskKey || taskToUpdate.key || `BUG-${taskToUpdate.id.slice(0, 4)}`;
    const bugTitle = taskToUpdate.title || "Bug";

    // 1. Update QA Test Case status in localStorage / suites to "Retest"
    try {
      const cachedSuites = safeLocalStorage.getItem(`lanpro_qa_suites_${selectedProject.id}`);
      if (cachedSuites) {
        const parsedSuites = JSON.parse(cachedSuites);
        let updatedAny = false;
        const updatedSuites = parsedSuites.map((suite: any) => ({
          ...suite,
          cases: suite.cases.map((c: any) => {
            if (
              c.linkedTaskId === taskToUpdate.id ||
              c.linkedBugKey === bugKey ||
              c.linkedBugKey === taskToUpdate.id ||
              c.linkedBugKey === taskToUpdate.key ||
              c.linkedBugKey === taskAny.taskKey
            ) {
              updatedAny = true;
              return { ...c, status: "Retest" };
            }
            return c;
          }),
        }));

        if (updatedAny) {
          safeLocalStorage.setItem(
            `lanpro_qa_suites_${selectedProject.id}`,
            JSON.stringify(updatedSuites)
          );
        }
      }
      window.dispatchEvent(
        new CustomEvent("lanpro_qa_retest_updated", { detail: { bugKey, taskId: taskToUpdate.id } })
      );
    } catch (err) {
      console.error("Error updating QA test cases to Retest:", err);
    }

    // Trigger toast & notification if bug or converted to Ready for Retest or status is Done
    if (isBug || isDoneStatus || targetStatus === "Ready for Retest") {
      const notifTitle = "🐛 Bug Ready for Retest";
      const notifMessage = `${devName} telah menyelesaikan Bug #${bugKey} [${bugTitle}]. Silakan lakukan Retest.`;

      const newNotif: AppNotification = {
        id: crypto.randomUUID(),
        recipientId: taskToUpdate.reporterId || user?.uid || currentUser?.uid || "qa-lead",
        title: notifTitle,
        message: notifMessage,
        type: "bug_retest",
        read: false,
        createdAt: new Date().toISOString(),
        relatedId: taskToUpdate.id,
      };

      setNotifications((prev) => [newNotif, ...prev.filter((n) => n.id !== newNotif.id)]);

      // Save notification to backend
      try {
        const targetUserId = taskToUpdate.reporterId || user?.uid || currentUser?.uid;
        if (targetUserId) {
          await createNotification(targetUserId, {
            title: notifTitle,
            message: notifMessage,
            type: "bug_retest",
            relatedId: taskToUpdate.id,
          });
        }
      } catch (err) {
        console.error("Failed to persist notification:", err);
      }

      // Real-time Floating Toast Alert
      toast.custom(
        (toastInstance: any) => (
          <div className="max-w-md w-full bg-surface-inverse-strong border border-emerald-500/60 shadow-2xl rounded-xl pointer-events-auto flex p-4 items-center justify-between gap-3 text-content-inverse ring-1 ring-emerald-500/30">
            <div className="flex items-center gap-3 min-w-0">
              <div className="p-2.5 bg-emerald-500/20 text-emerald-400 rounded-xl shrink-0">
                <Bug className="w-5 h-5 animate-bounce text-emerald-400" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-normal text-emerald-400 uppercase tracking-normal flex items-center gap-1">
                  <span>🔔</span> {t("appShell.qaNotification")}
                </p>
                <p className="text-xs font-medium text-content-inverse-strong mt-0.5 leading-snug">
                  Bug <span className="font-mono font-medium text-emerald-300">#{bugKey}</span>{" "}
                  telah diperbaiki oleh Developer. Klik untuk lakukan Retest.
                </p>
              </div>
            </div>
            <button
              onClick={() => {
                toast.dismiss(toastInstance.id);
                setCurrentView("qa");
                setQaInitialStatusFilter("Retest");
                window.dispatchEvent(
                  new CustomEvent("lanpro_qa_retest_updated", { detail: { bugKey } })
                );
              }}
              className="px-3.5 py-2 bg-emerald-500 hover:bg-emerald-600 active:bg-emerald-700 text-content text-xs font-normal rounded-xl uppercase tracking-normal shrink-0 transition-all cursor-pointer shadow-md flex items-center gap-1"
            >
              <span>{t("appShell.viewBug")}</span>
            </button>
          </div>
        ),
        { duration: 6000, position: "top-right" }
      );
    }

    return targetStatus;
  };

  const updateTaskField = async (
    taskId: string,
    field: string,
    value: any,
    waitForServer = false
  ) => {
    if (!selectedProject) return;
    const previousTasks = tasks;

    // Permission Check using RBAC
    const taskToUpdate = tasks.find((t) => t.id === taskId);
    if (!taskToUpdate) return;

    const permissionContext = {
      userRole: userRoleForProject,
      currentUserProfile,
      user,
      hasPermission,
    };
    const isOwner =
      isUserAssignee(taskToUpdate, permissionContext) ||
      isUserReporter(taskToUpdate, permissionContext);
    if (
      !hasPermission(
        userRoleForProject,
        "issueList",
        "update",
        isOwner,
        currentUserProfile?.permissions
      )
    ) {
      toast.error(t("toast.noPermEditTask"));
      return;
    }

    // Check blockers
    if (field === "status") {
      if (!checkTaskBlockers(taskId, value)) return;
    }

    // Date validations
    if (
      field === "startDate" ||
      field === "endDate" ||
      field === "dueDate" ||
      field === "sprintId" ||
      field === "dates"
    ) {
      const getVal = (f: string) => {
        if (field === "dates") {
          return value[f] !== undefined ? value[f] : (taskToUpdate as any)[f];
        }
        return field === f ? value : (taskToUpdate as any)[f];
      };

      const tStartStr = getVal("startDate");
      const tEndStr = getVal("endDate");
      const targetSprintId = getVal("sprintId");

      const tStart = tStartStr ? ensureDate(tStartStr) : null;
      const tEnd = tEndStr ? ensureDate(tEndStr) : null;

      if (tStart && tEnd && tStart > tEnd) {
        setConfirmAction({
          isOpen: true,
          title: t("appShell.dateValidation"),
          message:
            "Tanggal selesai tugas tidak boleh sebelum tanggal mulai tugas (tidak bisa backdate).",
          onConfirm: () => {},
          isAlert: true,
        });
        return;
      }

      // Epic Timeline Boundary Check
      const effectiveParentId = taskToUpdate.parentId;
      if (effectiveParentId && (tStart || tEnd)) {
        const parentEpic = tasks.find((t) => t.id === effectiveParentId);
        if (parentEpic && (parentEpic.startDate || parentEpic.endDate)) {
          const epicStart = parentEpic.startDate ? new Date(parentEpic.startDate).getTime() : null;
          const epicEnd = parentEpic.endDate ? new Date(parentEpic.endDate).getTime() : null;
          const taskStart = tStart ? tStart.getTime() : null;
          const taskEnd = tEnd ? tEnd.getTime() : null;

          if (epicStart && taskStart && taskStart < epicStart) {
            setConfirmAction({
              isOpen: true,
              title: t("appShell.epicTimelineLimit"),
              message:
                "Peringatan: Tanggal mulai task tidak boleh lebih awal dari rentang tanggal Epic induk.",
              onConfirm: () => {},
              isAlert: true,
            });
            return;
          }
          if (epicEnd && taskStart && taskStart > epicEnd) {
            setConfirmAction({
              isOpen: true,
              title: t("appShell.epicTimelineLimit"),
              message:
                "Peringatan: Tanggal mulai task tidak boleh melebihi rentang tanggal Epic induk.",
              onConfirm: () => {},
              isAlert: true,
            });
            return;
          }
          if (epicStart && taskEnd && taskEnd < epicStart) {
            setConfirmAction({
              isOpen: true,
              title: t("appShell.epicTimelineLimit"),
              message:
                "Peringatan: Tanggal selesai task tidak boleh lebih awal dari rentang tanggal Epic induk.",
              onConfirm: () => {},
              isAlert: true,
            });
            return;
          }
          if (epicEnd && taskEnd && taskEnd > epicEnd) {
            setConfirmAction({
              isOpen: true,
              title: t("appShell.epicTimelineLimit"),
              message:
                "Peringatan: Tanggal selesai task tidak boleh melebihi rentang tanggal Epic induk.",
              onConfirm: () => {},
              isAlert: true,
            });
            return;
          }
        }
      }

      if (targetSprintId) {
        const targetSprint = sprints.find((s) => s.id === targetSprintId);
        if (targetSprint && targetSprint.startDate && targetSprint.endDate) {
          const sprintStart = ensureDate(targetSprint.startDate);
          const sprintEnd = ensureDate(targetSprint.endDate);
          sprintStart.setHours(0, 0, 0, 0);
          sprintEnd.setHours(23, 59, 59, 999);

          if (tStart && tEnd && (tStart < sprintStart || tEnd > sprintEnd)) {
            setConfirmAction({
              isOpen: true,
              title: t("appShell.dateValidation"),
              message: `Range tanggal tugas (${format(tStart, "dd MMM")} - ${format(tEnd, "dd MMM")}) di luar periode fase ini (${format(sprintStart, "dd MMM")} - ${format(sprintEnd, "dd MMM")}).`,
              onConfirm: () => {},
              isAlert: true,
            });
            return;
          } else if (tStart && (tStart < sprintStart || tStart > sprintEnd)) {
            setConfirmAction({
              isOpen: true,
              title: t("appShell.dateValidation"),
              message: `Waktu mulai tugas (${format(tStart, "dd MMM")}) di luar periode fase ini (${format(sprintStart, "dd MMM")} - ${format(sprintEnd, "dd MMM")}).`,
              onConfirm: () => {},
              isAlert: true,
            });
            return;
          } else if (tEnd && (tEnd < sprintStart || tEnd > sprintEnd)) {
            setConfirmAction({
              isOpen: true,
              title: t("appShell.dateValidation"),
              message: `Eksekusi tugas melebihi timeline fase ini (${format(sprintStart, "dd MMM")} - ${format(sprintEnd, "dd MMM")}).`,
              onConfirm: () => {},
              isAlert: true,
            });
            return;
          }
        }
      }
    }

    let committed = false;
    try {
      let updateData: any = {};
      if (field === "dates") {
        updateData = {
          startDate: value.startDate,
          endDate: value.endDate,
        };
      } else if (field === "assigneeId") {
        const isEmail = typeof value === "string" && value.includes("@");
        if (isEmail) {
          updateData = {
            assigneeId: null,
            assigneeEmail: value,
          };
        } else {
          updateData = {
            assigneeId: value || null,
            assigneeEmail: null,
          };
        }
      } else if (field === "status") {
        const finalVal = await triggerBugDoneFlow(taskToUpdate, value);
        updateData = { status: finalVal };
      } else {
        updateData = {
          [field]: value,
        };
      }

      const previousTasks = tasks;
      // Optimistic UI update
      suppressTaskDataRefresh(8000);
      if (!waitForServer) {
        setTasks((prev) => prev.map((t) => (t.id === taskId ? { ...t, ...updateData } : t)));
      }

      setIsUpdatingTask((prev) => ({ ...prev, [taskId]: true }));
      let data;
      try {
        data = await updateTask(selectedProject.id, taskId, updateData);
        if (data.status !== "success") throw new Error(data.message);
        committed = true;
        if ((waitForServer || field === "status") && data.data) {
          updateData = { ...updateData, ...data.data };
        }
        if (waitForServer || (field === "status" && data.data)) {
          setTasks((prev) =>
            prev.map((task) => (task.id === taskId ? { ...task, ...updateData } : task))
          );
        }
      } finally {
        setIsUpdatingTask((prev) => ({ ...prev, [taskId]: false }));
      }

      // Explicit refresh removed to prevent UI freezing. Real-time updates handled by socket.

      if (field === "status") {
        // #456 — field-diff before/after; taskId di kolom terpisah
        const detail =
          buatDetailFieldDiff("status", taskToUpdate.status, value) ||
          buatDetailStatusDiperbarui(String(value), taskToUpdate.status);
        await logActivity("task_status_updated", detail, taskId);
        if (statusSelesai(updateData.status, masterData)) {
          await handleTaskCompletionDependencies(taskId);
        }
      } else if (field === "assigneeId") {
        const sebelumnya = taskToUpdate.assigneeId || taskToUpdate.assigneeEmail || null;
        const detail =
          buatDetailFieldDiff(
            "assignee",
            sebelumnya,
            value as string | null,
            projectMembers || []
          ) || buatDetailAssignee(value as string | null, projectMembers || [], sebelumnya);
        await logActivity("task_assigned", detail, taskId);
      } else if (field === "priority") {
        const detail = buatDetailFieldDiff("priority", taskToUpdate.priority, value);
        if (detail) await logActivity("task_priority_updated", detail, taskId);
      } else if (field === "storyPoints") {
        const detail = buatDetailFieldDiff("storyPoints", taskToUpdate.storyPoints, value);
        if (detail) await logActivity("task_points_updated", detail, taskId);
      }

      if (selectedTaskForDetail?.id === taskId) {
        setSelectedTaskForDetail((prev) => (prev ? { ...prev, ...updateData } : null));
      }
      return true;
    } catch (e: any) {
      console.error(e);
      if (waitForServer && committed) return true;
      if (!waitForServer && field === "status") {
        setTasks((current) =>
          current.map((task) =>
            task.id === taskId ? { ...task, status: taskToUpdate.status } : task
          )
        );
      } else if (!waitForServer) {
        setTasks(previousTasks || tasks);
      }
      const errMessage = e?.message || "";
      const errCode = e?.data?.code || "";
      if (
        errCode.startsWith("EPIC_TIMELINE_EXCEEDED") ||
        errMessage.includes("Epic") ||
        errMessage.includes("melebihi")
      ) {
        setConfirmAction({
          isOpen: true,
          title: t("appShell.epicTimelineLimit"),
          message: "Peringatan: Tanggal task tidak boleh melewati rentang tanggal Epic induk!",
          onConfirm: () => {},
          isAlert: true,
        });
      } else {
        toast.error(errMessage || "Failed to update task");
      }
    }
  };

  const addTaskLink = async (
    taskId: string,
    targetTaskId: string,
    relationType: LinkedTask["relationType"]
  ) => {
    const task = tasks.find((t) => t.id === taskId);
    if (!task) return;

    const newLink: LinkedTask = {
      id: Math.random().toString(36).substr(2, 9),
      targetTaskId,
      relationType,
      createdAt: new Date(),
    };

    const updatedLinkedTasks = [...(task.linkedTasks || []), newLink];
    await updateTaskField(taskId, "linkedTasks", updatedLinkedTasks);
  };

  const removeTaskLink = async (taskId: string, linkId: string) => {
    const task = tasks.find((t) => t.id === taskId);
    if (!task) return;

    const updatedLinkedTasks = (task.linkedTasks || []).filter((l) => l.id !== linkId);
    await updateTaskField(taskId, "linkedTasks", updatedLinkedTasks);
  };

  const handleAddLinkedTask = async () => {
    if (!selectedProject || !selectedTaskForDetail || !taskLinkTargetId) {
      toast.error(t("toast.relationNeedTask"));
      return;
    }

    // Validasi ngga boleh link ke diri sendiri
    if (taskLinkTargetId === selectedTaskForDetail.id) {
      toast.error(t("toast.relationSelf"));
      return;
    }

    try {
      const sourceId = selectedTaskForDetail.id;
      const targetId = taskLinkTargetId;

      const newLinkedTaskForSource: LinkedTask = {
        id: crypto.randomUUID(),
        targetTaskId: targetId,
        relationType: taskLinkRelation as any,
        createdAt: new Date().toISOString(),
      };

      const mapInverseRelation = (rel: string) => {
        if (rel === "blocks") return "is_blocked_by";
        if (rel === "is_blocked_by") return "blocks";
        if (rel === "relates_to") return "relates_to";
        if (rel === "clones") return "is_cloned_by";
        if (rel === "is_cloned_by") return "clones";
        return "relates_to";
      };

      const newLinkedTaskForTarget: LinkedTask = {
        id: crypto.randomUUID(),
        targetTaskId: sourceId,
        relationType: mapInverseRelation(taskLinkRelation) as any,
        createdAt: new Date().toISOString(),
      };

      const existingSourceRelation = selectedTaskForDetail.linkedTasks?.find(
        (t) => t.targetTaskId === targetId && t.relationType === taskLinkRelation
      );
      if (existingSourceRelation) {
        toast.error(t("toast.relationExists"));
        return;
      }

      const data1 = await createTaskLink(selectedProject.id, sourceId, {
        targetTaskId: targetId,
        relationType: taskLinkRelation,
      });

      const data2 = await createTaskLink(selectedProject.id, targetId, {
        targetTaskId: sourceId,
        relationType: mapInverseRelation(taskLinkRelation),
      });

      scheduleTaskDataRefresh();

      setSelectedTaskForDetail((prev) =>
        prev
          ? {
              ...prev,
              linkedTasks: [...(prev.linkedTasks || []), newLinkedTaskForSource],
            }
          : null
      );

      setIsAddingTaskLink(false);
      setTaskLinkTargetId("");
      setTaskLinkRelation("blocks");
      toast.success(t("toast.linkedTaskAdded"));

      await logActivity(
        "task_linked",
        `Task ${selectedTaskForDetail.key} linked to a task ${targetId}`
      );
    } catch (e) {
      console.error(e);
      toast.error(t("toast.linkAddFailed"));
    }
  };

  const handleRemoveLinkedTask = async (sourceId: string, linkIdToRemove: string) => {
    if (!selectedProject || !selectedTaskForDetail) return;
    const linkToRemove = selectedTaskForDetail.linkedTasks?.find((t) => t.id === linkIdToRemove);
    if (!linkToRemove) return;

    const isConfirmed = await confirmDeleteAlert(
      t("alerts.deleteTaskLinkTitle"),
      t("alerts.deleteTaskLinkText")
    );

    if (!isConfirmed) return;

    try {
      const data = await deleteTaskLink(selectedProject.id, sourceId, linkIdToRemove);
      if (data.status !== "success") throw new Error(data.message);

      const newSourceLinks = selectedTaskForDetail.linkedTasks!.filter(
        (t) => t.id !== linkIdToRemove
      );
      setSelectedTaskForDetail((prev) =>
        prev
          ? {
              ...prev,
              linkedTasks: newSourceLinks,
            }
          : null
      );

      showSuccessAlert(t("alerts.successTitle"), t("alerts.taskLinkDeleted"));
    } catch (e: any) {
      console.error(e);
      toast.error(t("toast.relationDeleteFailed") + (e.message || e));
    }
  };

  const handleQuickAddSubtask = async (parentId: string, type: "task" | "subtask") => {
    const activeUid = currentUser?.uid || user?.uid;
    const effectiveUserId = currentUser?.uid || user?.uid || "guest";
    if (!selectedProject || !activeUid) return;
    try {
      const data = await createTask(selectedProject.id, {
        parentId: parentId,
        title: `New ${type}`,
        type: type,
        status: masterData.find((d) => d.type === "status")?.label || "To Do",
        priority: masterData.find((d) => d.type === "priority")?.label || "Medium",
        reporterId: activeUid,
      });

      if (data.status === "success" && data.data) {
        const created = data.data;
        suppressTaskDataRefresh(8000);
        setTasks((prev) => [created, ...prev.filter((t) => t.id !== created.id)]);
      }
    } catch (e: any) {
      console.error(e);
      toast.error(e.message || "Failed to add subtask");
    }
  };

  const checkTaskBlockers = (taskId: string, targetStatus: string) => {
    if (!statusSelesai(targetStatus, masterData)) return true;

    const task = tasks.find((t) => t.id === taskId);
    if (!task || !task.linkedTasks) return true;

    const blockers = task.linkedTasks.filter((l) => l.relationType === "is_blocked_by");

    for (const blocker of blockers) {
      const blockingTask = tasks.find((t) => t.id === blocker.targetTaskId);
      if (blockingTask && !statusSelesai(blockingTask.status, masterData)) {
        toast.error(
          `Tidak dapat menyelesaikan ${task.key}: tugas ini terblokir oleh ${blockingTask.key} (${blockingTask.status}).`
        );
        return false;
      }
    }
    return true;
  };

  const updateTaskStatus = async (taskId: string, newStatus: string) => {
    if (!selectedProject) return;
    if (!checkTaskBlockers(taskId, newStatus)) return;
    try {
      const taskToUpdate = tasks.find((t) => t.id === taskId);
      let statusToSave = newStatus;
      if (taskToUpdate) {
        statusToSave = await triggerBugDoneFlow(taskToUpdate, newStatus);
      }
      suppressTaskDataRefresh(8000);
      setTasks((prev) => prev.map((t) => (t.id === taskId ? { ...t, status: statusToSave } : t)));
      const effectiveUserId = currentUser?.uid || user?.uid || "guest";
      const data = await updateTaskAsUser(selectedProject.id, taskId, effectiveUserId, {
        status: statusToSave,
      });
      if (data.status !== "success") {
        if (taskToUpdate) {
          setTasks((prev) =>
            prev.map((t) => (t.id === taskId ? { ...t, status: taskToUpdate.status } : t))
          );
        }
        throw new Error(data.message);
      }
      if (data.data) {
        setTasks((prev) =>
          prev.map((task) => (task.id === taskId ? { ...task, ...data.data } : task))
        );
      }
    } catch (e: any) {
      console.error(e);
      toast.error(t("toast.statusUpdateFailed") + (e.message || e));
    }
  };

  const handleReorderMasterData = async (result: any) => {
    if (!result.destination || !selectedProject) return;

    const type = result.source.droppableId;
    const items = masterData
      .filter((d) => d.type === type)
      .sort((a, b) => (a.order || 0) - (b.order || 0));
    const [reorderedItem] = items.splice(result.source.index, 1);
    items.splice(result.destination.index, 0, reorderedItem);

    try {
      const batch = items.map((item, index) => {
        return updateMasterDataOrder(item.id, index);
      });
      await Promise.all(batch);
      fetchMasterData();
    } catch (e) {
      console.error(e);
      toast.error(t("toast.reorderFailed"));
    }
  };

  const handleDragEndPlanning = async (result: any) => {
    if (!result.destination || !selectedProject) return;

    const { draggableId, destination } = result;

    const isUserMatch = (fieldVal: string | null | undefined) => {
      if (!fieldVal) return false;
      const f = fieldVal.toLowerCase().trim();
      const options = [
        currentUser?.uid,
        currentUser?.id,
        currentUser?.username,
        currentUserProfile?.uid,
        currentUserProfile?.id,
        currentUserProfile?.username,
        user?.uid,
        user?.id,
        user?.username,
      ]
        .filter(Boolean)
        .map((s: string) => s.toLowerCase().trim());
      return options.includes(f);
    };

    // Permission Check: Admin, Owner & Manager always allowed, otherwise only Task Creator (Reporter) or Epic Creator (Parent Reporter)
    const taskToMove = tasks.find((t) => t.id === draggableId);
    if (taskToMove && !["admin", "manager", "owner"].includes(userRoleForProject)) {
      const parentTask = taskToMove.parentId
        ? tasks.find((t) => t.id === taskToMove.parentId)
        : null;
      const isParentReporter = parentTask && isUserMatch(parentTask.reporterId);

      if (!isUserMatch(taskToMove.reporterId) && !isParentReporter) {
        toast.error(
          "Akses Ditolak: Anda hanya dapat memindahkan tugas yang Anda buat, atau tugas di dalam Epic yang Anda buat."
        );
        return;
      }
    }

    const sprintId = destination.droppableId === "backlog" ? null : destination.droppableId;

    try {
      await moveTaskToSprint(draggableId, sprintId);
    } catch (e) {
      console.error("Failed to move task via drag and drop:", e);
    }
  };

  const deleteProject = async (project: Project) => {
    const effectiveUserId = currentUser?.uid || user?.uid;
    if (!effectiveUserId) {
      toast.error(t("toast.sessionNotFound"));
      return;
    }

    // Check permission
    const isOwner = project.ownerId === effectiveUserId;
    if (
      !hasPermission(
        effectiveRole,
        "configuration",
        "delete",
        isOwner,
        currentUserProfile?.permissions
      )
    ) {
      toast.error(t("toast.onlyOwnerDeleteProject"));
      return;
    }

    const isConfirmed = await confirmDeleteAlert(
      t("alerts.deleteProjectTitle"),
      t("alerts.deleteProjectText", { name: project.name })
    );

    if (!isConfirmed) return;

    const loadingToast = toast.loading(t("toast.deletingPermanently"));

    try {
      setIsEditProjectModalOpen(false);
      setSelectedProject(null);
      setCurrentView("dashboard");

      // Hard delete project from MySQL (Cascades to tasks, sprints, etc)
      const data = await deleteProjectApi(project.id, effectiveUserId);
      if (data.status !== "success") throw new Error(data.message);

      // Optimistic update
      setProjects((prev) => prev.filter((p) => p.id !== project.id));

      showSuccessAlert("Berhasil!", t("alerts.projectDeleted", { name: project.name }));
    } catch (e: any) {
      console.error(e);
      toast.error(t("toast.projectDeleteFailed") + (e.message || e));
    } finally {
      toast.dismiss(loadingToast);
    }
  };

  const deleteTask = async (taskId: string) => {
    if (!selectedProject) return;
    const taskToDelete = tasks.find((t) => t.id === taskId);
    if (!taskToDelete) return;

    // #483 + #676 — gerbang hapus yang sama dengan baris isu, jangan salinan
    // kedua. Dulu blok ini menulis ulang aturan #483 di tempat (peran sistem +
    // checklist, tanpa memeriksa reporter/assignee sama sekali), dan mengirim
    // `isOwner = false`; sejak plafon `user.list.delete` dinaikkan (keputusan
    // pemilik 14 Okt, opsi A) salinan itu menolak anggota yang tombolnya justru
    // tampak dan yang API-nya mengizinkan. `canDeleteIssue` sudah memuat
    // kepemilikan + checklist sebagai pencabut.
    const mayDelete = canDeleteIssue(taskToDelete, {
      currentUserProfile,
      user,
      hasPermission,
    });
    if (!mayDelete) {
      toast.error(t("toast.noPermDeleteTask"));
      return;
    }

    const isConfirmed = await confirmDeleteAlert(
      "Hapus Tugas?",
      `Apakah Anda yakin ingin menghapus tugas "${taskToDelete.title}"? Semua data turunan termasuk komentar juga akan terhapus.`
    );

    if (!isConfirmed) return;

    suppressTaskDataRefresh(8000);
    setTasks((prev) => prev.filter((t) => t.id !== taskId));
    setAllProjectTasksForStats((prev) => prev.filter((t) => t.id !== taskId));

    const loadingToast = toast.loading(t("toast.deletingTask"));

    try {
      const effectiveUserId = currentUser?.uid || user?.uid || "guest";
      const data = await deleteTaskApi(selectedProject.id, taskId, effectiveUserId);
      if (data.status !== "success") throw new Error(data.message);

      toast.success(t("alerts.taskDeleted", { title: taskToDelete.title }));
    } catch (e: any) {
      setTasks((prev) => {
        if (prev.some((t) => t.id === taskId)) return prev;
        return [taskToDelete, ...prev];
      });
      setAllProjectTasksForStats((prev) => {
        if (prev.some((t) => t.id === taskId)) return prev;
        return [taskToDelete, ...prev];
      });
      console.error(e);
      toast.error(t("toast.taskDeleteFailed") + (e.message || e));
    } finally {
      toast.dismiss(loadingToast);
      if (selectedTaskForDetail?.id === taskId) {
        setSelectedTaskForDetail(null);
        setIsTaskDetailModalOpen(false);
      }
    }
  };

  const bulkDeleteTasks = async (taskIds: string[]) => {
    if (!selectedProject || !Array.isArray(taskIds) || taskIds.length === 0) return;

    const isConfirmed = await confirmDeleteAlert(
      "Hapus Beberapa Tugas?",
      `Apakah Anda yakin ingin menghapus ${taskIds.length} tugas terpilih secara permanen? Semua data turunan seperti komentar juga akan terhapus.`
    );

    if (!isConfirmed) return;

    suppressTaskDataRefresh(8000);
    const previousTasks = tasks;
    const previousStats = allProjectTasksForStats;
    const deletedSetPreview = new Set(taskIds);
    setTasks((prev) => prev.filter((t) => !deletedSetPreview.has(t.id)));
    setAllProjectTasksForStats((prev) => prev.filter((t) => !deletedSetPreview.has(t.id)));

    const loadingToast = toast.loading(t("toast.deletingTasks", { count: taskIds.length }));

    try {
      const effectiveUserId = currentUser?.uid || user?.uid || "guest";
      const data = await bulkDeleteTasksApi(selectedProject.id, effectiveUserId, taskIds);

      if (data.status !== "success") throw new Error(data.message);

      const deletedSet = new Set(data.deletedIds || taskIds);
      toast.success(t("toast.tasksBulkDeleted", { count: deletedSet.size }));
    } catch (e: any) {
      setTasks(previousTasks);
      setAllProjectTasksForStats(previousStats);
      console.error(e);
      toast.error(t("toast.tasksDeleteFailed") + (e.message || e));
    } finally {
      toast.dismiss(loadingToast);
    }
  };

  const handleCommentChange = (e: any) => {
    const val = e.target.value;
    setNewCommentText(val);

    const cursorPosition = e.target.selectionStart;
    const textBeforeCursor = val.slice(0, cursorPosition);
    const lastAtSymbolIndex = textBeforeCursor.lastIndexOf("@");

    if (lastAtSymbolIndex !== -1) {
      const textAfterAt = textBeforeCursor.slice(lastAtSymbolIndex + 1);
      // Check if there are no spaces after the @
      if (!/\s/.test(textAfterAt)) {
        setMentionState({
          active: true,
          query: textAfterAt,
          index: lastAtSymbolIndex,
        });
        return;
      }
    }

    setMentionState({ active: false, query: "", index: -1 });
  };

  const handleSelectMention = (username: string) => {
    const beforeMention = newCommentText.slice(0, mentionState.index);
    const afterMention = newCommentText.slice(mentionState.index + mentionState.query.length + 1);
    setNewCommentText(`${beforeMention}@${username} ${afterMention}`);
    setMentionState({ active: false, query: "", index: -1 });
  };

  const handleAddComment = async (customText?: string, parentId?: string) => {
    const activeUid =
      currentUser?.uid || (currentUser as any)?.id || user?.uid || (user as any)?.id;
    const authorName =
      currentUser?.displayName || (currentUser as any)?.name || user?.displayName || "Seseorang";
    if (!selectedProject || !selectedTaskForDetail) return;
    const textToSend = (typeof customText === "string" ? customText : newCommentText).trim();
    if (!textToSend) return;

    try {
      await createTaskComment(selectedProject.id, selectedTaskForDetail.id, {
        text: textToSend,
        content: textToSend,
        authorId: activeUid || "guest",
        parentId: parentId || null,
      });

      // Parse mentions
      const mentionRegex = /@(\w+)/g;
      const mentions = Array.from(textToSend.matchAll(mentionRegex)).map((m) => m[1].toLowerCase());
      if (mentions.length > 0 && activeUid) {
        const mentionedUsers = projectMembers.filter(
          (m) => m?.username && mentions.includes(m?.username.toLowerCase()) && m.uid !== activeUid
        );
        for (const u of mentionedUsers) {
          await createNotification(u.uid, {
            senderId: activeUid,
            title: t("appShell.youWereMentioned"),
            message: `${authorName} me-mention Anda di komentar tugas "${selectedTaskForDetail.title}"`,
            type: "mention",
            relatedId: selectedTaskForDetail.id,
            projectId: selectedProject.id,
          });
        }
      }

      if (!customText) {
        setNewCommentText("");
      }
      fetchComments();
      setTasks((prev) =>
        prev.map((t) =>
          t.id === selectedTaskForDetail.id
            ? { ...t, commentsCount: (t.commentsCount || 0) + 1 }
            : t
        )
      );
    } catch (e: any) {
      console.error("Failed to add comment", e);
      toast.error(e?.message || "Gagal menambahkan komentar");
    }
  };

  if (loading) {
    return <GlobalSkeleton />;
  }

  if (isInitialDataLoading) {
    return <GlobalSkeleton />;
  }

  if (!isLoggedIn) {
    return (
      <AuthLayout
        variant="split"
        overlays={
          <>
            <Toaster position="top-right" richColors />
            <RateLimitIndicator />
            {/* Modal tabrakan sesi tunggal. */}
            <SingleLoginCollisionModal
              isOpen={showCollisionModal}
              activeSession={activeSessionData}
              onClose={() => {
                setShowCollisionModal(false);
                setPendingLoginCredentials(null);
              }}
              onForceLogout={() => {
                if (pendingLoginCredentials) {
                  handleManualLogin(
                    pendingLoginCredentials.username,
                    pendingLoginCredentials.password,
                    pendingLoginCredentials.remember,
                    true
                  );
                }
              }}
              isLoading={loading}
            />
          </>
        }
      >
        <AnimatePresence mode="wait">
          {hasilSso.jenis === "lengkapi" ? (
            <CompleteRegistrationScreen
              key="sso-lengkapi-view"
              email={hasilSso.email}
              onSelesai={bersihkanSso}
              onBatal={bersihkanSso}
            />
          ) : authView === "login" ? (
            <LoginScreen
              key="login-screen-view"
              onLogin={handleManualLogin}
              onRegisterClick={() => setAuthView("register")}
              loading={isAuthLoading}
              loadingText={loginStatusText}
            />
          ) : (
            <RegisterScreen
              key="register-screen-view"
              onRegister={handleRegister}
              onBackToLogin={() => setAuthView("login")}
            />
          )}
        </AnimatePresence>
      </AuthLayout>
    );
  }

  return (
    <PresenceProvider currentUser={currentUser} socket={socket} allUsers={allUsers}>
      <Toaster position="top-right" richColors closeButton duration={5000} />
      <RateLimitIndicator />
      {/* #563 — sambutan pertama: tugas sendiri yang lewat atau hampir tenggat. */}
      <ModalTenggatLogin sudahLogin={isLoggedIn} />
      <div className="min-h-dvh flex h-dvh bg-surface-sunken text-content transition-colors duration-200">
        {/* Backdrop Overlay for Mobile Sidebar */}
        <AnimatePresence>
          {isMobileMenuOpen && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="md:hidden bg-overlay/50 fixed inset-0 z-[45]"
              onClick={() => setIsMobileMenuOpen(false)}
            />
          )}
        </AnimatePresence>

        {/* Mobile Menu Button */}
        <button
          className="md:hidden p-2.5 min-w-11 min-h-11 flex items-center justify-center text-content-muted z-50 absolute top-4 left-4"
          onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
        >
          <Menu className="w-6 h-6" />
        </button>

        {/* Sidebar - MODULARIZED */}
        <Sidebar
          isMobileMenuOpen={isMobileMenuOpen}
          setIsMobileMenuOpen={setIsMobileMenuOpen}
          isSidebarCollapsed={isSidebarCollapsed}
          setIsSidebarCollapsed={setIsSidebarCollapsed}
          userRole={effectiveRole}
          currentUserProfile={currentUserProfile}
          setIsNewProjectModalOpen={setIsNewProjectModalOpen}
          projects={projects}
          selectedProject={selectedProject}
          setSelectedProject={setSelectedProject}
          currentView={currentView}
          setCurrentView={setCurrentView}
          hasPermission={hasPermission}
          currentUser={currentUser}
          user={user}
        />

        {/* Live Chat Widget */}
        <LiveChatWidget socket={socket} currentUser={currentUserProfile} allUsers={allUsers} />

        {/* Client-Side Session Expiry Warning System */}
        <SessionExpiryWarning
          isLoggedIn={isLoggedIn}
          currentUser={currentUser}
          onLogout={handleLogout}
          onSessionExtended={(newUser) => {
            setCurrentUser(newUser);
            setCurrentUserProfile(newUser);
            safeLocalStorage.setItem("sessionUser", JSON.stringify(newUser));
          }}
        />

        {/* Main Content */}
        <div className="flex-1 flex flex-col overflow-hidden relative">
          <div className="absolute inset-0 bg-surface-sunken/50 backdrop-blur-3xl z-[-1]" />

          {/* Global Top Header Bar */}
          {/* #445 — border-b seperti Velzon: garis antara topbar dan PageHeader */}
          {/* #729 — ANGGARAN STACKING, ditulis sekali di sini dan dipatuhi semua
              layar: krom aplikasi (bar ini) berada DI ATAS setiap sticky konten
              (tertinggi hari ini kepala tabel z-30, #606); scrim sidebar mobile
              di atas bar ini supaya bar ikut redup saat laci terbuka; sidebar dan
              overlay modal tetap paling atas. Bar ini flex item, jadi z-indexnya
              menjadi LANGIT-LANGIT bagi anak-anaknya — karena itu menu-menu
              topbar (profil, notifikasi, web apps, More) #672 dirender lewat
              portal ke document.body di z-[44]: di atas bar dan sticky konten,
              di bawah scrim (z-[45]) dan modal (z-50). */}
          <header
            className="flex items-center justify-between w-full px-4 md:px-5 py-2 bg-surface-raised border-b border-border-divider shrink-0 pl-14 md:pl-5 text-content-strong transition-all z-40"
            data-shell-divider
          >
            <div className="flex items-center gap-3 min-w-0">
              {selectedProject &&
              ![
                "userDetail",
                "users",
                "master",
                "auditLog",
                "auditLogs",
                "dbExplorer",
                "explorer",
                "settings",
                "settingsIntegration",
                "configuration",
              ].includes(currentView as string) ? (
                <>
                  <h2
                    className="text-[13px] md:text-sm font-medium text-content truncate text-ellipsis whitespace-nowrap max-w-[min(42vw,11rem)] sm:max-w-[300px] md:max-w-none"
                    title={selectedProject.name}
                  >
                    {selectedProject.name}
                  </h2>
                  <div
                    data-shell-divider
                    className="h-3.5 w-px border-l border-border-divider mx-1 shrink-0"
                  />
                  <HeaderAvatarGroup
                    allUsers={allUsers}
                    currentUserUid={currentUser?.uid || currentUser?.id}
                  />
                </>
              ) : null}
            </div>

            {/* Area Ikon Navigasi Kanan — #392: di HP Settings/bahasa/tema masuk menu overflow */}
            <div className="flex items-center gap-1 sm:gap-2">
              {/* Desktop md+: Settings + Language + Theme */}
              <div className="hidden md:flex items-center gap-2">
                {selectedProject &&
                  hasPermission(
                    userRoleForProject,
                    "configuration",
                    "read",
                    selectedProject?.ownerId === (currentUser?.uid || user?.uid),
                    currentUserProfile?.permissions
                  ) && (
                    <button
                      onClick={() => {
                        setEditingProject(selectedProject);
                        setIsEditProjectModalOpen(true);
                      }}
                      className="p-1.5 md:min-w-0 md:min-h-0 min-w-11 min-h-11 flex items-center justify-center hover:bg-surface-sunken rounded-md text-content-subtle hover:text-content-secondary group transition-all"
                      title={t("common.projectSettings")}
                    >
                      <Settings className="w-4 h-4 group-hover:rotate-90 transition-transform" />
                    </button>
                  )}

                <button
                  onClick={toggleFullscreen}
                  className="hidden sm:flex p-1.5 md:min-w-0 md:min-h-0 items-center justify-center text-content-subtle hover:text-primary hover:bg-surface-sunken rounded-md transition-all"
                  title={isFullscreen ? t("common.exitFullscreen") : t("common.fullscreen")}
                >
                  {isFullscreen ? (
                    <Minimize2 className="w-4 h-4" />
                  ) : (
                    <Maximize className="w-4 h-4" />
                  )}
                </button>

                <LanguageSwitcher />

                <WebAppsDropdown />

                <button
                  onClick={toggleTheme}
                  className="p-1.5 md:min-w-0 md:min-h-0 min-w-11 min-h-11 flex items-center justify-center text-content-subtle hover:text-content-strong hover:bg-surface-sunken rounded-md transition-all cursor-pointer relative"
                  title={isDarkMode() ? t("appShell.toLightMode") : t("appShell.toDarkMode")}
                  aria-label={isDarkMode() ? t("appShell.toLightMode") : t("appShell.toDarkMode")}
                >
                  {isDarkMode() ? (
                    <Sun className="w-4 h-4 text-warning transition-transform hover:rotate-45 duration-200" />
                  ) : (
                    <Moon className="w-4 h-4 text-content-body transition-transform hover:-rotate-12 duration-200" />
                  )}
                </button>
              </div>

              {/* HP: satu tombol More untuk Settings / bahasa / apps / tema */}
              <div className="relative md:hidden" ref={headerMoreRef}>
                <button
                  type="button"
                  onClick={() => setIsHeaderMoreOpen((o) => !o)}
                  className="p-2.5 min-w-11 min-h-11 flex items-center justify-center text-content-subtle hover:text-content-strong hover:bg-surface-sunken rounded-full transition-all cursor-pointer"
                  title={t("appShell.moreActions", "Lainnya")}
                  aria-label={t("appShell.moreActions", "Lainnya")}
                  aria-expanded={isHeaderMoreOpen}
                >
                  <MoreHorizontal className="w-5 h-5" />
                </button>
                {/* #672 — panel lewat portal ke document.body; klik-di-luar
                    ditangani TopbarMenuPortal (ref pemicu + ref panel). */}
                {isHeaderMoreOpen && (
                  <TopbarMenuPortal
                    open={isHeaderMoreOpen}
                    onClose={() => setIsHeaderMoreOpen(false)}
                    triggerRef={headerMoreRef}
                    className="z-[44] min-w-[11rem] rounded-lg border border-border-panel-divider bg-surface shadow-soft-lg py-1"
                  >
                    {selectedProject &&
                      hasPermission(
                        userRoleForProject,
                        "configuration",
                        "read",
                        selectedProject?.ownerId === (currentUser?.uid || user?.uid),
                        currentUserProfile?.permissions
                      ) && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingProject(selectedProject);
                            setIsEditProjectModalOpen(true);
                            setIsHeaderMoreOpen(false);
                          }}
                          className="w-full flex items-center gap-2.5 px-3 min-h-11 text-left text-xs text-content-body hover:bg-surface-sunken cursor-pointer"
                        >
                          <Settings className="w-4 h-4 shrink-0" />
                          {t("common.projectSettings")}
                        </button>
                      )}
                    <div className="flex items-center gap-2.5 px-3 min-h-11">
                      <span className="text-xs text-content-muted shrink-0 w-16">
                        {t("common.language", "Bahasa")}
                      </span>
                      <LanguageSwitcher />
                    </div>
                    <div className="flex items-center gap-2.5 px-3 min-h-11">
                      <span className="text-xs text-content-muted shrink-0 w-16">
                        {t("appShell.webApps", "Web Apps")}
                      </span>
                      <WebAppsDropdown />
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        toggleTheme();
                        setIsHeaderMoreOpen(false);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 min-h-11 text-left text-xs text-content-body hover:bg-surface-sunken cursor-pointer"
                    >
                      {isDarkMode() ? (
                        <Sun className="w-4 h-4 text-warning shrink-0" />
                      ) : (
                        <Moon className="w-4 h-4 shrink-0" />
                      )}
                      {isDarkMode() ? t("appShell.toLightMode") : t("appShell.toDarkMode")}
                    </button>
                  </TopbarMenuPortal>
                )}
              </div>

              <div className="relative" ref={notificationsRef}>
                <button
                  onClick={() => setIsNotificationsOpen(!isNotificationsOpen)}
                  className="p-1.5 md:min-w-0 md:min-h-0 min-w-11 min-h-11 flex items-center justify-center text-content-subtle hover:text-violet-600 hover:bg-violet-500/10 rounded-md transition-all relative"
                  title={t("appShell.notifications")}
                >
                  <Bell className="w-4 h-4" />
                  {notifications.filter((n) => !n.read).length > 0 && (
                    <span className="absolute top-1 right-1 w-1.5 h-1.5 bg-rose-500 rounded-full ring-2 ring-surface"></span>
                  )}
                </button>

                <NotificationsDropdown
                  isNotificationsOpen={isNotificationsOpen}
                  setIsNotificationsOpen={setIsNotificationsOpen}
                  triggerRef={notificationsRef}
                  notifications={notifications}
                  currentUser={currentUser}
                  user={user}
                  markNotificationRead={markNotificationRead}
                  setCurrentView={setCurrentView}
                  setSelectedTaskForDetail={setSelectedTaskForDetail}
                  setIsTaskDetailModalOpen={setIsTaskDetailModalOpen}
                  setQaInitialStatusFilter={setQaInitialStatusFilter}
                  fetchNotifications={fetchNotifications}
                  tasks={tasks}
                />
              </div>

              {/* Velzon Top-Right User Profile Dropdown */}
              <UserProfileDropdown
                currentUser={currentUser}
                currentUserProfile={currentUserProfile}
                user={user}
                userRole={effectiveRole}
                masterData={masterData}
                onOpenProfile={() => bukaDetailPengguna(currentUserProfile || currentUser || user)}
                onOpenMessages={() => {
                  // Trigger socket or scroll to live chat if needed
                }}
                onOpenHelp={() => {
                  window.open("https://github.com", "_blank");
                }}
                handleLogout={handleLogoutRequest}
              />
            </div>
          </header>

          {/*
            Batas Suspense untuk lima tampilan yang kini dimuat malas (#293).
            Fallback-nya sengaja sama bentuknya dengan yang dipakai AppRoutes
            supaya perpindahan antar tampilan tidak terasa berbeda tergantung
            siapa yang merendernya.
          */}
          <Suspense
            fallback={
              <div className="flex-1 flex flex-col items-center justify-center bg-surface-sunken/50 p-8">
                <div className="h-8 w-8 animate-spin rounded-full border-2 border-border-subtle border-t-primary" />
                <p className="mt-3 text-sm text-content-muted">{t("appShell.loading")}</p>
              </div>
            }
          >
            {currentView === "userDetail" ? (
              <UserDetailView
                user={selectedUserForDetail}
                onBack={() => setCurrentView(previousView as any)}
                projects={projects}
                tasks={tasks}
                departments={masterData.filter((m) => m.type === "department")}
                positions={masterData.filter((m) => m.type === "position" || m.type === "jabatan")}
                masterData={masterData}
                currentUser={currentUser || currentUserProfile}
                activityLogs={activityLogs || []}
                onOpenTask={(task) => {
                  setSelectedTaskForDetail(task);
                  setCurrentView("issueDetail" as any);
                }}
                onUserUpdated={() => {
                  fetchProjects();
                }}
              />
            ) : currentView === "users" ? (
              /* Penjaga izin — item #161. `AdminUserPanel` tidak memeriksa izin
               sama sekali di dalamnya, dan cabang ini berada DI ATAS penjaga
               `selectedProject`, jadi apa pun yang berhasil menyetel
               `currentView` ke "users" langsung mendapat daftar SELURUH
               pengguna. Menyembunyikan menunya di sidebar bukan penjaga:
               menu hanya salah satu jalan masuk. */
              !hasPermission(
                effectiveRole,
                "userManagement",
                "read",
                false,
                currentUserProfile?.permissions
              ) ? (
                <div className="flex flex-col items-center justify-center w-full flex-1 p-8 text-center bg-surface-sunken">
                  <ShieldAlert className="w-16 h-16 text-danger mb-4" />
                  <h2 className="text-2xl font-medium text-content-strong mb-2">
                    {t("appShell.forbidden")}
                  </h2>
                  <p className="text-content-muted max-w-md">{t("appShell.forbiddenUsers")}</p>
                </div>
              ) : (
                <AdminUserPanel
                  projects={projects}
                  tasks={tasks}
                  masterData={masterData}
                  userRole={effectiveRole}
                  currentUserId={currentUser?.uid || user?.uid}
                  onAddUser={() => {}}
                  onRefreshProjects={fetchProjects}
                  onSelectUserForDetail={(u) => bukaDetailPengguna(u)}
                />
              )
            ) : currentView === "userSessions" ? (
              !hasPermission(
                effectiveRole,
                "userManagement",
                "read",
                false,
                currentUserProfile?.permissions
              ) ? (
                <div className="flex flex-col items-center justify-center w-full flex-1 p-8 text-center bg-surface-sunken">
                  <ShieldAlert className="w-16 h-16 text-danger mb-4" />
                  <h2 className="text-2xl font-medium text-content-strong mb-2">
                    {t("appShell.forbidden")}
                  </h2>
                  <p className="text-content-muted max-w-md">{t("appShell.forbiddenUsers")}</p>
                </div>
              ) : (
                <UserSessionsPanel
                  userRole={effectiveRole}
                  currentUserId={currentUser?.uid || user?.uid}
                />
              )
            ) : currentView === "master" ? (
              <MasterDataPanel
                projects={projects}
                tasks={tasks}
                masterData={masterData}
                userRole={effectiveRole}
                currentUserProfile={currentUserProfile!}
                hasPermission={hasPermission}
                onRefresh={fetchMasterData}
              />
            ) : selectedProject ? (
              <React.Fragment>
                <AnimatePresence mode="wait">
                  <motion.div
                    key={currentView + (selectedProject?.id || "")}
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -12 }}
                    transition={{ duration: 0.12, ease: "easeOut" }}
                    className="flex-1 flex flex-col min-h-0 bg-surface-sunken transition-colors duration-200"
                  >
                    {currentView === "issueDetail" && (
                      <div className="w-full flex-1 flex flex-col p-3 md:p-4 min-h-0 overflow-hidden bg-surface-sunken text-left">
                        {/* #418 — full-page TaskDetail chrome = Card + title bar Velzon (bukan Modal overlay) */}
                        <div className="flex-1 flex flex-col min-h-0 surface-panel bg-surface border border-border-panel-divider rounded-lg shadow-soft overflow-hidden">
                          <div className="px-4 py-3 md:px-5 md:py-3.5 border-b border-border-divider bg-surface-sunken/40 flex items-center justify-between gap-4 shrink-0">
                            <div className="flex items-center gap-3 min-w-0">
                              <button
                                type="button"
                                onClick={() => setIsTaskDetailModalOpen(false)}
                                className="h-9 w-9 rounded-lg bg-surface border border-border-panel-divider text-content-secondary hover:bg-primary/10 hover:text-primary hover:border-primary/30 flex items-center justify-center transition-all shadow-2xs shrink-0"
                                title={t("appShell.back")}
                              >
                                <ArrowLeft className="w-4 h-4" />
                              </button>
                              <div className="min-w-0">
                                <div className="text-[11px] font-normal uppercase tracking-normal text-content-subtle">
                                  {t("issues.breadcrumbGroup", "PROJECT")} /{" "}
                                  {t("sidebar.issueList")}
                                </div>
                                <div className="flex items-center gap-2.5 mt-0.5 min-w-0">
                                  <h3 className="text-base font-semibold text-content-strong tracking-tight truncate">
                                    {t("appShell.issueDetails")}
                                  </h3>
                                  <span className="text-xs font-medium text-primary bg-primary/10 px-2.5 py-[3px] rounded-md border border-primary/30 shrink-0">
                                    {selectedTaskForDetail?.key || "TASK"}
                                  </span>
                                </div>
                              </div>
                            </div>
                          </div>

                          <div className="flex-1 overflow-auto bg-surface custom-scrollbar w-full h-full relative">
                            <TaskDetailModal
                              projectRole={
                                selectedProject && currentUser?.uid
                                  ? selectedProject.memberRoles?.[currentUser.uid]
                                  : undefined
                              }
                              isUpdatingTask={isUpdatingTask}
                              isOpen={true}
                              onClose={() => setIsTaskDetailModalOpen(false)}
                              task={selectedTaskForDetail}
                              tasks={tasks || []}
                              projectMembers={projectMembers || []}
                              masterData={masterData || []}
                              userRole={effectiveRole}
                              user={currentUser}
                              currentUserProfile={currentUserProfile!}
                              sprints={sprints || []}
                              updateTaskField={updateTaskField}
                              hasPermission={hasPermission}
                              activityLogs={activityLogs || []}
                              comments={comments || []}
                              newCommentText={newCommentText}
                              setNewCommentText={setNewCommentText}
                              handleAddComment={handleAddComment}
                              handleFileUpload={handleFileUpload}
                              handleRemoveAttachment={handleRemoveAttachment}
                              uploadProgress={uploadProgress}
                              isLoggedIn={!!currentUser}
                              handleQuickAddSubtask={handleQuickAddSubtask}
                              mentionState={mentionState}
                              handleSelectMention={handleSelectMention}
                              handleCommentChange={handleCommentChange}
                              removeTaskLink={removeTaskLink}
                              handleAddLinkedTask={handleAddLinkedTask}
                              handleRemoveLinkedTask={handleRemoveLinkedTask}
                              taskLinkTargetId={taskLinkTargetId}
                              setTaskLinkTargetId={setTaskLinkTargetId}
                              taskLinkRelation={taskLinkRelation}
                              setTaskLinkRelation={setTaskLinkRelation}
                              isAddingTaskLink={isAddingTaskLink}
                              setIsAddingTaskLink={setIsAddingTaskLink}
                              isAddingExternalLink={isAddingExternalLink}
                              setIsAddingExternalLink={setIsAddingExternalLink}
                              newExternalLinkTitle={newExternalLinkTitle}
                              setNewExternalLinkTitle={setNewExternalLinkTitle}
                              newExternalLinkUrl={newExternalLinkUrl}
                              setNewExternalLinkUrl={setNewExternalLinkUrl}
                              handleAddExternalLink={handleAddExternalLink}
                              removeExternalLink={removeExternalLink}
                              toggleBlockedStatus={toggleBlockedStatus}
                              handleSuggestStoryPoints={handleSuggestStoryPoints}
                              handleAddLink={handleAddLink}
                              newLinkTitle={newLinkTitle}
                              setNewLinkTitle={setNewLinkTitle}
                              newLinkUrl={newLinkUrl}
                              setNewLinkUrl={setNewLinkUrl}
                              isAddingLink={isAddingLink}
                              setIsAddingLink={setIsAddingLink}
                              deleteTask={deleteTask}
                            />
                          </div>
                        </div>
                      </div>
                    )}
                    <AppRoutes
                      currentView={currentView}
                      setCurrentView={setCurrentView}
                      selectedProject={selectedProject}
                      tasks={tasks}
                      sprints={sprints}
                      masterData={masterData}
                      projectMembers={projectMembers}
                      allUsers={allUsers}
                      activityLogs={activityLogs}
                      isUpdatingTask={isUpdatingTask}
                      setTasks={setTasks}
                      effectiveRole={userRoleForProject}
                      currentUser={currentUser}
                      currentUserProfile={currentUserProfile}
                      selectedTaskForDetail={selectedTaskForDetail}
                      expandedSprintId={expandedSprintId}
                      hasPermission={hasPermission}
                      updateTaskField={updateTaskField}
                      updateTaskStatus={updateTaskStatus}
                      handleQuickCreate={handleQuickCreate}
                      setSelectedTaskForDetail={setSelectedTaskForDetail}
                      setIsTaskDetailModalOpen={setIsTaskDetailModalOpen}
                      setIsNewTaskModalOpen={setIsNewTaskModalOpen}
                      deleteTask={deleteTask}
                      bulkDeleteTasks={bulkDeleteTasks}
                      fetchTasks={fetchTasks}
                      issueListPage={issueListPage}
                      setIssueListPage={setIssueListPage}
                      issueListSearch={issueListSearch}
                      setIssueListSearch={setIssueListSearch}
                      setIssueListFilters={setIssueListFilters}
                      issueListMeta={issueListMeta}
                      setExpandedSprintId={setExpandedSprintId}
                      setIsNewSprintModalOpen={setIsNewSprintModalOpen}
                      setIsEditSprintModalOpen={setIsEditSprintModalOpen}
                      setEditingSprint={setEditingSprint}
                      handleStartSprint={handleStartSprint}
                      handleCompleteSprint={handleCompleteSprint}
                      handleDeleteSprint={handleDeleteSprint}
                      handleDragEndPlanning={handleDragEndPlanning}
                      fetchMasterData={fetchMasterData}
                      fetchProjects={fetchProjects}
                      socket={socket}
                      qaInitialStatusFilter={qaInitialStatusFilter}
                      exportTasksToCSV={exportTasksToCSV}
                      safeFormat={safeFormat}
                      StyledDropdown={StyledDropdown}
                      updateProjectRole={updateProjectRole}
                      removeProjectMember={removeProjectMember}
                      onInviteMember={handleInviteMember}
                    />
                  </motion.div>
                </AnimatePresence>
              </React.Fragment>
            ) : projects.length === 0 ? (
              /* Belum tergabung di proyek MANA PUN — item #160. Kartu di bawah
               menyuruh memilih proyek dari sidebar, dan pada kondisi ini
               sidebar-nya justru kosong, jadi perintahnya mustahil dijalankan. */
              <WelcomeScreen
                /* Urutan field SENGAJA disamakan dengan footer sidebar
                 (`user?.displayName || currentUser?.displayName ||
                 currentUser?.username`). Sebelumnya sapaan memulai dari
                 `name`, yang kosong pada akun ini, sehingga sapaan jatuh ke
                 "azlanirwan" sementara footer di layar yang SAMA menampilkan
                 "alan Ir" — dua identitas untuk satu orang dalam satu
                 tatapan. */
                namaPengguna={
                  user?.displayName ||
                  currentUserProfile?.displayName ||
                  currentUser?.displayName ||
                  currentUserProfile?.name ||
                  currentUser?.name ||
                  currentUserProfile?.username ||
                  currentUser?.username ||
                  ""
                }
                onOpenProfile={() => bukaDetailPengguna(currentUserProfile || currentUser || user)}
                bolehBuatProyek={hasPermission(
                  effectiveRole,
                  "configuration",
                  "create",
                  false,
                  currentUserProfile?.permissions
                )}
                onCreateProject={() => setIsNewProjectModalOpen(true)}
              />
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center bg-surface-sunken/50 p-8 text-center">
                <div className="w-16 h-16 rounded-xl bg-primary/15 border border-primary/30 flex items-center justify-center text-primary mb-4 shadow-soft">
                  <FolderKanban className="w-8 h-8" />
                </div>
                <h3 className="text-xl font-medium text-content-strong mb-2">
                  {t("appShell.pickOrCreateProject")}
                </h3>
                <p className="text-sm text-content-muted max-w-md mb-6">
                  {hasPermission(
                    effectiveRole,
                    "configuration",
                    "create",
                    false,
                    currentUserProfile?.permissions
                  )
                    ? t("appShell.pickProjectHintAdmin")
                    : t("appShell.pickProjectHint")}
                </p>
                {/* Penjaga izin memakai pemeriksaan yang SAMA dengan tombol di
                  sidebar. Sebelumnya tombol ini tidak dijaga sama sekali,
                  sehingga pengguna biasa melihat ajakan membuat proyek yang
                  pasti ditolak backend. */}
                {hasPermission(
                  effectiveRole,
                  "configuration",
                  "create",
                  false,
                  currentUserProfile?.permissions
                ) && (
                  <button
                    onClick={() => setIsNewProjectModalOpen(true)}
                    className="btn-primary px-5 py-2.5 rounded-lg font-medium text-sm shadow-md shadow-primary/20 transition-all flex items-center gap-2"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{t("appShell.createNewProject")}</span>
                  </button>
                )}
              </div>
            )}
          </Suspense>
          {/*
            Gerbang wajib ganti kata sandi (#296).

            Dipasang di sini, DI DALAM cabang pengguna yang sudah masuk, supaya
            ia hanya muncul sesudah sesi benar-benar ada. Menaruhnya di akar
            akan membuatnya sempat berkedip saat aplikasi masih memulihkan
            sesi, dan kedipan itu justru terlihat seperti aplikasi rusak.

            Penandanya datang dari server (`mustChangePassword` di respons
            login), bukan dihitung di klien. Klien tidak tahu kapan kata sandi
            sementara diterbitkan, dan menebaknya di sini akan membuat penjaga
            ini gampang dilewati.
          */}
          {(currentUserProfile as any)?.mustChangePassword === true && (
            <WajibGantiKataSandiModal
              onKeluar={handleLogoutRequest}
              onGanti={async (kataSandiLama, kataSandiBaru) => {
                const hasil = await apiRequest("/api/auth/change-password", {
                  method: "POST",
                  body: { currentPassword: kataSandiLama, newPassword: kataSandiBaru },
                });
                if (hasil?.status !== "success") {
                  throw new Error(hasil?.message || t("gantiSandi.gagal"));
                }
                // Penanda dibersihkan di klien SESUDAH server memastikan
                // berhasil; membersihkannya lebih dulu akan menutup gerbang
                // ini walaupun penyimpanannya gagal.
                setCurrentUserProfile({
                  ...(currentUserProfile as any),
                  mustChangePassword: false,
                });
                setCurrentUser({ ...(currentUser as any), mustChangePassword: false });
                toast.success(t("gantiSandi.berhasil"));
              }}
            />
          )}

          {/* </main> */}

          {/* Modals */}
          <NewSprintModal
            isOpen={isNewSprintModalOpen}
            onClose={() => {
              setIsNewSprintModalOpen(false);
              setSelectedSprintBacklog(new Set());
            }}
            newSprintName={newSprintName}
            setNewSprintName={setNewSprintName}
            newSprintGoal={newSprintGoal}
            setNewSprintGoal={setNewSprintGoal}
            newSprintStartDate={newSprintStartDate}
            setNewSprintStartDate={setNewSprintStartDate}
            newSprintEndDate={newSprintEndDate}
            setNewSprintEndDate={setNewSprintEndDate}
            onSubmit={wrapAppSubmit("createSprint", handleCreateSprint)}
            isSubmitting={!!isSubmitting["createSprint"]}
          />

          <EditSprintModal
            isOpen={isEditSprintModalOpen}
            onClose={() => setIsEditSprintModalOpen(false)}
            editingSprint={editingSprint}
            setEditingSprint={setEditingSprint}
            onSubmit={wrapAppSubmit("updateSprint", handleUpdateSprint)}
            isSubmitting={!!isSubmitting["updateSprint"]}
          />

          <NewProjectModal
            isOpen={isNewProjectModalOpen}
            onClose={() => setIsNewProjectModalOpen(false)}
            newProjectName={newProjectName}
            setNewProjectName={setNewProjectName}
            newProjectKey={newProjectKey}
            setNewProjectKey={setNewProjectKey}
            newProjectDescription={newProjectDescription}
            setNewProjectDescription={setNewProjectDescription}
            onSubmit={wrapAppSubmit("createProject", handleCreateProject)}
            isSubmitting={!!isSubmitting["createProject"]}
          />

          {/* Keyboard Shortcuts Modal */}
          <KeyboardShortcutsModal
            isShortcutsModalOpen={isShortcutsModalOpen}
            setIsShortcutsModalOpen={setIsShortcutsModalOpen}
          />

          <NewTaskModal
            isOpen={isNewTaskModalOpen}
            onClose={() => setIsNewTaskModalOpen(false)}
            newTaskTitle={newTaskTitle}
            setNewTaskTitle={setNewTaskTitle}
            newTaskType={newTaskType}
            setNewTaskType={setNewTaskType}
            newTaskSprintId={newTaskSprintId}
            setNewTaskSprintId={setNewTaskSprintId}
            newTaskStatus={newTaskStatus}
            setNewTaskStatus={setNewTaskStatus}
            newTaskParentId={newTaskParentId}
            setNewTaskParentId={setNewTaskParentId}
            newTaskPriority={newTaskPriority}
            setNewTaskPriority={setNewTaskPriority}
            newTaskCategory={newTaskCategory}
            setNewTaskCategory={setNewTaskCategory}
            newTaskAssigneeId={newTaskAssigneeId}
            setNewTaskAssigneeId={setNewTaskAssigneeId}
            newTaskRelease={newTaskRelease}
            setNewTaskRelease={setNewTaskRelease}
            newTaskStoryPoints={newTaskStoryPoints}
            setNewTaskStoryPoints={setNewTaskStoryPoints}
            newTaskLabels={newTaskLabels}
            setNewTaskLabels={setNewTaskLabels}
            newTaskBusinessValue={newTaskBusinessValue}
            setNewTaskBusinessValue={setNewTaskBusinessValue}
            newTaskProjectRisk={newTaskProjectRisk}
            setNewTaskProjectRisk={setNewTaskProjectRisk}
            newTaskEnvironment={newTaskEnvironment}
            setNewTaskEnvironment={setNewTaskEnvironment}
            newTaskFigmaUrl={newTaskFigmaUrl}
            setNewTaskFigmaUrl={setNewTaskFigmaUrl}
            newTaskAcceptanceCriteria={newTaskAcceptanceCriteria}
            setNewTaskAcceptanceCriteria={setNewTaskAcceptanceCriteria}
            newTaskDescription={newTaskDescription}
            setNewTaskDescription={setNewTaskDescription}
            setNewTaskAttachments={setNewTaskAttachments}
            newTaskStartDate={newTaskStartDate}
            setNewTaskStartDate={setNewTaskStartDate}
            newTaskEndDate={newTaskEndDate}
            setNewTaskEndDate={setNewTaskEndDate}
            newTaskDueDate={newTaskDueDate}
            setNewTaskDueDate={setNewTaskDueDate}
            masterData={masterData}
            sprints={sprints}
            tasks={tasks}
            projectMembers={projectMembers}
            selectedProject={selectedProject}
            onSubmit={wrapAppSubmit("createTask", handleCreateTask)}
            isSubmitting={!!isSubmitting["createTask"]}
          />

          <EditProjectModal
            isOpen={isEditProjectModalOpen}
            onClose={() => setIsEditProjectModalOpen(false)}
            editingProject={editingProject}
            setEditingProject={setEditingProject}
            onSubmit={wrapAppSubmit("updateProject", handleUpdateProject)}
            isSubmitting={!!isSubmitting["updateProject"]}
            effectiveRole={effectiveRole}
            currentUser={currentUser}
            user={user}
            currentUserProfile={currentUserProfile}
            hasPermission={hasPermission}
            deleteProject={deleteProject}
            masterData={masterData}
          />

          {confirmAction?.isOpen && (
            <ConfirmationModal
              isOpen={confirmAction?.isOpen || false}
              onClose={() => setConfirmAction(null)}
              title={confirmAction?.title || "Konfirmasi Tindakan"}
              message={confirmAction?.message || ""}
              isLoading={confirmAction?.isLoading}
              onConfirm={async () => {
                if (confirmAction?.onConfirm) {
                  setConfirmAction((prev) => (prev ? { ...prev, isLoading: true } : prev));
                  try {
                    await confirmAction.onConfirm();
                  } catch (e) {
                    console.error("Action error:", e);
                  }
                }
                setConfirmAction(null);
              }}
              confirmText={
                confirmAction?.confirmText || (confirmAction?.isAlert ? "OK" : "Ya, Lanjutkan")
              }
              cancelText={confirmAction?.cancelText || "Batal"}
              isAlert={confirmAction?.isAlert || false}
              kind={confirmAction?.kind}
              variant={
                confirmAction?.variant ||
                (confirmAction?.isAlert
                  ? "info"
                  : confirmAction?.title?.toLowerCase().includes("danger") ||
                      confirmAction?.title?.toLowerCase().includes("hapus") ||
                      confirmAction?.title?.toLowerCase().includes("delete") ||
                      confirmAction?.title?.toLowerCase().includes("terminate")
                    ? "danger"
                    : "warning")
              }
              closeOnBackdropClick={
                confirmAction?.closeOnBackdropClick ??
                !(
                  confirmAction?.variant === "danger" ||
                  confirmAction?.title?.toLowerCase().includes("danger") ||
                  confirmAction?.title?.toLowerCase().includes("hapus") ||
                  confirmAction?.title?.toLowerCase().includes("delete") ||
                  confirmAction?.title?.toLowerCase().includes("terminate")
                )
              }
              iconSrc={confirmAction?.iconSrc}
              iconColors={confirmAction?.iconColors}
            />
          )}

          <ProfileEditModal
            isOpen={isProfileModalOpen}
            onClose={() => setIsProfileModalOpen(false)}
            userProfile={currentUser}
            onProfileUpdated={(updatedProfile: any) => {
              if (currentUser) {
                // Nilai avatar diseragamkan ke ketiga kunci sebelum digabung,
                // sehingga tidak ada kunci basi yang tertinggal apa pun bentuk
                // payload yang dikirim modal.
                const avatarBaru =
                  updatedProfile?.avatar_url ??
                  updatedProfile?.photoURL ??
                  updatedProfile?.avatarUrl;
                const profilSeragam = avatarBaru
                  ? {
                      ...updatedProfile,
                      avatar_url: avatarBaru,
                      photoURL: avatarBaru,
                      avatarUrl: avatarBaru,
                    }
                  : updatedProfile;
                const newUser = { ...currentUser, ...profilSeragam };
                setCurrentUser(newUser);
                setCurrentUserProfile(newUser);
                safeLocalStorage.setItem("sessionUser", JSON.stringify(newUser));
                setAllUsers((prevUsers) =>
                  prevUsers.map((u) =>
                    u.id === newUser.id || u.uid === newUser.uid ? { ...u, ...profilSeragam } : u
                  )
                );
              }
            }}
          />

          {/* Mobile Bottom Navigation Bar (< 768px) */}
          <MobileBottomNav
            currentView={currentView}
            setCurrentView={setCurrentView}
            onOpenNewTask={() => setIsNewTaskModalOpen(true)}
          />
        </div>
      </div>
    </PresenceProvider>
  );
}

export default AppContainer;
