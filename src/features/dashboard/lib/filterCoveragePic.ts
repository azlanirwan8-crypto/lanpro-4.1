import type { MasterData, Task, UserProfile } from "../../../types";
import { adalahTugasMilikSaya, kunciAssigneeOrang } from "../../../lib/tugasSaya";
import { statusSelesai } from "../../../lib/statusSelesai";
import type { CoverageRow } from "./summarizeCoverage";

export type CoveragePicCard = "sprint" | "release" | "priority" | "type" | "status";

export interface CoveragePicSelection {
  projectId?: string;
  cards: Partial<Record<CoveragePicCard, string>>;
}

export function updateCoveragePicSelection(
  previous: CoveragePicSelection,
  projectId: string | undefined,
  card: CoveragePicCard,
  picId: string
): CoveragePicSelection {
  const cards = previous.projectId === projectId ? { ...previous.cards } : {};
  if (picId) cards[card] = picId;
  else delete cards[card];
  return { projectId, cards };
}

export function coveragePicKey(member: UserProfile) {
  const { id, email } = kunciAssigneeOrang(member);
  return id[0] ?? email ?? "";
}

export function selectCoveragePic<T extends Task>(issues: T[], member?: UserProfile): T[] {
  return member ? issues.filter((issue) => adalahTugasMilikSaya(issue, member)) : issues;
}

export function filterCoverageRows(
  rows: CoverageRow[],
  member?: UserProfile,
  masterData?: MasterData[]
) {
  if (!member) return rows;
  return rows.map((row) => {
    const segments = row.segments
      .map((segment) => ({ ...segment, issues: selectCoveragePic(segment.issues, member) }))
      .filter((segment) => segment.issues.length);
    const tasks = segments
      .filter((segment) => segment.key !== "epic")
      .flatMap((segment) => segment.issues);
    return {
      ...row,
      segments,
      total: tasks.length,
      done: tasks.filter((task) => statusSelesai(task.status, masterData)).length,
      epics: segments.find((segment) => segment.key === "epic")?.issues.length ?? 0,
    };
  });
}
