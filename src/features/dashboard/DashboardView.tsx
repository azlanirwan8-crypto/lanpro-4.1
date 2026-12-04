import { useTranslation } from "react-i18next";
import { safeLocalStorage } from "../../lib/safeStorage";
import React, { useEffect, useState, useMemo } from "react";
import { useReducedMotion } from "motion/react";
import { toast } from "sonner";
import { format, isSameDay } from "date-fns";
import {
  CheckCircle2,
  Activity,
  Zap,
  PackageOpen,
  Clock,
  TrendingUp,
  LayoutGrid,
  PieChartIcon,
  Users,
  ArrowUpRight,
  Minus,
  AlertTriangle,
  ShieldAlert,
  Target,
  RefreshCw,
} from "lucide-react";
import {
  ResponsiveContainer,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  BarChart,
  Bar,
  AreaChart,
  Area,
  LineChart,
  Line,
} from "recharts";
import { DashboardViewProps } from "./types";
import { useDashboard, COLORS } from "./hooks";
import { styles } from "./styles";
import { ensureDate } from "../../lib/utils";
import { cn } from "../../lib/utils";
import { warnaDariMaster } from "../../lib/warnaLabel";
import { kunciJenisIsu } from "../../lib/jenisIsu";
import {
  loadProjectMeetings,
  loadProjectDocuments,
  peekProjectMeetings,
  peekProjectDocuments,
} from "../../lib/moduleDataCache";
import { SidebarWidgetsStack } from "./components/SidebarWidgetsStack";
import { ResponsiveTable } from "../../components/ResponsiveTable";
import { StyledDropdown } from "../../components/ui/CommonComponents";
import { PageHeader } from "../../components/ui/PageHeader";
import { Card } from "../../components/ui/CoreUI";
import { TugasScopeToggle } from "../../components/ui/TugasScopeToggle";
import UserAvatar from "../../components/ui/UserAvatar";
import { useLingkupTugas } from "../../hooks/useLingkupTugas";
import { adalahTugasMilikSaya } from "../../lib/tugasSaya";
import { useProjectStore } from "../../store/stores";
import { keadaanDashboard } from "./lib/keadaanDashboard";
import { CoverageChart } from "./components/CoverageChart";
import { summarizeCoverage } from "./lib/summarizeCoverage";

