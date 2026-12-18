"use client";

import { useState, useRef, useEffect, useMemo } from "react";
import { Clock } from "lucide-react";
import { cn } from "@/lib/utils";

interface TimeSelectorProps {
  value: string;
  onChange: (value: string) => void;
  ariaLabel?: string;
  className?: string;
  align?: "left" | "center" | "right";
  flat?: boolean;
  isMuted?: boolean;
  showIcon?: boolean;
}

const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, "0"));
const BASE_MINUTES = ["00", "05", "10", "15", "20", "25", "30", "35", "40", "45", "50", "55"];

export function TimeSelector({
  value,
  onChange,
  ariaLabel = "Selecionar horário",
  className,
  align = "left",
  flat = false,
  isMuted = false,
  showIcon = false,
}: TimeSelectorProps) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const normalized = /^\d{2}:\d{2}/.test(value || "") ? value.substring(0, 5) : "08:00";
  const [selectedHour, selectedMin] = normalized.split(":");

  const minutesList = useMemo(() => {
    if (BASE_MINUTES.includes(selectedMin)) return BASE_MINUTES;
    return [...BASE_MINUTES, selectedMin].sort();
  }, [selectedMin]);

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

  const handleSelectHour = (h: string) => {
    onChange(`${h}:${selectedMin}`);
  };

  const handleSelectMinute = (m: string) => {
    onChange(`${selectedHour}:${m}`);
    setIsOpen(false);
  };

  return (
    <div
      ref={containerRef}
      className={cn("relative", flat ? "w-full h-full" : "w-full")}
    >
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        aria-label={ariaLabel}
        className={cn(
          "flex items-center gap-2 border-0 tabular-nums cursor-pointer",
          align === "center" && !showIcon ? "justify-center text-center" : "justify-between",
          flat
            ? "w-full h-full min-h-[44px] rounded-none bg-transparent px-3 text-[14px] leading-5 font-medium"
            : "w-full min-h-[44px] rounded-[14px] bg-surface-subtle hover:bg-surface-elevated px-3.5 text-[14px] font-medium transition-colors duration-150 ease-out active:scale-[0.99]",
          isMuted ? "text-label-tertiary" : "text-label",
          isOpen && !flat && "bg-surface-elevated",
          className
        )}
      >
        <span>{normalized}</span>
        {showIcon && (
          <Clock size={16} strokeWidth={1.75} className="text-label-secondary shrink-0" aria-hidden="true" />
        )}
      </button>

      {isOpen && (
        <div
          role="dialog"
          aria-label={ariaLabel}
          className={cn(
            "absolute top-full mt-1.5 z-[600] w-[184px] h-[224px] liquid-glass rounded-[14px] p-2.5 border-0 flex gap-2",
            align === "right" ? "right-0" : "left-0"
          )}
        >
          <div className="flex-1 overflow-y-auto custom-scroll flex flex-col gap-1 pr-0.5">
            <div className="text-[11px] font-medium text-label-tertiary text-center py-1 bg-surface-subtle rounded-[8px] shrink-0">
              Hora
            </div>
            {HOURS.map((h) => {
              const active = h === selectedHour;
              return (
                <button
                  key={h}
                  type="button"
                  onClick={() => handleSelectHour(h)}
                  className={cn(
                    "py-1.5 rounded-[8px] text-[12px] font-medium tabular-nums border-0 transition-colors duration-100 cursor-pointer shrink-0",
                    active
                      ? "bg-tint text-on-tint font-semibold"
                      : "text-label-secondary hover:bg-surface-elevated hover:text-label"
                  )}
                >
                  {h}
                </button>
              );
            })}
          </div>

          <div className="flex-1 overflow-y-auto custom-scroll flex flex-col gap-1 pr-0.5">
            <div className="text-[11px] font-medium text-label-tertiary text-center py-1 bg-surface-subtle rounded-[8px] shrink-0">
              Min
            </div>
            {minutesList.map((m) => {
              const active = m === selectedMin;
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => handleSelectMinute(m)}
                  className={cn(
                    "py-1.5 rounded-[8px] text-[12px] font-medium tabular-nums border-0 transition-colors duration-100 cursor-pointer shrink-0",
                    active
                      ? "bg-tint text-on-tint font-semibold"
                      : "text-label-secondary hover:bg-surface-elevated hover:text-label"
                  )}
                >
                  {m}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
