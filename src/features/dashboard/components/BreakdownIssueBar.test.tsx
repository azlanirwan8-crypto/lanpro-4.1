import { fireEvent, render, screen, within } from "@testing-library/react";
import type { Task, UserProfile } from "../../../types";
import { BreakdownIssueBar } from "./BreakdownIssueBar";

const title = "Review of the complete onboarding verification workflow";
const pic = "Mohamad Rifky Pramadanianto";
const issues = [title, "Second issue", "Third issue", "Fourth issue"].map((name, index) => ({
  id: String(index),
  title: name,
  assigneeId: "user-1",
})) as Task[];
const projectMembers = [{ id: "user-1", displayName: pic }] as UserProfile[];

it("previews full issue and PIC names, then shows every issue with a one-line assignee", () => {
  render(
    <BreakdownIssueBar
      label="Epic"
      issues={issues}
      pct={50}
      color="#6377aa"
      canViewIssues
      projectMembers={projectMembers}
    />
  );
  const bar = screen.getByRole("button", { name: "Epic · 4" });
  fireEvent.pointerOver(bar, { pointerType: "mouse" });
  const tooltip = within(screen.getByRole("tooltip"));
  expect(tooltip.getByText(title)).not.toHaveClass("truncate");
  expect(tooltip.getAllByText(pic)[0]).not.toHaveClass("truncate");
  expect(tooltip.queryByText("Fourth issue")).not.toBeInTheDocument();
  fireEvent.click(bar);
  const dialog = within(screen.getByRole("dialog", { name: "Epic · 4" }));
  expect(dialog.getByText("Fourth issue")).toBeInTheDocument();
  expect(dialog.getAllByText(pic)[0]).toHaveClass("whitespace-nowrap");
  expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
});

it("keeps restricted breakdowns free of issue details", () => {
  render(
    <BreakdownIssueBar
      label="Epic"
      issues={issues}
      pct={50}
      color="#6377aa"
      canViewIssues={false}
    />
  );
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
  expect(screen.queryByText(title)).not.toBeInTheDocument();
});
