import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { MasterData, Task } from "../../../types";
import { BugOverview, summarizeBugs } from "./BugOverview";

const masterData = [
  { type: "issue_type", code: "defect", label: "Bug" },
  { type: "issue_type", code: "sub_bug_2", label: "Sub Bug" },
  { type: "status", code: "verify", label: "Retest", isTerminal: false },
  { type: "status", code: "fixed", label: "Passed", isTerminal: true },
] as MasterData[];
const tasks = [
  { id: "1", title: "Login issue", type: "defect", status: "verify", assigneeId: "u" },
  { id: "2", title: "Signup issue", type: "sub_bug_2", status: "Retest", assigneeId: "v" },
  { id: "3", title: "Closed issue", type: "Bug", status: "Passed" },
  { id: "4", title: "Other issue", type: "debug", status: "verify" },
  { id: "5", title: "Legacy issue", type: "bug", status: "legacy" },
] as Task[];
const props = { tasks, masterData, projectMembers: [], sprints: [] };

it("groups legacy labels and codes, retaining unknown statuses as unfinished", () => {
  const result = summarizeBugs(tasks, masterData);
  expect(result.bugs).toHaveLength(4);
  expect(result.completed).toEqual([tasks[2]]);
  expect(result.groups).toEqual([
    ["Retest", tasks.slice(0, 2)],
    ["legacy", [tasks[4]]],
  ]);
  expect(summarizeBugs([], masterData).groups).toEqual([]);
});

it("opens only the clicked status and updates the list after completion", async () => {
  const { rerender } = render(<BugOverview {...props} canViewCoverageIssues />);
  fireEvent.click(screen.getByRole("button", { name: /Retest 2/ }));
  const list = within(screen.getByRole("dialog"));
  await waitFor(() => expect(list.getByText("Login issue")).toBeVisible());
  expect(list.getByText("Signup issue")).toBeVisible();
  expect(list.queryByText("Closed issue")).toBeNull();
  expect(list.queryByText("Legacy issue")).toBeNull();
  const updated = tasks.map((task) => (task.id === "1" ? { ...task, status: "fixed" } : task));
  rerender(<BugOverview {...props} tasks={updated} canViewCoverageIssues />);
  expect(list.queryByText("Login issue")).toBeNull();
});

it("keeps issue details inaccessible without permission", () => {
  render(<BugOverview {...props} />);
  for (const button of screen.getAllByRole("button")) expect(button).toBeDisabled();
});
