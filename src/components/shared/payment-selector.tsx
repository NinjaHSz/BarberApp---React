"use client";

import { useState, useRef, useEffect } from "react";
import {
  Smartphone,
  Banknote,
  CreditCard,
  Zap,
  Gift,
  ChevronDown,
  Check,
} from "lucide-react";
import { cn } from "@/lib/utils";

const OPTIONS = [
  { value: "PIX", label: "PIX", icon: Smartphone },
  { value: "DINHEIRO", label: "Dinheiro", icon: Banknote },
  { value: "CARTÃO", label: "Cartão", icon: CreditCard },
  { value: "PLANO", label: "Plano", icon: Zap },
  { value: "CORTESIA", label: "Cortesia", icon: Gift },
  { value: "A DEFINIR", label: "A definir", icon: Check },
];

export type PaymentMethod = string;

interface PaymentSelectorProps {
  value: PaymentMethod;
  onChange: (value: PaymentMethod) => void;
  className?: string;
  buttonClassName?: string;
  isCompact?: boolean;
  flat?: boolean;
}

export function PaymentSelector({
  value,
  onChange,
  className,
  buttonClassName,
  isCompact = false,
  flat = false,
}: PaymentSelectorProps) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const selectedOption =
    OPTIONS.find((opt) => opt.value === value) || OPTIONS[OPTIONS.length - 1];
  const SelectedIcon = selectedOption.icon;
  const isUndefined = selectedOption.value === "A DEFINIR";

  useEffect(() => {
    if (!isOpen) return;

    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    }

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  return (
    <div
      className={cn(
        "relative",
        flat ? "w-full h-full" : isCompact ? "w-auto" : "w-full",
        className
      )}
      ref={containerRef}
    >
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={`Forma de pagamento: ${selectedOption.label}`}
        className={cn(
          "flex items-center justify-between gap-2 border-0 cursor-pointer",
          flat
            ? cn(
                "w-full h-full min-h-[44px] rounded-none bg-transparent px-3 text-[13px] font-medium",
                isUndefined ? "text-status-danger hover:text-status-danger" : "text-label"
              )
            : cn(
                "active:scale-[0.97] transition-[background-color,color,transform] duration-150 ease-out",
                isCompact
                  ? "px-2.5 py-1 min-h-[36px] rounded-[10px] bg-surface-subtle hover:bg-surface-elevated text-xs font-medium"
                  : "w-full px-3.5 min-h-[44px] rounded-[14px] bg-surface-subtle hover:bg-surface-elevated text-[13px] font-medium",
                isUndefined
                  ? "text-status-danger hover:text-status-danger"
                  : isCompact
                    ? "text-label-secondary hover:text-label"
                    : "text-label",
                isOpen && !isUndefined && "bg-surface-elevated text-label",
                isOpen && isUndefined && "bg-surface-elevated"
              ),
          buttonClassName
        )}
      >
        <div className="flex items-center gap-2 truncate">
          <SelectedIcon
            size={isCompact ? 13 : 15}
            strokeWidth={1.75}
            className={cn(
              "shrink-0",
              isUndefined
                ? "text-status-danger"
                : isCompact
                  ? "text-label-secondary"
                  : "text-tint"
            )}
          />
          <span className="truncate">{selectedOption.label}</span>
        </div>
        <ChevronDown
          size={isCompact ? 12 : 14}
          strokeWidth={1.75}
          className={cn(
            "shrink-0 text-label-secondary transition-transform duration-150 ease-out",
            isOpen && "rotate-180"
          )}
        />
      </button>

      {isOpen && (
        <div
          role="listbox"
          aria-label="Forma de pagamento"
          className={cn(
            "absolute left-0 top-full z-[500] mt-1.5 liquid-glass rounded-[14px] p-1.5 border-0 origin-top",
            isCompact ? "min-w-[148px]" : "w-full min-w-[180px]"
          )}
        >
          <div className="max-h-60 overflow-y-auto custom-scroll">
            {OPTIONS.map((option) => {
              const Icon = option.icon;
              const isSelected = option.value === value;
              const isOptionUndefined = option.value === "A DEFINIR";

              return (
                <button
                  key={option.value}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => {
                    onChange(option.value);
                    setIsOpen(false);
                  }}
                  className={cn(
                    "w-full flex items-center justify-between gap-2 px-3 py-2 min-h-[36px] rounded-[10px] border-0 text-[13px] font-medium transition-colors duration-150 ease-out cursor-pointer group/item",
                    isSelected
                      ? "bg-tint text-on-tint"
                      : isOptionUndefined
                        ? "text-status-danger hover:bg-surface-elevated hover:text-status-danger"
                        : "text-label-secondary hover:bg-surface-elevated hover:text-label"
                  )}
                >
                  <div className="flex items-center gap-2 truncate">
                    <Icon
                      size={14}
                      strokeWidth={1.75}
                      className={cn(
                        "shrink-0",
                        isSelected
                          ? "text-on-tint"
                          : isOptionUndefined
                            ? "text-status-danger"
                            : "text-label-tertiary group-hover/item:text-label"
                      )}
                    />
                    <span className="truncate">{option.label}</span>
                  </div>
                  {isSelected && (
                    <Check size={14} strokeWidth={2.25} className="shrink-0" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
