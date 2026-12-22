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
function setup(targetTask: Task = b, source: Task = a) {
  const refresh = jest.fn(),
    expand = jest.fn();
  render(
    <IssueMoves
      projectId="p"
      tasks={[source, targetTask, child]}
      master={[]}
      refresh={refresh}
      expand={expand}
    >
      <div data-issue-scroll="">
        <table>
          <tbody>
            <tr data-issue-id="a">
              <td>
                <MoveHandle task={source} />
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
function drag(x: number, y: number) {
  const target = screen.getByText("Target");
  const tr = target.closest("tr")!;
  jest.spyOn(tr, "getBoundingClientRect").mockReturnValue({ top: 0, height: 40 } as DOMRect);
  const dataTransfer = { setData: jest.fn(), setDragImage: jest.fn() };
  const start = new MouseEvent("dragstart", { bubbles: true, clientX: 30 });
  Object.defineProperty(start, "dataTransfer", { value: dataTransfer });
  fireEvent(screen.getByRole("button"), start);
  fireEvent(target, new MouseEvent("drop", { bubbles: true, clientX: x, clientY: y }));
}
it.each([
  [1, "before"],
  [19, "before"],
  [20, "after"],
  [39, "after"],
] as const)("keeps the same parent at y=%i (%s)", async (y, position) => {
  const { refresh } = setup({ ...b, parentId: a.parentId });
  api.mockResolvedValueOnce({ data: { undo, parentId: a.parentId } });
  drag(46, y);
  await waitFor(() => expect(refresh).toHaveBeenCalled());
  expect(api.mock.calls[0][1].body).toMatchObject({
    position,
    targetId: "b",
    targetParentId: a.parentId,
  });
});
it("does not silently switch parents on a vertical drop across groups", () => {
  setup();
  drag(31, 20);
  expect(api).not.toHaveBeenCalled();
});
it("nests only after a deliberate move to the right", async () => {
  const { refresh } = setup();
  api.mockResolvedValueOnce({ data: { undo, parentId: "b" } });
  drag(150, 20);
  await waitFor(() => expect(refresh).toHaveBeenCalled());
  expect(api.mock.calls[0][1].body).toMatchObject({ position: "inside", targetId: "b" });
});
it("lifts one level after the former parent on a left drag", async () => {
  const { refresh } = setup(b, { ...a, parentId: b.id });
  api.mockResolvedValueOnce({ data: { undo, parentId: b.parentId } });
  drag(15, 20);
  await waitFor(() => expect(refresh).toHaveBeenCalled());
  expect(api.mock.calls[0][1].body).toMatchObject({
    id: "a",
    parentId: "b",
    targetId: "b",
    targetParentId: b.parentId,
    position: "after",
  });
});
it("uses the immediate parent from the move menu even when filtered out", async () => {
  const { refresh } = setup();
  api
    .mockResolvedValueOnce({ data: [{ ...b, id: "epic" }] })
    .mockResolvedValueOnce({ data: { undo, parentId: b.parentId } });
  fireEvent.click(screen.getByRole("button", { name: "Move Design" }));
  fireEvent.click(await screen.findByText("Move up one level"));
  await waitFor(() => expect(refresh).toHaveBeenCalled());
  expect(api.mock.calls[1][1].body).toMatchObject({
    targetId: "epic",
    targetParentId: b.parentId,
    position: "after",
  });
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
