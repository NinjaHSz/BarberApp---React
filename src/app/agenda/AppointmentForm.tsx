"use client";

import { useState, useCallback, memo, useRef, useEffect } from "react";
import { Calendar, Clock, Coffee, Copy, Sun, Sunset, List, ChevronDown } from "lucide-react";
import { format } from "date-fns";
import { AutocompleteInput, type Suggestion } from "@/components/shared/autocomplete-input";
import { cn } from "@/lib/utils";
import { PaymentSelector } from "@/components/shared/payment-selector";
import { supabase } from "@/lib/supabase";
import { DayPicker } from "react-day-picker";

interface AppointmentRecord {
  id?: string;
  date?: string;
  time?: string;
  client?: string;
  service?: string;
  observations?: string;
  value?: number;
  paymentMethod?: string;
  barberId?: number;
}

interface FreeSlot { time: string; }

interface AppointmentFormProps {
  initial: AppointmentRecord;
  clientSuggestions: Suggestion<string>[];
  serviceSuggestions: Suggestion<string>[];
  freeSlots: FreeSlot[];
  currentDate: Date;
  clients: any[];
  procedures: any[];
  onSave: (record: AppointmentRecord) => void;
  onCopy?: (label: string, times: string[]) => void;
  onDateChange?: (date: Date) => void;
}


