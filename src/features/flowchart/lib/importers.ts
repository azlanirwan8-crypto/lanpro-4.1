import i18n from "../../../i18n";
import { colorPaletteHex, ukuranBentukEfektif } from "../constants";
import type { FlowNode, FlowEdge } from "../types";
import {
  gayaDariItem,
  gayaDrawIo,
  gayaGarisDariItem,
  gayaGarisDrawIo,
  potongTeks,
  tebalDariHtml,
  warnaTeksAman,
} from "./gayaImpor";
import type { GayaGaris } from "./gayaImpor";
import { bentukDariGayaDrawio } from "./petaBentukDrawio";

/**
 * #611(a) — angka dari teks impor, dengan cadangan yang BENAR-BENAR dipakai.
 *
 * Pola `parseFloat(a || b || "150") || idx * 60` tampak seperti punya dua
 * jaring pengaman tetapi hanya punya satu: teks cadangan membuat `parseFloat`
 * selalu berhasil, sehingga cabang `||` di belakangnya tidak pernah jalan dan
 * setiap baris tanpa koordinat menumpuk di titik yang sama. Di sini cadangannya
 * satu dan diserahkan pemanggil, jadi bisa berupa turunan indeks baris.
 *
 * `NaN`, `Infinity`, `""`, `null`, dan `undefined` semuanya jatuh ke cadangan;
 * `0` TIDAK, karena koordinat nol di papan adalah nilai yang sah.
 */
const nomorAtau = (mentah: unknown, cadangan: number): number => {
  const nilai = typeof mentah === "number" ? mentah : parseFloat(String(mentah ?? ""));
  return Number.isFinite(nilai) ? nilai : cadangan;
};

/**
 * #665 - kolom gaya garis hasil pembacaan `style=` tepi. Kedua jalur pembuatan
 * garis (yang bersambung `source` dan `target`, dan yang hanya koordinat ujung
 * seperti #636) memakai fungsi yang sama, supaya tidak ada satu jalur yang
 * diam-diam kehilangan warna atau mata panah.
 */
const gayaGarisEdge = (g: GayaGaris): Partial<FlowEdge> => ({
  strokeColor: g.strokeColor,
  strokeWidth: g.strokeWidth,
  dashPattern: g.dashPattern,
  endArrow: g.endArrow,
  startArrow: g.startArrow,
  endFill: g.endFill,
  startFill: g.startFill,
  labelFontSize: g.labelFontSize,
  labelColor: g.labelColor,
  // #669 - titik sambung. Salinan, bukan rujukan: dua garis yang lahir dari
  // objek gaya yang sama tidak boleh berbagi satu titik lalu bergerak bersama.
  portSumber: g.portSumber ? { x: g.portSumber.x, y: g.portSumber.y } : undefined,
  portTujuan: g.portTujuan ? { x: g.portTujuan.x, y: g.portTujuan.y } : undefined,
});

/**
 * Clipboard draw.io menaruh XML-nya TER-ENCODE URI: "%3CmxGraphModel%3E%3Croot%3E…".
 * Tanpa dilepas dulu, tidak satu pun penjeraf mengenali bentuknya — dan teks itu
 * lalu berakhir menjadi SATU kotak berisi "%3CmxGraphModel%3E…" (#595).
 */
export const uraikanSandiwara = (teks: string): string => {
  const t = (teks || "").trim();
  if (!/%3C(?:mxGraphModel|mxfile|mxCell|root)/i.test(t)) return t;
  try {
    const keluar = decodeURIComponent(t).trim();
    return keluar.startsWith("<") ? keluar : t;
  } catch {
    return t;
  }
};

/**
 * draw.io menyimpan modelnya di ATRIBUT, bukan di teks yang terlihat.
 *
 * Ctrl+C di app.diagrams.net menulis `<div class="mxgraph"
 * data-mxgraph="{&quot;xml&quot;:&quot;<mxfile…&quot;}">` ke rasa `text/html`
 * clipboard. XML-nya duduk di dalam JSON di dalam atribut HTML yang
 * di-escape — jadi `readText()` (yang hanya melihat `text/plain`) tidak pernah
 * sampai ke isinya, dan peramban malah menyisakan string kosong karena div itu
 * tidak punya teks sama sekali. Itulah sebabnya tempel dari draw.io diam-diam
 * menghasilkan papan kosong (#607).
 *
 * Berkas itu sendiri juga bisa ditempel/diimpor sebagai teks, jadi penjeraf ini
 * dipakai dua jalur. DOMParser dipakai, BUKAN innerHTML: dokumennya inert, tidak
 * ada skrip yang berjalan, dan hanya satu atribut yang dibaca.
 */
export const uraikanHtmlDrawio = (teks: string): string => {
  const t = (teks || "").trim();
  if (!t.includes("data-mxgraph")) return t;
  try {
    const doc = new DOMParser().parseFromString(t, "text/html");
    for (const simpul of Array.from(doc.querySelectorAll("[data-mxgraph]"))) {
      const mentah = simpul.getAttribute("data-mxgraph");
      if (!mentah) continue;
      const isi = JSON.parse(mentah);
      const xml = typeof isi === "string" ? isi : isi?.xml;
      // Dikenali baik sebagai XML mentah maupun sebagai bentuk URI-encoded
      // (#595) — sebagian salinan draw.io masih meng-encode sebelum menulis
      // atributnya, dan kalau hanya "<mx" yang diterima, salinan itu lolos
      // senyap menjadi nol bentuk.
      if (typeof xml === "string" && (xml.includes("<mx") || /%3C(?:mx|root)/i.test(xml))) {
        // Isi <diagram> pada sebagian berkas dikompresi (deflate+base64). Tidak
        // ada penjeraf inflate di repo ini, jadi bentuk itu sengaja dikembalikan
        // apa adanya agar pesannya jujur ("bukan diagram"), bukan papan kosong.
        return uraikanSandiwara(xml);
      }
    }
  } catch {
    // HTML-nya rusak/berbeda dari dugaan: biarkan penjeraf lain yang bicara.
  }
  return t;
};

