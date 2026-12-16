import {
  CriterionImages,
  splitCriterion,
  storeCriterion,
  type Picture,
  type ImageScope,
} from "./CriterionImages";
import { useId, useRef, useState } from "react";
import { CheckCircle2, ChevronDown, ChevronRight, Plus, Trash2, Pencil } from "lucide-react";
import { useTranslation } from "react-i18next";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { JUDUL_SECTION, KARTU_SECTION, TEXTAREA_ISIAN } from "../../../../components/ui/gayaForm";
import { readAcceptanceCriteria, writeAcceptanceCriteria } from "../../lib/acceptanceCriteria";
import { Button } from "./TaskDetailPrimitives";

interface CriteriaDraft {
  original: string;
  index: number;
  text: string;
  images: Picture[];
  removing: boolean;
}

interface AcceptanceCriteriaPanelProps {
  scope?: ImageScope;
  value?: string | null;
  canEdit: boolean;
  disabled?: boolean;
  onSave: (value: string, original: string) => Promise<boolean>;
}

export function AcceptanceCriteriaPanel({
  scope,
  value,
  canEdit,
  disabled = false,
  onSave,
}: AcceptanceCriteriaPanelProps) {
  const { t } = useTranslation();
  const idPrefix = useId();
  const saved = value ?? "";
  const criteria = readAcceptanceCriteria(saved);
  const [draft, setDraft] = useState<CriteriaDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState("");
  const pending = useRef(false);
  const uploaded = useRef(new WeakMap<File, string>());
  const locked = disabled || saving;
  const active = canEdit ? draft : null;
  const conflict = !!active && active.original !== saved && !saving;
  const items = active ? readAcceptanceCriteria(active.original) : criteria;
  const begin = (index: number) => {
    if (locked || active || !canEdit) return;
    setFailure("");
    setDraft({ original: saved, index, ...splitCriterion(criteria[index] ?? ""), removing: false });
  };
  const save = async () => {
    if (
      !active ||
      locked ||
      conflict ||
      pending.current ||
      (!active.removing && !active.text.trim())
    )
      return;
    pending.current = true;
    setSaving(true);
    setFailure("");
    let uploading = false;
    try {
      const next = [...items];
      if (active.removing) next.splice(active.index, 1);
      else {
        uploading = active.images.some((image) => typeof image !== "string");
        const item = active.images.length
          ? await storeCriterion(active.text, active.images, scope, uploaded.current)
          : active.text;
        uploading = false;
        if (next[active.index] === item) {
          setDraft(null);
          return;
        }
        next[active.index] = item;
      }
      if (await onSave(writeAcceptanceCriteria(next), active.original)) setDraft(null);
      else setFailure(t("issueDetail.criteriaSaveFailed"));
    } catch (error) {
      const status =
        error && typeof error === "object" && "status" in error ? error.status : undefined;
      setFailure(
        status === 409
          ? t("issueDetail.criteriaConflict")
          : status === 403
            ? t("issueDetail.criteriaForbidden")
            : uploading
              ? t("issueDetail.criteriaUploadFailed")
              : t("issueDetail.criteriaSaveFailed")
      );
    } finally {
      pending.current = false;
      setSaving(false);
    }
  };

  const editor = active && (
    <div className="space-y-2 py-3">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={idPrefix} className="text-xs font-medium text-content-body">
          {t("issueDetail.criterionNumber", { number: active.index + 1 })}
        </label>
        {active.index < items.length && !active.removing && (
          <button
            type="button"
            disabled={locked || conflict}
            aria-label={t("issueDetail.removeCriterion", { number: active.index + 1 })}
            className="rounded-md p-2 text-content-muted hover:text-danger-text"
            onClick={() => setDraft({ ...active, removing: true })}
          >
            <Trash2 className="size-4" />
          </button>
        )}
      </div>
      {active.removing ? (
        <p className="text-sm text-danger-text">
          {t("issueDetail.confirmRemoveCriterion", { number: active.index + 1 })}
        </p>
      ) : (
        <>
          <textarea
            id={idPrefix}
            rows={3}
            autoFocus
            className={TEXTAREA_ISIAN}
            disabled={locked}
            placeholder={t("issueDetail.acceptancePlaceholder")}
            value={active.text}
            onChange={(e) => setDraft({ ...active, text: e.target.value })}
          />
          {scope && (
            <CriterionImages
              scope={scope}
              images={active.images}
              disabled={locked || conflict}
              change={(images) => setDraft({ ...active, images })}
            />
          )}
        </>
      )}
      {(conflict || failure) && (
        <p role="alert" className="text-xs text-danger-text">
          {conflict ? t("issueDetail.criteriaConflict") : failure}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button
          size="sm"
          variant="ghost"
          disabled={locked}
          onClick={() => {
            setFailure("");
            setDraft(active.removing ? { ...active, removing: false } : null);
          }}
        >
          {t("common.cancel")}
        </Button>
        <Button
          size="sm"
          variant={active.removing ? "danger" : "primary"}
          disabled={locked || conflict || (!active.removing && !active.text.trim())}
          onClick={() => void save()}
        >
          {saving
            ? t("issueDetail.criteriaSaving")
            : active.removing
              ? t("attachments.delete")
              : t("issueDetail.criteriaSave")}
        </Button>
      </div>
    </div>
  );
  return (
    <details className={`group/panel ${KARTU_SECTION}`}>
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 focus-visible:outline-2 focus-visible:outline-primary md:px-5 [&::-webkit-details-marker]:hidden">
        <span className={JUDUL_SECTION}>
          <CheckCircle2 className="size-4 shrink-0 text-success-text" aria-hidden="true" />
          {t("issueDetail.acceptanceCriteria")} ({criteria.length})
        </span>
        <ChevronDown
          className="size-4 shrink-0 text-content-muted transition-transform group-open/panel:rotate-180 motion-reduce:transition-none"
          aria-hidden="true"
        />
      </summary>

      <div className="space-y-3 border-t border-border-divider px-4 py-3 md:px-5">
        {items.length > 0 ? (
          <ol className="divide-y divide-border-divider">
            {items.map((item, index) => {
              if (active?.index === index) return <li key={index}>{editor}</li>;
              const { text, images } = splitCriterion(item);
              const preview = text
                .split(/\r?\n/)
                .find((line) => line.trim())
                ?.trim()
                .replace(/^(?:#{1,6}|[-+*]|\d+[.)])\s+/, "");
              return (
                <li key={index} className="flex items-start gap-1">
                  <details className="group/criterion min-w-0 flex-1 rounded-md open:bg-surface-sunken">
                    <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-md px-2.5 py-2 hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary sm:gap-3 sm:px-3 [&::-webkit-details-marker]:hidden">
                      <span
                        aria-hidden="true"
                        className="min-w-6 shrink-0 text-xs tabular-nums text-content-muted"
                      >
                        {String(index + 1).padStart(2, "0")}
                      </span>
                      <span
                        className="min-w-0 flex-1 truncate text-sm font-medium text-content-body"
                        title={preview}
                      >
                        {preview || t("issueDetail.criterionNumber", { number: index + 1 })}
                      </span>
                      <ChevronRight
                        className="size-4 shrink-0 text-content-muted transition-transform group-open/criterion:rotate-90 motion-reduce:transition-none"
                        aria-hidden="true"
                      />
                    </summary>
                    <div className="pb-3 pe-3 ps-10 text-xs leading-relaxed text-content-body sm:ps-12">
                      <div className="markdown-body prose-sm max-w-none break-words">
                        <ReactMarkdown remarkPlugins={[remarkGfm]}>{text}</ReactMarkdown>
                        {scope && images.length > 0 && (
                          <CriterionImages scope={scope} images={images} />
                        )}
                      </div>
                    </div>
                  </details>

                  {canEdit && (
                    <button
                      type="button"
                      disabled={locked || !!active}
                      onClick={() => begin(index)}
                      aria-label={t("issueDetail.editCriterion", { number: index + 1 })}
                      title={t("issueDetail.editCriterion", { number: index + 1 })}
                      className="inline-flex size-11 shrink-0 items-center justify-center rounded-md text-content-muted hover:bg-surface-muted hover:text-primary disabled:opacity-50"
                    >
                      <Pencil className="size-4" aria-hidden="true" />
                    </button>
                  )}
                </li>
              );
            })}
          </ol>
        ) : (
          !active && <p className="text-xs text-content-subtle">{t("issueDetail.noAcceptance")}</p>
        )}
        {active?.index === items.length && editor}
        {canEdit && !active && (
          <Button variant="secondary" disabled={locked} onClick={() => begin(items.length)}>
            <Plus className="size-4" aria-hidden="true" />
            {t("issueDetail.addCriterion")}
          </Button>
        )}
      </div>
    </details>
  );
}
