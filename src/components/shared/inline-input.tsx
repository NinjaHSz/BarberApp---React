"use client";

import { cn, evaluateMathExpression } from "@/lib/utils";
import React, { useState, useRef, useEffect, memo } from "react";

interface InlineInputProps {
  value: string | number;
  onSave: (value: string) => void;
  className?: string;
  type?: "text" | "number" | "time" | "date";
  placeholder?: string;
  prefix?: string;
  flat?: boolean;
  allowMath?: boolean;
}

export const InlineInput = memo(function InlineInputComponent({
  value,
  onSave,
  className,
  type = "text",
  placeholder,
  prefix,
  flat = false,
  allowMath = false,
}: InlineInputProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [internalValue, setInternalValue] = useState(
    String(value !== undefined && value !== null ? value : "")
  );
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setInternalValue(String(value !== undefined && value !== null ? value : ""));
  }, [value]);

  const handleBlur = () => {
    setIsEditing(false);
    const currentString = String(value !== undefined && value !== null ? value : "");

    if (allowMath) {
      if (internalValue.trim() === "") {
        if (currentString !== "") {
          onSave("");
        }
        return;
      }

      const evaluated = evaluateMathExpression(internalValue);
      if (evaluated === null) {
        setInternalValue(currentString);
        return;
      }

      const formatted = String(evaluated);
      setInternalValue(formatted);
      if (formatted !== currentString) {
        onSave(formatted);
      }
      return;
    }

    if (String(internalValue) !== currentString) {
      onSave(internalValue);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      inputRef.current?.blur();
    }
    if (e.key === "Escape") {
      setInternalValue(String(value !== undefined && value !== null ? value : ""));
      setIsEditing(false);
    }
  };

  const hasValue = value !== undefined && value !== null && value !== "";
  const isTabular = type === "number" || type === "time" || type === "date" || allowMath;

  if (!isEditing && type !== "time" && type !== "date") {
    return (
      <button
        type="button"
        onClick={() => setIsEditing(true)}
        className={cn(
          "cursor-text text-left whitespace-nowrap overflow-hidden text-ellipsis border-0 flex items-center w-full h-full",
          flat
            ? "rounded-none mx-0 px-3 min-h-[44px] bg-transparent hover:bg-transparent"
            : "rounded-lg px-1.5 -mx-1.5 hover:bg-surface-subtle transition-colors duration-150 ease-out min-h-[36px]",
          isTabular && "tabular-nums",
          className
        )}
      >
        {prefix && (
          <span className="mr-1 text-label-tertiary text-[0.85em] shrink-0">{prefix}</span>
        )}
        <span className="truncate">
          {hasValue ? value : <span className="text-label-tertiary">{placeholder}</span>}
        </span>
      </button>
    );
  }

  return (
    <input
      ref={inputRef}
      type={allowMath ? "text" : type}
      inputMode={allowMath ? "decimal" : undefined}
      autoFocus={isEditing}
      value={internalValue}
      onChange={(e) => setInternalValue(e.target.value)}
      onBlur={handleBlur}
      onKeyDown={handleKeyDown}
      onFocus={(e) => e.target.select()}
      placeholder={placeholder}
      className={cn(
        "w-full border-0 text-inherit font-inherit text-label placeholder:text-label-tertiary",
        flat
          ? "h-full min-h-[44px] rounded-none mx-0 px-3 bg-transparent focus:bg-transparent"
          : "bg-transparent hover:bg-surface-subtle focus:bg-surface-subtle min-h-[36px] rounded-lg px-2 py-1 transition-colors duration-150 ease-out",
        isTabular && "tabular-nums",
        className
      )}
    />
  );
});
