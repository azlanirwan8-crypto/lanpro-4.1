import { fireEvent, render, screen } from "@testing-library/react";
import type { UserProfile } from "../../../types";
import { CoveragePicFilter } from "./CoveragePicFilter";

const members = [
  {
    uid: "uid-reny",
    id: "profile-reny",
    displayName: "Reny Pratama",
  },
] as UserProfile[];

it("shows an icon-only trigger, then the member name in the menu and on the selected trigger", () => {
  const onChange = jest.fn();
  const view = render(
    <CoveragePicFilter card="Sprint" members={members} selected="" onChange={onChange} />
  );
  const allPicsButton = screen.getByRole("button");

  expect(allPicsButton).toHaveAttribute("title");
  expect(allPicsButton).not.toHaveTextContent("Reny Pratama");
  fireEvent.click(allPicsButton);
  fireEvent.click(screen.getByRole("option", { name: /Reny Pratama/i }));
  expect(onChange).toHaveBeenCalledWith("uid-reny");

  view.rerender(
    <CoveragePicFilter card="Sprint" members={members} selected="uid-reny" onChange={onChange} />
  );
  const selectedButton = screen.getByRole("button", { name: /Reny Pratama/i });
  expect(selectedButton).toHaveAttribute("title", "Reny Pratama");
  expect(selectedButton).not.toHaveTextContent("Reny Pratama");
});
