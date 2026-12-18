"use client";

import { useEffect, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import { cn } from "@/lib/utils";

interface ExpandableSearchProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
}

export function ExpandableSearch({
  value,
  onChange,
  placeholder = "Buscar...",
  ariaLabel = "Buscar",
  className,
}: ExpandableSearchProps) {
  const [isOpen, setIsOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const expanded = isOpen || value.length > 0;

  useEffect(() => {
    if (isOpen) {
      inputRef.current?.focus();
    }
  }, [isOpen]);

  return (
    <div
      className={cn(
        "relative flex items-center h-[44px] md:h-[40px] rounded-full bg-surface-subtle overflow-hidden transition-[width,background-color] duration-200 ease-[var(--ease-out-snappy)] motion-reduce:transition-none shrink-0 max-w-full",
        expanded
          ? "w-[220px] sm:w-[240px] focus-within:bg-surface-elevated"
          : "w-[44px] md:w-[40px] hover:bg-surface-elevated",
        className
      )}
    >
      <button
        type="button"
        onClick={() => {
          if (!expanded) {
            setIsOpen(true);
          } else {
            inputRef.current?.focus();
          }
        }}
        aria-label={ariaLabel}
        aria-expanded={expanded}
        title={ariaLabel}
        className="w-[44px] h-[44px] md:w-[40px] md:h-[40px] shrink-0 flex items-center justify-center border-0 bg-transparent text-label-secondary hover:text-label cursor-pointer"
      >
        <Search size={17} strokeWidth={1.75} aria-hidden="true" />
      </button>

      <input
        ref={inputRef}
        type="search"
        aria-label={ariaLabel}
        aria-hidden={!expanded}
        tabIndex={expanded ? 0 : -1}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onBlur={() => {
          if (!value.trim()) {
            setIsOpen(false);
          }
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            onChange("");
            setIsOpen(false);
          }
        }}
        className={cn(
          "w-full min-w-0 h-full pr-9 bg-transparent text-label placeholder:text-label-tertiary text-[13px] font-medium border-0 focus:outline-none focus:ring-0 transition-opacity duration-150",
          expanded ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"
        )}
      />

      <button
        type="button"
        aria-hidden={!expanded}
        tabIndex={expanded ? 0 : -1}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => {
          onChange("");
          setIsOpen(false);
        }}
        aria-label="Limpar ou fechar busca"
        className={cn(
          "absolute right-1.5 w-7 h-7 rounded-full text-label-tertiary hover:text-label hover:bg-surface-elevated inline-flex items-center justify-center border-0 transition-[opacity,color,background-color] duration-150 cursor-pointer",
          expanded ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"
        )}
      >
        <X size={14} strokeWidth={1.75} aria-hidden="true" />
      </button>
    </div>
  );
}