/**
 * Hex asli dari draw.io dipetakan ke NAMA warna palet LanPro yang paling dekat,
 * supaya papan yang ditempel tetap mirip aslinya dan tetap bisa disunting dengan
 * palet yang ada. Warna nyaris putih/abu bawaan draw.io (#ffffff, #f5f5f5) sengaja
 * TIDAK dipetakan — bentuknya sudah punya warna sendiri dari jenisnya.
 */
export const warnaPaletTerdekat = (hex?: string | null): string | null => {
  const m = /^#?([0-9a-f]{6})$/i.exec((hex || "").trim());
  if (!m) return null;
  const angka = (n: string) => parseInt(n, 16);
  const hsl = (r: number, g: number, b: number) => {
    const maks = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const d = maks - min;
    const l = (maks + min) / 510;
    if (d === 0) return { h: 0, s: 0, l };
    const h =
      maks === r
        ? 60 * (((g - b) / d) % 6)
        : maks === g
          ? 60 * ((b - r) / d + 2)
          : 60 * ((r - g) / d + 4);
    return { h: (h + 360) % 360, s: d / (255 * (1 - Math.abs(2 * l - 1))), l };
  };
  const target = hsl(angka(m[1].slice(0, 2)), angka(m[1].slice(2, 4)), angka(m[1].slice(4, 6)));
  // Putih, abu, dan hitam bawaan draw.io: bentuknya sudah punya warna sendiri.
  if (target.s < 0.12) return null;

  let nama: string | null = null;
  let jarak = Number.POSITIVE_INFINITY;
  for (const [k, palet] of Object.entries(colorPaletteHex)) {
    for (const kandidat of [palet.bgGrad, palet.stroke]) {
      const x = /^#([0-9a-f]{6})$/i.exec(kandidat);
      if (!x) continue;
      const w = hsl(angka(x[1].slice(0, 2)), angka(x[1].slice(2, 4)), angka(x[1].slice(4, 6)));
      const dh = Math.min(Math.abs(w.h - target.h), 360 - Math.abs(w.h - target.h));
      const d = dh * 1.5 + Math.abs(w.s - target.s) * 60 + Math.abs(w.l - target.l) * 40;
      if (d < jarak) {
        jarak = d;
        nama = k;
      }
    }
  }
  return nama;
};

/** Hasil parse yang sama bentuknya untuk semua format asal. */
export interface ParsedDiagram {
  nodes: FlowNode[];
  edges: FlowEdge[];
}

/**
 * Mengubah entitas HTML (`&amp;`, `&lt;`, …) menjadi karakter aslinya.
 *
 * #348 — jangan pakai `textarea.innerHTML = userText` (XSS jika string
 * mengandung markup). Decoder berbasis ganti string untuk entitas umum +
 * numerik; cukup untuk label Draw.io/Miro yang ter-encode.
 */
export const decodeHtmlEntity = (htmlText: string): string => {
  if (!htmlText) return htmlText;
  return String(htmlText)
    .replace(/&nbsp;/gi, " ")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&amp;/gi, "&")
    .replace(/&#(\d+);/g, (_, n) => {
      const code = Number(n);
      return Number.isFinite(code) ? String.fromCodePoint(code) : "";
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => {
      const code = parseInt(h, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : "";
    });
};

/**
 * Menghitung bounding box dan menggeser seluruh node agar berada di tengah / awal kanvas yang nyaman.
 */
export const autoCenterAndNormalizeDiagram = (
  diagram: ParsedDiagram,
  targetStartX = 180,
  targetStartY = 140
): ParsedDiagram => {
  if (!diagram.nodes || diagram.nodes.length === 0) {
    return diagram;
  }

  let minX = Infinity;
  let minY = Infinity;

  diagram.nodes.forEach((node) => {
    if (typeof node.x === "number" && node.x < minX) minX = node.x;
    if (typeof node.y === "number" && node.y < minY) minY = node.y;
  });

  if (minX === Infinity || minY === Infinity) {
    return diagram;
  }

  const shiftX = targetStartX - minX;
  const shiftY = targetStartY - minY;

  const normalizedNodes = diagram.nodes.map((node) => ({
    ...node,
    x: Math.round(node.x + shiftX),
    y: Math.round(node.y + shiftY),
  }));

  // #664 — tekukan garis ikut digeser. Bentuk dipindah, dan titik tekukan duduk
  // di ruang koordinat yang sama: mengeser satu tanpa yang lain membuat garis
  // impor melengkung ke tempat yang tidak pernah dimaksud penulisnya.
  const normalizedEdges = (diagram.edges || []).map((edge) =>
    edge.waypoints && edge.waypoints.length
      ? {
          ...edge,
          waypoints: edge.waypoints.map((w) => ({
            x: Math.round(w.x + shiftX),
            y: Math.round(w.y + shiftY),
          })),
        }
      : edge
  );

  return {
    nodes: normalizedNodes,
    edges: normalizedEdges,
  };
};

/**
 * draw.io menulis garis yang TIDAK di-glue dengan ujung berupa koordinat saja
 * (`<mxPoint as="sourcePoint">` / `as="targetPoint"`, tanpa atribut
 * `source`/`target`) (#636). Ujung itu dipetakan ke bentuk yang DISANTUHNYA,
 * dengan kelonggaran satu langkah kisi (20 px — sama dengan snap papan di
 * `FlowchartContainer.tsx:4011`), BUKAN ke bentuk yang paling dekat di seluruh
 * papan: garis yang benar-benar melayang di ruang kosong harus tetap hilang,
 * bukan tiba-tiba menyambung ke sesuatu yang tidak pernah dimaksud penulisnya.
 */
const TOLERANSI_UJUNG_GARIS = 20;

const jarakKeBentuk = (titik: { x: number; y: number }, node: FlowNode): number => {
  const { width, height } = ukuranBentukEfektif(node);
  const dx = Math.max(node.x - titik.x, 0, titik.x - (node.x + width));
  const dy = Math.max(node.y - titik.y, 0, titik.y - (node.y + height));
  return Math.hypot(dx, dy);
};

