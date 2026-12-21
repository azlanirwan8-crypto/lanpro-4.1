import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { IssueMoves, MoveHandle } from "./IssueMove";
import { apiRequest } from "../../../../lib/api";
import type { Task } from "../../../../types";
import i18n from "../../../../i18n";
import { toast } from "sonner";
jest.mock("../../../../lib/api", () => ({ apiRequest: jest.fn() }));
jest.mock("sonner", () => ({ toast: { success: jest.fn(), error: jest.fn() } }));
const api = apiRequest as jest.Mock;
const a = { id: "a", title: "Design", type: "task", parentId: "epic" } as Task;
const child = { ...a, id: "child", parentId: "a", title: "Sketch" };
const b = { ...a, id: "b", parentId: "epic2", title: "Review" };
const undo = { id: "a", position: "inside", targetId: "epic" };
function setup() {
  const refresh = jest.fn(),
    expand = jest.fn();
  render(
    <IssueMoves projectId="p" tasks={[a, b, child]} master={[]} refresh={refresh} expand={expand}>
      <div data-issue-scroll="">
        <table>
          <tbody>
            <tr data-issue-id="a">
              <td>
                <MoveHandle task={a} />
              </td>
            </tr>
            <tr data-issue-id="b">
              <td>Target</td>
            </tr>
          </tbody>
        </table>
      </div>
    </IssueMoves>
  );
  return { refresh, expand };
}
beforeEach(async () => {
  jest.clearAllMocks();
  api.mockReset();
  await i18n.changeLanguage("en");
});
it("finds a parent on another page, excludes descendants and offers undo", async () => {
  const { refresh, expand } = setup();
  api
    .mockResolvedValueOnce({ data: [a, child, { ...b, id: "other", taskKey: "LAN-42" }] })
    .mockResolvedValueOnce({ data: { undo, parentId: "other" } })
    .mockResolvedValueOnce({ data: { parentId: "epic" } });
  fireEvent.click(screen.getByRole("button", { name: "Move Design" }));
  await screen.findByText("LAN-42");
  expect(screen.queryByText("Sketch")).toBeNull();
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "LAN-42" } });
  fireEvent.click(screen.getByText("LAN-42"));
  await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
  expect(expand).toHaveBeenCalledWith("other");
  expect(api.mock.calls[1][1].body).toMatchObject({
    id: "a",
    targetId: "other",
    position: "inside",
  });
  (toast.success as jest.Mock).mock.calls[0][1].action.onClick();
  await waitFor(() => expect(refresh).toHaveBeenCalledTimes(2));
  expect(api.mock.calls[2][1].body).toEqual(undo);
});
it.each([
  [1, "before"],
  [20, "inside"],
  [39, "after"],
] as const)("maps pointer at %i to %s", async (y, position) => {
  const { refresh } = setup();
  api.mockResolvedValueOnce({ data: { undo, parentId: "epic2" } });
  const target = screen.getByText("Target");
  const row = target.closest("tr")!;
  jest.spyOn(row, "getBoundingClientRect").mockReturnValue({ top: 0, height: 40 } as DOMRect);
  const dataTransfer = { setData: jest.fn(), setDragImage: jest.fn() };
  fireEvent.dragStart(screen.getByRole("button"), { dataTransfer });
  const event = new MouseEvent("drop", { bubbles: true, clientY: y });
  fireEvent(target, event);
  await waitFor(() => expect(refresh).toHaveBeenCalled());
  expect(api.mock.calls[0][1].body).toMatchObject({ position, targetId: "b" });
});
it("cancels with Escape before a drop", () => {
  setup();
  fireEvent.dragStart(screen.getByRole("button"), {
    dataTransfer: { setData: jest.fn(), setDragImage: jest.fn() },
  });
  fireEvent.keyDown(window, { key: "Escape" });
  fireEvent.drop(screen.getByText("Target"));
  expect(api).not.toHaveBeenCalled();
});
