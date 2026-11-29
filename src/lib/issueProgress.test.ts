import { issueProgressForStatus } from "./issueProgress";

describe("issueProgressForStatus", () => {
  it("normalizes the status before returning its progress value", () => {
    expect(issueProgressForStatus(" Done ")).toBe(100);
    expect(issueProgressForStatus("Code Review")).toBe(75);
    expect(issueProgressForStatus("In Progress")).toBe(50);
    expect(issueProgressForStatus("To Do")).toBe(0);
    expect(issueProgressForStatus(null)).toBe(0);
  });
});
