import React, { useEffect } from 'react';
import { IconClose } from './Icons';

interface ActionBottomSheetProps {
  open: boolean;
  title?: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
}

export function ActionBottomSheet({
  open,
  title,
  subtitle,
  onClose,
  children,
}: ActionBottomSheetProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/70 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title ?? 'Actions'}
      onClick={onClose}
    >
      <div
        className="w-full max-w-md overflow-hidden rounded-t-[26px] bg-[#18181d] pb-safe shadow-[0_-12px_48px_rgba(0,0,0,0.72)] ring-1 ring-white/[0.08] sm:rounded-[26px] sm:pb-3"
        onClick={(e) => e.stopPropagation()}
        style={{
          animation: 'sheet-in 220ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      >
        <div className="flex flex-col items-center pt-3">
          <div className="h-1 w-9 rounded-full bg-white/15 sm:hidden" aria-hidden="true" />
        </div>

        {(title || subtitle) && (
          <div className="flex items-start justify-between gap-3 px-5 pb-3 pt-4 border-b border-white/[0.06]">
            <div className="min-w-0">
              {title && (
                <h3 className="truncate font-display text-[16px] font-semibold text-[#F4F4F6]">
                  {title}
                </h3>
              )}
              {subtitle && (
                <p className="mt-0.5 truncate text-[13px] text-[#9A9AA3]">{subtitle}</p>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="coda-press flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#8E8E98] hover:bg-white/[0.08] hover:text-white cursor-pointer"
            >
              <IconClose size={18} />
            </button>
          </div>
        )}

        <div className="max-h-[68vh] overflow-y-auto px-2 py-2">{children}</div>
      </div>
    </div>
  );
}

interface SheetRowProps {
  icon: React.ReactNode;
  label: string;
  description?: string;
  destructive?: boolean;
  onClick: () => void;
  disabled?: boolean;
}

export function SheetRow({
  icon,
  label,
  description,
  destructive = false,
  onClick,
  disabled = false,
}: SheetRowProps) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`flex min-h-[48px] w-full items-center gap-3.5 rounded-2xl px-4 py-2.5 text-left transition-colors disabled:opacity-45 cursor-pointer ${
        destructive
          ? 'text-[#F29C9C] hover:bg-[#F29C9C]/10'
          : 'text-[#ECECEF] hover:bg-white/[0.06]'
      }`}
    >
      <span className={`shrink-0 ${destructive ? 'text-[#F29C9C]' : 'text-[#A1A1AA]'}`}>
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] font-medium leading-tight">{label}</p>
        {description && (
          <p className="mt-0.5 truncate text-[12px] text-[#8E8E98]">{description}</p>
        )}
      </div>
    </button>
  );
}

export function SheetDivider() {
  return <div className="my-1.5 mx-3 h-px bg-white/[0.06]" />;
}

interface ConfirmSheetProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ConfirmSheet({
  open,
  title,
  message,
  confirmLabel,
  onCancel,
  onConfirm,
}: ConfirmSheetProps) {
  return (
    <ActionBottomSheet open={open} title={title} onClose={onCancel}>
      <div className="px-3 pb-3 pt-2">
        <p className="text-[14.5px] leading-relaxed text-[#B4B4BC]">{message}</p>
        <div className="mt-5 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            className="h-11 rounded-full px-5 text-[14px] font-medium text-[#D4D4D8] hover:bg-white/[0.08] cursor-pointer whitespace-nowrap"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="h-11 rounded-full bg-[#B94A4A] px-5 text-[14px] font-medium text-white hover:bg-[#c85555] active:scale-95 transition-transform cursor-pointer whitespace-nowrap"
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </ActionBottomSheet>
  );
}
