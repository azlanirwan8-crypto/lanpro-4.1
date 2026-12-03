/**
 * Koleksi bentuk diagram: tombol pemicu di toolbar dan panel yang muncul.
 *
 * #321 — chrome Miro-like: trigger icon-only; desktop panel lebih sempit;
 * mobile = lembar full-width (bukan left-14 w-80).
 */
import { useTranslation } from "react-i18next";
import React from "react";
import { Layers, ChevronDown, X, Search } from "lucide-react";
import { toast } from "sonner";
import { cn } from "../../../lib/utils";
import { DIAGRAM_SHAPE_GROUPS, MIME_BENTUK_PALET } from "../constants";
import { renderMiniPreviewIcon } from "../lib/shapes";
import { KUNCI_PRESET, URUT_PRESET, grupBoleh, type PresetPalet } from "../lib/presetPalet";
import type { FlowNode } from "../types";

/** Grup yang boleh memakai tanda "FREE" — judul aslinya panjang, jadi
 *  perbandingan lama ("AWS", "UML") tidak pernah cocok. */
const GRUP_BERBADGE = ["My Shapes", "AWS Active Cloud", "UML Modeling"];

interface ShapePaletteProps {
  isShapeDropdownOpen: boolean;
  setIsShapeDropdownOpen: (value: boolean) => void;
  /** Warna yang dipakai untuk setiap bentuk baru yang ditambahkan. */
  selectedAddColor: string;
  setSelectedAddColor: (value: string) => void;
  /** Kata kunci penyaring bentuk. Saat terisi, semua grup dipaksa terbuka. */
  shapeSearchQuery: string;
  setShapeSearchQuery: (value: string) => void;
  expandedGroups: Record<string, boolean>;
  toggleGroupExpanded: (title: string) => void;
  handleAddNewNode: (type: FlowNode["type"], customColor?: string, labelAwal?: string) => void;
  /** Dipanggil saat membuka palet (mis. tutup panel properti di HP). */
  onOpenPalette?: () => void;
}

