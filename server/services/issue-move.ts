import type { z } from "zod";
import type { moveBody } from "../controllers/issue-move.controller";
type Input = z.infer<typeof moveBody>;
export interface MoveRow {
  id: string;
  parentId: string | null;
  type: string;
  orderIndex: number;
  version: number;
  reporterId?: string;
  assigneeId?: string;
  sprintId: string | null;
  startDate: string | null;
  endDate: string | null;
}

const failure = (status: number, error: string) => ({ status, error }) as const;

export function planMove(
  rows: MoveRow[],
  input: Input,
  editable: (row: MoveRow) => boolean,
  epic: (type: string) => boolean
) {
  const byId = new Map(rows.map((r) => [r.id, r]));
  const source = byId.get(input.id);
  if (!source || !editable(source)) return failure(403, "denied");
  const oldParent = source.parentId || null;
  if (
    input.parentId !== oldParent ||
    (input.version !== undefined && source.version !== input.version)
  )
    return failure(409, "stale");
  const target = input.targetId ? byId.get(input.targetId) : undefined;
  if (input.position === "root" ? input.targetId !== null : !target) return failure(409, "stale");
  if (target === source) return failure(400, "cycle");
  if ((target?.parentId || null) !== input.targetParentId) return failure(409, "stale");
  const parentId = input.position === "inside" ? target!.id : target?.parentId || null;
  if (parentId && epic(source.type)) return failure(400, "epic");
  const visited = new Set([source.id]);
  let cursor = parentId;
  while (cursor) {
    if (visited.has(cursor)) return failure(400, "cycle");
    visited.add(cursor);
    const ancestor = byId.get(cursor);
    if (!ancestor) return failure(409, "stale");
    cursor = ancestor.parentId || null;
  }
  const old = rows.filter((r) => (r.parentId || null) === oldParent);
  const at = old.indexOf(source);
  const anchor = old[at + 1] ?? old[at - 1] ?? (oldParent ? byId.get(oldParent) : undefined);
  if (oldParent && !anchor) return failure(409, "stale");
  const undo: Input = {
    id: source.id,
    parentId,
    version: source.version + 1,
    targetId: anchor?.id ?? null,
    targetParentId: anchor?.parentId || null,
    position: old[at + 1] ? "before" : old[at - 1] ? "after" : oldParent ? "inside" : "root",
  };
  const siblings = rows.filter((r) => r !== source && (r.parentId || null) === parentId);
  const index =
    input.position === "before" || input.position === "after"
      ? siblings.indexOf(target!) + (input.position === "after" ? 1 : 0)
      : siblings.length;
  if (oldParent === parentId && index === at) return failure(400, "unchanged");
  // Prefer an empty integer slot. Only shift a contiguous run when existing indices collide.
  const prev = siblings[index - 1],
    next = siblings[index];
  let orderIndex = prev ? Number(prev.orderIndex) + 1 : next ? Number(next.orderIndex) - 1 : 0;
  const shifts: { id: string; orderIndex: number }[] = [];
  if (prev && next && orderIndex >= next.orderIndex) {
    const run = (direction: 1 | -1) => {
      const updates: typeof shifts = [];
      let slot = direction === 1 ? orderIndex : Number(next.orderIndex) - 1;
      for (let i = direction === 1 ? index : index - 1; siblings[i]; i += direction) {
        const row = siblings[i];
        if ((row.orderIndex - slot) * direction > 0) break;
        if (!editable(row)) return null;
        slot += direction;
        updates.push({ id: row.id, orderIndex: slot });
      }
      return updates;
    };
    const right = run(1);
    const left = run(-1);
    if (!right && !left) return failure(403, "denied");
    if (left && (!right || left.length < right.length)) {
      orderIndex = Number(next.orderIndex) - 1;
      shifts.push(...left);
    } else shifts.push(...right!);
  }
  return { source, parentId, orderIndex, shifts, undo };
}
