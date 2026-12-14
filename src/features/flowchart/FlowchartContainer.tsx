import { useTranslation } from "react-i18next";
import { useAppStore } from "../../store/useAppStore";
import { useMasterOptionItems } from "../../hooks/useMasterOptions";
import { LabelChip, StyledDropdown } from "../../components/ui/CommonComponents";
import { safeLocalStorage, safeSessionStorage } from "../../lib/safeStorage";
import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { useFlowchartCanvas } from "../../hooks/useFlowchartCanvas";
import { useFlowchartAutosave } from "../../hooks/useFlowchartAutosave";
import { useFlowchartUI } from "../../hooks/useFlowchartUI";
import { useFlowchartHistory } from "../../hooks/useFlowchartHistory";
import { useFlowchartSelection } from "../../hooks/useFlowchartSelection";
import { useFlowchartList } from "../../hooks/useFlowchartList";
import { useFlowchartNodes } from "../../hooks/useFlowchartNodes";
import {
  Plus,
  Trash2,
  Spline,
  Sparkles,
  Eye,
  Workflow,
  Circle as CircleIcon,
  Layers,
  MousePointer,
  ZoomIn,
  ZoomOut,
  Maximize,
  BookOpen,
  Edit3,
  X,
  FileText,
  Ellipsis,
  User,
  Undo,
  Redo,
  Play,
  Pause,
  SkipForward,
  Gauge,
  ListChecks,
  Download,
  Upload,
  Link as LinkIcon,
  Copy,
  ChevronLeft,
  ChevronRight,
  FileDown,
  LayoutGrid,
  SquarePen,
} from "lucide-react";
import { Task, Project } from "../../types";
import { cn } from "../../lib/utils";
import { toast } from "sonner";
import { ConfirmationModal } from "../../components/ui/ConfirmationModal";
import { DetailViewChrome } from "../../components/ui/DetailViewChrome";
import { confirmDeleteAlert, showSuccessAlert } from "../../lib/sweetalert";
import { FlowchartDashboard } from "./components/FlowchartDashboard";
import { CanvasDockMenu } from "./components/CanvasDockMenu";
import { CanvasToolRail } from "./components/CanvasToolRail";
import { FlowchartDocumentModal } from "./components/FlowchartDocumentModal";
import { ImportDiagramModal } from "./components/ImportDiagramModal";
import { DrawioEmbed } from "./components/DrawioEmbed";
import { CanvasToolbar } from "./components/CanvasToolbar";
import { FlowchartNode } from "./components/FlowchartNode";
import { FlowchartEdges, pecahanPort } from "./components/FlowchartEdges";
import { titikTepiTerdekat } from "./lib/portCabang";
import { FlowchartMinimap } from "./components/FlowchartMinimap";
import { LaporanAlur } from "./components/LaporanAlur";
import { ScreenPrototype } from "./components/ScreenPrototype";
import type { PrototypeStep } from "./lib/imagePrototype";
import { NodeContextMenu } from "./components/NodeContextMenu";
import { EdgeContextMenu } from "./components/EdgeContextMenu";
import { CanvasContextMenu } from "./components/CanvasContextMenu";
// #642 — `AnimatePresence` adalah satu-satunya cara gerakan KELUAR dijalankan
// oleh mesin animasi: tanpa pembungkus ini prop `exit` yang sudah ditulis di
// kedua menu konteks papan tidak pernah punya kesempatan main, dan menunya
// hilang seketika.
import { AnimatePresence } from "motion/react";
import { FlowchartDetail } from "./components/FlowchartDetail";
import { hasilTempel, kumpulkanSalinan } from "./lib/salinTempel";
import type { SalinanPapan } from "./lib/salinTempel";
import type {
  FlowNode,
  FlowEdge,
  FlowchartDocument,
  FlowchartData,
  Point,
  SudutGrup,
} from "./types";
import { adaKonteks, KONTEKS_KOSONG } from "./types";
import { dataUnduhAman, tautanAman } from "../../lib/tautanAman";
import { labelTautan } from "../../lib/labelTautan";
import { setScreenSnapshot, clearScreenSnapshot } from "../../lib/screenContext";
import { parseUniversalDiagram } from "./lib/importers";
import type { ParsedDiagram } from "./lib/importers";
// #685 — berkas `.drawio` adalah sumber kanonik: dibaca utuh, disimpan utuh,
// dan setiap yang TIDAK bertahan dalam konversi native dinyatakan lebih dulu.
import { putuskanImporDiagram } from "./lib/putuskanImpor";
import {
  adalahDrawio,
  BATAS_BYTE_SUMBER,
  FORMAT_SUMBER,
  panjangByte,
  SUMBER_DRAWIO_KOSONG,
} from "./lib/sumberDrawio";
import type { BatasKonversi } from "./lib/sumberDrawio";
// #659 - papan bisa ditulis MENJADI berkas draw.io, bukan dibaca saja.
import { eksporDrawIo } from "./lib/eksporDrawio";
import { apakahPembuat, tampilanNamaPembuat } from "./lib/authorIdentity";
// #772 - kepala tabel daftar bisa ditekan untuk asc/desc; datanya sudah utuh di klien.
import { buatPembandingSortirAlur } from "./lib/sortirAlur";
import { useSetelanSortir } from "../../hooks/useSetelanSortir";
// #537 - chrome bertanda `data-abai-ekspor` tidak boleh ikut terpotret ekspor JPG.
import { abaikanChromeEkspor } from "./lib/abaikanEkspor";
// #840 - "Auto Align" memakai penataan bertingkat murni (level jalur terpanjang,
// urutan minim-silang, jarak sadar ukuran) yang bisa diuji tanpa React.
import { tataLetakBertingkat } from "./lib/rapiAuto";
// #841 Fase 1 — laporan validasi struktur dan satu jejak skenario untuk
// dianimasikan. Keputusan analisisnya murni dan diuji tanpa React; kontainer
// hanya menyimpan langkah dan mengumpankannya ke garis serta panel laporan.
import { analisaAlur, skenarioAlur, type SkenarioAlur } from "./lib/analisaAlur";
import {
  colorPaletteHex,
  UKURAN_BENTUK,
  ukuranBentukEfektif,
  batasSeluruhBentuk,
  MIME_BENTUK_PALET,
} from "./constants";
// Diberi akhiran Api karena useFlowchartList() juga mengekspos updateFlowchart
// dan deleteFlowchart untuk state daftar lokal. Nama berbeda mencegah salah
// panggil, sekaligus memperjelas mana yang menembak backend.
import {
  fetchFlowcharts,
  fetchReferencedFlowchart,
  createFlowchart as createFlowchartApi,
  updateFlowchart as updateFlowchartApi,
  deleteFlowchart as deleteFlowchartApi,
  sumberMuatDisimpan,
} from "./services/flowchart.service";

interface FlowchartViewProps {
  selectedProject: Project | null;
  tasks: Task[];
  projectMembers: any[];
  setSelectedTaskForDetail: (task: Task) => void;
  setIsTaskDetailModalOpen: (isOpen: boolean) => void;
  currentUserProfile?: any;
}

/**
 * Dipakai hanya bila MasterData belum memuat tipe jenis_dokumen.
 *
 * Isinya sengaja tiga nilai lama (PRD/Panduan/Laporan) supaya diagram yang
 * terlanjur menyimpan salah satunya tetap punya pilihan yang cocok.
 */
/** #614 — delapan pegangan kotak seleksi bersama, sama seperti editor diagram lain. */
const PEGANGAN_GRUP: { arah: SudutGrup; gaya: React.CSSProperties; kursor: string }[] = [
  { arah: "nw", gaya: { left: -5, top: -5 }, kursor: "nwse-resize" },
  { arah: "n", gaya: { left: "50%", top: -5, marginLeft: -5 }, kursor: "ns-resize" },
  { arah: "ne", gaya: { right: -5, top: -5 }, kursor: "nesw-resize" },
  { arah: "e", gaya: { right: -5, top: "50%", marginTop: -5 }, kursor: "ew-resize" },
  { arah: "se", gaya: { right: -5, bottom: -5 }, kursor: "nwse-resize" },
  { arah: "s", gaya: { left: "50%", bottom: -5, marginLeft: -5 }, kursor: "ns-resize" },
  { arah: "sw", gaya: { left: -5, bottom: -5 }, kursor: "nesw-resize" },
  { arah: "w", gaya: { left: -5, top: "50%", marginTop: -5 }, kursor: "ew-resize" },
];

/**
 * #841 — keadaan pemutar simulasi. `satu` berarti jalankan SATU garis lalu
 * bekukan: itulah tombol "Langkah". `selesai` menahan jejak tetap tergambar
 * supaya orang sempat membacanya setelah token tiba di ujung.
 */
type StatusAlur = "main" | "jeda" | "satu" | "selesai";
interface PerjalananPapan {
  skenario: SkenarioAlur;
  langkah: number;
  status: StatusAlur;
}
/** Lamanya satu garis dilalui pada kecepatan 1×. */
const DURASI_GARIS = 900;
const KECEPATAN_ALUR = [0.5, 1, 2];

/**
 * #858 — pecahan tepi untuk tiap paku sambung. Pangkal pratinjau duduk tepat
 * di titik paku yang ditekan, sama seperti bentuk yang digambar `FlowchartNode`.
 */
const PECAHAN_PAKU: Record<string, { x: number; y: number }> = {
  top: { x: 0.5, y: 0 },
  right: { x: 1, y: 0.5 },
  bottom: { x: 0.5, y: 1 },
  left: { x: 0, y: 0.5 },
};

const CADANGAN_KATEGORI_DOKUMEN = [
  { id: "PRD", label: "PRD", icon: "FileText", color: "#8B5CF6" },
  { id: "Panduan", label: "Panduan", icon: "BookOpen", color: "#3B82F6" },
  { id: "Laporan", label: "Laporan", icon: "FileBarChart", color: "#F59E0B" },
];

