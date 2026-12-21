/**
 * @jest-environment jsdom
 *
 * #562 — satu baris di pohon Timeline: judul + label status berikon, TANPA kode
 * tugas. Permintaan pemilik proyek 28 Sep: "id di buang", "status diganti label
 * sesuai ikon itu, warna dan status ikutin".
 *
 * Yang ikut dikunci di sini: pembuka detail tugas tidak ikut terbuang bersama
 * chip kodenya. Chip itulah satu-satunya jalan membuka modal detail di tampilan
 * pohon, jadi aksinya dipindah ke judul -- dan itu harus tetap terbukti.
 */
import React from "react";
import { render, fireEvent, act, waitFor } from "@testing-library/react";
import { TimelinePanel } from "./TimelinePanel";
import { BAKU } from "../../lib/warnaLabel";

const epic = {
  id: "p-1",
  title: "Onboarding NTB",
  key: "PRJ-6",
  status: "To Do",
  type: "Epic",
  projectId: "proj-1",
} as any;

const tugas = {
  id: "t-1",
  title: "Enhancement homepage",
  key: "WMIR-168",
  status: "In Progress",
  priority: "High",
  type: "Task",
  projectId: "proj-1",
  parentId: "p-1",
} as any;

const setSelectedTaskForDetail = jest.fn();
const setIsTaskDetailModalOpen = jest.fn();

const renderPanel = () =>
  render(
    <TimelinePanel
      tasks={[epic, tugas]}
      selectedProject={{ id: "proj-1", name: "Wondr" } as any}
      updateTaskField={async () => {}}
      setSelectedTaskForDetail={setSelectedTaskForDetail}
      setIsTaskDetailModalOpen={setIsTaskDetailModalOpen}
      currentUser={{ id: "u-1", role: "admin" }}
    />
  );

describe("TimelinePanel — baris pohon tanpa kode tugas (#562)", () => {
  beforeEach(() => {
    setSelectedTaskForDetail.mockClear();
    setIsTaskDetailModalOpen.mockClear();
  });

  it("menampilkan judul dan status, tanpa kode tugas", () => {
    const { container } = renderPanel();
    const teks = container.textContent || "";

    expect(teks).toContain("Enhancement homepage");
    expect(teks).toContain("In Progress");
    expect(teks).not.toContain("WMIR-168");
    expect(teks).not.toContain("PRJ-6");
  });

  it("opens unscheduled work from the date column while keeping its timeline row empty", () => {
    const { container, getByRole } = renderPanel();
    const rows = container.querySelectorAll('[data-row-id="t-1"]');
    expect(rows).toHaveLength(2);
    expect(rows[1]).toBeEmptyDOMElement();

    const action = getByRole("button", {
      name: /(?:set schedule|atur jadwal|roadmap.setSchedule).*Enhancement homepage/i,
    });
    expect(rows[0]).toContainElement(action);
    action.focus();
    expect(action).toHaveFocus();
    fireEvent.click(action);

    expect(setSelectedTaskForDetail).toHaveBeenCalledWith(tugas);
    expect(setIsTaskDetailModalOpen).toHaveBeenCalledWith(true);
  });

  it("judul tetap membuka detail tugas, dan barisnya membawa ikon jenisnya", () => {
    const { container } = renderPanel();

    const judul = Array.from(container.querySelectorAll("button")).find((b) =>
      (b.textContent || "").includes("Enhancement homepage")
    ) as HTMLButtonElement;
    expect(judul).toBeTruthy();

    fireEvent.click(judul);
    expect(setSelectedTaskForDetail).toHaveBeenCalledWith(expect.objectContaining({ id: "t-1" }));
    expect(setIsTaskDetailModalOpen).toHaveBeenCalledWith(true);

    // #700 — ikon jenis baris (folder/dokumen) pindah ke KOLOM nama, di luar
    // tombol judul, jadi yang diperiksa barisnya, bukan tombolnya.
    const baris = judul.closest("div")?.parentElement as HTMLElement;
    expect(baris.querySelector("svg")).toBeTruthy();
  });
});

