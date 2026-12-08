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

it("saves status by Master Data code, keeps the stored label until confirmed, and supports retry", async () => {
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
  fireEvent.click(screen.getByRole("button", { name: /^(simpan|save)$/i }));
  expect(await screen.findByRole("alert")).toBeInTheDocument();
  expect(saveIssue).toHaveBeenCalledWith("issue-1", "status", "active");
  fireEvent.click(screen.getByRole("button", { name: /^(simpan|save)$/i }));
  await waitFor(() => expect(screen.queryByRole("combobox")).not.toBeInTheDocument());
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

it("submits both dates in a single save", async () => {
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
  fireEvent.click(dateButtons[0]);
  const end = screen.getByDisplayValue("2026-12-02");
  fireEvent.change(end, { target: { value: "2026-12-04" } });
  fireEvent.click(screen.getByRole("button", { name: /^(simpan|save)$/i }));
  await waitFor(() =>
    expect(saveIssue).toHaveBeenCalledWith("issue-1", "dates", {
      startDate: "2026-12-01",
      endDate: "2026-12-04",
    })
  );
});

it("maps an email assignee to the canonical member choice", () => {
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
});
