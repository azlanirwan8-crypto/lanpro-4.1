import { useTranslation } from "react-i18next";
import type { DiscussionPoint } from "../../../types/meeting";

export function DiscussionPointContent({ point, pic }: { point: DiscussionPoint; pic?: string }) {
  const { t } = useTranslation();
  const target = point.targetDate || point.target_date;
  const sections = [
    [t("discussion.notesLabel"), point.keterangan?.trim() || point.comment?.trim()],
    [
      t("discussion.followUp"),
      point.tindakanLanjut?.trim() || point.next_action?.trim() || point.tindakan_lanjut?.trim(),
    ],
  ];

  return (
    <div className="space-y-5">
      <header className="space-y-2">
        <p className="text-xs font-medium text-content-muted">{t("discussion.concernTopic")}</p>
        <h3 className="whitespace-pre-wrap break-words text-base font-semibold leading-relaxed text-content-strong">
          {point.concern?.trim() || "—"}
        </h3>
      </header>
      {(pic || target) && (
        <dl className="flex flex-wrap gap-x-8 gap-y-3 rounded-md bg-surface-muted px-4 py-3 text-sm">
          {pic && (
            <div>
              <dt className="text-xs text-content-muted">{t("discussion.thPic")}</dt>
              <dd className="mt-1 break-words text-content-body">{pic}</dd>
            </div>
          )}
          {target && (
            <div>
              <dt className="text-xs text-content-muted">{t("discussion.thTargetDate")}</dt>
              <dd className="mt-1 text-content-body">{target}</dd>
            </div>
          )}
        </dl>
      )}
      {sections.map(
        ([label, value]) =>
          value && (
            <section key={label} className="space-y-2 border-t border-border-panel-divider pt-4">
              <h4 className="text-sm font-semibold text-content-strong">{label}</h4>
              <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-content-body">
                {value}
              </p>
            </section>
          )
      )}
    </div>
  );
}
