import { render, screen, fireEvent } from "@testing-library/react";
import { MiniRoadmap } from "./MiniRoadmap";
import { roadmapRows, calendarDate } from "../lib/miniRoadmap";
import { fetchMilestones } from "../../timeline/milestone.service";
import type { Task } from "../../../types";
import i18n from "../../../i18n";
jest.mock("../../timeline/milestone.service");
const epic: Task = {
  id: "e",
  key: "DEMO-1",
  projectId: "p",
  title: "Checkout",
  type: "epic",
  status: "",
  priority: "",
  createdAt: "2026-12-01",
  updatedAt: "2026-12-01",
};
const tasks = [
  epic,
  { ...epic, key: "DEMO-2", id: "empty", title: "Empty" },
  {
    id: "a",
    projectId: "p",
    type: "task",
    parentId: "e",
    status: "Done",
    sprintId: "one",
    startDate: "2026-12-01",
    endDate: "2026-12-12",
    milestoneId: "launch",
  },
  {
    id: "b",
    projectId: "p",
    type: "task",
    parentId: "DEMO-1",
    sprintId: "two",
    endDate: "2027-02-02",
  },
  { id: "c", projectId: "other", type: "task", parentId: "e", sprintId: "one" },
] as Task[];
const scope = { tasks, master: [], sprintId: null, projectId: "p", mine: false };
const milestone = {
  projectId: "p",
  id: "launch",
  name: "Pilot",
  dueDate: "2026-12-13",
  status: "",
};
it("keeps the parent while scoping progress and dates to visible sprint tasks", () => {
  const rows = roadmapRows(scope, [milestone]);
  expect(rows).toHaveLength(2);
  expect(rows[0]).toMatchObject({
    done: 1,
    total: 2,
    progress: 50,
    end: calendarDate("2027-02-02"),
    milestones: [milestone],
  });
  expect(rows[1]).toMatchObject({ total: 0, start: undefined, end: undefined });
  const filtered = roadmapRows({ ...scope, sprintId: "one" }, [milestone]);
  expect(filtered).toHaveLength(1);
  expect(filtered[0]).toMatchObject({
    done: 1,
    total: 1,
    progress: 100,
    end: calendarDate("2026-12-12"),
  });
  expect(roadmapRows({ ...scope, sprintId: "two" }, [milestone])[0]).toMatchObject({
    total: 1,
    done: 0,
    milestones: [],
  });
  expect(roadmapRows({ ...scope, mine: true, tasks: [] }, [milestone])).toEqual([]);
  expect(roadmapRows({ ...scope, tasks: [] }, [{ ...milestone, projectId: "other" }])).toEqual([]);
  expect(calendarDate("invalid")).toBeUndefined();
});
it("shows a linked milestone and opens the full timeline", async () => {
  await i18n.changeLanguage("en");
  jest.mocked(fetchMilestones).mockResolvedValue([milestone]);
  const open = jest.fn();
  render(<MiniRoadmap {...scope} onOpen={open} />);
  expect(await screen.findByText("Pilot")).toBeVisible();
  expect(screen.queryByText("DEMO-1")).toBeNull();
  expect(screen.queryByRole("button", { name: "Checkout" })).toBeNull();
  expect(screen.getByText("No dates set")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: /View Roadmap/ }));
  expect(open).toHaveBeenCalledTimes(1);
});

it("opens the original epic by title without displaying its key (#919)", async () => {
  jest.mocked(fetchMilestones).mockResolvedValue([milestone]);
  const openTask = jest.fn();
  const open = jest.fn();
  render(<MiniRoadmap {...scope} onOpen={open} onOpenTask={openTask} />);
  await screen.findByText("Pilot");
  expect(screen.queryByText(/^DEMO-/)).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Checkout" }));
  expect(openTask).toHaveBeenCalledWith(epic);
  expect(open).not.toHaveBeenCalled();
});
