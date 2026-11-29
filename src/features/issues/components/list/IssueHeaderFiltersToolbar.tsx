import React from "react";
import { useTranslation } from "react-i18next";
import { Search, Settings2, X } from "lucide-react";
import { styles } from "../../styles";
import { IssueSavedFiltersMenu } from "./IssueSavedFiltersMenu";
import type { IssueFilterSnapshot } from "../../lib/issueFilterSnapshot";

type IssueHeaderFiltersToolbarProps = {
  search: string;
  setSearch: (value: string) => void;
  projectId?: string;
  snapshot: IssueFilterSnapshot;
  onApplySavedFilter: (snapshot: IssueFilterSnapshot) => void;
  hasActiveFilters: boolean;
  clearAll: () => void;
  openColumnSettings: () => void;
};

export const IssueHeaderFiltersToolbar: React.FC<IssueHeaderFiltersToolbarProps> = ({
  search,
  setSearch,
  projectId,
  snapshot,
  onApplySavedFilter,
  hasActiveFilters,
  clearAll,
  openColumnSettings,
}) => {
  const { t } = useTranslation();
  return (
    <div className={styles.toolbar}>
      <div className="flex flex-nowrap items-center gap-2 w-full min-w-0">
        <div className={styles.searchWrapper}>
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-content-subtle group-focus-within:text-primary transition-colors" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t("filters.searchIssues")}
            className={styles.searchInput}
          />
        </div>

        {hasActiveFilters && (
          <button
            type="button"
            onClick={clearAll}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-border-panel-divider bg-surface px-2.5 py-2 text-xs font-medium text-content-secondary hover:text-danger-text"
          >
            <X className="h-3.5 w-3.5" />
            {t("filters.reset")}
          </button>
        )}

        <div className="ml-auto flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={openColumnSettings}
            className="rounded-lg border border-border-panel-divider bg-surface p-2 text-content-muted shadow-soft transition-all hover:border-primary/30 hover:text-primary"
            title={t("filters.configureColumns")}
            aria-label={t("filters.configureColumns")}
          >
            <Settings2 className="h-4 w-4" />
          </button>
          <IssueSavedFiltersMenu
            projectId={projectId}
            currentSnapshot={snapshot}
            onApply={onApplySavedFilter}
          />
        </div>
      </div>
    </div>
  );
};