const bentukDiTitik = (nodes: FlowNode[], titik: { x: number; y: number }): FlowNode | null => {
  let terbaik: FlowNode | null = null;
  let jarak = Number.POSITIVE_INFINITY;
  for (const n of nodes) {
    const d = jarakKeBentuk(titik, n);
    if (d < jarak) {
      jarak = d;
      terbaik = n;
    }
  }
  return jarak <= TOLERANSI_UJUNG_GARIS ? terbaik : null;
};

const titikUjungGaris = (
  cell: Element,
  nama: "sourcePoint" | "targetPoint"
): { x: number; y: number } | null => {
  const geometri = cell.getElementsByTagName("mxGeometry")[0];
  if (!geometri) return null;
  for (const titik of Array.from(geometri.getElementsByTagName("mxPoint"))) {
    if (titik.getAttribute("as") !== nama) continue;
    const x = parseFloat(titik.getAttribute("x") || "");
    const y = parseFloat(titik.getAttribute("y") || "");
    if (Number.isFinite(x) && Number.isFinite(y)) return { x, y };
  }
  return null;
};

/**
 * #664 — tekukan manual yang ditulis draw.io di `<Array as="points">`.
 *
 * Selama ini hanya ujungnya yang dibaca, jadi garis yang di sumbernya sengaja
 * dibelokkan lewat dua titik datang sebagai garis hasil rute otomatis yang lewat
 * jalan lain. Kolom `waypoints` sudah ada di papan sejak #653 — yang belum adalah
 * jalannya masuk.
 *
 * Hanya titik di DALAM `Array` yang diambil: `mxGeometry` juga memuat
 * `sourcePoint` dan `targetPoint`, dan keduanya bukan tekukan.
 */
const titikTekukanGaris = (cell: Element): { x: number; y: number }[] => {
  const geometri = cell.getElementsByTagName("mxGeometry")[0];
  if (!geometri) return [];
  const array = Array.from(geometri.getElementsByTagName("Array")).find(
    (a) => a.getAttribute("as") === "points"
  );
  if (!array) return [];
  const keluar: { x: number; y: number }[] = [];
  for (const titik of Array.from(array.getElementsByTagName("mxPoint"))) {
    const x = parseFloat(titik.getAttribute("x") || "");
    const y = parseFloat(titik.getAttribute("y") || "");
    if (Number.isFinite(x) && Number.isFinite(y)) keluar.push({ x, y });
  }
  return keluar;
};

/** Membaca berkas .drawio/.xml dan memetakan tiap <mxCell> ke node atau edge. */

