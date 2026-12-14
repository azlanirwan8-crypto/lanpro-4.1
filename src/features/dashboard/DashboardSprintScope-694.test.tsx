import { fireEvent, render, screen, within } from "@testing-library/react";
import type { MasterData, Project, Sprint, Task } from "../../types";
import { DashboardView } from "./DashboardView";

jest.mock("recharts", () => ({
  ...jest.requireActual("recharts"),
  ResponsiveContainer: () => null,
}));

jest.mock("../../lib/moduleDataCache", () => ({
  loadProjectMeetings: jest.fn().mockResolvedValue({ data: [] }),
  loadProjectDocuments: jest.fn().mockResolvedValue({ data: [] }),
  peekProjectMeetings: jest.fn(),
  peekProjectDocuments: jest.fn(),
}));

const makeSprint = (id: string, name: string, endDate: string): Sprint => ({
  id,
  name,
  endDate,
  startDate: "2030-01-01",
  projectId: "project",
  status: "active",
  createdAt: "2030-01-01",
});

const tasks = [
  {
    id: "a",
    projectId: "project",
    title: "Issue Fixing BE",
    type: "task",
    sprintId: "be",
    release: "Release A",
    status: "todo",
  },
  {
    id: "b",
    projectId: "project",
    title: "Issue Fixing FE",
    type: "task",
    sprintId: "fe",
    release: "Release B",
    status: "todo",
  },
  {
    id: "c",
    projectId: "project",
    title: "Issue Backlog",
    type: "task",
    release: "Release B",
    status: "todo",
  },
] as Task[];

it("updates the Dashboard from the sprint dropdown and restores project scope on All Sprints (#694)", () => {
  render(
    <DashboardView
      selectedProject={{ id: "project", name: "Test Project" } as Project}
      tasks={tasks}
      sprints={[
        makeSprint("be", "Fixing BE", "2030-01-08"),
        makeSprint("fe", "Fixing FE", "2030-01-15"),
      ]}
      masterData={[{ type: "issue_type", code: "task", label: "Task" }] as MasterData[]}
      projectMembers={[]}
      activityLogs={[]}
      canViewCoverageIssues
      setCurrentView={jest.fn()}
      setSelectedTaskForDetail={jest.fn()}
      setIsTaskDetailModalOpen={jest.fn()}
    />
  );

  const allSprints = /^(Semua Sprint|All Sprints)/i;
  const releaseA = /Release A · Task · 1/i;
  const releaseB = /Release B · Task · 2/i;
  const totalKpi = () => screen.getByText(/^Total (Tasks|Tugas)$/i).parentElement;
  expect(totalKpi()).toHaveTextContent("3");
  expect(screen.getByRole("button", { name: releaseB })).toBeVisible();

  fireEvent.click(screen.getByRole("button", { name: allSprints }));
  fireEvent.click(screen.getByRole("option", { name: "Fixing BE" }));
  expect(screen.getByText(/(Dipilih|Selected): Fixing BE/)).toBeVisible();
  expect(totalKpi()).toHaveTextContent("1");
  expect(screen.queryByRole("button", { name: /Fixing FE · Task/ })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /Release B · Task/ })).not.toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: /Next sprint|Sprint berikutnya/i })
  ).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: releaseA }));
  const dialog = screen.getByRole("dialog");
  expect(within(dialog).getByText("Issue Fixing BE")).toBeInTheDocument();
  expect(within(dialog).queryByText("Issue Fixing FE")).not.toBeInTheDocument();
  fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));

  fireEvent.click(screen.getByRole("button", { name: "Fixing BE" }));
  fireEvent.click(screen.getByRole("option", { name: allSprints }));
  expect(screen.getByRole("button", { name: releaseB })).toBeVisible();
  expect(screen.getByRole("button", { name: /Fixing FE · Task · 1/ })).toBeVisible();
  expect(screen.getByRole("button", { name: /Next sprint|Sprint berikutnya/i })).toBeVisible();
});
