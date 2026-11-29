import React from "react";
import { cn } from "../../lib/utils";

interface DataTablePaginationProps {
  page: number;
  totalPages: number;
  onPage: (page: number) => void;
  previousLabel: string;
  nextLabel: string;
  disabled?: boolean;
}

export function DataTablePagination({
  page,
  totalPages,
  onPage,
  previousLabel,
  nextLabel,
  disabled = false,
}: DataTablePaginationProps) {
  const last = Math.max(1, totalPages);
  const current = Math.max(1, Math.min(page, last));
  const start = Math.max(2, Math.min(current - 1, last - 3));
  const middle = Array.from({ length: Math.min(3, Math.max(0, last - 2)) }, (_, i) => start + i);
  const pages = last <= 7 ? Array.from({ length: last }, (_, i) => i + 1) : [1, ...middle, last];
  const buttonClass =
    "data-table-page-control px-2.5 whitespace-nowrap rounded-md disabled:opacity-45 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-primary";

  return (
    <div className="flex min-w-0 max-w-full items-center gap-1 overflow-x-auto py-0.5">
      <button
        type="button"
        className={buttonClass}
        disabled={disabled || current <= 1}
        onClick={() => onPage(current - 1)}
      >
        {previousLabel}
      </button>
      {pages.map((entry, index) => (
        <React.Fragment key={entry}>
          {index > 0 && entry - pages[index - 1] > 1 && (
            <span className="text-content-muted px-1" aria-hidden="true">
              &hellip;
            </span>
          )}
          <button
            type="button"
            className={cn(
              buttonClass,
              "min-w-8 shrink-0",
              entry === current && "data-table-current-page"
            )}
            aria-current={entry === current ? "page" : undefined}
            disabled={disabled}
            onClick={() => onPage(entry)}
          >
            {entry}
          </button>
        </React.Fragment>
      ))}
      <button
        type="button"
        className={buttonClass}
        disabled={disabled || current >= last}
        onClick={() => onPage(current + 1)}
      >
        {nextLabel}
      </button>
    </div>
  );
}
