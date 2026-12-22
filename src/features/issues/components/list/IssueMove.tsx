import React, { createContext, useContext, useEffect, useRef, useState } from "react";
import { GripVertical, MoveRight, ArrowUpToLine } from "lucide-react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Modal } from "../../../../components/ui/Modal";
import {
  listMoveTargets,
  moveIssue,
  type Target,
  type Position,
  type Move,
} from "../../services/issues.service";
import { kunciJenisIsu } from "../../../../lib/jenisIsu";
import type { MasterData, Task } from "../../../../types";

type Props = {
  projectId?: string;
  tasks: Task[];
  master: MasterData[];
  expand: (id: string) => void;
  refresh: () => void;
  children: React.ReactNode;
};
const Context = createContext<{
  start: (event: React.DragEvent, task: Task) => void;
  stop: () => void;
  choose: (task: Task) => void;
  busy: boolean;
} | null>(null);

export function MoveHandle({
  task,
  mobile = false,
  onChoose,
}: {
  task: Task;
  mobile?: boolean;
  onChoose?: () => void;
}) {
  const context = useContext(Context);
  const { t } = useTranslation();
  if (!context) return null;
  const label = t("issueMove.handle", { title: task.title });
  return (
    <button
      type="button"
      title={mobile || onChoose ? label : t("issueMove.hint")}
      aria-label={label}
      disabled={context.busy}
      draggable={!onChoose && !mobile && !context.busy}
      onDragStart={(e) => context.start(e, task)}
      onDragEnd={context.stop}
      onClick={(e) => {
        e.stopPropagation();
        onChoose?.();
        context.choose(task);
      }}
      className={
        onChoose
          ? "flex w-full items-center gap-2 px-3 py-1.5 text-xs text-content-body hover:bg-surface-muted"
          : "inline-flex min-h-7 w-full items-center justify-center rounded text-content-muted hover:bg-surface-muted hover:text-primary focus-visible:outline-primary sm:cursor-grab sm:active:cursor-grabbing"
      }
    >
      {onChoose ? (
        <>
          <MoveRight className="size-3.5" />
          {t("issueMove.menu")}
        </>
      ) : mobile ? (
        <MoveRight className="size-4" />
      ) : (
        <GripVertical className="size-[17px]" />
      )}
    </button>
  );
}

function validTarget(
  source: Target,
  target: Target,
  position: Position,
  byId: Map<string, Target>,
  isEpic: boolean
) {
  if (source.id === target.id) return false;
  let id = position === "inside" ? target.id : target.parentId;
  if (isEpic && id) return false;
  const seen = new Set([source.id]);
  while (id) {
    if (seen.has(id)) return false;
    seen.add(id);
    id = byId.get(id)?.parentId;
  }
  return true;
}

