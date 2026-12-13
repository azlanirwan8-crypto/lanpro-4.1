import { statusSelesai, type StatusMasterLike } from "./statusSelesai";

const key = (value: unknown) =>
  String(value ?? "")
    .trim()
    .toLowerCase();
const isRetestKey = (value: unknown) =>
  /^(ready for retest|retest)$/.test(key(value).replace(/[_-]+/g, " "));

export function isLegacyQaBug(description: unknown): boolean {
  return /^(?:### Detail Bug\r?\nOrigin: TC #\d+|Bug otomatis dibuat dari QA Test Case \[)/i.test(
    String(description ?? "")
  );
}

export function resolveQaCompletion(
  requested: string | undefined,
  current: string,
  qaOrigin: boolean,
  tests: { status?: string }[],
  master: StatusMasterLike[]
) {
  const direct = { status: requested, qaAction: undefined, error: undefined };
  if (!requested || !qaOrigin) return direct;

  const retest = master.find(
    (item) =>
      key(item.type) === "status" &&
      item.code &&
      (isRetestKey(item.label) || isRetestKey(item.code)) &&
      !statusSelesai(item.code, master)
  );
  const currentInRetest = isRetestKey(current) || (retest && key(current) === key(retest.code));
  const requestedInRetest =
    isRetestKey(requested) || (retest && key(requested) === key(retest.code));

  if (requestedInRetest && !currentInRetest && retest?.code && tests.length) {
    return { status: retest.code, qaAction: "retest" as const, error: undefined };
  }
  if (!statusSelesai(requested, master) || statusSelesai(current, master)) return direct;

  if (!tests.length) return { ...direct, error: "missingTest" as const };
  if (currentInRetest) {
    return tests.every((test) => key(test.status) === "passed")
      ? { status: requested, qaAction: "complete" as const, error: undefined }
      : { ...direct, error: "notPassed" as const };
  }
  if (!retest?.code) return { ...direct, error: "missingStatus" as const };
  return { status: retest.code, qaAction: "retest" as const, error: undefined };
}
