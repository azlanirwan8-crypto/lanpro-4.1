import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import i18n from "../../i18n";
import { TaskDetailModal } from "./TaskDetailModal";
import type { TaskDetailModalProps } from "./types";
import { criteriaTask, writeAcceptanceCriteria } from "./lib/acceptanceCriteria";
import { listIssueReferences } from "./services/issueReferences.service";

jest.mock("../../lib/api", () => ({ apiRequest: async () => ({ status: "success", data: [] }) }));
jest.mock("./services/issueReferences.service");

it("keeps a single editable criteria panel and its draft across issue refreshes", async () => {
  await i18n.changeLanguage("en");
  const empty = { data: [], allowed: true, unavailable: false };
  jest.mocked(listIssueReferences).mockResolvedValue({
    replies: [empty, empty],
    meeting: empty,
    flowchart: empty,
  });
  const rows = Array.from({ length: 7 }, (_, index) => "Row " + (index + 1));
  const original = writeAcceptanceCriteria(rows);
  const updateTaskField = jest.fn().mockResolvedValue(true);
  const props = {
    isOpen: true,
    hasPermission: () => true,
    activityLogs: [],
    comments: [],
    user: { uid: "tester", id: "tester" },
    currentUserProfile: { id: "tester" },
    newCommentText: "",
    handleCommentChange: jest.fn(),
    mentionState: {},
    updateTaskField,
  } as unknown as TaskDetailModalProps;
  let saved = original;
  const view = (title: string, id = "issue") => (
    <TaskDetailModal
      {...props}
      task={
        {
          id,
          projectId: "project",
          title,
          assigneeId: "tester",
          acceptanceCriteria: saved,
        } as TaskDetailModalProps["task"]
      }
    />
  );
  const { rerender } = render(view("First"));
  rerender(view("Second"));
  rerender(view("Third"));
  const summary = screen.getByText(/Acceptance Criteria.*\(7\)/i).closest("summary")!;
  expect(screen.getAllByText("Attachments & Files")).toHaveLength(1);
  fireEvent.click(summary);
  const panel = within(summary.closest("details")!);
  fireEvent.click(panel.getByRole("button", { name: "Add criterion" }));
  expect(panel.getAllByRole("button", { name: /Edit criterion/ })).toHaveLength(7);
  const fields = panel.getAllByRole("textbox");
  expect(fields).toHaveLength(1);
  fireEvent.change(fields[0], { target: { value: "Eighth" } });
  rerender(view("Fourth"));
  expect(screen.getAllByText(/Acceptance Criteria.*\(7\)/i)).toHaveLength(1);
  expect(panel.getAllByRole("textbox")[0]).toHaveValue("Eighth");
  fireEvent.click(panel.getByRole("button", { name: "Save" }));
  await waitFor(() =>
    expect(updateTaskField).toHaveBeenCalledWith(
      "issue",
      "acceptanceCriteria",
      writeAcceptanceCriteria([...rows, "Eighth"]),
      true,
      original
    )
  );
  await waitFor(() => expect(panel.queryByRole("textbox")).toBeNull());
  saved = writeAcceptanceCriteria([...rows, "Eighth"]);
  rerender(view("Saved"));
  fireEvent.click(panel.getByRole("button", { name: "Edit criterion 1" }));
  expect(panel.getAllByRole("textbox")).toHaveLength(1);
  fireEvent.change(panel.getAllByRole("textbox")[0], { target: { value: "Edited" } });
  rerender(view("Fifth"));
  expect(panel.getAllByRole("textbox")[0]).toHaveValue("Edited");
  fireEvent.click(panel.getByRole("button", { name: "Save" }));
  await waitFor(() =>
    expect(updateTaskField).toHaveBeenLastCalledWith(
      "issue",
      "acceptanceCriteria",
      writeAcceptanceCriteria(["Edited", ...rows.slice(1), "Eighth"]),
      true,
      saved
    )
  );
  await waitFor(() => expect(panel.queryByRole("textbox")).toBeNull());
  fireEvent.click(panel.getByRole("button", { name: "Edit criterion 1" }));
  fireEvent.change(panel.getAllByRole("textbox")[0], { target: { value: "Unsaved" } });
  await act(async () => {
    rerender(view("Another", "other"));
  });
  expect(screen.queryByDisplayValue("Unsaved")).toBeNull();
});

it("only falls back to the matching detail when the row is filtered out", () => {
  const issue = { id: "issue", projectId: "project" } as NonNullable<TaskDetailModalProps["task"]>;
  const fresh = { ...issue, title: "updated" };
  expect(criteriaTask([], issue, "project", "issue")).toBe(issue);
  expect(criteriaTask([fresh], issue, "project", "issue")).toBe(fresh);
  expect(criteriaTask([fresh], issue, "other", "issue")).toBeUndefined();
  expect(criteriaTask([], issue, "project", "another")).toBeUndefined();
});
