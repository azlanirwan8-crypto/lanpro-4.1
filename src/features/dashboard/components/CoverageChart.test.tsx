import { fireEvent, render, screen, within } from "@testing-library/react";
import type { Task } from "../../../types";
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

it("labels the numeric scale and keeps empty groups on the horizontal axis", () => {
  const empty = { ...row, id: "empty", label: "Sprint without issues", segments: [] };
  render(<CoverageChart title="Cakupan Sprint" rows={[empty]} maximum={6} canViewIssues />);
  expect(screen.getByText("0")).toHaveStyle({ top: "100%" });
  expect(screen.getByText("4")).toHaveStyle({ top: "50%" });
  expect(screen.getByText("8")).toHaveStyle({ top: "0%" });
  expect(screen.getByText("Sprint without issues")).toBeInTheDocument();
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
});
