import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AcceptanceCriteriaPanel } from "./AcceptanceCriteriaPanel";
import {
  uploadAttachmentDocument,
  addTaskAttachment,
  openTaskAttachment,
} from "../../services/issues.service";
import { splitCriterion } from "./CriterionImages";
import { readAcceptanceCriteria } from "../../lib/acceptanceCriteria";
jest.mock("../../services/issues.service");
it("saves two images without storing signed URLs and retries without uploading twice", async () => {
  const ids = ["11111111-1111-4111-8111-111111111111", "22222222-2222-4222-8222-222222222222"];
  const scope = { taskId: "a", projectId: "p", added: jest.fn() };
  const save = jest.fn().mockResolvedValueOnce(false).mockResolvedValue(true);
  jest.mocked(uploadAttachmentDocument).mockResolvedValue({
    status: "success",
    data: {
      filename: "img.png",
      originalName: "img.png",
      url: "/uploads/img.png?token=test",
      size: 1,
    },
  });
  for (const id of ids)
    jest.mocked(addTaskAttachment).mockResolvedValueOnce({
      status: "success",
      data: { id, name: "image", url: "local", type: "image", createdAt: null },
    });
  const { container, rerender } = render(
    <AcceptanceCriteriaPanel canEdit scope={scope} onSave={save} />
  );
  fireEvent.click(container.querySelector("summary")!);
  fireEvent.click(screen.getByRole("button", { name: /Tambah kriteria|Add criterion/i }));
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "Photo" } });
  const input = container.querySelector("input")!;
  fireEvent.change(input, {
    target: { files: [new File(["a"], "doc.txt", { type: "text/plain" })] },
  });
  expect(screen.getByRole("alert")).toBeVisible();
  fireEvent.change(input, {
    target: { files: ids.map((id) => new File(["a"], id + ".png", { type: "image/png" })) },
  });
  expect(uploadAttachmentDocument).not.toHaveBeenCalled();
  const submit = screen.getByRole("button", { name: /^(Simpan|Save)$/i });
  fireEvent.click(submit);
  await screen.findByRole("alert");
  fireEvent.click(submit);
  await waitFor(() => expect(save).toHaveBeenCalledTimes(2));
  expect(uploadAttachmentDocument).toHaveBeenCalledTimes(2);
  const stored = save.mock.calls[1][0];
  expect(stored).not.toContain("token=");
  expect(splitCriterion(readAcceptanceCriteria(stored)[0])).toEqual({ text: "Photo", images: ids });
  rerender(<AcceptanceCriteriaPanel canEdit={false} scope={scope} value={stored} onSave={save} />);
  fireEvent.click(container.querySelectorAll("summary")[1]);
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  jest.mocked(openTaskAttachment).mockResolvedValue("/api/v1/files/secure-stream?token=test");
  fireEvent.click(screen.getByRole("button", { name: /\(2\)/ }));
  expect(await screen.findByRole("img")).toBeVisible();
  expect(openTaskAttachment).toHaveBeenCalledWith("p", "a", ids[0]);
  fireEvent.click(screen.getByRole("button", { name: /Next|Berikut|Selanjutnya/i }));
  await waitFor(() => expect(openTaskAttachment).toHaveBeenCalledWith("p", "a", ids[1]));
  expect(container.querySelector("input")).toBeNull();
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  fireEvent.click(screen.getByRole("button", { name: /Close|Tutup/i }));
  rerender(<AcceptanceCriteriaPanel canEdit scope={scope} value={stored} onSave={save} />);
  fireEvent.click(
    screen.getByRole("button", { name: /Edit criteria|Edit kriteria|Ubah kriteria/i })
  );
  fireEvent.click(screen.getByRole("button", { name: /\(2\)/ }));
  fireEvent.click(screen.getByRole("button", { name: /Remove image|Lepas gambar/i }));
  fireEvent.click(screen.getByRole("button", { name: /Close|Tutup/i }));
  fireEvent.click(screen.getByRole("button", { name: /^(Simpan|Save)$/i }));
  await waitFor(() => expect(save).toHaveBeenCalledTimes(3));
  expect(splitCriterion(readAcceptanceCriteria(save.mock.calls[2][0])[0]).images).toEqual([ids[1]]);
  expect(uploadAttachmentDocument).toHaveBeenCalledTimes(2);
});
