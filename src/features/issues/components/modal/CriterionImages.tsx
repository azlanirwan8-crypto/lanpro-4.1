import { useEffect, useRef, useState } from "react";
import { Eye, Trash2, Upload } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { Attachment } from "../../../../types";
import {
  addTaskAttachment,
  openTaskAttachment,
  uploadAttachmentDocument,
} from "../../services/issues.service";

export interface ImageScope {
  projectId: string;
  taskId: string;
  added: (attachment: Attachment) => void;
}

export type Picture = string | File;
const suffix = /\n<!-- lanpro:images:([a-f0-9-]{36}(?:,[a-f0-9-]{36})*) -->$/i;
export function splitCriterion(value: string) {
  const match = suffix.exec(value);
  return {
    text: match ? value.slice(0, match.index) : value,
    images: match ? match[1].split(",") : [],
  };
}

export async function storeCriterion(
  text: string,
  images: Picture[],
  scope: ImageScope | undefined,
  cache: WeakMap<File, string>
) {
  const ids: string[] = [];
  for (const image of images) {
    if (typeof image === "string") {
      ids.push(image);
      continue;
    }
    const existing = cache.get(image);
    if (existing) {
      ids.push(existing);
      continue;
    }
    if (!scope) throw new Error("Missing issue");
    const upload = await uploadAttachmentDocument(image);
    if (upload.status !== "success" || !upload.data?.filename || !upload.data.url)
      throw new Error("Upload failed");
    const result = await addTaskAttachment(scope.projectId, scope.taskId, {
      filename: upload.data.filename,
      originalName: image.name,
      name: image.name,
      mimetype: image.type,
      type: "image",
      size: image.size,
      url: upload.data.url,
    });
    if (result.status !== "success" || !result.data?.id) throw new Error("Attachment failed");
    cache.set(image, result.data.id);
    ids.push(result.data.id);
    scope.added(result.data);
  }
  return ids.length ? text + "\n<!-- lanpro:images:" + ids.join(",") + " -->" : text;
}

function Preview({ image, scope }: { image: Picture; scope: ImageScope }) {
  const { t } = useTranslation();
  const [url, setUrl] = useState<string>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    let local: string | undefined;
    if (typeof image !== "string") {
      local = URL.createObjectURL(image);
      setUrl(local);
    } else {
      openTaskAttachment(scope.projectId, scope.taskId, image)
        .then((value) => {
          const link = new URL(value, window.location.origin);
          if (
            link.origin !== window.location.origin ||
            link.pathname !== "/api/v1/files/secure-stream"
          )
            throw new Error("Unexpected URL");
          if (active) setUrl(link.href);
        })
        .catch(() => {
          if (active) setFailed(true);
        });
    }
    return () => {
      active = false;
      if (local) URL.revokeObjectURL(local);
    };
  }, [image, scope.projectId, scope.taskId]);
  if (failed) return <p role="alert">{t("attachments.fileUnavailable")}</p>;
  return url ? (
    <img
      className="mx-auto max-h-[65dvh] max-w-full object-contain"
      src={url}
      alt={t("attachments.previewImage")}
      onError={() => setFailed(true)}
    />
  ) : (
    <p role="status">{t("issueReferences.loading")}</p>
  );
}

export function CriterionImages({
  scope,
  images,
  change,
  disabled,
}: {
  scope: ImageScope;
  images: Picture[];
  change?: (images: Picture[]) => void;
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDialogElement>(null);
  const [index, setIndex] = useState(0);
  const [open, setOpen] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const count = images.length;
  const close = () => {
    ref.current?.close();
    setOpen(false);
  };
  return (
    <div className="flex flex-wrap items-center gap-3 text-xs text-content-body">
      {change && (
        <label className="inline-flex cursor-pointer items-center gap-1 rounded-md p-2 hover:bg-surface-muted focus-within:outline">
          <Upload className="size-4" />
          {t("issueDetail.addImages")}
          <input
            type="file"
            className="sr-only"
            accept="image/png,image/jpeg,image/webp,image/gif"
            multiple
            disabled={disabled}
            onChange={(e) => {
              const files = Array.from(e.target.files ?? []);
              e.target.value = "";
              const bad = files.some(
                (file) =>
                  !/^image\/(png|jpeg|webp|gif)$/.test(file.type) ||
                  !file.size ||
                  file.size > 10 * 1024 * 1024
              );
              setInvalid(bad);
              if (!bad) change([...images, ...files]);
            }}
          />
        </label>
      )}
      {invalid && <span role="alert">{t("issueDetail.invalidImages")}</span>}
      {count > 0 && (
        <button
          type="button"
          disabled={disabled}
          aria-label={t("attachments.previewImage") + " (" + count + ")"}
          className="inline-flex items-center gap-1 rounded-md p-2 text-primary hover:bg-surface-muted"
          onClick={() => {
            setIndex(0);
            setOpen(true);
            ref.current?.showModal();
          }}
        >
          <Eye className="size-4" />
          {count}
        </button>
      )}
      <dialog
        ref={ref}
        onCancel={() => setOpen(false)}
        onKeyDown={(e) => e.stopPropagation()}
        aria-label={t("attachments.previewImage")}
        className="m-auto w-11/12 max-w-3xl space-y-3 rounded-xl bg-surface p-4 text-content-body shadow-xl backdrop:bg-surface-inverse/50"
      >
        {open && images[index] && (
          <Preview key={index + ":" + count} image={images[index]} scope={scope} />
        )}
        <div className="flex flex-wrap items-center justify-center gap-4">
          <button type="button" disabled={index === 0} onClick={() => setIndex(index - 1)}>
            {t("meetings.previous")}
          </button>
          <span>
            {index + 1} / {count}
          </span>
          <button type="button" disabled={index + 1 >= count} onClick={() => setIndex(index + 1)}>
            {t("meetings.next")}
          </button>
          {change && (
            <button
              type="button"
              aria-label={t("issueDetail.unlinkImage")}
              title={t("issueDetail.unlinkImage")}
              disabled={disabled}
              onClick={() => {
                change(images.filter((_, i) => i !== index));
                if (count === 1) close();
                else setIndex(Math.min(index, count - 2));
              }}
            >
              <Trash2 className="size-4" />
            </button>
          )}
          <button type="button" onClick={close}>
            {t("common.close")}
          </button>
        </div>
      </dialog>
    </div>
  );
}
