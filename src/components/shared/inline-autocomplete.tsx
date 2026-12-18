"use client";

import { useState, useRef, useMemo, useId } from "react";
import { cn, normalizeText } from "@/lib/utils";
import { type Suggestion } from "./autocomplete-input";

interface InlineAutocompleteProps {
  value: string;
  placeholder?: string;
  suggestions: Suggestion<string>[];
  onSave: (value: string, item?: Suggestion<string>) => void;
  className?: string;
  flat?: boolean;
}

export function InlineAutocomplete({
  value,
  placeholder = "---",
  suggestions,
  onSave,
  className,
  flat = false,
}: InlineAutocompleteProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [inputValue, setInputValue] = useState(value || "");
  const [isOpen, setIsOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const listboxId = useId();

  const [prevValue, setPrevValue] = useState(value);
  if (value !== prevValue) {
    setPrevValue(value);
    if (!isEditing) {
      setInputValue(value || "");
    }
  }

  const filteredSuggestions = useMemo(() => {
    const isPlaceholder =
      inputValue === "A DEFINIR" || inputValue === "---" || (!inputValue && !!placeholder);
    const search = isPlaceholder ? "" : inputValue;

    if (!search) return suggestions.slice(0, 15);
    return suggestions
      .filter((s) => normalizeText(s.label).startsWith(normalizeText(search)))
      .slice(0, 15);
  }, [inputValue, suggestions, placeholder]);

  const handleStartEdit = () => {
    setIsEditing(true);
    setIsOpen(suggestions.length > 0);
    setTimeout(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    }, 0);
  };

  const handleSelect = (item: Suggestion<string>) => {
    setInputValue(item.label);
    setIsOpen(false);
    setIsEditing(false);
    onSave(item.label, item);
  };

  const handleBlur = (e: React.FocusEvent) => {
    if (containerRef.current?.contains(e.relatedTarget as Node)) return;
    setIsOpen(false);
    setIsEditing(false);
    const trimmedIn = inputValue.trim();
    const trimmedVal = (value || "").trim();
    if (trimmedIn !== trimmedVal) {
      const match = suggestions.find(
        (s) => normalizeText(s.label.trim()) === normalizeText(trimmedIn)
      );
      onSave(match ? match.label : trimmedIn, match);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      if (isOpen && filteredSuggestions.length > 0) {
        handleSelect(filteredSuggestions[0]);
      } else {
        setIsOpen(false);
        setIsEditing(false);
        const trimmedIn = inputValue.trim();
        const trimmedVal = (value || "").trim();
        if (trimmedIn !== trimmedVal) {
          const match = suggestions.find(
            (s) => normalizeText(s.label.trim()) === normalizeText(trimmedIn)
          );
          onSave(match ? match.label : trimmedIn, match);
        }
      }
      e.preventDefault();
    }
    if (e.key === "Escape") {
      setInputValue(value || "");
      setIsOpen(false);
      setIsEditing(false);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setInputValue(val);
    const matches = val
      ? suggestions.filter((s) => normalizeText(s.label).startsWith(normalizeText(val)))
      : suggestions;
    setIsOpen(matches.length > 0);
  };

  if (!isEditing) {
    return (
      <button
        type="button"
        onClick={handleStartEdit}
        className={cn(
          "cursor-pointer text-left truncate flex items-center w-full h-full border-0",
          flat
            ? "min-h-[44px] rounded-none mx-0 px-3 bg-transparent hover:bg-transparent"
            : "min-h-[36px] rounded-lg px-1.5 -mx-1.5 hover:bg-surface-subtle transition-colors duration-150 ease-out",
          !value && "text-label-tertiary font-normal",
          className
        )}
      >
        <span className="truncate">{value || placeholder}</span>
      </button>
    );
  }

  const showDropdown = isOpen && filteredSuggestions.length > 0;
  const normalizedValue = normalizeText(inputValue.trim());

  return (
    <div ref={containerRef} className={cn("relative w-full z-[200]", flat && "h-full")}>
      <input
        ref={inputRef}
        type="text"
        role="combobox"
        aria-expanded={showDropdown}
        aria-controls={showDropdown ? listboxId : undefined}
        aria-autocomplete="list"
        value={inputValue}
        onChange={handleChange}
        onBlur={handleBlur}
        onKeyDown={handleKeyDown}
        onFocus={() => setIsOpen(true)}
        placeholder={placeholder}
        className={cn(
          "w-full border-0 text-sm text-label placeholder:text-label-tertiary",
          flat
            ? "h-full min-h-[44px] rounded-none mx-0 px-3 bg-transparent focus:bg-transparent"
            : "min-h-[36px] bg-transparent hover:bg-surface-subtle focus:bg-surface-subtle rounded-lg px-2 py-1 transition-colors duration-150 ease-out",
          className
        )}
        autoComplete="off"
      />
      {showDropdown && (
        <div
          id={listboxId}
          role="listbox"
          className="absolute top-full left-0 right-0 mt-1.5 liquid-glass rounded-[14px] p-1.5 border-0 z-[500] max-h-52 overflow-y-auto custom-scroll origin-top"
        >
          {filteredSuggestions.map((s) => {
            const isSelected =
              normalizedValue !== "" &&
              normalizeText(s.label.trim()) === normalizedValue;
            return (
              <button
                key={s.id}
                type="button"
                role="option"
                aria-selected={isSelected}
                onMouseDown={(e) => {
                  e.preventDefault();
                  handleSelect(s);
                }}
                className={cn(
                  "w-full text-left px-3 py-2 min-h-[36px] rounded-[10px] border-0 text-[13px] font-medium transition-colors duration-150 ease-out flex justify-between items-center gap-2 cursor-pointer",
                  isSelected
                    ? "bg-tint text-on-tint"
                    : "text-label-secondary hover:text-label hover:bg-surface-elevated"
                )}
              >
                <span className="truncate">{s.label}</span>
                {s.subLabel && (
                  <span
                    className={cn(
                      "text-[11px] font-medium tabular-nums px-2 py-0.5 rounded-md shrink-0 border-0",
                      isSelected
                        ? "bg-[#e4e4e7] text-on-tint"
                        : "bg-surface-subtle text-label-secondary"
                    )}
                  >
                    {s.subLabel}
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
