import React from "react";
import { motion } from "motion/react";
import { X } from "lucide-react";
export const Button = ({
  children,
  onClick,
  variant = "primary",
  className = "",
  disabled = false,
  size = "md",
}: any) => {
  const baseStyle =
    "btn-animation crud-button inline-flex items-center justify-center font-medium transition-all disabled:opacity-50 disabled:cursor-not-allowed outline-none";
  let variantStyle = "";
  if (variant === "primary")
    variantStyle =
      "bg-primary-surface text-content-inverse hover:bg-primary-surface-hover active:scale-95 shadow-md";
  if (variant === "secondary")
    variantStyle = "bg-surface-muted text-content-body hover:bg-surface-strong active:scale-95";
  if (variant === "outline")
    variantStyle =
      "border-2 border-border-panel-divider text-content-body hover:border-border-panel-divider hover:bg-surface-sunken active:scale-95";
  if (variant === "danger")
    variantStyle =
      "bg-danger-surface text-content-inverse hover:brightness-110 active:scale-95 shadow-md";
  if (variant === "ghost")
    variantStyle =
      "bg-transparent text-content-secondary hover:bg-surface-muted hover:text-content active:scale-95";

  let sizeStyle = "";
  if (size === "sm") sizeStyle = "px-3 py-1 text-xs rounded-md";
  if (size === "md") sizeStyle = "px-3.5 py-1.5 text-xs font-medium rounded-md";
  if (size === "lg") sizeStyle = "px-4 py-2 text-sm font-medium rounded-md";

  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`${baseStyle} ${variantStyle} ${sizeStyle} ${className}`}
    >
      <span className="crud-button-label inline-flex items-center justify-center gap-[inherit]">
        {children}
      </span>
    </button>
  );
};

export const Modal = ({ isOpen, onClose, title, children, maxWidth = "max-w-md" }: any) => {
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-overlay/60 backdrop-blur-xs" onClick={onClose} />
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 15 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 15 }}
        className={`bg-surface rounded-lg shadow-xl relative z-10 w-full ${maxWidth} max-h-[90vh] flex flex-col overflow-hidden border border-border-panel-divider`}
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-border-divider bg-surface-sunken/50">
          <h3 className="font-medium text-sm text-content-strong tracking-tight">{title}</h3>
          <button
            onClick={onClose}
            className="p-1.5 hover:bg-surface-muted rounded-md text-content-muted transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 overflow-y-auto overflow-x-hidden flex-1 custom-scrollbar relative">
          {children}
        </div>
      </motion.div>
    </div>
  );
};

import { UserAvatar } from "../../components/ui/UserAvatar";
export { UserAvatar };
