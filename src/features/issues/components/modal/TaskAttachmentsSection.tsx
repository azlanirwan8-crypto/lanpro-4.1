import { readAcceptanceCriteria } from "../../lib/acceptanceCriteria";
import { splitCriterion } from "./CriterionImages";
import { useTranslation } from "react-i18next";
import React, { useEffect, useRef, useState } from "react";
import {
  Link as LinkIcon,
  Paperclip as AttachmentIcon,
  Trash2,
  Eye,
  Download,
  Upload,
  Image as ImageIcon,
  FileText,
  FileSpreadsheet,
  FileArchive,
  File as FileIcon,
  Loader2,
} from "lucide-react";
import { motion } from "motion/react";
import { cn } from "../../../../lib/utils";
import { Button } from "./TaskDetailPrimitives";
import { Task, Attachment } from "../../../../types";
import {
  uploadAttachmentDocument,
  addTaskAttachment,
  openTaskAttachment,
} from "../../services/issues.service";
import { toast } from "sonner";
import { ImagePreviewModal } from "./ImagePreviewModal";
import { KARTU_SECTION, TOMBOL_IKON, ISIAN_PENUH } from "../../../../components/ui/gayaForm";

interface TaskAttachmentsSectionProps {
  task: Task;
  isEditable: boolean;
  isAddingLink: boolean;
  setIsAddingLinkLocal: (open: boolean) => void;
  newLinkTitle: string;
  setNewLinkTitle: (val: string) => void;
  newLinkUrl: string;
  setNewLinkUrl: (val: string) => void;
  handleAddLink: () => void;
  handleRemoveAttachment?: (id: string) => void;
  onAttachmentAdded?: (newAtt: Attachment) => void;
  safeFormat: (date: any, formatStr: string) => string;
  wrapSubmit: (key: string, fn: () => Promise<void> | void) => () => Promise<void>;
  isSubmitting: Record<string, boolean>;
}

function isImageAttachment(att: Attachment): boolean {
  if (att.type === "image") return true;
  const name = att.name || att.filename || att.url || "";
  const ext = name.split("?")[0].split(".").pop()?.toLowerCase();
  return ["png", "jpg", "jpeg", "webp", "gif", "bmp", "avif"].includes(ext || "");
}

function getFileIcon(att: Attachment) {
  if (att.type === "link") {
    return <LinkIcon className="w-4 h-4 text-info" />;
  }
  const name = (att.name || att.filename || "").toLowerCase();
  const ext = name.split("?")[0].split(".").pop() || "";

  if (isImageAttachment(att)) {
    return <ImageIcon className="w-4 h-4 text-success" />;
  }
  if (["pdf", "doc", "docx", "txt", "rtf"].includes(ext)) {
    return <FileText className="w-4 h-4 text-danger-text" />;
  }
  if (["xls", "xlsx", "csv"].includes(ext)) {
    return <FileSpreadsheet className="w-4 h-4 text-success-text" />;
  }
  if (["zip", "rar", "7z", "tar", "gz"].includes(ext)) {
    return <FileArchive className="w-4 h-4 text-warning-text" />;
  }
  return <FileIcon className="w-4 h-4 text-primary" />;
}

