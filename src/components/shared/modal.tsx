"use client";

import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import React, { useEffect, useId } from "react";

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  icon?: React.ReactNode;
  hideHeader?: boolean;
  ariaLabel?: string;
  children: React.ReactNode;
  className?: string;
}

export function Modal({
  isOpen,
  onClose,
  title,
  subtitle,
  icon,
  hideHeader = false,
  ariaLabel,
  children,
  className,
}: ModalProps) {
  const reduceMotion = useReducedMotion() ?? false;
  const titleId = useId();

  useEffect(() => {
    if (!isOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, onClose]);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={reduceMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16, ease: [0.2, 0, 0, 1] }}
          onClick={onClose}
          className="sheet-backdrop fixed inset-0 flex items-end sm:items-center justify-center z-[1001] p-0 sm:p-4 cursor-default"
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby={!hideHeader && title ? titleId : undefined}
            aria-label={hideHeader ? ariaLabel || title || "Modal" : undefined}
            initial={reduceMotion ? false : { opacity: 0, scale: 0.98, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.98, y: 16 }}
            transition={{ duration: 0.22, ease: [0.2, 0, 0, 1] }}
            onClick={(e) => e.stopPropagation()}
            className={cn(
              "figma-modal relative rounded-t-[28px] sm:rounded-[28px]",
              className
            )}
          >
            {hideHeader ? (
              <button
                type="button"
                onClick={onClose}
                aria-label="Fechar"
                className="figma-modal-close absolute top-4 right-4 z-10"
              >
                <X size={18} strokeWidth={1.75} />
              </button>
            ) : (
              <div className="figma-modal-header shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  {icon && (
                    <div className="w-10 h-10 rounded-[14px] bg-surface-subtle flex items-center justify-center text-label shrink-0">
                      {icon}
                    </div>
                  )}
                  <div className="flex flex-col min-w-0">
                    <h2 id={titleId} className="figma-modal-title truncate">
                      {title}
                    </h2>
                    {subtitle && (
                      <p className="text-[13px] text-label-secondary mt-0.5 truncate">
                        {subtitle}
                      </p>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Fechar"
                  className="figma-modal-close"
                >
                  <X size={18} strokeWidth={1.75} />
                </button>
              </div>
            )}
            <div className={cn("flex-1 overflow-y-auto custom-scroll w-full pr-1", hideHeader && "pt-2")}>
              {children}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