/**
 * #565 dulu mengunci `status  prioritas  nama` dalam SATU tombol, dengan alasan
 * "tidak ada tulisan kepotong" — panelnya yang melebar. #700 (12 Okt, pemilik
 * proyek menunjuk layar acuan berkolom): Roadmap dibaca sebagai tabel, jadi
 * keempatnya kolom sendiri. Kode tugas TETAP tidak tampil (#562).
 *
 * B1 (12 Okt, pemilik proyek menunjuk layar judul terpotong): konsekuensi yang
 * dulu ditarik dari "panel berlebar pasti" — memotong judul dengan `truncate`
 * dan menyimpan teks lengkapnya di `title=` — DICABUT. Yang panjang turun ke
 * baris dua, dan barisnya yang tumbuh. Konsekuensi yang sekarang diterima sadar:
 * 40 px (#608) bukan lagi tinggi SEMUA baris, melainkan LANTAINYA, dan posisi
 * vertikal panah dependensi tidak bisa lagi dihitung `indeks × 40`.
 */
describe("TimelinePanel — empat kolom pohon (#700)", () => {
  const barisTugas = (container: HTMLElement) => {
    const judul = Array.from(container.querySelectorAll("button")).find((b) =>
      (b.textContent || "").includes("Enhancement homepage")
    ) as HTMLElement;
    const kolomNama = judul.parentElement as HTMLElement;
    const baris = kolomNama.parentElement as HTMLElement;
    const chip = Array.from(baris.querySelectorAll("span.label-chip")) as HTMLElement[];
    const tanggal = Array.from(baris.querySelectorAll("span")).find(
      (s) => (s.textContent || "").trim() === "—"
    ) as HTMLElement;
    return { baris, kolomNama, judul, chip, tanggal };
  };

  const mendahului = (a: HTMLElement, b: HTMLElement) =>
    !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

  it("dibaca: nama, lalu status, lalu prioritas, lalu rentang tanggal", () => {
    const { container } = renderPanel();
    const { chip, tanggal } = barisTugas(container);

    expect(chip.map((c) => (c.textContent || "").trim())).toEqual(["In Progress", "High"]);
    expect(tanggal).toBeTruthy();
    expect(mendahului(chip[0], chip[1])).toBe(true);
    expect(mendahului(chip[1], tanggal)).toBe(true);
  });

  it("status dan prioritas duduk di kolomnya sendiri, bukan di dalam tombol judul", () => {
    const { container } = renderPanel();
    const { judul, baris, chip } = barisTugas(container);

    expect(judul.querySelector("span.label-chip")).toBeNull();
    // Kolom status/prioritas adalah anak langsung baris yang sama.
    for (const c of chip) expect(c.parentElement?.parentElement).toBe(baris);
  });

  it("nama tidak dipotong sama sekali: ia wrap, dan `title=` ikut dicabut", () => {
    const { container } = renderPanel();
    const { baris, judul } = barisTugas(container);

    expect(judul.className).not.toContain("truncate");
    expect(judul.className).toContain("break-words");
    // `title=` adalah penambal teks yang HILANG. Tidak ada yang hilang lagi,
    // jadi penambalnya ikut dicabut — kalau ia tinggal, itu tanda `truncate`
    // diam-diam masuk kembali.
    expect(judul.getAttribute("title")).toBeNull();
    expect(baris.className).toContain("w-full");
    expect(baris.className).not.toContain("w-max");
  });

  it("anak tertulis lebih kecil dari induknya, dan ukurannya tidak ditumpuk", () => {
    const { container } = renderPanel();
    const { judul } = barisTugas(container); // t-1 adalah ANAK dari p-1
    const induk = Array.from(container.querySelectorAll("button")).find((b) =>
      (b.textContent || "").includes("Onboarding NTB")
    ) as HTMLElement;

    // #824 — hierarki tetap: anak 10px, induk 11px, tanpa pasangan responsif.
    expect(judul.className).toMatch(/text-\[10px\]/);
    expect(induk.className).toMatch(/text-\[11px\]/);
    // SATU ukuran per elemen. `cn()` di repo ini hanyalah gabung spasi
    // (lib/utils.ts:4), jadi dua `text-[..]` akan dimenangkan oleh urutan
    // stylesheet, bukan oleh niat penulisnya — pelajaran #692.
    expect(judul.className.match(/(?:^|\s)text-\[\d+px\]/g)).toHaveLength(1);
    expect(induk.className.match(/(?:^|\s)text-\[\d+px\]/g)).toHaveLength(1);
  });

  it("panel hierarki punya lebar pasti, dengan lantai dan batas", () => {
    const { container } = renderPanel();
    const panel = Array.from(container.querySelectorAll("div")).find(
      (d) => /shrink-0/.test(d.className) && /border-r/.test(d.className)
    ) as HTMLElement;

    expect(panel).toBeTruthy();
    // Tanpa lantai dan batas, satu judul 200 karakter akan memakan papan Gantt —
    // alasan #566 memasang keduanya, dan alasannya tetap berlaku di #700.
    expect(panel.className).toMatch(/w-\[/);
    expect(panel.className).toMatch(/min-w-\[/);
    expect(panel.className).toMatch(/max-w-\[/);
  });

  it("chip prioritas ikut warna labelnya (#564)", () => {
    const { container } = renderPanel();
    const { chip } = barisTugas(container);

    expect(chip[1].className).toContain("label-chip");
    expect(chip[1].style.getPropertyValue("--lbr")).toBe(BAKU.priority.high);
  });
});

/**
 * #700 B1 — tinggi baris diukur dari isinya, bukan dipaku ke satu angka.
 *
 * KENAPA TEST INI ADA. Panel hierarki dan lajur Gantt adalah dua loop render
 * yang terpisah; yang membuat keduanya sejajar baris-per-baris hanyalah angka
 * tinggi yang sama. Begitu satu baris lebih tinggi dari angka itu dan kolom
 * lain tidak ikut, kerusakannya bukan di baris itu saja — SEMUA baris di
 * bawahnya bergeser, dan panah dependensi mulai menunjuk pekerjaan yang salah.
 *
 * jsdom tidak punya `ResizeObserver` dan tidak punya layout: `offsetHeight`
 * selalu 0. Karena itu stub di bawah yang mengirim entrinya, persis seperti
 * browser mengirimkannya setelah layout. Tanpa stub, komponen jatuh ke angka
 * lantainya — perilaku lama yang juga benar, dan itu dijaga test pertama.
 */
describe("TimelinePanel — tinggi baris diukur, bukan dipaku (#700 B1)", () => {
  class PengamatPalsu {
    els = new Set<Element>();
    cb: ResizeObserverCallback;
    constructor(cb: ResizeObserverCallback) {
      this.cb = cb;
      instans.add(this);
    }
    observe(el: Element) {
      this.els.add(el);
    }
    unobserve(el: Element) {
      this.els.delete(el);
    }
    disconnect() {
      this.els.clear();
    }
    kirim() {
      this.cb(
        [...this.els].map((el) => ({ target: el }) as ResizeObserverEntry),
        this as unknown as ResizeObserver
      );
    }
  }

  const asli = global.ResizeObserver;
  const instans = new Set<PengamatPalsu>();

  beforeEach(() => {
    instans.clear();
    global.ResizeObserver = PengamatPalsu as unknown as typeof ResizeObserver;
    // jsdom tidak mengenal `Element.scrollTo`, dan panel ini memanggilnya dari
    // efek auto-scroll 150 ms setelah mount. Test di bawah menunggu satu
    // keredupan, jadi efek itu sempat jalan dan melempar kalau dibiarkan.
    (Element.prototype as unknown as { scrollTo: () => void }).scrollTo = () => {};
  });

  afterEach(() => {
    global.ResizeObserver = asli;
  });

  /** Elemen yang DIAMATI pengukur = baris panel hierarki. Sisanya lajur Gantt. */
  const sepasangBaris = (container: HTMLElement, id: string) => {
    const pengamat = [...instans][0];
    const semua = Array.from(container.querySelectorAll(`[data-row-id="${id}"]`)) as HTMLElement[];
    const panel = semua.find((el) => pengamat?.els.has(el)) as HTMLElement;
    const gantt = semua.find((el) => el !== panel) as HTMLElement;
    return { pengamat, panel, gantt };
  };

  it("hanya panel hierarki yang mengukur dirinya, dan lantainya tetap 40 px (#608)", () => {
    const { container } = renderPanel();
    const { pengamat, panel, gantt } = sepasangBaris(container, "t-1");

    expect(panel).toBeTruthy();
    expect(gantt).toBeTruthy();
    // Dua kolom, SATU pengukur. Kalau lajur Gantt ikut diamati, keduanya akan
    // saling menulis dan tinggi baris tidak pernah berhenti bergerak.
    expect(pengamat?.els.has(panel)).toBe(true);
    expect(pengamat?.els.has(gantt)).toBe(false);
    expect(panel.style.minHeight).toBe("40px");
    expect(gantt.style.minHeight).toBe("");
  });

  it("tanpa hasil ukur, lajur Gantt duduk di angka lantainya — bukan di nol", () => {
    const { container } = renderPanel();
    const { panel, gantt } = sepasangBaris(container, "t-1");

    // Panel menyerahkan tingginya ke isi (`height: auto`) dengan lantai 40 px;
    // lajur Gantt memakai lantai yang sama sampai pengukuran pertama tiba.
    // Kalau lantainya hilang, baris grid jadi 0 px dan seluruh papan naik.
    expect(panel.style.height).toBe("auto");
    expect(gantt.style.height).toBe("40px");
  });

  it("nama yang turun ke baris dua ikut menaikkan lajur Gantt, bukan hanya panelnya", async () => {
    const { container } = renderPanel();
    const { pengamat, panel, gantt } = sepasangBaris(container, "t-1");

    Object.defineProperty(panel, "offsetHeight", { value: 64, configurable: true });
    act(() => {
      pengamat.kirim();
    });

    await waitFor(() => expect(gantt.style.height).toBe("64px"));
    expect(panel.style.height).not.toBe("40px");
  });
});

/**
 * #700 B3 — ikon kolom nama adalah ikon JENIS ISU baris itu, bukan bentuk
 * generik "folder untuk epik, dokumen untuk tugas" yang saya pilih di #700.
 * Pemilik proyek 12 Okt, menunjuk panel hierarki: "ini harusnya label issue nya
 * donk, bukan icon ini. ganti icon issue nya berdasarkan issue nya".
 *
 * Yang dikunci di sini bukan nama ikonnya (itu hak Master Data), melainkan
 * SUMBERNYA: baris `issue_type` yang sama menggerakkan ikon DAN warnanya, jadi
 * mengubah ikon di menu Master Data mengubah Roadmap tanpa menyentuh kode.
 * Warna dipakai sebagai bukti karena `Folder`/`FileText` lama membawa warnanya
 * lewat kelas, bukan lewat gaya inline dari master data.
 */
describe("TimelinePanel — ikon kolom nama ikut jenis isu (Master Data, #700 B3)", () => {
  const master: any[] = [
    {
      id: "it-1",
      type: "issue_type",
      label: "Task",
      code: "task",
      icon: "Bug",
      color: "#EF4444",
    },
  ];

  const renderDenganMaster = () =>
    render(
      <TimelinePanel
        tasks={[epic, tugas]}
        selectedProject={{ id: "proj-1", name: "Wondr" } as any}
        updateTaskField={async () => {}}
        setSelectedTaskForDetail={setSelectedTaskForDetail}
        setIsTaskDetailModalOpen={setIsTaskDetailModalOpen}
        currentUser={{ id: "u-1", role: "admin" }}
        masterData={master}
      />
    );

  it("ikonnya memakai warna baris master data jenisnya sendiri", () => {
    const { container } = renderDenganMaster();
    const judul = Array.from(container.querySelectorAll("button")).find((b) =>
      (b.textContent || "").includes("Enhancement homepage")
    ) as HTMLElement;
    const kolomNama = judul.parentElement as HTMLElement;
    const ikon = kolomNama.querySelector("svg") as SVGSVGElement;

    expect(ikon).toBeTruthy();
    // #EF4444 dari master data, bukan `text-primary`/`text-content-subtle` lama.
    expect(ikon.getAttribute("style") || "").toMatch(/239, 68, 68|#ef4444/i);
  });

  it("tanpa master data pun ikonnya tetap ada — bukan teks kosong", () => {
    const { container } = renderPanel();
    const judul = Array.from(container.querySelectorAll("button")).find((b) =>
      (b.textContent || "").includes("Enhancement homepage")
    ) as HTMLElement;

    expect((judul.parentElement as HTMLElement).querySelector("svg")).toBeTruthy();
  });
});

/**
 * #700 B2 (12 Okt, "perbaiki teks pada batang Gantt yang terpotong") lalu
 * **B4** (12 Okt juga, pemilik proyek menunjuk hasil B2: "ini ke lewat batas ...
 * brave nya itu kelwat dari batas").
 *
 * B2 membaca keluhannya sebagai "jangan memotong", dan jawabannya melepas
 * `overflow-hidden` dari batang: judul yang panjang sekarang berjalan MELEWATI
 * ujung kanannya. Pemilik proyek menolak bagian itu. Dua permintaannya
 * sebenarnya bukan hal yang sama:
 *
 *   1. tidak ada teks yang terpotong, dan
 *   2. tidak ada teks yang melewati batas batangnya.
 *
 * Keduanya ketemu di satu tempat: judul TURUN KE BARIS DUA di dalam batang
 * (aturan B1, diterapkan ke batang), batangnya boleh menumpang tinggi barisnya,
 * dan kalau masih tidak muat pun judulnya TIDAK DIGAMBAR — bukan dipotong. Yang
 * memotong bukan lagi batang (tooltip-nya duduk di dalam batang dan akan ikut
 * terpotong), melainkan kotak label di dalamnya.
 */
describe("TimelinePanel — judul batang wrap di dalam, tidak melewati batas (#700 B4)", () => {
  const JUDUL = "Penyesuaian kode cabang sesuai dengan BRAVE";

  class PengamatPalsu {
    els = new Set<Element>();
    cb: ResizeObserverCallback;
    constructor(cb: ResizeObserverCallback) {
      this.cb = cb;
      instans.add(this);
    }
    observe(el: Element) {
      this.els.add(el);
    }
    unobserve(el: Element) {
      this.els.delete(el);
    }
    disconnect() {
      this.els.clear();
    }
    kirim() {
      this.cb(
        [...this.els].map((el) => ({ target: el }) as ResizeObserverEntry),
        this as unknown as ResizeObserver
      );
    }
  }

  const asli = global.ResizeObserver;
  const instans = new Set<PengamatPalsu>();

  beforeEach(() => {
    instans.clear();
    global.ResizeObserver = PengamatPalsu as unknown as typeof ResizeObserver;
    (Element.prototype as unknown as { scrollTo: () => void }).scrollTo = () => {};
  });

  afterEach(() => {
    global.ResizeObserver = asli;
  });

  const papan = () => {
    const { container } = render(
      <TimelinePanel
        tasks={[
          {
            id: "t-9",
            title: JUDUL,
            key: "WMIR-999",
            status: "To Do",
            type: "Task",
            projectId: "proj-1",
            startDate: "2026-09-09",
            endDate: "2026-09-17",
          } as any,
        ]}
        selectedProject={{ id: "proj-1", name: "Wondr" } as any}
        updateTaskField={async () => {}}
        setSelectedTaskForDetail={setSelectedTaskForDetail}
        setIsTaskDetailModalOpen={setIsTaskDetailModalOpen}
        currentUser={{ id: "u-1", role: "admin" }}
      />
    );
    const batang = container.querySelector(".gantt-bar") as HTMLElement;
    const kotak = container.querySelector("[data-batang-id]") as HTMLElement;
    const label = Array.from(batang.querySelectorAll("span")).find(
      (s) => (s.textContent || "").trim() === JUDUL
    ) as HTMLElement;
    // Bukan instans pertama: komponen ini punya pengukur lain (kepala papan).
    // Yang dicari adalah yang benar-benar mengamati kotak label batang.
    const pengamat = [...instans].find((o) => o.els.has(kotak));
    return { batang, kotak, label, pengamat };
  };

  it("judulnya boleh tumbuh ke bawah, bukan memanjang ke kanan", () => {
    const { label } = papan();

    // `whitespace-nowrap` adalah kelas yang membuat B2 meluber: teks satu baris
    // yang lebih panjang dari batangnya tidak punya pilihan selain keluar.
    expect(label).toBeTruthy();
    expect(label.className).not.toContain("whitespace-nowrap");
    expect(label.className).not.toContain("truncate");
    expect(label.className).toContain("break-words");
  });

  it("yang memegang batas adalah kotak label, bukan batangnya", () => {
    const { batang, kotak } = papan();

    // Batang TETAP tidak boleh memakai `overflow-hidden` — bukan untuk judul,
    // melainkan karena tooltip tanggalnya duduk di dalam batang (`-top-12`).
    expect(kotak).toBeTruthy();
    expect(kotak.className).toContain("overflow-hidden");
    expect(kotak.className).toContain("min-w-0");
    expect(batang.className).not.toContain("overflow-hidden");
  });

  it("batang tidak boleh lebih tinggi dari barisnya sendiri", () => {
    const { batang } = papan();

    // Lantai baris 40 px (#608); tanpa batas ini batang yang tumbuh ke baris
    // tiga akan terpotong DIAM-DIAM oleh barisnya (barisnya `overflow-hidden`).
    expect(batang.style.maxHeight).toBe("38px");
  });

  it("kalau tetap tidak muat, judulnya padam — bukan terpotong", async () => {
    const { label, kotak, pengamat } = papan();

    expect(label.className).not.toContain("invisible");

    Object.defineProperty(kotak, "clientHeight", { value: 30, configurable: true });
    Object.defineProperty(kotak, "scrollHeight", { value: 60, configurable: true });
    act(() => {
      pengamat!.kirim();
    });
    await waitFor(() => expect(label.className).toContain("invisible"));

    // Diseret melebar: muat lagi, judulnya hidup lagi. `invisible` menahan
    // layoutnya, jadi pengukuran berikutnya masih bisa dibandingkan.
    Object.defineProperty(kotak, "scrollHeight", { value: 30, configurable: true });
    act(() => {
      pengamat!.kirim();
    });
    await waitFor(() => expect(label.className).not.toContain("invisible"));
  });
});

describe("Roadmap #916", () => {
  it("menampilkan PIC dan melipat anak tanpa membuka detail", async () => {
    const { getByTitle, container, getByText } = render(
      <TimelinePanel
        tasks={[epic, { ...tugas, assigneeId: "u1", assignees: ["ani@example.test"] }]}
        projectMembers={[{ uid: "u1", displayName: "Ani Dewi", email: "ani@example.test" } as any]}
        selectedProject={{ id: "proj-1", name: "Wondr" } as any}
        updateTaskField={async () => {}}
        setSelectedTaskForDetail={setSelectedTaskForDetail}
        setIsTaskDetailModalOpen={setIsTaskDetailModalOpen}
      />
    );
    getByText("PIC");
    expect(getByTitle("Ani Dewi").textContent).toBe("AD");
    expect(container.querySelectorAll(".lucide-user-round")).toHaveLength(1);
    const toggle = container
      .querySelector("button[aria-expanded] .lucide-list-tree")!
      .closest("button")!;
    expect(toggle.textContent).toBe("1");
    setSelectedTaskForDetail.mockClear();
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    await waitFor(() => expect(container.querySelector('[title="Ani Dewi"]')).toBeNull());
    fireEvent.click(toggle);
    getByTitle("Ani Dewi");
    expect(setSelectedTaskForDetail).not.toHaveBeenCalled();
  });
});