export const parseDrawIoXML = (xmlText: string): ParsedDiagram => {
  const parser = new DOMParser();
  let cleanXml = xmlText.trim();

  // Handle jika ada tag wrapper atau markdown code block
  if (cleanXml.startsWith("```")) {
    cleanXml = cleanXml
      .replace(/^```[a-zA-Z]*\n?/, "")
      .replace(/```$/, "")
      .trim();
  }

  const xmlDoc = parser.parseFromString(cleanXml, "text/xml");

  const parseError = xmlDoc.getElementsByTagName("parsererror");
  if (parseError.length > 0) {
    throw new Error(i18n.t("flowchart.xmlInvalid") || "Format XML Draw.io tidak valid.");
  }

  const cells = xmlDoc.getElementsByTagName("mxCell");
  if (cells.length === 0) {
    throw new Error("Tidak ditemukan elemen diagram <mxCell> di dalam Draw.io XML.");
  }

  const extractedNodes: FlowNode[] = [];
  const extractedEdges: FlowEdge[] = [];
  const nodeIdsSet = new Set<string>();
  /** Garis ber-ujung koordinat, baru bisa dipetakan setelah semua bentuk dikenal. */
  const panahLepas: {
    id: string;
    awal: { x: number; y: number };
    akhir: { x: number; y: number };
    label: string;
    connector?: FlowEdge["connector"];
    strokeStyle?: FlowEdge["strokeStyle"];
    /** #664 — tekukan dari `<Array as="points">`, kosong berarti tidak ada. */
    waypoints: { x: number; y: number }[];
    /** #665 - gaya utuh, dipakai saat garis ini akhirnya mendapat bentuk. */
    gaya: GayaGaris;
  }[] = [];

  /**
   * #668 - posisi MENTAH tiap bentuk dan daftar anak yang geometry-nya relatif
   * ke induknya. draw.io menulis induk sebelum anaknya, jadi satu lintasan
   * berurutan sudah cukup untuk kolam bertingkat sekali pun.
   */
  const lokasiSet = new Map<string, { x: number; y: number }>();
  const daftarRelatif: { anak: string; induk: string }[] = [];

  /** #685 — bentuk tanpa posisi ditempatkan pada kisi yang ditentukan urutannya. */
  let tanpaPosisi = 0;

  for (let i = 0; i < cells.length; i++) {
    const cell = cells[i];
    const id = cell.getAttribute("id");
    const vertex = cell.getAttribute("vertex");
    const edge = cell.getAttribute("edge");
    const valueAttr = cell.getAttribute("value") || "";

    if (!id || id === "0" || id === "1") continue;

    if (vertex === "1") {
      const geometry = cell.getElementsByTagName("mxGeometry")[0];
      // #685 — bentuk TANPA koordinat dulu ditempatkan dengan `Math.random()`.
      // Akibatnya dua kali impor berkas yang SAMA menghasilkan papan yang berbeda,
      // dan itu membuat bukti round-trip/hash apa pun mustahil ditulis. Kisi di
      // bawah deterministik dan tidak saling menindih.
      let x = 100 + (tanpaPosisi % 6) * 190;
      let y = 100 + Math.floor(tanpaPosisi / 6) * 130;
      let width = 130;
      let height = 80;

      if (geometry) {
        const mentahX = geometry.getAttribute("x") || "";
        const mentahY = geometry.getAttribute("y") || "";
        const angka = (mentah: string, cadangan: number): number => {
          const nilai = parseFloat(mentah);
          return Number.isFinite(nilai) ? nilai : cadangan;
        };
        const punyaPosisi = mentahX !== "" || mentahY !== "";
        if (punyaPosisi) {
          x = angka(mentahX, x);
          y = angka(mentahY, y);
        } else {
          tanpaPosisi++;
        }
        width = angka(geometry.getAttribute("width") || "", 130);
        height = angka(geometry.getAttribute("height") || "", 80);
      } else {
        tanpaPosisi++;
      }

      // #668 - draw.io menyimpan geometry ANAK relatif ke induknya (kolam,
      // wadah, kelompok). Angka itu selama ini dipakai apa adanya, jadi anak
      // pada x=30 y=50 mendarat di kiri-atas kolam, bukan di dalamnya.
      const indukMentah = cell.getAttribute("parent") || "";
      if (indukMentah && indukMentah !== "0" && indukMentah !== "1") {
        daftarRelatif.push({ anak: `drawio-${id}`, induk: `drawio-${indukMentah}` });
      }
      lokasiSet.set(`drawio-${id}`, { x, y });

      // #650 — `potongTeks` dipakai SEMUA jalur impor. Dulu `<div>` dibuang tanpa
      // jejak, padahal draw.io dan Miro menulis satu baris teks per `<div>`:
      // "Ringkasan" + "Data Merchant" menempel jadi "RingkasanData Merchant".
      let decodedLabel = potongTeks(decodeHtmlEntity(valueAttr));

      // #667 — bentuk dengan `value=""` TIDAK boleh dikarangi labelnya. Dulu
      // berkas kosong mendapat "Komponen Alur", jadi papan hasil impor
      // menampilkan teks yang tidak pernah ada di sumbernya - dan itu string
      // Indonesia keras di luar kamus (#602).
      if (!decodedLabel) {
        decodedLabel = "";
      }

      const styleAsli = cell.getAttribute("style") || "";
      const style = styleAsli.toLowerCase();
      let type: FlowNode["type"] = "rect";
      let color = "indigo";

      // #667 — `shape=` dan `fillColor=none`/`strokeColor=none` dibaca lebih
      // dulu. draw.io menulis awan sebagai `ellipse;shape=cloud`, jadi urutan
      // lama (nama bentuk ditebak dari isi string) selalu menangkap "ellipse"
      // lebih dulu dan awan datang sebagai oval.
      const namaShape = /shape=([^;]+)/.exec(style)?.[1]?.trim();
      const teksPolos = /(?:^|;)text(?:;|$)/.test(style);
      const tanpaIsian = /fillcolor=none/.test(style);
      const tanpaTepi = /strokecolor=none/.test(style) || teksPolos;

      if (namaShape === "cloud") {
        type = "cloud";
        color = "slate";
      } else if (namaShape === "process" || namaShape === "preprocess") {
        type = "subprocess";
        color = "blue";
      } else if (teksPolos) {
        // draw.io `style=text` bukan kotak: tidak ada isian dan tidak ada tepi.
        type = "rect";
        color = "slate";
      } else if (style.includes("ellipse") || style.includes("oval") || style.includes("circle")) {
        type = "oval";
        color = "emerald";
      } else if (style.includes("rhombus") || style.includes("diamond")) {
        type = "diamond";
        color = "orange";
      } else if (style.includes("cylinder") || style.includes("db") || style.includes("database")) {
        type = "cylinder";
        color = "sky";
      } else if (style.includes("cloud")) {
        type = "cloud";
        color = "slate";
      } else if (style.includes("parallelogram")) {
        type = "parallelogram";
        color = "yellow";
      } else if (style.includes("document")) {
        type = "document";
        color = "blue";
      } else if (style.includes("actor")) {
        type = "actor";
        color = "purple";
      } else if (style.includes("lambda")) {
        type = "awsLambda";
        color = "orange";
      } else if (style.includes("class")) {
        type = "umlClass";
        color = "slate";
      } else if (style.includes("sticky") || style.includes("note")) {
        type = "sticky";
        color = "yellow";
      }

      // #752 — rantai `includes` di atas hanya mengenali 13 kata, sehingga dari
      // 206 bentuk yang bisa DIGAMBAR papan ini hanya 12 yang pernah bisa
      // HASIL dari berkas draw.io; diukur 15 Okt, 66% node impor jatuh ke `rect`
      // polos. Tabel di `petaBentukDrawio.ts` membaca nilai `shape=` persis dan
      // per pustaka, jadi ia menimpa TIPE tanpa menyentuh WARNA bawaan rantai
      // lama. Yang tidak dikenali tetap `rect` dan tetap dilaporkan
      // `batasKonversi` — dilaporkan, bukan ditebak (aturan #685).
      const dariTabel = bentukDariGayaDrawio(style);
      if (dariTabel) type = dariTabel;

      const dariGambar =
        warnaPaletTerdekat(/fillcolor=([^;]+)/i.exec(style)?.[1]) ||
        warnaPaletTerdekat(/strokecolor=([^;]+)/i.exec(style)?.[1]);
      if (dariGambar) color = dariGambar;

      // #650 — draw.io menyimpan garis putus-putus, ukuran huruf, perataan, dan
      // tebal garis di dalam string `style=` yang sama; selama tidak satu pun
      // dibacakan.
      // #660 - yang dikirim ke pembaca gaya adalah string APA ADANYA, bukan
      // salinan terkecil. Setiap regex di `gayaDrawIo` tahan huruf besar, jadi
      // pelipatan tidak diperlukan di sana dan yang hilang hanya isinya:
      // `fontFamily=Courier New` tersimpan jadi "courier new". Jalur GARIS sudah
      // mengirim yang asli sejak awal - ketidaksimetrisan inilah yang membuat
      // nama keluarga huruf tidak bisa dikembalikan apa adanya.
      const gaya = gayaDrawIo(styleAsli);
      // #913 — mxCell dapat menghilangkan default draw.io; jangan ganti dengan palet LanPro.
      const fillHex =
        warnaTeksAman(gaya.fillHex) ?? (tanpaIsian || teksPolos ? undefined : "#ffffff");
      const strokeHex = warnaTeksAman(gaya.strokeHex) ?? (tanpaTepi ? undefined : "#000000");
      const fontColor = warnaTeksAman(gaya.fontHex) ?? "#000000";

      extractedNodes.push({
        id: `drawio-${id}`,
        type,
        x,
        y,
        label: decodedLabel,
        color,
        // #654 — bawaan draw.io 12 px; nilai dari berkas tetap menang.
        fontSize: gaya.fontSize ?? 12,
        align: gaya.align ?? "center",
        fontWeight: gaya.bold ? "bold" : undefined,
        fontColor,
        // #670 - dua bit lagi dan keluarga huruf, selama ini dibuang.
        italic: gaya.italic,
        underline: gaya.underline,
        fontFamily: gaya.fontFamily,
        width,
        height,
        borderStyle: tanpaTepi && !gaya.dashed ? "none" : gaya.dashed ? "dashed" : "solid",
        strokeWidth: gaya.strokeWidth ?? 1,
        // #666 — tiga kunci yang selama ini dibuang: bentuk membulat, pola
        // putus-putus, dan letak huruf tegak lurus di dalam bentuknya.
        rounded: gaya.rounded,
        dashPattern: gaya.dashPattern,
        verticalAlign: gaya.verticalAlign,
        // #657 — hex sumber disimpan apa adanya; palet tetap ada untuk bentuk
        // yang dibuat di papan.
        fillHex,
        strokeHex,
        // #667 — `fillColor=none` berarti TIDAK ada isian, bukan "warna palet".
        fillNone: tanpaIsian || teksPolos || undefined,
        // #669 — empat kunci yang tidak pernah punya jalan masuk. `opacity` dan
        // `rotation` sengaja tidak disaring "harus ada": null dan 0 keduanya
        // berarti sesuatu yang berbeda di sini, dan 0 adalah nilai yang sah.
        rotation: gaya.rotation,
        opacity: gaya.opacity,
        shadow: gaya.shadow,
        gradientHex: warnaTeksAman(gaya.gradientHex) ?? undefined,
      });
      nodeIdsSet.add(`drawio-${id}`);
    } else if (edge === "1") {
      const sourceId = cell.getAttribute("source");
      const targetId = cell.getAttribute("target");
      const labelText = potongTeks(decodeHtmlEntity(valueAttr));
      // #650 — bentuk jalur dan gaya goresan garis ikut terbawa, kalau tidak
      // setiap garis impor berakhir melengkung bezier padahal sumbernya bersiku.
      const gayaGaris = gayaGarisDrawIo(cell.getAttribute("style") || "");
      const tekukan = titikTekukanGaris(cell);

      if (sourceId && targetId) {
        extractedEdges.push({
          id: `drawio-edge-${id}`,
          fromNodeId: `drawio-${sourceId}`,
          toNodeId: `drawio-${targetId}`,
          label: labelText || undefined,
          connector: gayaGaris.connector,
          strokeStyle: gayaGaris.strokeStyle,
          // Kosong harus tetap kosong, bukan array nol isi: perender #653
          // membeda-kan keduanya.
          waypoints: tekukan.length ? tekukan : undefined,
          ...gayaGarisEdge(gayaGaris),
        });
      } else {
        const awal = titikUjungGaris(cell, "sourcePoint");
        const akhir = titikUjungGaris(cell, "targetPoint");
        if (awal && akhir)
          panahLepas.push({
            id,
            awal,
            akhir,
            label: labelText,
            connector: gayaGaris.connector,
            strokeStyle: gayaGaris.strokeStyle,
            waypoints: tekukan,
            gaya: gayaGaris,
          });
      }
    }
  }

  // #668 - anak kolam, wadah, atau kelompok: angkanya relatif ke induknya, jadi
  // baru boleh menjadi koordinat papan SETELAH posisi induk diketahui. Tanpa
  // ini, bentuk di x=30 y=50 dalam kolam di x=40 y=200 mendarat di KIRI-ATAS
  // kolam, bukan di dalamnya.
  for (const { anak, induk } of daftarRelatif) {
    const posisiInduk = lokasiSet.get(induk);
    const bentukAnak = extractedNodes.find((n) => n.id === anak);
    if (!posisiInduk || !bentukAnak) continue;
    bentukAnak.x += posisiInduk.x;
    bentukAnak.y += posisiInduk.y;
    lokasiSet.set(anak, { x: bentukAnak.x, y: bentukAnak.y });
  }

  // #636 — garis ber-ujung koordinat baru bisa dipetakan setelah SEMUA bentuk
  // diketahui, karena draw.io tidak menjamin garis selalu ditulis sesudah bentuk.
  for (const lepas of panahLepas) {
    const awal = bentukDiTitik(extractedNodes, lepas.awal);
    const akhir = bentukDiTitik(extractedNodes, lepas.akhir);
    if (!awal || !akhir || awal.id === akhir.id) continue;
    extractedEdges.push({
      id: `drawio-edge-${lepas.id}`,
      fromNodeId: awal.id,
      toNodeId: akhir.id,
      label: lepas.label || undefined,
      connector: lepas.connector,
      strokeStyle: lepas.strokeStyle,
      waypoints: lepas.waypoints.length ? lepas.waypoints : undefined,
      ...gayaGarisEdge(lepas.gaya),
    });
  }

  const validEdges = extractedEdges.filter(
    (e) => nodeIdsSet.has(e.fromNodeId) && nodeIdsSet.has(e.toNodeId)
  );

  return autoCenterAndNormalizeDiagram({ nodes: extractedNodes, edges: validEdges });
};

