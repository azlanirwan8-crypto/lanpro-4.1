import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { MasterData, Task, UserProfile } from "../../../types";
import { CoverageChart } from "./CoverageChart";
import type { CoverageRow } from "../lib/summarizeCoverage";

const row: CoverageRow = {
  id: "release-r1",
  label: "Release One",
  total: 1,
  done: 1,
  epics: 1,
  segments: [
    {
      key: "epic",
      label: "Epic",
      color: "#653cad",
      issues: [{ id: "e", title: "Checkout" } as Task],
    },
    {
      key: "task",
      label: "Task",
      color: "#275390",
      issues: [{ id: "t", title: "Update form" } as Task],
    },
  ],
};

it("opens the matching issue list from a segment in the Release chart", () => {
  render(<CoverageChart title="Cakupan Release" rows={[row]} maximum={4} canViewIssues />);
  expect(screen.queryByText(/1 (isu|issue)/i)).not.toBeInTheDocument();
  const epic = screen.getByRole("button", { name: "Release One · Epic · 1" });
  expect(epic).toHaveStyle({ height: "25%", backgroundColor: "#653cad" });
  const task = screen.getByRole("button", { name: "Release One · Task · 1" });
  expect(task).toHaveStyle({ height: "25%", backgroundColor: "#275390" });
  expect(epic.parentElement).toBe(task.parentElement);
  expect(epic.parentElement).toHaveClass("items-end", "gap-1");
  expect(epic).toHaveClass("w-3");
  expect(task).toHaveClass("w-3");
  fireEvent.click(epic);
  const dialog = screen.getByRole("dialog", { name: "Release One · Epic · 1" });
  expect(within(dialog).getByText("Checkout")).toBeInTheDocument();
  expect(within(dialog).queryByText("Update form")).not.toBeInTheDocument();
});

it("keeps the chart drill-down table editable and autosaves through its callbacks", async () => {
  const saveIssue = jest.fn().mockResolvedValue(true);
  const issue = { id: "t", title: "Update form", status: "todo" } as Task;
  const rows = [
    {
      ...row,
      segments: [row.segments[0], { ...row.segments[1], issues: [issue] }],
    },
  ];
  const masterData = [
    { type: "status", code: "todo", label: "To Do" },
    { type: "status", code: "active", label: "In Progress" },
  ] as MasterData[];

  render(
    <CoverageChart
      title="Cakupan Release"
      rows={rows}
      maximum={4}
      canViewIssues
      masterData={masterData}
      canEditIssue={(_, field) => field === "status"}
      saveIssue={saveIssue}
    />
  );

  fireEvent.click(screen.getByRole("button", { name: "Release One · Task · 1" }));
  fireEvent.click(screen.getByRole("button", { name: /status.*update form/i }));
  fireEvent.click(screen.getByRole("option", { name: /in progress/i }));

  await waitFor(() => expect(saveIssue).toHaveBeenCalledWith("t", "status", "active"));
});

it("keeps the chart visible without giving users without issue access a drilldown", () => {
  render(<CoverageChart title="Cakupan Release" rows={[row]} maximum={4} canViewIssues={false} />);
  expect(screen.getByRole("img", { name: "Release One · Epic · 1" })).toBeInTheDocument();
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
  expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
});

it("previews only three issue names and PICs before opening the full table", () => {
  const issues = ["Checkout", "Payment", "Receipt", "Reconciliation"].map((title, i) => ({
    id: String(i),
    title,
    assigneeId: "u1",
  })) as Task[];
  const projectMembers = [{ id: "u1", uid: "u1", displayName: "Dewi" }] as UserProfile[];
  const rows = [{ ...row, segments: [{ ...row.segments[0], issues }, row.segments[1]] }];
  render(
    <CoverageChart
      title="Cakupan Release"
      rows={rows}
      maximum={8}
      canViewIssues
      projectMembers={projectMembers}
    />
  );
  expect(screen.queryByText(/5 (isu|issues)/i)).not.toBeInTheDocument();

  const segment = screen.getByRole("button", { name: "Release One · Epic · 4" });
  fireEvent.pointerOver(segment, { pointerType: "mouse" });
  const tooltip = within(screen.getByRole("tooltip"));
  expect(tooltip.getByText("PIC")).toBeInTheDocument();
  expect(tooltip.getAllByText("Dewi")).toHaveLength(3);
  expect(tooltip.getByText(/\+1 (lainnya|more)/)).toBeInTheDocument();
  expect(tooltip.queryByText("Reconciliation")).not.toBeInTheDocument();
  fireEvent.pointerOut(segment);
  expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  fireEvent.focus(segment);
  expect(screen.getByRole("tooltip")).toBeInTheDocument();
  fireEvent.click(segment);
  expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  expect(within(screen.getByRole("dialog")).getByText("Reconciliation")).toBeInTheDocument();
});

