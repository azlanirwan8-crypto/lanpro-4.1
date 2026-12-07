import { fireEvent, render, screen, within } from "@testing-library/react";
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
  const epic = screen.getByRole("button", { name: "Release One · Epic · 1" });
  expect(epic).toHaveStyle({ height: "25%", backgroundColor: "#653cad" });
  fireEvent.click(epic);
  const dialog = screen.getByRole("dialog", { name: "Release One · Epic · 1" });
  expect(within(dialog).getByText("Checkout")).toBeInTheDocument();
  expect(within(dialog).queryByText("Update form")).not.toBeInTheDocument();
});

it("keeps the chart visible without giving users without issue access a drilldown", () => {
  render(<CoverageChart title="Cakupan Release" rows={[row]} maximum={4} canViewIssues={false} />);
  expect(screen.getByRole("img", { name: "Release One · Epic · 1" })).toBeInTheDocument();
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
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
    expect(cells.getAllByRole("columnheader")).toHaveLength(6);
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
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
});
