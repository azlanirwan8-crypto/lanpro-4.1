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
  fireEvent.change(screen.getByRole("combobox"), { target: { value: "active" } });
  expect(await screen.findByRole("alert")).toBeInTheDocument();
  expect(saveIssue).toHaveBeenCalledWith("issue-1", "status", "active");
  fireEvent.click(screen.getByRole("button", { name: /coba lagi|retry/i }));
  await waitFor(() => expect(screen.queryByRole("combobox")).not.toBeInTheDocument());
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
  const dateButtons = screen.getAllByRole("button");
  expect(dateButtons).toHaveLength(2);
  expect(dateButtons[0].querySelector("svg")).not.toHaveClass("opacity-0");
  fireEvent.click(dateButtons[0]);
  const end = screen.getByDisplayValue("2026-12-02");
  fireEvent.change(end, { target: { value: "2026-12-04" } });
  await waitFor(() =>
    expect(saveIssue).toHaveBeenCalledWith("issue-1", "dates", {
      startDate: "2026-12-01",
      endDate: "2026-12-04",
    })
  );
  await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent(/tersimpan|saved/i));
  fireEvent.change(screen.getByDisplayValue("2026-12-01"), { target: { value: "2026-12-03" } });
  await waitFor(() =>
    expect(saveIssue).toHaveBeenLastCalledWith("issue-1", "dates", {
      startDate: "2026-12-03",
      endDate: "2026-12-04",
    })
  );
  await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent(/tersimpan|saved/i));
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
  expect(screen.getByRole("combobox")).toHaveValue("uid-1");
  expect(screen.getByRole("option", { name: "Legacy User" })).toBeInTheDocument();
  fireEvent.change(screen.getByRole("combobox"), { target: { value: "" } });
  expect(saveIssue).toHaveBeenCalledWith("issue-1", "assigneeId", "");
  await waitFor(() => expect(screen.queryByRole("combobox")).not.toBeInTheDocument());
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
