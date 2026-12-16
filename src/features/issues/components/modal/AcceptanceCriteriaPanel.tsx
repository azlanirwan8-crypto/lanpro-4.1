import {
  CriterionImages,
  splitCriterion,
  storeCriterion,
  type Picture,
  type ImageScope,
} from "./CriterionImages";
import { useId, useRef, useState } from "react";
import { CheckCircle2, ChevronDown, ChevronRight, Plus, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { JUDUL_SECTION, KARTU_SECTION, TEXTAREA_ISIAN } from "../../../../components/ui/gayaForm";
import { readAcceptanceCriteria, writeAcceptanceCriteria } from "../../lib/acceptanceCriteria";
import { Button } from "./TaskDetailPrimitives";

interface DraftItem {
  id: number;
  text: string;
  images: Picture[];
}

interface CriteriaDraft {
  original: string;
  items: DraftItem[];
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
  const [saveFailed, setSaveFailed] = useState(false);
  const pending = useRef(false);
  const nextId = useRef(0);

  const uploaded = useRef(new WeakMap<File, string>());
  const createItem = (text: string): DraftItem => ({
    id: nextId.current++,
    ...splitCriterion(text),
  });
  const conflict = draft !== null && draft.original !== saved && !saving;
  const locked = disabled || saving;
  const beginEdit = (add: boolean) => {
    setSaveFailed(false);
    setDraft({ original: saved, items: (add ? [...criteria, ""] : criteria).map(createItem) });
  };
  const save = async () => {
    if (!canEdit || !draft || conflict || locked || pending.current) return;
    pending.current = true;
    setSaveFailed(false);
    setSaving(true);
    try {
      const items: string[] = [];
      for (const item of draft.items) {
        if (!item.text.trim()) return;
        items.push(
          item.images.length
            ? await storeCriterion(item.text, item.images, scope, uploaded.current)
            : item.text
        );
      }
      const unchanged =
        items.length === criteria.length && items.every((text, i) => text === criteria[i]);
      if (unchanged || (await onSave(writeAcceptanceCriteria(items), draft.original)))
        setDraft(null);
      else setSaveFailed(true);
    } catch {
      setSaveFailed(true);
    } finally {
      pending.current = false;
      setSaving(false);
    }
  };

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
        {draft && canEdit ? (
          <>
            <ol className="space-y-3">
              {draft.items.map(({ id, text, images }, index) => (
                <li key={id}>
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <label
                      htmlFor={`${idPrefix}-criterion-${id}`}
                      className="text-xs text-content-body"
                    >
                      {t("issueDetail.criterionNumber", { number: index + 1 })}
                    </label>
                    <button
                      type="button"
                      className="inline-flex min-h-8 min-w-8 items-center justify-center rounded-md text-content-muted hover:bg-danger/10 hover:text-danger-text focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-50"
                      aria-label={t("issueDetail.removeCriterion", { number: index + 1 })}
                      disabled={locked}
                      onClick={() =>
                        setDraft((current) =>
                          current
                            ? { ...current, items: current.items.filter((item) => item.id !== id) }
                            : current
                        )
                      }
                    >
                      <Trash2 className="size-3.5" aria-hidden="true" />
                    </button>
                  </div>
                  <textarea
                    id={`${idPrefix}-criterion-${id}`}
                    value={text}
                    autoFocus={!text && index === draft.items.length - 1}
                    rows={2}
                    disabled={locked}
                    className={TEXTAREA_ISIAN}
                    placeholder={t("issueDetail.acceptancePlaceholder")}
                    onChange={(event) => {
                      const nextText = event.target.value;
                      setDraft((current) =>
                        current
                          ? {
                              ...current,
                              items: current.items.map((item) =>
                                item.id === id ? { ...item, text: nextText } : item
                              ),
                            }
                          : current
                      );
                    }}
                  />
                  {scope && (
                    <CriterionImages
                      scope={scope}
                      images={images}
                      disabled={locked}
                      change={(next) =>
                        setDraft((current) =>
                          current
                            ? {
                                ...current,
                                items: current.items.map((item) =>
                                  item.id === id ? { ...item, images: next } : item
                                ),
                              }
                            : current
                        )
                      }
                    />
                  )}
                </li>
              ))}
            </ol>
            {(conflict || saveFailed) && (
              <p role="alert" className="text-xs text-danger-text">
                {t(conflict ? "issueDetail.criteriaConflict" : "issueDetail.criteriaSaveFailed")}
              </p>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button
                variant="secondary"
                disabled={locked}
                onClick={() => {
                  const item = createItem("");
                  setDraft((current) =>
                    current ? { ...current, items: [...current.items, item] } : current
                  );
                }}
              >
                <Plus className="size-4" aria-hidden="true" />
                {t("issueDetail.addCriterion")}
              </Button>
              <div className="flex flex-wrap gap-2">
                <Button variant="ghost" disabled={locked} onClick={() => setDraft(null)}>
                  {t("common.cancel")}
                </Button>
                <Button
                  disabled={locked || conflict || draft.items.some((item) => !item.text.trim())}
                  onClick={() => void save()}
                >
                  {t(saving ? "issueDetail.criteriaSaving" : "issueDetail.criteriaSave")}
                </Button>
              </div>
            </div>
          </>
        ) : (
          <>
            {criteria.length ? (
              <ol className="divide-y divide-border-divider">
                {criteria.map((item, index) => {
                  const { text, images } = splitCriterion(item);
                  const preview = text
                    .split(/\r?\n/)
                    .find((line) => line.trim())
                    ?.trim()
                    .replace(/^(?:#{1,6}|[-+*]|\d+[.)])\s+/, "");
                  return (
                    <li key={index}>
                      <details className="group/criterion rounded-md open:bg-surface-sunken">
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
                    </li>
                  );
                })}
              </ol>
            ) : (
              <p className="text-xs text-content-subtle">{t("issueDetail.noAcceptance")}</p>
            )}
            {canEdit && (
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" disabled={locked} onClick={() => beginEdit(true)}>
                  <Plus className="size-4" aria-hidden="true" />
                  {t("issueDetail.addCriterion")}
                </Button>
                {criteria.length > 0 && (
                  <Button variant="ghost" disabled={locked} onClick={() => beginEdit(false)}>
                    {t("issueDetail.editCriteria")}
                  </Button>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </details>
  );
}