export function DashboardView(props: DashboardViewProps) {
  const { t } = useTranslation();
  // #691 — MotionConfig reducedMotion="user" (main.tsx:149, #641) hanya memerintah
  // komponen motion/react. recharts menganimasikan lewat mesinnya sendiri, jadi
  // preferensi gerakan harus dibaca di sini supaya chart ikut diam.
  const reduceChartMotion = useReducedMotion() ?? false;
  // #693 — penanda fetch global yang SUDAH ditulis AppContainer untuk semua
  // modul. Dashboard tidak punya state fetch sendiri, jadi ia membacanya dari
  // sini; tidak ada props baru dan tidak ada `AppContainer` yang disentuh.
  const muatTugasGlobal = useProjectStore((s) => s.muatDaftarIsu);
  // #688 — SATU titik potong untuk seluruh agregat. Menyaring di tiap kartu akan
  // menghasilkan satu layar dengan dua ruang lingkup, persis cacat #129.
  const { lingkup, setLingkup, saring: saringLingkup } = useLingkupTugas(props.currentUser);
  // Referensinya harus stabil: `useDashboard` mengembalikan turunan yang dipakai
  // `useMemo`/`useEffect` di bawah, dan array baru tiap render akan membuat
  // seluruh agregat dihitung ulang (dan bisa berputar) walau tidak ada yang berubah.
  const tasksDalamLingkup = useMemo(() => saringLingkup(props.tasks), [props.tasks, saringLingkup]);

  /* #694 (A') — pilihan sprint dipindah ke ATAS titik potong, bukan digantung di
   * dua diagram. Sebelumnya `filteredTasks` hanya dibaca rincian jenis dan
   * status, sementara empat kartu KPI, Ringkasan Sprint, burndown, velocity dan
   * beban tim membaca feed yang tidak tersaring: memilih "Sprint X" mengubah
   * bagian bawah layar dan membiarkan "Total Tugas" di atas menghitung semua
   * sprint. Yang TIDAK ikut tersaring sengaja tinggal dua: riwayat velocity
   * lintas sprint dan panel yang menunjuk sprint tertentu — keduanya diberi
   * feed kedua (`tasksSemuaSprint`) oleh `useDashboard`, lihat #694.
   */
  const [selectedSprintFilter, setSelectedSprintFilter] = useState<string>("ALL");
  const sprintIdTerpilih = selectedSprintFilter === "ALL" ? null : selectedSprintFilter;
  const tasksTersaring = useMemo(
    () =>
      sprintIdTerpilih
        ? tasksDalamLingkup.filter((t) => String(t.sprintId || "") === sprintIdTerpilih)
        : tasksDalamLingkup,
    [tasksDalamLingkup, sprintIdTerpilih]
  );

  const {
    tasks,
    dueSoonTasks,
    overdueTasks,
    completedTasks,
    inProgressTasks,
    totalTasks,
    completionPercentage,
    activeSprint,
    sprintAcuan,
    sprintProgress,
    sprintTotalTasks,
    sprintCompletedTasks,
    sprintDaysLeft,
    blockedTasks,
    priorityData,
    statusData,
    categoryData,
    workloadData,
    teamWorkloadData,
    sprintWorkloadData,
    burndownData,
    last7DaysData,
    weeklyVelocity,
    buildRangeActivity,
    velocityData,
    estimationAccuracyData,
    estimationStats,
  } = useDashboard({
    ...props,
    tasks: tasksTersaring,
    tasksSemuaSprint: tasksDalamLingkup,
    sprintIdTerpilih,
  });

  const coverage = useMemo(() => {
    const projectId = props.selectedProject?.id;
    const inProject = (item: { projectId: string }) => item.projectId === projectId;
    return summarizeCoverage(
      props.tasks.filter(inProject),
      tasksDalamLingkup.filter(inProject),
      props.sprints.filter(inProject),
      props.masterData || []
    );
  }, [props.selectedProject?.id, props.tasks, props.sprints, props.masterData, tasksDalamLingkup]);
  const coverageRows = [...coverage.sprints, ...coverage.releases];
  const coverageMaximum = coverageRows.reduce(
    (max, row) => Math.max(max, row.total + row.epics),
    1
  );

  // 1. KODE REFACTOR AGREGASI DATA (REACT / HELPER FUNCTION)
  const myPersonalMetrics = useMemo(() => {
    const currentUser = props.currentUser;
    if (!currentUser) {
      return {
        myTasks: [],
        myTodayTasks: [],
        total: 0,
        completed: 0,
        inProgress: 0,
        overdue: 0,
        completionPercentage: 0,
        statusData: [],
      };
    }

    // #688 — predikat kepemilikan dipindah ke src/lib/tugasSaya. Versi lama hanya
    // membandingkan `assigneeId`/`assigneeEmail` sehingga task multi-assignee
    // (kolom `assignees`) hilang dari metrik, dan `currentUserId` yang undefined
    // membuat `t.assigneeId === undefined` ikut benar untuk task tanpa assignee
    // di data yang menyimpan field-nya sebagai undefined.
    const myTasks = tasks.filter((t) => adalahTugasMilikSaya(t, currentUser));

    const now = new Date();

    // Total Denominator
    const total = myTasks.length;

    // Task categories
    const completedTasks = myTasks.filter(
      (t) => t.status?.toLowerCase() === "done" || t.status?.toLowerCase() === "selesai"
    );
    const completed = completedTasks.length;

    const inProgressTasks = myTasks.filter(
      (t) => !["done", "selesai", "backlog"].includes(t.status?.toLowerCase() || "")
    );
    const inProgress = inProgressTasks.length;

    const overdueTasks = myTasks.filter(
      (t) =>
        !["done", "selesai"].includes(t.status?.toLowerCase() || "") &&
        t.endDate &&
        ensureDate(t.endDate).getTime() < now.getTime()
    );
    const overdue = overdueTasks.length;

    const completionPercentage = total === 0 ? 0 : Math.round((completed / total) * 100);

    // Today's task logic
    const myTodayTasks = myTasks.filter((t) => {
      let isDueToday = false;
      if (t.dueDate || t.endDate) {
        const dateToUse = t.dueDate ? ensureDate(t.dueDate) : ensureDate(t.endDate!);
        isDueToday = isSameDay(dateToUse, now);
      }
      const isActive = !["done", "archive", "closed", "canceled", "selesai"].includes(
        t.status?.toLowerCase() || ""
      );
      return isDueToday || isActive;
    });

    const statusMap: Record<string, number> = {};
    myTodayTasks.forEach((t) => {
      const s = t.status || "To Do";
      statusMap[s] = (statusMap[s] || 0) + 1;
    });

    const todayTotal = myTodayTasks.length;

    const statusData = Object.entries(statusMap)
      .sort((a, b) => b[1] - a[1])
      .map(([name, count], i) => ({
        name,
        current_count: count,
        total_count: todayTotal,
        color_code: COLORS[i % COLORS.length],
      }));

    return {
      myTasks,
      myTodayTasks,
      total,
      completed,
      inProgress,
      overdue,
      completionPercentage,
      statusData,
    };
  }, [tasks, props.currentUser]);

  const formattedStatusData = myPersonalMetrics.statusData;

  const [filterRentang, setFilterRentang] = useState<"ALL" | "1M" | "6M" | "1Y">("ALL");

  /** #342 — filter rentang menggerakkan deret tren (bukan hanya gaya tombol). */
  const rangedTrendData = useMemo(() => {
    if (filterRentang === "ALL") return last7DaysData;
    if (filterRentang === "1M") return buildRangeActivity(30);
    if (filterRentang === "6M") return buildRangeActivity(90);
    return buildRangeActivity(90);
  }, [filterRentang, last7DaysData, buildRangeActivity]);

  const {
    selectedProject,
    setCurrentView,
    setSelectedTaskForDetail,
    setIsTaskDetailModalOpen,
    projectMembers,
    activityLogs,
    userRole,
    currentUser,
  } = props;

  const cardStyleClass = (id: string) => {
    const isStacked = [
      "sdlc",
      "sprint-banner",
      "sprint-user-tasks",
      "velocity-bar",
      "velocity-line",
      "sidebar-widgets-stack",
    ].includes(id);
    const heightClass = isStacked ? "h-auto" : "h-full";

    if (id === "sdlc") {
      return cn(
        heightClass,
        "flex flex-col rounded-lg transition-all duration-300 relative w-full bg-surface-inverse-strong border border-border-inverse text-content-inverse shadow-2xl pb-8 overflow-y-auto no-scrollbar"
      );
    }
    if (id === "sidebar-widgets-stack") {
      return cn(
        heightClass,
        "flex flex-col rounded-lg surface-panel bg-surface border border-border-divider text-content-strong shadow-soft p-6 transition-all duration-300 relative overflow-hidden"
      );
    }
    if (id === "sprint-banner") {
      return cn(
        heightClass,
        "flex flex-col rounded-lg transition-all duration-300 relative bg-transparent overflow-hidden"
      );
    }
    if (id === "velocity-bar" || id === "velocity-line") {
      return cn(
        heightClass,
        "flex flex-col rounded-lg bg-surface-inverse-strong border border-border-inverse text-content-inverse shadow-xl p-5 hover:border-border-inverse transition-all duration-300 relative overflow-hidden"
      );
    }
    return cn(
      heightClass,
      "flex flex-col rounded-lg transition-all duration-300 relative surface-panel border border-border-divider bg-surface text-content-strong shadow-soft p-6 overflow-hidden"
    );
  };

  // #688 — daftar ini memang selalu personal; yang berubah hanya KUNCINYA.
  // Versi lama membandingkan `assigneeId === currentUser.uid` saja, sehingga
  // penugasan lewat email dan multi-assignee tidak pernah muncul di sini.
  const myActiveTasks = useMemo(() => {
    if (!currentUser) return [];
    return tasks.filter(
      (t) =>
        adalahTugasMilikSaya(t, currentUser) &&
        !["done", "archive", "closed", "canceled"].includes(t.status?.toLowerCase() || "")
    );
  }, [tasks, currentUser]);

  const sprintFilterOptions = useMemo(() => {
    const allOption = {
      id: "ALL",
      label: t("dashboard.allSprints", { count: tasks.length }),
      icon: "Layers",
      color: "#6366F1",
    };
    const list = props.sprints.map((s) => ({
      id: s.id,
      label: s.name,
      icon:
        s.status === "active" ? "Flame" : s.status === "completed" ? "CheckCircle2" : "Calendar",
      color: s.status === "active" ? "#F97316" : s.status === "completed" ? "#10B981" : "#3B82F6",
    }));
    return [allOption, ...list];
  }, [props.sprints, tasks.length, t]);

  const [meetings, setMeetings] = useState<any[]>(() => {
    if (!selectedProject) return [];
    const uid = currentUser?.uid || "guest";
    return peekProjectMeetings(selectedProject.id, uid)?.slice(0, 3) ?? [];
  });
  const [documents, setDocuments] = useState<any[]>(() => {
    if (!selectedProject) return [];
    const uid = currentUser?.uid || "guest";
    return peekProjectDocuments(selectedProject.id, uid)?.slice(0, 3) ?? [];
  });

  const [waterfallGates, setWaterfallGates] = useState<
    Record<string, { approved: boolean; approvedBy: boolean | string; approvedAt: string }>
  >(() => {
    try {
      const saved = safeLocalStorage.getItem(`waterfall_gates_${selectedProject?.id || "default"}`);
      return saved
        ? JSON.parse(saved)
        : {
            requirements: { approved: false, approvedBy: "", approvedAt: "" },
            design: { approved: false, approvedBy: "", approvedAt: "" },
            coding: { approved: false, approvedBy: "", approvedAt: "" },
            sit: { approved: false, approvedBy: "", approvedAt: "" },
            uat: { approved: false, approvedBy: "", approvedAt: "" },
            golive: { approved: false, approvedBy: "", approvedAt: "" },
          };
    } catch {
      return {
        requirements: { approved: false, approvedBy: "", approvedAt: "" },
        design: { approved: false, approvedBy: "", approvedAt: "" },
        coding: { approved: false, approvedBy: "", approvedAt: "" },
        sit: { approved: false, approvedBy: "", approvedAt: "" },
        uat: { approved: false, approvedBy: "", approvedAt: "" },
        golive: { approved: false, approvedBy: "", approvedAt: "" },
      };
    }
  });

  const [activeWaterfallTab, setActiveWaterfallTab] = useState<string>("requirements");

  const waterfallPhaseTaskCounts = useMemo(() => {
    const phases = {
      requirements: { total: 0, done: 0 },
      design: { total: 0, done: 0 },
      coding: { total: 0, done: 0 },
      sit: { total: 0, done: 0 },
      uat: { total: 0, done: 0 },
      golive: { total: 0, done: 0 },
    };

    tasks.forEach((t) => {
      const cat = (t.category || "").toLowerCase();
      const status = (t.status || "").toLowerCase();
      const isDone = status === "done" || status === "closed";

      if (
        cat.includes("req") ||
        cat.includes("analis") ||
        cat.includes("kebutuhan") ||
        cat.includes("initiation")
      ) {
        phases.requirements.total++;
        if (isDone) phases.requirements.done++;
      } else if (
        cat.includes("design") ||
        cat.includes("desain") ||
        cat.includes("arsitektur") ||
        cat.includes("architecture")
      ) {
        phases.design.total++;
        if (isDone) phases.design.done++;
      } else if (
        cat.includes("code") ||
        cat.includes("dev") ||
        cat.includes("pengembangan") ||
        cat.includes("rekayasa")
      ) {
        phases.coding.total++;
        if (isDone) phases.coding.done++;
      } else if (
        cat.includes("sit") ||
        cat.includes("integras") ||
        cat.includes("system test") ||
        cat.includes("interoperab")
      ) {
        phases.sit.total++;
        if (isDone) phases.sit.done++;
      } else if (
        cat.includes("uat") ||
        cat.includes("acceptance") ||
        cat.includes("pengujian") ||
        cat.includes("user test")
      ) {
        phases.uat.total++;
        if (isDone) phases.uat.done++;
      } else if (
        cat.includes("deploy") ||
        cat.includes("live") ||
        cat.includes("implementas") ||
        cat.includes("release")
      ) {
        phases.golive.total++;
        if (isDone) phases.golive.done++;
      }
    });

    return phases;
  }, [tasks]);

  useEffect(() => {
    if (!selectedProject) return;
    try {
      const saved = safeLocalStorage.getItem(`waterfall_gates_${selectedProject.id}`);
      if (saved) {
        setWaterfallGates(JSON.parse(saved));
      } else {
        setWaterfallGates({
          requirements: { approved: false, approvedBy: "", approvedAt: "" },
          design: { approved: false, approvedBy: "", approvedAt: "" },
          coding: { approved: false, approvedBy: "", approvedAt: "" },
          sit: { approved: false, approvedBy: "", approvedAt: "" },
          uat: { approved: false, approvedBy: "", approvedAt: "" },
          golive: { approved: false, approvedBy: "", approvedAt: "" },
        });
      }
    } catch (e) {
      console.error(e);
    }
  }, [selectedProject]);

  const handleToggleGate = (gateId: string) => {
    if (!selectedProject) return;
    const isAuthorized = userRole === "admin" || userRole === "manager" || userRole === "head";
    if (!isAuthorized) {
      toast.error(t("toast.gateApprovalDenied"));
      return;
    }

    const currentApproved = waterfallGates[gateId]?.approved;
    const updated = {
      ...waterfallGates,
      [gateId]: {
        approved: !currentApproved,
        approvedBy: !currentApproved
          ? currentUser?.displayName || currentUser?.username || "User Auth"
          : "",
        approvedAt: !currentApproved ? format(new Date(), "yyyy-MM-dd HH:mm") : "",
      },
    };

    setWaterfallGates(updated);
    safeLocalStorage.setItem(`waterfall_gates_${selectedProject.id}`, JSON.stringify(updated));
  };

  useEffect(() => {
    if (!selectedProject) return;
    const effectiveUserId = currentUser?.uid || "guest";
    const projectId = selectedProject.id;

    const cachedMeetings = peekProjectMeetings(projectId, effectiveUserId);
    const cachedDocuments = peekProjectDocuments(projectId, effectiveUserId);
    if (cachedMeetings) setMeetings(cachedMeetings.slice(0, 3));
    if (cachedDocuments) setDocuments(cachedDocuments.slice(0, 3));

    Promise.all([
      loadProjectMeetings(projectId, effectiveUserId, { limit: 3 }),
      loadProjectDocuments(projectId, effectiveUserId, { limit: 3 }),
    ])
      .then(([meetingResult, documentResult]) => {
        setMeetings(meetingResult.data.slice(0, 3));
        setDocuments(documentResult.data.slice(0, 3));
      })
      .catch(console.error);
  }, [selectedProject, currentUser]);

  /**
   * #730 — O1: baris kartu diambil dari baris `issue_type` MasterData dan tiap
   * tugas dihitung lewat `kunciJenisIsu`, supaya varian code/label/huruf/
   * tanda baca mendarat di ember yang sama. Sebelumnya lima nama harfiah
   * dipaku di sini dan setiap jenis lain dilipat diam-diam ke "Task" —
   * jenis buatan pemilik proyek tidak pernah punya baris sama sekali.
   */
  const taskTypeBreakdown = useMemo(() => {
    const master = props.masterData || [];
    const hitungan = new Map<string, number>();
    const namaMentah = new Map<string, string>();
    for (const t of tasks) {
      const mentah = t.type || "task";
      const kunci = kunciJenisIsu(master, mentah) || mentah.trim().toLowerCase();
      hitungan.set(kunci, (hitungan.get(kunci) || 0) + 1);
      if (!namaMentah.has(kunci)) namaMentah.set(kunci, mentah);
    }

    const kunciMaster = new Map<string, string>();
    for (const m of master) {
      if (m.type !== "issue_type") continue;
      const acuan = m.code || m.label;
      const kunci = kunciJenisIsu(master, acuan) || acuan.trim().toLowerCase();
      if (!kunciMaster.has(kunci)) kunciMaster.set(kunci, m.label);
    }

    /** #564 — legenda ikut warna label di layar lain; dulu hex lokal di sini. */
    const hexJenis = (nama: string) => warnaDariMaster(master, "issue_type", nama);

    const totalScopeCount = tasks.length;
    const persen = (value: number) =>
      totalScopeCount ? Math.round((value / totalScopeCount) * 100) : 0;

    const baris: { name: string; value: number; color: string; pct: number }[] = [];
    for (const [kunci, label] of kunciMaster) {
      const value = hitungan.get(kunci) || 0;
      baris.push({ name: label, value, color: hexJenis(label), pct: persen(value) });
    }
    /* Jenis yang hidup di tugas tetapi tidak dikenal master tetap mendapat
       barisnya sendiri (meniru kartu status): nol karena lipat adalah bug,
       nol karena memang tiada adalah jujur. */
    for (const [kunci, value] of hitungan) {
      if (kunciMaster.has(kunci)) continue;
      const name = namaMentah.get(kunci) || kunci;
      baris.push({ name, value, color: hexJenis(name), pct: persen(value) });
    }
    return baris;
  }, [tasks, props.masterData]);

  const statusBreakdown = useMemo(() => {
    const scopeTasks = tasks;
    const statusMap: Record<string, number> = {
      "To Do": 0,
      "In Progress": 0,
      "In Review": 0,
      Done: 0,
      Blocked: 0,
    };
    scopeTasks.forEach((t) => {
      const s = t.status || "To Do";
      if (statusMap[s] !== undefined) statusMap[s]++;
      else statusMap[s] = (statusMap[s] || 0) + 1;
    });

    const totalScopeCount = Object.values(statusMap).reduce((a, b) => a + b, 0);

    return Object.entries(statusMap).map(([name, value]) => ({
      name,
      value,
      pct: totalScopeCount ? Math.round((value / totalScopeCount) * 100) : 0,
      /** #564 — dulu "In Progress" biru dan "In Review" ungu di sini, sementara
       *  daftar isu memperlihatkan warna lain untuk label yang sama. */
      color: warnaDariMaster(props.masterData, "status", name),
    }));
  }, [tasks, props.masterData]);

  const epicsList = useMemo(() => {
    const epicTasks = tasks.filter(
      (t) => t.type?.toLowerCase() === "epic" || t.category?.toLowerCase() === "epic"
    );
    return epicTasks.map((epic) => {
      const epicIdStr = String(epic.id || "").toLowerCase();
      const epicKeyStr = String(epic.key || "").toLowerCase();
      const childTasks = tasks.filter((t) => {
        const pId = String(t.parentId || "").toLowerCase();
        const eId = String((t as any).epicId || "").toLowerCase();
        const lId = String((t as any).linkedEpicId || "").toLowerCase();
        return (
          (pId && (pId === epicIdStr || pId === epicKeyStr)) ||
          (eId && (eId === epicIdStr || eId === epicKeyStr)) ||
          (lId && (lId === epicIdStr || lId === epicKeyStr))
        );
      });
      const childTotal = childTasks.length;
      const childCompleted = childTasks.filter(
        (t) => t.status === "Done" || t.status === "Selesai"
      ).length;
      const progress =
        childTotal === 0
          ? epic.status === "Done" || epic.status === "Selesai"
            ? 100
            : 0
          : Math.round((childCompleted / childTotal) * 100);
      return {
        id: epic.id,
        key: epic.key,
        title: epic.title,
        status: epic.status,
        endDate: epic.endDate,
        childTotal,
        childCompleted,
        progress,
      };
    });
  }, [tasks]);

  const timeTrackingStats = useMemo(() => {
    let totalEst = 0;
    let totalLog = 0;
    tasks.forEach((t) => {
      totalEst += Number(t.estimatedHours) || Number(t.storyPoints) || 0;
      totalLog += Number(t.loggedHours) || 0;
    });
    const diff = totalEst - totalLog;
    const accuracy =
      totalEst === 0 ? 100 : Math.min(100, Math.round((totalLog / (totalEst || 1)) * 100));
    return { totalEst, totalLog, diff, accuracy };
  }, [tasks]);

  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return t("dashboard.greetingMorning");
    if (hour < 18) return t("dashboard.greetingAfternoon");
    return t("dashboard.greetingNight");
  };

  const realVelocityChartData = useMemo(() => {
    if (velocityData && velocityData.length > 0) return velocityData;
    // #694 (A') — `sprintTotalTasks`/`sprintCompletedTasks` sudah mengikuti
    // sprint yang DITUNJUK, jadi nama di batang cadangan ini harus sumber yang
    // sama; memakai `activeSprint` di sini mencetak nama sprint aktif di atas
    // angka sprint yang sedang dipilih.
    if (sprintAcuan) {
      return [
        {
          name: sprintAcuan.name,
          Planned: sprintTotalTasks,
          Completed: sprintCompletedTasks,
        },
      ];
    }
    return [
      {
        name: t("dashboard.allTasks"),
        Planned: totalTasks,
        Completed: completedTasks.length,
      },
    ];
  }, [
    velocityData,
    sprintAcuan,
    sprintTotalTasks,
    sprintCompletedTasks,
    totalTasks,
    completedTasks,
  ]);

  // #693 — satu keadaan untuk empat sebab layar ini kosong atau basi.
  const keadaan = keadaanDashboard({ muat: muatTugasGlobal, totalTugas: totalTasks });

  return (
    <div className={styles.container}>
      {/* #446/#485 — PageHeader salam kiri; filter sprint + chip Active di pojok kanan (actions) */}
      <PageHeader
        uppercase={false}
        breadcrumbs={[
          { label: t("dashboard.breadcrumbGroup", "PROJECT") },
          { label: t("nav.dashboard", "Dashboard"), current: true },
        ]}
        title={`${getGreeting()}, ${currentUser?.displayName || "Administrator"}!`}
        actions={
          <div className="flex flex-wrap items-center justify-end gap-2 min-w-0">
            <TugasScopeToggle value={lingkup} onChange={setLingkup} />
            <div className="w-full sm:w-auto sm:min-w-[180px] sm:max-w-[240px] min-w-0 shrink-0">
              <StyledDropdown
                value={selectedSprintFilter}
                onChange={(val) => setSelectedSprintFilter(val)}
                options={sprintFilterOptions}
                masterData={[]}
                className="w-full min-w-0"
                polos
                buttonClassName="h-7 w-full min-w-0 shadow-2xs px-2 text-[11px] font-medium text-content-body focus-visible:outline-2 focus-visible:outline-primary"
              />
            </div>

            <div className="flex items-center gap-1.5 bg-info/10 px-2 py-1 rounded-md border border-info/20 text-[11px] font-medium text-info-text min-w-0 max-w-full">
              <Zap className="w-3.5 h-3.5 text-info-text shrink-0" />
              <span className="truncate">
                {t("dashboard.activeSprintChip", {
                  name: activeSprint?.name || t("dashboard.noActiveSprint"),
                  days: sprintDaysLeft,
                })}
              </span>
            </div>
          </div>
        }
      />
      <div className={styles.wrapper}>
        {/* #693 — kegagalan fetch global dulu tidak pernah sampai ke layar ini:
            `AppContainer.tsx:1205`/`:1224` sudah menyetel penandanya, tetapi
            Dashboard hanya membaca `props.tasks`, jadi proyek yang datanya tidak
            turun terbaca sebagai "0 tugas". Bentuk banner dan tombolnya mengikuti
            `IssueListView.tsx:422-443` (#689 d), bukan gaya baru. */}
        {keadaan === "galat-kosong" || keadaan === "galat-basi" ? (
          <div
            role="alert"
            data-testid="dashboard-galat-muat"
            className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 mb-6 rounded-md border border-border-panel-divider bg-surface-sunken"
          >
            <div>
              <p className="text-xs font-medium text-content-strong">
                {keadaan === "galat-kosong"
                  ? t("dashboard.loadFailedTitle")
                  : t("dashboard.refreshFailedTitle")}
              </p>
              <p className="text-[11px] text-content-subtle">{t("dashboard.loadFailedHint")}</p>
            </div>
            <button
              type="button"
              data-testid="dashboard-coba-lgi"
              onClick={() => props.fetchTasks?.()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-border-panel-divider bg-surface text-xs font-medium text-content-strong hover:bg-surface-muted cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              {t("dashboard.retry")}
            </button>
          </div>
        ) : keadaan === "memperbarui" ? (
          <p
            role="status"
            data-testid="dashboard-memperbarui"
            className="mb-3 text-[11px] text-content-subtle"
          >
            {t("dashboard.refreshPending")}
          </p>
        ) : null}

        {keadaan === "memuat-pertama" ? (
          <div
            role="status"
            aria-label={t("dashboard.loading")}
            data-testid="dashboard-memuat-kartu"
            className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5 mb-6"
          >
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className="surface-panel p-3 sm:p-5 rounded-lg border border-border-divider bg-surface shadow-2xs animate-pulse motion-reduce:animate-none"
              >
                <div className="h-2.5 w-16 rounded bg-surface-muted" />
                <div className="mt-3 h-6 w-12 rounded bg-surface-muted" />
                <div className="mt-4 pt-3 border-t border-border-faint">
                  <div className="h-2.5 w-20 rounded bg-surface-muted" />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5 mb-6">
            {/* Card 1: Total Tasks — putih + soft icon + hover lift (#415) */}
            <Card
              variant="panel"
              hoverLift
              className="p-3 sm:p-5 shadow-2xs flex flex-col justify-between relative overflow-hidden"
            >
              <div className="flex justify-between items-start">
                <div>
                  <span className="text-[11px] font-normal uppercase tracking-normal text-content-subtle">
                    {t("dashboard.totalTasks")}
                  </span>
                  <h3 className="text-2xl font-semibold text-content-strong mt-1">{totalTasks}</h3>
                </div>
                <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-lg bg-success/10 flex items-center justify-center text-success-text border border-success/20">
                  <CheckCircle2 className="w-4 h-4 sm:w-5 sm:h-5" />
                </div>
              </div>
              <div className="mt-4 flex items-center justify-between text-xs border-t border-border-faint pt-3">
                {/* #105 — panah NAIK hanya bila memang ada kenaikan. Saat 0%
                  tidak ada yang tumbuh, jadi ikonnya netral dan warnanya bukan
                  hijau "bertumbuh". */}
                <span
                  className={`flex items-center gap-1 font-medium ${
                    completionPercentage > 0 ? "text-success-text" : "text-content-muted"
                  }`}
                >
                  {completionPercentage > 0 ? (
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  ) : (
                    <Minus className="w-3.5 h-3.5" />
                  )}{" "}
                  {t("dashboard.percentDone", { percent: completionPercentage })}
                </span>
                <button
                  onClick={() => props.setCurrentView("board")}
                  className="text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/25 text-[11px] font-medium transition inline-flex items-center min-h-11 py-2"
                >
                  {t("dashboard.viewAllTasks")}
                </button>
              </div>
            </Card>

            {/* Card 2: Active tasks */}
            <Card
              variant="panel"
              hoverLift
              className="p-3 sm:p-5 shadow-2xs flex flex-col justify-between relative overflow-hidden"
            >
              <div className="flex justify-between items-start">
                <div>
                  <span className="text-[11px] font-normal uppercase tracking-normal text-content-muted">
                    {t("dashboard.runningTasks")}
                  </span>
                  <h3 className="text-2xl font-semibold text-content-strong mt-1">
                    {inProgressTasks.length}
                  </h3>
                </div>
                <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-lg bg-primary/10 flex items-center justify-center text-primary border border-primary/20">
                  <Activity className="w-4 h-4 sm:w-5 sm:h-5" />
                </div>
              </div>
              <div className="mt-4 flex items-center justify-between text-xs border-t border-border-faint pt-3">
                <span className="font-medium text-content-muted">
                  {t("dashboard.notDoneYet", { count: totalTasks - completedTasks.length })}
                </span>
                <button
                  onClick={() => props.setCurrentView("board")}
                  className="text-primary hover:text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-subtle text-[11px] font-medium transition inline-flex items-center min-h-11 py-2"
                >
                  {t("dashboard.viewActiveBoard")}
                </button>
              </div>
            </Card>

            {/* Card 3: Done — putih + soft primary icon */}
            <Card
              variant="panel"
              hoverLift
              className="p-3 sm:p-5 shadow-2xs flex flex-col justify-between relative overflow-hidden"
            >
              <div className="flex justify-between items-start">
                <div>
                  <span className="text-[11px] font-normal uppercase tracking-normal text-content-subtle">
                    {t("dashboard.doneTasks")}
                  </span>
                  <h3 className="text-2xl font-semibold text-content-strong mt-1">
                    {completedTasks.length}
                  </h3>
                </div>
                <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-lg bg-warning/15 flex items-center justify-center text-warning-text border border-warning/25">
                  <PackageOpen className="w-4 h-4 sm:w-5 sm:h-5" />
                </div>
              </div>
              <div className="mt-4 flex items-center justify-between text-xs border-t border-border-faint pt-3">
                {/* #105 — ikon pertumbuhan hanya saat memang ada kenaikan, DAN #692 —
                  kaki kartu ini tidak lagi mengulang persen yang sudah dibaca di
                  kartu Total. Dua kartu bersayap angka yang sama dengan label beda
                  membuat layar tidak bisa dibaca dalam tiga detik. */}
                <span
                  className={`flex items-center gap-1 font-medium ${
                    completionPercentage > 0 ? "text-success-text" : "text-content-muted"
                  }`}
                >
                  {completionPercentage > 0 ? (
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  ) : (
                    <Minus className="w-3.5 h-3.5" />
                  )}
                  {t("dashboard.doneOfTotal", {
                    done: completedTasks.length,
                    total: totalTasks,
                  })}
                </span>
                <button
                  onClick={() => props.setCurrentView("board")}
                  className="text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/25 text-[11px] font-medium transition inline-flex items-center min-h-11 py-2"
                >
                  {t("dashboard.viewDoneListLink")}
                </button>
              </div>
            </Card>

            {/* Card 4: Blocked — putih; angka danger hanya bila >0 */}
            <Card
              variant="panel"
              hoverLift
              className="p-3 sm:p-5 shadow-2xs flex flex-col justify-between relative overflow-hidden"
            >
              <div className="flex justify-between items-start">
                <div>
                  <span className="text-[11px] font-normal uppercase tracking-normal text-content-subtle">
                    {t("dashboard.blockedTasks")}
                  </span>
                  {/* #111 — nol berarti TIDAK ADA yang tersumbat, itu kabar baik.
                    Mewarnainya merah membuat pemindaian sekilas menyimpulkan ada
                    masalah. Merah hanya bila memang ada yang tersumbat. Token
                    `danger-text` menggantikan `rose-600`: §22.3 menyebut peran
                    TEKS berwarna milik `{aksen}-text`, dan `rose-600` hanya
                    mencapai 3,84 di mode gelap. */}
                  <h3
                    className={`text-2xl font-semibold mt-1 ${
                      blockedTasks.length + overdueTasks.length > 0
                        ? "text-danger-text"
                        : "text-content-strong"
                    }`}
                  >
                    {blockedTasks.length + overdueTasks.length}
                  </h3>
                </div>
                {/* Ikon menandai IDENTITAS kartu, bukan nilainya, jadi ia tetap
                  merah di keadaan mana pun — hanya tokennya yang diselaraskan. */}
                <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-lg bg-danger/10 flex items-center justify-center text-danger-text border border-danger/20">
                  <ShieldAlert className="w-4 h-4 sm:w-5 sm:h-5" />
                </div>
              </div>
              <div className="mt-4 flex items-center justify-between text-xs border-t border-border-faint pt-3">
                <span
                  className={`font-medium ${
                    blockedTasks.length + overdueTasks.length > 0
                      ? "text-danger-text"
                      : "text-content-muted"
                  }`}
                >
                  {t("dashboard.blockedOverdueChip", {
                    blocked: blockedTasks.length,
                    overdue: overdueTasks.length,
                  })}
                </span>
                <button
                  onClick={() => props.setCurrentView("board")}
                  className="text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/25 text-[11px] font-medium transition inline-flex items-center min-h-11 py-2"
                >
                  {t("dashboard.handleBlockersLink")}
                </button>
              </div>
            </Card>
          </div>
        )}

        <div className="space-y-6 text-left">
          <div className="grid gap-6 md:grid-cols-2">
            {(
              [
                ["sprint", coverage.sprints],
                ["release", coverage.releases],
              ] as const
            ).map(([kind, rows]) => (
              <Card key={kind} variant="panel" className="min-w-0 p-5">
                <CoverageChart
                  key={props.selectedProject?.id}
                  title={t(
                    kind === "sprint" ? "dashboard.coverageSprint" : "dashboard.coverageRelease"
                  )}
                  rows={rows}
                  maximum={coverageMaximum}
                  canViewIssues={Boolean(props.canViewCoverageIssues)}
                />
              </Card>
            ))}
          </div>
          <div className="grid gap-6 lg:grid-cols-3">
            {/* Priority Breakdown */}
            <Card variant="panel" hoverLift className="p-5 shadow-2xs space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-border-faint pb-3 gap-2">
                <h3 className="text-xs font-normal text-content-strong uppercase tracking-normal flex items-center gap-2">
                  <Zap className="w-4 h-4 text-warning-text" />
                  {t("dashboard.priorityBreakdown")}
                </h3>
                <button
                  onClick={() => props.setCurrentView("board")}
                  className="text-xs font-medium text-primary hover:underline inline-flex items-center min-h-11 py-2"
                >
                  {t("dashboard.filter")}
                </button>
              </div>

              <div className="space-y-3">
                {priorityData.map((p, idx) => {
                  const pct = totalTasks ? Math.round((p.value / totalTasks) * 100) : 0;
                  const color =
                    p.name === "Highest" || p.name === "High"
                      ? "#ef4444"
                      : p.name === "Medium"
                        ? "#f59e0b"
                        : "#3b82f6";
                  return (
                    <div key={idx} className="space-y-1">
                      <div className="flex justify-between text-xs font-medium">
                        <span className="text-content-body flex items-center gap-1.5">
                          <span
                            className="w-2 h-2 rounded-full"
                            style={{ backgroundColor: color }}
                          />
                          {t("rakit.priorityOf", { nama: p.name })}
                        </span>
                        <span className="text-content-strong font-medium">
                          {p.value} ({pct}%)
                        </span>
                      </div>
                      <div className="w-full h-1.5 bg-surface-muted rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-500 motion-reduce:transition-none"
                          style={{ width: `${pct}%`, backgroundColor: color }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>

            {/* Blocked & Overdue Watchlist */}
            <Card variant="panel" hoverLift className="p-5 shadow-2xs space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-border-faint pb-3 gap-2">
                <h3 className="text-xs font-normal text-content-strong uppercase tracking-normal flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-danger-text" />
                  {t("dashboard.blockedOverdueTitle")}
                </h3>
                <span className="text-[10px] leading-none font-medium text-danger-text bg-danger/10 px-2 py-[3px] rounded border border-danger/30">
                  {t("dashboard.needAction", { count: blockedTasks.length + overdueTasks.length })}
                </span>
              </div>

              <div className="space-y-2.5 max-h-[290px] overflow-y-auto custom-scrollbar pr-1">
                {[...blockedTasks, ...overdueTasks].map((issue, idx) => (
                  <button
                    type="button"
                    key={idx}
                    onClick={() => {
                      props.setSelectedTaskForDetail(issue);
                      props.setIsTaskDetailModalOpen(true);
                    }}
                    className="dashboard-task-card w-full text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary p-3 rounded-lg border border-border-divider bg-surface-sunken/50 hover:bg-surface hover:border-primary/30 transition cursor-pointer flex items-center justify-between gap-3 shadow-2xs group"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className="text-[11px] font-mono font-normal text-content-subtle uppercase">
                          {issue.key}
                        </span>
                        {issue.isBlocked && (
                          <span className="text-[10px] leading-none font-medium text-danger-text bg-danger/10 px-1.5 py-0.5 rounded border border-danger/30">
                            BLOCKED
                          </span>
                        )}
                      </span>
                      <span className="block text-xs font-medium text-content-strong truncate mt-0.5 group-hover:text-primary transition">
                        {issue.title}
                      </span>
                    </span>
                    <ArrowUpRight className="w-4 h-4 text-content-subtle group-hover:text-primary transition shrink-0" />
                  </button>
                ))}
                {blockedTasks.length === 0 && overdueTasks.length === 0 && (
                  <div className="py-4 text-center text-xs text-content-subtle italic">
                    {t("dashboard.noBlockedOverdue")}
                  </div>
                )}
              </div>
            </Card>

            {/* Sidebar Widgets Stack for remaining tools */}
            <SidebarWidgetsStack
              myActiveTasks={inProgressTasks}
              blockedTasks={blockedTasks}
              overdueTasks={overdueTasks}
              dueSoonTasks={dueSoonTasks}
              meetings={meetings}
              documents={documents}
              activityLogs={props.activityLogs || []}
              projectMembers={props.projectMembers || []}
              setSelectedTaskForDetail={props.setSelectedTaskForDetail}
              setIsTaskDetailModalOpen={props.setIsTaskDetailModalOpen}
              setCurrentView={props.setCurrentView}
            />
          </div>
          <div className="space-y-6">
            <details>
              <summary className="cursor-pointer text-sm font-normal">
                {t("dashboard.sprintDetails")}
              </summary>
              <Card variant="panel" hoverLift className="p-5 shadow-2xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
                  <div>
                    <h3 className="text-xs font-normal text-content-strong uppercase tracking-normal flex items-center gap-2">
                      <TrendingUp className="w-4 h-4 text-primary" />
                      {t("dashboard.sprintOverview")}
                    </h3>
                    {/* #694 (A') — batang velocity memang lintas sprint. Tanpa
                      baris ini, memilih satu sprint tampak seperti grafiknya
                      rusak karena ia satu-satunya yang tidak ikut berubah. */}
                    <p className="text-[11px] font-normal text-content-subtle mt-1">
                      {t("dashboard.velocityHistory")}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 bg-surface-muted p-1 rounded-md">
                    {(["ALL", "1M", "6M", "1Y"] as const).map((filter) => (
                      <button
                        key={filter}
                        onClick={() => setFilterRentang(filter)}
                        className={cn(
                          "px-3 py-2.5 min-h-11 min-w-11 inline-flex items-center justify-center rounded text-[11px] font-medium transition cursor-pointer",
                          filterRentang === filter
                            ? "bg-primary-surface text-content-inverse shadow-2xs"
                            : "text-content-secondary hover:text-content"
                        )}
                      >
                        {filter === "ALL" ? t("dashboard.rangeAll") : filter}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Sprint Sub-metrics Bar — #694 (A'): angka di bawah ini milik
                  sprint yang DITUNJUK (pilihan header, atau sprint aktif bila
                  header di "All Sprints"), jadi labelnya tidak boleh menyebut
                  "aktif" ketika yang dipilih sprint lain. */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-5 p-4 bg-surface-sunken rounded-lg border border-border-divider/60 ">
                  <div>
                    <span className="text-[11px] font-normal text-content-subtle uppercase">
                      {t("dashboard.sprintDitampilkan")}
                    </span>
                    <p className="text-sm font-normal text-content-strong mt-0.5 truncate">
                      {sprintAcuan?.name || t("dashboard.noActiveSprint")}
                    </p>
                  </div>
                  <div>
                    <span className="text-[11px] font-normal text-content-subtle uppercase">
                      {t("dashboard.sprintProgress")}
                    </span>
                    <p className="text-sm font-normal text-success-text mt-0.5">
                      {t("dashboard.sprintProgressValue", {
                        percent: sprintProgress,
                        done: sprintCompletedTasks,
                        total: sprintTotalTasks,
                      })}
                    </p>
                  </div>
                  <div>
                    <span className="text-[11px] font-normal text-content-subtle uppercase">
                      {t("dashboard.weeklyVelocity")}
                    </span>
                    <p className="text-sm font-normal text-primary mt-0.5">
                      {t("rakit.pointsPerSprint", {
                        nilai: weeklyVelocity ? weeklyVelocity : "0.0",
                      })}
                    </p>
                  </div>
                  <div>
                    <span className="text-[11px] font-normal text-content-subtle uppercase">
                      {t("dashboard.daysLeft")}
                    </span>
                    <p className="text-sm font-medium text-content-strong mt-0.5">
                      {t("rakit.daysLeft", { count: sprintDaysLeft })}
                    </p>
                  </div>
                </div>

                {/* Sprint Velocity Chart */}
                <div className="h-[260px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={realVelocityChartData}
                      margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
                    >
                      <CartesianGrid
                        strokeDasharray="var(--dashboard-grid-dash, 3 3)"
                        vertical={false}
                        stroke="var(--color-border-faint)"
                      />
                      <XAxis
                        dataKey="name"
                        tick={{ fontSize: 11, fill: "#64748b" }}
                        axisLine={false}
                        tickLine={false}
                      />
                      {/* #117 — satuannya task dan story point, keduanya cacahan.
                        Tanpa `allowDecimals={false}` Recharts membagi rentang
                        jadi empat, sehingga sumbu berbunyi 0,25 / 0,5 / 0,75
                        setiap kali nilai maksimumnya kecil. 0,75 task tidak
                        ada wujudnya. */}
                      <YAxis
                        allowDecimals={false}
                        tick={{ fontSize: 11, fill: "#64748b" }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        contentStyle={{
                          borderRadius: "0.5rem",
                          border: "none",
                          background: "#1e293b",
                          color: "#fff",
                          fontSize: "11px",
                        }}
                      />
                      {/* #126 — Recharts mewarnai TEKS legenda sama dengan warna
                        serinya lewat inline style, jadi labelnya terbaca 2,54 di
                        KEDUA mode. Yang diperbaiki hanya teksnya; KOTAK penanda
                        tetap memakai warna seri apa adanya, karena §22.5
                        menyatakan palet chart adalah warna DATA, bukan tema.
                        `content-body` lolos jauh: 10,4 terang · 11,7 gelap. */}
                      <Legend
                        wrapperStyle={{ fontSize: "11px", paddingTop: "10px" }}
                        formatter={(value: string) => (
                          <span className="text-content-body">{value}</span>
                        )}
                      />
                      <Bar
                        dataKey="Completed"
                        name={t("dashboard.seriesCompleted")}
                        fill="#10b981"
                        radius={[4, 4, 0, 0]}
                        maxBarSize={24}
                        isAnimationActive={!reduceChartMotion}
                      />
                      <Bar
                        dataKey="Planned"
                        name={t("dashboard.seriesPlanned")}
                        fill="#6366f1"
                        radius={[4, 4, 0, 0]}
                        maxBarSize={24}
                        isAnimationActive={!reduceChartMotion}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                {/* #342 — Burndown sprint aktif (Ideal vs Remaining) */}

                {burndownData && burndownData.length > 0 && (
                  <div className="mt-6 pt-5 border-t border-border-faint">
                    <h4 className="text-xs font-normal text-content-strong uppercase tracking-normal mb-3 flex items-center gap-2">
                      <Target className="w-3.5 h-3.5 text-primary" />
                      {t("dashboard.burndownTitle")}
                    </h4>
                    <p className="text-[11px] text-content-muted mb-3">
                      {t("dashboard.burndownHint")}
                    </p>
                    <div className="h-[260px] w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart
                          data={burndownData}
                          margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
                        >
                          <CartesianGrid
                            strokeDasharray="var(--dashboard-grid-dash, 3 3)"
                            vertical={false}
                            stroke="var(--color-border-faint)"
                          />
                          <XAxis
                            dataKey="date"
                            tick={{ fontSize: 10, fill: "#64748b" }}
                            axisLine={false}
                            tickLine={false}
                          />
                          <YAxis
                            allowDecimals={false}
                            tick={{ fontSize: 10, fill: "#64748b" }}
                            axisLine={false}
                            tickLine={false}
                          />
                          <Tooltip
                            contentStyle={{
                              borderRadius: "0.5rem",
                              border: "none",
                              background: "#1e293b",
                              color: "#fff",
                              fontSize: "11px",
                            }}
                          />
                          <Legend
                            wrapperStyle={{ fontSize: "11px", paddingTop: "8px" }}
                            formatter={(value: string) => (
                              <span className="text-content-body">{value}</span>
                            )}
                          />
                          <Line
                            type="monotone"
                            dataKey="Ideal"
                            name={t("dashboard.burndownIdeal")}
                            stroke="#94a3b8"
                            strokeDasharray="4 4"
                            dot={false}
                            strokeWidth={2}
                            isAnimationActive={!reduceChartMotion}
                          />
                          <Line
                            type="monotone"
                            dataKey="Actual"
                            name={t("dashboard.burndownActual")}
                            stroke="#6366f1"
                            connectNulls={false}
                            dot={false}
                            strokeWidth={2}
                            isAnimationActive={!reduceChartMotion}
                          />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                )}
              </Card>
            </details>

            {/* Task Breakdown Grid (Jenis Task & Status Breakdown) */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* {t("dashboard.breakdownByType")} (Epic, Story, Task, Bug, Subtask) */}
              <Card variant="panel" hoverLift className="p-5 shadow-2xs space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-border-faint pb-3 gap-2">
                  <h3 className="text-xs font-normal text-content-strong uppercase tracking-normal flex items-center gap-2">
                    <LayoutGrid className="w-4 h-4 text-primary" />
                    {t("dashboard.breakdownByType")}
                  </h3>
                  {/* #112 — judul WAJIB menjumlahkan isi yang ditampilkan.
                      Sebelumnya ia memakai `totalTasks` sementara isinya
                      dihitung dari `filteredTasks`, jadi "3 Total" berdiri di
                      atas daftar yang berjumlah 12. Itu bukan ambigu, itu
                      salah. */}
                  <span className="text-[11px] font-medium text-content-subtle">
                    {t("rakit.totalCount", {
                      count: taskTypeBreakdown.reduce((a: number, x) => a + x.value, 0),
                    })}
                  </span>
                </div>

                <div className="space-y-3">
                  {taskTypeBreakdown.map((t, idx) => (
                    <div key={idx} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <div className="flex items-center gap-2 font-medium text-content-body ">
                          <span
                            className="w-2.5 h-2.5 rounded-full"
                            style={{ backgroundColor: t.color }}
                          />
                          <span>{t.name}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-content-strong ">{t.value}</span>
                          <span className="text-[11px] text-content-subtle">({t.pct}%)</span>
                        </div>
                      </div>
                      <div className="w-full h-1.5 bg-surface-muted rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-500 motion-reduce:transition-none"
                          style={{ width: `${t.pct}%`, backgroundColor: t.color }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </Card>

              {/* {t("dashboard.breakdownByStatus")} (To Do, In Progress, Review, Done, Blocked) */}
              <Card variant="panel" hoverLift className="p-5 shadow-2xs space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-border-faint pb-3 gap-2">
                  <h3 className="text-xs font-normal text-content-strong uppercase tracking-normal flex items-center gap-2">
                    <PieChartIcon className="w-4 h-4 text-success-text" />
                    {t("dashboard.breakdownByStatus")}
                  </h3>
                  {/* #112 — idem, dijumlahkan dari isinya sendiri. */}
                  <span className="text-[11px] font-medium text-content-subtle">
                    {t("rakit.totalCount", {
                      count: statusBreakdown.reduce((a: number, x) => a + x.value, 0),
                    })}
                  </span>
                </div>

                <div className="space-y-3">
                  {statusBreakdown.map((s, idx) => (
                    <div key={idx} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <div className="flex items-center gap-2 font-medium text-content-body ">
                          <span
                            className="w-2.5 h-2.5 rounded-full"
                            style={{ backgroundColor: s.color }}
                          />
                          <span>{s.name}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-content-strong ">{s.value}</span>
                          <span className="text-[11px] text-content-subtle">({s.pct}%)</span>
                        </div>
                      </div>
                      <div className="w-full h-1.5 bg-surface-muted rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-500 motion-reduce:transition-none"
                          style={{ width: `${s.pct}%`, backgroundColor: s.color }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            </div>

            {/* Task Allocation per Team Member (Workload per User) */}
            <Card variant="panel" hoverLift className="p-5 shadow-2xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-4 border-b border-border-faint pb-3 gap-2">
                <div>
                  <h3 className="text-xs font-normal text-content-strong uppercase tracking-normal flex items-center gap-2">
                    <Users className="w-4 h-4 text-primary" />
                    {t("dashboard.workloadTitle")}
                  </h3>
                  <p className="text-[11px] text-content-subtle mt-0.5 font-medium">
                    {t("dashboard.workloadSubtitle")}
                  </p>
                </div>
                <button
                  onClick={() => props.setCurrentView("team")}
                  className="text-xs font-medium text-primary hover:underline cursor-pointer inline-flex items-center min-h-11 py-2"
                >
                  {t("dashboard.manageTeam")}
                </button>
              </div>

              <div className="overflow-x-auto">
                <ResponsiveTable className="w-full text-left border-collapse" scroll={false}>
                  <thead>
                    <tr className="border-b border-border-faint text-[11px] font-semibold uppercase text-content-subtle">
                      <th>{t("dashboard.thMember")}</th>
                      <th>{t("dashboard.thRunning")}</th>
                      <th>{t("dashboard.thDone")}</th>
                      <th>{t("dashboard.thAllocated")}</th>
                      <th>{t("dashboard.thLoadStatus")}</th>
                      <th className="text-right">{t("dashboard.thProgress")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-faint text-content-body">
                    {workloadData.length > 0 ? (
                      workloadData.map((user, idx) => {
                        const totalUserTasks = user.Done + user.Active;
                        const pct = totalUserTasks
                          ? Math.round((user.Done / totalUserTasks) * 100)
                          : 0;

                        let capacityBadge = null;
                        if (user.Active >= 5) {
                          capacityBadge = (
                            <span className="inline-flex items-center gap-1 px-2 py-[3px] rounded-full text-[10px] leading-none font-semibold bg-danger/10 text-danger-text border border-danger/30">
                              <AlertTriangle className="w-3 h-3" /> Overload ({user.Active})
                            </span>
                          );
                        } else if (user.Active >= 3) {
                          capacityBadge = (
                            <span className="inline-flex items-center gap-1 px-2 py-[3px] rounded-full text-[10px] leading-none font-medium bg-warning/15 text-warning-text border border-warning/30">
                              <Zap className="w-3 h-3" /> Heavy ({user.Active})
                            </span>
                          );
                        } else if (user.Active >= 1) {
                          capacityBadge = (
                            <span className="inline-flex items-center gap-1 px-2 py-[3px] rounded-full text-[10px] leading-none font-medium bg-success/10 text-success-text border border-success/30">
                              <CheckCircle2 className="w-3 h-3" /> Balanced ({user.Active})
                            </span>
                          );
                        } else {
                          capacityBadge = (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-surface-muted text-content-secondary border border-border-panel-divider">
                              <Minus className="w-3 h-3" /> {t("dashboard.available")}
                            </span>
                          );
                        }

                        return (
                          <tr key={idx} className="hover:bg-surface-sunken transition">
                            <td>
                              <div className="flex items-center gap-2.5">
                                {/* #776 — lingkaran ini dibuat sendiri (`slice(0,2)`
                                    + palet keras), jadi inisialnya "MO" untuk
                                    "Mohamad Rifky" dan ronanya tidak ikut #770. */}
                                <UserAvatar name={user.name} className="w-7 h-7" />
                                <span className="font-medium text-content-strong ">
                                  {user.name}
                                </span>
                              </div>
                            </td>
                            <td className="font-medium text-info-text">{user.Active}</td>
                            <td className="font-medium text-success-text">{user.Done}</td>
                            <td className="font-medium text-content-strong ">{totalUserTasks}</td>
                            <td>{capacityBadge}</td>
                            <td className="text-right">
                              <div className="flex items-center justify-end gap-2">
                                <span className="font-medium text-content-muted w-9">{pct}%</span>
                                <div className="w-24 h-2 bg-surface-muted rounded-full overflow-hidden">
                                  <div
                                    className="h-full bg-success rounded-full transition-all duration-500 motion-reduce:transition-none"
                                    style={{ width: `${pct}%` }}
                                  />
                                </div>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    ) : (
                      <tr>
                        <td colSpan={6} className="py-6 text-center text-content-subtle italic">
                          {t("dashboard.noTasksAllocatedToTeam")}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </ResponsiveTable>
              </div>
            </Card>

            {/* Widget 4: Epic & Roadmap Delivery Status (Waterfall & Agile Milestone Tracker) */}
            <Card variant="panel" hoverLift className="p-5 shadow-2xs space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-border-faint pb-3 gap-2">
                <div>
                  <h3 className="text-xs font-normal text-content-strong uppercase tracking-normal flex items-center gap-2">
                    <Target className="w-4 h-4 text-primary" />
                    {t("dashboard.epicTitle")}
                  </h3>
                  <p className="text-[11px] text-content-subtle mt-0.5 font-medium">
                    {t("dashboard.epicSubtitle")}
                  </p>
                </div>
                <button
                  onClick={() => props.setCurrentView("timeline")}
                  className="text-xs font-medium text-primary hover:underline inline-flex items-center min-h-11 py-2"
                >
                  {t("dashboard.viewRoadmap")}
                </button>
              </div>

              <div className="space-y-3">
                {epicsList.length > 0 ? (
                  epicsList.slice(0, 4).map((epic, idx) => (
                    <div
                      key={idx}
                      className="p-3 bg-surface-sunken/70 rounded-lg border border-border-divider/60 space-y-2"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-[10px] leading-none font-mono font-medium text-primary bg-primary/10 px-1.5 py-0.5 rounded border border-primary/30">
                            {epic.key || "EPIC"}
                          </span>
                          <span className="font-medium text-content-strong truncate">
                            {epic.title}
                          </span>
                        </div>
                        <span className="text-[11px] font-medium text-content-muted shrink-0">
                          {epic.childCompleted}/{epic.childTotal} {t("dashboard.childTasks")} (
                          {epic.progress}%)
                        </span>
                      </div>
                      <div className="w-full h-2 bg-surface-strong/80 rounded-full overflow-hidden">
                        <div
                          className={cn(
                            "h-full rounded-full transition-all duration-500 motion-reduce:transition-none",
                            epic.progress === 100 ? "bg-success" : "bg-primary"
                          )}
                          style={{ width: `${epic.progress}%` }}
                        />
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="p-4 text-center bg-surface-sunken/50 rounded-lg border border-dashed border-border-divider text-xs text-content-subtle">
                    {t("dashboard.noEpicsConfiguredYetCreate")}
                  </div>
                )}
              </div>
            </Card>

            {/* Widget 5: Sprint Time Tracking & Estimation Accuracy */}
            <Card variant="panel" hoverLift className="p-5 shadow-2xs space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-border-faint pb-3 gap-2">
                <div>
                  <h3 className="text-xs font-normal text-content-strong uppercase tracking-normal flex items-center gap-2">
                    <Clock className="w-4 h-4 text-info-text" />
                    {t("dashboard.timeTitle")}
                  </h3>
                  <p className="text-[11px] text-content-subtle mt-0.5 font-medium">
                    {t("dashboard.timeSubtitle")}
                  </p>
                </div>
                <span className="text-[10px] leading-none font-medium text-primary bg-primary/10 px-2 py-[3px] rounded border border-primary/30">
                  {t("dashboard.accuracy", { percent: timeTrackingStats.accuracy })}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="p-3 bg-surface-sunken rounded-lg border border-border-divider/60 ">
                  <span className="text-[11px] font-normal text-content-subtle uppercase">
                    {t("dashboard.estimatedHours")}
                  </span>
                  <p className="text-lg font-medium text-content-strong mt-0.5">
                    {timeTrackingStats.totalEst} {t("dashboard.hours")}
                  </p>
                </div>
                <div className="p-3 bg-surface-sunken rounded-lg border border-border-divider/60 ">
                  <span className="text-[11px] font-normal text-content-subtle uppercase">
                    {t("dashboard.loggedHours")}
                  </span>
                  <p className="text-lg font-medium text-primary mt-0.5">
                    {timeTrackingStats.totalLog} {t("dashboard.hours")}
                  </p>
                </div>
                <div className="p-3 bg-surface-sunken rounded-lg border border-border-divider/60 ">
                  <span className="text-[11px] font-normal text-content-subtle uppercase">
                    {t("dashboard.remainingDiff")}
                  </span>
                  <p className="text-lg font-medium text-success-text mt-0.5">
                    {timeTrackingStats.diff >= 0
                      ? `${timeTrackingStats.diff} ${t("dashboard.hoursLeftLabel")}`
                      : `${Math.abs(timeTrackingStats.diff)} Hours Over`}
                  </p>
                </div>
              </div>
            </Card>

            {/* Widget 6: 7-Day Activity Trend & Task Creation Rate */}
            <Card variant="panel" hoverLift className="p-5 shadow-2xs space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-border-faint pb-3 gap-2">
                <div>
                  <h3 className="text-xs font-normal text-content-strong uppercase tracking-normal flex items-center gap-2">
                    <Activity className="w-4 h-4 text-success-text" />
                    {t("dashboard.trendTitle")}
                  </h3>
                  <p className="text-[11px] text-content-subtle mt-0.5 font-medium">
                    {t("dashboard.trendSubtitle")}
                  </p>
                </div>
              </div>

              <div className="h-[260px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={
                      rangedTrendData && rangedTrendData.length > 0
                        ? rangedTrendData
                        : [
                            { name: t("dashboard.mon"), Activity: 4, Completed: 3 },
                            { name: t("dashboard.tue"), Activity: 6, Completed: 5 },
                            { name: t("dashboard.wed"), Activity: 8, Completed: 7 },
                            { name: t("dashboard.thu"), Activity: 5, Completed: 6 },
                            { name: t("dashboard.fri"), Activity: 9, Completed: 8 },
                            { name: t("dashboard.sat"), Activity: 2, Completed: 4 },
                            { name: t("dashboard.sun"), Activity: 1, Completed: 2 },
                          ]
                    }
                    margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
                  >
                    <CartesianGrid
                      strokeDasharray="var(--dashboard-grid-dash, 3 3)"
                      vertical={false}
                      stroke="var(--color-border-faint)"
                    />
                    <XAxis
                      dataKey="name"
                      tick={{ fontSize: 10, fill: "#64748b" }}
                      axisLine={false}
                      tickLine={false}
                    />
                    {/* #117 — cacat yang SAMA. Belum tampak karena data
                        contohnya kebetulan mencapai 9, tetapi Activity dan
                        Completed juga cacahan dan akan pecah begitu angkanya
                        mengecil. */}
                    <YAxis
                      allowDecimals={false}
                      tick={{ fontSize: 10, fill: "#64748b" }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        borderRadius: "0.5rem",
                        border: "none",
                        background: "#1e293b",
                        color: "#fff",
                        fontSize: "11px",
                      }}
                    />
                    {/* #126 — Recharts mewarnai TEKS legenda sama dengan warna
                        serinya lewat inline style, jadi labelnya terbaca 2,54 di
                        KEDUA mode. Yang diperbaiki hanya teksnya; KOTAK penanda
                        tetap memakai warna seri apa adanya, karena §22.5
                        menyatakan palet chart adalah warna DATA, bukan tema.
                        `content-body` lolos jauh: 10,4 terang · 11,7 gelap. */}
                    <Legend
                      wrapperStyle={{ fontSize: "11px", paddingTop: "10px" }}
                      formatter={(value: string) => (
                        <span className="text-content-body">{value}</span>
                      )}
                    />
                    <Area
                      type="monotone"
                      dataKey="Completed"
                      name={t("dashboard.tasksCompleted")}
                      stroke="#10b981"
                      fill="#10b981"
                      fillOpacity={0.15}
                      strokeWidth={2}
                      isAnimationActive={!reduceChartMotion}
                    />
                    <Area
                      type="monotone"
                      dataKey="Activity"
                      name={t("dashboard.tasksCreated")}
                      stroke="#6366f1"
                      fill="#6366f1"
                      fillOpacity={0.15}
                      strokeWidth={2}
                      isAnimationActive={!reduceChartMotion}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
export default DashboardView;
