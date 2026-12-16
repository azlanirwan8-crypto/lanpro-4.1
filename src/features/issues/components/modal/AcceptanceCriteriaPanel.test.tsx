import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AcceptanceCriteriaPanel } from "./AcceptanceCriteriaPanel";
import { readAcceptanceCriteria, writeAcceptanceCriteria } from "../../lib/acceptanceCriteria";

function openPanel(container: HTMLElement) {
  fireEvent.click(container.querySelector("summary")!);
}

const addLabel = /^(Tambah kriteria|Add criterion)$/i;
const saveLabel = /^(Simpan|Save)$/i;

it("menjaga teks lama tetap utuh dan dapat menambah hanya satu baris tanpa membuka kriteria lain", async () => {
  const original = "Kriteria lama\n\nParagraf kedua\n\n1. Daftar bawaan";
  const onSave = jest.fn().mockResolvedValue(true);
  const { container } = render(
    <AcceptanceCriteriaPanel value={original} canEdit onSave={onSave} />
  );
  expect(readAcceptanceCriteria(original)).toEqual([original]);
  expect(container.querySelector("details")).not.toHaveAttribute("open");
  openPanel(container);

  fireEvent.click(screen.getByRole("button", { name: addLabel }));
  const field = screen.getByRole("textbox");
  expect(field).toHaveFocus();
  expect(field).toHaveValue("");
  expect(screen.queryByRole("button", { name: addLabel })).toBeNull();
  expect(screen.getByRole("button", { name: saveLabel })).toBeDisabled();
  fireEvent.change(field, { target: { value: "Kriteria baru pertama\n1. Contoh di dalam item" } });
  expect(onSave).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: saveLabel }));

  await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
  const [stored, expected] = onSave.mock.calls[0];
  expect(expected).toBe(original);

  expect(readAcceptanceCriteria(stored)).toEqual([
    original,
    "Kriteria baru pertama\n1. Contoh di dalam item",
  ]);
});

it("pembaca dapat membuka beberapa kriteria secara independen tanpa kontrol edit", () => {
  const onSave = jest.fn();
  const { container } = render(
    <AcceptanceCriteriaPanel
      value={writeAcceptanceCriteria([
        "Kriteria satu\n\nLangkah satu",
        "Kriteria dua\n\nLangkah dua",
      ])}
      canEdit={false}
      onSave={onSave}
    />
  );
  openPanel(container);
  const one = container.querySelector("ol > li:first-child summary")!;
  const two = container.querySelector("ol > li:nth-child(2) summary")!;
  expect(one).toHaveTextContent("Kriteria satu");
  expect(two).toHaveTextContent("Kriteria dua");
  const [first, second] = [one.closest("details"), two.closest("details")];
  expect(first).not.toHaveAttribute("open");
  expect(second).not.toHaveAttribute("open");
  fireEvent.click(one);
  expect(first).toHaveAttribute("open");
  expect(second).not.toHaveAttribute("open");
  expect(screen.getByText(/Langkah satu/)).toBeVisible();
  fireEvent.click(two);
  expect(first).toHaveAttribute("open");
  expect(second).toHaveAttribute("open");
  expect(screen.getByText(/Langkah dua/)).toBeVisible();
  fireEvent.click(one);
  expect(first).not.toHaveAttribute("open");
  expect(second).toHaveAttribute("open");
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
  expect(onSave).not.toHaveBeenCalled();
});

it("mempertahankan draf saat simpan gagal dan mencegah simpan ulang selama permintaan berlangsung", async () => {
  let finish!: (result: boolean) => void;
  const onSave = jest
    .fn()
    .mockImplementationOnce(
      () =>
        new Promise<boolean>((resolve) => {
          finish = resolve;
        })
    )
    .mockResolvedValue(true);
  const { container } = render(<AcceptanceCriteriaPanel canEdit onSave={onSave} />);
  openPanel(container);
  fireEvent.click(screen.getByRole("button", { name: addLabel }));
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "Draf saya" } });
  fireEvent.click(screen.getByRole("button", { name: saveLabel }));
  const saving = screen.getByRole("button", { name: /Menyimpan|Saving/i });
  expect(saving).toBeDisabled();
  fireEvent.click(saving);
  expect(onSave).toHaveBeenCalledTimes(1);

  finish(false);
  expect(await screen.findByRole("alert")).toBeVisible();
  expect(screen.getByRole("textbox")).toHaveValue("Draf saya");
  fireEvent.click(screen.getByRole("button", { name: saveLabel }));
  await waitFor(() => expect(screen.queryByRole("textbox")).not.toBeInTheDocument());
  expect(onSave).toHaveBeenCalledTimes(2);
});

it("mendeteksi kriteria terbaru dari server sambil mempertahankan draf", () => {
  const onSave = jest.fn();
  const { container, rerender } = render(
    <AcceptanceCriteriaPanel value="Versi awal" canEdit onSave={onSave} />
  );
  openPanel(container);
  fireEvent.click(screen.getByRole("button", { name: addLabel }));
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "draft" } });
  rerender(<AcceptanceCriteriaPanel value="Versi baru" canEdit onSave={onSave} />);
  expect(screen.getByRole("alert")).toBeVisible();
  expect(screen.getByRole("button", { name: saveLabel })).toBeDisabled();
  expect(screen.getByRole("textbox")).toHaveValue("draft");
  expect(onSave).not.toHaveBeenCalled();
});

it("edits only the selected row and preserves adjacent image references", async () => {
  const rows = ["one\n<!-- lanpro:images:11111111-1111-4111-8111-111111111111 -->", "two", "three"];
  const value = writeAcceptanceCriteria(rows);
  const onSave = jest.fn().mockRejectedValueOnce({ status: 409 }).mockResolvedValue(true);
  const { container } = render(<AcceptanceCriteriaPanel value={value} canEdit onSave={onSave} />);
  openPanel(container);
  fireEvent.click(screen.getByRole("button", { name: /Edit (criterion|kriteria) 2/i }));
  const field = screen.getByRole("textbox");
  expect(field).toHaveValue("two");
  fireEvent.change(field, { target: { value: "updated" } });
  fireEvent.click(screen.getByRole("button", { name: saveLabel }));
  expect(await screen.findByRole("alert")).toBeVisible();
  expect(field).toHaveValue("updated");
  expect(onSave).toHaveBeenCalledWith(
    writeAcceptanceCriteria([rows[0], "updated", "three"]),
    value
  );
});
it("requires confirmation and only removes one criterion", async () => {
  const value = writeAcceptanceCriteria(["one", "two", "three"]);
  const onSave = jest.fn().mockResolvedValue(true);
  const { container } = render(<AcceptanceCriteriaPanel value={value} canEdit onSave={onSave} />);
  openPanel(container);
  fireEvent.click(screen.getByRole("button", { name: /Edit (criterion|kriteria) 2/i }));
  fireEvent.click(screen.getByRole("button", { name: /Remove criterion 2|Hapus kriteria 2/i }));
  expect(onSave).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: /^Delete|^Hapus/i }));
  await waitFor(() =>
    expect(onSave).toHaveBeenCalledWith(writeAcceptanceCriteria(["one", "three"]), value)
  );
});
