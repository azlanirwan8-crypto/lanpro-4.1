import { useTranslation } from "react-i18next";
import i18n from "../../i18n";
import React, { useState, useEffect, useId, useMemo, useRef, useLayoutEffect } from "react";
import { createPortal } from "react-dom";
import {
  ChevronDown,
  ChevronsUp,
  ChevronUp,
  Equal,
  ChevronDown as ChevronDownIcon,
  ChevronsDown,
  MinusCircle,
  Zap,
  CheckCircle2,
  CircleDot,
  Bug,
  Users,
  Search,
  FileText,
  Clock,
  User as UserIcon,
} from "lucide-react";
import { format } from "date-fns";
import { cn, ensureDate } from "../../lib/utils";
import { MasterData, UserProfile } from "../../types";
import {
  cariMaster,
  gayaLabel,
  warnaDariMaster,
  warnaLabel,
  warnaSah,
  WARNA_NETRAL,
} from "../../lib/warnaLabel";
import { useAppStore } from "../../store/useAppStore";
import { RenderIcon } from "../RenderIcon";

import { UserAvatar, AvatarKosong } from "./UserAvatar";
export { UserAvatar };

export const UserBadge = ({
  uid,
  members,
  onClick,
  className,
}: {
  uid: string;
  members: UserProfile[];
  onClick?: () => void;
  className?: string;
}) => {
  const member = members.find((m) => m.uid === uid);
  return (
    <div
      onClick={onClick}
      className={cn(
        "flex items-center gap-2 pr-3 pl-1 py-1 rounded-full bg-surface-muted/50 hover:bg-surface-strong/50 transition-all cursor-pointer border border-transparent hover:border-border-panel-divider group",
        className
      )}
    >
      <UserAvatar uid={uid} members={members} size="sm" />
      <span className="text-xs font-normal text-content-body group-hover:text-content truncate">
        {member?.displayName || member?.email?.split("@")[0] || "Unknown"}
      </span>
    </div>
  );
};

export const PriorityIcon = ({
  priority,
  className,
  masterData,
}: {
  priority: string;
  className?: string;
  masterData?: MasterData[];
}) => {
  const p = cariMaster(masterData, "priority", priority);
  const iconProps = { className: cn("w-4 h-4", className) };
  /** #564 — bentuknya menyampaikan tingkatan, warnanya tidak lagi sendiri-sendiri. */
  const hex = warnaLabel({
    kelompok: "priority",
    label: p?.label ?? priority,
    kode: p?.code,
    warnaMaster: p?.color,
  });

  if (p?.icon) {
    return <RenderIcon iconName={p.icon} className={iconProps.className} style={{ color: hex }} />;
  }

  const pLowerCase = priority?.toLowerCase() || "";
  if (pLowerCase.includes("blocker") || pLowerCase.includes("highest"))
    return <ChevronsUp {...iconProps} style={{ color: hex }} />;
  if (pLowerCase.includes("critical") || pLowerCase.includes("high"))
    return <ChevronUp {...iconProps} style={{ color: hex }} />;
  if (pLowerCase.includes("major") || pLowerCase.includes("medium"))
    return <Equal {...iconProps} style={{ color: hex }} />;
  if (pLowerCase.includes("minor") || pLowerCase.includes("low"))
    return <ChevronDownIcon {...iconProps} style={{ color: hex }} />;
  if (pLowerCase.includes("lowest")) return <ChevronsDown {...iconProps} style={{ color: hex }} />;
  if (pLowerCase.includes("hold")) return <MinusCircle {...iconProps} style={{ color: hex }} />;

  return <Equal {...iconProps} style={{ color: hex }} />;
};

export const TypeIcon = ({
  type,
  className,
  masterData,
  warna,
}: {
  type: string;
  className?: string;
  masterData?: MasterData[];
  /** Hex penimpa untuk baris yang warnanya milik medan lain (mis. kepala epik ikut priority). */
  warna?: string;
}) => {
  const t = cariMaster(masterData, "issue_type", type);
  const iconProps = { className: cn("w-4 h-4", className) };
  /** #564 — satu hex untuk ikon DAN chip jenis; tidak ada lagi ungu lokal. */
  const hex = warnaSah(warna)
    ? warna.trim()
    : warnaLabel({
        kelompok: "issue_type",
        label: t?.label ?? type,
        kode: t?.code,
        warnaMaster: t?.color,
      });

  if (t?.icon) {
    return <RenderIcon iconName={t.icon} className={iconProps.className} style={{ color: hex }} />;
  }

  const tLowerCase = type?.toLowerCase() || "";
  const Ikon =
    tLowerCase === "epic"
      ? Zap
      : tLowerCase === "task"
        ? CheckCircle2
        : tLowerCase === "subtask"
          ? CircleDot
          : tLowerCase === "bug"
            ? Bug
            : tLowerCase === "meeting"
              ? Users
              : tLowerCase === "document"
                ? FileText
                : CircleDot;
  return <Ikon {...iconProps} style={{ color: hex }} />;
};

