import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { MasterData, Task } from "../../../types";
import { CoverageIssueTable } from "./CoverageIssueTable";

const issue = {
  id: "issue-1",
  title: "Checkout",
  status: "To Do",
  startDate: "2026-12-01",
  endDate: "2026-12-02",
} as Task;
const masterData = [
  { type: "status", code: "todo", label: "To Do" },
  { type: "status", code: "active", label: "In Progress" },
] as MasterData[];

it("autosaves status by Master Data code and keeps the editor open after a failed save", async () => {
  const saveIssue = jest.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
  const view = render(
    <CoverageIssueTable
      issues={[issue]}
      masterData={masterData}
      canEditIssue={() => true}
      saveIssue={saveIssue}
    />
  );
  fireEvent.click(screen.getByRole("button", { name: /status.*checkout/i }));
  fireEvent.click(screen.getByRole("option", { name: /in progress/i }));
  expect(await screen.findByRole("alert")).toBeInTheDocument();
  expect(saveIssue).toHaveBeenCalledWith("issue-1", "status", "active");
  fireEvent.click(screen.getByRole("button", { name: /coba lagi|retry/i }));
  await waitFor(() => expect(screen.queryByRole("listbox")).not.toBeInTheDocument());
  expect(saveIssue).toHaveBeenCalledTimes(2);
  expect(saveIssue).toHaveBeenLastCalledWith("issue-1", "status", "active");
  expect(screen.getByText("To Do")).toBeInTheDocument();
  view.rerender(
    <CoverageIssueTable
      issues={[{ ...issue, status: "active" }]}
      masterData={masterData}
      canEditIssue={() => false}
      saveIssue={saveIssue}
    />
  );
  expect(screen.getByText("In Progress")).toBeInTheDocument();
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
});

it("autosaves each date change together with its paired date", async () => {
  const saveIssue = jest.fn().mockResolvedValue(true);
  render(
    <CoverageIssueTable
      issues={[issue]}
      canEditIssue={(_, field) => field === "dates"}
      saveIssue={saveIssue}
    />
  );
  expect(screen.getAllByRole("button")).toHaveLength(2);
  expect(
    screen
      .getByRole("button", { name: /tanggal selesai|end date/i })
      .querySelector(".lucide-pencil")
  ).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: /tanggal selesai|end date/i }));
  fireEvent.click(screen.getByRole("button", { name: "4" }));
  await waitFor(() =>
    expect(saveIssue).toHaveBeenCalledWith("issue-1", "dates", {
      startDate: "2026-12-01",
      endDate: "2026-12-04",
    })
  );
});

it("maps an email assignee to the canonical member choice and autosaves", async () => {
  const saveIssue = jest.fn().mockResolvedValue(true);
  const member = {
    uid: "uid-1",
    id: "profile-1",
    email: "legacy@example.test",
    displayName: "Legacy User",
  } as any;
  render(
    <CoverageIssueTable
      issues={[{ ...issue, assigneeId: undefined, assigneeEmail: "legacy@example.test" } as Task]}
      projectMembers={[member]}
      canEditIssue={(_, field) => field === "assigneeId"}
      saveIssue={saveIssue}
    />
  );

  fireEvent.click(screen.getByRole("button", { name: /ubah.*checkout/i }));
  expect(screen.getByRole("option", { name: /legacy user/i })).toHaveAttribute(
    "aria-selected",
    "true"
  );
  expect(screen.getByRole("option", { name: /legacy user/i })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("option", { name: /belum ditugaskan|unassigned|tanpa pic/i }));
  expect(saveIssue).toHaveBeenCalledWith("issue-1", "assigneeId", "");
  await waitFor(() => expect(screen.queryByRole("listbox")).not.toBeInTheDocument());
});

it("keeps the start-date column heading on one line", () => {
  render(<CoverageIssueTable issues={[issue]} />);
  expect(screen.getAllByRole("columnheader")[3]).toHaveClass("whitespace-nowrap");
});

it("autosaves a changed issue title after the user pauses typing", async () => {
  const saveIssue = jest.fn().mockResolvedValue(true);
  render(
    <CoverageIssueTable
      issues={[issue]}
      canEditIssue={(_, field) => field === "title"}
      saveIssue={saveIssue}
    />
  );
  fireEvent.click(screen.getByRole("button", { name: /ubah.*checkout/i }));
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "Checkout update" } });

  await waitFor(
    () => expect(saveIssue).toHaveBeenCalledWith("issue-1", "title", "Checkout update"),
    { timeout: 1500 }
  );
});
