import { useTranslation } from "react-i18next";
import React from "react";
import { AnimatePresence } from "motion/react";
import { Search, Filter, X, Calendar, Settings2 } from "lucide-react";
import { cn } from "../../../../lib/utils";
import { styles } from "../../styles";
import { MasterData, UserProfile, Sprint } from "../../../../types";
import {
  ISSUE_ADVANCED_FILTERS_ID,
  IssueAdvancedFiltersExpanded,
} from "./IssueAdvancedFiltersExpanded";
import { IssueSavedFiltersMenu } from "./IssueSavedFiltersMenu";
import type { IssueFilterSnapshot } from "../../lib/issueFilterSnapshot";

interface IssueAdvancedFiltersPanelProps {
  issueSearch: string;
  setIssueSearch: (val: string) => void;
  isFiltersPanelOpen: boolean;
  setIsFiltersPanelOpen: React.Dispatch<React.SetStateAction<boolean>>;
  listFilterStatus: string;
  setListFilterStatus: (val: string) => void;
  listFilterPriority: string;
  setListFilterPriority: (val: string) => void;
  listFilterAssignee: string;
  setListFilterAssignee: (val: string) => void;
  listFilterCategory: string;
  setListFilterCategory: (val: string) => void;
  listFilterSprint: string;
  setListFilterSprint: (val: string) => void;
  listFilterLabel: string;
  setListFilterLabel: (val: string) => void;
  listFilterEnvironment: string;
  setListFilterEnvironment: (val: string) => void;
  listFilterProjectRisk: string;
  setListFilterProjectRisk: (val: string) => void;
  listFilterRelease: string;
  setListFilterRelease: (val: string) => void;
  listFilterResolution: string;
  setListFilterResolution: (val: string) => void;
  listFilterType: string;
  setListFilterType: (val: string) => void;
  listFilterDateType: string;
  setListFilterDateType: (val: string) => void;
  listFilterStartDate: string;
  setListFilterStartDate: (val: string) => void;
  listFilterEndDate: string;
  setListFilterEndDate: (val: string) => void;
  listFilterOverdue: boolean;
  setListFilterOverdue: (val: boolean) => void;
  projectId?: string;
  currentFilterSnapshot: IssueFilterSnapshot;
  onApplySavedFilter: (snapshot: IssueFilterSnapshot) => void;
  projectMembers: UserProfile[];
  sprints: Sprint[];
  masterData: MasterData[];
  allLabels: string[];
  allEnvironments: { id: string; label: string; icon?: string; color?: string }[];
  allProjectRisks: { id: string; label: string; icon?: string; color?: string }[];
  allReleases: { id: string; label: string; icon?: string; color?: string }[];
  allResolutions: { id: string; label: string; icon?: string; color?: string }[];
  allTypes: { id: string; label: string; icon?: string; color?: string }[];
  setIsConfigureColumnsOpen: (val: boolean) => void;
}

