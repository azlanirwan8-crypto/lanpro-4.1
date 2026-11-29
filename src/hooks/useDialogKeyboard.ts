import { useEffect, useRef, type KeyboardEvent } from "react";

const FOCUSABLE =
  "a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), summary, [tabindex='0'], [contenteditable='true']";

export function useDialogKeyboard(open: boolean, onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!open || !dialog) return;
    const trigger = document.activeElement;
    dialog.focus();
    return () => {
      const active = document.activeElement;
      if (
        trigger instanceof HTMLElement &&
        trigger.isConnected &&
        (active === document.body || dialog.contains(active))
      ) {
        trigger.focus();
      }
    };
  }, [open]);

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.defaultPrevented || !event.currentTarget.contains(event.target as Node)) return;
    if (event.key === "Escape") {
      event.stopPropagation();
      onClose();
      return;
    }
    if (event.key !== "Tab") return;

    const controls = Array.from(
      event.currentTarget.querySelectorAll<HTMLElement>(FOCUSABLE)
    ).filter((node) => node.getClientRects().length > 0 && node.tabIndex >= 0);
    const first = controls[0];
    const last = controls.at(-1);
    if (
      !first ||
      (event.shiftKey
        ? event.target === first || event.target === ref.current
        : event.target === last)
    ) {
      event.preventDefault();
      (event.shiftKey ? last : first)?.focus();
    }
  }

  return { ref, tabIndex: -1, onKeyDown, role: "dialog" as const, "aria-modal": true };
}
