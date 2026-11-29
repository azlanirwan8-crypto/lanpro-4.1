import React from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { fetchIssueListFilterOptions } from "../../../../services/taskService";
import { IssueColumnFilter } from "./IssueColumnFilter";

jest.mock("react-i18next", () => {
  const translate = (key: string) => key;
  return { useTranslation: () => ({ t: translate }) };
});

jest.mock("../../../../services/taskService", () => ({
  fetchIssueListFilterOptions: jest.fn(),
}));

const dasar = {
  label: "issueColumns.status",
  projectId: "project-1",
  search: "",
  filters: { filters: {}, dateRanges: {} },
  mineOnly: false,
  field: "status" as const,
  masterData: [],
  members: [],
  sprints: [],
};

const loadOptions = fetchIssueListFilterOptions as jest.Mock;

describe("IssueColumnFilter (#888)", () => {
  beforeEach(() => {
    loadOptions.mockResolvedValue({ status: "success", data: ["Done", "To Do"] });
  });

  afterEach(() => jest.clearAllMocks());

  it("supports multi-select and applies the draft values", async () => {
    const onValuesChange = jest.fn();
    render(<IssueColumnFilter {...dasar} onValuesChange={onValuesChange} />);

    fireEvent.click(screen.getByRole("button", { name: "filters.columnFilter" }));
    const dialog = await screen.findByRole("dialog");
    const done = await within(dialog).findByLabelText("Done");
    const todo = within(dialog).getByLabelText("To Do");
    fireEvent.click(done);
    fireEvent.click(todo);
    fireEvent.click(within(dialog).getByRole("button", { name: "filters.apply" }));

    expect(onValuesChange).toHaveBeenCalledWith(["Done", "To Do"]);
  });

  it("searches the loaded option list", async () => {
    render(<IssueColumnFilter {...dasar} />);

    fireEvent.click(screen.getByRole("button", { name: "filters.columnFilter" }));
    const dialog = await screen.findByRole("dialog");
    await within(dialog).findByLabelText("Done");
    fireEvent.change(within(dialog).getByPlaceholderText("filters.searchIssues"), {
      target: { value: "done" },
    });

    await waitFor(() => {
      expect(within(dialog).queryByLabelText("To Do")).not.toBeInTheDocument();
      expect(within(dialog).getByLabelText("Done")).toBeInTheDocument();
    });
  });

  it("shows MasterData labels for server option codes", async () => {
    loadOptions.mockResolvedValue({ status: "success", data: ["risk_high"] });
    render(
      <IssueColumnFilter
        {...dasar}
        field="projectRisk"
        masterData={[
          {
            id: "risk-high",
            type: "project_risk",
            code: "risk_high",
            label: "High Risk",
            order: 1,
          },
        ]}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "filters.columnFilter" }));
    expect(await screen.findByLabelText("High Risk")).toBeInTheDocument();
  });
});