/**
 * Parser Mermaid Flowchart (flowchart TD / LR, graph TD / LR).
 */
export const parseMermaid = (mermaidText: string): ParsedDiagram => {
  let text = mermaidText.trim();
  if (text.startsWith("```")) {
    text = text
      .replace(/^```[a-zA-Z]*\n?/, "")
      .replace(/```$/, "")
      .trim();
  }

  const lines = text.split(/\r?\n/);
  const extractedNodes: FlowNode[] = [];
  const extractedEdges: FlowEdge[] = [];
  const nodeMap = new Map<string, FlowNode>();

  let isHorizontal = false;
  let autoX = 180;
  let autoY = 140;
  const colSpacing = 220;
  const rowSpacing = 130;

  const parseNodeDef = (
    raw: string
  ): { id: string; label: string; type: FlowNode["type"]; color: string } => {
    const rawTrim = raw.trim();

    // Subroutine [[Label]]
    const subMatch = rawTrim.match(/^([a-zA-Z0-9_-]+)\s*\[\[(.*?)\]\]$/);
    if (subMatch) {
      return { id: subMatch[1], label: subMatch[2].trim(), type: "subprocess", color: "blue" };
    }

    // Database [(Label)]
    const dbMatch = rawTrim.match(/^([a-zA-Z0-9_-]+)\s*\[\((.*?)\)\]$/);
    if (dbMatch) {
      return { id: dbMatch[1], label: dbMatch[2].trim(), type: "cylinder", color: "sky" };
    }

    // Rounded / Oval ([Label])
    const stadiumMatch = rawTrim.match(/^([a-zA-Z0-9_-]+)\s*\(\[(.*?)\]\)$/);
    if (stadiumMatch) {
      return { id: stadiumMatch[1], label: stadiumMatch[2].trim(), type: "oval", color: "emerald" };
    }

    // Circle ((Label))
    const circleMatch = rawTrim.match(/^([a-zA-Z0-9_-]+)\s*\(\((.*?)\)\)$/);
    if (circleMatch) {
      return { id: circleMatch[1], label: circleMatch[2].trim(), type: "oval", color: "emerald" };
    }

    // Diamond {Label}
    const diamondMatch = rawTrim.match(/^([a-zA-Z0-9_-]+)\s*\{(.*?)\}$/);
    if (diamondMatch) {
      return {
        id: diamondMatch[1],
        label: diamondMatch[2].trim(),
        type: "diamond",
        color: "orange",
      };
    }

    // Rounded (Label)
    const roundedMatch = rawTrim.match(/^([a-zA-Z0-9_-]+)\s*\((.*?)\)$/);
    if (roundedMatch) {
      return { id: roundedMatch[1], label: roundedMatch[2].trim(), type: "oval", color: "emerald" };
    }

    // Rect [Label]
    const rectMatch = rawTrim.match(/^([a-zA-Z0-9_-]+)\s*\[(.*?)\]$/);
    if (rectMatch) {
      return { id: rectMatch[1], label: rectMatch[2].trim(), type: "rect", color: "indigo" };
    }

    // Plain ID
    return { id: rawTrim, label: rawTrim, type: "rect", color: "indigo" };
  };

  const getOrCreateNode = (raw: string): string => {
    const { id, label, type, color } = parseNodeDef(raw);
    const cleanId = `mermaid-${id}`;

    if (!nodeMap.has(cleanId)) {
      const node: FlowNode = {
        id: cleanId,
        type,
        x: autoX,
        y: autoY,
        label: label || id,
        color,
        fontSize: 12,
        align: "center",
        width: type === "diamond" ? 140 : 130,
        height: type === "diamond" ? 85 : 75,
        borderStyle: "solid",
        strokeWidth: 1,
      };
      nodeMap.set(cleanId, node);
      extractedNodes.push(node);

      if (isHorizontal) {
        autoX += colSpacing;
      } else {
        autoY += rowSpacing;
      }
    } else if (label !== id) {
      // Perbarui label bila definisi lengkap baru ditemukan
      const existing = nodeMap.get(cleanId)!;
      existing.label = label;
      existing.type = type;
      existing.color = color;
    }

    return cleanId;
  };

  for (let line of lines) {
    line = line.trim();
    if (!line || line.startsWith("%%")) continue;

    const lower = line.toLowerCase();
    if (lower.startsWith("flowchart") || lower.startsWith("graph")) {
      if (lower.includes("lr") || lower.includes("rl")) {
        isHorizontal = true;
      }
      continue;
    }

    // Deteksi edge connection: A -->|Label| B atau A -- Label --> B atau A --> B atau A -.-> B atau A ==> B
    const edgeRegex = /^(.+?)\s*(?:-->\|(.*?)\||--\s*(.*?)\s*-->|-->|==>|-\.->|---)\s*(.+)$/;
    const match = line.match(edgeRegex);

    if (match) {
      const leftPart = match[1];
      const edgeLabel = (match[2] || match[3] || "").trim();
      const rightPart = match[4];

      const sourceId = getOrCreateNode(leftPart);
      const targetId = getOrCreateNode(rightPart);

      extractedEdges.push({
        id: `mermaid-edge-${sourceId}-${targetId}-${extractedEdges.length}`,
        fromNodeId: sourceId,
        toNodeId: targetId,
        label: edgeLabel || undefined,
      });
    } else {
      // Definisi node tunggal
      if (line.includes("[") || line.includes("(") || line.includes("{")) {
        getOrCreateNode(line);
      }
    }
  }

  return autoCenterAndNormalizeDiagram({ nodes: extractedNodes, edges: extractedEdges });
};

