import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { DataTablePagination } from "./DataTablePagination";

describe("DataTablePagination", () => {
  const labels = { previousLabel: "Previous", nextLabel: "Next" };

  it("shows the single page and disables navigation", () => {
    render(<DataTablePagination {...labels} page={1} totalPages={1} onPage={jest.fn()} />);
    expect(screen.getByRole("button", { name: "1" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("button", { name: "Previous" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
  });

  it("bounds the displayed page numbers while keeping navigation and endpoints usable", () => {
    const onPage = jest.fn();
    render(<DataTablePagination {...labels} page={50} totalPages={100} onPage={onPage} />);

    expect(screen.getAllByRole("button")).toHaveLength(7);
    expect(screen.getByRole("button", { name: "50" })).toHaveAttribute("aria-current", "page");
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    fireEvent.click(screen.getByRole("button", { name: "100" }));
    expect(onPage.mock.calls).toEqual([[51], [100]]);
  });
});