export const AppointmentForm = memo(function AppointmentForm({
  initial,
  clientSuggestions,
  serviceSuggestions,
  freeSlots,
  currentDate,
  clients,
  procedures,
  onSave,
  onCopy,
  onDateChange,
}: AppointmentFormProps) {
  const [form, setForm] = useState<AppointmentRecord>({ ...initial, barberId: 1 });
  const [showPeriodPicker, setShowPeriodPicker] = useState(false);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [showTimePicker, setShowTimePicker] = useState(false);

  const dropdownRef = useRef<HTMLDivElement>(null);
  const datePickerRef = useRef<HTMLDivElement>(null);
  const timePickerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setShowPeriodPicker(false);
      }
      if (datePickerRef.current && !datePickerRef.current.contains(e.target as Node)) {
        setShowDatePicker(false);
      }
      if (timePickerRef.current && !timePickerRef.current.contains(e.target as Node)) {
        setShowTimePicker(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const set = useCallback(<K extends keyof AppointmentRecord>(key: K, value: AppointmentRecord[K]) => {
    setForm(prev => ({ ...prev, [key]: value }));
  }, []);

  const handleSetBreak = useCallback(() => {
    setForm(prev => ({
      ...prev,
      client: "PAUSA",
      service: "RESERVADO",
      value: 0,
      paymentMethod: "CORTESIA",
      observations: "Horário reservado/pausa",
    }));
  }, []);

  const handleSelectService = useCallback((item: Suggestion<string>) => {
    setForm(prev => {
      const updates: Partial<AppointmentRecord> = { service: item.value };
      const match = procedures.find(p => p.nome?.toLowerCase().trim() === item.value?.toLowerCase().trim());
      if (match) {
        updates.value = match.preco ?? 0;
      } else if (item.subLabel) {
        const raw = item.subLabel.replace("R$ ", "").replace(/\./g, "").replace(",", ".");
        const price = parseFloat(raw);
        if (!isNaN(price)) updates.value = price;
      }
      return { ...prev, ...updates };
    });
  }, [procedures]);

  const handleSelectClient = useCallback(async (item: Suggestion<string>) => {
    const clientObj = clients.find(
      (c: any) => c.nome?.toLowerCase() === item.value?.toLowerCase()
    );
    console.log('[AUTO-FILL] item:', item.value, '| clients count:', clients.length, '| found:', clientObj?.nome, '| plano:', clientObj?.plano);
    if (clientObj?.plano && clientObj.plano !== "Nenhum" && clientObj.plano !== "Pausado") {
      const today = format(currentDate, "yyyy-MM-dd");
      const renewDate = clientObj.plano_pagamento;
      const isRenewalDay = renewDate === today;

      // 1. Find the latest "RENOVAÇÃO" appointment date for this client
      const { data: latestRenov } = await supabase
        .from("agendamentos")
        .select("data")
        .ilike("cliente", clientObj.nome)
        .ilike("procedimento", "%renova%")
        .order("data", { ascending: false })
        .limit(1);

      const dbRenovDate = latestRenov?.[0]?.data;
      const manualResetDate = clientObj.plano_pagamento;

      // The cycle starts at the LATEST of the last physical renovation or the manual reset date
      let startDate = dbRenovDate;
      if (!startDate || (manualResetDate && manualResetDate > startDate)) {
        startDate = manualResetDate;
      }

      // 2. Query usage count since that start date
      let qUsage = supabase
        .from("agendamentos")
        .select("data, procedimento")
        .ilike("cliente", clientObj.nome)
        .neq("cliente", "PAUSA"); 
      
      if (startDate) {
        qUsage = qUsage.gte("data", startDate);
      }
      // Count days STRICTLY BEFORE the date being scheduled
      qUsage = qUsage.lt("data", today);
      
      const { data: usageData } = await qUsage;
      
      const filteredUsage = (usageData || []).filter(u => {
        const proc = (u.procedimento || "").toUpperCase().trim();
        if (proc === "RENOVAÇÃO 1º DIA") return true;
        return /^(\d+)º\s*DIA$/.test(proc);
      });

      const usedSoFar = filteredUsage.length;
      const limite = clientObj.limite_cortes || 0;

      const nextDay = usedSoFar + 1;
      const isRenew = isRenewalDay || (limite > 0 && usedSoFar >= limite) || nextDay === 1;
      const dayLabel = isRenew ? "RENOVAÇÃO 1º DIA" : `${nextDay}º DIA`;
      
      setForm(prev => ({
        ...prev,
        client: item.value,
        paymentMethod: isRenew ? "PIX" : "PLANO",
        service: dayLabel,
        ...(isRenew && clientObj.valor_plano ? { value: clientObj.valor_plano } : {}),
      }));
    } else {
      setForm(prev => {
        const updates: Partial<AppointmentRecord> = { client: item.value };
        if (clientObj?.preset) {
          if (clientObj.preset.service) updates.service = clientObj.preset.service;
          if (clientObj.preset.value) updates.value = parseFloat(clientObj.preset.value) || 0;
          if (clientObj.preset.payment) updates.paymentMethod = clientObj.preset.payment;
        }
        return { ...prev, ...updates };
      });
    }
  }, [clients, currentDate]);

  const handleCopySlots = useCallback((period: "manha" | "tarde" | "tudo") => {
    const ranges: Record<string, [number, number]> = {
      manha: [7 * 60, 12 * 60 - 1],
      tarde: [13 * 60, 20 * 60 + 20],
      tudo:  [0, 24 * 60],
    };
    const [start, end] = ranges[period];
    const filtered = freeSlots.filter(s => {
      const [h, m] = s.time.split(":").map(Number);
      const min = h * 60 + m;
      return min >= start && min <= end;
    });

    const label = { manha: "Manhã", tarde: "Tarde", tudo: "Todos" }[period];
    const dateFormatted = format(currentDate, "dd/MM/yyyy");
    
    let text = `*AGENDA — ${dateFormatted}*\n\n`;
    const times: string[] = [];

    filtered.forEach(s => {
      const timeStr = s.time.substring(0, 5);
      times.push(timeStr);
    });

    text += times.join(" ; ");
    
    navigator.clipboard.writeText(text);
    
    setShowPeriodPicker(false);
    if (onCopy) onCopy(label, times);
  }, [freeSlots, currentDate, onCopy]);

  return (
    <div className="flex flex-col gap-4 pt-1 w-full">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Row 1: Cliente | Procedimento */}
        <div className="figma-form-group">
          <div className="figma-form-label-row min-h-[24px]">
            <label className="figma-form-label">Cliente</label>
            <button
              type="button"
              onClick={handleSetBreak}
              className="text-[12px] leading-[16px] font-medium text-label-secondary hover:text-label hover:bg-surface-elevated rounded-[10px] px-2.5 py-1 active:scale-[0.97] transition-all duration-150 inline-flex items-center gap-1.5 border-0 cursor-pointer"
            >
              <Coffee size={13} strokeWidth={1.75} /> Pausa
            </button>
          </div>
          <div className="w-full">
            <AutocompleteInput
              value={form.client || ""}
              onChange={(val) => set("client", val)}
              onSelect={handleSelectClient}
              suggestions={clientSuggestions}
              placeholder="Digite o nome do cliente..."
              inputClassName="figma-form-input bg-surface-subtle rounded-[14px] border-0 focus:bg-surface-elevated font-medium"
            />
          </div>
        </div>

        <div className="figma-form-group">
          <div className="figma-form-label-row min-h-[24px]">
            <label className="figma-form-label">Procedimento</label>
          </div>
          <AutocompleteInput
            value={form.service || ""}
            onChange={(val) => set("service", val)}
            onSelect={handleSelectService}
            suggestions={serviceSuggestions}
            placeholder="Digite o serviço..."
            inputClassName="figma-form-input bg-surface-subtle rounded-[14px] border-0 focus:bg-surface-elevated font-medium"
          />
        </div>

        {/* Row 2: Data | Horário */}
        <div className="figma-form-group relative" ref={datePickerRef}>
          <label className="figma-form-label">Data</label>
          <button
            type="button"
            aria-label="Selecionar data"
            aria-expanded={showDatePicker}
            onClick={() => setShowDatePicker((p) => !p)}
            className="figma-form-input bg-surface-subtle rounded-[14px] border-0 hover:bg-surface-elevated focus:bg-surface-elevated text-left font-medium tabular-nums flex items-center justify-between cursor-pointer"
          >
            <span>
              {form.date
                ? format(new Date(form.date + "T12:00:00"), "dd/MM/yyyy")
                : "Selecionar data"}
            </span>
            <Calendar size={15} strokeWidth={1.75} className="text-label-secondary shrink-0" />
          </button>
          {showDatePicker && (
            <div className="liquid-glass absolute left-0 top-full mt-2 z-[2000] rounded-[20px] border-0 p-3 figma-datepicker-popover">
              <DayPicker
                mode="single"
                selected={form.date ? new Date(form.date + "T12:00:00") : undefined}
                onSelect={(d) => {
                  if (d) {
                    const formatted = format(d, "yyyy-MM-dd");
                    set("date", formatted);
                    if (onDateChange) onDateChange(d);
                    setShowDatePicker(false);
                  }
                }}
              />
            </div>
          )}
        </div>

        <div className="figma-form-group relative" ref={timePickerRef}>
          <label className="figma-form-label">Horário</label>
          <button
            type="button"
            aria-label="Selecionar horário"
            aria-expanded={showTimePicker}
            onClick={() => setShowTimePicker((p) => !p)}
            className="figma-form-input bg-surface-subtle rounded-[14px] border-0 hover:bg-surface-elevated focus:bg-surface-elevated text-left font-medium tabular-nums flex items-center justify-between cursor-pointer"
          >
            <span>{form.time || "Selecionar horário"}</span>
            <Clock size={15} strokeWidth={1.75} className="text-label-secondary shrink-0" />
          </button>
          {showTimePicker && (
            <div className="liquid-glass absolute right-0 top-full mt-2 z-[2000] rounded-[20px] border-0 p-3 w-[184px] flex gap-2 h-[200px]">
              {/* Hour Wheel */}
              <div className="flex-1 overflow-y-auto custom-scroll flex flex-col gap-1 text-center pr-1 snap-y snap-mandatory">
                <div className="text-[11px] font-medium text-label-tertiary mb-1 bg-surface-subtle rounded-[8px] py-1">
                  Hora
                </div>
                {Array.from({ length: 16 }, (_, i) => String(i + 7).padStart(2, "0")).map((h) => {
                  const currentHour = form.time ? form.time.split(":")[0] : "08";
                  const isSelected = currentHour === h;
                  return (
                    <button
                      key={h}
                      type="button"
                      onClick={() => {
                        const m = form.time ? form.time.split(":")[1] : "00";
                        set("time", `${h}:${m}`);
                      }}
                      className={cn(
                        "w-full py-1.5 rounded-[10px] text-[12px] font-medium tabular-nums border-0 cursor-pointer transition-all duration-150 active:scale-[0.97] snap-center",
                        isSelected
                          ? "bg-tint text-on-tint font-semibold"
                          : "text-label-secondary hover:bg-surface-elevated hover:text-label"
                      )}
                    >
                      {h}
                    </button>
                  );
                })}
              </div>

              {/* Minutes Wheel */}
              <div className="flex-1 overflow-y-auto custom-scroll flex flex-col gap-1 text-center pr-1 snap-y snap-mandatory">
                <div className="text-[11px] font-medium text-label-tertiary mb-1 bg-surface-subtle rounded-[8px] py-1">
                  Min
                </div>
                {Array.from({ length: 60 }, (_, i) => String(i).padStart(2, "0")).map((m) => {
                  const currentMin = form.time ? form.time.split(":")[1] : "00";
                  const isSelected = currentMin === m;
                  return (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {
                        const h = form.time ? form.time.split(":")[0] : "08";
                        set("time", `${h}:${m}`);
                      }}
                      className={cn(
                        "w-full py-1.5 rounded-[10px] text-[12px] font-medium tabular-nums border-0 cursor-pointer transition-all duration-150 active:scale-[0.97] snap-center",
                        isSelected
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

        {/* Row 3: Horários livres */}
        {freeSlots.length > 0 && (
          <div className="figma-form-group md:col-span-2">
            <div className="figma-form-label-row">
              <label className="figma-form-label">
                Horários livres
              </label>
              <div className="relative" ref={dropdownRef}>
                <button
                  type="button"
                  aria-expanded={showPeriodPicker}
                  aria-haspopup="menu"
                  onClick={() => setShowPeriodPicker((p) => !p)}
                  className="text-[12px] leading-[16px] font-medium text-label-secondary hover:text-label hover:bg-surface-elevated rounded-[10px] px-2.5 py-1 active:scale-[0.97] transition-all duration-150 inline-flex items-center gap-1.5 border-0 cursor-pointer"
                >
                  <Copy size={12} strokeWidth={1.75} />
                  Copiar lista
                  <ChevronDown
                    size={12}
                    strokeWidth={1.75}
                    className={cn(
                      "transition-transform duration-150",
                      showPeriodPicker && "rotate-180"
                    )}
                  />
                </button>
                {showPeriodPicker && (
                  <div
                    role="menu"
                    className="liquid-glass absolute right-0 top-full mt-1.5 z-50 rounded-[14px] border-0 p-1.5 min-w-[152px]"
                  >
                    {(
                      [
                        { key: "manha", label: "Manhã", icon: <Sun size={14} strokeWidth={1.75} /> },
                        { key: "tarde", label: "Tarde", icon: <Sunset size={14} strokeWidth={1.75} /> },
                        { key: "tudo", label: "Todos", icon: <List size={14} strokeWidth={1.75} /> },
                      ] as const
                    ).map(({ key, label, icon }) => (
                      <button
                        key={key}
                        type="button"
                        role="menuitem"
                        onClick={() => handleCopySlots(key)}
                        className="w-full flex items-center gap-2.5 px-3 min-h-[40px] rounded-[10px] text-[14px] font-medium text-label-secondary hover:bg-surface-elevated hover:text-label active:scale-[0.97] transition-all duration-150 text-left border-0 cursor-pointer"
                      >
                        <span className="text-label-tertiary">{icon}</span>
                        {label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
            <div className="flex gap-1.5 overflow-x-auto pb-1 pt-0.5 custom-scroll scrollbar-none snap-x">
              {freeSlots.map((s) => {
                const isSelected = form.time === s.time;
                return (
                  <button
                    key={s.time}
                    type="button"
                    onClick={() => set("time", s.time)}
                    className={cn(
                      "figma-free-slot shrink-0 snap-start min-h-[38px] sm:min-h-[34px]",
                      isSelected && "figma-free-slot-active"
                    )}
                  >
                    {s.time}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Row 4: Valor (R$) | Forma de pagamento */}
        <div className="figma-form-group">
          <label className="figma-form-label">Valor (R$)</label>
          <input
            type="number"
            step="0.01"
            value={form.value ?? 0}
            onChange={(e) => set("value", parseFloat(e.target.value) || 0)}
            className="figma-form-input bg-surface-subtle rounded-[14px] border-0 focus:bg-surface-elevated font-medium tabular-nums"
            placeholder="0,00"
          />
        </div>

        <div className="figma-form-group">
          <label className="figma-form-label">Forma de pagamento</label>
          <PaymentSelector
            value={form.paymentMethod || ""}
            onChange={(val) => set("paymentMethod", val)}
          />
        </div>

        {/* Row 5: Observações */}
        <div className="figma-form-group md:col-span-2">
          <label className="figma-form-label">Observações</label>
          <textarea
            placeholder="Informações adicionais..."
            value={form.observations || ""}
            onChange={(e) => set("observations", e.target.value)}
            className="figma-form-textarea bg-surface-subtle rounded-[14px] border-0 focus:bg-surface-elevated !min-h-[76px] normal-case placeholder:normal-case"
          />
        </div>
      </div>

      {/* Salvar */}
      <button
        type="button"
        onClick={() => {
          const serviceVal = form.service?.trim() || "A DEFINIR";
          const formattedService = /^\d+$/.test(serviceVal) ? `${serviceVal}º DIA` : serviceVal;
          onSave({
            ...form,
            client: form.client?.trimEnd() || "---",
            service: formattedService,
          });
        }}
        className="w-full h-[44px] mt-1 rounded-full bg-tint text-on-tint hover:opacity-90 text-[14px] leading-[20px] font-medium active:scale-[0.97] transition-all duration-150 border-0 cursor-pointer"
      >
        Salvar agendamento
      </button>
    </div>
  );
});
