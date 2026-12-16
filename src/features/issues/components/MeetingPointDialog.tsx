import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { IssueReference } from "../../../types/issueReference";
import { fetchReferencedPoint } from "../../meeting-notes/services/meeting.service";
import { DiscussionPointContent } from "../../meeting-notes/components/DiscussionPointContent";
import { ReferencedPointComments } from "../../meeting-notes/components/ReferencedPointComments";

export function MeetingPointDialog({
  projectId,
  reference,
  onClose,
}: {
  projectId: string;
  reference: Extract<IssueReference, { kind: "meeting" }>;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const dialog = useRef<HTMLDialogElement>(null);
  const [point, setPoint] = useState<
    Awaited<ReturnType<typeof fetchReferencedPoint>>["point"] | null
  >();
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    const request = new AbortController();
    fetchReferencedPoint(reference.meetingId, reference.id, request.signal)
      .then(({ meeting, point }) => {
        if (request.signal.aborted) return;
        setPoint(
          meeting.projectId === projectId &&
            meeting.id === reference.meetingId &&
            point.meetingId === meeting.id &&
            point.id === reference.id
            ? point
            : null
        );
      })
      .catch(() => {
        if (!request.signal.aborted) setPoint(null);
      });
    return () => {
      request.abort();
      el.close();
    };
  }, [projectId, reference]);
  return (
    <dialog
      ref={dialog}
      onCancel={onClose}
      onKeyDown={(e) => e.stopPropagation()}
      aria-label={t("discussion.pointDetails")}
      className="m-auto max-h-[85dvh] w-11/12 max-w-2xl space-y-4 overflow-auto rounded-xl bg-surface p-5 text-content-body shadow-xl backdrop:bg-surface-inverse/50"
    >
      <header className="flex items-center justify-between gap-3">
        <h2 className="break-words font-semibold">{reference.meetingTitle}</h2>
        <button type="button" className="text-sm text-primary" onClick={onClose}>
          {t("common.close")}
        </button>
      </header>
      {point ? (
        <>
          <DiscussionPointContent point={point} />
          <ReferencedPointComments pointId={reference.id} />
        </>
      ) : point === null ? (
        <p role="alert">{t("issueReferences.openFailed")}</p>
      ) : (
        <p role="status">{t("issueReferences.loading")}</p>
      )}
    </dialog>
  );
}
