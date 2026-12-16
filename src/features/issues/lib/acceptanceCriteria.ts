import type { Task } from "../../../types";

const MARKER = "<!-- lanpro:acceptance-criteria:v1 -->";

export function readAcceptanceCriteria(value: string): string[] {
  if (!value.trim()) return [];
  const [header, ...lines] = value.replace(/\r\n?/g, "\n").split("\n");
  if (header !== MARKER) return [value];

  const items: string[] = [];
  let prefix = "";
  for (const line of lines) {
    const next = `${items.length + 1}. `;
    if (line.startsWith(next)) {
      items.push(line.slice(next.length));
      prefix = " ".repeat(next.length);
    } else if (items.length && line.startsWith(prefix)) {
      items[items.length - 1] += `\n${line.slice(prefix.length)}`;
    } else {
      return [value];
    }
  }
  return items.length ? items : [value];
}

export function writeAcceptanceCriteria(items: string[]): string {
  const nonEmpty = items.filter((item) => item.trim());
  if (!nonEmpty.length) return "";

  return [
    MARKER,
    ...nonEmpty.map((item, index) => {
      const prefix = `${index + 1}. `;
      const [first, ...rest] = item.replace(/\r\n?/g, "\n").split("\n");
      const indent = " ".repeat(prefix.length);
      return [prefix + first, ...rest.map((line) => indent + line)].join("\n");
    }),
  ].join("\n");
}

// Detail may outlive its row in a filtered list. Never substitute a different project or issue.
export function criteriaTask(
  tasks: Task[],
  detail: Task | null | undefined,
  projectId: string,
  taskId: string
) {
  const matches = (task: Task) => task.id === taskId && task.projectId === projectId;
  return tasks.find(matches) ?? (detail && matches(detail) ? detail : undefined);
}