/**
 * #564 — geometri chip label. Warnanya milik `.label-chip` (src/index.css),
 * yang menurunkannya dari `--lbr`; di sini hanya bentuknya. Terpisah supaya
 * ritme radius/padding tetap jadi keputusan pemanggilnya.
 *
 * #779 memecnya jadi dua: `CHIP_TINGGI` adalah ritme VERTIKAL yang harus sama
 * supaya chip yang berdiri sebaris tidak bertautan, sedangkan padding
 * horizontal boleh beda — `px-1.5` pada chip tanggal terukur 4,8 px lebih hemat
 * dan kartu pohon yang sempit (anak pohon kehilangan 8 px per kedalaman) tidak
 * lagi meluber melewati garis kanannya sendiri.
 */
const CHIP_TINGGI = "py-0.5 border rounded-md font-normal text-[10px]";
const CHIP_DASAR = `px-2 ${CHIP_TINGGI}`;
const CHIP_KECIL = `${CHIP_DASAR} tracking-tight uppercase`;

/**
 * #782 — kerangka KONTROL netral untuk `StyledDropdown`.
 *
 * Sebelum ini trigger dropdown memakai `CHIP_KECIL` + `.label-chip`, jadi field
 * yang nilainya punya warna MasterData (status, prioritas) dicat penuh: latar
 * 13 %, garis 34 %, teks ter-mix. Di panel detail akibatnya `LIFECYCLE STATUS`
 * dan `PRIORITY` berdiri sebagai blok biru/kuning selebar panel sementara
 * `ASSIGNEE` dan `POINTS` di sebelahnya tetap putih. Pemilik proyek, 18 Okt:
 * "kasar dan berat serta seperti memaksakan keadaan". Kontrol form sekarang
 * selalu netral — yang membawa warna hanyalah titik/ikon di kiri nilainya, yang
 * memang sudah ada sejak lama.
 *
 * Catatan teknis yang membuat ini wajib: `.label-chip` TIDAK berada di `@layer`
 * (src/index.css), jadi ia mengalahkan `bg-surface` milik caller apa pun urutan
 * kelasnya — kelas warna memang tidak seharusnya menempel pada kontrol.
 */
/* #817 — ukuran teks px absolut: `text-xs` adalah `0.75rem` dan akar `html`
 * 13 px membuatnya 9,75 px, bukan 12 px seperti niat skala dasar. */
const KONTROL_NETRAL =
  "px-2 py-1 bg-surface border border-border-panel-divider rounded-md text-[12px] font-normal text-content-body";
const KONTROL_KECIL =
  "px-2 py-0.5 bg-surface border border-border-panel-divider rounded-md text-[10px] font-normal uppercase tracking-tight text-content-body";
const KONTROL_BENING =
  "px-1.5 py-0.5 bg-surface border border-transparent hover:border-border-panel-divider rounded text-[12px] font-normal";
/* #814 — versi borderless-until-hover untuk baris tabel isu: bingkai hanya
 * muncul saat hover, ritmenya sama dengan `KONTROL_BENING`; yang berbeda hanya
 * huruf kapital 10 px milik status/prioritas (#782). */
const KONTROL_KECIL_BENING =
  "px-1.5 py-0.5 bg-surface border border-transparent hover:border-border-panel-divider rounded text-[10px] font-normal uppercase tracking-tight text-content-body";
const CHIP_BIASA = "px-1.5 py-0.5 border rounded font-normal text-xs tracking-tight";

