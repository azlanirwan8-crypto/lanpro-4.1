import { useTranslation } from "react-i18next";
import { Button } from "../../../components/ui/CoreUI";
import type { DiscussionPoint } from "../../../types/meeting";
import { DiscussionPointContent } from "./DiscussionPointContent";
import { ReferencedPointComments } from "./ReferencedPointComments";

export function ReferencedPointDetail({
  point,
  onShowAll,
}: {
  point: DiscussionPoint;
  onShowAll: () => void;
}) {
  const { t } = useTranslation();
  return (
    <section
      aria-labelledby="referenced-point-title"
      className="mx-auto w-full max-w-4xl space-y-5 rounded-lg border border-border-panel-divider bg-surface p-4 sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="referenced-point-title" className="text-sm font-semibold text-content-strong">
          {t("discussion.pointDetails")}
        </h2>
        <Button type="button" variant="outline" size="sm" onClick={onShowAll}>
          {t("issueReferences.showAllMeetingPoints")}
        </Button>
      </div>
      <DiscussionPointContent point={point} />
      {point.id && <ReferencedPointComments key={point.id} pointId={point.id} />}
    </section>
  );
}
