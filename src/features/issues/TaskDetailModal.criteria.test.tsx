import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import i18n from "../../i18n";
import { TaskDetailModal } from "./TaskDetailModal";
import type { TaskDetailModalProps } from "./types";
import { writeAcceptanceCriteria } from "./lib/acceptanceCriteria";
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
  const fields = panel.getAllByRole("textbox");
  expect(fields).toHaveLength(8);
  fireEvent.change(fields[7], { target: { value: "Eighth" } });
  rerender(view("Fourth"));
  expect(screen.getAllByText(/Acceptance Criteria.*\(7\)/i)).toHaveLength(1);
  expect(panel.getAllByRole("textbox")[7]).toHaveValue("Eighth");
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
  fireEvent.click(panel.getByRole("button", { name: "Edit criteria" }));
  expect(panel.getAllByRole("textbox")).toHaveLength(8);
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
  fireEvent.click(panel.getByRole("button", { name: "Edit criteria" }));
  fireEvent.change(panel.getAllByRole("textbox")[0], { target: { value: "Unsaved" } });
  await act(async () => {
    rerender(view("Another", "other"));
  });
  expect(screen.queryByDisplayValue("Unsaved")).toBeNull();
});