/** Warna chip selalu milik baris MasterData - satu komponen supaya panel tidak bisa menulis chip-nya sendiri lagi (#590). */
export const LabelChip = ({
  kelompok,
  nilai,
  masterData,
  kosong,
  ikon,
  className,
  isi,
}: {
  /** `type` baris MasterData, mis. "jenis_dokumen" | "category" | "qa_status". */
  kelompok: string;
  nilai?: string | null;
  masterData?: MasterData[];
  kosong?: string;
  /** Ikut tampilkan ikon yang dipilih di Master Data untuk label ini. */
  ikon?: boolean;
  className?: string;
  /**
   * #798 — APA YANG DIBACA boleh berbeda dari APA YANG MENENTUKAN WARNA.
   *
   * Sampai sini chip selalu menampilkan label dari nilai yang ia warnai, jadi
   * satu-satunya cara mewarnai judul isu dengan prioritasnya adalah menulis chip
   * sendiri — persis yang dilarang #590, dan sudah dua kali terjadi
   * (`KanbanCard.tsx:205-223`, `FlowchartNode.tsx:639`). Dengan prop ini warna
   * TETAP milik `warnaDariMaster(kelompok, nilai)` dan hanya isinya yang milik
   * pemanggil.
   *
   * Bentuknya ikut berpindah ke `CHIP_DASAR`, bukan `CHIP_KECIL`: `uppercase
   * tracking-tight` ada supaya kata "BLOCKER" terbaca sebagai lencana, dan
   * menerapkannya pada kalimat judul isu menghasilkan teks yang berteriak.
   * Ritme VERTIKAL-nya tetap sama karena keduanya dibangun dari `CHIP_TINGGI`.
   */
  isi?: React.ReactNode;
}) => {
  const dariStore = useAppStore((s) => s.masterData);
  const daftar = masterData ?? dariStore ?? [];
  const baris = cariMaster(daftar, kelompok, nilai);
  const teks = baris?.label ?? nilai ?? "";
  const hex = warnaDariMaster(daftar, kelompok, nilai);

  if (!isi && !teks) {
    return kosong ? <span className="text-content-subtle text-[10px]">{kosong}</span> : null;
  }

  return (
    <span
      className={cn(
        isi ? CHIP_DASAR : CHIP_KECIL,
        "label-chip inline-flex items-center gap-1.5",
        className
      )}
      style={gayaLabel(hex)}
    >
      {isi ?? (
        <>
          {ikon && baris?.icon ? (
            <RenderIcon iconName={baris.icon} className="w-3 h-3 shrink-0" style={{ color: hex }} />
          ) : null}
          {teks}
        </>
      )}
    </span>
  );
};

/**
 * #779 — chip TENGGAT satu ritme dengan chip label.
 *
 * `LabelChip` sudah dijaga #564/#590, tetapi chip tanggal ditulis ulang per layar:
 * di pohon perencanaan ia `rounded-md px-1.5` dengan `text-[11px]`, jadi
 * berdiri di baris yang sama sebelah chip `px-2 text-[10px]` dan tingginya beda
 * beberapa pixel. Pemilik proyek menunjuknya pada 17 Okt: "button nya masih belum
 * standar". Ritme VERTIKAL-nya sekarang diambil dari `CHIP_TINGGI` yang sama — itu
 * yang membuat dua chip sebaris tidak bertautan — sementara padding horizontalnya
 * tetap `px-1.5`: melebarkannya ke `px-2` membuat baris chip meluber keluar kartu
 * sempit, dan pemilik proyek menunjuknya sehari kemudian ("kok tabrakan nih").
 * Yang tetap milik chip ini hanya warnanya — tenggat lewat memakai `danger`.
 */
export const ChipTanggal = ({
  tanggal,
  className,
}: {
  tanggal?: string | Date | null;
  className?: string;
}) => {
  if (!tanggal) return null;
  const lewat = ensureDate(tanggal) < new Date(new Date().setHours(0, 0, 0, 0));
  return (
    <span
      className={cn(
        "px-1.5",
        CHIP_TINGGI,
        "inline-flex items-center gap-1",
        lewat
          ? "bg-danger/10 text-danger-text border-danger/30"
          : "bg-surface-sunken text-content-muted border-border-panel-divider/60",
        className
      )}
    >
      <Clock className="w-3 h-3 shrink-0" aria-hidden />
      {format(ensureDate(tanggal), "MMM d")}
    </span>
  );
};

/**
 * Hex sebuah chip dari nilai terpilih. Warna master data menang; tanpa itu
 * tabel baku; tanpa keduanya netral — dan pemanggil boleh memilih tetap abu
 * daripada menyamar berwarna (`berwarna`).
 */
const hexChip = (
  kelompok: string | undefined,
  baris: MasterData | undefined,
  opsi: { label?: string; color?: string } | undefined,
  nilai: string
) =>
  warnaLabel({
    kelompok: kelompok || "",
    label: baris?.label ?? opsi?.label ?? nilai,
    kode: baris?.code,
    warnaMaster: baris?.color ?? opsi?.color,
  });
/**
 * #727 — di atas ambang ini sebuah dropdown mendapat kotak cari sendiri di
 * kepala panelnya. Angka ini bukan selera: daftar 3-5 opsi (status, prioritas,
 * jenis) lebih cepat dipindai mata daripada diketik, dan kedua test penjaga
 * dropdown (#594, #268b) memakai fixture 3 opsi — jadi ambang apa pun di atas
 * 3 menjaga mereka tetap di jalur lama TANPA diubah. Daftar yang hari ini
 * melewati ambang: semua-isu, anggota, bentuk flowchart (27), label, sprint.
 */
