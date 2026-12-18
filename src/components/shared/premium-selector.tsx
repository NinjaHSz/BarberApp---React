"use client";

import { useState, useRef, useEffect } from "react";
import { ChevronDown, Check } from "lucide-react";
import { cn } from "@/lib/utils";

interface Option<T = string | number> {
  value: T;
  label: string;
}

interface PremiumSelectorProps<T = string | number> {
  value: T;
  options: Option<T>[];
  onSelect: (value: T) => void;
  className?: string;
  dropdownClassName?: string;
  ariaLabel?: string;
  name?: string;
  fullWidth?: boolean;
  flat?: boolean;
  placeholder?: string;
}

export function PremiumSelector<T = string | number>({
  value,
  options,
  onSelect,
  className,
  dropdownClassName,
  ariaLabel,
  name,
  fullWidth = false,
  flat = false,
  placeholder,
}: PremiumSelectorProps<T>) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const matchedOption = options.find((opt) => opt.value === value);
  const selectedOption = matchedOption || (placeholder ? undefined : options[0]);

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
      className={cn("relative", fullWidth && "w-full", flat && "w-full h-full")}
      ref={containerRef}
    >
      {name && <input type="hidden" name={name} value={String(value ?? "")} />}
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={ariaLabel}
        className={cn(
          "flex items-center justify-between gap-1.5 border-0 font-medium tabular-nums cursor-pointer",
          flat
            ? "w-full h-full min-h-[44px] rounded-none bg-transparent px-3 text-[13px] text-label"
            : cn(
                "px-3 py-1.5 min-h-[36px] rounded-[10px] text-[13px] text-label hover:bg-surface-subtle active:scale-[0.97] transition-[background-color,transform] duration-150 ease-out",
                fullWidth && "w-full min-h-[44px] rounded-[14px] bg-surface-subtle hover:bg-surface-elevated px-3.5 text-[14px]",
                isOpen && (fullWidth ? "bg-surface-elevated" : "bg-surface-subtle")
              ),
          !selectedOption && "text-label-tertiary",
          className
        )}
      >
        <span className="truncate">{selectedOption ? selectedOption.label : placeholder}</span>
        <ChevronDown
          size={14}
          strokeWidth={1.75}
          className={cn(
            "text-label-secondary shrink-0 transition-transform duration-150 ease-out",
            isOpen && "rotate-180"
          )}
        />
      </button>

      {isOpen && (
        <div
          role="listbox"
          aria-label={ariaLabel}
          className={cn(
            "absolute top-full mt-1.5 min-w-[160px] right-0 md:right-auto liquid-glass rounded-[14px] p-1.5 border-0 z-[500] max-h-64 overflow-y-auto custom-scroll origin-top",
            fullWidth && "left-0 right-0 w-full",
            dropdownClassName
          )}
        >
          {options.map((opt) => {
            const isSelected = opt.value === value;
            return (
              <button
                key={String(opt.value)}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => {
                  onSelect(opt.value);
                  setIsOpen(false);
                }}
                className={cn(
                  "w-full flex items-center justify-between gap-2 text-left px-3 py-2 min-h-[36px] rounded-[10px] border-0 text-[13px] font-medium tabular-nums transition-colors duration-100 cursor-pointer",
                  isSelected
                    ? "bg-tint text-on-tint"
                    : "text-label-secondary hover:text-label hover:bg-surface-elevated"
                )}
              >
                <span className="truncate">{opt.label}</span>
                {isSelected && <Check size={14} strokeWidth={2.25} className="shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
