"use client";

import { useState, useRef, useEffect, useMemo, useId } from "react";
import { cn, normalizeText } from "@/lib/utils";

export interface Suggestion<T = unknown> {
  id: string;
  label: string;
  subLabel?: string;
  value: T;
}

interface AutocompleteInputProps<T = unknown> {
  value: string;
  onChange: (value: string) => void;
  onSelect: (item: Suggestion<T>) => void;
  suggestions: Suggestion<T>[];
  placeholder?: string;
  className?: string;
  inputClassName?: string;
}

export function AutocompleteInput<T = unknown>({
  value,
  onChange,
  onSelect,
  suggestions,
  placeholder,
  className,
  inputClassName,
}: AutocompleteInputProps<T>) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const listboxId = useId();

  const filteredSuggestions = useMemo(() => {
    if (!value) return suggestions.slice(0, 8);
    return suggestions.filter((s) =>
      normalizeText(s.label).startsWith(normalizeText(value))
    );
  }, [value, suggestions]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && isOpen && filteredSuggestions.length > 0) {
      onSelect(filteredSuggestions[0]);
      setIsOpen(false);
      e.preventDefault();
    }
    if (e.key === "Escape") {
      setIsOpen(false);
    }
  };

  const handleBlur = (e: React.FocusEvent) => {
    if (containerRef.current?.contains(e.relatedTarget as Node)) return;
    setIsOpen(false);

    const trimmed = value.trim();
    const match = suggestions.find(
      (s) => normalizeText(s.label.trim()) === normalizeText(trimmed)
    );
    if (match && trimmed !== "") {
      onSelect(match);
    }
  };

  const showDropdown = isOpen && filteredSuggestions.length > 0;
  const normalizedValue = normalizeText(value.trim());

  return (
    <div className={cn("relative w-full", className)} ref={containerRef}>
      <input
        type="text"
        role="combobox"
        aria-expanded={showDropdown}
        aria-controls={showDropdown ? listboxId : undefined}
        aria-autocomplete="list"
        value={value}
        onChange={(e) => {
          const val = e.target.value;
          onChange(val);
          const hasMatches = val
            ? suggestions.some((s) => normalizeText(s.label).startsWith(normalizeText(val)))
            : suggestions.length > 0;
          setIsOpen(hasMatches);
        }}
        onKeyDown={handleKeyDown}
        onBlur={handleBlur}
        placeholder={placeholder}
        onFocus={() => setIsOpen(true)}
        className={cn(
          "w-full",
          inputClassName ||
            "min-h-[40px] bg-surface-subtle hover:bg-surface-elevated focus:bg-surface-elevated border-0 rounded-[14px] px-3.5 py-2 text-sm text-label placeholder:text-label-tertiary transition-colors duration-150 ease-out"
        )}
      />

      {showDropdown && (
        <div
          id={listboxId}
          role="listbox"
          className="absolute top-full left-0 right-0 mt-1.5 liquid-glass rounded-[14px] p-1.5 border-0 z-[500] max-h-52 overflow-y-auto custom-scroll origin-top"
        >
          {filteredSuggestions.map((suggestion) => {
            const isSelected =
              normalizedValue !== "" &&
              normalizeText(suggestion.label.trim()) === normalizedValue;
            return (
              <button
                key={suggestion.id}
                type="button"
                role="option"
                aria-selected={isSelected}
                onMouseDown={(e) => {
                  e.preventDefault();
                  onSelect(suggestion);
                  setIsOpen(false);
                }}
                className={cn(
                  "w-full text-left px-3 py-2 min-h-[36px] rounded-[10px] border-0 text-[13px] font-medium transition-colors duration-150 ease-out flex justify-between items-center gap-2 cursor-pointer",
                  isSelected
                    ? "bg-tint text-on-tint"
                    : "text-label-secondary hover:text-label hover:bg-surface-elevated"
                )}
              >
                <span className="truncate">{suggestion.label}</span>
                {suggestion.subLabel && (
                  <span
                    className={cn(
                      "text-[11px] font-medium tabular-nums px-2 py-0.5 rounded-md shrink-0 border-0",
                      isSelected
                        ? "bg-[#e4e4e7] text-on-tint"
                        : "bg-surface-subtle text-label-secondary"
                    )}
                  >
                    {suggestion.subLabel}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
