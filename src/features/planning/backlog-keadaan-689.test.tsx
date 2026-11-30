/** @jest-environment jsdom */
/**
 * #689 butir (g) — Planning.
 *
 * Dua hal diuji di sini, dan keduanya soal keadaan, bukan selera:
 *
 * 1. Pengelompokan induk-anak dibangun sekali (`BacklogSection/index.tsx:41-45`
 *    dulu menyaring ulang SELURUH backlog untuk setiap epik yang dirender).
 *    Yang dikunci: setiap kartu muncul TEPAT SEKALI, di bawah kelompok yang
 *    benar — jadi penyederhanaan itu bukan pembuangan baris.
 * 2. "Belum ada tugas di Backlog" sebelumnya dipakai untuk dua keadaan berbeda:
 *    backlog yang memang kosong, dan backlog yang habis memakan pencariannya
 *    sendiri. Penggunanya tidak bisa membedakan "tidak ada kerja" dari
 *    "saringan saya terlalu sempit".
 */
import React from "react";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";

import { BacklogSection } from "./BacklogSection";
import type { MasterData, Task } from "../../types";

const tugas = (id: string, tambahan: Partial<Task> = {}): Task =>
  ({
    id,
    projectId: "p1",
    key: `LAN-${id}`,
    title: `Judul ${id}`,
    type: "task",
    status: "todo",
    priority: "Medium",
    createdAt: new Date(),
    updatedAt: new Date(),
    ...tambahan,
  }) as Task;

const masterData: MasterData[] = [
  { id: "p1m", type: "priority", code: "high", label: "High", order: 1 } as MasterData,
];

const Benang: React.FC = () => null;

const pasang = (tasks: Task[]) => {
  const terender: string[] = [];
  const renderDraggableTask = (task: Task) => {
    terender.push(task.id);
    return <Benang key={task.id} />;
  };
  render(
    <BacklogSection
      tasks={tasks}
      masterData={masterData}
      renderDraggableTask={renderDraggableTask}
      canEditPlanning
      onAddSprint={() => {}}
    />
  );
  return terender;
};

describe("#689 keadaan Backlog di Planning", () => {
  beforeEach(async () => {
    const { default: i18n } = await import("../../i18n");
    await i18n.changeLanguage("id");
  });
  afterEach(cleanup);

  it("setiap kartu muncul tepat sekali, di kelompoknya masing-masing", () => {
    const tasks = [
      tugas("epic-1", { type: "epic" }),
      tugas("epic-2", { type: "epic" }),
      tugas("anak-1a", { parentId: "epic-1" }),
      tugas("anak-1b", { parentId: "epic-1" }),
      tugas("anak-2a", { parentId: "epic-2" }),
      tugas("mandiri-1"),
      // #812 — anak yang induknya BUKAN epik dan tidak ada di backlog dulu
      // tidak dirender sama sekali (temuan lama E11 #689); sekarang ia jatuh
      // ke kelompok "Backlog Mandiri" bersama tugas tanpa induk.
      tugas("yatim", { parentId: "epic-hilang" }),
    ];

    const terender = pasang(tasks);

    // Kelompok default TERTUTUP (permintaan pemilik 15 Okt): kartu baru dirender
    // sesudah penggunanya membuka kelompoknya, jadi buka dulu sebelum menghitung.
    // `terender` mencatat setiap render (kartu yang sudah terbuka ikut terdorong
    // ulang pada render berikutnya), maka yang dibandingkan himpunan uniknya.
    expect(terender).toEqual([]);
    fireEvent.click(screen.getByText("Judul epic-1"));
    fireEvent.click(screen.getByText("Judul epic-2"));
    fireEvent.click(screen.getByText("Backlog Mandiri"));

    expect([...new Set(terender)].sort()).toEqual(
      ["anak-1a", "anak-1b", "anak-2a", "mandiri-1", "yatim"].sort()
    );
    expect(terender).not.toContain("epic-1");
  });

  it("#884 menampilkan hasil bertingkat dan memulihkan kelompok setelah pencarian dikosongkan", () => {
    const terender = pasang([
      tugas("epic", { type: "epic" }),
      tugas("other-epic", { type: "epic" }),
      tugas("induk", { parentId: "epic" }),
      tugas("cocok", { title: "Fixing experience", parentId: "induk", priority: "high" }),
      tugas("saudara", { parentId: "induk" }),
      tugas("other", { parentId: "other-epic" }),
    ]);
    fireEvent.click(screen.getByText("Judul other-epic"));
    const search = screen.getByPlaceholderText("Cari tugas backlog...");
    terender.length = 0;
    fireEvent.change(search, { target: { value: "  fixing " } });
    expect(terender).toEqual(["induk", "cocok"]);
    expect(screen.queryByText("Judul other-epic")).not.toBeInTheDocument();

    terender.length = 0;
    fireEvent.change(search, { target: { value: "" } });
    expect(terender).toEqual(["other"]);
    expect(screen.getByText("Judul epic")).toBeInTheDocument();
  });

  it("#884 membuka hasil prioritas berkode dan label lama, termasuk subtask mandiri", () => {
    const terender = pasang([
      tugas("induk"),
      tugas("kode", { parentId: "induk", priority: "high" }),
      tugas("label", { parentId: "induk", priority: "High" }),
      tugas("saudara", { parentId: "induk" }),
    ]);
    fireEvent.click(screen.getByText(/semua prioritas/i));
    fireEvent.click(screen.getByText("High"));
    expect(terender).toEqual(["induk", "kode", "label"]);
    expect(screen.queryByTestId("backlog-tidak-cocok")).not.toBeInTheDocument();
  });

  it("backlog yang memang kosong disebut kosong", () => {
    pasang([]);
    expect(screen.getByTestId("backlog-kosong")).toHaveTextContent("Belum ada tugas di Backlog");
    expect(screen.queryByTestId("backlog-tidak-cocok")).toBeNull();
  });

  it("pencarian yang menghabiskan daftar tidak disebut backlog kosong", () => {
    pasang([tugas("mandiri-1"), tugas("mandiri-2")]);

    fireEvent.change(screen.getByPlaceholderText("Cari tugas backlog..."), {
      target: { value: "tidak-ada-yang-ini" },
    });

    expect(screen.getByTestId("backlog-tidak-cocok")).toHaveTextContent(
      "Tidak ada tugas di Backlog yang cocok"
    );
    expect(screen.queryByTestId("backlog-kosong")).toBeNull();
  });

  it("filter prioritas yang tidak cocok juga disebut saringan, bukan kekosongan", () => {
    const terender = pasang([tugas("mandiri-1", { priority: "Medium" })]);
    fireEvent.click(screen.getByText("Backlog Mandiri"));
    expect(terender).toEqual(["mandiri-1"]);
    expect(screen.queryByTestId("backlog-tidak-cocok")).toBeNull();
  });
});