/**
 * Membaca ekspor Miro (CSV atau JSON).
 */
export const parseMiroContent = (fileContent: string, isCsv: boolean): ParsedDiagram => {
  if (isCsv) {
    const lines = fileContent.split(/\r?\n/);
    if (lines.length < 2) {
      throw new Error(i18n.t("flowchart.csvEmpty") || "File CSV Miro kosong.");
    }

    const headers = lines[0].split(",").map((h) =>
      h
        .trim()
        .replace(/^["']|["']$/g, "")
        .toLowerCase()
    );
    const rows: any[] = [];

    for (let i = 1; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;

      const cells: string[] = [];
      let currentCell = "";
      let inQuotes = false;

      for (let j = 0; j < line.length; j++) {
        const char = line[j];
        if (char === '"' || char === "'") {
          inQuotes = !inQuotes;
        } else if (char === "," && !inQuotes) {
          cells.push(currentCell.trim().replace(/^["']|["']$/g, ""));
          currentCell = "";
        } else {
          currentCell += char;
        }
      }
      cells.push(currentCell.trim().replace(/^["']|["']$/g, ""));

      const rowObj: any = {};
      headers.forEach((h, idx) => {
        rowObj[h] = cells[idx] || "";
      });
      rows.push(rowObj);
    }

    const extractedNodes: FlowNode[] = [];
    const extractedEdges: FlowEdge[] = [];
    const nodeIdsSet = new Set<string>();

    rows.forEach((row, idx) => {
      const id = row.id || `miro-row-${idx}`;
      const source = row.from || row["from id"] || row.source;
      const target = row.to || row["to id"] || row.target;

      if (source && target) {
        extractedEdges.push({
          id: `miro-edge-${id}`,
          fromNodeId: `miro-${source}`,
          toNodeId: `miro-${target}`,
          label: row.label || row.text || row.value || undefined,
        });
      } else {
        /* #611(a) — `parseFloat(row.x || row.left || "150") || idx * 60 + 100`
         * tidak pernah mencapai cabang berjenjangnya: teks cadangan "150"
         * membuat `parseFloat` selalu menghasilkan angka, jadi dua baris CSV
         * tanpa kolom posisi mendarat di titik yang sama persis dan tampil
         * sebagai satu kotak. Cadangannya harus INDEKS barisnya. */
        const x = nomorAtau(row.x ?? row.left, idx * 60 + 100);
        const y = nomorAtau(row.y ?? row.top, idx * 40 + 120);
        const width = parseFloat(row.width || "130") || 130;
        const height = parseFloat(row.height || "80") || 80;

        let labelText =
          row.text || row.label || row.content || row.title || `Komponen Miro ${idx + 1}`;
        labelText = potongTeks(decodeHtmlEntity(labelText));

        let type: FlowNode["type"] = "rect";
        let color = "indigo";
        const parsedShape = (row.shape || row.type || "").toLowerCase();
        // Miro menulis oval sebagai "ellipse" — nama itu tidak memuat "oval"
        // maupun "circle", jadi Start/End papan Miro dulu masuk sebagai kotak.
        if (
          parsedShape.includes("circle") ||
          parsedShape.includes("oval") ||
          parsedShape.includes("ellipse")
        ) {
          type = "oval";
          color = "emerald";
        } else if (parsedShape.includes("rhombus") || parsedShape.includes("diamond")) {
          type = "diamond";
          color = "orange";
        } else if (parsedShape.includes("cylinder") || parsedShape.includes("database")) {
          type = "cylinder";
          color = "sky";
        } else if (parsedShape.includes("cloud")) {
          type = "cloud";
          color = "slate";
        } else if (parsedShape.includes("sticky") || parsedShape.includes("note")) {
          type = "sticky";
          color = "yellow";
        }

        // CSV ekspor Miro tidak punya kolom gaya; kalau berkasnya tetap
        // menyertakan satu, warna itu yang dipakai — bukan tebakan dari nama.
        const warnaBaris = warnaPaletTerdekat(
          row.fillcolor || row["fill color"] || row.color || row.fill
        );
        if (warnaBaris) color = warnaBaris;

        extractedNodes.push({
          id: `miro-${id}`,
          type,
          x,
          y,
          label: labelText,
          color,
          fontSize: 12,
          align: "center",
          width,
          height,
          borderStyle: "solid",
          strokeWidth: 1,
        });
        nodeIdsSet.add(`miro-${id}`);
      }
    });

    const validEdges = extractedEdges.filter(
      (e) => nodeIdsSet.has(e.fromNodeId) && nodeIdsSet.has(e.toNodeId)
    );

    return autoCenterAndNormalizeDiagram({ nodes: extractedNodes, edges: validEdges });
  } else {
    const parsed = JSON.parse(fileContent);
    let items: any[] = [];

    if (Array.isArray(parsed)) {
      items = parsed;
    } else if (parsed.data && Array.isArray(parsed.data)) {
      items = parsed.data;
    } else if (parsed.widgets && Array.isArray(parsed.widgets)) {
      items = parsed.widgets;
    } else if (parsed.items && Array.isArray(parsed.items)) {
      items = parsed.items;
    } else {
      const potentialArray = Object.values(parsed).find((val) => Array.isArray(val));
      if (potentialArray) {
        items = potentialArray as any[];
      } else {
        items = [parsed];
      }
    }

    const extractedNodes: FlowNode[] = [];
    const extractedEdges: FlowEdge[] = [];
    const nodeIdsSet = new Set<string>();

    items.forEach((item: any, idx: number) => {
      if (!item) return;
      const id = item.id || `miro-item-${idx}`;
      const typeStr = (item.type || "").toLowerCase();

      const isConnector =
        typeStr === "connector" ||
        typeStr === "line" ||
        typeStr === "link" ||
        item.start ||
        item.from;

      if (!isConnector) {
        /* #611(a) — cabang JSON menumpuk persis seperti CSV: setiap item tanpa
         * `position` jatuh ke 150/150, jadi tiga item Miro tampil sebagai satu
         * kotak. Cadangannya turunan indeks, sama dengan cabang CSV di atas. */
        let x = idx * 60 + 100;
        let y = idx * 40 + 120;
        if (item.position) {
          x = nomorAtau(item.position.x, x);
          y = nomorAtau(item.position.y, y);
        } else if (item.x !== undefined || item.y !== undefined) {
          x = nomorAtau(item.x, x);
          y = nomorAtau(item.y, y);
        }

        let width = 130;
        let height = 80;
        if (item.geometry) {
          width = item.geometry.width || 130;
          height = item.geometry.height || 80;
        } else if (item.width) {
          width = item.width;
          height = item.height || 80;
        }

        let text = "";
        if (item.data && typeof item.data.textHtml === "string" && item.data.textHtml.trim()) {
          // `textHtml` yang menyimpan struktur baris; `content` versi polosnya.
          text = item.data.textHtml;
        } else if (item.data && typeof item.data.content === "string") {
          text = item.data.content;
        } else if (item.data && typeof item.data.text === "string") {
          text = item.data.text;
        } else if (typeof item.text === "string") {
          text = item.text;
        } else if (typeof item.title === "string") {
          text = item.title;
        } else if (typeof item.content === "string") {
          text = item.content;
        }

        text = potongTeks(decodeHtmlEntity(text));

        if (!text) {
          text = `Miro ${item.type || "Bentuk"}`;
        }

        // #650 — gaya asli item: warna isian/garis, ukuran huruf, perataan, dan
        // garis putus-putus. Selama ini tidak satu pun dibaca, jadi catatan
        // bergaris putus-putus di Miro masuk sebagai kotak polos rata tengah.
        const gaya = gayaDariItem(item);
        const warnaAsli = warnaPaletTerdekat(gaya.fillHex) || warnaPaletTerdekat(gaya.strokeHex);

        let type: FlowNode["type"] = "rect";
        let color = "indigo";
        const shapeStyle = gaya.bentukHint;
        if (
          shapeStyle.includes("circle") ||
          shapeStyle.includes("oval") ||
          shapeStyle.includes("ellipse")
        ) {
          type = "oval";
          color = "emerald";
        } else if (shapeStyle.includes("rhombus") || shapeStyle.includes("diamond")) {
          type = "diamond";
          color = "orange";
        } else if (shapeStyle.includes("cylinder") || shapeStyle.includes("database")) {
          type = "cylinder";
          color = "sky";
        } else if (shapeStyle.includes("cloud")) {
          type = "cloud";
          color = "slate";
        } else if (shapeStyle.includes("sticky") || shapeStyle.includes("note")) {
          type = "sticky";
          color = "yellow";
        }

        if (warnaAsli) color = warnaAsli;

        extractedNodes.push({
          id: `miro-${id}`,
          type,
          x,
          y,
          label: text,
          color,
          fontSize: gaya.fontSize ?? 12,
          align: gaya.align ?? "center",
          // Miro tidak menyimpan tebal di gaya: ia ada di HTML teksnya.
          fontWeight: gaya.bold || tebalDariHtml(item?.data?.textHtml) ? "bold" : undefined,
          fontColor: warnaTeksAman(gaya.fontHex) ?? undefined,
          // #657 — Miro menaruh warna aslinya di gaya juga; simpan apa adanya.
          fillHex: warnaTeksAman(gaya.fillHex) ?? undefined,
          strokeHex: warnaTeksAman(gaya.strokeHex) ?? undefined,
          width,
          height,
          borderStyle: gaya.dashed ? "dashed" : "solid",
          strokeWidth: gaya.strokeWidth ?? 1,
        });
        nodeIdsSet.add(`miro-${id}`);
      } else {
        const fromNode = item.start?.id || item.startCell || item.from || item.source;
        const toNode = item.end?.id || item.endCell || item.to || item.target;

        if (fromNode && toNode) {
          // #650 — teks pada garis Miro ada di `captions[]` (WebSDK) atau
          // `data.captions[]` (REST); dulu hanya `item.captions` yang dicari,
          // jadi label "YA"/"TIDAK"/"EDC"/"QRIS" lenyap tanpa pesan. Bentuk
          // jalurnya (`elbowed`/`curved`/`straight`) juga ikut dibawa supaya
          // garis siku tidak berubah jadi lengkungan.
          const gaya = gayaGarisDariItem(item);
          const label = potongTeks(decodeHtmlEntity(gaya.label));

          extractedEdges.push({
            id: `miro-edge-${id}`,
            fromNodeId: `miro-${fromNode}`,
            toNodeId: `miro-${toNode}`,
            label: label || undefined,
            connector: gaya.connector,
            strokeStyle: gaya.strokeStyle,
          });
        }
      }
    });

    const validEdges = extractedEdges.filter(
      (e) => nodeIdsSet.has(e.fromNodeId) && nodeIdsSet.has(e.toNodeId)
    );

    return autoCenterAndNormalizeDiagram({ nodes: extractedNodes, edges: validEdges });
  }
};

/**
 * Universal diagram detector & parser.
 * Mendeteksi format file secara otomatis (Draw.io, Miro JSON/CSV, Mermaid, LanPro JSON).
 */
export const parseUniversalDiagram = (content: string, filename = ""): ParsedDiagram => {
  // #607 — clipboard draw.io menyimpan XML di dalam atribut `data-mxgraph`, jadi
  // rasa HTML itu harus dibuka lebih dulu sebelum bentuknya dikenali.
  const cleanContent = uraikanSandiwara(uraikanHtmlDrawio(content));
  const lowerName = filename.toLowerCase();

  // 1. Ekstensi eksplisit
  if (lowerName.endsWith(".xml") || lowerName.endsWith(".drawio")) {
    return parseDrawIoXML(cleanContent);
  }
  if (lowerName.endsWith(".csv")) {
    return parseMiroContent(cleanContent, true);
  }
  if (lowerName.endsWith(".mmd") || lowerName.endsWith(".mermaid")) {
    return parseMermaid(cleanContent);
  }

  // 2. Deteksi isi teks bila nama file tidak spesifik
  if (
    cleanContent.startsWith("<") &&
    (cleanContent.includes("<mxGraphModel") ||
      cleanContent.includes("<mxCell") ||
      cleanContent.includes("<mxfile"))
  ) {
    return parseDrawIoXML(cleanContent);
  }

  if (
    cleanContent.startsWith("flowchart") ||
    cleanContent.startsWith("graph ") ||
    cleanContent.includes("-->")
  ) {
    return parseMermaid(cleanContent);
  }

  // 3. Coba JSON (LanPro native atau Miro)
  if (cleanContent.startsWith("{") || cleanContent.startsWith("[")) {
    try {
      const parsed = JSON.parse(cleanContent);
      if (parsed && (Array.isArray(parsed.nodes) || Array.isArray(parsed.edges))) {
        return autoCenterAndNormalizeDiagram({
          nodes: Array.isArray(parsed.nodes) ? parsed.nodes : [],
          edges: Array.isArray(parsed.edges) ? parsed.edges : [],
        });
      }
      return parseMiroContent(cleanContent, false);
    } catch {
      // continue
    }
  }

  // Fallback terakhir: HANYA bila teks itu sungguh berisi sintaks Mermaid.
  // Sebelumnya cabang ini menelan apa saja: satu tempelan teks bebas berubah
  // menjadi satu kotak kosong di papan dengan toast hijau "1 bentuk ditempel",
  // jadi pengguna tidak pernah tahu yang ditempel itu rusak (#595).
  const miripMermaid =
    /(^|\n)\s*(flowchart|graph|subgraph)\b/i.test(cleanContent) || /-->/.test(cleanContent);
  if (miripMermaid) {
    try {
      return parseMermaid(cleanContent);
    } catch {
      return { nodes: [], edges: [] };
    }
  }
  return { nodes: [], edges: [] };
};
