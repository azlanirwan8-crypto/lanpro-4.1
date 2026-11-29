import { readFileSync } from "node:fs";
import { join } from "node:path";

const baca = (relatif: string) => readFileSync(join(process.cwd(), relatif), "utf8");

describe("#885–#887 — filter status Poin Diskusi", () => {
  it("Pending adalah bawaan dan pilihan Done terpisah di kepala papan", () => {
    const papan = baca("src/features/meeting-notes/DiscussionPointsTable.tsx");
    const kepala = baca("src/features/meeting-notes/components/BagianPapan.tsx");

    expect(papan).toMatch(/useState<"pending" \| "completed">\("pending"\)/);
    expect(papan).toMatch(/status: statusFilter/);
    expect(kepala).toMatch(/\(\["pending", "completed"\] as const\)/);
    expect(kepala).toMatch(/statusPending/);
    expect(kepala).toMatch(/statusDone/);
  });

  it("status divalidasi dan diterapkan pada kueri serta pagination", () => {
    const skema = baca("server/schemas/discussion-points.schema.ts");
    const rute = baca("server/routes/discussion-points.routes.ts");
    const repo = baca("server/repositories/discussion-points.repository.ts");
    const layanan = baca("src/services/meetingService.ts");

    expect(skema).toMatch(/status:\s*z\.enum\(\["pending", "completed"\]\)/);
    expect(rute).toMatch(/req\.query\.status/);
    expect(repo).toMatch(/AND status = \?/);
    expect(repo).toMatch(/findByMeetingIdPaged[\s\S]*status/);
    expect(layanan).toMatch(/params\.set\("status",\s*options\.status\)/);
  });
});