it.each(["Cakupan Sprint", "Cakupan Release"])(
  "%s shows a table with Master Data colors, dates, and unique assignees",
  (title) => {
    const issue = {
      id: "one",
      title: "Checkout",
      status: "verify",
      priority: "critical",
      startDate: "2026-12-03",
      endDate: "invalid",
      assigneeId: "user-1",
      assignees: ["profile-1", "user-2"],
      assigneeEmail: "FIRST@example.test",
    } as Task;
    const masterData = [
      { id: "s", type: "status", code: "verify", label: "Verification", color: "#4070ab" },
      { id: "p", type: "priority", code: "critical", label: "Critical", color: "#bf4242" },
    ] as MasterData[];
    const projectMembers = [
      { id: "profile-1", uid: "user-1", email: "first@example.test", displayName: "Dewi" },
      { id: "profile-2", uid: "user-2", displayName: "Andi" },
    ] as UserProfile[];
    const rows = [{ ...row, segments: [{ ...row.segments[0], issues: [issue] }] }];
    render(
      <CoverageChart
        title={title}
        rows={rows}
        maximum={4}
        canViewIssues
        masterData={masterData}
        projectMembers={projectMembers}
      />
    );
    fireEvent.click(screen.getByRole("button", { name: "Release One · Epic · 1" }));
    const table = within(screen.getByRole("dialog")).getByRole("table");
    const cells = within(table);
    expect(cells.getAllByRole("columnheader")).toHaveLength(8);
    expect(cells.getByRole("columnheader", { name: /^sprint$/i })).toBeInTheDocument();
    expect(cells.getByRole("columnheader", { name: /^(release|rilis)$/i })).toBeInTheDocument();
    expect(cells.getByText("Verification")).toHaveClass("label-chip");
    expect((cells.getByText("Verification") as HTMLElement).style.getPropertyValue("--lbr")).toBe(
      "#4070ab"
    );
    expect((cells.getByText("Critical") as HTMLElement).style.getPropertyValue("--lbr")).toBe(
      "#bf4242"
    );
    expect(cells.getByText("03/12/2026")).toBeInTheDocument();
    expect(cells.getByText("—")).toBeInTheDocument();
    expect(cells.getByText("Dewi, Andi")).toBeInTheDocument();
  }
);

it("labels the numeric scale and keeps empty groups on the horizontal axis", () => {
  const empty = { ...row, id: "empty", label: "Sprint without issues", segments: [] };
  render(<CoverageChart title="Cakupan Sprint" rows={[empty]} maximum={6} canViewIssues />);
  expect(screen.getByText("0")).toHaveStyle({ top: "100%" });
  expect(screen.getByText("4")).toHaveStyle({ top: "50%" });
  expect(screen.getByText("8")).toHaveStyle({ top: "0%" });
  expect(screen.getByText("Sprint without issues")).toBeInTheDocument();
  expect(screen.queryByText(/0 (isu|issues)/i)).not.toBeInTheDocument();
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
});

it("labels the sprint analysis backlog without showing issue totals below the bars", () => {
  const analysis: CoverageRow = {
    id: "sprint-analysis",
    label: "",
    isUnassigned: true,
    total: 1,
    done: 0,
    epics: 0,
    segments: [{ key: "task", label: "Task", color: "#275390", issues: [{ id: "t" } as Task] }],
  };
  render(<CoverageChart title="Cakupan Sprint" rows={[analysis]} maximum={1} canViewIssues />);
  expect(screen.getByText("Belum masuk Sprint")).toBeInTheDocument();
  expect(screen.queryByText(/1 task|1 isu|1 issue/i)).not.toBeInTheDocument();
});
