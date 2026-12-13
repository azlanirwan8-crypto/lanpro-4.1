import { fireEvent, render, screen } from "@testing-library/react";
import { addDays, format } from "date-fns";
import type { Sprint } from "../../../types";
import { SprintDurationCard } from "./SprintDurationCard";

function makeSprint(id: string, days: number): Sprint {
  return {
    id,
    name: `Sprint ${id}`,
    projectId: "project",
    status: "active",
    startDate: "2026-01-01",
    endDate: format(addDays(new Date(), days), "yyyy-MM-dd"),
    createdAt: "2026-01-01",
  };
}

it("hides the card when there are no active sprints", () => {
  const { container } = render(<SprintDurationCard sprints={[]} />);
  expect(container).toBeEmptyDOMElement();
});

it("shows a single sprint without carousel controls", () => {
  render(<SprintDurationCard sprints={[makeSprint("One", 0)]} />);
  expect(screen.getByText("Sprint One")).toBeVisible();
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
});

it("orders three sprints by deadline and keeps navigation within bounds", () => {
  render(
    <SprintDurationCard sprints={[makeSprint("C", 7), makeSprint("A", -2), makeSprint("B", 4)]} />
  );
  const [previous, next] = screen.getAllByRole("button");
  expect(screen.getByText("Sprint A")).toBeVisible();
  expect(screen.getByText("1 / 3")).toBeVisible();
  expect(previous).toBeDisabled();

  fireEvent.click(next);
  expect(screen.getByText("Sprint B")).toBeVisible();
  fireEvent.click(next);
  expect(screen.getByText("Sprint C")).toBeVisible();
  expect(next).toBeDisabled();
  fireEvent.click(previous);
  expect(screen.getByText("Sprint B")).toBeVisible();
});

it("changes sprint on horizontal swipe and ignores vertical scroll gestures", () => {
  const { container } = render(
    <SprintDurationCard sprints={[makeSprint("A", 1), makeSprint("B", 5)]} />
  );
  const card = container.firstElementChild!;
  fireEvent.touchStart(card, { touches: [{ clientX: 110, clientY: 10 }] });
  fireEvent.touchEnd(card, { changedTouches: [{ clientX: 95, clientY: 100 }] });
  expect(screen.getByText("Sprint A")).toBeVisible();

  fireEvent.touchStart(card, { touches: [{ clientX: 110, clientY: 10 }] });
  fireEvent.touchEnd(card, { changedTouches: [{ clientX: 30, clientY: 15 }] });
  expect(screen.getByText("Sprint B")).toBeVisible();
});