export const IssueAdvancedFiltersPanel: React.FC<IssueAdvancedFiltersPanelProps> = ({
  issueSearch,
  setIssueSearch,
  isFiltersPanelOpen,
  setIsFiltersPanelOpen,
  listFilterStatus,
  setListFilterStatus,
  listFilterPriority,
  setListFilterPriority,
  listFilterAssignee,
  setListFilterAssignee,
  listFilterCategory,
  setListFilterCategory,
  listFilterSprint,
  setListFilterSprint,
  listFilterLabel,
  setListFilterLabel,
  listFilterEnvironment,
  setListFilterEnvironment,
  listFilterProjectRisk,
  setListFilterProjectRisk,
  listFilterRelease,
  setListFilterRelease,
  listFilterResolution,
  setListFilterResolution,
  listFilterType,
  setListFilterType,
  listFilterDateType,
  setListFilterDateType,
  listFilterStartDate,
  setListFilterStartDate,
  listFilterEndDate,
  setListFilterEndDate,
  listFilterOverdue,
  setListFilterOverdue,
  projectId,
  currentFilterSnapshot,
  onApplySavedFilter,
  projectMembers,
  sprints,
  masterData,
  allLabels,
  allEnvironments,
  allProjectRisks,
  allReleases,
  allResolutions,
  allTypes,
  setIsConfigureColumnsOpen,
}) => {
  const { t } = useTranslation();
  let activeCount = 0;
  if (listFilterStatus !== "All") activeCount++;
  if (listFilterPriority !== "All") activeCount++;
  if (listFilterAssignee !== "All") activeCount++;
  if (listFilterCategory !== "All") activeCount++;
  if (listFilterSprint !== "All") activeCount++;
  if (listFilterLabel !== "All") activeCount++;
  if (listFilterEnvironment !== "All") activeCount++;
  if (listFilterProjectRisk !== "All") activeCount++;
  if (listFilterRelease !== "All") activeCount++;
  if (listFilterResolution !== "All") activeCount++;
  if (listFilterType !== "All") activeCount++;
  if (listFilterStartDate) activeCount++;
  if (listFilterEndDate) activeCount++;
  if (listFilterOverdue) activeCount++;

  return (
    <>
      {/* Header Toolbar — #363: search + filter + config 1 baris; pill aktif baris bawah */}
      <div className={styles.toolbar}>
        <div className="flex flex-nowrap items-center gap-2 w-full min-w-0">
          <div className={styles.searchWrapper}>
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-content-subtle group-focus-within:text-primary transition-colors" />
            <input
              value={issueSearch}
              onChange={(e) => setIssueSearch(e.target.value)}
              placeholder={t("filters.searchIssues")}
              className={styles.searchInput}
            />
          </div>

          <button
            type="button"
            onClick={() => setIsFiltersPanelOpen((prev) => !prev)}
            className={cn(
              "flex items-center justify-center gap-1.5 p-2 sm:px-3.5 sm:py-2 bg-surface border border-border-panel-divider/80 rounded-md text-content-body hover:text-primary hover:border-primary/40 transition-all text-xs font-medium shadow-xs select-none shrink-0 cursor-pointer",
              isFiltersPanelOpen &&
                "bg-primary-surface/10 border-primary/30 text-primary hover:bg-primary-surface/15"
            )}
            title={t("filters.toggleFilterPanel")}
            aria-label={t("filters.toggleFilterPanel")}
            aria-expanded={isFiltersPanelOpen}
            aria-controls={isFiltersPanelOpen ? ISSUE_ADVANCED_FILTERS_ID : undefined}
          >
            <Filter className="w-3.5 h-3.5 text-content-muted shrink-0" />
            <span className="hidden sm:inline">{t("filters.advancedFilters")}</span>
            {activeCount > 0 && (
              <span className="bg-primary-surface text-content-inverse rounded-full px-1.5 py-0.5 flex items-center justify-center text-[10px] font-semibold leading-none">
                {activeCount}
              </span>
            )}
          </button>

          <div className="flex items-center gap-1.5 shrink-0 ml-auto">
            <button
              type="button"
              onClick={() => setIsConfigureColumnsOpen(true)}
              className="p-2 bg-surface border border-border-panel-divider rounded-lg text-content-muted hover:text-primary hover:border-primary/30 transition-all shadow-soft"
              title={t("filters.configureColumns")}
            >
              <Settings2 className="w-4 h-4" />
            </button>
            <IssueSavedFiltersMenu
              projectId={projectId}
              currentSnapshot={currentFilterSnapshot}
              onApply={onApplySavedFilter}
            />
          </div>
        </div>

        {activeCount > 0 && (
          <div className="flex items-center gap-1.5 flex-wrap max-w-full">
            {listFilterStatus !== "All" && (
              <span
                className={cn(
                  styles.filterPill,
                  "flex items-center gap-1 py-1 px-2.5 rounded-full text-[11px] font-medium"
                )}
              >
                {t("filters.status2")} {listFilterStatus}
                <button
                  type="button"
                  onClick={() => setListFilterStatus("All")}
                  aria-label={t("filters.removeFilter", { name: t("filters.status2") })}
                  className="inline-flex items-center rounded-sm hover:text-danger-text focus-visible:outline-2 focus-visible:outline-primary transition-colors"
                >
                  <X className="w-2.5 h-2.5 ml-1" />
                </button>
              </span>
            )}
            {listFilterPriority !== "All" && (
              <span
                className={cn(
                  styles.filterPillAmber,
                  "flex items-center gap-1 py-1 px-2.5 rounded-full text-[11px] font-medium"
                )}
              >
                {t("filters.priority2")} {listFilterPriority}
                <button
                  type="button"
                  onClick={() => setListFilterPriority("All")}
                  aria-label={t("filters.removeFilter", { name: t("filters.priority2") })}
                  className="inline-flex items-center rounded-sm hover:text-danger-text focus-visible:outline-2 focus-visible:outline-primary transition-colors"
                >
                  <X className="w-2.5 h-2.5 ml-1" />
                </button>
              </span>
            )}
            {listFilterAssignee !== "All" && (
              <span className="text-[10px] leading-none font-medium text-primary bg-primary/10 px-2.5 py-1 rounded-full border border-primary/30 flex items-center gap-1 shadow-soft">
                {t("filters.assignee")}{" "}
                {listFilterAssignee === "unassigned"
                  ? t("bulkActions.unassignedClear")
                  : projectMembers.find((m) => m.uid === listFilterAssignee)?.displayName ||
                    t("newTask.unassigned")}
                <button
                  type="button"
                  onClick={() => setListFilterAssignee("All")}
                  aria-label={t("filters.removeFilter", { name: t("filters.assignee") })}
                  className="inline-flex items-center rounded-sm hover:text-danger-text focus-visible:outline-2 focus-visible:outline-primary transition-colors"
                >
                  <X className="w-2.5 h-2.5 ml-0.5" />
                </button>
              </span>
            )}
            {listFilterOverdue && (
              <span className="text-[10px] leading-none font-medium text-danger-text bg-danger/10 px-2.5 py-1 rounded-full border border-danger/30 flex items-center gap-1 shadow-soft">
                {t("filters.overdueOnly")}
                <button
                  type="button"
                  onClick={() => setListFilterOverdue(false)}
                  aria-label={t("filters.removeFilter", { name: t("filters.overdueOnly") })}
                  className="inline-flex items-center rounded-sm hover:text-danger-text focus-visible:outline-2 focus-visible:outline-primary transition-colors"
                >
                  <X className="w-2.5 h-2.5 ml-0.5" />
                </button>
              </span>
            )}
            {listFilterSprint !== "All" && (
              <span className="text-[11px] font-medium text-content-secondary bg-surface-muted px-2.5 py-1 rounded-full border border-border-panel-divider flex items-center gap-1 shadow-soft">
                {t("filters.sprint2")}{" "}
                {listFilterSprint === "Backlog"
                  ? "Backlog"
                  : sprints?.find((s) => s.id === listFilterSprint)?.name || listFilterSprint}
                <button
                  type="button"
                  onClick={() => setListFilterSprint("All")}
                  aria-label={t("filters.removeFilter", { name: t("filters.sprint2") })}
                  className="inline-flex items-center rounded-sm hover:text-danger-text focus-visible:outline-2 focus-visible:outline-primary transition-colors"
                >
                  <X className="w-2.5 h-2.5 ml-0.5" />
                </button>
              </span>
            )}
            {listFilterCategory !== "All" && (
              <span className="text-[10px] leading-none font-medium text-success-text bg-success/10 px-2.5 py-1 rounded-full border border-success/30 flex items-center gap-1 shadow-soft">
                {t("filters.category")} {listFilterCategory}
                <button
                  type="button"
                  onClick={() => setListFilterCategory("All")}
                  aria-label={t("filters.removeFilter", { name: t("filters.category") })}
                  className="inline-flex items-center rounded-sm hover:text-danger-text focus-visible:outline-2 focus-visible:outline-primary transition-colors"
                >
                  <X className="w-2.5 h-2.5 ml-0.5" />
                </button>
              </span>
            )}
            {listFilterLabel !== "All" && (
              <span className="text-[11px] font-medium text-info-text bg-info/10 px-2.5 py-1 rounded-full border border-info/30 flex items-center gap-1 shadow-soft">
                {t("filters.label2")} {listFilterLabel}
                <button
                  type="button"
                  onClick={() => setListFilterLabel("All")}
                  aria-label={t("filters.removeFilter", { name: t("filters.label2") })}
                  className="inline-flex items-center rounded-sm hover:text-danger-text focus-visible:outline-2 focus-visible:outline-primary transition-colors"
                >
                  <X className="w-2.5 h-2.5 ml-0.5" />
                </button>
              </span>
            )}
            {listFilterEnvironment !== "All" && (
              <span className="text-[11px] font-medium text-warning-text bg-warning/10 px-2.5 py-1 rounded-full border border-warning/30 flex items-center gap-1 shadow-soft">
                {t("filters.environment")} {listFilterEnvironment}
                <button
                  type="button"
                  onClick={() => setListFilterEnvironment("All")}
                  aria-label={t("filters.removeFilter", { name: t("filters.environment") })}
                  className="inline-flex items-center rounded-sm hover:text-danger-text focus-visible:outline-2 focus-visible:outline-primary transition-colors"
                >
                  <X className="w-2.5 h-2.5 ml-0.5" />
                </button>
              </span>
            )}
            {listFilterProjectRisk !== "All" && (
              <span className="text-[10px] leading-none font-medium text-danger-text bg-danger/10 px-2.5 py-1 rounded-full border border-danger/30 flex items-center gap-1 shadow-soft">
                {t("filters.risk")} {listFilterProjectRisk}
                <button
                  type="button"
                  onClick={() => setListFilterProjectRisk("All")}
                  aria-label={t("filters.removeFilter", { name: t("filters.risk") })}
                  className="inline-flex items-center rounded-sm hover:text-danger-text focus-visible:outline-2 focus-visible:outline-primary transition-colors"
                >
                  <X className="w-2.5 h-2.5 ml-0.5" />
                </button>
              </span>
            )}
            {listFilterRelease !== "All" && (
              <span className="text-[11px] font-medium text-success-text bg-success/10 px-2.5 py-1 rounded-full border border-success/30 flex items-center gap-1 shadow-soft">
                {t("filters.release")} {listFilterRelease}
                <button
                  type="button"
                  onClick={() => setListFilterRelease("All")}
                  aria-label={t("filters.removeFilter", { name: t("filters.release") })}
                  className="inline-flex items-center rounded-sm hover:text-danger-text focus-visible:outline-2 focus-visible:outline-primary transition-colors"
                >
                  <X className="w-2.5 h-2.5 ml-0.5" />
                </button>
              </span>
            )}
            {listFilterResolution !== "All" && (
              <span className="text-[10px] leading-none font-medium text-info-text bg-info/10 px-2.5 py-1 rounded-full border border-info/30 flex items-center gap-1 shadow-soft">
                {t("filters.resolution")} {listFilterResolution}
                <button
                  type="button"
                  onClick={() => setListFilterResolution("All")}
                  aria-label={t("filters.removeFilter", { name: t("filters.resolution") })}
                  className="inline-flex items-center rounded-sm hover:text-danger-text focus-visible:outline-2 focus-visible:outline-primary transition-colors"
                >
                  <X className="w-2.5 h-2.5 ml-0.5" />
                </button>
              </span>
            )}
            {listFilterType !== "All" && (
              <span className="text-[11px] font-medium text-content-secondary bg-surface-muted px-2.5 py-1 rounded-full border border-border-panel-divider flex items-center gap-1 shadow-soft">
                {t("filters.issueType")} {listFilterType}
                <button
                  type="button"
                  onClick={() => setListFilterType("All")}
                  aria-label={t("filters.removeFilter", { name: t("filters.issueType") })}
                  className="inline-flex items-center rounded-sm hover:text-danger-text focus-visible:outline-2 focus-visible:outline-primary transition-colors"
                >
                  <X className="w-2.5 h-2.5 ml-0.5" />
                </button>
              </span>
            )}
            {(listFilterStartDate || listFilterEndDate) && (
              <span className="text-[10px] leading-none font-medium text-content-secondary bg-surface-muted px-2.5 py-1 rounded-full border border-border-panel-divider flex items-center gap-1 shadow-soft">
                <Calendar className="w-3 h-3 text-content-muted shrink-0" />
                Date (
                {listFilterDateType === "dueDate"
                  ? "Due"
                  : listFilterDateType === "startDate"
                    ? "Start"
                    : listFilterDateType === "endDate"
                      ? "End"
                      : listFilterDateType === "createdAt"
                        ? "Created"
                        : "Any"}
                ): {listFilterStartDate || "∞"} {t("rakit.dateTo")} {listFilterEndDate || "∞"}
                <button
                  type="button"
                  onClick={() => {
                    setListFilterStartDate("");
                    setListFilterEndDate("");
                  }}
                  aria-label={t("filters.removeFilter", { name: t("filters.groupDateRange") })}
                  className="inline-flex items-center rounded-sm hover:text-danger-text focus-visible:outline-2 focus-visible:outline-primary transition-colors"
                >
                  <X className="w-2.5 h-2.5 ml-0.5" />
                </button>
              </span>
            )}
          </div>
        )}
      </div>

      {/* Expandable Advanced Filters Panel content */}
      <AnimatePresence initial={false}>
        {isFiltersPanelOpen && (
          <IssueAdvancedFiltersExpanded
            listFilterStatus={listFilterStatus}
            setListFilterStatus={setListFilterStatus}
            listFilterPriority={listFilterPriority}
            setListFilterPriority={setListFilterPriority}
            listFilterAssignee={listFilterAssignee}
            setListFilterAssignee={setListFilterAssignee}
            listFilterSprint={listFilterSprint}
            setListFilterSprint={setListFilterSprint}
            listFilterLabel={listFilterLabel}
            setListFilterLabel={setListFilterLabel}
            listFilterCategory={listFilterCategory}
            setListFilterCategory={setListFilterCategory}
            listFilterEnvironment={listFilterEnvironment}
            setListFilterEnvironment={setListFilterEnvironment}
            listFilterProjectRisk={listFilterProjectRisk}
            setListFilterProjectRisk={setListFilterProjectRisk}
            listFilterRelease={listFilterRelease}
            setListFilterRelease={setListFilterRelease}
            listFilterResolution={listFilterResolution}
            setListFilterResolution={setListFilterResolution}
            listFilterType={listFilterType}
            setListFilterType={setListFilterType}
            listFilterDateType={listFilterDateType}
            setListFilterDateType={setListFilterDateType}
            listFilterStartDate={listFilterStartDate}
            setListFilterStartDate={setListFilterStartDate}
            listFilterEndDate={listFilterEndDate}
            setListFilterEndDate={setListFilterEndDate}
            listFilterOverdue={listFilterOverdue}
            setListFilterOverdue={setListFilterOverdue}
            projectMembers={projectMembers}
            sprints={sprints}
            masterData={masterData}
            allLabels={allLabels}
            allEnvironments={allEnvironments}
            allProjectRisks={allProjectRisks}
            allReleases={allReleases}
            allResolutions={allResolutions}
            allTypes={allTypes}
          />
        )}
      </AnimatePresence>
    </>
  );
};