export const FlowchartView: React.FC<FlowchartViewProps> = ({
  selectedProject,
  tasks,
  setSelectedTaskForDetail,
  setIsTaskDetailModalOpen,
  currentUserProfile,
}) => {
  const { t } = useTranslation();
  const issueReference = useAppStore((store) => store.issueReferenceTarget);
  const clearIssueReference = useAppStore((store) => store.clearIssueReference);
  const referencedBoard = useRef<{ projectId: string; board: FlowchartData } | null>(null);
  // Item #144 — sumber yang SAMA dengan modal Dokumentasi. Sebelumnya modal
  // ini punya daftar kerasnya sendiri (PRD/Panduan/Laporan), jadi dua dropdown
  // "Kategori Dokumen" pada tabel Documents yang sama menawarkan pilihan
  // berbeda: 3 di sini, 9 di Dokumentasi.
  const opsiKategoriDokumen = useMasterOptionItems("jenis_dokumen", CADANGAN_KATEGORI_DOKUMEN);
  // Get active logged in user author name dynamically
  const getResolvedAuthor = () => {
    if (currentUserProfile?.displayName) return currentUserProfile.displayName;
    if (currentUserProfile?.username) return currentUserProfile.username;
    try {
      const saved =
        safeSessionStorage.getItem("sessionUser") || safeLocalStorage.getItem("sessionUser");
      if (saved) {
        const u = JSON.parse(saved);
        return u?.displayName || u?.username || u?.email || "Administrator";
      }
    } catch (err) {
      console.error(err);
    }
    return "Administrator";
  };

  /**
   * #797 — membuka RINCIAN sebuah isu dari daftar Diagram Alur.
   *
   * Pemilik proyek 20 Okt: "ketika linked issue di klik maka dia masuk ke detail
   * issue nya bukan ke detail ini". Yang dulu terjadi: chip tertaut hanyalah
   * `<span>` tanpa handler, jadi klik apa pun di baris kena ke `onClick` `<tr>`
   * dan membuka KANVAS diagramnya.
   *
   * Dua setter ini dipanggil BERSEBELAN dan tidak boleh dipisah, karena
   * `setIsTaskDetailModalOpen(true)` adalah satu-satunya yang menyimpan
   * `previousView` — tanpanya tombol kembali tidak membawa pengguna ke daftar
   * alur. Karena itu pasangannya dirangkai di sini sekali, bukan diwariskan
   * sebagai dua prop mentah ke dua komponen presentasi.
   */
  const bukaRincianIsu = useCallback(
    (task: Task) => {
      setSelectedTaskForDetail(task);
      setIsTaskDetailModalOpen(true);
    },
    [setSelectedTaskForDetail, setIsTaskDetailModalOpen]
  );

  // BOLA & Authorization Check (LanPro v1.4)
  const effectiveUser =
    currentUserProfile ||
    (() => {
      try {
        const stored =
          safeLocalStorage.getItem("sessionUser") ||
          safeLocalStorage.getItem("lanpro_user") ||
          safeSessionStorage.getItem("sessionUser");
        return stored ? JSON.parse(stored) : null;
      } catch (e) {
        return null;
      }
    })();
  const currentUserId = effectiveUser?.id || effectiveUser?.uid || effectiveUser?.userId;
  const userRoleStr = effectiveUser?.role || effectiveUser?.system_role || "user";
  const isAdmin = ["admin", "sadm", "admn"].includes(String(userRoleStr).toLowerCase());

  // Item #268 — logikanya pindah ke `lib/authorIdentity.ts` supaya bisa diuji
  // tanpa merender kanvas. Versi lama di sini mencocokkan satu nilai tersimpan
  // ke enam field identitas sekaligus dan gagal secara tidak konsisten; alasan
  // lengkapnya ditulis di berkas itu.
  const isAuthor = (fw: FlowchartData) => apakahPembuat(fw, effectiveUser);
  const canModifyFlowchart = (fw: FlowchartData) => isAuthor(fw) || isAdmin;

  // Canvas Viewport & Theme Management
  const canvasHook = useFlowchartCanvas();
  const {
    panOffset,
    setPanOffset,
    zoomLevel,
    isPanning,
    setIsPanning,
    panStart,
    setPanStart,
    canvasTheme,
    polaPapan,
    setPolaPapan,
    isSnapToGrid,
    setIsSnapToGrid,
    canvasContainerRef,
    pasangKanvas,
    isPanningRef,
    startCanvasPanning,
    updatePanOffset,
    stopCanvasPanning,
    toggleGridSnap,
    aturZoom,
    /* #662 — tombol, pintasan papan ketik, dan "zoom to fit" memakai jalur
     * ber-tween. Roda tetikus dan cubit tetap instan di dalam hook. */
    geserZoomHalus,
    resetZoom,
    resetPan,
    pasKeLayar,
    tampilDiLayar,
    skalaSeratus,
    applyGridSnap,
  } = canvasHook;

  // Item #530 — layar penuh KHUSUS PAPAN. Yang diminta masuk fullscreen adalah
  // pembungkus ruang kerjanya: bilah atas, bilah alat kiri, dock bawah, minimap,
  // dan panel properti semuanya anak dari elemen itu, jadi semuanya ikut
  // memenuhi layar. Kalau elemen kanvas yang diminta, chrome papan justru hilang.
  const papanRef = useRef<HTMLDivElement>(null);
  const [papanPenuh, setPapanPenuh] = useState(false);

  useEffect(() => {
    // Pengguna bisa keluar lewat Esc milik peramban atau isyarat sistem lain,
    // jadi statusnya dibaca dari dokumen - tidak dipercaya dari tombol saja.
    const sinkron = () => setPapanPenuh(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", sinkron);
    return () => document.removeEventListener("fullscreenchange", sinkron);
  }, []);

  const togglePapanPenuh = () => {
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => setPapanPenuh(false));
      return;
    }
    const papan = papanRef.current;
    // Peramban tanpa Element.requestFullscreen (iOS di bawah 16.4) akan
    // melempar TypeError di tengah klik; lebih baik bilah papan bilang tidak
    // bisa daripada seluruh view ikut runtuh.
    if (!papan || typeof papan.requestFullscreen !== "function") {
      toast.error(t("flowchart.fullscreenGagal"));
      return;
    }
    void papan.requestFullscreen().catch(() => toast.error(t("flowchart.fullscreenGagal")));
  };

  // UI Modals & Sidebars
  const uiHook = useFlowchartUI();
  const {
    isModalOpen,
    setIsModalOpen,
    modalMode,
    setModalMode,
    editingFlowId,
    setEditingFlowId,
    flowName,
    setFlowName,
    flowEpicId,
    setFlowEpicId,
    flowDescription,
    setFlowDescription,
    flowCategory,
    setFlowCategory,
    flowCreator,
    setFlowCreator,
    flowExternalUrl,
    setFlowExternalUrl,
    flowKonteks,
    setFlowKonteks,
    isUploadDocModalOpen,
    setIsUploadDocModalOpen,
    uploadDocName,
    setUploadDocName,
    uploadDocLink,
    setUploadDocLink,
    activeDocumentId,
    setActiveDocumentId,
    rightViewMode,
    setRightViewMode,
    isLeftSidebarOpen,
    setIsLeftSidebarOpen,
    isRightSidebarOpen,
    setIsRightSidebarOpen,
    isShapeDropdownOpen,
    setIsShapeDropdownOpen,
    shapeSearchQuery,
    setShapeSearchQuery,
    selectedAddColor,
    setSelectedAddColor,
    expandedGroups,
    setExpandedGroups,
    isKeyboardHelpOpen,
    setIsKeyboardHelpOpen,
    hoverCoords,
    setHoverCoords,
    isImportModalOpen,
    setIsImportModalOpen,
    importType,
    setImportType,
    parsedImportData,
    setParsedImportData,
    parsedFilename,
    setParsedFilename,
    dragOverImport,
    setDragOverImport,
    openCreateFlowModal,
    openEditFlowModal,
    closeFlowModal,
    resetFlowFormFields,
    toggleLeftSidebar,
    toggleRightSidebar,
    toggleShapeDropdown,
    toggleGroupExpanded,
    toggleKeyboardHelp,
    openImportModal,
    closeImportModal,
  } = uiHook;

  // History & Undo/Redo Management
  const historyHook = useFlowchartHistory();
  const {
    historyStack,
    historyIndex,
    // Dua setter ini dipakai langsung oleh handleApplyImportReplace. Sebelumnya
    // tidak ikut di-destructure, sehingga handler itu melempar ReferenceError
    // begitu dipanggil. Keadaan simulasi TIDAK ada di sini lagi: #841 memindah
    // -nya ke kontainer, karena langkah animasi kini terikat pada geometry
    // papan, bukan pada satu timer global.
    setHistoryStack,
    setHistoryIndex,
    recordHistory,
    handleUndo,
    handleRedo,
    canUndo,
    canRedo,
    clearHistory,
    initializeHistory,
    getHistoryDepth,
    getHistoryPosition,
  } = historyHook;

  // Node/Edge Selection & Tool Management
  const selectionHook = useFlowchartSelection();
  const {
    selectedNodeId,
    setSelectedNodeId,
    selectedEdgeId,
    setSelectedEdgeId,
    activeTool,
    setActiveTool,
    connectSourceId,
    setConnectSourceId,
    isSpacePressed,
    setIsSpacePressed,
    hoveredNodeId,
    setHoveredNodeId,
    hoveredEdgeId,
    setHoveredEdgeId,
    copiedNodes,
    setCopiedNodes,
    marqueeBox,
    setMarqueeBox,
    clearSelection,
    selectNode,
    selectEdge,
    switchTool,
    startConnection,
    completeConnection,
    copyNodesToClipboard,
    getClipboardNodes,
    getClipboard,
    clearClipboard,
    setMarqueeSelection,
    updateMarqueeBox,
    isNodeSelected,
    isEdgeSelected,
    isNodeHovered,
    isEdgeHovered,
    isInConnectMode,
    isInPanMode,
    hasSelection,
    getMarqueeSelectionCount,
  } = selectionHook;

  // Saved Flowcharts List & Pagination
  const listHook = useFlowchartList();
  const {
    flowcharts,
    setFlowcharts,
    selectedFlowId,
    setSelectedFlowId,
    isEditorActive,
    setIsEditorActive,
    searchQuery,
    setSearchQuery,
    currentPage,
    setCurrentPage,
    itemsPerPage,
    setItemsPerPage,
    confirmModal,
    setConfirmModal,
    addFlowchart,
    updateFlowchart,
    deleteFlowchart,
    closeConfirmModal,
    getCurrentFlowchart,
    getFilteredFlowcharts,
    getPaginatedFlowcharts,
    getTotalPages,
    getTotalCount,
    resetPagination,
    resetFilters,
    selectFlowchart,
    exitEditor,
    toggleEditor,
  } = listHook;

  /**
   * #772 — kolom mana yang jadi acuan dan arahnya. Negara bagian ini tinggal di
   * container (bukan `FlowchartDashboard`) karena papan tanpa state sendiri itu
   * sengaja dipertahankan; yang membacanya juga harus yang menyimpannya.
   */
  const { sortir, tukar: pilihSortir } = useSetelanSortir();

  // Node & Edge Management
  const nodesHook = useFlowchartNodes();
  const {
    nodes,
    setNodes,
    edges,
    setEdges,
    addNode,
    updateNode,
    deleteNode,
    deleteNodes,
    updateNodePosition,
    updateNodeSize,
    updateNodeLabel,
    updateNodeColor,
    updateNodeStyle,
    copyNodes,
    pasteNodes,
    getNode,
    getNodes,
    addEdge,
    updateEdgeLabel,
    deleteEdge,
    deleteNodeEdges,
    getNodeEdges,
    getEdge,
    getIncomingEdges,
    getOutgoingEdges,
    clearCanvas,
    loadContent,
    getContent,
    getNodeCount,
    getEdgeCount,
    nodeExists,
    edgeExists,
  } = nodesHook;

  /**
   * #851 — cermin keadaan papan terakhir. Penutup `pointerup` pada seret garis
   * lahir di render SAAT SERET DIMULAI, jadi `nodes`/`edges` yang dibacanya
   * sudah basi. Snapshot riwayat harus berisi keadaan SESUDAH seret, bukan
   * sebelum; cermin ini menyediakannya tanpa membaca state basi itu.
   */
  const papanTerkini = useRef({ nodes, edges });
  useEffect(() => {
    papanTerkini.current = { nodes, edges };
  }, [nodes, edges]);

  const currentFlowMetadata = useMemo(() => {
    return getCurrentFlowchart();
  }, [flowcharts, selectedFlowId]);

  /**
   * #568 — stempel `updatedAt` yang TERAKHIR KITA LIHAT, per papan. Diisi dari
   * baris saat muat dan diganti setiap kali server memulangkan stempel baru;
   * tanpa stempel baru itu tab yang sama akan menabrak dirinya sendiri.
   */
  const versiPapan = useRef(new Map<string, string>());
  /** Papan yang ditolak server karena berubah di tempat lain — tulis dikunci. */
  const [papanKonflik, setPapanKonflik] = useState<string | null>(null);

  const isWorkspaceEditable = useMemo(() => {
    if (!selectedFlowId) return true;
    if (!currentFlowMetadata) return true;
    // #567 — isi yang tidak terbaca tampil sebagai papan kosong. Kalau jalur
    // tulis tetap boleh jalan, satu muat yang cukup rusak menghapus diagram
    // yang benar lewat autosave.
    if (currentFlowMetadata.muatGagal || currentFlowMetadata.editorDrawioUtama) return false;
    // #568 — tab yang memegang versi basi tidak boleh menulis lagi.
    if (papanKonflik === selectedFlowId) return false;
    return canModifyFlowchart(currentFlowMetadata);
  }, [selectedFlowId, currentFlowMetadata, canModifyFlowchart, papanKonflik]);

  // Right-click context menu state for flowchart nodes
  const [nodeContextMenu, setNodeContextMenu] = useState<{
    x: number;
    y: number;
    nodeId: string;
  } | null>(null);
  const [canvasContextMenu, setCanvasContextMenu] = useState<{ x: number; y: number } | null>(null);
  // #852 — klik-kanan pada GARIS dulu lolos ke menu kanvas, jadi pengguna yang
  // ingin menghapus garis malah ditawari menambah bentuk. Menu garis punya
  // jalurnya sendiri, dengan bentuk data yang sama seperti menu bentuk.
  const [edgeContextMenu, setEdgeContextMenu] = useState<{
    x: number;
    y: number;
    edgeId: string;
  } | null>(null);

  // Custom connection line routing types: bezier (curved), straight (direct), orthogonal (clean right-angles)
  // #656 — bawaannya LURUS, dan itu keliru: draw.io menggambar garis baru
  // ORTOGONAL (siku) sebagai bawaan, sementara `bezier` di sini sisa papan
  // bergaya Miro. Sejak #833 bawaannya ortogonal — siku sejak awal, sudut
  // membulat, dan tiap segmennya bisa digeser.
  const [connectorType, setConnectorType] = useState<"bezier" | "straight" | "orthogonal">(
    "orthogonal"
  );

  // Node Interactive Resizing properties
  const [resizingNodeId, setResizingNodeId] = useState<string | null>(null);
  const [resizeStart, setResizeStart] = useState<{
    clientX: number;
    clientY: number;
    initialWidth: number;
    initialHeight: number;
    initialX: number;
    initialY: number;
    direction: SudutGrup;
    rasio: number;
  } | null>(null);

  /**
   * #759 — bentuk yang gagang putarnya SEDANG digenggam, bersama titik pusatnya
   * di ruang papan dan sudut awal genggaman. Pusat dihitung sekali di awal:
   * sudut harus diukur dari pusat ke kursor, bukan dari selisih gerak, supaya
   * memutar lalu kembali ke titik awal mengembalikan sudut awalnya.
   */
  const [putarAktif, setPutarAktif] = useState<null | {
    id: string;
    cx: number;
    cy: number;
    sudutMulai: number;
    rotasiMulai: number;
  }>(null);

  // Drag and Drop (Node moving)
  const [draggingNodeId, setDraggingNodeId] = useState<string | null>(null);
  const [dragOffset, setDragOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  /**
   * #754 — bentuk yang kotak labelnya SEDANG disunting. Null = tidak ada.
   *
   * KENAPA STATE INI ADA. Kotak label adalah `<textarea>` yang menutupi seluruh
   * badan bentuk, dan `handleNodeMouseDown` menolak memulai seretan begitu
   * targetnya textarea — jadi satu-satunya cara memindahkan bentuk adalah
   * menyeret bingkainya yang beberapa piksel lebar. draw.io tidak begitu: klik
   * tunggal memilih, seret memindahkan, dan KLIK GANDA yang membuka penyunting
   * teks. Selama textarea selalu aktif, keduanya tidak bisa dibedakan.
   *
   * Konsekuensinya dijaga di dua tempat: textarea hanya menerima pointer saat
   * bentuk ini sedang disunting (`FlowchartNode`), dan label di-commit ke
   * riwayat SEKALI saat penyuntingan berakhir — bukan tiap ketikan, karena 40
   * huruf berarti 40 langkah Ctrl+Z.
   */
  const [suntingLabelId, setSuntingLabelId] = useState<string | null>(null);

  /**
   * #853 — garis yang labelnya sedang disunting di tempat. Sama seperti label
   * bentuk (#754): per huruf papan diperbarui tanpa menyentuh riwayat, dan
   * satu snapshot dicatat saat suntingan ditutup.
   */
  const [suntingLabelGarisId, setSuntingLabelGarisId] = useState<string | null>(null);

  /**
   * #614 — kelompok yang terseleksi sekarang punya SATU kotak pemilih bersama.
   * State ini menyimpan kotak pada saat tarikan dimulai plus letur tiap
   * anggotanya, sehingga satu pegangan mengubah ukuran semua anggota dengan
   * skala yang sama alih-alih satu per satu.
   */
  const [ubahGrup, setUbahGrup] = useState<null | {
    arah: SudutGrup;
    x: number;
    y: number;
    width: number;
    height: number;
    clientX: number;
    clientY: number;
    anggota: { id: string; x: number; y: number; width: number; height: number }[];
  }>(null);

  /**
   * #548 — bentuk asal dari sambungan yang SEDANG ditarik. Null berarti tidak ada
   * seretan sambungan; mode klik-lalu-klik lama tetap hidup tanpanya.
   */
  const [seretSambung, setSeretSambung] = useState<string | null>(null);
  const awalSeretSambung = useRef<{ x: number; y: number } | null>(null);

  /**
   * #858 — pratinjau garis jujur. `sambungDari` adalah titik paku yang
   * digenggam (pangkal pratinjau), `sasaranSambung` adalah bentuk yang sedang
   * berada di bawah kursor dan akan menerima garis. Keduanya kosong saat tidak
   * ada sambungan berjalan.
   */
  const [sambungDari, setSambungDari] = useState<Point | null>(null);
  const [sasaranSambung, setSasaranSambung] = useState<string | null>(null);

  /** #858 — tutup mode sambung beserta seluruh penanda sementaranya. */
  const akhiriSambung = () => {
    setConnectSourceId(null);
    setSeretSambung(null);
    awalSeretSambung.current = null;
    setSambungDari(null);
    setSasaranSambung(null);
  };

  /**
   * #759 — ujung garis yang SEDANG diseret untuk dipindahkan ke bentuk lain.
   *
   * draw.io memperlakukan ujung panah sebagai gagang: ambil, lepas di bentuk
   * lain, garisnya ikut. Papan ini belum pernah punya jalur itu sama sekali,
   * jadi satu-satunya cara mengganti sasaran adalah menghapus garis lalu
   * menyambung ulang — dan itu membuang tekukan serta gaya yang sudah diatur.
   *
   * Genggamannya sengaja MEMAKAI ULANG efek `seretSambung` di bawah, bukan
   * efek kembar: garis bantu yang mengikuti kursor, throttle satu frame, dan
   * pembatalan saat dilepas di tempat kosong sudah dibuktikan di sana. Yang
   * berbeda hanya apa yang dilakukan saat lepas — menambal satu ujung, bukan
   * membuat garis baru.
   */
  const [ujingSeret, setUjingSeret] = useState<null | { edgeId: string; ujung: "awal" | "akhir" }>(
    null
  );

  /**
   * #599 — satu sumber kebenaran untuk "jari/papan ketik sedang menggerakkan
   * sesuatu di kanvas". Tiga pemakai: pendengar mousemove global (ia pemilik
   * pergerakan selama interaksi, jadi div kanvas tidak boleh menjalankan handler
   * yang kedua kalinya), efek snapshot asisten, dan bilah kecil di bawah.
   */
  const berinteraksi =
    draggingNodeId !== null ||
    resizingNodeId !== null ||
    // #759 — state putar WAJIB ikut di sini. Efek yang memasang listener
    // `mousemove` level jendela keluar lebih dulu bila `berinteraksi` false,
    // jadi tanpa baris ini memutar bentuk hanya jalan selama kursor kebetulan
    // masih di atas div papan — dan gagang putar duduk DI LUAR kotak bentuk,
    // jadi gerakan pertama sudah melepaskannya. Rotasi terasa "tidak terjadi
    // apa-apa" di browser dan test DOM menangkapnya karena ia mengirim
    // mousemove ke jendela, seperti yang dilakukan orang.
    putarAktif !== null ||
    // #759 — sama seperti state putar: kalau ini tidak ikut dihitung, listener
    // gerak jendela tidak pernah terpasang dan menyeret ujung garis tidak
    // melakukan apa-apa. Kelas bug yang sama, dua kali.
    ujingSeret !== null ||
    isPanning ||
    marqueeBox !== null;

  // Canvas-level drag-drop overlay state (file drop directly onto canvas)
  const [canvasDragOver, setCanvasDragOver] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  /**
   * #685 — sumber `.drawio` yang baru diimpor tetapi belum disimpan.
   *
   * Dikunci ke id papan tempat ia diimpor, bukan disimpan telanjang: mengimpor
   * ke papan A lalu berpindah ke papan B akan menuliskan berkas A ke B, dan itu
   * merusak diagram orang lain. Setelah tersimpan, sumber dibaca dari barisnya
   * sendiri (`currentFlowMetadata.sumberDrawio`), jadi tidak ada state yang perlu
   * dijaga.
   */
  const [sumberImpor, setSumberImpor] = useState<{ flowId: string; xml: string } | null>(null);
  /** #685 — editor draw.io patok untuk papan yang memang punya sumber. */
  const [editorDrawioTerbuka, setEditorDrawioTerbuka] = useState(false);
  /**
   * Sumber saat editor dibuka vs sumber terakhir yang tersimpan. Dipakai untuk
   * memutuskan apakah model native perlu disegarkan saat editor ditutup: tanpa
   * perbandingan ini, sekadar membuka lalu menutup editor akan membuang
   * seleksi dan zoom tanpa ada yang berubah.
   */
  const sumberSaatBukaDrawio = useRef<string | null>(null);
  const sumberTersimpanDrawio = useRef<string | null>(null);
  /**
   * Sumber `.drawio` yang paling baru: hasil impor yang belum tersimpan
   * mengalahkan baris server, karena baris itu belum tahu tentang impor tersebut.
   */
  const sumberDrawioAktif = useMemo(
    () =>
      sumberImpor?.flowId === selectedFlowId
        ? sumberImpor.xml
        : (currentFlowMetadata?.sumberDrawio ?? null),
    [sumberImpor, selectedFlowId, currentFlowMetadata]
  );
  const editorDrawioUtama = currentFlowMetadata?.editorDrawioUtama === true;
  /** Laporan apa yang TIDAK bertahan dalam konversi — ditampilkan sebelum diterapkan. */
  const [batasImpor, setBatasImpor] = useState<BatasKonversi | null>(null);
  /**
   * Berkas yang BARU DIPILIH, belum diterapkan. Simpan di ref: kalau ia menjadi
   * state, membatalkan modal akan meninggalkan sumber yang siap ikut tersimpan,
   * dan papan akan punya sumber yang tidak pernah diimpor pengguna.
   */
  const calonSumber = useRef<string | null>(null);

  const handleProcessImportFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = async (e) => {
      try {
        const text = e.target?.result as string;
        const fileName = file.name.toLowerCase();
        setParsedFilename(file.name);

        // Detect import type for display in modal
        let detectedType: typeof importType = "drawio";
        if (fileName.endsWith(".json")) detectedType = "miro";
        else if (fileName.endsWith(".csv")) detectedType = "miro";
        else if (
          fileName.endsWith(".mmd") ||
          fileName.endsWith(".mermaid") ||
          fileName.endsWith(".txt")
        )
          detectedType = "native";

        // #685 — keputusan impor dipusatkan: draw.io dibaca sebagai SUMBER
        // (termasuk yang terkompresi, yang dulu ditolak sebagai "bukan diagram"),
        // format lain tetap lewat jalur lama tanpa sumber kanonik.
        const keputusan = await putuskanImporDiagram(text, file.name);
        const result = keputusan.hasil;
        calonSumber.current = keputusan.sumber?.xmlSumber ?? null;
        setBatasImpor(keputusan.batas);

        if (keputusan.sumber) detectedType = "drawio";

        // Check for LanPro native JSON (has nodes/edges keys directly)
        if (fileName.endsWith(".json")) {
          try {
            const parsedJson = JSON.parse(text);
            if (parsedJson && (parsedJson.nodes !== undefined || parsedJson.edges !== undefined)) {
              detectedType = "native";
            }
          } catch {
            /* ditangani putuskanImporDiagram */
          }
        }

        if (result && (result.nodes.length > 0 || result.edges.length > 0)) {
          setParsedImportData(result);
          setImportType(detectedType);
          toast.success(
            `Berhasil memuat "${file.name}" — ${result.nodes.length} bentuk, ${result.edges.length} panah.`
          );
        } else {
          // Sumber yang sah tapi tidak bisa dijeraf TIDAK sama dengan "bukan
          // diagram": berkasnya masih bisa disimpan/diekspor, dan pesan yang
          // salah membuat pengguna mengira berkasnya korup.
          calonSumber.current = null;
          setBatasImpor(null);
          setParsedImportData(null);
          toast.error(keputusan.pesan || t("toast.noShapesInFile"));
        }
      } catch (err: any) {
        toast.error(t("toast.fileReadFailed", { pesan: err.message || err }));
        console.error(err);
      }
    };
    reader.readAsText(file);
  };

  /**
   * Handler drag-drop file langsung ke permukaan kanvas (tanpa perlu buka modal impor).
   * Format yang didukung: .drawio, .xml, .json, .csv, .mmd, .mermaid, .txt
   */
  const handleCanvasFileDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setCanvasDragOver(false);

    // #759 — palet bentuk bisa DIARSERET ke papan, mendarat tepat di titik
    // lepasnya, sama seperti draw.io. Sebelum ini palet hanya punya tombol
    // klik-yang-menaruh-di-tengah, jadi menyusun diagram berarti
    // menaruh-then-geser untuk setiap bentuk.
    const muatanBentuk = e.dataTransfer.getData(MIME_BENTUK_PALET);
    if (muatanBentuk) {
      let muatan: { type?: string; nama?: string; warna?: string };
      try {
        muatan = JSON.parse(muatanBentuk);
      } catch {
        return;
      }
      if (!muatan.type) return;
      handleAddNewNodeAtPosition(
        muatan.type as FlowNode["type"],
        muatan.nama || muatan.type,
        muatan.warna || selectedAddColor,
        e.clientX,
        e.clientY
      );
      return;
    }

    const file = e.dataTransfer.files?.[0];
    if (!file) return;

    const allowed = [".drawio", ".xml", ".json", ".csv", ".mmd", ".mermaid", ".txt"];
    const lowerName = file.name.toLowerCase();
    if (!allowed.some((ext) => lowerName.endsWith(ext))) {
      toast.error(
        `Format file "${file.name}" belum didukung. Gunakan: .drawio, .xml, .json, .csv, .mmd`
      );
      return;
    }

    const reader = new FileReader();
    reader.onload = async (ev) => {
      try {
        const text = ev.target?.result as string;
        const keputusan = await putuskanImporDiagram(text, file.name);
        const result = keputusan.hasil;

        if (keputusan.sebab && !(result.nodes.length > 0 || result.edges.length > 0)) {
          toast.error(keputusan.pesan || `File "${file.name}" tidak dapat dibaca.`);
          return;
        }

        if (!(result.nodes.length > 0 || result.edges.length > 0)) {
          toast.error(`File "${file.name}" tidak mengandung bentuk yang dapat dibaca.`);
          return;
        }

        // #685 — berkas draw.io yang dijatuhkan ke kanvas DULU langsung menimpa
        // seluruh papan tanpa konfirmasi. Itu persis "menimpa sumber secara
        // diam-diam" yang dilarang spesifikasi penerimaan, dan sekarang ia lewat
        // modal yang sama: pengguna melihat jumlah bentuk + apa yang tidak
        // bertahan, lalu memilih Ganti atau Gabung.
        if (keputusan.sumber) {
          calonSumber.current = keputusan.sumber.xmlSumber;
          setBatasImpor(keputusan.batas);
          setParsedFilename(file.name);
          setParsedImportData(result);
          setImportType("drawio");
          setIsImportModalOpen(true);
          return;
        }

        calonSumber.current = null;
        setBatasImpor(null);
        setNodes(result.nodes);
        setEdges(result.edges);
        setHistoryStack([
          {
            nodes: JSON.parse(JSON.stringify(result.nodes)),
            edges: JSON.parse(JSON.stringify(result.edges)),
          },
        ]);
        setHistoryIndex(0);
        setSelectedNodeId(null);
        setSelectedEdgeId(null);
        toast.success(
          `"${file.name}" berhasil dimuat — ${result.nodes.length} bentuk, ${result.edges.length} panah. Langsung siap diedit!`
        );
      } catch (err: any) {
        toast.error(
          t("flowchart.importLoadFailed", { name: file.name, reason: err.message || err })
        );
      }
    };
    reader.readAsText(file);
  };

  // "Mata" untuk LanPro AI Assistant: publish snapshot kanvas yang sedang
  // dibuka supaya chat AI bisa menjawab pertanyaan terkait flow user
  // (mis. "flow saya sudah ok belum?"). Snapshot dibersihkan saat keluar editor.
  //
  // #599 — snapshot disusun ulang saat papan BERHENTI bergerak, bukan saat ia
  // digerakkan. Membaca posisi kursor saja sudah memicu satu publikasi per
  // gerakan: terukur 10 publikasi (masing-masing membangun Map atas seluruh
  // bentuk + dua slice) untuk sepuluh gerakan menyeret satu bentuk. Chat AI
  // membaca snapshot ini saat pengguna mengirim pesan — selambat-lambatnya
  // satu commit setelah mouse dilepas tetap cukup.
  useEffect(() => {
    if (berinteraksi) return;
    const nodeLabelById = new Map(nodes.map((n) => [n.id, n.label]));
    setScreenSnapshot({
      view: "flowchart",
      flowName: currentFlowMetadata?.name ?? null,
      nodes: nodes.slice(0, 60).map((n) => ({
        id: n.id,
        type: n.type,
        label: (n.label || "").slice(0, 80),
      })),
      edges: edges.slice(0, 80).map((e) => ({
        fromLabel: nodeLabelById.get(e.fromNodeId) || e.fromNodeId,
        toLabel: nodeLabelById.get(e.toNodeId) || e.toNodeId,
        label: e.label ? String(e.label).slice(0, 80) : undefined,
      })),
      selectedNodeId,
      updatedAt: Date.now(),
    });
  }, [nodes, edges, selectedNodeId, currentFlowMetadata?.name, berinteraksi]);

  useEffect(() => {
    return () => clearScreenSnapshot();
  }, []);

  const handleApplyImportReplace = () => {
    if (!parsedImportData) return;
    setNodes(parsedImportData.nodes);
    setEdges(parsedImportData.edges);
    setHistoryStack([
      {
        nodes: JSON.parse(JSON.stringify(parsedImportData.nodes)),
        edges: JSON.parse(JSON.stringify(parsedImportData.edges)),
      },
    ]);
    setHistoryIndex(0);
    setSelectedNodeId(null);
    setSelectedEdgeId(null);
    setIsImportModalOpen(false);
    setParsedImportData(null);
    // #685 — sumber baru HANYA ditetapkan di sini, yaitu ketika pengguna memang
    // menerapkan konversinya. Menggantikan papan dengan hasil konversi tidak
    // boleh menghapus berkas aslinya: selama sumber masih disimpan, pengguna
    // bisa mengekspor ulang byte yang sama dan tidak kehilangan apa pun.
    if (selectedFlowId && calonSumber.current) {
      setSumberImpor({ flowId: selectedFlowId, xml: calonSumber.current });
    } else {
      setSumberImpor(null);
    }
    calonSumber.current = null;
    setBatasImpor(null);
    toast.success(t("toast.canvasReplaced"));
  };

  const handleApplyImportMerge = () => {
    if (!parsedImportData) return;

    let maxX = 0;
    nodes.forEach((n) => {
      if (n.x > maxX) maxX = n.x;
    });

    const shiftX = maxX > 0 ? maxX + 180 : 0;
    const idMap: Record<string, string> = {};

    const finalNodes = parsedImportData.nodes.map((n) => {
      const newId = `${n.id}-m-${Math.random().toString(36).substr(2, 5)}`;
      idMap[n.id] = newId;
      return {
        ...n,
        id: newId,
        x: n.x + shiftX,
      };
    });

    const finalEdges = parsedImportData.edges.map((e) => ({
      ...e,
      id: `${e.id}-m-${Math.random().toString(36).substr(2, 5)}`,
      fromNodeId: idMap[e.fromNodeId] || e.fromNodeId,
      toNodeId: idMap[e.toNodeId] || e.toNodeId,
    }));

    const mergedNodes = [...nodes, ...finalNodes];
    const mergedEdges = [...edges, ...finalEdges];

    setNodes(mergedNodes);
    setEdges(mergedEdges);
    recordHistory(mergedNodes, mergedEdges);

    setIsImportModalOpen(false);
    setParsedImportData(null);
    // #685 — pada GABUNG, isi papan jadi campuran kerja lama + berkas yang
    // diimpor. Menjadikan berkas itu "sumber kanonik" akan berdusta: ekspor
    // sumber kemudian tidak mengembalikan papan, hanya sebagianya. Jadi sumber
    // lama dipertahankan apa adanya dan calon sumber dibuang dengan kabar.
    if (calonSumber.current) {
      toast.info(t("flowchart.sumberTidakDiadopsi"), { duration: 6000 });
    }
    calonSumber.current = null;
    setBatasImpor(null);
    toast.success(t("toast.canvasMerged"));
  };

  // Wrapper handlers for undo/redo that apply to state
  const handleUndoClick = () => {
    const snapshot = handleUndo();
    if (snapshot) {
      setNodes(snapshot.nodes);
      setEdges(snapshot.edges);
    }
  };

  const handleRedoClick = () => {
    const snapshot = handleRedo();
    if (snapshot) {
      setNodes(snapshot.nodes);
      setEdges(snapshot.edges);
    }
  };

  // Auto layout mathematical alignment helper
  const handleAutoAlignNodes = () => {
    if (nodes.length === 0) {
      toast.error(t("toast.canvasEmptyTidy"));
      return;
    }

    const posisi = tataLetakBertingkat(nodes, edges);
    const alignedNodes = nodes.map((node) => ({ ...node, ...posisi.get(node.id)! }));
    // Waypoint adalah koordinat papan yang mengikat rute LAMA. Setelah seluruh
    // simpul pindah, waypoint lama tidak lagi berada di atas rute baru: ia
    // tampil sebagai tekukan palsu — kelas kerusakan yang sama dengan #838 —
    // dan satu-satunya cara membersihkannya adalah tombol Luruskan Garis per
    // garis. Merapikan papan sekaligus melepas rute tangan yang sudah mati.
    const alignedEdges = edges.map((edge) => ({ ...edge, waypoints: [] }));

    setNodes(alignedNodes);
    setEdges(alignedEdges);
    recordHistory(alignedNodes, alignedEdges);
    // Hasil tata letak selalu mulai dari margin kiri-atas papan, jadi pandangan
    // lama (yang mungkin sudah diseret jauh) hampir pasti tidak menunjukkan
    // hasilnya. Ditunjukkan dulu, bukan hanya dihitung.
    pasKeLayar(batasSeluruhBentuk(alignedNodes), true);
    toast.success(t("toast.autoLayoutOk"));
  };

  /**
   * #841 Fase 1 — pemutar simulasi.
   *
   * Perjalanan bukan lagi "setiap bentuk menyala satu detik" hasil BFS, melainkan
   * SATU jejak skenario dari `lib/analisaAlur.ts` yang merambat sepanjang garis,
   * dan mesinnya tidak punya satu pun `setTimeout`. Langkah berikutnya dipicu
   * `animationend` pada token di `FlowchartEdges`. Dua sebab teknis yang sekalian
   * dibereskan: penjagaan pembatalan tidak lagi bergantung pada ref yang
   * diperiksa "tepat sebelum await" (celah yang membuat Stop kadang telambat
   * satu langkah), dan membongkar papan di tengah perjalanan tidak lagi
   * meninggalkan loop yang memanggil setState pada komponen yang sudah tiada.
   */
  const [alur, setAlur] = useState<PerjalananPapan | null>(null);
  const [kecepatanAlur, setKecepatanAlur] = useState(1);
  const [screenSession, setScreenSession] = useState<{
    board: string;
    start: string;
    edit: boolean;
  } | null>(null);
  const [prototypeReport, setPrototypeReport] = useState<{
    board: string;
    steps: PrototypeStep[];
  } | null>(null);
  const [laporanBuka, setLaporanBuka] = useState(false);

  // Struktur papan berubah tiap suntingan, jadi laporannya ikut dihitung ulang:
  // itulah yang dilihat orang saat menekan "Laporan Alur".
  const hasilAlur = useMemo(() => analisaAlur(nodes, edges), [nodes, edges]);

  const alurBerjalan = alur !== null && alur.status !== "selesai";
  const simpulAlurAktif = alur
    ? alur.skenario.simpulIds[Math.min(alur.langkah, alur.skenario.simpulIds.length - 1)]
    : null;
  const perjalananAlur = alur
    ? {
        tepiId: alur.status === "selesai" ? null : alur.skenario.tepiIds[alur.langkah],
        dilewati:
          alur.status === "selesai"
            ? alur.skenario.tepiIds
            : alur.skenario.tepiIds.slice(0, alur.langkah),
        durasiMs: Math.round(DURASI_GARIS / kecepatanAlur),
        jeda: alur.status === "jeda",
      }
    : null;

  const mulaiAlur = (status: StatusAlur): PerjalananPapan | null => {
    const skenario = skenarioAlur(nodes, edges);
    if (!skenario || skenario.tepiIds.length === 0) return null;
    return { skenario, langkah: 0, status };
  };

  const handleSimulateFlow = () => {
    const firstScreen = nodes.find((node) => node.prototypeImage);
    if (selectedFlowId && firstScreen) {
      const start = skenarioAlur(nodes, edges)?.simpulIds[0] || firstScreen.id;
      setPrototypeReport({ board: selectedFlowId, steps: [] });
      setScreenSession({ board: selectedFlowId, start, edit: false });
      return;
    }
    if (nodes.length === 0) {
      toast.error(t("toast.canvasEmptySim"));
      return;
    }
    if (alurBerjalan) {
      setAlur(null);
      toast.info(t("toast.simStopped"));
      return;
    }
    const baru = mulaiAlur("main");
    if (!baru) {
      // Papan punya bentuk tapi tidak ada satu pun perjalanan dari awal ke
      // akhir — biasanya lingkaran tertutup. Laporan yang menjelaskan, bukan
      // toast yang mengulang angka.
      setLaporanBuka(true);
      toast.error(t("alur.tanpaJejak"));
      return;
    }
    setAlur(baru);
    setLaporanBuka(true);
    toast.success(t("toast.simStarting"));
  };

  /** Token tiba di ujung garisnya: satu langkah ke depan, atau selesai. */
  const handleAlurSelesai = () => {
    setAlur((sekarang: PerjalananPapan | null) => {
      if (!sekarang || sekarang.status === "selesai") return sekarang;
      const berikut = sekarang.langkah + 1;
      const status: StatusAlur =
        berikut >= sekarang.skenario.tepiIds.length
          ? "selesai"
          : sekarang.status === "satu"
            ? "jeda"
            : sekarang.status;
      return { ...sekarang, langkah: berikut, status };
    });
  };

  const handleAlurJeda = () => {
    setAlur((sekarang: PerjalananPapan | null) => {
      if (!sekarang || sekarang.status === "selesai") return sekarang;
      return { ...sekarang, status: sekarang.status === "jeda" ? "main" : "jeda" };
    });
  };

  /** Satu garis per klik. Dari papan yang belum jalan, ia mulai dari awal. */
  const handleAlurLangkah = () => {
    if (alur && alur.status !== "selesai") {
      setAlur({ ...alur, status: "satu" });
      return;
    }
    const baru = mulaiAlur("satu");
    if (!baru) {
      toast.error(t("alur.tanpaJejak"));
      return;
    }
    setAlur(baru);
    setLaporanBuka(true);
  };

  const handleAlurKecepatan = () => {
    const i = KECEPATAN_ALUR.indexOf(kecepatanAlur);
    setKecepatanAlur(KECEPATAN_ALUR[(i + 1) % KECEPATAN_ALUR.length]);
  };

  // Download JSON backup
  const handleExportJSON = () => {
    const dataStr =
      "data:text/json;charset=utf-8," +
      encodeURIComponent(
        JSON.stringify(
          {
            name: currentFlowMetadata?.name || "Flowchart Workspace",
            nodes,
            edges,
            theme: canvasTheme,
          },
          null,
          2
        )
      );
    const downloadAnchor = document.createElement("a");
    downloadAnchor.setAttribute("href", dataStr);
    downloadAnchor.setAttribute(
      "download",
      `${currentFlowMetadata?.name || "flow_workspace"}.json`
    );
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
    toast.success(t("toast.jsonDownloaded"));
  };

  /**
   * #659 - unduh papan sebagai berkas `.drawio`.
   *
   * Ini ALAT UKUR sekaligus fitur: berkas yang sama bisa dibuka orang di draw.io
   * untuk dibandingkan dengan mata, dan bisa diimpor kembali ke sini untuk
   * dibandingkan oleh test (`lib/eksporDrawio-659.test.tsx`). Selama keluarannya
   * hanya JSON milik kita sendiri, klaim "sama dengan draw.io" tidak pernah
   * punya bukti yang bisa dihitung dari kedua arah.
   */
  const handleExportDrawIo = () => {
    // #685 — dua ekspor yang berbeda artinya, dan pengguna harus tahu yang mana
    // yang baru saja ia unduh:
    //   • SUMBER = byte berkas aslinya, apa adanya (termasuk halaman, metadata,
    //     atribut yang tidak dikenali LanPro). Hanya tersedia kalau papan ini
    //     memang lahir dari berkas itu.
    //   • KONVERSI = mxfile yang ditulis ulang dari model native. Bentuknya
    //     mirip, isinya bukan berkas asal.
    // Selama ini yang terjadi selalu yang kedua, dan itu tidak pernah disebut.
    const sumber = sumberDrawioAktif;
    const dariSumber = !!sumber;
    const isi = dariSumber
      ? (sumber as string)
      : eksporDrawIo(nodes, edges, currentFlowMetadata?.name || "LanPro");
    const url = `data:text/xml;charset=utf-8,${encodeURIComponent(isi)}`;
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute(
      "download",
      `${(currentFlowMetadata?.name || "flow_workspace").replace(/[\\/:*?"<>|]/g, "_")}.drawio`
    );
    document.body.appendChild(link);
    link.click();
    link.remove();
    toast.success(
      dariSumber ? t("toast.drawioSumberDiunduh") : t("toast.drawioKonversiDiunduh"),
      dariSumber ? undefined : { description: t("flowchart.eksporKonversiNote"), duration: 8000 }
    );
  };

  // Download JPG Snapshot
  /**
   * #618 — satu jalur potret untuk JPG, PNG, dan SVG.
   *
   * Selama ini hanya JPG yang ada, padahal `html-to-image` sudah menjadi
   * dependensi dan menyediakan ketiganya. SVG adalah yang paling berarti untuk
   * diagram: ia bisa dibuka ulang di peramban dan diperbesar tanpa pecah, dan
   * draw.io sendiri mengekspor ke sana. Akar yang dipotret, filter `data-abai-
   * ekspor` (#537), dan nama berkasnya sengaja dipakai bersama supaya ketiga
   * tombol tidak bisa melenceng satu sama lain.
   */
  const eksporGambar = async (format: "jpg" | "png" | "svg") => {
    if (!canvasContainerRef.current) return;
    try {
      toast.info(t("toast.preparingImage"));
      // Dimuat saat tombol ditekan, bukan saat papan dibuka: `html-to-image`
      // adalah 26% dari chunk papan (#621) padahal hanya tombol ekspor yang
      // memakainya.
      const mod = await import("html-to-image");
      const potret = format === "png" ? mod.toPng : format === "svg" ? mod.toSvg : mod.toJpeg;
      const dataUrl = (await potret(canvasContainerRef.current, {
        ...(format === "jpg" ? { quality: 0.95 } : {}),
        ...(format === "svg" ? {} : { backgroundColor: "#f4f7f9" }),
        /* #537 — chrome yang duduk DI DALAM subtree kanvas harus dibuang, dan
         * yang menandainya adalah komponennya sendiri lewat `data-abai-ekspor`
         * (lihat `EdgeStyleBar.tsx`). Penyaringnya hidup di
         * `lib/abaikanEkspor.ts` supaya bisa diuji terhadap DOM tiruan: filter
         * yang keliru menolak akar yang dipotret dan menghasilkan berkas KOSONG
         * yang tidak terlihat di `npm test` maupun di gerbang audit — hanya
         * terlihat dengan membuka berkasnya. */
        filter: abaikanChromeEkspor,
      })) as string;
      const link = document.createElement("a");
      link.download = `${currentFlowMetadata?.name || "flow_workspace"}.${format}`;
      link.href = dataUrl;
      link.click();
      toast.success(t("toast.imageDownloaded", { format: format.toUpperCase() }));
    } catch (err) {
      console.error(err);
      toast.error(t("toast.imageDownloadFailed"));
    }
  };

  const handleExportJPG = () => eksporGambar("jpg");
  const handleExportPNG = () => eksporGambar("png");
  const handleExportSVG = () => eksporGambar("svg");

  // Import JSON backup
  const handleImportJSON = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const json = JSON.parse(e.target?.result as string);
        if (json && (Array.isArray(json.nodes) || Array.isArray(json.edges))) {
          const loadedNodes = Array.isArray(json.nodes) ? json.nodes : [];
          const loadedEdges = Array.isArray(json.edges) ? json.edges : [];

          setNodes(loadedNodes);
          setEdges(loadedEdges);

          setHistoryStack([
            {
              nodes: JSON.parse(JSON.stringify(loadedNodes)),
              edges: JSON.parse(JSON.stringify(loadedEdges)),
            },
          ]);
          setHistoryIndex(0);

          setSelectedNodeId(null);
          setSelectedEdgeId(null);

          toast.success(t("toast.workspaceImported"));
        } else {
          toast.error(t("toast.jsonInvalid"));
        }
      } catch (err) {
        toast.error(t("toast.jsonReadFailed"));
        console.error(err);
      }
    };
    reader.readAsText(file);
    event.target.value = "";
  };

  // Clear entire whiteboard canvas with confirmation
  const handleClearWhiteboard = async () => {
    if (nodes.length === 0 && edges.length === 0) {
      toast.info(t("toast.canvasAlreadyEmpty"));
      return;
    }

    const isConfirmed = await confirmDeleteAlert(
      t("alerts.clearCanvasTitle"),
      t("alerts.clearCanvasText")
    );

    if (!isConfirmed) return;

    setNodes([]);
    setEdges([]);
    setSelectedNodeId(null);
    setSelectedEdgeId(null);
    recordHistory([], []);
    showSuccessAlert(t("alerts.successTitle"), t("alerts.canvasCleared"));
  };

  /* #718 — pemilik proyek 13 Okt: "pada linked to epic, ini harusnya linked to
     issue, jadi semua issue bukan hanya epic saja". Baris ini dulu membuang
     segalanya kecuali epic, dan itu dengan perbandingan string MENTAH, sementara
     kolom jenis tugas menyimpan "Epic", "epic", atau kode MasterData — lihat
     komentar pembuka src/lib/jenisIsu.ts. Akibatnya daftar
     pilihan bisa KOSONG tanpa galat apa pun di proyek yang labelnya diubah.

     Yang berubah: tidak ada filter lagi, dan epic hanya diurutkan lebih dulu.
     Urutan itu sengaja boleh best-effort — kalau penanda epic tidak cocok, yang
     hilang cuma urutan, bukan isinya. Kunci JSON yang disimpan TETAP
     "epicTaskId": nilai itu hidup di dalam kolom canvasData baris Documents yang
     lama, dan memindahkannya meng-orphan data yang sudah ada. */
  const jenisLama = (t: { type?: string }) => (t.type || "").trim().toLowerCase();
  const opsiTautanIsu = [...tasks].sort(
    (a, b) => Number(jenisLama(b) === "epic") - Number(jenisLama(a) === "epic")
  );

  /**
   * #582 — salin-tempel papan.
   *
   * Posisi kursor hidup di REF, bukan state: #520 sudah mengukur bahwa satu
   * kibasan mouse yang menulis state memaksa SELURUH kanvas render ulang
   * (298 ms untuk 25 bentuk / 35 garis). Konversi ke koordinat papan dilakukan
   * saat menempel, jadi `getBoundingClientRect` dibayar sekali per tempelan.
   */
  const titikKursorRef = useRef<{ x: number; y: number } | null>(null);

  const koordinatPapan = (clientX: number, clientY: number) => {
    const rect = canvasContainerRef.current?.getBoundingClientRect();
    if (!rect) return null;
    return {
      x: Math.round((clientX - rect.left - panOffset.x) / zoomLevel),
      y: Math.round((clientY - rect.top - panOffset.y) / zoomLevel),
    };
  };

  /**
   * #626 — ke mana hasil tempel mendarat. Peristiwa `paste` dan Ctrl+V TIDAK
   * membawa koordinat, jadi satu-satunya pegangan adalah kursor terakhir. Kalau
   * kursor belum pernah berada di atas papan — menyalin di draw.io, kembali ke
   * Lanpro, langsung Ctrl+V — hasilnya dulu `null`, dan kelompok mendarat di
   * koordinat dokumen ASLI + 30 (terukur: halaman draw.io selebar 1.150 px
   * menaruh bentuk pertamanya di x=210..1150, di luar yang sedang dilihat
   * pengguna). Sekarang titik kursor dipakai kalau memang di atas papan, dan
   * kalau tidak: TENGAH area papan yang terlihat. Tidak ada lagi tempel yang
   * harus dicari.
   */
  const titikKursorTerakhir = (): { x: number; y: number } | null =>
    titikKursorRef.current
      ? koordinatPapan(titikKursorRef.current.x, titikKursorRef.current.y)
      : null;

  const titikTempel = (): { x: number; y: number } | null => {
    const dariKursor = titikKursorTerakhir();
    if (dariKursor) return dariKursor;
    const rect = canvasContainerRef.current?.getBoundingClientRect();
    if (!rect) return null;
    return koordinatPapan(rect.left + rect.width / 2, rect.top + rect.height / 2);
  };

  const salinSeleksi = (kandidat?: FlowNode[]) => {
    const terpilih =
      kandidat && kandidat.length > 0
        ? kandidat
        : copiedNodes.length > 0
          ? copiedNodes
          : nodes.filter((n) => n.id === selectedNodeId);
    if (terpilih.length === 0) {
      toast.info(t("flowchart.copyNothingSelected"));
      return;
    }
    const salinan = kumpulkanSalinan(terpilih, edges);
    copyNodesToClipboard(salinan.nodes, salinan.edges);
    toast.success(
      t("flowchart.copiedShapes", { bentuk: salinan.nodes.length, panah: salinan.edges.length })
    );
  };

  /**
   * #754 — Ctrl+X. draw.io memotong seleksi: isinya masuk clipboard DAN hilang
   * dari papan, dalam SATU langkah yang bisa dibatalkan Ctrl+Z. Sebelumnya
   * pintasan ini tidak terdaftar sama sekali, jadi Ctrl+X diam sementara Ctrl+C
   * dan Ctrl+V jalan — persis kelas keluhan yang #582 perbaiki ("kenapa tidak
   * bisa" tanpa pesan apa pun).
   */
  const potongSeleksi = () => {
    const terpilih =
      copiedNodes.length > 0 ? copiedNodes : nodes.filter((n) => n.id === selectedNodeId);

    if (terpilih.length === 0) {
      if (!selectedEdgeId) {
        toast.info(t("flowchart.copyNothingSelected"));
        return;
      }
      // Hanya garis yang terpilih: potong garisnya saja.
      const sisaGaris = edges.filter((e) => e.id !== selectedEdgeId);
      setEdges(sisaGaris);
      recordHistory(nodes, sisaGaris);
      setSelectedEdgeId(null);
      toast.success(t("flowchart.cutShapes", { bentuk: 0, panah: 1 }));
      return;
    }

    const salinan = kumpulkanSalinan(terpilih, edges);
    copyNodesToClipboard(salinan.nodes, salinan.edges);

    const id = new Set(terpilih.map((n) => n.id));
    const sisaBentuk = nodes.filter((n) => !id.has(n.id));
    // Panah yang salah satu ujungnya terpotong ikut hilang — itulah yang
    // dilakukan draw.io, dan panah menggantung tanpa ujung tidak bisa digambar.
    const sisaGaris = edges.filter((e) => !id.has(e.fromNodeId) && !id.has(e.toNodeId));
    setNodes(sisaBentuk);
    setEdges(sisaGaris);
    recordHistory(sisaBentuk, sisaGaris);
    setCopiedNodes([]);
    setSelectedNodeId(null);
    toast.success(
      t("flowchart.cutShapes", { bentuk: salinan.nodes.length, panah: salinan.edges.length })
    );
  };

  /**
   * Cadangan untuk jalur yang TIDAK memicu peristiwa `paste` (klik-kanan
   * "Tempel di sini"). Hanya `text/plain` yang bisa didapat dari sini — rasa
   * HTML milik draw.io tidak terjangkau, dan itu justru sebabnya peristiwa
   * `paste` di atas jadi jalur utama (#607).
   *
   * `null` berarti sudah ada pesan dibunyikan; pemanggil tidak perlu menambah
   * pesan kedua.
   */
  const bacaTeksPeramban = async (): Promise<string | null> => {
    try {
      if (!navigator.clipboard?.readText) throw new Error("tanpa API clipboard");
      const teks = (await navigator.clipboard.readText()).trim();
      if (!teks) {
        toast.info(t("flowchart.pasteNothing"));
        return null;
      }
      return teks;
    } catch {
      // Peramban menolak, atau halaman tidak dalam konteks aman (http). Papan
      // sendiri masih bisa dipakai: Ctrl+C lalu Ctrl+V di dalam papan.
      toast.info(t("flowchart.tempelTidakTerbaca"));
      return null;
    }
  };

  /** Menulis hasil tempel ke papan: satu jalur untuk semua sumber. */
  const komitTempel = (isi: SalinanPapan, posisi: { x: number; y: number } | null) => {
    if (isi.nodes.length === 0) return;
    const hasil = hasilTempel(isi, posisi ?? undefined);
    const mergedNodes = [...nodes, ...hasil.nodes];
    const mergedEdges = [...edges, ...hasil.edges];

    setNodes(mergedNodes);
    setEdges(mergedEdges);
    recordHistory(mergedNodes, mergedEdges);

    // Hasil tempel langsung terseleksi, sama seperti di Miro: satu tarikan
    // berikutnya memindahkan seluruh kelompok, bukan satu bentuk.
    setCopiedNodes(hasil.nodes);
    setSelectedNodeId(hasil.nodes.length === 1 ? hasil.nodes[0].id : null);

    // #635 — Miro dan draw.io tidak pernah menyuruh penggunanya mencari hasil
    // tempel. Kalau kelompok mendarat keluar layar (kursor tidak terbaca, papan
    // sedang digeser jauh, atau hasilnya dijepit ke dalam papan), layar yang
    // mengikuti kelompoknya, bukan sebaliknya.
    const batasTempel = batasSeluruhBentuk(hasil.nodes);
    if (batasTempel) tampilDiLayar(batasTempel);

    toast.success(
      t("flowchart.pastedShapes", { bentuk: hasil.nodes.length, panah: hasil.edges.length })
    );
  };

  /**
   * #607 — teks apa pun yang datang dari luar papan (peristiwa `paste` atau
   * `readText`) dilewatkan ke penyanding yang sama dengan menu Impor.
   * `true` = sudah ada pesan dibunyikan, pemanggil tidak perlu mengulang.
   */
  const tempelTeksPeramban = (teks: string, posisi: { x: number; y: number } | null): boolean => {
    let diagram: ParsedDiagram;
    try {
      diagram = parseUniversalDiagram(teks);
    } catch {
      diagram = { nodes: [], edges: [] };
    }
    if (diagram.nodes.length === 0) {
      toast.info(t("flowchart.tempelBukanDiagram"));
      return false;
    }
    komitTempel(kumpulkanSalinan(diagram.nodes, diagram.edges), posisi);
    return true;
  };

  /**
   * #607 — jalur SUNGGUH dari aplikasi lain: peristiwa `paste` bawaan peramban.
   *
   * `navigator.clipboard.readText()` hanya melihat `text/plain`, padahal draw.io
   * menyimpan modelnya di atribut `data-mxgraph` pada rasa `text/html` — dan
   * karena div itu tidak punya teks, yang terbaca malah string kosong. Peristiwa
   * `paste` membawa SEMUA rasa tanpa izin apa pun dan jalan di semua peramban,
   * jadi ia yang dipakai duluan; `readText` tinggal jadi cadangan untuk jalur
   * klik-kanan "Tempel di sini" yang tidak memicu peristiwa ini.
   */
  const tempelDariPeristiwa = (e: ClipboardEvent): boolean => {
    if (editorDrawioUtama) return false;
    const aktif = document.activeElement;
    if (
      aktif &&
      (aktif.tagName === "TEXTAREA" ||
        aktif.tagName === "INPUT" ||
        aktif.tagName === "SELECT" ||
        (aktif as HTMLElement).isContentEditable)
    ) {
      return false; // sedang mengetik di kolom teks: paste bukan untuk papan
    }
    if (!isWorkspaceEditable) return false;
    const data = e.clipboardData;
    if (!data) return false;

    const teks = (data.getData("text/html") || data.getData("text/plain") || "").trim();
    const posisi = titikTempel();

    if (teks) {
      if (tempelTeksPeramban(teks, posisi)) e.preventDefault();
      return true;
    }

    // draw.io juga bisa "Copy as Image": yang datang cuma PNG, dan itu memang
    // tidak bisa jadi bentuk yang disunting. Dibilang, bukan didiamkan.
    const types = Array.from(data.types || []);
    e.preventDefault();
    if (types.some((ty) => ty.startsWith("image/"))) {
      toast.info(t("flowchart.tempelHanyaGambar"));
      return true;
    }
    // Clipboard benar-benar kosong: tetap harus bicara (#582 — dulu nol bentuk
    // DAN nol pesan, persis "kenapa tidak bisa" yang dilaporkan 30 Sep).
    toast.info(t("flowchart.pasteNothing"));
    return true;
  };

  const tempelSalinan = async (diTitik?: { x: number; y: number } | null) => {
    const isi = getClipboard();
    if (isi.nodes.length > 0) {
      // Tempel HASIL SALINAN SENDIRI tetap berjenjang +30 dari aslinya bila
      // kursor tidak diketahui (#582): yang dicari pengguna adalah salinan di
      // sebelah sumbernya, bukan di tengah layar.
      komitTempel(isi, diTitik ?? titikKursorTerakhir());
      return;
    }

    const teks = await bacaTeksPeramban();
    if (teks === null) return;
    // Datang dari luar (draw.io): koordinatnya milik dokumen orang lain, jadi
    // TIDAK BOLEH dipakai apa adanya — mendarat di kursor atau tengah papan.
    tempelTeksPeramban(teks, diTitik ?? titikTempel());
  };

  // Pintasan papan dipasang sekali di window; ref ini yang menjamin Ctrl+C/V
  // memakai closure render TERAKHIR (pola yang sama dengan #569). Tanpa ref,
  // menyalin lalu langsung menempel akan membaca clipboard yang basi karena
  // `copiedNodes` tidak berubah saat salinan ditulis.
  const aksiKlipboardRef = useRef({
    salin: salinSeleksi,
    potong: potongSeleksi,
    tempel: tempelSalinan,
    adaSalinanPapan: () => getClipboard().nodes.length > 0,
    tempelPeristiwa: tempelDariPeristiwa,
  });
  useEffect(() => {
    aksiKlipboardRef.current = {
      salin: salinSeleksi,
      potong: potongSeleksi,
      tempel: tempelSalinan,
      adaSalinanPapan: () => getClipboard().nodes.length > 0,
      tempelPeristiwa: tempelDariPeristiwa,
    };
  });

  // Canvas Native Event Listeners for smooth Wheel Zoom/Pan prevention of page scroll
  // Keyboard Shortcuts for extreme flexibility & high-speed diagramming
  //
  // #599 — badan pintasannya tetap closure render TERAKHIR (dibaca lewat ref,
  // pola `aksiKlipboardRef` / #569), tetapi `window` hanya dipasangi SEKALI.
  // Sebelumnya efek ini bergantung pada `nodes`, `historyStack` dan
  // `historyIndex`, jadi setiap commit — terukur 10 kali per sepuluh gerakan
  // menyeret bentuk — membongkar dan memasang ulang dua pendengar.
  const papanKetikRef = useRef<(e: KeyboardEvent) => void>(() => {});
  const papanLepasRef = useRef<(e: KeyboardEvent) => void>(() => {});

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (editorDrawioUtama) return;
      // Ignore keyboard shortcuts when the user is typing in a textarea or input field
      const activeEl = document.activeElement;
      if (
        activeEl &&
        (activeEl.tagName === "TEXTAREA" ||
          activeEl.tagName === "INPUT" ||
          activeEl.tagName === "SELECT")
      ) {
        return;
      }

      // Spacebar hold to pan
      if (e.code === "Space") {
        e.preventDefault();
        setIsSpacePressed(true);
      }

      // #618 — pas ke layar adalah navigasi, bukan suntingan: tetap jalan di
      // papan yang sedang dibaca-saja. Shift+1 mengikuti Cmd+Shift+1 di Miro.
      if (e.shiftKey && e.key === "1") {
        e.preventDefault();
        fitPapanKeLayar();
        return;
      }

      if (!isWorkspaceEditable) {
        if (e.key === "Escape") {
          setSelectedNodeId(null);
          setSelectedEdgeId(null);
          akhiriSambung();
          setCopiedNodes([]);
          setActiveTool("select");
        }
        return;
      }

      // 1. Delete or Backspace for selected items
      if (e.key === "Delete" || e.key === "Backspace") {
        if (selectedNodeId || copiedNodes.length > 0 || selectedEdgeId) {
          e.preventDefault();
          handleDeleteSelected();
        }
      }

      // 2. Escape to deselect everything
      if (e.key === "Escape") {
        // #754 — Escape pertama menutup penyuntingan label dan MENYIMPAN
        // hasilnya; Escape kedua baru melepas seleksi. draw.io berperilaku sama,
        // dan tanpa urutan ini mengetik lalu menekan Escape membuang teks yang
        // sedang ditulis tanpa jejak di riwayat.
        if (suntingLabelId) {
          akhiriSuntingLabel();
          return;
        }
        setSelectedNodeId(null);
        setSelectedEdgeId(null);
        akhiriSambung();
        setCopiedNodes([]);
        setActiveTool("select");
      }

      // #754 — F2 dan Enter membuka kotak label bentuk terpilih, dan mengetik
      // satu huruf langsung menyunting dengan huruf itu menimpa label lama.
      // Ketiganya cara draw.io masuk ke mode teks; sebelumnya satu-satunya jalan
      // adalah mengklik kotak label yang menutupi seluruh badan bentuk, yang
      // justru membuat bentuknya tidak bisa diseret.
      if (selectedNodeId && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (e.key === "F2" || e.key === "Enter") {
          e.preventDefault();
          mulaiSuntingLabel(selectedNodeId);
          return;
        }
        // Spasi DIKECUALIKAN dengan sengaja: ia sudah dipakai di atas sebagai
        // tahan-untuk-geser, dan `e.key`-nya juga satu karakter.
        if (e.key.length === 1 && e.code !== "Space") {
          e.preventDefault();
          const id = selectedNodeId;
          mulaiSuntingLabel(id);
          // Huruf pertamanya tidak boleh hilang: ditulis sebagai label baru,
          // bukan ditambahkan ke label lama.
          setNodes((prev) => prev.map((n) => (n.id === id ? { ...n, label: e.key } : n)));
          return;
        }
      }

      // 3. Arrow Keys to nudge selected node (with snap support)
      // #754 — seluruh KELOMPOK ikut bergeser, bukan hanya bentuk tunggal.
      // Sebelumnya `copiedNodes` diabaikan di sini, jadi memilih lima bentuk
      // lalu menekan panah hanya menggerakkan yang terakhir diklik.
      const idNudge = new Set<string>(copiedNodes.map((n) => n.id));
      if (selectedNodeId) idNudge.add(selectedNodeId);
      if (idNudge.size > 0 && ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key)) {
        e.preventDefault();
        const step = e.shiftKey ? 20 : 5;
        setNodes((prev) =>
          prev.map((n) => {
            if (idNudge.has(n.id)) {
              let nextX = n.x;
              let nextY = n.y;
              if (e.key === "ArrowUp") nextY -= step;
              if (e.key === "ArrowDown") nextY += step;
              if (e.key === "ArrowLeft") nextX -= step;
              if (e.key === "ArrowRight") nextX += step;

              // Constrain
              nextX = Math.max(10, Math.min(nextX, 3500));
              nextY = Math.max(10, Math.min(nextY, 2800));

              return { ...n, x: nextX, y: nextY };
            }
            return n;
          })
        );
      }

      // 4. Ctrl+D or Cmd+D to duplicate
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "d") {
        if (selectedNodeId) {
          e.preventDefault();
          const nodeToDup = nodes.find((n) => n.id === selectedNodeId);
          if (nodeToDup) {
            handleDuplicateNode(nodeToDup);
          }
        }
      }

      // Add: Ctrl+A / Cmd+A - Select All (Prepare state for copying)
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "a") {
        e.preventDefault();
        setCopiedNodes(nodes);
        toast.info(t("toast.nodesSelectedCopy", { count: nodes.length }));
      }

      // Add: Ctrl+C / Cmd+C - Copy seleksi (bentuk + panah di antaranya)
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "c") {
        // Tanpa seleksi sekalipun handler harus bicara: penjaga di luar dulu
        // membuat Ctrl+C diam total, dan satu-satunya petunjuk bahwa tidak ada
        // yang tersalin baru muncul saat korban menekan Ctrl+V.
        e.preventDefault();
        aksiKlipboardRef.current.salin();
      }

      // #754 — Ctrl+X / Cmd+X: potong seleksi. Sebelumnya pintasan ini tidak
      // terdaftar sama sekali padahal Ctrl+C dan Ctrl+V ada, jadi memindahkan
      // sekelompok bentuk berarti menyalin lalu menghapus satu per satu.
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "x") {
        e.preventDefault();
        aksiKlipboardRef.current.potong();
      }

      // Add: Ctrl+V / Cmd+V - Paste di bawah kursor
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "v") {
        // #607 — dua jalur, dan urutannya penting. Kalau papan ini punya salinan
        // sendiri (baru saja Ctrl+C di dalam papan), ia menang dan peristiwa
        // `paste` dicegah. Kalau tidak, JANGAN dicegah: biar peramban yang
        // membunyikan `paste`, karena hanya peristiwa itu yang membawa rasa
        // `text/html` tempat draw.io menyimpan modelnya. `preventDefault()` buta
        // di sini dulu MEMBUNUH jalur draw.io — itulah "kok ngak ada gambarnya".
        if (aksiKlipboardRef.current.adaSalinanPapan()) {
          e.preventDefault();
          aksiKlipboardRef.current.tempel();
        }
      }

      // 5. Ctrl+Z or Cmd+Z for undo
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) {
          handleRedoClick();
        } else {
          handleUndoClick();
        }
      }

      // 6. Ctrl+Y or Cmd+Y for redo
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        handleRedoClick();
      }

      // Add: Ctrl +/- for zooming canvas precisely instead of zooming native browser window
      if ((e.ctrlKey || e.metaKey) && (e.key === "=" || e.key === "+" || e.key === "-")) {
        e.preventDefault();
        geserZoomHalus(e.key === "-" ? 1 / 1.1 : 1.1);
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space") {
        setIsSpacePressed(false);
      }
    };

    papanKetikRef.current = handleKeyDown;
    papanLepasRef.current = handleKeyUp;
  });

  useEffect(() => {
    const saatKetik = (e: KeyboardEvent) => papanKetikRef.current(e);
    const saatLepas = (e: KeyboardEvent) => papanLepasRef.current(e);
    // #607 — satu-satunya jalur yang bisa membaca clipboard aplikasi lain di SEMUA
    // peramban tanpa minta izin: peristiwa `paste` bawaan. `navigator.clipboard
    // .readText()` hanya melihat text/plain, jadi rasa HTML draw.io tidak pernah
    // sampai padanya.
    const saatTempel = (e: Event) => aksiKlipboardRef.current.tempelPeristiwa(e as ClipboardEvent);
    // #643 — kursor dicatat di LEVEL JENDELA, bukan hanya di elemen papan.
    // `handleCanvasMouseMove` hanya jalan kalau pointer berada di atas papan DAN
    // `berinteraksi` sedang mati (ia dilepas saat menyeret/marque/pan), jadi
    // titik tempel bisa basi atau kosong padahal peramban tahu persis di mana
    // kursor berada. Ini hanya menulis ref — tidak ada state, tidak ada render
    // (aturan yang sama dengan #520/#582).
    const saatGerak = (e: MouseEvent) => {
      titikKursorRef.current = { x: e.clientX, y: e.clientY };
    };
    window.addEventListener("keydown", saatKetik);
    window.addEventListener("keyup", saatLepas);
    window.addEventListener("paste", saatTempel);
    window.addEventListener("mousemove", saatGerak, { passive: true });
    return () => {
      window.removeEventListener("keydown", saatKetik);
      window.removeEventListener("keyup", saatLepas);
      window.removeEventListener("paste", saatTempel);
      window.removeEventListener("mousemove", saatGerak);
    };
  }, []);

  // Global mousemove and mouseup listeners for incredibly smooth dragging, resizing, and panning
  const mouseMoveHandlerRef = useRef<((e: MouseEvent) => void) | null>(null);
  const mouseUpHandlerRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    mouseMoveHandlerRef.current = (e: MouseEvent) => {
      handleCanvasMouseMove(e as unknown as React.MouseEvent);
    };
    mouseUpHandlerRef.current = () => {
      handleCanvasMouseUp();
    };
  });

  useEffect(() => {
    if (!berinteraksi) return;

    let frame = 0;
    let latest: MouseEvent | undefined;
    const flushPan = () => {
      frame = 0;
      if (latest) mouseMoveHandlerRef.current?.(latest);
      latest = undefined;
    };
    const onGlobalMouseMove = (e: MouseEvent) => {
      if (isPanning) {
        latest = e;
        if (!frame) frame = requestAnimationFrame(flushPan);
        return;
      }
      if (mouseMoveHandlerRef.current) {
        mouseMoveHandlerRef.current(e);
      }
    };

    const onGlobalMouseUp = () => {
      if (frame) {
        cancelAnimationFrame(frame);
        flushPan();
      }
      if (mouseUpHandlerRef.current) {
        mouseUpHandlerRef.current();
      }
    };

    // Use capturing phase and non-passive listeners for highly responsive tracking
    window.addEventListener("mousemove", onGlobalMouseMove, { capture: true, passive: true });
    window.addEventListener("mouseup", onGlobalMouseUp, { capture: true });

    return () => {
      window.removeEventListener("mousemove", onGlobalMouseMove, { capture: true });
      cancelAnimationFrame(frame);
      window.removeEventListener("mouseup", onGlobalMouseUp, { capture: true });
    };
  }, [berinteraksi, isPanning]);

  // Item #519 — peta kanvas yang isinya belum sampai ke basis data.
  //
  // Tanpa penanda ini, efek muat di bawah menimpa cache perangkat dengan
  // salinan server. Salinan server hanya berisi apa yang terkirim saat flow
  // DIBUAT — yaitu satu node "Mulai" — sehingga setiap bentuk yang digambar
  // setelahnya terhapus diam-diam sebelum pernah dikirim ke mana pun.
  const kunciBelumTersinkron = (projId: string) => `lanpro_flowcharts_unsynced_${projId}`;
  const cadanganTertunda = useRef<{ proyek: string; papan: Set<string> } | null>(null);

  const bacaBelumTersinkron = (projId: string): Record<string, number> => {
    try {
      const peta = JSON.parse(safeLocalStorage.getItem(kunciBelumTersinkron(projId)) || "{}");
      return peta && typeof peta === "object" ? peta : {};
    } catch {
      return {};
    }
  };

  const tandaiBelumTersinkron = (projId: string, flowId: string) => {
    const peta = bacaBelumTersinkron(projId);
    peta[flowId] = Math.max(Date.now(), (peta[flowId] ?? 0) + 1);
    safeLocalStorage.setItem(kunciBelumTersinkron(projId), JSON.stringify(peta));
  };

  const bersihkanTandaBelumTersinkron = (projId: string, flowId: string) => {
    const peta = bacaBelumTersinkron(projId);
    if (!(flowId in peta)) return;
    delete peta[flowId];
    safeLocalStorage.setItem(kunciBelumTersinkron(projId), JSON.stringify(peta));
  };

  /**
   * Rangkai satu papan dari salinan server + salinan perangkat.
   *
   * #567 — baris yang kolom kanvasnya tidak terbaca TIDAK BOLEH menang atas
   * perangkat: papan 0 bentuk akan tampil sebagai "kosong" dan pekerjaan
   * pengguna hilang. Yang dipakai: salinan perangkat terakhir, kalau ada.
   * #588 — lampiran lama tanpa tautan (base64 jalur unggah lama) memang sengaja
   * tidak pernah diunggah; jangan dianggap hilang hanya karena barisnya dimuat.
   */
  const gabungSatuPapan = (
    dariServer: FlowchartData,
    dariPerangkat?: FlowchartData
  ): FlowchartData => {
    if (!dariPerangkat) return dariServer;
    // Penanda rusak TETAP menempel walau isinya diambil dari perangkat: papan
    // ini butuh pemulihan, dan keputusan itu milik pengguna, bukan kita.
    if (dariServer.muatGagal) return { ...dariPerangkat, muatGagal: true };
    const punyaServer = dariServer.documents || [];
    const idSudah = new Set(punyaServer.map((d) => d.id));
    const hanyaPerangkat = (dariPerangkat.documents || []).filter(
      (d) => !d.link && !idSudah.has(d.id)
    );
    return hanyaPerangkat.length
      ? { ...dariServer, documents: [...punyaServer, ...hanyaPerangkat] }
      : dariServer;
  };

  // Load flowcharts list scoped by project ID on load
  useEffect(() => {
    const projId = selectedProject?.id || selectedProject?.key || "default";
    let masihAktif = true;
    cadanganTertunda.current = null;
    const listKey = `lanpro_flowcharts_${projId}`;
    const saved = safeLocalStorage.getItem(listKey);
    let initialList: FlowchartData[] = [];
    if (saved) {
      try {
        initialList = JSON.parse(saved) as FlowchartData[];
      } catch (e) {
        console.error("Error parsing flowcharts list", e);
      }
    }

    setFlowcharts(initialList);
    setSelectedFlowId(null);
    setNodes([]);
    setEdges([]);

    // Sync from backend API documents
    if (selectedProject?.id) {
      fetchFlowcharts(selectedProject.id)
        .then((apiFlowcharts) => {
          if (!masihAktif) return;
          // #519 — bekasnya: `if (apiFlowcharts.length > 0)` lalu menimpa
          // state DAN cache dengan salinan server. Salinan itu tidak pernah
          // berisi kanvas hasil menggambar, jadi penimpaan buta itulah yang
          // membuat diagram yang sudah dibuat "hilang". Yang belum
          // tersinkron dipertahankan; sisanya ikut server.
          const tertunda = bacaBelumTersinkron(projId);
          const cadangan = new Map(initialList.map((f) => [f.id, f]));
          const isiCadangan = (flow: FlowchartData) =>
            JSON.stringify([
              flow.nodes ?? [],
              flow.edges ?? [],
              flow.theme ?? "miro",
              flow.polaPapan ?? "titik",
              flow.name,
              flow.description ?? "",
              flow.category ?? "",
              flow.externalUrl ?? "",
              flow.epicTaskId ?? "",
              adaKonteks(flow.konteks) ? flow.konteks : null,
              (flow.documents ?? [])
                .filter((doc) => typeof doc.link === "string" && /^https?:\/\//i.test(doc.link))
                .map(({ id, name, link, createdAt, createdBy }) => [
                  id,
                  name,
                  link,
                  createdAt,
                  createdBy,
                ]),
              flow.sumberDrawio ?? null,
              flow.editorDrawioUtama === true,
            ]);
          const berbeda = new Set<string>();
          for (const flow of apiFlowcharts) {
            const lokal = cadangan.get(flow.id);
            if (!(flow.id in tertunda) || !lokal || flow.muatGagal) continue;
            if (isiCadangan(flow) === isiCadangan(lokal)) {
              delete tertunda[flow.id];
              bersihkanTandaBelumTersinkron(projId, flow.id);
            } else {
              berbeda.add(flow.id);
            }
          }
          cadanganTertunda.current = { proyek: projId, papan: berbeda };
          const gabungan = [
            ...initialList.filter((f) => f.id in tertunda),
            ...apiFlowcharts
              .filter((f) => !(f.id in tertunda))
              .map((f) => gabungSatuPapan(f, cadangan.get(f.id))),
          ];
          const opened = referencedBoard.current;
          if (
            opened?.projectId === projId &&
            !gabungan.some((board) => board.id === opened.board.id)
          ) {
            gabungan.unshift(opened.board);
          }
          if (gabungan.length > 0) {
            setFlowcharts(gabungan);
            safeLocalStorage.setItem(listKey, JSON.stringify(gabungan));
          }
        })
        .catch((err) => {
          console.warn("Could not sync flowcharts from backend API:", err);
        });
    }
    return () => {
      masihAktif = false;
    };
  }, [selectedProject?.id, selectedProject?.key]);

  // Init empty flowchart state
  const createDefaultInitialFlowchart = (currentList: FlowchartData[]) => {
    const projId = selectedProject?.id || selectedProject?.key || "default";
    setFlowcharts(currentList);
    safeLocalStorage.setItem(`lanpro_flowcharts_${projId}`, JSON.stringify(currentList));

    // Set active flow states to empty (not pre-selected)
    setSelectedFlowId(null);
    setNodes([]);
    setEdges([]);
    setHistoryStack([]);
    setHistoryIndex(0);
    setRightViewMode("embed");
  };

  // Select flowchart handler
  const handleSelectFlowchart = (id: string, listToUse?: FlowchartData[]) => {
    const list = listToUse || flowcharts;
    const found = list.find((f) => f.id === id);
    if (found) {
      setSelectedFlowId(id);
      // #613 — pola papan adalah pilihan per papan, jadi ia ikut berpindah
      // bersama papan yang dibuka, bukan tertinggal dari papan sebelumnya.
      setPolaPapan(found.polaPapan || "titik");
      const loadedNodes = found.nodes || [];
      const loadedEdges = found.edges || [];
      setNodes(loadedNodes);
      setEdges(loadedEdges);
      setHistoryStack([
        {
          nodes: JSON.parse(JSON.stringify(loadedNodes)),
          edges: JSON.parse(JSON.stringify(loadedEdges)),
        },
      ]);
      setHistoryIndex(0);

      // Clean selections
      setSelectedNodeId(null);
      setSelectedEdgeId(null);
      akhiriSambung();
      // #534 — papan yang isinya jauh dari titik asal dulu "direset" menjadi
      // layar kosong. Yang benar adalah menunjukkannya, bukan memindahkan angka.
      pasKeLayar(batasSeluruhBentuk(loadedNodes));
      setRightViewMode("canvas");
    }
  };

  useEffect(() => {
    if (issueReference?.kind !== "flowchart" || issueReference.projectId !== selectedProject?.id)
      return;
    const request = new AbortController();
    fetchReferencedFlowchart(issueReference.projectId, issueReference.id, request.signal)
      .then((board) => {
        if (request.signal.aborted) return;
        referencedBoard.current = { projectId: issueReference.projectId, board };
        setFlowcharts((current) => [board, ...current.filter((item) => item.id !== board.id)]);
        handleSelectFlowchart(board.id, [board]);
        const node = board.nodes?.find((item) => item.id === issueReference.nodeId);
        if (node && !board.editorDrawioUtama) {
          setRightViewMode("canvas");
          setSelectedNodeId(node.id);
          pasKeLayar(batasSeluruhBentuk([node]));
        }
      })
      .catch(() => {
        if (!request.signal.aborted) toast.error(t("issueReferences.openFailed"));
      })
      .finally(() => {
        if (!request.signal.aborted) clearIssueReference(issueReference);
      });
    return () => request.abort();
  }, [issueReference, selectedProject?.id, clearIssueReference]);

  // Open creation flow modal
  const openCreateModal = () => {
    const resolvedCreator = getResolvedAuthor();

    setModalMode("create");
    setFlowName("");
    setFlowEpicId("");
    setFlowDescription("");
    setFlowCategory("Panduan");
    setFlowCreator(resolvedCreator);
    setFlowExternalUrl("");
    setFlowKonteks(KONTEKS_KOSONG);
    setIsModalOpen(true);
  };

  // Add Document Modal Handlers (#583 — tautan dokumen menggantikan unggah berkas)
  const openUploadDocumentModal = (e: React.MouseEvent) => {
    e.stopPropagation();
    setUploadDocName("");
    setUploadDocLink("");
    setIsUploadDocModalOpen(true);
  };

  const closeUploadDocumentModal = () => {
    setIsUploadDocModalOpen(false);
    setUploadDocName("");
    setUploadDocLink("");
  };

  const handleSaveDocument = () => {
    const nama = uploadDocName.trim();
    const tautan = uploadDocLink.trim();

    if (!nama || !tautan) {
      toast.error(t("toast.docLinkRequired"));
      return;
    }
    // Tanpa ini `href={doc.link}` bisa berisi "javascript:" dan tersentuh siapa pun
    // yang membuka daftar dokumen.
    if (!/^https?:\/\//i.test(tautan)) {
      toast.error(t("toast.docLinkInvalid"));
      return;
    }

    if (!selectedFlowId) {
      toast.error(t("toast.pickFlowchartFirst"));
      return;
    }

    const projId = selectedProject?.id || selectedProject?.key || "default";

    const newDoc: FlowchartDocument = {
      id: `doc-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      name: nama,
      link: tautan,
      createdAt: new Date().toLocaleString("id-ID"),
      createdBy: getResolvedAuthor(),
    };

    setFlowcharts((currentFlowcharts) => {
      const updatedList = currentFlowcharts.map((f) => {
        if (f.id === selectedFlowId) {
          return {
            ...f,
            documents: [...(f.documents || []), newDoc],
            lastEditedAt: new Date().toLocaleString("id-ID"),
          };
        }
        return f;
      });
      try {
        safeLocalStorage.setItem(`lanpro_flowcharts_${projId}`, JSON.stringify(updatedList));
      } catch (err) {
        console.warn("Storage quota exceeded, could not save locally:", err);
      }
      return updatedList;
    });

    toast.success(t("toast.docLinkSaved"));
    closeUploadDocumentModal();
  };

  /**
   * Hapus satu lampiran (#587).
   *
   * Tombolnya belum pernah ada: daftar dokumen hanya bisa ditambah, jadi
   * tautan yang salah ketik menumpuk selamanya. Sama seperti penambahan,
   * lampiran hidup di daftar perangkat — kolom `documents` tidak ikut ke
   * basis data (tercatat sebagai #588).
   */
  const hapusTautanDokumen = async (docId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!selectedFlowId) return;

    const isConfirmed = await confirmDeleteAlert(
      t("alerts.deleteDocumentTitle"),
      t("alerts.deleteDocumentText")
    );
    if (!isConfirmed) return;

    const projId = selectedProject?.id || selectedProject?.key || "default";
    setFlowcharts((currentFlowcharts) => {
      const updatedList = currentFlowcharts.map((f) =>
        f.id === selectedFlowId
          ? {
              ...f,
              documents: (f.documents || []).filter((d) => d.id !== docId),
              lastEditedAt: new Date().toLocaleString("id-ID"),
            }
          : f
      );
      try {
        safeLocalStorage.setItem(`lanpro_flowcharts_${projId}`, JSON.stringify(updatedList));
      } catch (err) {
        console.warn("Storage quota exceeded, could not save locally:", err);
      }
      return updatedList;
    });

    showSuccessAlert(t("alerts.successTitle"), t("alerts.docDeleted"));
  };

  // Open edit description modal
  const openEditModal = (flow: FlowchartData, e: React.MouseEvent) => {
    e.stopPropagation();
    setModalMode("edit");
    setEditingFlowId(flow.id);
    setFlowName(flow.name);
    setFlowEpicId(flow.epicTaskId || "");
    setFlowDescription(flow.description || "");
    setFlowCategory(flow.category || "Panduan");
    setFlowCreator(tampilanNamaPembuat(flow, getResolvedAuthor()));
    setFlowExternalUrl(flow.externalUrl || "");
    setFlowKonteks({ ...KONTEKS_KOSONG, ...(flow.konteks || {}) });
    setIsModalOpen(true);
  };

  // ─── SATU KEPUTUSAN UNTUK TIGA JALUR KIRIM ─────────────────────────────────────
  //
  // Item #519 — di sinilah letak kerusakan aslinya. Dahulu blok ini memanggil prop
  // `onSaveFlowcharts`, tetapi tidak ada satu pun pemanggil <FlowchartView> yang pernah
  // mengirimkannya (diperiksa pada seluruh riwayat git), jadi pengiriman ke server
  // selalu dilewati sementara toast tetap membunyikan "berhasil menyimpan".

  /**
   * Papan ini punya baris di basis data? Flow yang baru dibuat di daftar perangkat
   * memakai id "flow_..." dan belum pernah di-POST, jadi tidak ada yang bisa di-PUT.
   */
  /**
   * #567 — jalan keluar dari kunci. Papan yang tidak terbaca sengaja dikunci,
   * tapi kunci tanpa palang adalah cara lain untuk menghapus kerja orang:
   * pengguna yang sudah melihat isi peralatannya utuh harus bisa memutuskan
   * untuk mempercayainya dan mengirimnya balik.
   */
  const pulihkanPapanMuat = () => {
    if (!selectedFlowId) return;
    const projId = selectedProject?.id || selectedProject?.key || "default";
    setFlowcharts((daftar) => {
      const berikutnya = daftar.map((f) =>
        f.id === selectedFlowId ? { ...f, muatGagal: undefined } : f
      );
      safeLocalStorage.setItem(`lanpro_flowcharts_${projId}`, JSON.stringify(berikutnya));
      return berikutnya;
    });
    toast.success(t("flowchart.pulihkanSelesai"));
  };

  const papanPunyaBarisServer = () =>
    Boolean(selectedProject?.id) && !!selectedFlowId && !selectedFlowId.startsWith("flow_");

  /**
   * Satu kali pengiriman papan ke barisnya — dipakai tombol Simpan, autosave (#538),
   * dan pengiriman saat keluar, supaya ketiganya tidak bisa mengambil keputusan berbeda.
   *
   * `senyap` menelan toast dan melempar kesalahan ke pemanggilnya: autosave berjalan
   * tanpa diminta, jadi membunyikan toast tiap beberapa detik akan menimbun layar;
   * kegagalannya cukup terbaca di bilah status dock.
   */
  const kirimKanvasKeServer = async (opts: { senyap: boolean; sumberPaksa?: string }) => {
    const idProyek = selectedProject?.id;
    const projId = idProyek || selectedProject?.key || "default";
    if (!selectedFlowId) return;
    if (!idProyek || selectedFlowId.startsWith("flow_")) {
      if (!opts.senyap) toast.error(t("flowchart.saveNoServerRow"));
      throw new Error("flowchart-no-server-row");
    }
    const alur = flowcharts.find((f) => f.id === selectedFlowId);
    // #567 — dicek DI SINI, bukan di pemanggilnya, supaya tombol Simpan,
    // autosave (#538) dan kirim-saat-keluar tidak bisa mengambil keputusan
    // berbeda. Melempar, bukan mengembalikan, agar pemanggil tidak menandai
    // "tersimpan" atas papan yang justru sedang dikunci.
    if (alur?.muatGagal) {
      if (!opts.senyap) toast.error(t("flowchart.kunciMuatGagal"));
      throw new Error("flowchart-muat-gagal");
    }
    const dibaca = versiPapan.current.get(selectedFlowId) ?? alur?.versiMuat ?? null;
    const penandaSaatKirim = bacaBelumTersinkron(projId)[selectedFlowId];
    // #685 — sumber yang belum disimpan mengalahkan sumber di baris; kalau tidak
    // ada impor baru, berkas yang tersimpan sebelumnya yang dipakai.
    // #685 — `sumberPaksa` datang dari editor draw.io: XML yang baru diterima
    // belum tentu sudah masuk state (setState tidak sinkron), dan autosave yang
    // berjalan sesudahnya harus memakai XML itu, bukan salinan baris yang basi.
    const sumberAktif =
      opts.sumberPaksa ??
      (sumberImpor?.flowId === selectedFlowId ? sumberImpor.xml : (alur?.sumberDrawio ?? null));
    try {
      const stempel = await updateFlowchartApi(idProyek, selectedFlowId, {
        // #568 — tanpa ini server tidak bisa membedakan "tab ini basi" dari
        // "tab ini yang terbaru".
        versiDibaca: dibaca,
        name: alur?.name ?? flowName,
        nodes,
        edges,
        externalUrl: alur?.externalUrl ?? flowExternalUrl,
        description: alur?.description ?? flowDescription,
        category: alur?.category ?? flowCategory,
        // #570 — keduanya ikut ke dalam `isiPapan` autosave. Kalau tidak ikut
        // dikirim, status "Tersimpan" jadi bohong dan nilainya kembali ke
        // bawaan setelah muat ulang.
        theme: canvasTheme,
        polaPapan,
        epicTaskId: alur?.epicTaskId ?? flowEpicId,
        // #583 — empat blok detail hidup di payload yang sama dengan isi papan.
        // Jalur tulis mana pun yang tidak membawanya akan menghapusnya saat
        // autosave menimpa baris (pelajaran yang sama dengan #570).
        konteks: alur?.konteks ?? flowKonteks,
        // #588 — tanpa baris ini daftar "Tautan Dokumen" tetap tidak pernah
        // sampai ke server, padahal tombol hapusnya (#587) sudah ada.
        documents: alur?.documents,
        // #685 — sumber kanonik ikut SEMUA jalur tulis (tombol Simpan, autosave,
        // kirim-saat-keluar). Pelajaran #570/#583/#613: kunci yang tidak ikut
        // terkirim akan dihapus oleh jalur tulis berikutnya.
        sumberDrawio: sumberAktif ?? undefined,
        editorDrawioUtama: alur?.editorDrawioUtama,
      });
      if (stempel) {
        versiPapan.current.set(selectedFlowId, stempel);
        // Sumber sudah duduk di barisnya; state sementara tidak diperlukan lagi.
        if (sumberImpor?.flowId === selectedFlowId) setSumberImpor(null);
      }
      if (bacaBelumTersinkron(projId)[selectedFlowId] === penandaSaatKirim) {
        bersihkanTandaBelumTersinkron(projId, selectedFlowId);
      }
      if (cadanganTertunda.current?.proyek === projId) {
        cadanganTertunda.current.papan.delete(selectedFlowId);
      }
      if (!opts.senyap) {
        toast.success(t("flowchart.savedToDb", { shapes: nodes.length, arrows: edges.length }));
        // Jujur soal batas: kalau sumber tidak muat, papan TERSIMPAN tetapi
        // ekspor-ulang sumbernya nanti tidak identik. Pengguna harus tahu itu
        // sekarang, bukan saat berkasnya berbeda.
        if (sumberAktif && !sumberMuatDisimpan({ nodes, edges, sumberDrawio: sumberAktif })) {
          toast.warning(t("flowchart.sumberTerlaluBesar"), { duration: 8000 });
        }
      }
    } catch (apiErr) {
      console.warn("Could not save flowchart canvas to API:", apiErr);
      const konflik = (apiErr as any)?.status === 409;
      if (konflik) {
        // #568 — penolakan tidak boleh jadi toast yang lewat: kerja pengguna
        // sedang ditolak, dan autosave akan mengulang kegagalan yang sama.
        setPapanKonflik(selectedFlowId);
      }
      if (!opts.senyap) {
        toast.error(
          konflik
            ? t("flowchart.kunciKonflik")
            : t("flowchart.saveToDbFailed", {
                penyebab: apiErr instanceof Error ? apiErr.message : String(apiErr),
              })
        );
      }
      throw apiErr;
    }
  };

  /**
   * #685 — jembatan simpan editor draw.io.
   *
   * Editor mengirim `<mxfile>` lewat `autosave`; yang disimpan adalah byte itu,
   * bukan hasil konversi model native. Urutannya penting: server dulu, baru
   * state daftar — kalau state diperbarui lebih dulu, autosave yang berjalan
   * bersamaan bisa mengirim sumber baru ke baris yang belum menerimanya.
   */
  const handleSimpanDrawio = async (xmlSumber: string) => {
    if (!selectedFlowId) throw new Error(t("flowchart.saveNoServerRow"));
    // Papan lokal (`flow_...`) belum punya baris server. Tanpa penjagaan ini
    // autosave editor akan tampak berhasil padahal tidak ada yang tersimpan.
    if (!selectedProject?.id || selectedFlowId.startsWith("flow_")) {
      throw new Error(t("flowchart.saveNoServerRow"));
    }
    if (!adalahDrawio(xmlSumber)) throw new Error(t("flowchart.drawioBukanXml"));
    const byte = panjangByte(xmlSumber);
    if (byte > BATAS_BYTE_SUMBER) {
      throw new Error(
        t("flowchart.drawioTerlaluBesar", {
          ukuran: (byte / 1024 / 1024).toFixed(1),
          batas: (BATAS_BYTE_SUMBER / 1024 / 1024).toFixed(0),
        })
      );
    }
    if (!sumberMuatDisimpan({ ...currentFlowMetadata, nodes, edges, sumberDrawio: xmlSumber })) {
      throw new Error(t("flowchart.drawioPayloadTerlaluBesar"));
    }
    try {
      await kirimKanvasKeServer({ senyap: true, sumberPaksa: xmlSumber });
    } catch (galat) {
      if ((galat as { status?: number })?.status === 409) {
        throw new Error(t("flowchart.kunciKonflik"));
      }
      throw galat instanceof Error ? galat : new Error(String(galat));
    }
    sumberTersimpanDrawio.current = xmlSumber;
    updateFlowchart(selectedFlowId, {
      sumberDrawio: xmlSumber,
      formatSumber: FORMAT_SUMBER,
    });
    tandaiTersimpanOtomatis();
  };

  /**
   * #685 — menyamakan model native dengan sumber yang baru disunting di draw.io.
   *
   * Sumber adalah yang kanonik; model native hanya turunannya. Tanpa langkah ini
   * papan di layar tetap menampilkan bentuk LAMA sesudah editor ditutup, dan
   * suntingan native berikutnya akan menulis model yang sudah tidak cocok
   * dengan sumber yang tersimpan. Dijalankan sekali saat menutup editor, bukan
   * setiap autosave — mengganti nodes/edges di tengah sesi draw.io akan
   * membuang seleksi dan riwayat berulang kali.
   */
  const segarkanModelDariSumber = async (xmlSumber: string, masihAktif = () => true) => {
    try {
      const keputusan = await putuskanImporDiagram(xmlSumber, "editor.drawio");
      if (!masihAktif()) return null;
      // Sumber sudah tersimpan. Bila konversi native menolak atau gagal dijeraf,
      // jangan ganti papan dengan hasil kosong — papan lama lebih baik daripada
      // kanvas kosong yang terlihat seperti pekerjaan hilang.
      if (!keputusan.sumber || keputusan.sebab) {
        console.warn(
          "Sumber draw.io tersimpan, tetapi model native tidak dapat dijeraf:",
          keputusan.pesan
        );
        return null;
      }
      const baru = keputusan.hasil;
      if (!baru || !Array.isArray(baru.nodes) || !Array.isArray(baru.edges)) return null;
      setNodes(baru.nodes);
      setEdges(baru.edges);
      setHistoryStack([
        {
          nodes: JSON.parse(JSON.stringify(baru.nodes)),
          edges: JSON.parse(JSON.stringify(baru.edges)),
        },
      ]);
      setHistoryIndex(0);
      setSelectedNodeId(null);
      setSelectedEdgeId(null);
      pasKeLayar(batasSeluruhBentuk(baru.nodes));
      return baru;
    } catch (galat) {
      // Sumber sudah tersimpan di server; kegagalan menggambar ulang tidak boleh
      // menyamar sebagai kegagalan menyimpan. Papan akan memakai versi server
      // pada muat berikutnya.
      console.warn("Sumber draw.io tersimpan, tetapi model native gagal disegarkan:", galat);
      return null;
    }
  };

  // #897: papan dari era editor draw.io memuat XML sebelum menerima suntingan native.
  useEffect(() => {
    if (!isEditorActive || !selectedFlowId || !editorDrawioUtama || !sumberDrawioAktif) return;
    let aktif = true;
    const muatModel = async () => {
      const model =
        sumberDrawioAktif === SUMBER_DRAWIO_KOSONG
          ? { nodes: [], edges: [] }
          : await segarkanModelDariSumber(sumberDrawioAktif, () => aktif);
      if (!aktif) return;
      if (!model) {
        toast.error(t("flowchart.nativeSourceLoadFailed"));
        return;
      }
      updateFlowchart(selectedFlowId, {
        nodes: model.nodes,
        edges: model.edges,
        editorDrawioUtama: false,
      });
    };
    void muatModel();
    return () => {
      aktif = false;
    };
  }, [isEditorActive, selectedFlowId, editorDrawioUtama, sumberDrawioAktif]);

  const bukaEditorDrawio = () => {
    sumberSaatBukaDrawio.current = sumberDrawioAktif;
    sumberTersimpanDrawio.current = sumberDrawioAktif;
    setEditorDrawioTerbuka(true);
  };

  const tutupEditorDrawio = () => {
    setEditorDrawioTerbuka(false);
    const akhir = sumberTersimpanDrawio.current;
    if (!editorDrawioUtama && akhir && akhir !== sumberSaatBukaDrawio.current) {
      void segarkanModelDariSumber(akhir);
    }
  };

  /* ─── #538 AUTOSAVE PAPAN ─────────────────────────────────────────────────────── */
  //
  // Papan mengirim dirinya sendiri beberapa detik setelah pengguna berhenti
  // menggerakkan isinya. Kebijakannya (jeda, jangan kirim isi yang sama, jangan
  // potong seretan, jangan menumpuk kiriman) ada di useFlowchartAutosave.
  //
  // `isiPapan` hanya berganti identitas kalau isi papan benar-benar berubah, jadi
  // menggerakkan mouse, memperbesar, atau membuka panel tidak memasang timer baru;
  // nama/category ikut di dalamnya supaya mengganti nama papan juga tersimpan
  // sendiri. Salinan perangkat tetap ditulis tiap 1,5 detik oleh efek di atas.
  const isiPapan = useMemo(
    () => ({
      nodes,
      edges,
      canvasTheme,
      polaPapan,
      name: currentFlowMetadata?.name ?? flowName,
      description: currentFlowMetadata?.description ?? flowDescription,
      category: currentFlowMetadata?.category ?? flowCategory,
      externalUrl: currentFlowMetadata?.externalUrl ?? flowExternalUrl,
      // #588 — menambah/menghapus satu tautan adalah perubahan papan, bukan
      // sekadar perubahan daftar di layar; tanpa ini autosave menganggap isinya
      // sama dan tidak pernah mengirimnya.
      documents: currentFlowMetadata?.documents,
      // #685 — sumber yang baru diimpor juga perubahan papan. Tanpa baris ini
      // autosave menganggap isinya sama persis dan tidak pernah mengirim
      // berkasnya, jadi sumber hilang tanpa pernah tersimpan.
      sumberDrawio: sumberDrawioAktif,
    }),
    [
      nodes,
      edges,
      canvasTheme,
      polaPapan,
      currentFlowMetadata?.name,
      currentFlowMetadata?.description,
      currentFlowMetadata?.category,
      currentFlowMetadata?.externalUrl,
      currentFlowMetadata?.documents,
      flowName,
      flowDescription,
      flowCategory,
      flowExternalUrl,
      sumberDrawioAktif,
    ]
  );

  const {
    status: statusSimpan,
    jam: jamSimpan,
    tandaiTersimpan: tandaiTersimpanOtomatis,
    adaPerubahan,
    simpanSekarang,
  } = useFlowchartAutosave({
    isi: isiPapan,
    boleh: isWorkspaceEditable && !editorDrawioTerbuka && papanPunyaBarisServer(),
    papan: selectedFlowId,
    diseret: draggingNodeId !== null || resizingNodeId !== null || marqueeBox !== null,
    kirim: (_, manual) => kirimKanvasKeServer({ senyap: !manual }),
  });

  const labelStatusSimpan =
    statusSimpan === "menyimpan"
      ? t("flowchart.autosaveSaving")
      : statusSimpan === "gagal"
        ? t("flowchart.autosaveFailed")
        : jamSimpan
          ? t("flowchart.autosavedAt", {
              jam: jamSimpan.toLocaleTimeString(undefined, {
                hour: "2-digit",
                minute: "2-digit",
              }),
            })
          : t("flowchart.autosaveSaved");

  const simpanKanvasPerangkat = () => {
    if (!selectedFlowId) return;
    const projId = selectedProject?.id || selectedProject?.key || "default";
    const daftar = flowcharts.map((flow) =>
      flow.id === selectedFlowId
        ? {
            ...flow,
            nodes,
            edges,
            theme: canvasTheme,
            polaPapan,
            ...(sumberDrawioAktif
              ? { sumberDrawio: sumberDrawioAktif, formatSumber: FORMAT_SUMBER }
              : {}),
            lastEditedAt: new Date().toLocaleString("id-ID"),
          }
        : flow
    );
    safeLocalStorage.setItem(`lanpro_flowcharts_${projId}`, JSON.stringify(daftar));
    tandaiBelumTersinkron(projId, selectedFlowId);
    setFlowcharts(daftar);
  };

  const simpanPerangkatRef = useRef(simpanKanvasPerangkat);
  useEffect(() => {
    simpanPerangkatRef.current = simpanKanvasPerangkat;
  });
  useEffect(() => {
    if (!selectedFlowId || !isWorkspaceEditable || editorDrawioUtama || editorDrawioTerbuka) return;
    const timer = setTimeout(() => {
      if (adaPerubahan()) simpanPerangkatRef.current();
    }, 1500);
    return () => clearTimeout(timer);
  }, [
    isiPapan,
    selectedFlowId,
    isWorkspaceEditable,
    editorDrawioUtama,
    editorDrawioTerbuka,
    adaPerubahan,
  ]);

  const handleSaveWorkspace = async () => {
    if (!selectedFlowId) return;
    if (adaPerubahan()) simpanKanvasPerangkat();
    await simpanSekarang({ paksa: true, manual: true });
  };

  const sinkronSaatKeluar = () => {
    if (!isWorkspaceEditable || !selectedFlowId || editorDrawioTerbuka) return;
    const projId = selectedProject?.id || selectedProject?.key || "default";
    const lokal = cadanganTertunda.current;
    const pulihkan =
      lokal?.proyek === projId &&
      lokal.papan.has(selectedFlowId) &&
      selectedFlowId in bacaBelumTersinkron(projId);
    if (!adaPerubahan() && !pulihkan) return;
    if (adaPerubahan()) simpanKanvasPerangkat();
    if (papanPunyaBarisServer()) void simpanSekarang({ paksa: pulihkan });
  };

  /**
   * #569 — fungsi di atas dulu hanya dipanggil SATU tombol ("kembali ke daftar"
   * di panel, :2983). Keluar lewat menu samping me-unmount view ini, dan efek
   * muatnya memakai salinan server — jadi sampai jeda autosave 4 detik, kerja
   * terakhir hilang tanpa jejak. Sekarang tiga jalan keluar sekaligus dijaga:
   * unmount (navigasi dalam aplikasi), tab disembunyikan, dan penutupan tab.
   *
   * Ref ditulis di dalam efek tanpa daftar dependensi: penutupnya harus memakai
   * `sinkronSaatKeluar` render TERAKHIR, bukan yang pertama kali dipasang.
   */
  const sinkronRef = useRef(sinkronSaatKeluar);
  useEffect(() => {
    sinkronRef.current = sinkronSaatKeluar;
  });
  useEffect(() => {
    const saatTutup = () => sinkronRef.current();
    const saatSembunyi = () => {
      if (document.visibilityState === "hidden") saatTutup();
    };
    window.addEventListener("beforeunload", saatTutup);
    document.addEventListener("visibilitychange", saatSembunyi);
    return () => {
      window.removeEventListener("beforeunload", saatTutup);
      document.removeEventListener("visibilitychange", saatSembunyi);
      saatTutup();
    };
  }, []);

  // Delete an entire flowchart diagram
  const handleDeleteFlowchart = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();

    const isConfirmed = await confirmDeleteAlert(
      t("alerts.deleteFlowchartTitle"),
      t("alerts.deleteFlowchartText")
    );

    if (!isConfirmed) return;

    const projId = selectedProject?.id || selectedProject?.key || "default";
    const remaining = flowcharts.filter((f) => f.id !== id);
    setFlowcharts(remaining);
    safeLocalStorage.setItem(`lanpro_flowcharts_${projId}`, JSON.stringify(remaining));
    bersihkanTandaBelumTersinkron(projId, id);

    if (selectedFlowId === id) {
      if (remaining.length > 0) {
        handleSelectFlowchart(remaining[0].id, remaining);
      } else {
        setSelectedFlowId(null);
        setNodes([]);
        setEdges([]);
      }
    }

    showSuccessAlert(t("alerts.successTitle"), t("alerts.flowchartDeleted"));

    if (selectedProject?.id && !id.startsWith("flow_")) {
      try {
        await deleteFlowchartApi(selectedProject.id, id);
      } catch (err) {
        console.warn("Could not delete flowchart from API:", err);
      }
    }
  };

  // Modal Submit (Create / Edit metadata)
  const handleModalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!flowName.trim()) {
      toast.error(t("toast.flowNameRequired"));
      return;
    }

    const projId = selectedProject?.id || selectedProject?.key || "default";
    const listKey = `lanpro_flowcharts_${projId}`;

    const currentAuthor = getResolvedAuthor();
    const currentTimestamp = new Date().toLocaleString("id-ID");

    // #583 — kolom `description` tetap terisi satu teks manusia (daftar
    // Dokumentasi memakainya sebagai subjudul, lihat #136). Sejak ada empat
    // blok, Problem Statement-lah pemilik kolom itu: kalau ia dikosongkan,
    // subjudulnya ikut kosong, bukan kembali menampilkan teks lama yang sudah
    // dibuang pengguna. Flow lama yang belum punya blok tetap menyimpan
    // deskripsinya sendiri.
    const asal = flowcharts.find((f) => f.id === editingFlowId);
    const punyaBlok = adaKonteks(flowKonteks) || adaKonteks(asal?.konteks);
    const deskripsi = punyaBlok ? flowKonteks.masalah.trim() : flowDescription;

    if (modalMode === "create") {
      const newId = "flow_" + Date.now();
      const newFlow: FlowchartData = {
        id: newId,
        name: flowName.trim(),
        category: flowCategory,
        epicTaskId: flowEpicId,
        description: deskripsi,
        konteks: flowKonteks,
        nodes: [],
        edges: [],
        theme: "miro",
        createdAt: new Date().toLocaleDateString("id-ID"),
        // Item #268 — baris optimistik ini dibuat SEBELUM server menjawab, dan
        // dulu bentuknya berbeda dari yang nanti dipulangkan server: di sini
        // `createdBy` berisi nama, di server ia berisi id. Begitu daftarnya
        // disegarkan, bentuknya berganti diam-diam dan pemeriksaan kepemilikan
        // ikut berubah hasilnya. Sekarang keduanya diisi sama seperti bentuk
        // dari server, jadi tampilan sebelum dan sesudah refresh konsisten.
        createdBy: currentUserId || flowCreator || currentAuthor,
        createdByName: flowCreator || currentAuthor,
        lastEditedAt: currentTimestamp,
        externalUrl: flowExternalUrl,
      };

      const updated = [newFlow, ...flowcharts];
      setFlowcharts(updated);
      safeLocalStorage.setItem(listKey, JSON.stringify(updated));
      setCurrentPage(1);
      setSearchQuery("");
      setIsModalOpen(false);
      toast.success(t("toast.flowCreated", { nama: flowName }));

      let daftarAkhir = updated;
      let idAkhir = newId;
      // Async sync with backend API — ganti id lokal dengan UUID server (#317).
      if (selectedProject?.id) {
        try {
          const serverId = await createFlowchartApi(selectedProject.id, newFlow);
          if (serverId) {
            idAkhir = serverId;
            daftarAkhir = updated.map((f) => (f.id === newId ? { ...f, id: serverId } : f));
            setFlowcharts(daftarAkhir);
            safeLocalStorage.setItem(listKey, JSON.stringify(daftarAkhir));
          }
        } catch (apiErr) {
          console.warn("API sync error (saved locally):", apiErr);
          toast.error(t("toast.syncFailed") + (apiErr instanceof Error ? apiErr.message : ""));
        }
      }
      handleSelectFlowchart(idAkhir, daftarAkhir);
      setIsEditorActive(true);
    } else {
      // Edit
      const updated = flowcharts.map((f) => {
        if (f.id === editingFlowId) {
          return {
            ...f,
            name: flowName.trim(),
            category: flowCategory,
            epicTaskId: flowEpicId,
            description: deskripsi,
            konteks: flowKonteks,
            // `createdBy` sengaja TIDAK ikut ditulis ulang: modal ini hanya
            // punya nama tampilan penulis, bukan id-nya. Menyalinkannya ke
            // `createdBy` membuat pemeriksaan kepemilikan (#268) membaca nama
            // sebagai id, dan pemiliknya kehilangan hak sunting/hapus begitu
            // daftar disegarkan dari server.
            externalUrl: flowExternalUrl,
            lastEditedAt: currentTimestamp,
          };
        }
        return f;
      });

      setFlowcharts(updated);
      safeLocalStorage.setItem(listKey, JSON.stringify(updated));
      toast.success(t("toast.docUpdated"));
      setIsModalOpen(false);

      if (selectedProject?.id && editingFlowId && !editingFlowId.startsWith("flow_")) {
        try {
          const foundFlow = updated.find((f) => f.id === editingFlowId);
          // Papan yang SEDANG dibuka di layar: kirim state hidup, bukan salinan
          // daftar yang bisa tertinggal, dan bawa tema + tautan epic sekalian.
          // Tanpa keduanya PUT di sini menghapusnya dari payload — persis kelas
          // #570: nilainya kembali ke bawaan setelah muat ulang.
          const papanTerbuka = editingFlowId === selectedFlowId;
          const stempelEdit = await updateFlowchartApi(selectedProject.id, editingFlowId, {
            versiDibaca: versiPapan.current.get(editingFlowId) ?? foundFlow?.versiMuat ?? null,
            name: flowName.trim(),
            nodes: papanTerbuka ? nodes : foundFlow?.nodes || [],
            edges: papanTerbuka ? edges : foundFlow?.edges || [],
            externalUrl: flowExternalUrl,
            description: deskripsi,
            konteks: flowKonteks,
            theme: papanTerbuka ? canvasTheme : foundFlow?.theme,
            polaPapan: papanTerbuka ? polaPapan : foundFlow?.polaPapan,
            epicTaskId: flowEpicId,
            // Item #144 — tanpa baris ini kategorinya hanya bertahan di
            // localStorage dan hilang begitu cache dibersihkan.
            category: flowCategory,
            // #588 — PUT yang tidak membawa daftar lampiran akan menghapusnya
            // dari payload begitu pengguna menyunting deskripsi.
            documents: foundFlow?.documents,
            sumberDrawio: papanTerbuka ? (sumberDrawioAktif ?? undefined) : foundFlow?.sumberDrawio,
            editorDrawioUtama: foundFlow?.editorDrawioUtama,
          });
          if (stempelEdit) versiPapan.current.set(editingFlowId, stempelEdit);
          // PUT di atas ikut mendorong kanvas yang ada di state, jadi salinan
          // server kini sama dengan yang di perangkat ini.
          bersihkanTandaBelumTersinkron(projId, editingFlowId);
        } catch (apiErr) {
          console.warn("API sync error:", apiErr);
          toast.error(
            t("flowchart.saveToDbFailed", {
              penyebab: apiErr instanceof Error ? apiErr.message : String(apiErr),
            })
          );
        }
      }
    }
  };

  // Floating Actions node parameters updates
  const handleUpdateActiveNode = (props: Partial<FlowNode>) => {
    if (!selectedNodeId) return;
    const updated = nodes.map((n) => (n.id === selectedNodeId ? { ...n, ...props } : n));
    setNodes(updated);
    // #754 — perubahan gaya dari panel sifat dulu TIDAK masuk riwayat, jadi
    // mengganti warna lalu menekan Ctrl+Z melompat ke perubahan sebelumnya dan
    // warna yang baru saja dipilih hilang tanpa bisa diambil kembali. Satu
    // perubahan panel = satu langkah undo, persis draw.io.
    recordHistory(updated, edges);
  };

  /**
   * #644 — mengubah SATU bentuk yang bernama, bukan "yang sedang terpilih".
   *
   * Kotak label di dalam bentuk dulu memanggil `handleUpdateActiveNode`. Kalau
   * tidak ada bentuk terpilih — dan itu keadaan biasa setelah menempel
   * KELOMPOK, karena `komitTempel` hanya menyetel satu bentuk terpilih bila
   * hasilnya satu bentuk — fungsi itu mengembalikan tanpa melakukan apa pun:
   * pengguna mengetik, huruf tidak muncul, dan tidak ada pesan. Terukur: dua
   * test S3/S4 membuang inputnya. Identitas bentuk harus datang dari komponen
   * yang menggambar kotaknya, bukan dari keadaan global yang bisa basi.
   */
  const handleUpdateNode = (id: string, props: Partial<FlowNode>) => {
    setNodes((prev) => prev.map((n) => (n.id === id ? { ...n, ...props } : n)));
  };

  /**
   * #754 — menutup penyuntingan label dan memasukkan hasilnya ke riwayat.
   *
   * Dipanggil saat textarea kehilangan fokus, saat Escape ditekan, dan saat
   * bentuk yang disunting berpindah. Tanpa commit di satu tempat, mengetik 40
   * huruf menghasilkan 40 langkah Ctrl+Z — dan `recordHistory` yang dipasang di
   * `handleUpdateNode` akan membuat setiap ketikan menumpuk riwayat, jadi
   * riwayatnya justru ditulis DI SINI, sekali.
   */
  const akhiriSuntingLabel = () => {
    if (!suntingLabelId) return;
    setSuntingLabelId(null);
    recordHistory(nodes, edges);
  };

  /** #754 — klik ganda / F2 / Enter membuka kotak label bentuk ini. */
  const mulaiSuntingLabel = (id: string) => {
    if (!isWorkspaceEditable) return;
    setSelectedNodeId(id);
    setSelectedEdgeId(null);
    setSuntingLabelId(id);
  };

  /**
   * #853 — klik-ganda garis membuka kotak label DI ATAS garis itu, seperti
   * draw.io. Sebelumnya satu-satunya jalan adalah panel kanan yang bawaannya
   * tertutup: pilih garis, buka panel, cari kolomnya.
   */
  const mulaiSuntingLabelGaris = (id: string) => {
    if (!isWorkspaceEditable) return;
    setSelectedEdgeId(id);
    setSelectedNodeId(null);
    setSuntingLabelGarisId(id);
  };

  /**
   * #853 — menutup suntingan label garis dan mencatat riwayat SEKALI. Nilai
   * terakhir dibaca dari cermin papan, bukan closure render ini: ketikan
   * terakhir bisa belum masuk ke render yang memegang callback ini.
   */
  const akhiriSuntingLabelGaris = () => {
    if (!suntingLabelGarisId) return;
    const id = suntingLabelGarisId;
    setSuntingLabelGarisId(null);
    const garis = papanTerkini.current.edges.find((e) => e.id === id);
    if (garis) handleSeretGarisSelesai(id, { label: garis.label });
  };

  // Add flow symbol/shape to workspace
  const handleAddNewNode = (type: FlowNode["type"], customColor?: string, labelAwal?: string) => {
    const id = "node_" + Date.now() + "_" + Math.floor(Math.random() * 1000);

    // #620 — 138 bentuk tambahan tidak punya kasus di `switch` di bawah, jadi
    // semuanya lahir berlabel "Teks Baru": papan berisi 206 bentuk yang semuanya
    // bernama sama sampai pengguna sempat mengetik. Nama dari palet dipakai
    // lebih dulu sebagai label awal — masih bisa disunting seperti biasa.
    let defaultLabel = labelAwal || "Teks Baru";
    let defaultColor = customColor || "indigo";
    let width = 140;
    let height = 70;
    let fSize = 12;
    let fStyle: FlowNode["fontStyle"] = "sans";
    let alignment: FlowNode["align"] = "center";
    let bdStyle: FlowNode["borderStyle"] = "solid";

    // #541 — switch di bawah hanya menyebut sebagian tipe; sisanya lahir sebagai
    // kotak 140x70, jadi lingkaran jadi telur dan panah jadi papan. Peta dibaca
    // SEBELUM switch supaya kasus yang sudah ada tetap menang.
    const ukuranLahir = UKURAN_BENTUK[type];
    if (ukuranLahir) {
      width = ukuranLahir.width;
      height = ukuranLahir.height;
      if (ukuranLahir.fontSize) fSize = ukuranLahir.fontSize;
    }

    switch (type) {
      case "sticky":
        defaultLabel = "Ide / Catatan Tempel Miro";
        defaultColor = customColor || "yellow";
        width = 110;
        height = 110;
        fSize = 13;
        fStyle = "serif";
        bdStyle = "none";
        break;
      case "oval":
        defaultLabel = "Mulai / Selesai";
        defaultColor = "emerald";
        width = 130;
        height = 65;
        break;
      case "rect":
        defaultLabel = "Proses Langkah Kerja";
        defaultColor = "indigo";
        width = 155;
        height = 70;
        break;
      case "diamond":
        defaultLabel = "Review & Audit?";
        defaultColor = "amber";
        width = 110;
        height = 110;
        break;
      case "cylinder":
        defaultLabel = "Database / Server";
        defaultColor = "sky";
        width = 125;
        height = 80;
        break;
      case "cloud":
        defaultLabel = "Cloud Architecture BNI";
        defaultColor = "violet";
        width = 160;
        height = 85;
        break;
      case "circle":
        defaultLabel = "Category";
        defaultColor = "pink";
        width = 90;
        height = 90;
        break;
      case "card":
        defaultLabel = "Story / Backlog Task";
        defaultColor = "slate";
        width = 180;
        height = 95;
        alignment = "left";
        break;
      case "text":
        defaultLabel = "Ketik penjelasan bebas...";
        defaultColor = "slate";
        width = 200;
        height = 50;
        bdStyle = "none";
        fSize = 14;
        break;
      case "parallelogram":
        defaultLabel = "Data Input / Output";
        defaultColor = "orange";
        width = 145;
        height = 70;
        break;
      case "document":
        defaultLabel = "Dokumen / File Laporan";
        defaultColor = "rose";
        width = 135;
        height = 75;
        break;
      case "subprocess":
        defaultLabel = "Sub-proses / Predefined";
        defaultColor = "blue";
        width = 155;
        height = 70;
        break;
      case "actor":
        defaultLabel = "Aktor / Role Pengguna";
        defaultColor = "green";
        width = 100;
        height = 100;
        break;
      case "folder":
        defaultLabel = "Penyimpanan / Folder";
        defaultColor = "amber";
        width = 140;
        height = 75;
        break;
      case "decision":
        defaultLabel = "Keputusan Kerja / Decision?";
        defaultColor = "orange";
        width = 110;
        height = 110;
        break;
      case "predefined":
        defaultLabel = "Sub-Prosedur / Fungsi Predef";
        defaultColor = "blue";
        width = 155;
        height = 70;
        break;
      case "database":
        defaultLabel = "Database Server BNI";
        defaultColor = "sky";
        width = 125;
        height = 80;
        break;
      case "triangle":
        defaultLabel = "Merge / Extract";
        defaultColor = "pink";
        width = 110;
        height = 100;
        break;
      case "pentagon":
        defaultLabel = "Pentagon Step";
        defaultColor = "blue";
        width = 110;
        height = 110;
        break;
      case "hexagon":
        defaultLabel = "Preparation / Hex";
        defaultColor = "indigo";
        width = 130;
        height = 90;
        break;
      case "octagon":
        defaultLabel = "Stop / Octagon";
        defaultColor = "rose";
        width = 110;
        height = 110;
        break;
      case "star":
        defaultLabel = "Highlight / Star";
        defaultColor = "yellow";
        width = 110;
        height = 110;
        break;
      case "arrowRight":
        defaultLabel = "Next Step";
        defaultColor = "slate";
        width = 140;
        height = 80;
        break;
      case "arrowLeft":
        defaultLabel = "Previous Step";
        defaultColor = "slate";
        width = 140;
        height = 80;
        break;
      case "arrowLeftRight":
        defaultLabel = "Bidirectional Hub";
        defaultColor = "slate";
        width = 140;
        height = 80;
        break;
      case "trapezoid":
        defaultLabel = "Manual Operation";
        defaultColor = "orange";
        width = 135;
        height = 75;
        break;
      case "cross":
        defaultLabel = "Summing Junction";
        defaultColor = "rose";
        width = 100;
        height = 100;
        break;
      case "curlyLeft":
        defaultLabel = "{ Grouping";
        defaultColor = "purple";
        width = 100;
        height = 140;
        bdStyle = "solid";
        break;
      case "curlyRight":
        defaultLabel = "Grouping }";
        defaultColor = "purple";
        width = 100;
        height = 140;
        bdStyle = "solid";
        break;
      case "chevron":
        defaultLabel = "Chevron Arrow";
        defaultColor = "indigo";
        width = 140;
        height = 75;
        break;
      case "delay":
        defaultLabel = "System Delay";
        defaultColor = "yellow";
        width = 130;
        height = 75;
        break;
      case "callout":
        defaultLabel = "Annotation / Callout";
        defaultColor = "sky";
        width = 140;
        height = 85;
        break;
      case "awsLambda":
        defaultLabel = "awsLambdaFn()";
        defaultColor = "orange";
        width = 110;
        height = 110;
        break;
      case "awsEc2":
        defaultLabel = "EC2 Server Node";
        defaultColor = "orange";
        width = 110;
        height = 110;
        break;
      case "awsS3":
        defaultLabel = "S3 Object Bucket";
        defaultColor = "green";
        width = 120;
        height = 120;
        break;
      case "awsVpc":
        defaultLabel = "VPC Region Container";
        defaultColor = "sky";
        width = 250;
        height = 180;
        break;
      case "awsRds":
        defaultLabel = "RDS DB Cluster";
        defaultColor = "blue";
        width = 135;
        height = 125;
        break;
      case "awsCloudwatch":
        defaultLabel = "CloudWatch Alarm";
        defaultColor = "rose";
        width = 110;
        height = 110;
        break;
      case "awsDynamo":
        defaultLabel = "DynamoDB NoSQL Table";
        defaultColor = "purple";
        width = 120;
        height = 120;
        break;
      case "umlClass":
        defaultLabel =
          "TaskController\n--\n- id: string\n- tasks: List<Task>\n--\n+ update()\n+ create()";
        defaultColor = "slate";
        width = 180;
        height = 140;
        break;
      case "umlInterface":
        defaultLabel = "<<Interface>>\nTaskListener\n--\n+ onCreated(t: Task)";
        defaultColor = "purple";
        width = 160;
        height = 120;
        break;
      case "umlUseCase":
        defaultLabel = "Create Daily Task Record";
        defaultColor = "blue";
        width = 160;
        height = 90;
        break;
      case "umlBoundary":
        defaultLabel = "User Portal Boundary";
        defaultColor = "slate";
        width = 140;
        height = 110;
        break;
      case "umlControl":
        defaultLabel = "Workspace Controller";
        defaultColor = "blue";
        width = 110;
        height = 110;
        break;
      case "umlEntity":
        defaultLabel = "TaskDBEntity";
        defaultColor = "green";
        width = 140;
        height = 110;
        break;
      case "umlNote":
        defaultLabel = "UML Class Note:\n- Event driven sync block\n- Active fallback system";
        defaultColor = "yellow";
        width = 180;
        height = 140;
        break;
      case "multiDocument":
        defaultLabel = "Multi-Doc Page List";
        defaultColor = "sky";
        width = 130;
        height = 100;
        break;
      case "manualInput":
        defaultLabel = "Manual Input Form";
        defaultColor = "slate";
        width = 140;
        height = 90;
        break;
      case "manualOperation":
        defaultLabel = "Manual Operation Step";
        defaultColor = "slate";
        width = 140;
        height = 90;
        break;
      case "preparation":
        defaultLabel = "Setup / Preparation";
        defaultColor = "purple";
        width = 140;
        height = 90;
        break;
      case "display":
        defaultLabel = "Status/Display Info";
        defaultColor = "blue";
        width = 130;
        height = 80;
        break;
      case "summingJunction":
        defaultLabel = "+";
        defaultColor = "slate";
        width = 80;
        height = 80;
        break;
      case "collate":
        defaultLabel = "Collate Data";
        defaultColor = "slate";
        width = 90;
        height = 90;
        break;
      case "connectorOr":
        defaultLabel = "OR";
        defaultColor = "slate";
        width = 80;
        height = 80;
        break;
      case "sort":
        defaultLabel = "Sort Record List";
        defaultColor = "slate";
        width = 100;
        height = 100;
        break;
      case "merge":
        defaultLabel = "Merge Branch Paths";
        defaultColor = "slate";
        width = 100;
        height = 90;
        break;
      case "azureUser":
        defaultLabel = "Azure User Account";
        defaultColor = "blue";
        width = 110;
        height = 110;
        break;
      case "azureSql":
        defaultLabel = "SQL Database Server";
        defaultColor = "blue";
        width = 120;
        height = 120;
        break;
      case "azureFunctions":
        defaultLabel = "Azure Function App";
        defaultColor = "orange";
        width = 110;
        height = 110;
        break;
      case "azureKeyVault":
        defaultLabel = "Azure Key Vault";
        defaultColor = "pink";
        width = 110;
        height = 110;
        break;
      case "azureCosmos":
        defaultLabel = "Cosmos NoSQL DB";
        defaultColor = "sky";
        width = 115;
        height = 115;
        break;
      case "azurePowerBi":
        defaultLabel = "PowerBI Report Dashboard";
        defaultColor = "yellow";
        width = 120;
        height = 120;
        break;
      case "azureVm":
        defaultLabel = "Virtual Machine Node";
        defaultColor = "indigo";
        width = 110;
        height = 110;
        break;
      case "azureStorage":
        defaultLabel = "Azure Blob Storage";
        defaultColor = "teal";
        width = 120;
        height = 120;
        break;
      case "bpmnActivity":
        defaultLabel = "BPMN Activity Task";
        defaultColor = "slate";
        width = 130;
        height = 95;
        break;
      case "bpmnEvent":
        defaultLabel = "Start Event Trigger";
        defaultColor = "green";
        width = 90;
        height = 90;
        break;
      case "bpmnGateway":
        defaultLabel = "BPMN Logical Gateway";
        defaultColor = "orange";
        width = 110;
        height = 110;
        break;
      case "bpmnDataStore":
        defaultLabel = "BPMN System Storage";
        defaultColor = "slate";
        width = 120;
        height = 105;
        break;
      case "bpmnDataObject":
        defaultLabel = "Data Object Document";
        defaultColor = "slate";
        width = 110;
        height = 120;
        break;
      case "bpmnEventEnd":
        defaultLabel = "Terminate End Event";
        defaultColor = "rose";
        width = 90;
        height = 90;
        break;
    }

    const container = canvasContainerRef.current;
    let spawnX = 200;
    let spawnY = 150;
    if (container) {
      const rect = container.getBoundingClientRect();
      // #759 — getaran ±20 px yang dulu ditambah di sini dibuang. draw.io
      // menaruh bentuk di tengah tampilan dengan posisi yang selalu sama; papan
      // ini membuat dua bentuk yang identik tidak pernah mendarat di tempat yang
      // sama, jadi pengguna tidak bisa menyusun baris rapi dari palet. Yang
      // tersisa hanya titik tengah viewport, dan itu bisa ditebak.
      spawnX = Math.round((rect.width / 2 - panOffset.x) / zoomLevel - width / 2);
      spawnY = Math.round((rect.height / 2 - panOffset.y) / zoomLevel - height / 2);
    }

    const newNode: FlowNode = {
      id,
      type,
      x: Math.max(20, spawnX),
      y: Math.max(20, spawnY),
      label: defaultLabel,
      color: defaultColor,
      width,
      height,
      fontSize: fSize,
      fontStyle: fStyle,
      align: alignment,
      borderStyle: bdStyle,
    };

    const nextNodes = [...nodes, newNode];
    setNodes(nextNodes);
    recordHistory(nextNodes, edges);
    setSelectedNodeId(id);
    setSelectedEdgeId(null);
    setIsShapeDropdownOpen(false);
    toast.success(
      t("toast.shapeAdded", { nama: type === "sticky" ? "Miro Sticky Note" : type.toUpperCase() })
    );
  };

  const handleAddNewNodeAtPosition = (
    type: FlowNode["type"],
    label: string,
    color: string,
    clientX: number,
    clientY: number
  ) => {
    const id = "node_" + Date.now() + "_" + Math.floor(Math.random() * 1000);
    const container = canvasContainerRef.current;
    if (!container) return;

    const rect = container.getBoundingClientRect();
    const xOffset = clientX - rect.left;
    const yOffset = clientY - rect.top;

    let width = 140;
    let height = 70;
    let fSize = 12;
    let fStyle: FlowNode["fontStyle"] = "sans";
    let alignment: FlowNode["align"] = "center";
    let bdStyle: FlowNode["borderStyle"] = "solid";

    // #541 — switch di bawah hanya menyebut sebagian tipe; sisanya lahir sebagai
    // kotak 140x70, jadi lingkaran jadi telur dan panah jadi papan. Peta dibaca
    // SEBELUM switch supaya kasus yang sudah ada tetap menang.
    const ukuranLahir = UKURAN_BENTUK[type];
    if (ukuranLahir) {
      width = ukuranLahir.width;
      height = ukuranLahir.height;
      if (ukuranLahir.fontSize) fSize = ukuranLahir.fontSize;
    }

    switch (type) {
      case "sticky":
        width = 110;
        height = 110;
        fSize = 13;
        fStyle = "serif";
        bdStyle = "none";
        break;
      case "oval":
        width = 130;
        height = 65;
        break;
      case "rect":
        width = 155;
        height = 70;
        break;
      case "diamond":
        width = 110;
        height = 110;
        break;
      case "cylinder":
      case "database":
        width = 125;
        height = 80;
        break;
      case "card":
        width = 180;
        height = 95;
        alignment = "left";
        break;
      case "document":
        width = 135;
        height = 75;
        break;
    }

    const canvasX = Math.round((xOffset - panOffset.x) / zoomLevel - width / 2);
    const canvasY = Math.round((yOffset - panOffset.y) / zoomLevel - height / 2);

    const newNode: FlowNode = {
      id,
      type,
      x: Math.max(20, Math.min(canvasX, 3500 - width)),
      y: Math.max(20, Math.min(canvasY, 2800 - height)),
      label,
      color,
      width,
      height,
      fontSize: fSize,
      fontStyle: fStyle,
      align: alignment,
      borderStyle: bdStyle,
    };

    const nextNodes = [...nodes, newNode];
    setNodes(nextNodes);
    recordHistory(nextNodes, edges);
    setSelectedNodeId(id);
    setSelectedEdgeId(null);
    toast.success(t("toast.shapeAdded", { nama: label }));
  };

  // Node Drags & Canvas Window Pans
  const handleNodeMouseDown = (e: React.MouseEvent, node: FlowNode) => {
    e.stopPropagation();

    // #754 — kotak label hanya menerima pointer saat bentuknya SEDANG disunting
    // (`FlowchartNode` memasang `pointer-events-none` di luar itu), jadi cabang
    // ini sekarang hanya kena pada penyuntingan yang benar-benar aktif: menyeret
    // pilihan teks di dalam kotak tidak boleh memindahkan bentuknya.
    const target = e.target as HTMLElement;
    const tag = target.tagName.toLowerCase();
    if ((tag === "textarea" || tag === "input") && suntingLabelId === node.id) {
      return;
    }

    // Pindah ke bentuk lain menutup penyuntingan yang masih terbuka, dan
    // hasilnya masuk riwayat — kalau tidak, Ctrl+Z melewatinya diam-diam.
    if (suntingLabelId && suntingLabelId !== node.id) akhiriSuntingLabel();

    if (!isWorkspaceEditable) {
      setSelectedNodeId(node.id);
      setSelectedEdgeId(null);
      return;
    }

    if (activeTool === "hand") {
      startCanvasPanning(e.clientX, e.clientY);
      return;
    }

    if (activeTool === "connect") {
      handleConnectClick(node.id);
      return;
    }

    // #858 — setelah sebuah paku ditekan (mode sambung hidup TANPA tool
    // "connect"), mengklik BADAN bentuk sasaran kini MENYAMBUNG. Dulu klik itu
    // jatuh ke jalur pilih-dan-seret, jadi toast "pilih bentuk sasaran" menyuruh
    // sesuatu yang tidak bisa dilakukan — di draw.io klik sasaran justru cara
    // menyelesaikan garis.
    if (connectSourceId && connectSourceId !== node.id) {
      tambahSambungan(connectSourceId, node.id);
      setActiveTool("select");
      return;
    }
    // Mengklik bentuk ASAL membatalkan mode sambung, lalu kliknya berlanjut
    // sebagai pilihan biasa — tanpa ini bentuk asal ikut terseret bersama garis
    // bantu yang masih hidup.
    if (connectSourceId === node.id) akhiriSambung();

    // #614 — Shift+klik menambah atau mengeluarkan SATU bentuk dari kelompok.
    // #754 — Ctrl/Cmd+klik melakukan hal yang sama, karena itulah tombol yang
    // dipakai draw.io, Figma, dan hampir setiap editor diagram; sebelumnya hanya
    // `e.shiftKey` yang diuji sehingga Ctrl+klik justru MEMBUANG seleksi yang
    // ada dan memilih satu bentuk saja.
    if (e.shiftKey || e.ctrlKey || e.metaKey) {
      const sudahAnggota = copiedNodes.some((n) => n.id === node.id);
      const dasar = copiedNodes.length ? copiedNodes : nodes.filter((n) => n.id === selectedNodeId);
      const kelompok = sudahAnggota ? dasar.filter((n) => n.id !== node.id) : [...dasar, node];
      setCopiedNodes(kelompok);
      setSelectedEdgeId(null);
      // Satu anggota masih terhitung seleksi tunggal; nol berarti tidak ada.
      setSelectedNodeId(sudahAnggota ? (kelompok.length === 1 ? kelompok[0].id : null) : node.id);
      // Bentuk yang baru dikeluarkan tidak ikut diseret — dia bukan seleksi lagi.
      if (sudahAnggota) return;
      setDraggingNodeId(node.id);
      setDragOffset({ x: e.clientX / zoomLevel - node.x, y: e.clientY / zoomLevel - node.y });
      return;
    }

    if (!copiedNodes.some((n) => n.id === node.id)) {
      setCopiedNodes([]);
    }

    setSelectedNodeId(node.id);
    setSelectedEdgeId(null);
    setDraggingNodeId(node.id);

    const clientX = e.clientX;
    const clientY = e.clientY;

    setDragOffset({
      x: clientX / zoomLevel - node.x,
      y: clientY / zoomLevel - node.y,
    });
  };

  const handleCanvasMouseDown = (e: React.MouseEvent) => {
    setSelectedNodeId(null);
    setSelectedEdgeId(null);
    setCopiedNodes([]);
    // #754 — klik di kanvas kosong menutup penyuntingan label dan menulis
    // hasilnya ke riwayat.
    if (suntingLabelId) akhiriSuntingLabel();

    // #546 — klik di luar bentuk membatalkan mode sambung. Sebelumnya mode ini
    // hanya selesai lewat Escape atau klik port tujuan, sehingga siapa pun yang
    // salah menekan paku sambung lalu mengklik kosong dibiarkan "menarik garis"
    // selamanya: garis bantu + titik ungu terus menempel di kursor.
    // #858 — penutupnya sekarang satu pintu: pratinjau dan sorotan sasaran ikut
    // mati, bukan hanya garis bantunya.
    if (connectSourceId || seretSambung) akhiriSambung();

    // #754 MEMBALIKKAN #540, dan itu disengaja: perintah pemilik 15 Okt adalah
    // "feel saat buat flowchart berasa sama dengan draw.io". Di draw.io seret
    // biasa di kanvas kosong MENGGAMBAR KOTAK SELEKSI; papan digeser dengan
    // tombol tangan, spasi-tahan, atau tombol tengah. #540 menukar keduanya
    // demi rasa Miro, dan akibatnya memilih beberapa bentuk harus selalu diawali
    // Shift — satu kebiasaan yang tidak ada di draw.io. Kedua jalur tetap bisa
    // dipakai: Shift+seret masih menggambar kotak, spasi/tengah/tangan masih
    // menggeser.
    const geserPapan = activeTool === "hand" || isSpacePressed || e.button === 1;
    if (geserPapan) {
      startCanvasPanning(e.clientX, e.clientY);
      return;
    }
    if (e.button !== 0 || activeTool !== "select") return;
    const rect = canvasContainerRef.current?.getBoundingClientRect();
    if (rect) {
      setMarqueeBox({
        startX: e.clientX,
        startY: e.clientY,
        currentX: e.clientX,
        currentY: e.clientY,
      });
    }
  };

  const handleCanvasDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isWorkspaceEditable) return;
    // Only spawn if click was on deep grid or container background
    const targetElement = e.target as HTMLElement;
    // If we click inside an input, textarea or interactive buttons, ignore spawn
    if (
      targetElement.closest("button") ||
      targetElement.closest("textarea") ||
      targetElement.closest("input") ||
      targetElement.closest("select") ||
      targetElement.closest(".absolute.z-20") // this targets the node item wrapper!
    ) {
      return;
    }

    const rect = canvasContainerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const clientX = e.clientX - rect.left;
    const clientY = e.clientY - rect.top;

    // Convert screen coordinates block back into unpanned + unzoomed canvas space
    const canvasX = Math.round((clientX - panOffset.x) / zoomLevel);
    const canvasY = Math.round((clientY - panOffset.y) / zoomLevel);

    // Spawn standard sticky note
    const newNodeId = "node_" + Date.now();
    const newNode: FlowNode = {
      id: newNodeId,
      type: "sticky",
      x: Math.max(20, Math.min(canvasX - 55, 3350)),
      y: Math.max(20, Math.min(canvasY - 55, 2650)),
      label: "Ide Baru Miro 🤔",
      color: "yellow",
      width: 110,
      height: 110,
      fontSize: 12,
      borderStyle: "none",
    };

    const nextNodes = [...nodes, newNode];
    setNodes(nextNodes);
    setSelectedNodeId(newNodeId);
    recordHistory(nextNodes, edges);
    toast.success(t("toast.miroNoteAdded"));
  };

  const handleResizeMouseDown = (e: React.MouseEvent, nodeId: string, direction: SudutGrup) => {
    e.stopPropagation();
    e.preventDefault();
    const node = nodes.find((n) => n.id === nodeId);
    if (!node) return;

    const lebar = node.width || 130;
    const tinggi = node.height || 70;

    setResizingNodeId(nodeId);
    setResizeStart({
      clientX: e.clientX,
      clientY: e.clientY,
      initialWidth: lebar,
      initialHeight: tinggi,
      initialX: node.x,
      initialY: node.y,
      direction,
      rasio: lebar / tinggi,
    });
  };

  /**
   * #759 — gagang putar draw.io. draw.io memasang satu lingkaran di atas
   * bentuk terpilih; menyeretnya memutar bentuk sekitar pusatnya, dan Shift
   * mengunci ke kelipatan 15°. Sudut disimpan sebagai `rotation` (derajat,
   * sudah ada di model sejak #669 dan sudah dihormati perender serta ekspor),
   * jadi yang ditambahkan di sini hanya jalurnya dari tetikus ke angka itu.
   */
  const handleRotateMouseDown = (e: React.MouseEvent, nodeId: string) => {
    e.stopPropagation();
    e.preventDefault();
    if (!isWorkspaceEditable) return;
    const node = nodes.find((n) => n.id === nodeId);
    const papan = canvasContainerRef.current;
    if (!node || !papan) return;

    const cx = node.x + (node.width || 130) / 2;
    const cy = node.y + (node.height || 70) / 2;
    const titik = klienKePapan(e.clientX, e.clientY);
    setPutarAktif({
      id: nodeId,
      cx,
      cy,
      sudutMulai: (Math.atan2(titik.y - cy, titik.x - cx) * 180) / Math.PI,
      rotasiMulai: node.rotation ?? 0,
    });
    setSelectedNodeId(nodeId);
    setSelectedEdgeId(null);
  };

  /** Titik tetikus diubah ke ruang papan, memakai genggaman papan yang sedang aktif. */
  const klienKePapan = (clientX: number, clientY: number) => {
    const papan = canvasContainerRef.current;
    if (!papan) return { x: 0, y: 0 };
    const rect = papan.getBoundingClientRect();
    return {
      x: (clientX - rect.left - panOffset.x) / zoomLevel,
      y: (clientY - rect.top - panOffset.y) / zoomLevel,
    };
  };

  const handleCanvasMouseMove = (e: React.MouseEvent) => {
    // #643 — penulisan titik kursor yang dulu ada di sini dipindah ke
    // pendengar `mousemove` level jendela (lihat efek #643 di atas): dari sini
    // handler ini hanya jalan saat pointer di ATAS papan dan saat tidak sedang
    // menyeret, jadi acuan tempel bisa basi. Aturan lamanya tetap berlaku —
    // hanya menulis ref, tidak ada state, tidak ada render (#520/#582).

    // Item #520 — posisi kursor hanya dibutuhkan garis bantu penghubung, yaitu
    // saat pengguna SEDANG menarik koneksi. Sebelumnya state ini disetel pada
    // SETIAP event mousemove; karena <FlowchartEdges> menerimanya sebagai props,
    // satu kibasan mouse memaksa seluruh kanvas render ulang — termasuk rute
    // tiap garis (terukur 105 ms untuk 25 bentuk / 35 garis sesudah rute
    // dioptimasi, 298 ms sebelum itu). HUD koordinat yang dulu membaca nilai
    // ini sudah disembunyikan ("HIDDEN AS REQUESTED" di blok bawah), jadi tidak
    // ada tampilan yang berubah.
    // Pratinjau sambungan mengikuti listener per frame di efek seretSambung.

    if (marqueeBox) {
      setMarqueeBox((prev) =>
        prev ? { ...prev, currentX: e.clientX, currentY: e.clientY } : null
      );

      // Live marquee selection feedback
      if (canvasContainerRef.current) {
        const rect = canvasContainerRef.current.getBoundingClientRect();
        const left = Math.min(marqueeBox.startX, e.clientX);
        const right = Math.max(marqueeBox.startX, e.clientX);
        const top = Math.min(marqueeBox.startY, e.clientY);
        const bottom = Math.max(marqueeBox.startY, e.clientY);

        const canvasLeft = (left - rect.left - panOffset.x) / zoomLevel;
        const canvasRight = (right - rect.left - panOffset.x) / zoomLevel;
        const canvasTop = (top - rect.top - panOffset.y) / zoomLevel;
        const canvasBottom = (bottom - rect.top - panOffset.y) / zoomLevel;

        const intersected = nodes.filter((n) => {
          const nw = n.width || 130;
          const nh = n.height || 70;
          return (
            n.x + nw > canvasLeft && n.x < canvasRight && n.y + nh > canvasTop && n.y < canvasBottom
          );
        });

        // Prevent continuous array recreation if length is same
        setCopiedNodes((prev) =>
          prev.length === intersected.length &&
          prev.every((p) => intersected.find((i) => i.id === p.id))
            ? prev
            : intersected
        );
      }
      return;
    }

    // #614 — satu tarikan pada pegangan kotak bersama mengubah ukuran SEMUA
    // anggota dengan skala yang sama. Tepi yang digerakkan menentukan titik
    // asal, jadi sisi kanan/bawah bergerak tanpa menggeser kiri/atas.
    if (ubahGrup) {
      const dx = (e.clientX - ubahGrup.clientX) / zoomLevel;
      const dy = (e.clientY - ubahGrup.clientY) / zoomLevel;
      const keKiri = ubahGrup.arah.includes("w");
      const keAtas = ubahGrup.arah.includes("n");
      const lebarBaru = Math.max(
        40,
        ubahGrup.width + (keKiri ? -dx : ubahGrup.arah.includes("e") ? dx : 0)
      );
      const tinggiBaru = Math.max(
        30,
        ubahGrup.height + (keAtas ? -dy : ubahGrup.arah.includes("s") ? dy : 0)
      );
      const asalX = keKiri ? ubahGrup.x + ubahGrup.width - lebarBaru : ubahGrup.x;
      const asalY = keAtas ? ubahGrup.y + ubahGrup.height - tinggiBaru : ubahGrup.y;
      const skalaX = lebarBaru / ubahGrup.width;
      const skalaY = tinggiBaru / ubahGrup.height;
      const langkah = isSnapToGrid ? (canvasTheme === "miro" ? 20 : 15) : 1;
      const pasang = (v: number) => Math.round(v / langkah) * langkah;

      setNodes((prev) =>
        prev.map((n) => {
          const awal = ubahGrup.anggota.find((a) => a.id === n.id);
          if (!awal) return n;
          return {
            ...n,
            x: pasang(asalX + (awal.x - ubahGrup.x) * skalaX),
            y: pasang(asalY + (awal.y - ubahGrup.y) * skalaY),
            width: Math.max(50, pasang(awal.width * skalaX)),
            height: Math.max(40, pasang(awal.height * skalaY)),
          };
        })
      );
      return;
    }

    // 1. Handle Canvas Panning
    if (isPanning) {
      const newX = e.clientX - panStart.x;
      const newY = e.clientY - panStart.y;
      setPanOffset({ x: newX, y: newY });
      return;
    }

    // 2. Handle Shape Resizing — #759: delapan arah, sama seperti draw.io.
    // draw.io memasang gagang pada keempat sudut DAN keempat tepi bentuk
    // terpilih; papan ini dulu hanya punya tiga (`e`, `s`, `se`), jadi sisi
    // kiri dan atas tidak bisa ditarik sama sekali. Tepi utara/barat menggeser
    // titik asal bentuk, bukan hanya mengubah ukurannya. Shift mengunci rasio —
    // di draw.io itu satu-satunya cara menjaga bentuk tetap proporsional.
    if (resizingNodeId && resizeStart) {
      const deltaX = (e.clientX - resizeStart.clientX) / zoomLevel;
      const deltaY = (e.clientY - resizeStart.clientY) / zoomLevel;
      const arah = resizeStart.direction;
      const MIN_LEBAR = 50;
      const MIN_TINGGI = 40;

      setNodes((prev) =>
        prev.map((n) => {
          if (n.id !== resizingNodeId) return n;

          let lebar = resizeStart.initialWidth;
          let tinggi = resizeStart.initialHeight;

          if (arah.includes("e")) lebar = resizeStart.initialWidth + deltaX;
          if (arah.includes("w")) lebar = resizeStart.initialWidth - deltaX;
          if (arah.includes("s")) tinggi = resizeStart.initialHeight + deltaY;
          if (arah.includes("n")) tinggi = resizeStart.initialHeight - deltaY;

          const kunci = e.shiftKey && arah.length === 2;
          if (kunci) {
            const skalaLebar = lebar / resizeStart.initialWidth;
            const skalaTinggi = tinggi / resizeStart.initialHeight;
            if (Math.abs(skalaLebar - 1) >= Math.abs(skalaTinggi - 1)) {
              tinggi = lebar / resizeStart.rasio;
            } else {
              lebar = tinggi * resizeStart.rasio;
            }
          }

          lebar = Math.max(MIN_LEBAR, lebar);
          tinggi = Math.max(MIN_TINGGI, tinggi);

          if (isSnapToGrid) {
            const langkah = canvasTheme === "miro" ? 20 : 15;
            const pasang = (v: number) => Math.round(v / langkah) * langkah;
            // Lebar dibulatkan lebih dulu, lalu dinaikkan satu langkah bila
            // pembulatan menjatuhkannya di bawah minimum — kalau tidak, bentuk
            // kecil justru tertolak ke 0 px oleh kisi.
            const terpasang = (v: number, min: number) => {
              const dibulatkan = pasang(v);
              return dibulatkan < min ? dibulatkan + langkah : dibulatkan;
            };
            lebar = terpasang(lebar, MIN_LEBAR);
            tinggi = terpasang(tinggi, MIN_TINGGI);
          }

          // #759 — sisi yang TIDAK digenggam tetap diam, persis seperti draw.io.
          // Gagang barat menggerakkan tepi kiri, jadi titik asal x bergeser
          // sebanyak selisih lebarnya; dulu x tidak pernah disentuh, sehingga
          // bentuk yang diperlebar lewat kirinya malah bergeser ke kanan.
          const tepiKanan = resizeStart.initialX + resizeStart.initialWidth;
          const tepiBawah = resizeStart.initialY + resizeStart.initialHeight;
          const asalX = arah.includes("w") ? tepiKanan - lebar : resizeStart.initialX;
          const asalY = arah.includes("n") ? tepiBawah - tinggi : resizeStart.initialY;

          return {
            ...n,
            x: Math.round(asalX),
            y: Math.round(asalY),
            width: Math.round(lebar),
            height: Math.round(tinggi),
          };
        })
      );
      return;
    }

    // 3. Handle Shape Rotating — #759, sudut diukur dari PUSAT bentuk ke
    // kursor, bukan dari selisih gerak. Itu yang membuat memutar bolak-balik
    // kembali ke angka yang sama, dan yang membuat cengkeraman di tengah
    // lingkaran tidak melompat ke sudut kursor saat gagang baru digenggam.
    if (putarAktif) {
      const titik = klienKePapan(e.clientX, e.clientY);
      const sudutKini =
        (Math.atan2(titik.y - putarAktif.cy, titik.x - putarAktif.cx) * 180) / Math.PI;
      let rotasi = putarAktif.rotasiMulai + (sudutKini - putarAktif.sudutMulai);
      // draw.io mengunci ke kelipatan 15° saat Shift ditahan — sudut yang sama,
      // karena papan ini sudah menyimpan `rotation` dalam derajat.
      if (e.shiftKey) rotasi = Math.round(rotasi / 15) * 15;
      const bulat = Math.round(rotasi);
      setNodes((prev) => {
        const target = prev.find((n) => n.id === putarAktif.id);
        if (!target || (target.rotation ?? 0) === bulat) return prev;
        return prev.map((n) => (n.id === putarAktif.id ? { ...n, rotation: bulat } : n));
      });
      return;
    }

    // 4. Handle Shape Dragging
    if (!draggingNodeId) return;

    const newX = Math.round(e.clientX / zoomLevel - dragOffset.x);
    const newY = Math.round(e.clientY / zoomLevel - dragOffset.y);

    const boundedX = Math.max(10, Math.min(newX, 3500));
    const boundedY = Math.max(10, Math.min(newY, 2800));

    let finalX = boundedX;
    let finalY = boundedY;

    if (isSnapToGrid) {
      const snapStep = canvasTheme === "miro" ? 20 : 15;
      finalX = Math.round(boundedX / snapStep) * snapStep;
      finalY = Math.round(boundedY / snapStep) * snapStep;
    }

    const isMultiDragging = copiedNodes.some((n) => n.id === draggingNodeId);

    setNodes((prev) => {
      const draggedNodeState = prev.find((n) => n.id === draggingNodeId);
      if (!draggedNodeState) return prev;

      const movedX = finalX - draggedNodeState.x;
      const movedY = finalY - draggedNodeState.y;

      if (movedX === 0 && movedY === 0) return prev;

      if (isMultiDragging) {
        return prev.map((n) => {
          if (copiedNodes.some((copy) => copy.id === n.id)) {
            return { ...n, x: n.x + movedX, y: n.y + movedY };
          }
          return n;
        });
      } else {
        return prev.map((n) => (n.id === draggingNodeId ? { ...n, x: finalX, y: finalY } : n));
      }
    });
  };

  const handleCanvasMouseUp = () => {
    if (ubahGrup) {
      // Ukuran kelompok selesai: satu langkah riwayat, bukan satu per bentuk.
      setUbahGrup(null);
      recordHistory(nodes, edges);
    }
    if (marqueeBox && canvasContainerRef.current) {
      if (copiedNodes.length > 0) {
        toast.info(t("toast.nodesSelected", { count: copiedNodes.length }));
      }
      setMarqueeBox(null);
    }

    if (isPanning) {
      stopCanvasPanning();
    }
    if (draggingNodeId) {
      setDraggingNodeId(null);
      recordHistory(nodes, edges);
    }
    if (resizingNodeId) {
      setResizingNodeId(null);
      setResizeStart(null);
      recordHistory(nodes, edges);
    }
    if (putarAktif) {
      // Satu langkah riwayat per tarikan putar, sama seperti seret dan ubah
      // ukuran: Ctrl+Z setelah memutar harus mengembalikan bentuknya, bukan
      // menghapus separuh sudutnya.
      setPutarAktif(null);
      recordHistory(nodes, edges);
    }
  };

  // Edge link addition
  /**
   * #548 — menekan paku kini MEMULAI seretan sambungan, bukan hanya menandai
   * sumber lalu menunggu klik kedua. `portName` dulu dibuang di fungsi ini
   * padahal tooltips-nya ("Tarik panah dari sisi atas") sudah menjanjikan
   * gerakan ini sejak lama.
   *
   * #858 — `sisi` dipakai: pangkal pratinjau duduk tepat di paku yang ditekan,
   * bukan di pusat bentuk. Bentuknya sama persis dengan titik yang tergambar
   * `FlowchartNode` (pecahan 0,5 tengah sisi), jadi garis bantu tidak melompat
   * saat lahir.
   */
  const handleConnectPortClick = (
    nodeId: string,
    sisi: string,
    e?: { clientX: number; clientY: number }
  ) => {
    const rect = canvasContainerRef.current?.getBoundingClientRect();
    if (e && rect) {
      awalSeretSambung.current = {
        x: Math.round((e.clientX - rect.left - panOffset.x) / zoomLevel),
        y: Math.round((e.clientY - rect.top - panOffset.y) / zoomLevel),
      };
    }
    const sumber = nodes.find((n) => n.id === nodeId);
    const pecahan = PECAHAN_PAKU[sisi];
    if (sumber && pecahan) {
      const u = ukuranBentukEfektif(sumber);
      setSambungDari({ x: sumber.x + u.width * pecahan.x, y: sumber.y + u.height * pecahan.y });
    } else {
      setSambungDari(null);
    }
    setSasaranSambung(null);
    setSeretSambung(nodeId);
    handleConnectClick(nodeId);
  };

  /** Satu jalur menambah garis: dipakai mode klik dan mode tarik. */
  const tambahSambungan = (dari: string, ke: string, titikLepas?: Point, titikMulai?: Point) => {
    // #855 — garis ke diri sendiri dan garis KEDUA pada pasangan yang sama
    // kini sah. draw.io membolehkan keduanya: putaran sendiri menggambarkan
    // langkah yang kembali ke bentuk asal, dan dua garis A→B dengan label
    // berbeda (Ya/Tidak) adalah cara biasa menulis satu keputusan. Lapisan
    // gambar sudah memisahkannya (#533 menggeser kembaran 18 px; self-loop
    // memakai rute putaran sendiri).
    const id = "edge_" + Date.now();
    // #762 — garis BARU pun mengunci titik yang disentuh, sama seperti ujung
    // yang dipindah. draw.io menyimpan ini sebagai exitX/entryX; papan ini sudah
    // MEMBACA pecahan itu saat impor dan sudah MENGHORMATINYA saat menggambar —
    // yang belum adalah penulisannya dari layar, jadi garis buatan pengguna
    // selalu melompat ke port yang dipapankan.
    // #833 — SUMBER juga dikunci. Dulu hanya ujung lepas yang di-pin, jadi
    // garis yang ditarik dari sudut kiri bawah bentuk selalu melompat ke port
    // tengah pilihan papan. Arah keluar port (dan karena itu bentuk belokan
    // pertamanya) ikut ditentukan titik ini.
    const sasaran = nodes.find((n) => n.id === ke);
    const sumber = nodes.find((n) => n.id === dari);
    const nextEdges = [
      ...edges,
      {
        id,
        fromNodeId: dari,
        toNodeId: ke,
        connector: connectorType,
        ...(titikLepas && sasaran ? { portTujuan: pecahanPort(sasaran, titikLepas) } : null),
        ...(titikMulai && sumber ? { portSumber: pecahanPort(sumber, titikMulai) } : null),
      },
    ];
    setEdges(nextEdges);
    recordHistory(nodes, nextEdges);
    // #858 — satu tempat penutup untuk kedua jalur (tarik dan klik): genggaman
    // dan penanda pratinjau tidak boleh tertinggal hidup setelah garis lahir,
    // sebab efek seret masih mendengarkan dan akan menambah garis KEDUA.
    setSeretSambung(null);
    awalSeretSambung.current = null;
    setSambungDari(null);
    setSasaranSambung(null);
    toast.success(t("toast.arrowAdded"));
    return true;
  };

  /** Bentuk paling atas yang memuat sebuah titik ruang papan; null bila kosong. */
  const bentukDiTitik = (x: number, y: number) => {
    let nearest: string | null = null;
    let distance = 8 / zoomLevel;
    for (let i = nodes.length - 1; i >= 0; i--) {
      const n = nodes[i];
      if (x >= n.x && x <= n.x + (n.width || 130) && y >= n.y && y <= n.y + (n.height || 70))
        return n.id;
      const dx = Math.max(n.x - x, x - n.x - (n.width || 130), 0);
      const dy = Math.max(n.y - y, y - n.y - (n.height || 70), 0);
      const gap = Math.hypot(dx, dy);
      if (gap < distance) {
        distance = gap;
        nearest = n.id;
      }
    }
    return nearest;
  };

  /**
   * #759 — memulai genggaman pada salah satu ujung garis.
   *
   * Sisi yang TIDAK digenggam dipasang sebagai `connectSourceId`, supaya garis
   * bantu yang sudah ada (yang tarik-sambung biasa pakai) ikut bergerak dari
   * sisi tetap ke kursor. Efek `seretSambung` di bawah yang menyelesaikan
   * lepasnya; di sini hanya keadaan genggaman yang disiapkan.
   */
  const mulaiUbahUjung = (
    edgeId: string,
    ujung: "awal" | "akhir",
    e?: { clientX: number; clientY: number }
  ) => {
    if (!isWorkspaceEditable) return;
    const garis = edges.find((x) => x.id === edgeId);
    if (!garis) return;
    const tetap = ujung === "akhir" ? garis.fromNodeId : garis.toNodeId;
    const bergerak = ujung === "akhir" ? garis.toNodeId : garis.fromNodeId;
    if (!tetap || !bergerak) return;

    setSelectedEdgeId(edgeId);
    setSelectedNodeId(null);
    setConnectSourceId(tetap);
    setUjingSeret({ edgeId, ujung });
    const rect = canvasContainerRef.current?.getBoundingClientRect();
    if (e && rect) {
      setHoverCoords({
        x: Math.round((e.clientX - rect.left - panOffset.x) / zoomLevel),
        y: Math.round((e.clientY - rect.top - panOffset.y) / zoomLevel),
      });
    } else {
      setHoverCoords(getNodeCenter(bergerak));
    }
    awalSeretSambung.current = getNodeCenter(bergerak);
  };

  const handleConnectClick = (nodeId: string) => {
    if (!connectSourceId) {
      setConnectSourceId(nodeId);
      // #546 — garis bantu berangkat dari bentuk asal, bukan dari posisi kursor
      // terakhir. `hoverCoords` tidak pernah direset, jadi tanpa baris ini sambungan
      // baru langsung lahir dengan titik ungu nyasar di sudut papan (dilaporkan
      // pemilik papan 26 Sep: "saat membuat garis ada titik yang bergerak").
      setHoverCoords(getNodeCenter(nodeId));
      setSasaranSambung(null);
      // #858 — toast "pilih bentuk sasaran" DILEPAS. Ia menembak setiap kali
      // paku ditekan (termasuk saat pengguna langsung menyeret dan berhasil),
      // dan pratinjau yang kini mengikuti kursor sudah menyampaikan hal yang
      // sama tanpa menutupi papan. draw.io tidak punya toast seperti ini.
    } else {
      // #855 — klik pada bentuk yang sama membuat putaran sendiri, bukan
      // ditolak: `tambahSambungan` sekarang menanganinya.
      tambahSambungan(connectSourceId, nodeId);
      setConnectSourceId(null);
      setActiveTool("select");
    }
  };

  /**
   * #548 — tarik-tahan-lepas dari paku menyelesaikan sambungan seperti di Miro.
   *
   * Dulu satu-satunya jalan adalah klik-lalu-klik, dan klik kedua hanya mau
   * mendarat di paku 14 piksel atau di badan bentuk saat tool "connect" aktif —
   * padahal masuk lewat paku tidak pernah mengaktifkan tool itu. Sasaran dicari
   * dari KOORDINAT PAPAN, bukan `elementFromPoint`, supaya uji bisa menjalankan
   * urutan manusia (tekan paku, gerakkan, lepas di atas bentuk) dan tidak bergantung
   * pada layout yang jsdom tidak lakukan.
   *
   * `setHoverCoords` dibatasi satu kali per frame: tanpa `requestAnimationFrame`
   * ini, setiap event mousemove (bisa 120/detik pada mouse presisi tinggi)
   * memicu render seluruh papan — persis keluhan "tidak responsif" yang dilaporkan.
   */
  useEffect(() => {
    // #858 — efek ini juga hidup selama mode KLIK (paku ditekan lalu dilepas):
    // pratinjau harus mengikuti kursor tanpa tombol ditekan, dan bentuk sasaran
    // harus tersorot sebelum pengguna mengkliknya.
    if (!seretSambung && !ujingSeret && !connectSourceId) return;

    let raf = 0;
    let berikut: { x: number; y: number } | null = null;
    let sasaranBerikut: string | null = null;

    const papanDari = (cx: number, cy: number) => {
      const rect = canvasContainerRef.current?.getBoundingClientRect();
      if (!rect) return null;
      return {
        x: Math.round((cx - rect.left - panOffset.x) / zoomLevel),
        y: Math.round((cy - rect.top - panOffset.y) / zoomLevel),
      };
    };

    /** Sisi garis yang TIDAK ikut bergerak saat salah satu ujungnya digenggam. */
    const sisiTetap = (): string | null => {
      if (!ujingSeret) return null;
      const garis = edges.find((x) => x.id === ujingSeret.edgeId);
      if (!garis) return null;
      return ujingSeret.ujung === "akhir" ? garis.fromNodeId : garis.toNodeId;
    };

    const onMove = (e: MouseEvent) => {
      const papan = papanDari(e.clientX, e.clientY);
      if (!papan) return;
      const tetap = sisiTetap();
      const asal = seretSambung ?? connectSourceId ?? tetap;
      const kandidat = bentukDiTitik(papan.x, papan.y);
      const sah = kandidat && kandidat !== asal && kandidat !== tetap ? kandidat : null;
      const nodeSah = sah ? nodes.find((n) => n.id === sah) : null;
      // #858 — ujung pratinjau MENEMPEL ke tepi sasaran, bukan mengikuti kursor
      // ke dalam bentuknya; itulah titik yang akan dipaku saat dilepas.
      berikut = nodeSah ? titikTepiTerdekat(nodeSah, papan) : papan;
      sasaranBerikut = sah;
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        if (berikut) setHoverCoords(berikut);
        setSasaranSambung(sasaranBerikut);
      });
    };

    const onUp = (e: MouseEvent) => {
      // Mode klik: mouseup bukan akhir seret dan tidak menyelesaikan apa pun.
      if (!ujingSeret && !seretSambung) return;

      const mentah = papanDari(e.clientX, e.clientY);
      const target = mentah ? bentukDiTitik(mentah.x, mentah.y) : null;
      const targetNode = target ? nodes.find((n) => n.id === target) : null;
      const titik = mentah && targetNode ? titikTepiTerdekat(targetNode, mentah) : mentah;

      // #759 — genggaman ujung: satu sisi garis yang dipindahkan, sisi lainnya
      // tetap menjadi sumber garis bantu.
      if (ujingSeret) {
        const garis = edges.find((x) => x.id === ujingSeret.edgeId);
        const tetap = ujingSeret.ujung === "akhir" ? garis?.fromNodeId : garis?.toNodeId;
        if (garis && target && target !== tetap) {
          // #762 — ujung yang dipindah juga DIKUNCI ke titik yang Bapak sentuh,
          // bukan sekadar dipindah ke bentuknya. Tanpa ini papan memilihkan port
          // sendiri dan garis pindah ke sisi yang tidak diminta.
          const sasaran = nodes.find((n) => n.id === target);
          const port = sasaran && titik ? pecahanPort(sasaran, titik) : undefined;
          const nextEdges = edges.map((x) =>
            x.id === garis.id
              ? ujingSeret.ujung === "akhir"
                ? { ...x, toNodeId: target, portTujuan: port }
                : { ...x, fromNodeId: target, portSumber: port }
              : x
          );
          setEdges(nextEdges);
          recordHistory(nodes, nextEdges);
          akhiriSambung();
          setUjingSeret(null);
          return;
        }
        // Dilepas di kosong atau di bentuk yang sama: garisnya TIDAK berubah.
        // Membuang garis karena jari pengguna meleset adalah kerusakan yang
        // lebih besar daripada tidak memindahkan apa pun.
        akhiriSambung();
        setUjingSeret(null);
        return;
      }

      if (target && seretSambung && target !== seretSambung) {
        tambahSambungan(
          seretSambung,
          target,
          titik ?? undefined,
          awalSeretSambung.current ?? undefined
        );
        setConnectSourceId(null);
        setActiveTool("select");
      } else {
        // #858 — yang diukur adalah GERAKAN KURSOR (`mentah`), bukan jarak ke
        // titik yang sudah menempel di tepi bentuk. Pada zoom 0,9 satu klik
        // pada paku tengah-kanan jatuh 11 px papan dari tepi terdekat, jadi
        // hitungan berbasis `titik` membaca klik biasa sebagai seret dan
        // mematikan mode sambung justru pada jalur klik-lalu-klik.
        const awal = awalSeretSambung.current;
        const digerakkan =
          !!mentah && !!awal && Math.hypot(mentah.x - awal.x, mentah.y - awal.y) > 8;
        // Dilepas di tempat kosong SETELAH bergerak = batal. Dilepas tanpa
        // bergerak = klik biasa, mode klik-lalu-klik dibiarkan hidup — dan
        // pratinjau tetap berangkat dari paku yang tadi ditekan.
        if (digerakkan) akhiriSambung();
      }
      setSeretSambung(null);
      awalSeretSambung.current = null;
      setSasaranSambung(null);
    };

    window.addEventListener("mousemove", onMove, { passive: true });
    window.addEventListener("mouseup", onUp);
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
      if (raf) cancelAnimationFrame(raf);
    };
    // nodes/edges ikut karena penambah garis dan uji sasaran membacanya.
  }, [
    seretSambung,
    ujingSeret,
    connectSourceId,
    panOffset.x,
    panOffset.y,
    zoomLevel,
    nodes,
    edges,
  ]);

  // Node / Arrow delete handler
  /**
   * Simpan bentuk atau gaya goresan satu garis — dikirim bilah gaya yang muncul
   * saat garis diklik. Dulu tidak mungkin dilakukan sama sekali: FlowEdge tidak
   * punya field gaya, dan satu-satunya pengatur bentuk jalur (connectorType) tidak
   * pernah bisa diubah dari antarmuka mana pun.
   */
  const handleEdgePatch = (
    id: string,
    patch: Partial<FlowEdge>,
    opsi?: { sementara?: boolean }
  ) => {
    if (!isWorkspaceEditable) return;
    const updatedEdges = edges.map((edge) => (edge.id === id ? { ...edge, ...patch } : edge));
    setEdges(updatedEdges);
    // #851 — `sementara` berarti papan sedang di bawah jari: gambar bergerak,
    // riwayat diam. Tanpa ini satu seretan 60 langkah menulis 61 snapshot,
    // melewati batas 50, dan Ctrl+Z hanya bisa memutar ulang tengah seretan.
    if (!opsi?.sementara) recordHistory(nodes, updatedEdges);
  };

  /**
   * #851 — satu-satunya titik catat riwayat untuk seret garis. Dipanggil
   * `FlowchartEdges` saat jari diangkat, dengan waypoint TERAKHIR yang sudah
   * dirapikan; keadaan papan diambil dari cermin karena penutupnya basi.
   */
  const handleSeretGarisSelesai = (id: string, patch: Partial<FlowEdge>) => {
    if (!isWorkspaceEditable) return;
    const terkini = papanTerkini.current;
    const updatedEdges = terkini.edges.map((edge) =>
      edge.id === id ? { ...edge, ...patch } : edge
    );
    setEdges(updatedEdges);
    recordHistory(terkini.nodes, updatedEdges);
  };

  /**
   * Putuskan SATU garis terpilih. `handleDeleteSelected` sengaja tidak dipakai di
   * sini: cabang pertamanya memeriksa `copiedNodes` SEBELUM `selectedEdgeId`, jadi
   * sesudah sekali Ctrl+C menekan "putuskan" pada sebuah garis malah menghapus
   * bentuk-bentuk yang tersalin. Untuk aksi pada baris, sasaran aksinya harus garis.
   */
  const handlePutuskanGaris = () => {
    if (!isWorkspaceEditable || !selectedEdgeId) return;
    const updatedEdges = edges.filter((edge) => edge.id !== selectedEdgeId);
    setEdges(updatedEdges);
    recordHistory(nodes, updatedEdges);
    setSelectedEdgeId(null);
    toast.success(t("toast.connectionCancelled"));
  };

  const handleDeleteSelected = () => {
    if (!isWorkspaceEditable) return;
    if (selectedEdgeId) return handlePutuskanGaris();
    if (selectedNodeId) {
      const updatedNodes = nodes.filter((n) => n.id !== selectedNodeId);
      const updatedEdges = edges.filter(
        (edge) => edge.fromNodeId !== selectedNodeId && edge.toNodeId !== selectedNodeId
      );
      setNodes(updatedNodes);
      setEdges(updatedEdges);
      recordHistory(updatedNodes, updatedEdges);
      setSelectedNodeId(null);
      toast.success(t("toast.componentCleared"));
    } else if (copiedNodes.length > 0) {
      const copiedIds = copiedNodes.map((n) => n.id);
      const updatedNodes = nodes.filter((n) => !copiedIds.includes(n.id));
      const updatedEdges = edges.filter(
        (edge) => !copiedIds.includes(edge.fromNodeId) && !copiedIds.includes(edge.toNodeId)
      );
      setNodes(updatedNodes);
      setEdges(updatedEdges);
      recordHistory(updatedNodes, updatedEdges);
      setCopiedNodes([]);
      toast.success(t("toast.nodesDeleted", { count: copiedIds.length }));
    } else {
      toast.info(t("toast.pickShapeToDelete"));
    }
  };

  // Quick duplicate shape
  const handleDuplicateNode = (node: FlowNode) => {
    const id = "node_" + Date.now() + "_" + Math.floor(Math.random() * 1000);
    const duplicated: FlowNode = {
      ...node,
      id,
      x: node.x + 35,
      y: node.y + 35,
      label: `${node.label} (Salinan)`,
    };
    const nextNodes = [...nodes, duplicated];
    setNodes(nextNodes);
    recordHistory(nextNodes, edges);
    setSelectedNodeId(id);
    toast.success(t("toast.symbolDuplicated"));
  };

  /**
   * #615 — urutan array `nodes` ADALAH urutan lukis: yang terakhir digambar
   * paling depan (semua bentuk memakai `z-20` yang sama, jadi tidak ada
   * tingkatan lain yang bisa ditabrakkan). Sebelum item ini bentuk yang
   * menutupi bentuk lain tidak bisa ditata sama sekali — satu-satunya jalan
   * adalah hapus lalu gambar ulang.
   */
  const ubahTataLayers = (nodeId: string, arah: "depan" | "naik" | "turun" | "belakang") => {
    const asal = nodes.findIndex((n) => n.id === nodeId);
    if (asal < 0) return;
    const tujuan =
      arah === "depan"
        ? nodes.length - 1
        : arah === "belakang"
          ? 0
          : Math.min(nodes.length - 1, Math.max(0, asal + (arah === "naik" ? 1 : -1)));
    if (tujuan === asal) return;
    const nextNodes = nodes.slice();
    const [pindah] = nextNodes.splice(asal, 1);
    nextNodes.splice(tujuan, 0, pindah);
    setNodes(nextNodes);
    recordHistory(nextNodes, edges);
  };

  // Right-click context menu specific handlers
  const handleContextMenuDeleteNode = (nodeId: string) => {
    const updatedNodes = nodes.filter((n) => n.id !== nodeId);
    const updatedEdges = edges.filter(
      (edge) => edge.fromNodeId !== nodeId && edge.toNodeId !== nodeId
    );
    setNodes(updatedNodes);
    setEdges(updatedEdges);
    recordHistory(updatedNodes, updatedEdges);
    if (selectedNodeId === nodeId) {
      setSelectedNodeId(null);
    }
    toast.success(t("toast.componentDeleted"));
  };

  const handleContextMenuEditProperties = (nodeId: string) => {
    setSelectedNodeId(nodeId);
    setSelectedEdgeId(null);
    setIsRightSidebarOpen(true);
  };

  /**
   * #852 — tiga aksi menu klik-kanan garis. "Ubah label" membuka panel kanan
   * yang sudah memuat kolom label (sunting-di-tempat menyusul di #853), jadi
   * pengguna tidak perlu mencari dulu ke mana harus pergi.
   */
  const handleContextMenuEditEdge = (edgeId: string) => {
    setSelectedEdgeId(edgeId);
    setSelectedNodeId(null);
    setIsRightSidebarOpen(true);
  };

  const handleContextMenuStraightenEdge = (edgeId: string) => {
    if (!isWorkspaceEditable) return;
    const edge = edges.find((e) => e.id === edgeId) as FlowEdge | undefined;
    handleEdgePatch(
      edgeId,
      edge?.waypoints?.length ? { waypoints: [] } : { connector: "straight" }
    );
  };

  /** Hapus SATU garis menurut id — jalur menu, bukan seleksi. */
  const handleHapusGaris = (edgeId: string) => {
    if (!isWorkspaceEditable) return;
    const updatedEdges = edges.filter((edge) => edge.id !== edgeId);
    setEdges(updatedEdges);
    recordHistory(nodes, updatedEdges);
    if (selectedEdgeId === edgeId) setSelectedEdgeId(null);
    toast.success(t("toast.connectionCancelled"));
  };

  const handleContextMenuChangeColor = (nodeId: string, newColor: string) => {
    const updated = nodes.map((n) => (n.id === nodeId ? { ...n, color: newColor } : n));
    setNodes(updated);
    recordHistory(updated, edges);
    toast.success(t("toast.colorChanged", { warna: newColor.toUpperCase() }));
  };

  const handleContextMenuDuplicate = (nodeId: string) => {
    const targetNode = nodes.find((n) => n.id === nodeId);
    if (targetNode) {
      handleDuplicateNode(targetNode);
    }
  };

  // Position logic helper
  const getNodeCenter = (nodeId: string) => {
    const node = nodes.find((n) => n.id === nodeId);
    if (!node) return { x: 0, y: 0 };

    const { width, height } = ukuranBentukEfektif(node);

    return {
      x: node.x + width / 2,
      y: node.y + height / 2,
    };
  };

  /**
   * #618 — padanan "zoom to fit" (Miro Cmd+Shift+1). Yang dihitung adalah kotak
   * seluruh bentuk; papan kosong tetap ke keadaan awal, bukan ke (0,0).
   * #662 — `true`: lompatan ke kotak itu di-tween. Pemanggilan saat papan
   * pertama dimuat (lihat `handleImport`) tetap tanpa animasi.
   */
  const fitPapanKeLayar = () => pasKeLayar(batasSeluruhBentuk(nodes), true);

  const getLinkedTaskDetails = (taskId?: string) => {
    if (!taskId) return undefined;
    return tasks.find((t) => t.id === taskId);
  };

  const linkedIsu = currentFlowMetadata?.epicTaskId
    ? tasks.find((t) => t.id === currentFlowMetadata.epicTaskId)
    : null;

  // --- DASHBOARD SEARCH, SORT & PAGINATION LOGIC ---
  const filteredFlowcharts = flowcharts.filter((fw) => {
    const nameMatch = fw.name.toLowerCase().includes(searchQuery.toLowerCase());
    const descMatch = (fw.description || "").toLowerCase().includes(searchQuery.toLowerCase());
    return nameMatch || descMatch;
  });

  const sortedFlowcharts = [...filteredFlowcharts].sort(
    buatPembandingSortirAlur(sortir.kolom, sortir.arah, {
      penulisAktif: getResolvedAuthor(),
      tasks,
    })
  );

  /** Kepala tabel yang ditekan: ganti urutan, lalu kembali ke halaman 1. */
  const urutkanDaftarAlur = (kolom: string) => {
    setCurrentPage(1);
    pilihSortir(kolom);
  };

  const totalItems = sortedFlowcharts.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / itemsPerPage));
  const indexOfLastItem = currentPage * itemsPerPage;
  const indexOfFirstItem = indexOfLastItem - itemsPerPage;
  const currentItems = sortedFlowcharts.slice(indexOfFirstItem, indexOfLastItem);

  /**
   * #621 — bentuk dibungkus `React.memo`, tetapi tujuh penangan di atas adalah
   * closure baru pada setiap render, sehingga memo tidak pernah lolos dan satu
   * gerakan kursor tetap membangunkan seluruh papan. Ref ini memegang closure
   * render TERAKHIR (pola `aksiKlipboardRef` #582), jadi identitas yang dikirim
   * ke bentuk stabil dan hanya bentuk yang benar-benar berubah yang dirender.
   */
  const aksiBentukRef = useRef({
    handleNodeMouseDown,
    handleResizeMouseDown,
    handleRotateMouseDown,
    handleConnectPortClick,
    mulaiUbahUjung,
    handleUpdateActiveNode,
    handleUpdateNode,
    mulaiSuntingLabel,
    akhiriSuntingLabel,
    handleDuplicateNode,
    handleDeleteSelected,
    getLinkedTaskDetails,
    handleAddNewNode,
    toggleGroupExpanded,
  });
  aksiBentukRef.current = {
    handleNodeMouseDown,
    handleResizeMouseDown,
    handleRotateMouseDown,
    handleConnectPortClick,
    mulaiUbahUjung,
    handleUpdateActiveNode,
    handleUpdateNode,
    mulaiSuntingLabel,
    akhiriSuntingLabel,
    handleDuplicateNode,
    handleDeleteSelected,
    getLinkedTaskDetails,
    handleAddNewNode,
    toggleGroupExpanded,
  };
  const aksiBentuk = useMemo(
    () => ({
      handleNodeMouseDown: (e: React.MouseEvent, node: FlowNode) =>
        aksiBentukRef.current.handleNodeMouseDown(e, node),
      handleResizeMouseDown: (e: React.MouseEvent, nodeId: string, direction: SudutGrup) =>
        aksiBentukRef.current.handleResizeMouseDown(e, nodeId, direction),
      handleRotateMouseDown: (e: React.MouseEvent, nodeId: string) =>
        aksiBentukRef.current.handleRotateMouseDown(e, nodeId),
      mulaiUbahUjung: (
        edgeId: string,
        ujung: "awal" | "akhir",
        e?: { clientX: number; clientY: number }
      ) => aksiBentukRef.current.mulaiUbahUjung(edgeId, ujung, e),
      handleConnectPortClick: (
        nodeId: string,
        portName: string,
        e?: { clientX: number; clientY: number }
      ) => aksiBentukRef.current.handleConnectPortClick(nodeId, portName, e),
      handleUpdateActiveNode: (props: Partial<FlowNode>) =>
        aksiBentukRef.current.handleUpdateActiveNode(props),
      handleUpdateNode: (id: string, props: Partial<FlowNode>) =>
        aksiBentukRef.current.handleUpdateNode(id, props),
      mulaiSuntingLabel: (id: string) => aksiBentukRef.current.mulaiSuntingLabel(id),
      akhiriSuntingLabel: () => aksiBentukRef.current.akhiriSuntingLabel(),
      handleDuplicateNode: (node: FlowNode) => aksiBentukRef.current.handleDuplicateNode(node),
      handleDeleteSelected: () => aksiBentukRef.current.handleDeleteSelected(),
      getLinkedTaskDetails: (taskId?: string) => aksiBentukRef.current.getLinkedTaskDetails(taskId),
      // #763 — dua penangan palet ikut tas ref yang sama. Tanpa ini keduanya
      // tetap closure baru setiap render, `React.memo` di rel alat dan palet
      // tidak pernah lolos, dan seratus lebih pratinjau SVG bangun pada setiap
      // peristiwa mouse selama satu bentuk digeser.
      handleAddNewNode: (type: FlowNode["type"], warna?: string, labelAwal?: string) =>
        aksiBentukRef.current.handleAddNewNode(type, warna, labelAwal),
      toggleGroupExpanded: (judul: string) => aksiBentukRef.current.toggleGroupExpanded(judul),
    }),
    []
  );
  const idSalinan = useMemo(() => new Set(copiedNodes.map((n) => n.id)), [copiedNodes]);

  /**
   * #614 — kotak pemilih bersama untuk kelompok. Anggotanya dibaca dari `nodes`
   * (bukan dari snapshot `copiedNodes`) supaya kotaknya ikut bergerak saat
   * kelompok diseret, dan posisinya ikut terbarukan setelah z-order (#615).
   */
  const batasGrup = useMemo(() => {
    const id = new Set(copiedNodes.map((n) => n.id));
    if (selectedNodeId) id.add(selectedNodeId);
    if (id.size < 2) return null;
    const anggota = nodes.filter((n) => id.has(n.id));
    if (anggota.length < 2) return null;
    const x1 = Math.min(...anggota.map((n) => n.x));
    const y1 = Math.min(...anggota.map((n) => n.y));
    const x2 = Math.max(...anggota.map((n) => n.x + (n.width || 130)));
    const y2 = Math.max(...anggota.map((n) => n.y + (n.height || 70)));
    return { x: x1, y: y1, width: x2 - x1, height: y2 - y1, anggota };
  }, [nodes, copiedNodes, selectedNodeId]);

  const mulaiUbahUkuranGrup = (e: React.MouseEvent, arah: SudutGrup) => {
    e.stopPropagation();
    e.preventDefault();
    if (!batasGrup || !isWorkspaceEditable) return;
    setUbahGrup({
      arah,
      x: batasGrup.x,
      y: batasGrup.y,
      width: batasGrup.width,
      height: batasGrup.height,
      clientX: e.clientX,
      clientY: e.clientY,
      anggota: batasGrup.anggota.map((n) => ({
        id: n.id,
        x: n.x,
        y: n.y,
        ...ukuranBentukEfektif(n),
      })),
    });
  };

  return (
    <div className="flex-1 flex flex-col h-full min-h-0 w-full overflow-hidden relative">
      {!isEditorActive ? (
        <FlowchartDashboard
          searchQuery={searchQuery}
          setSearchQuery={setSearchQuery}
          currentPage={currentPage}
          setCurrentPage={setCurrentPage}
          itemsPerPage={itemsPerPage}
          setItemsPerPage={setItemsPerPage}
          totalItems={totalItems}
          totalPages={totalPages}
          currentItems={currentItems}
          tasks={tasks}
          sortir={sortir}
          onSortir={urutkanDaftarAlur}
          openCreateModal={openCreateModal}
          getResolvedAuthor={getResolvedAuthor}
          handleSelectFlowchart={handleSelectFlowchart}
          setIsEditorActive={setIsEditorActive}
          canModifyFlowchart={canModifyFlowchart}
          openEditModal={openEditModal}
          handleDeleteFlowchart={handleDeleteFlowchart}
          bukaRincianIsu={bukaRincianIsu}
        />
      ) : (
        <div className="flex-1 flex flex-col min-h-0 overflow-y-auto bg-surface-sunken p-4 md:p-6 space-y-4 font-sans">
          {/* VIEW-PORT UTAMA (DASHBOARD DENGAN EMBED VIEWER & TOGGLE KANVAS) */}
          <div className="flex-1 flex flex-col min-h-[600px] bg-transparent relative mb-8">
            {!selectedFlowId ? (
              <div className="flex-1 flex flex-col items-center justify-center p-8 bg-surface border border-border-panel-divider rounded-lg shadow-soft">
                <div className="w-16 h-16 bg-surface border border-border-faint shadow-soft rounded-xl flex items-center justify-center mb-4 text-primary">
                  <FileText className="w-6 h-6 animate-pulse" />
                </div>
                <h2 className="text-base font-medium text-content-strong mb-1">
                  {t("flowchart.canvasDocManagement")}
                </h2>
                <p className="text-xs text-content-muted font-medium">
                  {t("flowchart.pickADocumentInThe")}
                </p>
                <button
                  onClick={openCreateModal}
                  className="mt-4 btn-animation waves-effect waves-light btn-primary h-9 px-4 rounded-lg text-xs font-semibold flex items-center gap-2 cursor-pointer shadow-xs"
                >
                  <Plus className="w-4 h-4" /> {t("flowchart.uploadNewDocument")}
                </button>
              </div>
            ) : (
              <div className="flex-1 flex flex-col min-h-0 relative space-y-4">
                {/* #425 — DetailViewChrome: Back+Edit+Delete kiri, judul Velzon 15px */}
                <DetailViewChrome
                  backLabel={t("flowchart.backToList")}
                  onBack={() => {
                    sinkronSaatKeluar();
                    setIsEditorActive(false);
                    setSelectedFlowId(null);
                    setCurrentPage(1);
                  }}
                  title={currentFlowMetadata?.name}
                  titleIcon={<Workflow className="w-4 h-4 text-primary shrink-0" />}
                  canEdit={!!(currentFlowMetadata && canModifyFlowchart(currentFlowMetadata))}
                  canDelete={!!(currentFlowMetadata && canModifyFlowchart(currentFlowMetadata))}
                  onEdit={(e) => currentFlowMetadata && openEditModal(currentFlowMetadata, e)}
                  onDelete={(e) =>
                    currentFlowMetadata && handleDeleteFlowchart(currentFlowMetadata.id, e)
                  }
                  editTitle={t("flowchart.editMetadata")}
                  deleteTitle={t("flowchart.deleteFlowchart")}
                  meta={
                    <>
                      {/* Rantai tiga cabang lama hanya mengenali nilai cadangan, jadi papan berkategori asli master data tidak menampilkan chip apa pun. */}
                      <LabelChip
                        kelompok="jenis_dokumen"
                        nilai={currentFlowMetadata?.category}
                        kosong={t("flowchart.general")}
                      />

                      <span className="text-xs text-content-muted font-medium flex items-center gap-1">
                        <User className="w-3 h-3" /> {t("flowchart.by")}{" "}
                        <strong className="text-content-strong font-semibold">
                          {tampilanNamaPembuat(currentFlowMetadata, getResolvedAuthor())}
                        </strong>
                      </span>

                      <span className="text-content-subtle">•</span>

                      <span className="text-xs text-content-subtle font-medium flex items-center gap-1">
                        {t("flowchart.updatedAt")}{" "}
                        {currentFlowMetadata?.lastEditedAt || currentFlowMetadata?.createdAt}
                      </span>

                      {linkedIsu && (
                        <>
                          <span className="text-content-subtle">•</span>
                          {/* Permukaan KEEMPAT, ketemu lewat penyapuan
                              `epicTaskId` — bukan dari tangkapan layar pemilik
                              proyek. Chip kepala editor ini sudah menampilkan
                              judul tanpa kunci (jadi #796 tidak menyentuhnya),
                              tetapi warnanya ditulis keras `bg-primary/10`
                              seperti chip tabel sebelum #798, dan ia `<span>`
                              tanpa handler seperti keduanya sebelum #797. Tiga
                              tiket lewat tanpa satu layar ini ikut berubah =
                              layar itu masih salah. `bukaRincianIsu` sudah
                              hidup di komponen ini, jadi tidak ada perpipaan
                              baru. Efek ikut berubah: `truncate` diganti izin
                              melipat milik chip rumah, jadi judul panjang
                              memanjang ke bawah alih-alih dipotong dengan
                              elipsis — searah dengan #647. */}
                          <button
                            type="button"
                            onClick={() => bukaRincianIsu(linkedIsu)}
                            className="cursor-pointer align-middle"
                            title={t("flowchart.bukaRincianIsu", { judul: linkedIsu.title })}
                          >
                            <LabelChip
                              kelompok="priority"
                              nilai={linkedIsu.priority}
                              className="max-w-[180px] whitespace-normal break-words leading-snug text-left"
                              isi={`${t("flowchart.issue")} ${linkedIsu.title}`}
                            />
                          </button>
                        </>
                      )}
                    </>
                  }
                  description={
                    currentFlowMetadata?.description?.trim() &&
                    (rightViewMode !== "detail" ||
                      currentFlowMetadata.description.trim() !==
                        currentFlowMetadata.konteks?.masalah?.trim()) ? (
                      <p className="text-xs text-content-muted font-medium max-w-3xl leading-relaxed mt-2">
                        {currentFlowMetadata.description}
                      </p>
                    ) : undefined
                  }
                  trailing={
                    <div className="bg-surface-muted p-1 rounded-md flex items-center border border-border-panel-divider/60 shadow-inner">
                      <button
                        type="button"
                        onClick={() => setRightViewMode("detail")}
                        className={cn(
                          "px-2.5 sm:px-3 py-1.5 text-xs font-medium rounded-md transition-all flex items-center gap-1.5",
                          rightViewMode === "detail"
                            ? "bg-surface text-content shadow-2xs font-semibold"
                            : "text-content-muted hover:text-content-strong"
                        )}
                      >
                        <Layers className="w-3.5 h-3.5" /> {t("flowchart.tabDetail")}
                      </button>
                      <button
                        type="button"
                        onClick={() => setRightViewMode("embed")}
                        className={cn(
                          "px-2.5 sm:px-3 py-1.5 text-xs font-medium rounded-md transition-all flex items-center gap-1.5",
                          rightViewMode === "embed"
                            ? "bg-surface text-content shadow-2xs font-semibold"
                            : "text-content-muted hover:text-content-strong"
                        )}
                      >
                        <BookOpen className="w-3.5 h-3.5" /> {t("flowchart.documentList")}
                      </button>
                      <button
                        type="button"
                        onClick={() => setRightViewMode("canvas")}
                        className={cn(
                          "px-2.5 sm:px-3 py-1.5 text-xs font-medium rounded-md transition-all flex items-center gap-1.5",
                          rightViewMode === "canvas"
                            ? "bg-surface text-content shadow-2xs font-semibold"
                            : "text-content-muted hover:text-content-strong"
                        )}
                      >
                        <Workflow className="w-3.5 h-3.5" /> {t("flowchart.flowDiagram")}
                      </button>
                    </div>
                  }
                />

                {/* Main Viewport (Detail / Dokumen / Canvas) */}
                <div
                  className={cn(
                    "surface-panel bg-surface border border-border-panel-divider rounded-lg shadow-soft relative flex flex-col overflow-hidden",
                    rightViewMode === "canvas" ? "flex-1 min-h-[600px]" : "shrink-0"
                  )}
                >
                  {rightViewMode === "detail" ? (
                    <div className="flex-1 overflow-y-auto">
                      <FlowchartDetail
                        konteks={currentFlowMetadata?.konteks}
                        kategori={currentFlowMetadata?.category}
                        onEdit={() =>
                          currentFlowMetadata &&
                          openEditModal(currentFlowMetadata, {
                            stopPropagation: () => {},
                          } as React.MouseEvent)
                        }
                      />
                    </div>
                  ) : rightViewMode === "embed" ? (
                    /* 1. EMBED VIEWER (SPLIT PANE) */
                    <div className="flex-1 flex flex-col min-h-0 bg-surface">
                      {/* LEFT PANE: Daftar Dokumen */}
                      <div className="w-full flex-1 bg-surface-sunken/50 flex flex-col">
                        {/* Header Left Pane */}
                        <div className="p-4 border-b border-border-divider flex items-center justify-between bg-surface shrink-0">
                          <h4 className="text-sm font-semibold text-content-strong flex items-center gap-2">
                            <FileText className="w-4 h-4 text-primary" />
                            {t("flowchart.documentList")}
                          </h4>
                          <button
                            onClick={openUploadDocumentModal}
                            className="btn-primary p-2 font-medium rounded-lg text-xs transition-colors cursor-pointer shadow-soft active:scale-95 flex items-center gap-2"
                            title={t("flowchart.uploadNewDocument")}
                          >
                            <Plus className="w-4 h-4" /> {t("flowchart.addDocument")}
                          </button>
                        </div>
                        {/* List Items */}
                        <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-3">
                          {currentFlowMetadata?.documents &&
                          currentFlowMetadata.documents.length > 0 ? (
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 items-start gap-4">
                              {currentFlowMetadata.documents.map((doc) => {
                                // Nilai ini datang dari `canvasData` yang ditulis
                                // klien, jadi keamanannya diputuskan tepat sebelum
                                // dipakai — validasi saat menyimpan tidak melindungi
                                // baris yang sudah ada (#584).
                                const tautan = tautanAman(doc.link);
                                const unduh = dataUnduhAman(doc.fileData);
                                // #648 — label manusia (host + nama berkas), bukan
                                // token mesin sepanjang 200 karakter.
                                const label = labelTautan(doc.link);
                                return (
                                  <div
                                    key={doc.id}
                                    className="p-4 rounded-xl border border-border-panel-divider bg-surface flex flex-col gap-4 shadow-soft hover:shadow hover:border-primary/30 transition-all group"
                                  >
                                    <div className="flex items-start justify-between gap-3">
                                      <div className="w-10 h-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                                        <FileText className="w-5 h-5" />
                                      </div>
                                      <div className="flex flex-col flex-1 min-w-0">
                                        {/* #648 — yang ditampilkan adalah dua hal
                                            yang dicari orang dari sebuah tautan:
                                            MILIK SIAPA dan BERKAS APA. Alamat
                                            SharePoint mentah adalah token mesin
                                            (±200 karakter tanpa spasi): satu baris
                                            membuatnya menjebol border kartu,
                                            diizinkan berganti baris membuatnya jadi
                                            lima baris yang tidak dibaca siapa pun —
                                            dua-duanya ada di screenshot 06 Okt.
                                            Alamat mentahnya TIDAK hilang: terpasang
                                            di `title` baris ini dan bisa disalin
                                            utuh lewat tombol Salin di bawah. */}
                                        <span className="text-sm font-medium text-content-strong whitespace-normal break-words">
                                          {doc.name || label.berkas || doc.fileName}
                                        </span>
                                        <span
                                          className="text-xs text-content-muted font-medium whitespace-normal break-words mt-0.5"
                                          title={doc.link || doc.fileName}
                                        >
                                          {label.host || doc.fileName || doc.link}
                                        </span>
                                        {!tautan && (
                                          <span className="text-[10px] text-content-subtle mt-1">
                                            {t("flowchart.lampiranPerangkatSaja")}
                                          </span>
                                        )}
                                        {doc.fileSize && (
                                          <span className="text-[11px] text-content-subtle mt-1">
                                            {t("rakit.sizeMb", {
                                              ukuran: (doc.fileSize / 1024 / 1024).toFixed(2),
                                            })}
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                    <div className="pt-3 border-t border-border-faint flex items-center justify-end gap-2">
                                      {/* #648 — alamat lengkap tetap bisa diambil
                                          utuh meski tidak lagi dituang ke kartu. */}
                                      {tautan && (
                                        <button
                                          type="button"
                                          onClick={async () => {
                                            try {
                                              await navigator.clipboard.writeText(tautan);
                                              toast.success(t("flowchart.tautanTersalin"));
                                            } catch {
                                              toast.error(t("flowchart.tautanSalinGagal"));
                                            }
                                          }}
                                          title={t("flowchart.salinTautan")}
                                          aria-label={t("flowchart.salinTautan")}
                                          className="p-2 rounded-lg text-content-subtle hover:text-primary hover:bg-surface-muted transition-colors cursor-pointer"
                                        >
                                          <Copy className="w-3.5 h-3.5" />
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        onClick={(e) => hapusTautanDokumen(doc.id, e)}
                                        title={t("flowchart.deleteDocument")}
                                        aria-label={t("flowchart.deleteDocument")}
                                        className="p-2 rounded-lg text-content-subtle hover:text-content-strong hover:bg-surface-muted transition-colors cursor-pointer"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                      {tautan ? (
                                        <a
                                          href={tautan}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="flex items-center gap-2 text-xs font-medium text-primary hover:text-primary bg-primary/10 hover:bg-primary/15 px-3 py-1.5 rounded-lg transition-colors"
                                        >
                                          <LinkIcon className="w-3.5 h-3.5" />{" "}
                                          {t("flowchart.bukaTautan")}
                                        </a>
                                      ) : unduh ? (
                                        <a
                                          href={unduh}
                                          download={doc.fileName}
                                          className="flex items-center gap-2 text-xs font-medium text-primary hover:text-primary bg-primary/10 hover:bg-primary/15 px-3 py-1.5 rounded-lg transition-colors"
                                        >
                                          <Download className="w-3.5 h-3.5" />{" "}
                                          {t("flowchart.download")}
                                        </a>
                                      ) : (
                                        <span className="text-[11px] text-content-subtle">
                                          {t("flowchart.tautanDitolak")}
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          ) : (
                            <div className="flex flex-col items-center justify-center py-4 px-4 text-center">
                              <div className="w-10 h-10 bg-surface-muted border border-border-panel-divider rounded-lg flex items-center justify-center mb-2">
                                <FileText className="w-5 h-5 text-content-subtle" />
                              </div>
                              <h3 className="text-sm font-medium text-content-body mb-2">
                                {t("flowchart.noDocuments")}
                              </h3>
                              <span className="text-xs text-content-muted font-medium max-w-sm">
                                {t("flowchart.noDocumentsHint")}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  ) : (
                    /* 2. HIGH-FIDELITY MIRO CANVAS WORKSPACE (DIAGRAM ALUR) */
                    <div
                      ref={papanRef}
                      className="flex-1 relative overflow-hidden bg-surface flex flex-col h-full min-h-0"
                    >
                      {/* FLOATING QUICK CANVAS CONTROL BAR ON TOP OF THE BOARD */}
                      {/* #839 — bilah atas hanya menyisakan layar penuh di kiri
                          atas; kendali lainnya pindah ke dock bawah supaya satu
                          fungsi hanya punya satu rumah. */}
                      <CanvasToolbar
                        isFullscreen={papanPenuh}
                        onToggleFullscreen={togglePapanPenuh}
                      />

                      {/* FLOATING MIRO TOOLBAR (SISI KIRI) — #321 / #433 */}
                      <CanvasToolRail
                        activeTool={activeTool}
                        setActiveTool={setActiveTool}
                        setConnectSourceId={setConnectSourceId}
                        handleAddNewNode={aksiBentuk.handleAddNewNode}
                        isShapeDropdownOpen={isShapeDropdownOpen}
                        setIsShapeDropdownOpen={setIsShapeDropdownOpen}
                        selectedAddColor={selectedAddColor}
                        setSelectedAddColor={setSelectedAddColor}
                        shapeSearchQuery={shapeSearchQuery}
                        setShapeSearchQuery={setShapeSearchQuery}
                        expandedGroups={expandedGroups}
                        toggleGroupExpanded={aksiBentuk.toggleGroupExpanded}
                        setIsRightSidebarOpen={setIsRightSidebarOpen}
                      />

                      {/* ACTIVE DRAWING SHEET CANVAS (THE BASE BACKGROUND LAYER) */}
                      <div
                        className={cn(
                          // #547 — papan ikut tema aplikasi, jadi latarnya memakai
                          // token `surface` yang sudah berbalik sendiri saat aplikasi
                          // gelap. Sebelumnya gelap menulis nilai keras `bg-[#0a1124]`
                          // + `text-sky-100` di atas token, dan dua sumber itu
                          // bertabrakan (keluhan pemilik papan 26 Sep). Yang tersisa
                          // di sini hanya POLA kisi, bukan warna.
                          "kanvas-papan absolute inset-0 w-full h-full overflow-hidden z-0 transition-colors duration-300 rounded-xl bg-surface/95",
                          // #613 — POLA dipilih pengguna; WARNA papan tetap ikut
                          // tema aplikasi lewat `bg-surface/95` di atas (#547).
                          polaPapan === "polos" ? "" : `papan-${polaPapan}`
                        )}
                        onMouseDown={handleCanvasMouseDown}
                        onMouseMove={berinteraksi ? undefined : handleCanvasMouseMove}
                        onMouseUp={berinteraksi ? undefined : handleCanvasMouseUp}
                        onDoubleClick={handleCanvasDoubleClick}
                        onContextMenu={(e) => {
                          const targetElement = e.target as HTMLElement;
                          if (
                            targetElement.closest("button") ||
                            targetElement.closest("textarea") ||
                            targetElement.closest("input") ||
                            targetElement.closest("select") ||
                            targetElement.closest(".absolute.z-20") ||
                            targetElement.closest(".z-50") ||
                            targetElement.closest(".absolute.z-30")
                          ) {
                            return;
                          }
                          e.preventDefault();
                          e.stopPropagation();
                          setNodeContextMenu(null);
                          setCanvasContextMenu(null);
                          // #852 — garis punya menunya sendiri: ubah label,
                          // luruskan, hapus. Tanpa cabang ini klik-kanan garis
                          // membuka daftar bentuk, dan garisnya tidak bisa
                          // dihapus dari situ sama sekali.
                          const gugusGaris = targetElement.closest("[data-edge-id]");
                          if (gugusGaris && isWorkspaceEditable) {
                            const edgeId = gugusGaris.getAttribute("data-edge-id") || "";
                            setSelectedEdgeId(edgeId);
                            setSelectedNodeId(null);
                            setEdgeContextMenu({ x: e.clientX, y: e.clientY, edgeId });
                            return;
                          }
                          setEdgeContextMenu(null);
                          if (isWorkspaceEditable) {
                            setCanvasContextMenu({
                              x: e.clientX,
                              y: e.clientY,
                            });
                          }
                        }}
                        onDragOver={(e) => {
                          // #759 — bentuk dari palet HARUS bisa mendarat di papan,
                          // dan itu butuh preventDefault di sini; tanpa itu
                          // peramban menolak drop sebelum onDrop sempat jalan.
                          if (e.dataTransfer.types.includes(MIME_BENTUK_PALET)) {
                            e.preventDefault();
                            e.dataTransfer.dropEffect = "copy";
                            return;
                          }
                          // Only activate canvas file-drop overlay when a file is being dragged (not node drag)
                          if (e.dataTransfer.types.includes("Files")) {
                            e.preventDefault();
                            setCanvasDragOver(true);
                          }
                        }}
                        onDragLeave={(e) => {
                          // Only reset if leaving the canvas boundary (not entering a child element)
                          if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                            setCanvasDragOver(false);
                          }
                        }}
                        onDrop={handleCanvasFileDrop}
                        ref={pasangKanvas}
                        style={{
                          // #540 — dengan tool panah, kanvas kosong kini ikut
                          // digenggam; bentuk tetap punya kursornya sendiri.
                          cursor:
                            activeTool === "hand" ||
                            activeTool === "select" ||
                            isSpacePressed ||
                            isPanning
                              ? isPanning
                                ? "grabbing"
                                : "grab"
                              : "default",
                          backgroundPosition: `${panOffset.x}px ${panOffset.y}px`,
                          backgroundSize:
                            canvasTheme === "miro"
                              ? `${20 * zoomLevel}px ${20 * zoomLevel}px`
                              : `${30 * zoomLevel}px ${30 * zoomLevel}px`,
                        }}
                      >
                        {/* Canvas-level file drag-drop overlay */}
                        {canvasDragOver && (
                          <div className="absolute inset-0 z-50 pointer-events-none flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed border-primary/60 bg-primary/5 backdrop-blur-sm transition-all">
                            <div className="bg-surface/90 backdrop-blur-md border border-border-panel-divider rounded-2xl px-6 py-5 shadow-xl flex flex-col items-center gap-2 select-none">
                              <Upload className="w-8 h-8 text-primary" aria-hidden="true" />
                              <p className="text-sm font-semibold text-content-strong">
                                {t("flowchart.importReleaseHint")}
                              </p>
                              <p className="text-xs text-content-muted text-center">
                                .drawio &nbsp;·&nbsp; .xml &nbsp;·&nbsp; .json &nbsp;·&nbsp; .csv
                                &nbsp;·&nbsp; .mmd
                              </p>
                            </div>
                          </div>
                        )}
                        {/* Custom SVG styling injection */}
                        <style
                          dangerouslySetInnerHTML={{
                            __html: `
              /* #613 — kedua pola papan TIDAK PERNAH punya background-size, jadi
                 gradients-nya hanya digambar sekali untuk seluruh elemen: satu titik
                 di tengah, bukan kisi titik; dan dua garis di tepi kiri-atas, bukan
                 kisi kotak. Ukuran ubin 20 px = langkah snap "titik" yang sudah ada
                 (:2946), jadi titik yang terlihat sekarang benar-benar menunjukkan
                 tempat bentuk mendarat. */
              .papan-titik {
                background-image: radial-gradient(circle, rgba(148, 163, 184, 0.45) 1px, transparent 1px);
                background-size: 20px 20px;
              }
              .papan-kisi {
                background-image:
                  linear-gradient(to right, rgba(148, 163, 184, 0.28) 1px, transparent 1px),
                  linear-gradient(to bottom, rgba(148, 163, 184, 0.28) 1px, transparent 1px);
                background-size: 20px 20px;
              }
              /*
                #654 keluarga huruf papan - DAN #671 MENGAPA BLOK INI WAJIB DI
                DALAM @layer base. src/index.css:493 mengunci font-family semua
                textarea dengan !important, dan kunci itu tinggal di dalam
                @layer base. Untuk deklarasi !important, urutan layer DIBALIK:
                layer mana pun mengalahkan aturan tanpa-layer, dan spesifikitas
                tidak ikut berperan. Karena itu aturan kelas di luar layer selalu
                kalah - terukur di Chrome 09 Okt atas CSS hasil build: textarea
                kelas huruf-mono tetap terhitung Inter, jadi tombol serif/mono di
                panel sifat mengubah data tanpa mengubah layar walaupun #654 sudah
                berstatus SELESAI. Dengan nama layer yang SAMA (base) kedua aturan
                berada di satu layer yang sama, sehingga yang tersisa adalah
                spesifikitas: kelas (0,1,0) di atas textarea (0,0,1), dan !important
                menahan kelas dari aturan normal lain. Layer BARU di sini tidak
                berguna: urutannya jatuh sesudah base dan tetap kalah. jsdom tidak
                mengurai @layer sama sekali, jadi test tidak bisa membuktikan
                bagian ini - hanya peramban yang bisa.
              */
              @layer base {
                .huruf-sans {
                  font-family: Helvetica, Arial, 'Liberation Sans', sans-serif !important;
                }
                .huruf-serif {
                  font-family: Georgia, 'Times New Roman', serif !important;
                }
                .huruf-mono {
                  font-family: 'Courier New', Courier, monospace !important;
                }
              }
              .custom-scrollbar::-webkit-scrollbar {
                width: 5px;
                height: 5px;
              }
              .custom-scrollbar::-webkit-scrollbar-thumb {
                background: var(--color-content-muted);
                border-radius: 4px;
              }
            `,
                          }}
                        />

                        {/* THE INFINITE ROTTABLE / TRANSLATABLE VIEWER PORT */}
                        <div
                          style={{
                            transform: `translate(${panOffset.x}px, ${panOffset.y}px) scale(${zoomLevel})`,
                            transformOrigin: "top left",
                            width: "3500px",
                            height: "2800px",
                          }}
                          className="absolute inset-0 p-12 select-none"
                          onDragOver={(e) => e.preventDefault()}
                        >
                          {/* RENDER MARQUEE SELECTION BOX */}
                          {marqueeBox && (
                            <div
                              className="absolute border border-info bg-info/10 z-[100] pointer-events-none"
                              style={{
                                left:
                                  (Math.min(marqueeBox.startX, marqueeBox.currentX) -
                                    (canvasContainerRef.current?.getBoundingClientRect().left ||
                                      0) -
                                    panOffset.x) /
                                  zoomLevel,
                                top:
                                  (Math.min(marqueeBox.startY, marqueeBox.currentY) -
                                    (canvasContainerRef.current?.getBoundingClientRect().top || 0) -
                                    panOffset.y) /
                                  zoomLevel,
                                width:
                                  Math.abs(marqueeBox.currentX - marqueeBox.startX) / zoomLevel,
                                height:
                                  Math.abs(marqueeBox.currentY - marqueeBox.startY) / zoomLevel,
                              }}
                            />
                          )}

                          {/* CANVAS OVERLAY BEZIER ROUTERS */}
                          <FlowchartEdges
                            edges={edges}
                            nodes={nodes}
                            canvasTheme={canvasTheme}
                            selectedEdgeId={selectedEdgeId}
                            setSelectedEdgeId={setSelectedEdgeId}
                            hoveredEdgeId={hoveredEdgeId}
                            setHoveredEdgeId={setHoveredEdgeId}
                            selectedNodeId={selectedNodeId}
                            setSelectedNodeId={setSelectedNodeId}
                            hoveredNodeId={hoveredNodeId}
                            connectSourceId={connectSourceId}
                            setConnectSourceId={setConnectSourceId}
                            hoverCoords={hoverCoords}
                            connectFrom={sambungDari}
                            connectorType={connectorType}
                            zoomLevel={zoomLevel}
                            onEdgePatch={handleEdgePatch}
                            onSeretSelesai={handleSeretGarisSelesai}
                            suntingLabelGarisId={suntingLabelGarisId}
                            mulaiSuntingLabelGaris={mulaiSuntingLabelGaris}
                            akhiriSuntingLabelGaris={akhiriSuntingLabelGaris}
                            mulaiUbahUjung={aksiBentuk.mulaiUbahUjung}
                            koordinatPapan={koordinatPapan}
                            onDeleteEdge={handlePutuskanGaris}
                            isEditable={isWorkspaceEditable}
                            getNodeCenter={getNodeCenter}
                            draggingNodeId={draggingNodeId}
                            resizingNodeId={resizingNodeId}
                            alur={perjalananAlur}
                            onAlurSelesai={handleAlurSelesai}
                          />

                          {/* RENDER DYNAMIC SHAPES */}
                          {nodes.map((node) => (
                            <FlowchartNode
                              key={node.id}
                              node={node}
                              isSelected={selectedNodeId === node.id || idSalinan.has(node.id)}
                              setSelectedNodeId={setSelectedNodeId}
                              setSelectedEdgeId={setSelectedEdgeId}
                              isSourceOfConnect={connectSourceId === node.id}
                              adaSumberSambung={connectSourceId !== null}
                              setConnectSourceId={setConnectSourceId}
                              isHovered={hoveredNodeId === node.id}
                              setHoveredNodeId={setHoveredNodeId}
                              isDragging={draggingNodeId === node.id}
                              isActiveSim={simpulAlurAktif === node.id}
                              canvasTheme={canvasTheme}
                              isWorkspaceEditable={isWorkspaceEditable}
                              setActiveTool={setActiveTool}
                              setNodes={setNodes}
                              setEdges={setEdges}
                              setNodeContextMenu={setNodeContextMenu}
                              handleNodeMouseDown={aksiBentuk.handleNodeMouseDown}
                              handleResizeMouseDown={aksiBentuk.handleResizeMouseDown}
                              handleRotateMouseDown={aksiBentuk.handleRotateMouseDown}
                              handleConnectPortClick={aksiBentuk.handleConnectPortClick}
                              handleUpdateActiveNode={aksiBentuk.handleUpdateActiveNode}
                              handleUpdateNode={aksiBentuk.handleUpdateNode}
                              isEditingLabel={suntingLabelId === node.id}
                              mulaiSuntingLabel={aksiBentuk.mulaiSuntingLabel}
                              akhiriSuntingLabel={aksiBentuk.akhiriSuntingLabel}
                              handleDuplicateNode={aksiBentuk.handleDuplicateNode}
                              handleDeleteSelected={aksiBentuk.handleDeleteSelected}
                              getLinkedTaskDetails={aksiBentuk.getLinkedTaskDetails}
                              setSelectedTaskForDetail={setSelectedTaskForDetail}
                              setIsTaskDetailModalOpen={setIsTaskDetailModalOpen}
                              suppressNodeOverlay={isRightSidebarOpen}
                              zoomLevel={zoomLevel}
                              isTargetSambung={sasaranSambung === node.id}
                            />
                          ))}

                          {/*
                            #858 — sorotan bentuk sasaran digambar di dalam
                            `FlowchartNode` (`isTargetSambung`), bukan sebagai
                            lapisan absolut di sini: penanda itu butuh berada di
                            atas bentuk tanpa menambah tangga z berkas ini.
                          */}

                          {/*
                            #614 — satu kotak pemilih bersama untuk kelompok.
                            Dulu tiap anggota memakai ring sendiri-sendiri dan
                            tidak ada penanda bahwa mereka satu kelompok, jadi
                            tarikan berikutnya terlihat seperti memindah satu
                            bentuk saja.
                          */}
                          {batasGrup && (
                            <div
                              data-testid="kotak-grup"
                              className="absolute z-[29] pointer-events-none rounded-xl border-2 border-primary/70"
                              style={{
                                left: batasGrup.x - 6,
                                top: batasGrup.y - 6,
                                width: batasGrup.width + 12,
                                height: batasGrup.height + 12,
                              }}
                            >
                              {PEGANGAN_GRUP.map((pegangan) => (
                                <div
                                  key={pegangan.arah}
                                  role="none"
                                  data-testid={`pegangan-grup-${pegangan.arah}`}
                                  onMouseDown={(e) => mulaiUbahUkuranGrup(e, pegangan.arah)}
                                  className="absolute w-2.5 h-2.5 rounded-full bg-surface border-2 border-primary pointer-events-auto cursor-pointer"
                                  style={{ ...pegangan.gaya, cursor: pegangan.kursor }}
                                />
                              ))}
                            </div>
                          )}
                        </div>

                        {/* FLOATING FLOWCHART INTERACTIVE MINIMAP VIEW */}
                        <FlowchartMinimap
                          nodes={nodes}
                          edges={edges}
                          panOffset={panOffset}
                          zoomLevel={zoomLevel}
                          setPanOffset={setPanOffset}
                          canvasContainerRef={canvasContainerRef}
                          canvasTheme={canvasTheme}
                        />

                        {/*
                          #841 Fase 1 — laporan struktur alur. Diletakkan SESUDAH
                          lapisan dunia pada urutan DOM dan tanpa kelas `z-` apa
                          pun: tangga z dikunci `audit:z` per berkas, dan tanpa
                          z pun panel ini sudah di atas papan (saudara berikutnya
                          menggambar di atas saudaranya yang tidak menciptakan
                          stacking context sendiri).
                        */}
                        {laporanBuka && (
                          <LaporanAlur
                            analysisProjectId={
                              isWorkspaceEditable ? selectedProject?.id : undefined
                            }
                            steps={
                              prototypeReport?.board === selectedFlowId
                                ? prototypeReport?.steps
                                : undefined
                            }
                            hasil={hasilAlur}
                            skenario={alur ? alur.skenario : null}
                            nodes={nodes}
                            edges={edges}
                            onPilih={(id) => {
                              setSelectedNodeId(id);
                              setSelectedEdgeId(null);
                            }}
                            onTutup={() => setLaporanBuka(false)}
                          />
                        )}

                        {/* Miro Coordinate & Element Stats Hover HUD overlay (HIDDEN AS REQUESTED) */}
                        {/* <div className={cn(
              "absolute bottom-16 z-30 p-1.5 px-3 bg-overlay/95 backdrop-blur-sm border border-border-inverse text-content-subtle shadow-xl rounded-xl flex items-center gap-2 text-[11px] font-mono select-none transition-all duration-300",
              // HUD hidden coordinate info
              false ? "left-[356px]" : "left-4"
            )}>
              <span className="flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-success animate-pulse" />
                <span className="text-[11px] text-success-text font-normal uppercase tracking-normal">{t("flowchart.canvas")}</span>
              </span>
              <div className="w-px h-3.5" />
              <span className="font-medium">X: <span className="text-content-inverse-strong">{hoverCoords.x}</span> Y: <span className="text-content-inverse-strong">{hoverCoords.y}</span></span>
              <div className="w-px h-3.5" />
              <span className="text-primary font-medium">{t("rakit.objectsCount", { count: nodes.length })}</span>
            </div> */}

                        {/* Right sidebar flap — #321: icon-only di HP */}
                        <button
                          type="button"
                          onClick={() => {
                            const next = !isRightSidebarOpen;
                            setIsRightSidebarOpen(next);
                            if (next) setIsShapeDropdownOpen(false);
                          }}
                          className={cn(
                            "absolute z-30 p-2 bg-surface/70 backdrop-blur hover:bg-surface/85 border border-border-panel-divider/40 text-content-body hover:text-primary shadow-soft-lg rounded-xl transition-all hover:scale-105 active:scale-95 flex items-center gap-1.5 text-xs font-medium duration-300",
                            isRightSidebarOpen
                              ? "right-3 bottom-[min(58vh,30rem)] md:bottom-4 md:right-[304px]"
                              : "right-3 bottom-4"
                          )}
                          title={t("flowchart.togglePropertiesPanel")}
                        >
                          <Edit3 className="w-3.5 h-3.5 text-current" />
                          <span className="hidden sm:inline text-[11px]">
                            {t("flowchart.propertiesEditor")}
                          </span>
                          {/* #739 — penanda arah panel ini dulu dua glyph emoji
                              di dalam JSX. Diganti ikon lucide supaya ikut token
                              tema, rata baseline dengan teks di sebelahnya, dan
                              tidak berubah bentuk antar platform. */}
                          {isRightSidebarOpen ? (
                            <ChevronRight className="hidden md:inline w-3.5 h-3.5 text-content-subtle" />
                          ) : (
                            <ChevronLeft className="hidden md:inline w-3.5 h-3.5 text-content-subtle" />
                          )}
                        </button>

                        {/* FLOATING CANVAS ACTION RIBBON (CENTER DOCK) — #321: naik/sembunyi saat sheet HP.
                            #839 — dock jadi satu-satunya rumah kendali papan, jadi
                            ia ikut melebar: lantainya `min-h-11` (target sentuh
                            #535 dibawa ikut, bukan ditinggal di bilah atas) dan
                            isinya boleh digeser mendatar bila layar sempit,
                            supaya tidak ada tombol yang hilang diam-diam. */}
                        <div
                          data-testid="dock-kanvas"
                          onKeyDown={(event) => {
                            if (
                              event.target instanceof HTMLElement &&
                              event.target.closest("button")
                            ) {
                              event.stopPropagation();
                            }
                          }}
                          className={cn(
                            "absolute left-1/2 -translate-x-1/2 z-30 flex items-center gap-1 min-h-11 whitespace-nowrap overflow-x-auto bg-surface/70 hover:bg-surface/85 backdrop-blur-md border border-border-panel-divider/40 p-1 px-2 rounded-xl shadow-[0_10px_40px_rgba(0,0,0,0.1)] select-none max-w-[90%] md:max-w-full transition-all duration-300",
                            isRightSidebarOpen || isShapeDropdownOpen
                              ? "max-md:opacity-0 max-md:pointer-events-none max-md:translate-y-4 bottom-4"
                              : "bottom-4 opacity-100"
                          )}
                        >
                          {/* Undo Button */}
                          <button
                            onClick={handleUndoClick}
                            disabled={historyIndex <= 0}
                            className={cn(
                              "p-2 rounded-xl transition-all flex items-center justify-center",
                              historyIndex <= 0
                                ? "text-content-subtle cursor-not-allowed"
                                : " hover:bg-surface-muted hover:text-primary active:scale-95"
                            )}
                            title={t("flowchart.undo")}
                          >
                            <Undo className="w-3.5 h-3.5" />
                          </button>

                          {/* Redo Button */}
                          <button
                            onClick={handleRedoClick}
                            disabled={historyIndex >= historyStack.length - 1}
                            className={cn(
                              "p-2 rounded-xl transition-all flex items-center justify-center",
                              historyIndex >= historyStack.length - 1
                                ? "text-content-subtle cursor-not-allowed"
                                : " hover:bg-surface-muted hover:text-primary active:scale-95"
                            )}
                            title={t("flowchart.redo")}
                          >
                            <Redo className="w-3.5 h-3.5" />
                          </button>

                          <CanvasDockMenu
                            label={t("flowchart.dockBoard")}
                            caption={t("flowchart.dockBoard")}
                            icon={
                              <LayoutGrid
                                className={cn("w-4 h-4", isSnapToGrid && "text-primary")}
                              />
                            }
                            testId="dock-menu-papan"
                            groups={[
                              {
                                actions: [
                                  {
                                    label: t("flowchart.snapGridJudul", {
                                      keadaan: t(isSnapToGrid ? "common.aktif" : "common.mati"),
                                    }),
                                    pressed: isSnapToGrid,
                                    action: () => setIsSnapToGrid(!isSnapToGrid),
                                  },
                                ],
                              },
                              {
                                label: t("flowchart.dockBackground"),
                                actions: (
                                  [
                                    ["polos", "flowchart.polaPolos"],
                                    ["titik", "flowchart.polaTitik"],
                                    ["kisi", "flowchart.polaKisi"],
                                  ] as const
                                ).map(([nilai, kunci]) => ({
                                  label: t(kunci),
                                  pressed: polaPapan === nilai,
                                  action: () => setPolaPapan(nilai),
                                })),
                              },
                            ]}
                          />

                          {/* Auto-Align Layout Engine */}
                          <button
                            onClick={handleAutoAlignNodes}
                            className="p-1 px-2 text-content-body hover:bg-surface-muted rounded-xl transition-all flex items-center gap-1 active:scale-95 text-[11px] font-medium whitespace-nowrap"
                            title={t("flowchart.autoAlignHint")}
                          >
                            <Sparkles className="w-3.5 h-3.5 text-primary fill-primary/20" />
                            <span className="hidden sm:inline">{t("flowchart.autoAlign")}</span>
                          </button>

                          {/*
                            #841 Fase 1 — pemutar simulasi, kontrolnya, dan pintu
                            laporannya. Kelas `min-h-11 min-w-11` ikut ditulis di
                            sini dengan sengaja: pelajaran #839 adalah memindahkan
                            atau menambah tombol di dock TANPA lantai sentuh 44 px
                            membuat target sentuh turun diam-diam, karena garis
                            dasar #535 hanya mengunci bilah atas.
                          */}
                          <button
                            onClick={handleSimulateFlow}
                            data-testid="tombol-simulasi"
                            className={cn(
                              "min-h-11 px-2 rounded-xl transition-all flex items-center gap-1 active:scale-95 text-[11px] font-medium",
                              alurBerjalan
                                ? "bg-danger/10 text-danger-text hover:bg-danger/15 border shadow-soft"
                                : "text-content-body hover:bg-surface-muted hover:text-success-text"
                            )}
                            title={alurBerjalan ? t("flowchart.stopSim") : t("flowchart.startSim")}
                          >
                            <Play
                              className={cn(
                                "w-3.5 h-3.5",
                                alurBerjalan
                                  ? "text-danger fill-danger/20"
                                  : "text-success fill-success/20"
                              )}
                            />
                            <span className="hidden sm:inline">
                              {alurBerjalan ? t("alur.hentikan") : t("alur.simulasikan")}
                            </span>
                          </button>

                          {alurBerjalan && (
                            <>
                              <button
                                onClick={handleAlurJeda}
                                data-testid="tombol-alur-jeda"
                                className="min-h-11 min-w-11 rounded-xl transition-all flex items-center justify-center active:scale-95 text-content-body hover:bg-surface-muted disabled:opacity-40 disabled:hover:bg-transparent"
                                title={alur?.status === "jeda" ? t("alur.lanjut") : t("alur.jeda")}
                              >
                                {alur?.status === "jeda" ? (
                                  <Play className="w-3.5 h-3.5" />
                                ) : (
                                  <Pause className="w-3.5 h-3.5" />
                                )}
                              </button>

                              <button
                                onClick={handleAlurLangkah}
                                data-testid="tombol-alur-langkah"
                                className="min-h-11 min-w-11 rounded-xl transition-all flex items-center justify-center active:scale-95 text-content-body hover:bg-surface-muted"
                                title={t("alur.langkah")}
                              >
                                <SkipForward className="w-3.5 h-3.5" />
                              </button>

                              <button
                                onClick={handleAlurKecepatan}
                                data-testid="tombol-alur-kecepatan"
                                className="min-h-11 px-2 rounded-xl transition-all flex items-center gap-1 active:scale-95 text-[11px] font-medium text-content-body hover:bg-surface-muted"
                                title={t("alur.kecepatan", { x: kecepatanAlur })}
                              >
                                <Gauge className="w-3.5 h-3.5" />
                                <span>{kecepatanAlur}×</span>
                              </button>
                            </>
                          )}

                          <button
                            onClick={() => setLaporanBuka((sekarang) => !sekarang)}
                            data-testid="tombol-laporan-alur"
                            className={cn(
                              "min-h-11 px-2 rounded-xl transition-all flex items-center gap-1 active:scale-95 text-[11px] font-medium",
                              laporanBuka
                                ? "bg-primary/15 text-primary"
                                : "text-content-body hover:bg-surface-muted"
                            )}
                            title={t("alur.laporanHint")}
                          >
                            <ListChecks className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">{t("alur.laporan")}</span>
                            {hasilAlur.jumlahGalat > 0 && (
                              <span
                                data-testid="lencana-galat-alur"
                                className="rounded-full bg-danger/15 px-1.5 text-[10px] text-danger-text"
                              >
                                {hasilAlur.jumlahGalat}
                              </span>
                            )}
                          </button>

                          <div className="w-px h-5 bg-surface-strong mx-1" />

                          {isWorkspaceEditable && sumberDrawioAktif && papanPunyaBarisServer() && (
                            <button
                              type="button"
                              onClick={bukaEditorDrawio}
                              aria-label={t("flowchart.drawioBukaEditor")}
                              title={t("flowchart.drawioBukaEditor")}
                              className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg text-content-body hover:bg-surface-muted"
                            >
                              <SquarePen className="w-4 h-4" />
                            </button>
                          )}
                          {isWorkspaceEditable && (
                            <button
                              type="button"
                              onClick={openImportModal}
                              className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2 text-xs font-medium text-content-body hover:bg-surface-muted"
                              aria-label={t("flowchart.importDiagram")}
                              title={t("flowchart.importDiagram")}
                            >
                              <Upload className="w-4 h-4" />
                              <span className="hidden sm:inline">{t("flowchart.dockImport")}</span>
                            </button>
                          )}
                          <CanvasDockMenu
                            label={t("flowchart.export")}
                            caption={t("flowchart.export")}
                            icon={<FileDown className="w-4 h-4" />}
                            testId="dock-menu-ekspor"
                            groups={[
                              {
                                actions: [
                                  {
                                    label: t("flowchart.exportDrawio"),
                                    action: handleExportDrawIo,
                                  },
                                  {
                                    label: t("flowchart.downloadPng"),
                                    action: handleExportPNG,
                                    testId: "ekspor-png",
                                  },
                                  {
                                    label: t("flowchart.downloadSvg"),
                                    action: handleExportSVG,
                                    testId: "ekspor-svg",
                                  },
                                  { label: t("flowchart.downloadJpg"), action: handleExportJPG },
                                  { label: t("flowchart.exportJson"), action: handleExportJSON },
                                ],
                              },
                            ]}
                          />

                          {/* Simpan Alur DB */}
                          {isWorkspaceEditable ? (
                            <div className="flex shrink-0 items-center gap-1 whitespace-nowrap px-1">
                              {statusSimpan !== "diam" && (
                                <span
                                  role="status"
                                  className={cn(
                                    "text-xs font-medium",
                                    statusSimpan === "gagal"
                                      ? "text-danger-text"
                                      : "text-content-subtle"
                                  )}
                                  title={labelStatusSimpan}
                                >
                                  {statusSimpan === "tersimpan"
                                    ? t("flowchart.dockSaved")
                                    : labelStatusSimpan}
                                </span>
                              )}
                              {statusSimpan === "gagal" && (
                                <button
                                  type="button"
                                  onClick={() => void handleSaveWorkspace()}
                                  className="min-h-11 rounded-lg px-2 text-xs font-medium text-danger-text hover:bg-danger/10"
                                >
                                  {t("flowchart.dockRetry")}
                                </button>
                              )}
                            </div>
                          ) : (
                            <div
                              className="px-2.5 py-1.5 bg-warning/10 text-warning-text border border-warning/30 rounded-xl flex items-center gap-1 text-[10px] leading-none font-medium shadow-2xs"
                              title={
                                currentFlowMetadata?.muatGagal
                                  ? t("flowchart.kunciMuatGagal")
                                  : papanKonflik === selectedFlowId
                                    ? t("flowchart.kunciKonflik")
                                    : undefined
                              }
                            >
                              <Eye className="w-3.5 h-3.5 text-warning" />
                              <span className="hidden sm:inline">
                                {currentFlowMetadata?.muatGagal
                                  ? t("flowchart.kunciMuatGagal")
                                  : papanKonflik === selectedFlowId
                                    ? t("flowchart.kunciKonflik")
                                    : t("flowchart.readOnlyMode")}
                              </span>
                              {currentFlowMetadata?.muatGagal && (
                                <button
                                  type="button"
                                  onClick={pulihkanPapanMuat}
                                  className="font-medium underline underline-offset-2"
                                >
                                  {t("flowchart.pulihkanPapan")}
                                </button>
                              )}
                              {papanKonflik === selectedFlowId &&
                                !currentFlowMetadata?.muatGagal && (
                                  <button
                                    type="button"
                                    onClick={() => window.location.reload()}
                                    className="font-medium underline underline-offset-2"
                                  >
                                    {t("flowchart.muatUlangPapan")}
                                  </button>
                                )}
                            </div>
                          )}

                          <div className="w-px h-5 bg-surface-strong mx-1" />

                          {/* Zoom Controls */}
                          <div className="flex items-center gap-0.5 bg-surface-sunken/50 rounded-xl p-0.5 border border-border-panel-divider/60">
                            <button
                              onClick={() => geserZoomHalus(1 / 1.1)}
                              className="p-1.5 text-content-muted hover:bg-surface-strong hover:text-content-strong rounded-lg transition-all active:scale-95"
                              title={t("flowchart.zoomOut")}
                            >
                              <ZoomOut className="w-3.5 h-3.5" />
                            </button>
                            <CanvasDockMenu
                              label={t("flowchart.dockZoom")}
                              caption={`${Math.round(zoomLevel * 100)}%`}
                              testId="dock-menu-zoom"
                              groups={[
                                {
                                  actions: [25, 50, 75, 100, 150, 200].map((level) => ({
                                    label: `${level}%`,
                                    pressed: Math.round(zoomLevel * 100) === level,
                                    action:
                                      level === 100
                                        ? skalaSeratus
                                        : () => geserZoomHalus(level / 100 / zoomLevel),
                                  })),
                                },
                              ]}
                            />
                            <button
                              onClick={() => geserZoomHalus(1.1)}
                              className="p-1.5 text-content-muted hover:bg-surface-strong hover:text-content-strong rounded-lg transition-all active:scale-95"
                              title={t("flowchart.zoomIn")}
                            >
                              <ZoomIn className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          {/* #618 — pas ke layar, padanan "zoom to fit" Miro/draw.io */}
                          <button
                            onClick={fitPapanKeLayar}
                            className="p-1.5 text-content-muted hover:bg-surface-strong hover:text-content-strong rounded-lg transition-all active:scale-95"
                            title={t("flowchart.fitView")}
                          >
                            <Maximize className="w-3.5 h-3.5" />
                          </button>

                          <div className="w-px h-5 bg-surface-strong mx-1" />

                          <CanvasDockMenu
                            label={t("flowchart.dockMore")}
                            icon={<Ellipsis className="w-4 h-4" />}
                            testId="dock-menu-lainnya"
                            groups={[
                              {
                                actions: [
                                  ...(!alurBerjalan
                                    ? [
                                        {
                                          label: t("alur.langkah"),
                                          action: handleAlurLangkah,
                                          testId: "tombol-alur-langkah",
                                        },
                                      ]
                                    : []),
                                  {
                                    label: t("flowchart.helpNav"),
                                    action: () => setIsKeyboardHelpOpen(!isKeyboardHelpOpen),
                                  },
                                  ...(isWorkspaceEditable
                                    ? [
                                        {
                                          label: t("flowchart.saveFlowchart"),
                                          action: handleSaveWorkspace,
                                        },
                                        {
                                          label: t("flowchart.clearCanvas"),
                                          action: handleClearWhiteboard,
                                          danger: true,
                                        },
                                      ]
                                    : []),
                                ],
                              },
                            ]}
                          />
                        </div>

                        {/* KEYBOARD SHORTCUTS NAVIGATIONAL HELP PANELS */}
                        {isKeyboardHelpOpen && (
                          <div className="absolute left-4 right-4 md:left-auto md:right-4 bottom-20 z-40 bg-overlay/95 backdrop-blur text-content-inverse p-4 rounded-xl border shadow-2xl max-w-sm space-y-3 p-4 select-none">
                            <div className="flex justify-between items-center pb-2 border-b border-border-inverse">
                              <span className="font-medium tracking-wide text-[11px] text-primary">
                                {t("flowchart.shortcutsTitle")}
                              </span>
                              <button
                                onClick={() => setIsKeyboardHelpOpen(false)}
                                className="text-content-subtle hover:text-content-inverse transition-colors"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            <div className="space-y-2 text-[11px] leading-relaxed">
                              <div className="flex justify-between items-center">
                                <span className="text-content-subtle font-medium font-sans">
                                  {t("flowchart.undoAction")}
                                </span>
                                <kbd className="bg-surface-inverse text-content-inverse-strong border border-border-inverse p-0.5 px-1.5 rounded-md font-mono text-[11px] font-medium">
                                  Ctrl + Z
                                </kbd>
                              </div>
                              <div className="flex justify-between items-center">
                                <span className="text-content-subtle font-medium font-sans">
                                  {t("flowchart.redoAction")}
                                </span>
                                <kbd className="bg-surface-inverse text-content-inverse-strong border border-border-inverse p-0.5 px-1.5 rounded-md font-mono text-[11px] font-medium">
                                  Ctrl + Y / Ctrl+Shift+Z
                                </kbd>
                              </div>
                              <div className="flex justify-between items-center">
                                <span className="text-content-subtle font-medium font-sans">
                                  {t("flowchart.duplicateShape")}
                                </span>
                                <kbd className="bg-surface-inverse text-content-inverse-strong border border-border-inverse p-0.5 px-1.5 rounded-md font-mono text-[11px] font-medium">
                                  Ctrl + D
                                </kbd>
                              </div>
                              <div className="flex justify-between items-center">
                                <span className="text-content-subtle font-medium font-sans">
                                  {t("flowchart.nudgeFlow")}
                                </span>
                                <kbd className="bg-surface-inverse text-content-inverse-strong border border-border-inverse p-0.5 px-1.5 rounded-md font-mono text-[11px] font-medium">
                                  {t("flowchart.arrowKeys")}
                                </kbd>
                              </div>
                              <div className="flex justify-between items-center">
                                <span className="text-content-subtle font-medium font-sans font-sans">
                                  {t("flowchart.moveGroupWide")}
                                </span>
                                <kbd className="bg-surface-inverse text-content-inverse-strong border border-border-inverse p-0.5 px-1.5 rounded-md font-mono text-[11px] font-medium">
                                  {t("flowchart.shiftArrow")}
                                </kbd>
                              </div>
                              <div className="flex justify-between items-center">
                                <span className="text-content-subtle font-medium font-sans">
                                  {t("flowchart.fitView")}
                                </span>
                                <kbd className="bg-surface-inverse text-content-inverse-strong border border-border-inverse p-0.5 px-1.5 rounded-md font-mono text-[11px] font-medium">
                                  Shift + 1
                                </kbd>
                              </div>
                              <div className="flex justify-between items-center">
                                <span className="text-content-subtle font-medium font-sans">
                                  {t("flowchart.cancelSelection")}
                                </span>
                                <kbd className="bg-surface-inverse text-content-inverse-strong border border-border-inverse p-0.5 px-1.5 rounded-md font-mono text-[11px] font-medium">
                                  Esc
                                </kbd>
                              </div>
                              <div className="flex justify-between items-center">
                                <span className="text-content-subtle font-medium font-sans">
                                  {t("flowchart.deleteSelected")}
                                </span>
                                <kbd className="bg-surface-inverse text-content-inverse-strong border border-border-inverse p-0.5 px-1.5 rounded-md font-mono text-[11px] font-medium font-sans">
                                  Delete / Backspace
                                </kbd>
                              </div>
                            </div>
                            <div className="h-px bg-surface-inverse my-1" />
                            <p className="text-xs text-content-inverse">
                              {t("flowchart.dockPanHint")}
                            </p>
                          </div>
                        )}
                      </div>

                      {/* RIGHT EDIT ATTRIBUTES PANEL — #321: lebih sempit + lembar HP dengan handle */}
                      <div
                        className={cn(
                          "absolute z-40 bg-surface/95 md:bg-surface/70 hover:bg-surface/85 backdrop-blur-md border border-border-panel-divider/40 py-3 px-3 space-y-3 shrink-0 overflow-y-auto text-xs shadow-[0_12px_40px_rgba(0,0,0,0.08)] flex flex-col transition-all duration-300",
                          // Desktop: panel kanan lebih sempit
                          "md:right-3 md:top-3 md:bottom-3 md:w-72 md:rounded-xl md:z-20",
                          isRightSidebarOpen
                            ? "md:translate-x-0 md:opacity-100 md:pointer-events-auto"
                            : "md:translate-x-[320px] md:opacity-0 md:pointer-events-none",
                          // Mobile: lembar bawah
                          "max-md:inset-x-0 max-md:bottom-0 max-md:top-auto max-md:w-full max-md:max-h-[55vh] max-md:rounded-t-2xl max-md:border-b-0 safe-area-pb",
                          isRightSidebarOpen
                            ? "max-md:translate-y-0 max-md:opacity-100 max-md:pointer-events-auto"
                            : "max-md:translate-y-full max-md:opacity-0 max-md:pointer-events-none"
                        )}
                      >
                        <div className="md:hidden flex items-center justify-between shrink-0 -mt-1 mb-1">
                          <div className="flex-1 flex justify-center">
                            <div className="w-10 h-1 rounded-full bg-surface-strong" />
                          </div>
                          <button
                            type="button"
                            onClick={() => setIsRightSidebarOpen(false)}
                            className="p-1.5 text-content-subtle hover:text-content-body hover:bg-surface-muted rounded-lg absolute right-2 top-2"
                            aria-label={t("flowchart.togglePropertiesPanel")}
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                        {selectedNodeId ? (
                          <div className="space-y-3">
                            <div className="flex justify-between items-center bg-surface-sunken p-2 rounded-lg border border-border-panel-divider">
                              <div>
                                <span className="text-[11px] font-medium text-content-muted">
                                  {t("flowchart.selectedComponent")}
                                </span>
                                <div className="text-content font-medium capitalize flex items-center gap-1.5 mt-0.5 text-xs">
                                  <div className="w-2 h-2 rounded bg-primary" />
                                  {nodes.find((n) => n.id === selectedNodeId)?.type || "Unknown"}
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={handleDeleteSelected}
                                className="p-2 bg-danger/10 rounded-lg hover:bg-danger/15 text-danger-text transition-all active:scale-95 shadow-soft border"
                                title={t("flowchart.deleteShape")}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>

                            {/* Shape Type Dropper Selector (Miro Dynamic conversion) */}
                            <div className="space-y-1.5">
                              <label className="text-[11px] font-medium text-content-muted flex items-center gap-1">
                                <Layers className="w-3.5 h-3.5 text-primary" />
                                <span>{t("flowchart.changeShapeType")}</span>
                              </label>
                              <StyledDropdown
                                value={nodes.find((n) => n.id === selectedNodeId)?.type || "rect"}
                                onChange={(val) => {
                                  const newType = val as FlowNode["type"];
                                  handleUpdateActiveNode({ type: newType });
                                  toast.success(
                                    `Mengubah bentuk komponen alur menjadi: ${newType.toUpperCase()}`
                                  );
                                }}
                                options={[
                                  { id: "rect", label: t("shapes.shRect") },
                                  { id: "decision", label: t("shapes.shDecision") },
                                  { id: "predefined", label: t("shapes.shPredefined") },
                                  { id: "database", label: t("shapes.shDatabase") },
                                  { id: "oval", label: t("shapes.shOval") },
                                  { id: "circle", label: t("shapes.shCircle") },
                                  { id: "sticky", label: t("shapes.shSticky") },
                                  { id: "cloud", label: t("shapes.shCloud") },
                                  { id: "parallelogram", label: t("shapes.shParallelogram") },
                                  { id: "document", label: t("shapes.shDocument") },
                                  { id: "actor", label: t("shapes.shActor") },
                                  { id: "folder", label: t("shapes.shFolder") },
                                  { id: "card", label: t("shapes.shCard") },
                                  { id: "text", label: t("shapes.shText") },
                                ]}
                                buttonClassName="w-full text-xs bg-surface-sunken border border-border-panel-divider rounded-lg p-2 text-left text-content font-medium"
                              />
                            </div>

                            {/* Edit inline message */}
                            <div className="space-y-1.5">
                              <label className="text-[11px] font-medium text-content-muted">
                                {t("flowchart.editText")}
                              </label>
                              <textarea
                                value={nodes.find((n) => n.id === selectedNodeId)?.label || ""}
                                onChange={(e) => handleUpdateActiveNode({ label: e.target.value })}
                                className="w-full h-16 text-xs bg-surface-sunken border border-border-panel-divider rounded p-2 text-content focus:bg-surface focus:outline-none focus:ring-1 focus:ring-primary font-medium transition-all"
                                placeholder={t("flowchart.textLabelPlaceholder")}
                              />
                            </div>

                            {/* Shape Theme Colors (Miro aesthetics) */}
                            <div className="space-y-2">
                              <span className="text-[11px] font-medium text-content-muted block">
                                {t("flowchart.colorPalette")}
                              </span>
                              <div className="grid grid-cols-6 gap-1.5">
                                {Object.keys(colorPaletteHex).map((colName) => {
                                  const isActive =
                                    nodes.find((n) => n.id === selectedNodeId)?.color === colName;
                                  return (
                                    <button
                                      key={colName}
                                      onClick={() => handleUpdateActiveNode({ color: colName })}
                                      style={{
                                        backgroundColor: colorPaletteHex[colName]?.bg,
                                        borderColor: colorPaletteHex[colName]?.stroke,
                                      }}
                                      className={cn(
                                        "h-5 rounded-md hover:scale-105 border transition-all",
                                        isActive && "ring-2 ring-primary scale-105"
                                      )}
                                      title={colName}
                                    />
                                  );
                                })}
                              </div>
                            </div>

                            {/* Borders parameters styling */}
                            <div className="space-y-1.5">
                              <span className="text-[11px] font-medium text-content-muted block">
                                {t("flowchart.borderStyle")}
                              </span>
                              <div className="grid grid-cols-3 gap-1">
                                {[
                                  { l: "Solid", val: "solid" },
                                  { l: "Putus", val: "dashed" },
                                  { l: "Tanpa Garis", val: "none" },
                                ].map((st) => {
                                  const currentVal =
                                    nodes.find((n) => n.id === selectedNodeId)?.borderStyle ||
                                    "solid";
                                  return (
                                    <button
                                      key={st.val}
                                      onClick={() =>
                                        handleUpdateActiveNode({ borderStyle: st.val as any })
                                      }
                                      className={cn(
                                        "p-1 rounded font-medium text-[11px] text-center border capitalize transition-all",
                                        currentVal === st.val
                                          ? "bg-primary/10 text-primary border-primary/30"
                                          : "bg-surface-sunken text-content-secondary border-border-panel-divider hover:bg-surface-muted"
                                      )}
                                    >
                                      {st.l}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>

                            {/* Dimension adjustments */}
                            <div className="space-y-2">
                              <span className="text-[11px] font-medium text-content-muted block">
                                {t("flowchart.dimensions")}
                              </span>
                              <div className="grid grid-cols-2 gap-2">
                                <div>
                                  <span className="text-[11px] text-content-subtle font-medium">
                                    {t("flowchart.widthW")}
                                  </span>
                                  <input
                                    type="number"
                                    min="40"
                                    max="500"
                                    value={nodes.find((n) => n.id === selectedNodeId)?.width || 120}
                                    onChange={(e) =>
                                      handleUpdateActiveNode({
                                        width: parseInt(e.target.value) || 120,
                                      })
                                    }
                                    className="w-full text-xs font-mono bg-surface-sunken border border-border-panel-divider rounded p-1 mt-0.5 text-center text-content focus:bg-surface focus:outline-none focus:ring-1 focus:ring-primary transition-all font-medium"
                                  />
                                </div>
                                <div>
                                  <span className="text-[11px] text-content-subtle font-medium">
                                    {t("flowchart.heightH")}
                                  </span>
                                  <input
                                    type="number"
                                    min="40"
                                    max="500"
                                    value={
                                      nodes.find((n) => n.id === selectedNodeId)?.height || 120
                                    }
                                    onChange={(e) =>
                                      handleUpdateActiveNode({
                                        height: parseInt(e.target.value) || 120,
                                      })
                                    }
                                    className="w-full text-xs font-mono bg-surface-sunken border border-border-panel-divider rounded p-1 mt-0.5 text-center text-content focus:bg-surface focus:outline-none focus:ring-1 focus:ring-primary transition-all font-medium"
                                  />
                                </div>
                              </div>
                            </div>

                            {/* Integration with Workspace tasks list (LINKING TASKS BACKLOG TO SHAPES) */}
                            <div className="space-y-1.5 pt-2 border-t border-border-divider">
                              <label className="text-[11px] font-medium text-content-muted flex items-center gap-1">
                                <Workflow className="w-3.5 h-3.5 text-primary" />
                                <span>{t("flowchart.linkTaskBacklog")}</span>
                              </label>
                              <p className="text-[11px] text-content-muted mb-2 font-medium">
                                {t("flowchart.linkTheShapeToThe")}
                              </p>

                              <StyledDropdown
                                value={nodes.find((n) => n.id === selectedNodeId)?.taskId || ""}
                                onChange={(val) =>
                                  handleUpdateActiveNode({ taskId: val || undefined })
                                }
                                options={[
                                  { id: "", label: t("flowchart.connectTask") },
                                  ...tasks.map((task) => ({
                                    id: task.id,
                                    label: `[${task.key}] ${task.title} (${task.status})`,
                                  })),
                                ]}
                                buttonClassName="w-full text-xs bg-surface-sunken border border-border-panel-divider rounded p-1.5 text-left text-content font-medium"
                              />
                            </div>
                          </div>
                        ) : selectedEdgeId ? (
                          <div className="space-y-3">
                            <div className="bg-surface-sunken p-3 rounded-lg border border-border-panel-divider">
                              <span className="text-[11px] font-medium text-content-muted block">
                                {t("flowchart.selectedRelation")}
                              </span>
                              <div className="text-content font-medium mt-1 text-xs">
                                {t("flowchart.connectorLine")}
                              </div>
                            </div>

                            <div className="space-y-1.5">
                              <label className="text-[11px] font-medium text-content-muted">
                                {t("flowchart.lineLabel")}
                              </label>
                              <input
                                type="text"
                                value={edges.find((e) => e.id === selectedEdgeId)?.label || ""}
                                disabled={!isWorkspaceEditable}
                                onChange={(e) => {
                                  const updated = edges.map((edge) =>
                                    edge.id === selectedEdgeId
                                      ? { ...edge, label: e.target.value }
                                      : edge
                                  );
                                  setEdges(updated);
                                }}
                                className="w-full text-xs bg-surface-sunken border border-border-panel-divider rounded p-2 text-content focus:bg-surface focus:outline-none focus:ring-1 focus:ring-primary font-medium transition-all"
                                placeholder={t("flowchart.lineLabelPlaceholder")}
                              />
                            </div>

                            {isWorkspaceEditable && (
                              <div className="space-y-1.5">
                                {/* #835 — pasangan dari tombol ikon di bilah gaya
                                    garis. Label teks sengaja ada di panel yang
                                    selalu terlihat saat garis dipilih: keluhan
                                    pemilik proyek adalah afordans yang sulit
                                    ditemukan, bukan kurangnya ikon.
                                    #838 — tombol tidak pernah mati: waypoint
                                    kosong berarti undakan bawaan rute otomatis,
                                    dan klik itu mengubah garis jadi satu segmen
                                    lurus (connector "straight"). State `edges`
                                    memakai tipe sempit milik useFlowchartNodes;
                                    `waypoints` hanya ada di tipe lengkap FlowEdge. */}
                                <button
                                  onClick={() => {
                                    const edge = edges.find((e) => e.id === selectedEdgeId) as
                                      FlowEdge | undefined;
                                    handleEdgePatch(
                                      selectedEdgeId,
                                      edge?.waypoints?.length
                                        ? { waypoints: [] }
                                        : { connector: "straight" }
                                    );
                                  }}
                                  className="w-full p-2 bg-surface-sunken hover:bg-surface border border-border-panel-divider text-content font-medium rounded text-xs flex items-center justify-center gap-2 transition-all"
                                >
                                  <Spline className="w-3.5 h-3.5" /> {t("flowchart.straightenLine")}
                                </button>
                                <button
                                  onClick={handlePutuskanGaris}
                                  className="w-full p-2 bg-danger/10 hover:bg-danger/15 border border-danger/30 text-danger-text font-medium rounded text-xs flex items-center justify-center gap-2 transition-all"
                                >
                                  <Trash2 className="w-3.5 h-3.5" /> {t("flowchart.disconnectFlow")}
                                </button>
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="text-center py-16 text-content-muted space-y-3">
                            <div className="w-10 h-10 bg-surface-sunken rounded-full flex items-center justify-center mx-auto text-content-subtle border border-border-panel-divider shadow-soft">
                              <MousePointer className="w-4 h-4 text-primary" />
                            </div>
                            <div className="text-[11px] font-medium text-content">
                              {t("flowchart.noComponentSelected")}
                            </div>
                            <p className="text-[11px] text-content-muted max-w-[190px] mx-auto leading-relaxed">
                              {t("flowchart.clickAShapeStickyNote")}
                            </p>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* DETAILED POPUP DIALOG: MULTI-FORMAT DIAGRAM IMPORT (Draw.io, Miro, JSON) */}
      <ImportDiagramModal
        isImportModalOpen={isImportModalOpen}
        setIsImportModalOpen={setIsImportModalOpen}
        importType={importType}
        setImportType={setImportType}
        parsedImportData={parsedImportData}
        setParsedImportData={setParsedImportData}
        parsedFilename={parsedFilename}
        setParsedFilename={setParsedFilename}
        batasImpor={batasImpor}
        dragOverImport={dragOverImport}
        setDragOverImport={setDragOverImport}
        handleProcessImportFile={handleProcessImportFile}
        handleApplyImportMerge={handleApplyImportMerge}
        handleApplyImportReplace={handleApplyImportReplace}
      />

      {/* #685 — editor draw.io patok, hanya untuk papan yang punya sumber. */}
      <DrawioEmbed
        isOpen={editorDrawioTerbuka && Boolean(sumberDrawioAktif)}
        xml={sumberDrawioAktif ?? ""}
        judul={currentFlowMetadata?.name ?? flowName}
        onSimpan={handleSimpanDrawio}
        onTutup={tutupEditorDrawio}
      />

      {screenSession &&
        selectedFlowId === screenSession.board &&
        selectedProject &&
        rightViewMode === "canvas" &&
        (!screenSession.edit || isWorkspaceEditable) && (
          <ScreenPrototype
            key={JSON.stringify([screenSession.board, screenSession.start, screenSession.edit])}
            project={selectedProject.id}
            nodes={nodes}
            edges={edges}
            start={screenSession.start}
            edit={screenSession.edit}
            onReport={(steps) => setPrototypeReport({ board: screenSession.board, steps })}
            onClose={() => {
              if (!screenSession.edit) setLaporanBuka(true);
              setScreenSession(null);
            }}
            onSave={(image) => {
              if (!isWorkspaceEditable) return;
              const next = nodes.map((node) =>
                node.id === screenSession.start ? { ...node, prototypeImage: image } : node
              );
              if (
                image &&
                new Blob([JSON.stringify({ nodes: next, edges, source: sumberDrawioAktif })]).size >
                  2_900_000
              ) {
                toast.error(t("flowchartPrototype.boardImageLimit"));
                return;
              }
              setNodes(next);
              recordHistory(next, edges);
              setScreenSession(null);
            }}
          />
        )}
      <FlowchartDocumentModal
        open={isModalOpen}
        modalMode={modalMode}
        onClose={() => setIsModalOpen(false)}
        onSubmit={handleModalSubmit}
        flowName={flowName}
        setFlowName={setFlowName}
        flowCategory={flowCategory}
        setFlowCategory={setFlowCategory}
        opsiKategoriDokumen={opsiKategoriDokumen}
        flowEpicId={flowEpicId}
        setFlowEpicId={setFlowEpicId}
        opsiTautanIsu={opsiTautanIsu}
        flowKonteks={flowKonteks}
        setFlowKonteks={setFlowKonteks}
      />

      {/* #642 — kedua menu konteks papan dulu dipasang POLOS. Prop `exit` di
          dalam komponen sudah ada sejak lama, tapi tanpa `AnimatePresence` tidak
          ada yang menahannya sepersekian detik: React melepas elemennya pada
          bingkai yang sama, jadi menu menutup seketika sementara membukanya
          tetap beranimasi. */}
      <AnimatePresence>
        {nodeContextMenu && (
          <NodeContextMenu
            key="menu-bentuk"
            x={nodeContextMenu.x}
            y={nodeContextMenu.y}
            nodeId={nodeContextMenu.nodeId}
            nodeColor={nodes.find((n) => n.id === nodeContextMenu.nodeId)?.color || "indigo"}
            onClose={() => setNodeContextMenu(null)}
            onImage={
              isWorkspaceEditable && selectedFlowId
                ? (start) => setScreenSession({ board: selectedFlowId, start, edit: true })
                : undefined
            }
            onDelete={handleContextMenuDeleteNode}
            onEditProperties={handleContextMenuEditProperties}
            onChangeColor={handleContextMenuChangeColor}
            onDuplicate={handleContextMenuDuplicate}
            onZOrder={ubahTataLayers}
            onCopy={(nodeId) =>
              salinSeleksi(
                copiedNodes.some((n) => n.id === nodeId)
                  ? copiedNodes
                  : nodes.filter((n) => n.id === nodeId)
              )
            }
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {edgeContextMenu && (
          <EdgeContextMenu
            key="menu-garis"
            x={edgeContextMenu.x}
            y={edgeContextMenu.y}
            onClose={() => setEdgeContextMenu(null)}
            onEditLabel={() => handleContextMenuEditEdge(edgeContextMenu.edgeId)}
            onStraighten={() => handleContextMenuStraightenEdge(edgeContextMenu.edgeId)}
            onDelete={() => handleHapusGaris(edgeContextMenu.edgeId)}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {canvasContextMenu && (
          <CanvasContextMenu
            key="menu-kanvas"
            x={canvasContextMenu.x}
            y={canvasContextMenu.y}
            onClose={() => setCanvasContextMenu(null)}
            onAddNode={(type, label, color) =>
              handleAddNewNodeAtPosition(
                type as any,
                label,
                color,
                canvasContextMenu.x,
                canvasContextMenu.y
              )
            }
            onZoomIn={() => geserZoomHalus(1.1)}
            onZoomOut={() => geserZoomHalus(1 / 1.1)}
            onResetZoom={fitPapanKeLayar}
            onUndo={handleUndoClick}
            onRedo={handleRedoClick}
            onClear={handleClearWhiteboard}
            onPaste={(klienX, klienY) => tempelSalinan(koordinatPapan(klienX, klienY))}
            bolehTempel
            canUndo={historyIndex > 0}
            canRedo={historyIndex < historyStack.length - 1}
          />
        )}
      </AnimatePresence>

      {/* Upload Document Modal */}
      {isUploadDocModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-overlay/60 backdrop-blur-xs p-4">
          <div className="bg-surface rounded-xl shadow-xl w-full max-w-lg overflow-hidden flex flex-col border border-border-panel-divider">
            <div className="px-5 py-4 border-b border-border-divider flex items-center justify-between bg-surface">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-md bg-primary-surface/10 text-primary flex items-center justify-center">
                  <FileText className="w-4 h-4" />
                </div>
                <h3 className="text-sm font-medium text-content">
                  {t("flowchart.tambahTautanDokumen")}
                </h3>
              </div>
              <button
                onClick={closeUploadDocumentModal}
                className="p-1 hover:bg-surface-muted rounded-md text-content-subtle hover:text-content-secondary transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 flex-1 overflow-y-auto space-y-4 text-xs">
              <div>
                <label className="block text-[11px] font-medium text-content-body mb-1.5">
                  {t("flowchart.documentName")}
                </label>
                <input
                  type="text"
                  value={uploadDocName}
                  onChange={(e) => setUploadDocName(e.target.value)}
                  placeholder={t("flowchart.documentNamePlaceholder")}
                  className="w-full px-3 py-2 bg-surface-sunken border border-border-panel-divider rounded-md text-xs focus:bg-surface focus:border-primary focus:ring-1 focus:ring-primary/20 outline-none transition-all placeholder:text-content-subtle text-content-strong font-medium"
                />
              </div>

              {/* #583 — tautan dokumen menggantikan unggah berkas. Berkas base64
                  dulu ikut tersimpan di payload papan, dan itu membuat satu
                  lampiran 5 MB menjadi ~6,7 MB teks di kolom canvasData. */}
              <div className="space-y-1.5">
                <label className="block text-[11px] font-medium text-content-body">
                  {t("flowchart.linkDokumen")} <span className="text-danger-text">*</span>
                </label>
                <div className="relative">
                  <LinkIcon className="w-3.5 h-3.5 text-content-subtle absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="url"
                    value={uploadDocLink}
                    onChange={(e) => setUploadDocLink(e.target.value)}
                    placeholder={t("flowchart.docLinkPlaceholder")}
                    className="w-full pl-9 pr-3 py-2 bg-surface-sunken border border-border-panel-divider rounded-md text-xs focus:bg-surface focus:border-primary focus:ring-1 focus:ring-primary/20 outline-none transition-all placeholder:text-content-subtle text-content-strong font-medium"
                  />
                </div>
                <p className="text-[10px] text-content-subtle leading-normal">
                  {t("flowchart.linkDokumenHint")}
                </p>
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-border-faint bg-surface-sunken/50 flex justify-end items-center gap-2">
              <button
                onClick={closeUploadDocumentModal}
                className="px-4 py-2 text-xs font-medium text-content-body hover:bg-surface-strong rounded-md transition-colors"
              >
                {t("flowchart.cancel")}
              </button>
              <button
                onClick={handleSaveDocument}
                disabled={!uploadDocName || !uploadDocLink}
                className="btn-primary px-4 py-2 active:bg-primary-active disabled:opacity-50 text-xs font-medium rounded-lg transition-all shadow-xs active:scale-95 cursor-pointer"
              >
                {t("flowchart.simpanTautan")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