function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const TaskAttachmentsSection: React.FC<TaskAttachmentsSectionProps> = ({
  task,
  isEditable,
  isAddingLink,
  setIsAddingLinkLocal,
  newLinkTitle,
  setNewLinkTitle,
  newLinkUrl,
  setNewLinkUrl,
  handleAddLink,
  handleRemoveAttachment,
  onAttachmentAdded,
  safeFormat,
  wrapSubmit,
  isSubmitting,
}) => {
  const { t } = useTranslation();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const uploadPending = useRef(false);
  const previewRequest = useRef<AbortController | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadCount, setUploadCount] = useState({ current: 0, total: 0 });
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
  const [previewImage, setPreviewImage] = useState<{
    url: string;
    title: string;
    size?: number;
  } | null>(null);

  useEffect(() => () => previewRequest.current?.abort(), []);
  useEffect(() => {
    const url = previewImage?.url;
    return () => {
      if (url?.startsWith("blob:")) URL.revokeObjectURL(url);
    };
  }, [previewImage?.url]);

  const attachmentUrl = (att: Attachment) => {
    if (!att.url) throw new Error(t("attachments.fileUnavailable"));
    const url = new URL(att.url, window.location.origin);
    if (url.protocol !== "https:" && url.protocol !== "http:") {
      throw new Error(t("attachments.fileUnavailable"));
    }
    return url;
  };

  const readIssueFile = async (
    att: Attachment,
    options?: { signal?: AbortSignal; download?: boolean }
  ) => {
    const fresh = await openTaskAttachment(task.projectId, task.id, att.id);
    const url = new URL(fresh, window.location.origin);
    if (url.origin !== window.location.origin || url.pathname !== "/api/v1/files/secure-stream") {
      throw new Error(t("attachments.fileUnavailable"));
    }
    if (options?.download) url.searchParams.set("download", "1");
    const response = await fetch(url, { signal: options?.signal });
    if (!response.ok) throw new Error(t("attachments.fileUnavailable"));
    return { blob: await response.blob(), url: url.href };
  };

  const handleDownloadAttachment = async (att: Attachment) => {
    try {
      const url = attachmentUrl(att);
      const managed =
        url.origin === window.location.origin && url.pathname === "/api/v1/files/secure-stream";
      const href = managed
        ? URL.createObjectURL((await readIssueFile(att, { download: true })).blob)
        : url.href;
      const link = document.createElement("a");
      link.href = href;
      link.download = att.name || att.filename || "download";
      if (!managed) link.target = "_blank";
      link.rel = "noopener noreferrer";
      document.body.appendChild(link);
      link.click();
      link.remove();
      if (managed) setTimeout(() => URL.revokeObjectURL(href), 30000);
    } catch {
      toast.error(t("attachments.fileUnavailable"));
    }
  };

  const handleEyeClick = async (att: Attachment) => {
    if (!isImageAttachment(att)) {
      await handleDownloadAttachment(att);
      return;
    }
    previewRequest.current?.abort();
    const request = new AbortController();
    previewRequest.current = request;
    try {
      const url = attachmentUrl(att);
      const managed =
        url.origin === window.location.origin && url.pathname === "/api/v1/files/secure-stream";
      const file = managed ? await readIssueFile(att, { signal: request.signal }) : null;
      if (request.signal.aborted) return;
      if (file && !file.blob.type.startsWith("image/"))
        throw new Error(t("attachments.fileUnavailable"));
      setPreviewImage({
        url:
          file && file.blob.type !== "image/svg+xml"
            ? URL.createObjectURL(file.blob)
            : (file?.url ?? url.href),
        title: att.name || att.filename || "Image Preview",
        size: att.size,
      });
    } catch {
      if (!request.signal.aborted) toast.error(t("attachments.fileUnavailable"));
    }
  };

  const handleFiles = async (fileList: FileList | File[]) => {
    if (!isEditable || uploadPending.current) return;
    const files = Array.from(fileList);
    if (!files.length) return;
    uploadPending.current = true;
    setIsUploading(true);
    setUploadCount({ current: 0, total: files.length });
    let uploaded = 0;
    const failed: string[] = [];
    try {
      for (const [index, file] of files.entries()) {
        setUploadCount({ current: index + 1, total: files.length });
        try {
          if (file.size > 10 * 1024 * 1024) {
            throw new Error(t("attachments.fileSizeExceeded"));
          }
          const upload = await uploadAttachmentDocument(file);
          if (upload.status !== "success" || !upload.data?.url || !upload.data.filename) {
            throw new Error(t("attachments.uploadResponseInvalid"));
          }
          const image = file.type.startsWith("image/");
          const result = await addTaskAttachment(task.projectId, task.id, {
            filename: upload.data.filename,
            name: file.name,
            originalName: upload.data.originalName || file.name,
            mimetype: file.type || "application/octet-stream",
            type: image ? "image" : "document",
            size: file.size,
            url: upload.data.url,
          });
          if (result.status !== "success" || !result.data?.id) {
            throw new Error(t("attachments.uploadResponseInvalid"));
          }
          onAttachmentAdded?.(result.data);
          uploaded++;
        } catch (error) {
          const reason =
            error instanceof Error ? error.message : t("attachments.uploadResponseInvalid");
          failed.push(`${file.name}: ${reason}`);
        }
      }
      if (failed.length) {
        toast.error(
          t("attachments.uploadSummaryFailed", {
            uploaded,
            total: files.length,
            details: failed.join("; "),
          })
        );
      } else {
        toast.success(t("attachments.uploadSuccess"));
      }
    } finally {
      uploadPending.current = false;
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (isEditable && !isUploading) {
      setIsDraggingOver(true);
    }
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingOver(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingOver(false);
    if (!isEditable || isUploading) return;
    if (e.dataTransfer?.files?.length) {
      void handleFiles(e.dataTransfer.files);
    }
  };

  const linked = new Set(
    readAcceptanceCriteria(task.acceptanceCriteria ?? "").flatMap(
      (item) => splitCriterion(item).images
    )
  );
  const attachments = (task.attachments || []).filter((att) => !linked.has(att.id));

  return (
    <div className={cn(KARTU_SECTION, "p-4 md:p-5 space-y-4")}>
      {/* Hidden File Input */}
      <input
        type="file"
        multiple
        ref={fileInputRef}
        onChange={(e) => {
          if (e.target.files) {
            void handleFiles(e.target.files);
          }
        }}
        className="hidden"
        accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.txt,.zip,.png,.jpg,.jpeg,.webp,.gif,image/*"
      />

      {/* Header Bar */}
      <div className="flex items-center justify-between">
        <h3 className="text-xs font-normal text-content-body uppercase tracking-normal flex items-center gap-2">
          <AttachmentIcon className="w-4 h-4 text-primary" />
          {t("attachments.sectionTitle")}
          {attachments.length > 0 && (
            <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-primary/10 text-primary font-medium">
              {attachments.length}
            </span>
          )}
        </h3>

        {isEditable && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isUploading}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:text-primary/80 bg-primary/10 hover:bg-primary/15 px-2.5 py-1 rounded-md transition-colors disabled:opacity-50"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{t("attachments.uploadFiles")}</span>
            </button>
            <button
              type="button"
              onClick={() => setIsAddingLinkLocal(!isAddingLink)}
              className="inline-flex items-center gap-1 text-xs font-medium text-content-muted hover:text-content bg-surface-sunken hover:bg-surface-strong px-2 py-1 rounded-md transition-colors"
            >
              <LinkIcon className="w-3 h-3" />
              <span>{t("issues.addLink")}</span>
            </button>
          </div>
        )}
      </div>

      {/* Dropzone Area (when editable) */}
      {isEditable && (
        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onClick={() => {
            if (!isUploading) fileInputRef.current?.click();
          }}
          className={cn(
            "border-2 border-dashed rounded-lg p-4 text-center cursor-pointer transition-all select-none",
            isDraggingOver
              ? "border-primary bg-primary/10 ring-2 ring-primary/20"
              : "border-border-panel-divider hover:border-primary/50 bg-surface-sunken/40 hover:bg-surface",
            isUploading && "pointer-events-none opacity-60"
          )}
        >
          {isUploading ? (
            <div className="flex flex-col items-center justify-center gap-1.5 py-1">
              <Loader2 className="w-5 h-5 text-primary animate-spin" />
              <p className="text-xs font-medium text-content-strong">
                {t("attachments.uploadingFiles")} ({uploadCount.current}/{uploadCount.total})
              </p>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center gap-1">
              <div className="flex items-center gap-1.5 text-content-subtle text-xs">
                <Upload className="w-4 h-4 text-primary shrink-0" />
                <span className="font-medium text-content-strong">
                  {t("attachments.uploadPrompt")}
                </span>
              </div>
              <p className="text-[11px] text-content-subtle">{t("attachments.uploadHint")}</p>
            </div>
          )}
        </div>
      )}

      {/* Form Input Tambah Tautan */}
      {isAddingLink && (
        <motion.div
          initial={{ opacity: 0, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          className="p-3.5 bg-primary/5 rounded-lg border border-primary/20 space-y-2.5"
        >
          <input
            placeholder={t("attachments.resourceTitle")}
            className={ISIAN_PENUH}
            value={newLinkTitle}
            onChange={(e) => setNewLinkTitle(e.target.value)}
          />
          <input
            placeholder={t("attachments.urlPlaceholder")}
            className={ISIAN_PENUH}
            value={newLinkUrl}
            onChange={(e) => setNewLinkUrl(e.target.value)}
          />
          <div className="flex gap-2 justify-end pt-1">
            <Button size="sm" variant="secondary" onClick={() => setIsAddingLinkLocal(false)}>
              {t("attachments.cancel")}
            </Button>
            <Button
              size="sm"
              onClick={wrapSubmit("addLink", () => {
                handleAddLink();
                setIsAddingLinkLocal(false);
              })}
              disabled={isSubmitting["addLink"] || !newLinkTitle || !newLinkUrl}
            >
              {t("attachments.saveLink")}
            </Button>
          </div>
        </motion.div>
      )}

      {/* Tampilan List Berkas / Lampiran */}
      <div className="space-y-2 pt-1">
        {attachments.map((att, attIdx) => {
          const isImg = isImageAttachment(att);
          return (
            <div
              key={att.id ? `${att.id}-${attIdx}` : `att-${attIdx}`}
              className="flex items-center justify-between gap-3 p-2.5 bg-surface-sunken/40 hover:bg-surface border border-border-panel-divider rounded-lg transition-all shadow-2xs group"
            >
              {/* Info Sisi Kiri */}
              <div className="flex items-center gap-3 min-w-0 flex-1">
                {/* Thumbnail atau Ikon Tipe File */}
                <div
                  className="w-8 h-8 rounded-md bg-surface flex items-center justify-center shrink-0 border border-border-panel-divider/80 overflow-hidden cursor-pointer"
                  onClick={() => handleEyeClick(att)}
                >
                  {isImg && !brokenImages[att.id || String(attIdx)] ? (
                    <img
                      src={att.url}
                      alt={att.name || att.filename}
                      className="w-full h-full object-cover"
                      onError={() => {
                        setBrokenImages((prev) => ({
                          ...prev,
                          [att.id || String(attIdx)]: true,
                        }));
                      }}
                    />
                  ) : (
                    getFileIcon(att)
                  )}
                </div>

                {/* Nama & Detail */}
                <div className="min-w-0 flex-1">
                  <p
                    className="text-xs font-medium text-content truncate cursor-pointer hover:text-primary transition-colors"
                    title={att.name || att.filename}
                    onClick={() => handleEyeClick(att)}
                  >
                    {att.name || att.filename}
                  </p>
                  <p className="text-[10px] text-content-subtle truncate">
                    {att.size ? `${formatBytes(att.size)} • ` : ""}
                    {att.createdAt ? safeFormat(att.createdAt, "d MMM yyyy, HH:mm") : ""}
                    {att.uploadedByName ? ` • ${att.uploadedByName}` : ""}
                  </p>
                </div>
              </div>

              {/* Aksi Sisi Kanan: Icon Mata, Download, dan Hapus */}
              <div className="flex items-center gap-1 shrink-0">
                {/* Icon Mata (Preview jika gambar, Download jika dokumen) */}
                <button
                  type="button"
                  onClick={() => handleEyeClick(att)}
                  className="p-1.5 rounded-md text-content-subtle hover:text-primary hover:bg-primary/10 transition-colors"
                  title={isImg ? t("attachments.previewImage") : t("attachments.downloadDoc")}
                >
                  <Eye className="w-4 h-4" />
                </button>

                {/* Tombol Unduh Langsung */}
                <button
                  type="button"
                  onClick={() => handleDownloadAttachment(att)}
                  className="p-1.5 rounded-md text-content-subtle hover:text-content hover:bg-surface-strong transition-colors"
                  title={t("attachments.download")}
                >
                  <Download className="w-4 h-4" />
                </button>

                {/* Tombol Hapus */}
                {isEditable && (
                  <button
                    type="button"
                    onClick={() => handleRemoveAttachment?.(att.id)}
                    className={cn(
                      TOMBOL_IKON,
                      "opacity-70 group-hover:opacity-100 hover:text-danger-text hover:bg-danger/10"
                    )}
                    title={t("attachments.delete")}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          );
        })}

        {/* Empty State */}
        {attachments.length === 0 && !isAddingLink && (
          <div className="py-6 text-center text-content-subtle italic text-xs">
            {t("attachments.noAttachments")}
          </div>
        )}
      </div>

      {/* Lightbox Image Preview Modal */}
      {previewImage && (
        <ImagePreviewModal
          isOpen={!!previewImage}
          onClose={() => setPreviewImage(null)}
          imageUrl={previewImage.url}
          title={previewImage.title}
          fileSize={previewImage.size}
        />
      )}
    </div>
  );
};