export function IssueMoves({ projectId, tasks, master, expand, refresh, children }: Props) {
  const { t } = useTranslation();
  const [source, choose] = useState<Task | null>(null);
  const [options, setOptions] = useState<Target[] | null>(null);
  const [query, setQuery] = useState("");
  const [position, setPosition] = useState<Position>("inside");
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const drag = useRef<Task | null>(null);
  const origin = useRef<HTMLElement | null>(null);
  const startX = useRef(0);
  const row = useRef<HTMLElement | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const frame = useRef<number | undefined>(undefined);
  const last = useRef(0);
  const alive = useRef(true);
  const latest = useRef(refresh);
  latest.current = refresh;
  const epic = (task: Task) => kunciJenisIsu(master, task.type) === "epic";
  const local = React.useMemo(() => new Map(tasks.map((task) => [task.id, task])), [tasks]);
  const byId = React.useMemo(() => new Map(options?.map((item) => [item.id, item])), [options]);
  const parentOption = source?.parentId ? byId.get(source.parentId) : undefined;
  const reset = () => {
    if (row.current) delete row.current.dataset.drop;
    row.current = null;
    window.clearTimeout(timer.current);
    if (frame.current !== undefined) cancelAnimationFrame(frame.current);
    frame.current = undefined;
  };
  const stop = () => {
    reset();
    drag.current = null;
    origin.current = null;
  };
  useEffect(() => {
    alive.current = true;
    const cancel = (event: KeyboardEvent) => {
      if (event.key === "Escape") stop();
    };
    window.addEventListener("keydown", cancel);
    return () => {
      alive.current = false;
      stop();
      window.removeEventListener("keydown", cancel);
    };
  }, []);
  useEffect(() => {
    if (!source || !projectId) return;
    let active = true;
    listMoveTargets(projectId)
      .then((result) => {
        if (active) setOptions(result.data);
      })
      .catch(() => {
        if (active) {
          choose(null);
          toast.error(t("issueMove.failed"));
        }
      });
    return () => {
      active = false;
    };
  }, [source, projectId, t]);

  async function save(input: Move, undo = false) {
    if (!alive.current || saving.current || !projectId) return;
    saving.current = true;
    setBusy(true);
    try {
      const result = await moveIssue(projectId, input);
      if (!alive.current) return;
      const data = result.data;
      choose(null);
      const path = new Set<string>();
      let parent: string | null | undefined = data.parentId;
      while (parent && !path.has(parent)) {
        path.add(parent);
        expand(parent);
        parent = byId.get(parent)?.parentId ?? local.get(parent)?.parentId;
      }
      latest.current();
      toast.success(
        t(undo ? "issueMove.restored" : "issueMove.saved"),
        undo
          ? {}
          : {
              duration: 10000,
              action: { label: t("issueMove.undo"), onClick: () => void save(data.undo, true) },
            }
      );
    } catch (error) {
      if (!alive.current) return;
      const reason = (error as { data?: { reason?: string } }).data?.reason;
      const errors: Record<string, string> = {
        cycle: t("issueMove.cycle"),
        epic: t("issueMove.epic"),
        denied: t("issueMove.denied"),
        stale: t("issueMove.stale"),
        dates: t("issueMove.dates"),
        unchanged: t("issueMove.unchanged"),
      };
      toast.error(errors[reason || ""] || t("issueMove.failed"));
      if (reason === "stale") {
        choose(null);
        latest.current();
      }
    } finally {
      saving.current = false;
      if (alive.current) setBusy(false);
    }
  }
  function move(task: Task, target: Target | null, where: Position | "root") {
    void save({
      id: task.id,
      parentId: task.parentId || null,
      version: (task as Task & { version?: number }).version,
      targetId: target?.id ?? null,
      targetParentId: target?.parentId || null,
      position: where,
    });
  }
  function start(event: React.DragEvent, task: Task) {
    if (saving.current || !projectId) {
      event.preventDefault();
      return;
    }
    drag.current = task;
    startX.current = event.clientX || 0;
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", task.key || task.title);
    const tr = event.currentTarget.closest("tr");
    origin.current = tr;
    if (tr) event.dataTransfer.setDragImage(tr, 12, 12);
  }
  function hit(event: React.DragEvent) {
    let tr = (event.target as HTMLElement).closest<HTMLElement>("[data-issue-id]");
    // Include the page gutter beside the original row, even outside the scroll box.
    if (!tr && origin.current && drag.current?.parentId) {
      const bounds = origin.current.getBoundingClientRect();
      if (
        event.clientX >= bounds.left - 48 &&
        event.clientX <= bounds.left &&
        event.clientY >= bounds.top &&
        event.clientY < bounds.bottom &&
        startX.current - event.clientX >= 10
      )
        tr = origin.current;
    }
    const target = tr && local.get(tr.dataset.issueId || "");
    const task = drag.current;
    if (!tr || !target || !task) return null;
    if (startX.current - event.clientX >= 10 && task.parentId) {
      const parent = local.get(task.parentId);
      if (
        !parent ||
        (target.id !== task.id && target.id !== parent.id) ||
        !validTarget(task, parent, "after", local, epic(task))
      )
        return null;
      return { tr, target: parent, task, where: "after" as const, lift: true };
    }
    const rect = tr.getBoundingClientRect();
    // Straight up/down can only reorder siblings. Drag right from the grip to nest.
    const nest = !epic(task) && event.clientX - startX.current >= 72;
    if (!nest && (task.parentId || null) !== (target.parentId || null)) return null;
    const where: Position = nest
      ? "inside"
      : event.clientY < rect.top + rect.height / 2
        ? "before"
        : "after";
    return validTarget(task, target, where, local, epic(task)) ? { tr, target, task, where } : null;
  }
  function over(event: React.DragEvent<HTMLDivElement>, box: HTMLElement) {
    if (!drag.current) return;
    const found = hit(event);
    if (!found) {
      reset();
      return;
    }
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    const { tr, target, where } = found;
    const marker = found.lift ? "lift" : where;
    if (row.current !== tr || tr.dataset.drop !== marker) {
      reset();
      row.current = tr;
      tr.dataset.drop = marker;
      if (where === "inside") timer.current = window.setTimeout(() => expand(target.id), 600);
    }
    last.current = Date.now();

    const bounds = box.getBoundingClientRect();
    const step =
      event.clientY < bounds.top + 52 ? -10 : event.clientY > bounds.bottom - 44 ? 10 : 0;
    if (frame.current !== undefined) cancelAnimationFrame(frame.current);
    if (step && !found.lift) {
      const scroll = () => {
        if (!drag.current || Date.now() - last.current > 400) return;
        box.scrollTop += step;
        frame.current = requestAnimationFrame(scroll);
      };
      frame.current = requestAnimationFrame(scroll);
    }
  }
  function drop(event: React.DragEvent) {
    if (!drag.current) return;
    event.preventDefault();
    const found = hit(event);
    stop();
    if (found) move(found.task, found.target, found.where);
  }
  const matches =
    source && options
      ? options.filter(
          (item) =>
            (item.taskKey + " " + item.title).toLowerCase().includes(query.trim().toLowerCase()) &&
            validTarget(source, item, position, byId, epic(source))
        )
      : null;
  const [limit, setLimit] = useState(50);
  return (
    <Context.Provider
      value={{
        start,
        stop,
        busy,
        choose: (task) => {
          setQuery("");
          setOptions(null);
          setLimit(50);
          setPosition(epic(task) ? "after" : "inside");
          choose(task);
        },
      }}
    >
      <div
        className="contents"
        onDragOver={(event) => {
          const box =
            (event.target as HTMLElement).closest<HTMLElement>("[data-issue-scroll]") ??
            origin.current?.closest<HTMLElement>("[data-issue-scroll]");
          if (box) over(event, box);
          else if (drag.current) reset();
        }}
        onDrop={drop}
        onDragLeave={(event) => {
          if (
            !(event.relatedTarget instanceof Node) ||
            !event.currentTarget.contains(event.relatedTarget)
          )
            reset();
        }}
      >
        {children}
      </div>
      {source && (
        <Modal
          isOpen
          title={t("issueMove.handle", { title: source.title })}
          onClose={() => choose(null)}
        >
          <div className="space-y-3">
            {parentOption && validTarget(source, parentOption, "after", byId, epic(source)) && (
              <button
                type="button"
                disabled={busy}
                className="flex items-center gap-2 text-primary"
                onClick={() => move(source, parentOption, "after")}
              >
                <ArrowUpToLine className="size-4" />
                {t("issueMove.lift")}
              </button>
            )}
            {source.parentId && (
              <button
                type="button"
                disabled={busy}
                className="flex items-center gap-2 text-primary"
                onClick={() => move(source, null, "root")}
              >
                <ArrowUpToLine className="size-4" />
                {t("issueMove.root")}
              </button>
            )}
            <select
              aria-label={t("issueMove.position")}
              className="w-full rounded border border-border-divider bg-surface p-2 text-content-body"
              value={position}
              onChange={(e) => setPosition(e.target.value as Position)}
            >
              {!epic(source) && <option value="inside">{t("issueMove.inside")}</option>}
              <option value="before">{t("issueMove.before")}</option>
              <option value="after">{t("issueMove.after")}</option>
            </select>
            <input
              autoFocus
              className="w-full rounded border border-border-divider bg-surface p-2 text-content-body"
              aria-label={t("issueMove.search")}
              placeholder={t("issueMove.search")}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setLimit(50);
              }}
            />
            <div className="max-h-72 overflow-auto">
              {!matches ? (
                <p role="status">{t("issueMove.loading")}</p>
              ) : !matches.length ? (
                <p>{t("issueMove.empty")}</p>
              ) : (
                matches.slice(0, limit).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    disabled={busy}
                    className="flex w-full gap-2 rounded px-2 py-2 text-left hover:bg-surface-muted"
                    onClick={() => move(source, item, position)}
                  >
                    <span className="shrink-0 text-content-muted">{item.taskKey}</span>
                    {item.title}
                  </button>
                ))
              )}
              {matches && matches.length > limit && (
                <button type="button" className="text-primary" onClick={() => setLimit(limit + 50)}>
                  {t("issueMove.more")}
                </button>
              )}
            </div>
          </div>
        </Modal>
      )}
    </Context.Provider>
  );
}