const AMBANG_CARI = 8;

/** Huruf kecil tanpa spasi/hubung/underscore — "sub bug" menemukan "Sub Bug". */
const kunciCari = (s: string) => s.toLowerCase().replace(/[\s_-]+/g, "");

export const StyledDropdown = ({
  value,
  onChange,
  options,
  type,
  masterData,
  className,
  buttonClassName,
  disabled,
  members = [],
  customButton,
  cari,
  polos,
  tampilanForm,
  alignEnd = false,
  ariaLabel,
  displayLabel,
  buttonContent,
  menuMinWidth = 160,
}: {
  value: string;
  onChange: (val: string) => void;
  options: { id: string; label: string; color?: string; icon?: string; teksCari?: string }[];
  type?: string;
  masterData?: MasterData[];
  className?: string;
  buttonClassName?: string;
  disabled?: boolean;
  members?: UserProfile[];
  customButton?: (selected: any) => React.ReactNode;
  /**
   * Penimpa ambang #727: `true` memaksa kotak cari hidup walau daftar pendek,
   * `false` mematikannya walau daftar panjang (pemilih bentuk flowchart punya
   * kotak cari sendiri di kanvasnya). Tanpa prop ini, cari menyala sendiri
   * bila opsi melewati `AMBANG_CARI`.
   */
  cari?: boolean;
  /**
   * #814 — pemicu tanpa bingkai sampai disentuh kursor, dipakai baris tabel
   * isu. Ukuran huruf tetap mengikuti jenis kontrolnya (status/prioritas 10 px
   * uppercase, sisanya 12 px); yang dicabut hanya bingkainya.
   */
  polos?: boolean;
  /** Form menyediakan sendiri kelas kontrol melalui buttonClassName. */
  tampilanForm?: boolean;
  alignEnd?: boolean;
  ariaLabel?: string;
  displayLabel?: string;
  buttonContent?: React.ReactNode;
  menuMinWidth?: number;
}) => {
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const buttonRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [aktif, setAktif] = useState(0);
  const dariPapanKetik = useRef(false);
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const [dropdownPos, setDropdownPos] = useState<{
    top?: number;
    bottom?: number;
    left: number;
    width: number;
    placement: "bottom" | "top";
  }>({ left: 0, width: 0, placement: "bottom" });

  // De-duplicate options to prevent duplicate key errors
  const safeOptions = Array.from(new Map((options || []).map((o) => [o.id, o])).values());
  const selected = safeOptions.find((o) => o.id === value);

  /**
   * #727 — kotak cari menyaring DAFTAR TAMPIL, bukan daftar sumbernya.
   * `safeOptions` tetap menjadi kebenaran untuk nilai terpilih dan chip
   * pemicu; yang berubah hanya apa yang kelihatan di panel, supaya pilihan
   * yang sedang terpakai tidak pernah "hilang" hanya karena tidak cocok
   * dengan kata yang diketik.
   */
  const [kataCari, setKataCari] = useState("");
  const pakaiCari = cari ?? safeOptions.length > AMBANG_CARI;
  const daftarTampil = useMemo(() => {
    const kata = kunciCari(kataCari.trim());
    if (!pakaiCari || !kata) return safeOptions;
    // #796 — `teksCari` memisahkan APA YANG DICARI dari APA YANG DIBACA.
    // Pemilih Linked Issue menampilkan judul saja (permintaan pemilik proyek)
    // tetapi tetap harus menemukan tugas lewat kuncinya, perilaku yang sengaja
    // dipertahankan #727. Tanpa field ini, memendekkan label otomatis membunuh
    // pencarian kunci — dan tidak ada test yang menyadarinya.
    return safeOptions.filter((o) => kunciCari(o.teksCari ?? o.label).includes(kata));
  }, [pakaiCari, kataCari, safeOptions]);
  const idDaftar = `dd-${uid}`;
  const idOpsi = (i: number) => `${idDaftar}-${i}`;

  /**
   * Papan ketik penuh (#594) lewat FOKUS NYATA ke opsi, bukan
   * `aria-activedescendant`.
   *
   * `role="combobox"` + activedescendant sempat dicoba dan menghemat nol baris,
   * tapi menghapus NAMA aksesibel pemicunya: nama sebuah <button> datang dari
   * isinya, dan role combobox tidak mengambil nama dari konten — tes #268b
   * langsung melaporkan `Name ""`. Dengan memindahkan fokus ke tombol opsi,
   * semua itu tetap bawaan peramban: panah memindah fokus, Enter/Space ya klik
   * tombolnya, dan pembaca layar menyebutkan opsi yang sedang disorot.
   */
  const geserFokusOpsi = (i: number) => {
    const akhir = daftarTampil.length - 1;
    const target = Math.min(Math.max(i, 0), akhir);
    setAktif(target);
    dariPapanKetik.current = true;
    const el = document.getElementById(idOpsi(target));
    if (el && typeof el.focus === "function") el.focus();
  };
  const tutupKembaliKePemicu = () => {
    setIsOpen(false);
    if (dariPapanKetik.current && buttonRef.current) {
      const b = buttonRef.current as unknown as HTMLElement;
      if (typeof b.focus === "function") b.focus();
    }
  };
  const tombolPapanKetik = (e: React.KeyboardEvent) => {
    if (disabled) return;
    const k = e.key;
    if (k === "ArrowDown" || k === "ArrowUp" || k === "Home" || k === "End") {
      e.preventDefault();
      dariPapanKetik.current = true;
      const terpilih = daftarTampil.findIndex((o) => o.id === value);
      if (!isOpen) {
        /* Konvensi daftar pilihan: panah bawah membuka di nilai yang terpilih
           (atau baris pertama), panah ATAS membuka di baris terakhir. */
        setKataCari("");
        setAktif(k === "ArrowUp" ? daftarTampil.length - 1 : terpilih < 0 ? 0 : terpilih);
        setIsOpen(true);
        return;
      }
      geserFokusOpsi(
        k === "Home"
          ? 0
          : k === "End"
            ? daftarTampil.length - 1
            : k === "ArrowDown"
              ? aktif + 1
              : aktif - 1
      );
      return;
    }
    if (k === "Escape" && isOpen) {
      e.preventDefault();
      tutupKembaliKePemicu();
    }
  };

  /**
   * `useLayoutEffect`, BUKAN `useEffect` (#294).
   *
   * Posisi panel diukur dari `getBoundingClientRect()` pemicunya, jadi ia baru
   * bisa dihitung sesudah panel ada di DOM. Dengan `useEffect`, pengukuran itu
   * berjalan SESUDAH browser melukis — dan karena nilai awal state-nya
   * `left: 0` tanpa `top`, bingkai pertama benar-benar tergambar di sudut
   * kiri-atas layar sebelum melompat ke tempatnya. Digabung animasi masuk,
   * gerakannya terbaca sebagai panel yang meluncur dari sudut.
   *
   * `useLayoutEffect` berjalan sesudah DOM berubah tapi SEBELUM paint, jadi
   * bingkai salah posisi itu tidak pernah sampai ke mata.
   */
  useLayoutEffect(() => {
    if (isOpen && buttonRef.current) {
      const rect = buttonRef.current.getBoundingClientRect();
      const viewportHeight = window.innerHeight;
      const dropdownHeight = Math.min(safeOptions.length * 36 + 20, 300);
      const spaceBelow = viewportHeight - rect.bottom;
      const width = Math.max(rect.width, Math.min(menuMinWidth, window.innerWidth * 0.92));
      const left = alignEnd ? Math.max(0, rect.right - width) : rect.left;

      if (spaceBelow < dropdownHeight && rect.top > dropdownHeight) {
        setDropdownPos({
          bottom: viewportHeight - rect.top + 4,
          left,
          width,
          placement: "top",
        });
      } else {
        setDropdownPos({
          top: rect.bottom + 4,
          left,
          width,
          placement: "bottom",
        });
      }
    }
  }, [isOpen, safeOptions.length, alignEnd, menuMinWidth]);

  /**
   * #815 — daftar ditutup oleh `pointerdown` di dokumen, bukan oleh lapisan
   * `fixed inset-0`. Lapisan itu memang menutup daftar, tapi ia juga MENELAN
   * klik pertama ke header, notifikasi, atau tombol lain: pengguna harus
   * mengklik dua kali. Pendengar ini tidak menahan apa pun — ia hanya menutup,
   * lalu klik yang sama diteruskan ke sasarannya.
   *
   * Fase CAPTURE dipakai supaya daftar sudah tertutup sebelum handler klik
   * sasaran berjalan. Pemicu dikecualikan karena kliknya sendiri yang menutup;
   * bila di sini ikut ditutup, `onClick` pemicu akan membukanya lagi.
   */
  useEffect(() => {
    if (!isOpen) return;
    const tutupDiLuar = (e: PointerEvent) => {
      const sasaran = e.target as Node | null;
      if (!sasaran) return;
      if (buttonRef.current?.contains(sasaran)) return;
      if (panelRef.current?.contains(sasaran)) return;
      setIsOpen(false);
    };
    document.addEventListener("pointerdown", tutupDiLuar, true);
    return () => document.removeEventListener("pointerdown", tutupDiLuar, true);
  }, [isOpen]);

  /**
   * Sorotan papan ketik ikut menggulir (#594). Daftarnya bisa 27 baris di dalam
   * panel 300px, jadi tanpa ini opsi yang sedang dipilih dengan panah berada di
   * luar pandangan dan pengguna menebak-nebak. jsdom tidak punya scrollIntoView,
   * jadi metodenya diperiksa dulu.
   */
  useEffect(() => {
    if (!isOpen || !dariPapanKetik.current) return;
    const el = document.getElementById(idOpsi(aktif));
    if (!el) return;
    if (typeof el.focus === "function") el.focus();
    if (typeof el.scrollIntoView === "function") el.scrollIntoView({ block: "nearest" });
  }, [aktif, isOpen]);

  const isStatus = type === "status";
  const isPriority = type === "priority";

  const baris = cariMaster(masterData, type || "", selected?.label || value);
  const hex = hexChip(type, baris, selected, value);
  /** Pemilih anggota/kosong tetap abu: labelnya memang tidak punya warna. */
  const berwarna = isStatus || isPriority || hex !== WARNA_NETRAL;
  /* #814 — `polos` memaksa borderless-until-hover; tanpa itu keluarga kontrol
     lama (#782) tetap berlaku. */
  const kulit = polos
    ? isStatus || isPriority
      ? KONTROL_KECIL_BENING
      : KONTROL_BENING
    : isStatus || isPriority
      ? KONTROL_KECIL
      : berwarna
        ? KONTROL_NETRAL
        : KONTROL_BENING;

  return (
    <div className={cn("relative", className)}>
      {customButton ? (
        <div
          ref={buttonRef}
          onClick={(e) => {
            e.stopPropagation();
            if (disabled) return;
            setKataCari("");
            setIsOpen(!isOpen);
          }}
          className="cursor-pointer"
        >
          {customButton(selected)}
        </div>
      ) : (
        <button
          type="button"
          ref={buttonRef as any}
          aria-expanded={isOpen}
          aria-label={ariaLabel}
          aria-haspopup="listbox"
          onClick={(e) => {
            e.stopPropagation();
            if (disabled) return;
            /* e.detail === 0 artinya klik ini hasil Enter/Space pada tombol. */
            dariPapanKetik.current = e.detail === 0;
            const bukaSekarang = !isOpen;
            setKataCari("");
            if (bukaSekarang) {
              const terpilih = safeOptions.findIndex((o) => o.id === value);
              setAktif(terpilih < 0 ? 0 : terpilih);
            }
            setIsOpen(bukaSekarang);
          }}
          onKeyDown={tombolPapanKetik}
          disabled={disabled}
          /* Pemicu boleh tetap memotong kalau wadangnya sempit (itu keputusan
             tata letak pemanggil), tapi nilai utuhnya harus tinggal satu
             kibasan kursor — dan muncul penuh begitu daftarnya dibuka. */
          title={displayLabel || selected?.label || value || undefined}
          className={cn(
            "flex items-center gap-1.5 group/dd transition-all cursor-pointer focus:ring-1 focus:ring-primary/20",
            buttonContent ? "justify-center" : "w-full justify-between",
            !tampilanForm && kulit,
            disabled && "opacity-50 cursor-not-allowed",
            buttonClassName
          )}
        >
          {buttonContent ?? (
            <>
              <div className="flex items-center gap-1.5 overflow-hidden">
                {type === "member" &&
                selected?.id &&
                selected.id !== "Unassigned" &&
                selected.id !== "System" ? (
                  <UserAvatar
                    uid={selected.id}
                    members={members}
                    className="w-4 h-4 flex-shrink-0"
                  />
                ) : type === "member" && (!selected?.id || selected.id === "Unassigned") ? (
                  <AvatarKosong className="w-4 h-4" />
                ) : isStatus ? (
                  selected?.icon ? (
                    <RenderIcon
                      iconName={selected.icon}
                      className="w-3.5 h-3.5 flex-shrink-0"
                      style={{ color: hex }}
                    />
                  ) : (
                    <div
                      className="w-2 h-2 rounded-full shrink-0 shadow-inner border border-border-panel-divider"
                      style={{ backgroundColor: hex }}
                    />
                  )
                ) : isPriority ? (
                  <PriorityIcon
                    priority={selected?.label || value}
                    className="w-3.5 h-3.5 flex-shrink-0"
                    masterData={masterData}
                  />
                ) : selected?.icon ? (
                  <RenderIcon
                    iconName={selected.icon}
                    className="w-3.5 h-3.5 flex-shrink-0"
                    style={{ color: selected.color || hex }}
                  />
                ) : berwarna ? (
                  /* #782 — nilai yang warnanya tidak punya ikon tetap membawa titiknya.
                 Tanpa ini, mencabut cat dari kontrol akan MENGHILANGKAN warna untuk
                 jenis seperti `issue_type`, padahal #564 menuntut warna itu terlihat. */
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: hex }}
                    aria-hidden
                  />
                ) : null}
                <span
                  className={cn(
                    "capitalize tracking-tight truncate",
                    !selected?.label && !value
                      ? "text-content-subtle font-normal opacity-80 text-[12px]"
                      : isStatus
                        ? "font-normal text-[10px] text-inherit tracking-tight uppercase"
                        : isPriority
                          ? "font-normal text-[10px] text-inherit tracking-tight uppercase"
                          : "font-normal text-[12px] text-content-body"
                  )}
                >
                  {displayLabel || selected?.label || value || "Select..."}
                </span>
              </div>
              {!disabled && (
                <ChevronDown className="w-3 h-3 text-content-subtle group-hover/dd:text-content-muted flex-shrink-0" />
              )}
            </>
          )}
        </button>
      )}
      {isOpen &&
        createPortal(
          <div
            ref={panelRef}
            style={{
              position: "fixed",
              top: dropdownPos.placement === "bottom" ? dropdownPos.top : undefined,
              bottom: dropdownPos.placement === "top" ? dropdownPos.bottom : undefined,
              left: dropdownPos.left,
              /*
                  #601 — daftar pernah selebar pemicunya SAJA, jadi nama panjang
                  terpotong dua kali: di pemicu dan di dalam daftar yang terbuka
                  (padahal di situlah pengguna sedang memilih namanya). Sekarang
                  daftar boleh melebar mengikuti isinya sampai batas layar; yang
                  tetap adalah sisi kirinya, supaya tidak melompat dari pemicunya.
                */
              minWidth: dropdownPos.width,
              width: alignEnd ? dropdownPos.width : "max-content",
              maxWidth: "min(28rem, 92vw)",
              zIndex: 10000,
            }}
            className="bg-surface rounded-xl shadow-[0_20px_50px_rgba(0,0,0,0.2)] border border-border-panel-divider overflow-hidden ring-1 ring-border-faint flex flex-col max-h-[300px] animate-dropdown"
          >
            {/*
                `min-h-0` wajib (#294). Induknya `flex flex-col max-h-[300px]`
                dengan `overflow-hidden`, dan anak flex punya `min-height: auto`
                bawaan — tanpa `min-h-0` ia MENOLAK menyusut di bawah tinggi
                isinya, sehingga daftar yang lebih panjang dari 300px terpotong
                induknya DAN tidak bisa digulir sama sekali. Paling terasa di
                pemilih bentuk flowchart yang punya 27 opsi (~810px).
              */}
            {/*
                #727 — kotak cari duduk sebagai anak flex PERTAMA panel, jadi
                daftar di bawahnya (yang `min-h-0`, #294) menyusut sendiri dan
                tidak ada pekerjaan posisi baru. `autoFocus` hanya hidup bila
                `pakaiCari`, jadi daftar pendek tetap membuka persis seperti
                sebelum item ini — fokus tidak dicuri dari pemicunya.
              */}
            {pakaiCari && (
              <div className="relative shrink-0 border-b border-border-faint">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-content-subtle pointer-events-none" />
                <input
                  type="text"
                  autoFocus
                  value={kataCari}
                  aria-label={t("ui.searchOptions")}
                  placeholder={t("ui.searchOptions")}
                  onChange={(e) => {
                    setKataCari(e.target.value);
                    setAktif(0);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "ArrowDown") {
                      e.preventDefault();
                      geserFokusOpsi(0);
                    } else if (e.key === "Escape") {
                      e.preventDefault();
                      tutupKembaliKePemicu();
                    }
                  }}
                  className="w-full h-9 pl-8 pr-2.5 bg-surface text-[12px] font-normal text-content-body placeholder:text-content-subtle focus:outline-none"
                />
              </div>
            )}
            <div
              id={idDaftar}
              role="listbox"
              className="min-h-0 overflow-y-auto p-1.5 custom-scrollbar"
            >
              {daftarTampil.map((opt, optIdx) => {
                const isActive = opt.id === value;
                const adalahAktif = optIdx === aktif;
                /** Titik/ikon daftar ikut warna label yang sama dengan chipnya. */
                const hexOpt = warnaLabel({
                  kelompok: type || "",
                  label: opt.label,
                  warnaMaster: opt.color,
                });
                return (
                  <button
                    type="button"
                    role="option"
                    aria-selected={isActive}
                    id={idOpsi(optIdx)}
                    data-aktif={adalahAktif ? "" : undefined}
                    key={opt.id ? `opt-${opt.id}-${optIdx}` : `opt-idx-${optIdx}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      dariPapanKetik.current = e.detail === 0;
                      const sebelum = document.activeElement;
                      onChange(opt.id);
                      setIsOpen(false);
                      /* Fokus dikembalikan ke pemicu HANYA bila tidak ada yang
                           memindahkannya: pemanggil seperti baris buat-cepat isu
                           (#592) sengaja mengembalikannya ke kolom judul supaya
                           Enter berikutnya hidup. */
                      if (
                        dariPapanKetik.current &&
                        document.activeElement === sebelum &&
                        buttonRef.current
                      ) {
                        const b = buttonRef.current as unknown as HTMLElement;
                        if (typeof b.focus === "function") b.focus();
                      }
                    }}
                    onKeyDown={(e) => {
                      const k = e.key;
                      if (k === "ArrowDown" || k === "ArrowUp" || k === "Home" || k === "End") {
                        e.preventDefault();
                        geserFokusOpsi(
                          k === "Home"
                            ? 0
                            : k === "End"
                              ? daftarTampil.length - 1
                              : k === "ArrowDown"
                                ? optIdx + 1
                                : optIdx - 1
                        );
                        return;
                      }
                      if (k === "Escape") {
                        e.preventDefault();
                        tutupKembaliKePemicu();
                      }
                    }}
                    className={cn(
                      "w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md transition-all text-left group/opt",
                      isActive
                        ? "bg-primary/10 text-primary"
                        : adalahAktif
                          ? "bg-surface-strong text-content-strong"
                          : "hover:bg-surface-sunken text-content-secondary"
                    )}
                  >
                    <div className="flex items-center gap-2 whitespace-nowrap">
                      {type === "member" &&
                      opt.id &&
                      opt.id !== "Unassigned" &&
                      opt.id !== "System" ? (
                        <UserAvatar
                          uid={opt.id}
                          members={members}
                          className="w-5 h-5 flex-shrink-0"
                        />
                      ) : type === "member" && (!opt.id || opt.id === "Unassigned") ? (
                        <div className="w-5 h-5 rounded-full bg-surface-muted border border-border-panel-divider border-dashed flex items-center justify-center flex-shrink-0">
                          <span className="text-[10px] text-content-subtle font-normal">?</span>
                        </div>
                      ) : isStatus ? (
                        opt.icon ? (
                          <RenderIcon
                            iconName={opt.icon}
                            className="w-4 h-4 flex-shrink-0"
                            style={{ color: hexOpt }}
                          />
                        ) : (
                          <div
                            className="w-2.5 h-2.5 rounded-full shrink-0 shadow-inner border border-border-faint"
                            style={{ backgroundColor: hexOpt }}
                          />
                        )
                      ) : isPriority ? (
                        <PriorityIcon
                          priority={opt.label}
                          className="w-4 h-4 flex-shrink-0"
                          masterData={masterData}
                        />
                      ) : opt.icon ? (
                        <RenderIcon
                          iconName={opt.icon}
                          className="w-4 h-4 flex-shrink-0"
                          style={{ color: opt.color || hexOpt }}
                        />
                      ) : null}
                      <span className="text-[12px] font-normal whitespace-nowrap text-content-body tracking-tight">
                        {opt.label}
                      </span>
                    </div>
                    {isActive && <div className="w-1.5 h-1.5 rounded-full bg-primary/100" />}
                  </button>
                );
              })}
              {safeOptions.length === 0 && (
                <div className="p-4 text-center text-[12px] text-content-subtle italic font-normal">
                  {t("ui.noOptions")}
                </div>
              )}
              {safeOptions.length > 0 && daftarTampil.length === 0 && (
                <div className="p-4 text-center text-[12px] text-content-subtle italic font-normal">
                  {t("ui.noMatchFound")}
                </div>
              )}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};

export const UncontrolledInput = ({
  initialValue,
  onSave,
  placeholder,
  className,
  disabled,
  type = "text",
  ...rest
}: any) => {
  const [val, setVal] = React.useState(initialValue || "");
  const [isFocused, setIsFocused] = React.useState(false);
  React.useEffect(() => {
    if (!isFocused) setVal(initialValue || "");
  }, [initialValue, isFocused]);
  return (
    <input
      type={type}
      className={className}
      placeholder={placeholder}
      value={val}
      onChange={(e) => setVal(e.target.value)}
      onFocus={() => setIsFocused(true)}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
      }}
      onBlur={() => {
        setIsFocused(false);
        if (val !== initialValue) onSave(val);
      }}
      disabled={disabled}
      {...rest}
    />
  );
};
