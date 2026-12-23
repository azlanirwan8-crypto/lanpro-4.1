import { useMemo, useState } from "react";
import { Bug, ArrowRight } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Card } from "../../../components/ui/CoreUI";
import { Modal } from "../../../components/ui/Modal";
import { kunciJenisIsu } from "../../../lib/jenisIsu";
import { statusSelesai } from "../../../lib/statusSelesai";
import { cariMaster, warnaDariMaster } from "../../../lib/warnaLabel";
import type { Task, MasterData } from "../../../types";
import type { DashboardViewProps } from "../types";
import { coveragePicKey, selectCoveragePic } from "../lib/filterCoveragePic";
import { CoverageIssueTable } from "./CoverageIssueTable";
import { CoveragePicFilter } from "./CoveragePicFilter";

type Props = Pick<
  DashboardViewProps,
  | "tasks"
  | "masterData"
  | "projectMembers"
  | "sprints"
  | "canViewCoverageIssues"
  | "canEditCoverageIssue"
  | "saveCoverageIssue"
>;

export function summarizeBugs(tasks: Task[], master: MasterData[] = []) {
  const bugs: Task[] = [],
    pending: Task[] = [],
    completed: Task[] = [];
  const groups = new Map<string, Task[]>();
  for (const task of tasks) {
    const code = kunciJenisIsu(master, task.type);
    const label = cariMaster(master, "issue_type", task.type)?.label;
    if (![code, label].some((value) => /^(?:bug|sub[ _-]?bug)$/i.test(value?.trim() ?? "")))
      continue;
    bugs.push(task);
    const status = cariMaster(master, "status", task.status);
    if (statusSelesai(status?.code || task.status, master)) {
      completed.push(task);
      continue;
    }
    pending.push(task);
    const name = status?.label || task.status || "";
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name)?.push(task);
  }
  return {
    bugs,
    pending,
    completed,
    groups: [...groups].sort((a, b) => b[1].length - a[1].length),
  };
}

export function BugOverview(props: Props) {
  const { t } = useTranslation();
  const { tasks, masterData, projectMembers, canViewCoverageIssues } = props;
  const { bugs, pending, completed, groups } = useMemo(
    () => summarizeBugs(tasks, masterData),
    [tasks, masterData]
  );
  const [selected, setSelected] = useState<string | null>(null);
  const [pic, setPic] = useState("");
  const title = t("dashboard.bugOverview");
  const metrics = [
    { key: "pending", name: t("dashboard.bugPending"), rows: pending },
    { key: "completed", name: t("dashboard.bugCompleted"), rows: completed },
    { key: "total", name: t("dashboard.bugTotal"), rows: bugs },
  ];
  const bars = groups.map(([name, rows]) => ({
    key: "status:" + name,
    name: name || t("dashboard.bugNoStatus"),
    rows,
  }));
  const active = [...metrics, ...bars].find((item) => item.key === selected);
  const issues = selectCoveragePic(
    active?.rows ?? [],
    pic ? projectMembers.find((member) => coveragePicKey(member) === pic) : undefined
  );
  const close = () => {
    setSelected(null);
    setPic("");
  };
  return (
    <Card variant="panel" hoverLift className="min-w-0 p-5 shadow-2xs space-y-4">
      <h3 className="flex items-center gap-2 sm:min-h-16 pb-3 border-b border-border-faint text-xs text-content-strong uppercase">
        <Bug className="w-4 h-4 text-warning-text" aria-hidden />
        {title}
      </h3>
      <div className="grid grid-cols-3 gap-1">
        {metrics.map(({ key, name, rows }) => (
          <button
            key={key}
            type="button"
            disabled={!canViewCoverageIssues || !rows.length}
            onClick={() => setSelected(key)}
            className={`flex flex-col justify-between rounded-lg p-2 text-left text-xs enabled:hover:underline ${key === "pending" ? "bg-warning/15 text-warning-text" : "bg-surface-muted text-content-body"}`}
          >
            {name}
            <span className="mt-1 text-xl font-semibold">{rows.length}</span>
          </button>
        ))}
      </div>
      {bars.length ? (
        <div>
          {bars.map(({ key, name, rows }) => (
            <button
              key={key}
              type="button"
              disabled={!canViewCoverageIssues}
              onClick={() => setSelected(key)}
              className="block w-full rounded-md py-2 text-xs text-content-body enabled:hover:bg-surface-muted"
            >
              <span className="flex justify-between gap-2 mb-1">
                <span className="text-left break-words min-w-0">{name}</span>
                <span>{rows.length}</span>
              </span>
              <span className="block h-2 bg-surface-muted rounded-sm">
                <span
                  className="block h-full rounded-full"
                  style={{
                    width: (100 * rows.length) / pending.length + "%",
                    backgroundColor: warnaDariMaster(masterData, "status", rows[0].status),
                  }}
                />
              </span>
            </button>
          ))}
        </div>
      ) : (
        <p className="text-xs text-content-body">{t("dashboard.bugEmpty")}</p>
      )}
      {canViewCoverageIssues && pending.length > 0 && (
        <button
          type="button"
          className="flex items-center gap-2 text-xs text-content-strong hover:underline"
          onClick={() => setSelected("pending")}
        >
          {t("dashboard.bugView", { count: pending.length })}
          <ArrowRight className="size-4" aria-hidden />
        </button>
      )}
      {canViewCoverageIssues && active && (
        <Modal
          isOpen
          onClose={close}
          title={title + " · " + active.name + " (" + issues.length + ")"}
          maxWidth="max-w-[100rem]"
          bodyClassName="coverage-issue-modal-body flex min-h-0 flex-col overflow-hidden"
        >
          <div className="flex justify-end pb-2">
            <CoveragePicFilter
              card={title}
              members={projectMembers}
              selected={pic}
              onChange={setPic}
            />
          </div>
          <CoverageIssueTable
            issues={issues}
            masterData={masterData}
            projectMembers={projectMembers}
            sprints={props.sprints}
            canEditIssue={props.canEditCoverageIssue}
            saveIssue={props.saveCoverageIssue}
          />
        </Modal>
      )}
    </Card>
  );
}
