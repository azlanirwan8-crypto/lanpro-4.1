import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { toast } from "sonner";
import type { Task } from "../../../../types";
import { TaskAttachmentsSection } from "./TaskAttachmentsSection";
import {
  addTaskAttachment,
  openTaskAttachment,
  uploadAttachmentDocument,
} from "../../services/issues.service";

jest.mock("../../services/issues.service", () => ({
  addTaskAttachment: jest.fn(),
  openTaskAttachment: jest.fn(),
  uploadAttachmentDocument: jest.fn(),
}));

const task = { id: "issue", projectId: "project", attachments: [] } as unknown as Task;

function show(overrides: Partial<React.ComponentProps<typeof TaskAttachmentsSection>> = {}) {
  const onAttachmentAdded = jest.fn();
  const result = render(
    <TaskAttachmentsSection
      task={task}
      isEditable
      isAddingLink={false}
      setIsAddingLinkLocal={jest.fn()}
      newLinkTitle=""
      setNewLinkTitle={jest.fn()}
      newLinkUrl=""
      setNewLinkUrl={jest.fn()}
      handleAddLink={jest.fn()}
      onAttachmentAdded={onAttachmentAdded}
      safeFormat={() => ""}
      wrapSubmit={(_, fn) => async () => {
        await fn();
      }}
      isSubmitting={{}}
      {...overrides}
    />
  );
  return { ...result, onAttachmentAdded };
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(toast, "success").mockReturnValue("success");
  jest.spyOn(toast, "error").mockReturnValue("error");
  jest.mocked(uploadAttachmentDocument).mockImplementation(async (file) => ({
    status: "success",
    data: {
      filename: file.name,
      originalName: file.name,
      size: file.size,
      url: "/uploads/" + file.name,
    },
  }));
  jest.mocked(addTaskAttachment).mockImplementation(async (_, __, payload) => {
    const { name } = payload as { name: string };
    return {
      status: "success",
      data: { id: name, name, createdAt: null, url: "/uploads/" + name, type: "document" },
    };
  });
});

afterEach(() => jest.restoreAllMocks());

it("reports every confirmed file from a multi-file upload", async () => {
  const { container, onAttachmentAdded } = show();
  const input = container.querySelector('input[type="file"]')!;
  fireEvent.change(input, {
    target: { files: [new File(["a"], "One.pdf"), new File(["b"], "Two.pdf")] },
  });
  await waitFor(() => expect(toast.success).toHaveBeenCalledTimes(1));
  expect(onAttachmentAdded.mock.calls.map(([attachment]) => attachment.id)).toEqual([
    "One.pdf",
    "Two.pdf",
  ]);
});

it("keeps successful uploads when another upload is incomplete and avoids a false success message", async () => {
  jest.mocked(uploadAttachmentDocument).mockResolvedValueOnce({ status: "success" } as never);
  const { container, onAttachmentAdded } = show();
  fireEvent.change(container.querySelector('input[type="file"]')!, {
    target: { files: [new File(["a"], "Missing.pdf"), new File(["b"], "Saved.pdf")] },
  });
  await waitFor(() => expect(toast.error).toHaveBeenCalledTimes(1));
  expect(toast.error).toHaveBeenCalledWith(expect.stringContaining("Missing.pdf"));
  expect(toast.success).not.toHaveBeenCalled();
  expect(onAttachmentAdded.mock.calls.map(([attachment]) => attachment.id)).toEqual(["Saved.pdf"]);
});

it("requests a fresh URL by issue and attachment when opening a managed image", async () => {
  const originalFetch = Object.getOwnPropertyDescriptor(globalThis, "fetch");
  const fetchSpy = jest.fn().mockResolvedValue({
    ok: true,
    blob: async () => new Blob(["photo"], { type: "image/png" }),
  } as Response);
  Object.defineProperty(globalThis, "fetch", { configurable: true, value: fetchSpy });
  const originalCreate = URL.createObjectURL;
  Object.defineProperty(URL, "createObjectURL", {
    configurable: true,
    value: jest.fn(() => "blob:sample"),
  });
  const originalRevoke = URL.revokeObjectURL;
  Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: jest.fn() });
  try {
    jest.mocked(openTaskAttachment).mockResolvedValue("/api/v1/files/secure-stream?file=Fresh.png");
    const { unmount } = show({
      task: {
        ...task,
        attachments: [
          {
            id: "attachment",
            name: "Original.png",
            type: "image",
            createdAt: null,
            url: "/api/v1/files/secure-stream?file=Old.png",
          },
        ],
      },
    });
    fireEvent.click(screen.getByTitle(/Preview image|Lihat gambar/i));
    await waitFor(() =>
      expect(
        screen
          .getAllByAltText("Original.png")
          .some((img) => img.getAttribute("src") === "blob:sample")
      ).toBe(true)
    );
    expect(openTaskAttachment).toHaveBeenCalledWith("project", "issue", "attachment");
    expect(fetchSpy.mock.calls[0][0].toString()).toContain("Fresh.png");
    unmount();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:sample");
  } finally {
    if (originalFetch) Object.defineProperty(globalThis, "fetch", originalFetch);
    else Reflect.deleteProperty(globalThis, "fetch");
    Object.defineProperty(URL, "createObjectURL", { configurable: true, value: originalCreate });
    Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: originalRevoke });
  }
});
