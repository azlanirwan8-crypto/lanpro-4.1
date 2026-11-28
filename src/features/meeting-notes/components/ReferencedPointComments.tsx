import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "../../../components/ui/CoreUI";
import { waktuPesan } from "../../../lib/waktuPesan";
import type { DiscussionPointComment } from "../../../types/meeting";
import { fetchReferencedPointComments } from "../services/meeting.service";
import { IsiPesan } from "./LaciUtas";

const previewSize = 3;

export function ReferencedPointComments({ pointId }: { pointId: string }) {
  const { t, i18n } = useTranslation();
  const [comments, setComments] = useState<DiscussionPointComment[]>();
  const [failed, setFailed] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const request = new AbortController();
    fetchReferencedPointComments(pointId, request.signal).then(
      (items) => {
        if (!request.signal.aborted) setComments(items);
      },
      () => {
        if (!request.signal.aborted) setFailed(true);
      }
    );
    return () => request.abort();
  }, [pointId, attempt]);

  const visible = expanded ? comments : comments?.slice(-previewSize);
  return (
    <section
      aria-labelledby="referenced-point-comments"
      className="space-y-4 border-t border-border-panel-divider pt-5"
    >
      <h3 id="referenced-point-comments" className="text-sm font-semibold text-content-strong">
        {t("issueReferences.comments")}{" "}
        {comments && (
          <span className="ml-1 font-normal text-content-muted">({comments.length})</span>
        )}
      </h3>
      {!comments && !failed && (
        <p role="status" className="text-sm text-content-muted">
          {t("issueReferences.loadingComments")}
        </p>
      )}
      {failed && (
        <div role="alert" className="flex flex-wrap items-center gap-2 text-sm text-content-muted">
          <span>{t("issueReferences.commentsFailed")}</span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setFailed(false);
              setAttempt((n) => n + 1);
            }}
          >
            {t("issueReferences.retry")}
          </Button>
        </div>
      )}
      {comments?.length === 0 && (
        <p className="text-sm text-content-muted">{t("issueReferences.noComments")}</p>
      )}
      {Boolean(visible?.length) && (
        <ol className="divide-y divide-border-panel-divider">
          {visible?.map((comment) => {
            const date = comment.createdAt || comment.created_at;
            return (
              <li key={comment.id} className="space-y-1.5 py-3 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <span className="text-sm font-medium text-content-strong">
                    {comment.userName || comment.user_name || t("issueReferences.commentAuthor")}
                  </span>
                  {date && (
                    <time dateTime={date} className="text-xs text-content-muted">
                      {waktuPesan(date, { t, bahasa: i18n.language })}
                    </time>
                  )}
                </div>
                <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-content-body">
                  <IsiPesan isi={comment.commentText || comment.comment_text || ""} />
                </p>
              </li>
            );
          })}
        </ol>
      )}
      {comments && comments.length > previewSize && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded
            ? t("issueReferences.showRecentComments")
            : t("issueReferences.showAllComments", { count: comments.length })}
        </Button>
      )}
    </section>
  );
}