const ShapePaletteBati: React.FC<ShapePaletteProps> = ({
  isShapeDropdownOpen,
  setIsShapeDropdownOpen,
  selectedAddColor,
  setSelectedAddColor,
  shapeSearchQuery,
  setShapeSearchQuery,
  expandedGroups,
  toggleGroupExpanded,
  handleAddNewNode,
  onOpenPalette,
}) => {
  const { t } = useTranslation();

  const closePalette = () => setIsShapeDropdownOpen(false);

  /**
   * #760 — preset maksud. State-nya LOKAL dan sengaja tidak disimpan ke
   * basis data: ini cara melihat palet, bukan isi papan, jadi ia tidak boleh
   * ikut recordHistory atau membuat dua papan punya "tab aktif" berbeda.
   */
  const [preset, setPreset] = React.useState<PresetPalet>("semua");

  // #541 — satu predikat untuk grup, daftar, dan pesan "tidak ada hasil".
  // Sebelumnya predikat yang sama ditulis dua kali (dan bisa berbeda), serta
  // hanya membaca name/desc sehingga mencari "bpmn" atau "cloud" tidak
  // menemukan apa pun walaupun judul grupnya persis begitu.
  const kueri = shapeSearchQuery.trim().toLowerCase();
  const grupTersaring = DIAGRAM_SHAPE_GROUPS.filter((group) => grupBoleh(preset, group.title)).map(
    (group) => ({
      group,
      items: group.items.filter(
        (item) =>
          kueri === "" ||
          group.title.toLowerCase().includes(kueri) ||
          item.name.toLowerCase().includes(kueri) ||
          !!item.desc?.toLowerCase().includes(kueri)
      ),
    })
  );
  const adaHasil = grupTersaring.some((g) => g.items.length > 0);

  const panelBody = (
    <>
      {/* Panel Header */}
      <div className="p-3 border-b border-border-faint flex items-center justify-between shrink-0 bg-surface-sunken/50">
        <div className="flex items-center gap-2 min-w-0">
          <div className="p-1 px-1.5 bg-primary/15 rounded text-primary shrink-0">
            <Layers className="w-3.5 h-3.5" />
          </div>
          <span className="text-xs font-medium text-content-strong tracking-tight truncate">
            {t("shapePalette.diagrammingShapes")}
          </span>
        </div>
        <button
          type="button"
          onClick={closePalette}
          className="p-1.5 text-content-subtle hover:text-content-body hover:bg-surface-muted rounded-lg shrink-0"
          aria-label={t("shapePalette.clear")}
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Preset Colors Bar */}
      <div className="px-3 py-2 border-b border-border-faint bg-surface-sunken/20 flex items-center justify-between shrink-0 gap-2">
        <span className="text-[11px] font-medium text-content-subtle">
          {t("shapePalette.defaultColor")}
        </span>
        <div className="flex items-center gap-1">
          {["yellow", "blue", "green", "purple", "rose", "sky", "slate"].map((colName) => {
            const colorClassMap: Record<string, string> = {
              yellow: "bg-amber-300 border-amber-400",
              blue: "bg-blue-300 border-blue-400",
              green: "bg-emerald-300 border-emerald-400",
              purple: "bg-purple-300 border-purple-400",
              rose: "bg-rose-300 border-rose-400",
              sky: "bg-sky-300 border-sky-400",
              slate: "bg-surface-marker border-border-panel-divider",
            };
            return (
              <button
                key={colName}
                type="button"
                onClick={() => {
                  setSelectedAddColor(colName);
                  toast.info(t("toast.defaultColorSet", { warna: colName.toUpperCase() }));
                }}
                className={cn(
                  "w-3.5 h-3.5 rounded-full border transition-all active:scale-75",
                  colorClassMap[colName] || "bg-indigo-300",
                  selectedAddColor === colName
                    ? "ring-2 ring-primary ring-offset-1 scale-110 "
                    : "border-border-faint"
                )}
                title={t("flowchart.mulaiDenganWarna", { warna: colName })}
              />
            );
          })}
        </div>
      </div>

      {/* #760 — preset maksud di atas grup lama. Grup TIDAK dihapus atau
          disusun ulang: yang berubah hanya saringannya, jadi palet 16 grup
          tetap utuh untuk yang memang mencari `Electrical & P&ID`. */}
      <div className="px-2.5 pt-2.5 shrink-0 flex flex-wrap gap-1" data-testid="deret-preset">
        {URUT_PRESET.map((p) => (
          <button
            key={p}
            type="button"
            data-preset-palet={p}
            data-testid={`tombol-preset-${p}`}
            aria-pressed={preset === p}
            onClick={() => setPreset(p)}
            className={cn(
              "px-2 py-1 text-[10px] font-medium rounded-md border transition-all cursor-pointer",
              preset === p
                ? "bg-primary/15 text-primary border-primary/40"
                : "bg-surface text-content-secondary border-border-faint hover:border-primary/30"
            )}
          >
            {t(KUNCI_PRESET[p])}
          </button>
        ))}
      </div>

      {/* Search Bar */}
      <div className="p-2.5 border-b border-border-faint shrink-0">
        <div className="relative font-sans">
          <Search className="w-3 h-3 text-content-subtle absolute left-2.5 top-2.5" />
          <input
            type="text"
            placeholder={t("shapePalette.searchShape")}
            value={shapeSearchQuery}
            onChange={(e) => setShapeSearchQuery(e.target.value)}
            className="w-full text-[11px] bg-surface-sunken border border-border-panel-divider rounded-lg p-1.5 pl-7 text-content placeholder-content-subtle focus:outline-none focus:ring-1 focus:ring-primary focus:bg-surface transition-all"
          />
          {shapeSearchQuery && (
            <button
              type="button"
              onClick={() => setShapeSearchQuery("")}
              className="absolute right-2.5 top-2.5 text-[10px] text-content-subtle"
            >
              {t("shapePalette.clear")}
            </button>
          )}
        </div>
      </div>

      {/* Categorized Scrollable Shapes */}
      <div className="flex-1 overflow-y-auto p-2.5 space-y-2 custom-scrollbar min-h-0">
        {grupTersaring.map(({ group, items: filteredItems }, groupIdx) => {
          if (filteredItems.length === 0) return null;

          const isExpanded = shapeSearchQuery.trim() !== "" ? true : !!expandedGroups[group.title];

          return (
            <div
              key={groupIdx}
              className="border-b border-border-faint/65 pb-2 last:border-b-0 space-y-1"
            >
              <button
                type="button"
                onClick={() => toggleGroupExpanded(group.title)}
                disabled={shapeSearchQuery.trim() !== ""}
                className="w-full flex items-center justify-between text-left py-1 hover:bg-surface-sunken/70 p-1 rounded-lg transition-colors group"
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    data-testid="judul-grup-palet"
                    className="text-[11px] font-medium text-content-strong tracking-tight truncate"
                  >
                    {group.title}
                  </span>
                  {GRUP_BERBADGE.includes(group.title) && (
                    <span className="text-[10px] leading-none bg-primary/10 text-primary font-medium px-1 py-[1px] rounded border border-primary/30">
                      FREE
                    </span>
                  )}
                </div>

                {shapeSearchQuery.trim() === "" && (
                  <div className="p-0.5 rounded text-content-subtle group-hover:text-content-secondary shrink-0">
                    {isExpanded ? (
                      <ChevronDown className="w-3.5 h-3.5" />
                    ) : (
                      <svg
                        className="w-3.5 h-3.5 transform -rotate-90 transition-transform duration-150"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                        strokeWidth="2.5"
                      >
                        <path d="M19 9l-7 7-7-7" />
                      </svg>
                    )}
                  </div>
                )}
              </button>

              {isExpanded && (
                <div className="grid grid-cols-[repeat(auto-fill,minmax(36px,1fr))] gap-1 mt-1 px-0.5 pb-6">
                  {filteredItems.map((item) => (
                    <button
                      key={item.type}
                      type="button"
                      data-item-palet={item.type}
                      draggable
                      // #759 — palet draw.io diseret ke papan dan bentuknya
                      // mendarat tepat di titik lepas. Klik tetap berfungsi
                      // seperti dulu (menaruh di tengah), jadi jalur lama yang
                      // sudah terbiasa dipakai tidak berubah.
                      onDragStart={(e) => {
                        e.dataTransfer.setData(
                          MIME_BENTUK_PALET,
                          JSON.stringify({
                            type: item.type,
                            nama: item.name,
                            warna: selectedAddColor,
                          })
                        );
                        e.dataTransfer.effectAllowed = "copy";
                      }}
                      onClick={() => {
                        handleAddNewNode(item.type, selectedAddColor, item.name);
                        // Di HP tutup setelah pilih agar kanvas kembali fokus
                        if (
                          typeof window !== "undefined" &&
                          window.matchMedia("(max-width: 767px)").matches
                        ) {
                          closePalette();
                        }
                      }}
                      className="group/shape relative flex h-9 items-center justify-center rounded hover:bg-primary/10 focus-visible:ring-1 focus-visible:ring-primary"
                      aria-label={t("flowchart.tambahKeKanvas", { bentuk: item.name })}
                    >
                      <div className="flex size-7 items-center justify-center">
                        {renderMiniPreviewIcon(item.type)}
                      </div>
                      <div className="pointer-events-none absolute top-full z-10 hidden w-max max-w-36 rounded bg-surface px-2 py-1 text-left shadow-md group-hover/shape:block group-focus-visible/shape:block">
                        <p className="text-[11px] font-medium text-content-body leading-tight group-hover:text-primary transition-colors">
                          {item.name}
                        </p>
                        <p className="text-[10px] text-content-subtle leading-tight mt-0.5">
                          {item.desc}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}

        {!adaHasil && (
          <div className="text-center py-8 text-content-subtle text-[11px]">
            {t("shapePalette.noShapeFound")}
          </div>
        )}
      </div>
    </>
  );

  return (
    <div className="relative font-sans">
      <button
        type="button"
        data-testid="tombol-palet-bentuk"
        onClick={() => {
          const next = !isShapeDropdownOpen;
          setIsShapeDropdownOpen(next);
          if (next) onOpenPalette?.();
        }}
        className={cn(
          "p-2 rounded-lg transition-all flex items-center justify-center w-9 h-9 border border-border-faint",
          isShapeDropdownOpen
            ? "bg-primary/10 border-primary/30 text-primary"
            : "hover:bg-surface-muted text-content-body"
        )}
        title={t("shapePalette.openCollection")}
      >
        <Layers className="w-4 h-4" />
      </button>

      {isShapeDropdownOpen && (
        <>
          {/* Mobile: backdrop + bottom sheet */}
          <div
            className="md:hidden fixed inset-0 z-40 bg-overlay/40"
            onClick={closePalette}
            aria-hidden
          />
          <div
            className={cn(
              "z-50 flex flex-col overflow-hidden select-none bg-surface/95 backdrop-blur-lg border border-border-panel-divider/40 shadow-[0_12px_40px_rgba(0,0,0,0.12)]",
              // Mobile sheet
              "max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:top-auto max-md:w-full max-md:max-h-[70vh] max-md:rounded-t-2xl max-md:border-b-0 safe-area-pb",
              // Desktop flyout
              "md:absolute md:left-11 md:top-0 md:w-72 md:h-[min(520px,calc(100vh-160px))] md:max-h-[560px] md:rounded-xl"
            )}
          >
            <div className="md:hidden flex justify-center pt-2 pb-1 shrink-0">
              <div className="w-10 h-1 rounded-full bg-surface-strong" />
            </div>
            {panelBody}
          </div>
        </>
      )}
    </div>
  );
};

/**
 * #763 — palet dibungkus `React.memo`.
 *
 * Diukur lebih dulu, bukan diduga: papan 40 bentuk / 56 garis, satu seretan =
 * dua belas peristiwa mouse, dan `ShapePalette` bangun pada SETIAP peristiwa
 * karena induknya (rel alat) ikut dirender ulang. Dengan seratus lebih pratinjau
 * SVG hidup, biaya per peristiwa di jsdom naik dari ~70 ms ke ~150-590 ms — dan
 * itu kode yang sama yang dijalankan prosesor HP yang jauh lebih lambat.
 *
 * Prop palet semuanya stabil selama menyeret (state + setter + penangan lewat
 * tas ref #621), jadi memo ini bukan hiasan: ia yang membuat pratinjau bentuk
 * tidak ikut teriak setiap kali bentuk digeser.
 */
export const ShapePalette = React.memo(ShapePaletteBati);
