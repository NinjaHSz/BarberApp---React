"use client";

import { useClients, useProcedures } from "@/hooks/use-data";
import { supabase } from "@/lib/supabase";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { 
  Plus, 
  Trash2, 
  ChevronLeft, 
  ChevronRight,
  Edit,
  Copy,
  Check,
  Sun,
  CloudSun,
  RotateCcw,
  List,
  ExternalLink,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { cn, MONTH_OPTIONS } from "@/lib/utils";
import React, { useState, useMemo, useCallback, memo, useDeferredValue, useEffect, useRef } from "react";
import {
  format,
  isToday,
  addDays,
  subDays,
  startOfMonth,
  endOfMonth,
  eachDayOfInterval,
  parse,
} from "date-fns";
import { ptBR } from "date-fns/locale";
import { PremiumSelector } from "@/components/shared/premium-selector";
import { InlineInput } from "@/components/shared/inline-input";
import { InlineAutocomplete } from "@/components/shared/inline-autocomplete";
import { Modal } from "@/components/shared/modal";
import { type Suggestion } from "@/components/shared/autocomplete-input";
import { PaymentSelector } from "@/components/shared/payment-selector";
import { TimeSelector } from "@/components/shared/time-selector";
import { ExpandableSearch } from "@/components/shared/expandable-search";
import Link from "next/link";
import { AppointmentForm } from "./AppointmentForm";
import { WaitlistPanel } from "@/components/shared/waitlist-panel";
import { WhatsAppIcon } from "@/components/shared/whatsapp-icon";
import { useAgenda } from "@/lib/contexts/agenda-context";

// --- Types ---
interface Appointment {
  id: string;
  date: string;
  time: string;
  client: string;
  service: string;
  observations?: string;
  value: number;
  paymentMethod: string;
  isEmpty?: boolean;
  barberId?: number;
  whatsappSent?: boolean;
}

const PERIOD_OPTIONS = [
  { value: "manha", label: "Manhã", icon: Sun },
  { value: "tarde", label: "Tarde", icon: CloudSun },
  { value: "todos", label: "Todos", icon: List },
];

function capitalize(str: string) {
  return str.charAt(0).toUpperCase() + str.slice(1);
}

function AgendaSkeleton() {
  return (
    <>
      {Array.from({ length: 8 }).map((_, i) => (
        <tr key={i} className="animate-pulse" aria-label={i === 0 ? "Carregando agendamentos" : undefined}>
          <td className={cn("sticky left-0 z-10 bg-surface px-3 h-[44px]", i === 7 && "rounded-bl-[20px]")}>
            <div className="h-4 w-11 rounded-[6px] bg-surface-subtle" />
          </td>
          <td className="bg-surface px-3 h-[44px]">
            <div className="h-4 w-36 rounded-[6px] bg-surface-subtle" />
          </td>
          <td className="bg-surface px-3 h-[44px]">
            <div className="h-4 w-28 rounded-[6px] bg-surface-subtle" />
          </td>
          <td className="bg-surface px-3 h-[44px]">
            <div className="h-3.5 w-24 rounded-[6px] bg-surface-subtle" />
          </td>
          <td className="bg-surface px-3 h-[44px]">
            <div className="h-4 w-16 rounded-[6px] bg-surface-subtle" />
          </td>
          <td className="bg-surface px-3 h-[44px]">
            <div className="h-6 w-20 rounded-[10px] bg-surface-subtle" />
          </td>
          <td className={cn("bg-surface px-3 h-[44px] text-right", i === 7 && "rounded-br-[20px]")}>
            <div className="inline-flex justify-end gap-1.5">
              <div className="h-8 w-8 rounded-[10px] bg-surface-subtle" />
              <div className="h-8 w-8 rounded-[10px] bg-surface-subtle" />
            </div>
          </td>
        </tr>
      ))}
    </>
  );
}

// --- Helpers ---
const copyToClipboard = async (text: string): Promise<boolean> => {
  if (navigator.clipboard) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (e) {
      console.warn("navigator.clipboard failed, trying fallback", e);
    }
  }

  const textArea = document.createElement("textarea");
  textArea.value = text;
  textArea.style.top = "0";
  textArea.style.left = "0";
  textArea.style.position = "fixed";
  textArea.style.opacity = "0";
  document.body.appendChild(textArea);
  textArea.focus();
  textArea.select();
  try {
    const successful = document.execCommand("copy");
    document.body.removeChild(textArea);
    return successful;
  } catch (err) {
    console.error("Fallback copy failed", err);
    document.body.removeChild(textArea);
    return false;
  }
};

// --- Components ---

const RecordRow = memo(function RecordRowComponent({ 
  record, 
  onUpdate, 
  onCancel, 
  onAdd,
  onEdit,
  onSendWhatsApp,
  clientSuggestions,
  serviceSuggestions,
  clients,
  procedures,
  isLastRow = false,
}: { 
  record: Appointment; 
  onUpdate: (id: string, updates: Partial<Appointment>) => void; 
  onCancel: (record: Appointment) => void;
  onAdd: (time: string, date: string) => void;
  onEdit: (record: Appointment) => void;
  onSendWhatsApp: (record: any) => void | Promise<void>;
  clientSuggestions: Suggestion<string>[];
  serviceSuggestions: Suggestion<string>[];
  clients: any[];
  procedures: any[];
  isLastRow?: boolean;
}) {
  const isEmpty = record.isEmpty;
  const isBreak = record.client === "PAUSA";
  const handleWhatsAppClick = () => {
    onSendWhatsApp(record);
  };

  const clientObj = useMemo(() => {
    if (isEmpty || isBreak) return null;
    return (clients || []).find((c) => c.nome?.toLowerCase() === record.client?.toLowerCase());
  }, [clients, record.client, isEmpty, isBreak]);
  const hasPhone = !!clientObj?.telefone;

  const handleClientSave = async (clientName: string) => {
    const cleanName = (clientName || "").trimEnd();
    if (cleanName.toUpperCase() === "PAUSA") {
      onUpdate(record.id, {
        client: "PAUSA",
        service: "RESERVADO",
        value: 0,
        paymentMethod: "CORTESIA",
        observations: "Horário reservado/pausa"
      });
      return;
    }
    const updates: Partial<Appointment> = { client: cleanName || "---" };
    const match = clients.find(
      (c) => c.nome?.toLowerCase() === cleanName?.toLowerCase()
    );
    if (match?.plano && match.plano !== "Nenhum" && match.plano !== "Pausado") {
      const today = record.date || format(new Date(), "yyyy-MM-dd");
      const renewDate = match.plano_pagamento;
      const isRenewalDay = renewDate === today;
      // 1. Find the latest "RENOVAÇÃO" date
      const { data: latestRenov } = await supabase
        .from("agendamentos")
        .select("data")
        .ilike("cliente", match.nome)
        .ilike("procedimento", "%renova%")
        .order("data", { ascending: false })
        .limit(1);

      const dbRenovDate = latestRenov?.[0]?.data;
      const manualResetDate = match.plano_pagamento;

      // The cycle starts at the LATEST of the last physical renovation or the manual reset date
      let startDate = dbRenovDate;
      if (!startDate || (manualResetDate && manualResetDate > startDate)) {
        startDate = manualResetDate;
      }

      // 2. Count usage since that dynamic start
      let qUsage = supabase
        .from("agendamentos")
        .select("data, procedimento")
        .ilike("cliente", match.nome)
        .neq("cliente", "PAUSA"); 
      
      if (startDate) {
        qUsage = qUsage.gte("data", startDate);
      }
      // Count only days STRICTLY BEFORE the date being scheduled
      qUsage = qUsage.lt("data", today);
      
      const { data: usageData } = await qUsage;
      
      const filteredUsage = (usageData || []).filter(u => {
        const proc = (u.procedimento || "").toUpperCase().trim();
        if (proc === "RENOVAÇÃO 1º DIA") return true;
        return /^(\d+)º\s*DIA$/.test(proc);
      });

      const usedSoFar = filteredUsage.length;
      const limite = match.limite_cortes || 0;
      
      const nextDay = usedSoFar + 1;
      const isRenew = isRenewalDay || (limite > 0 && usedSoFar >= limite) || nextDay === 1;
      updates.service = isRenew ? "RENOVAÇÃO 1º DIA" : `${nextDay}º DIA`;
      updates.paymentMethod = isRenew ? "PIX" : "PLANO";
      if (isRenew && match.valor_plano) updates.value = match.valor_plano;
    } else if (match?.preset) {
      if (match.preset.service) updates.service = match.preset.service;
      if (match.preset.value) updates.value = parseFloat(match.preset.value) || 0;
      if (match.preset.payment) updates.paymentMethod = match.preset.payment;
    }
    onUpdate(record.id, updates);
  };

  const isUnregistered = !isEmpty && !isBreak && !clientObj;
  const formattedTime = record.time.substring(0, 5);
  const cellBg = isBreak ? "bg-table-header" : "bg-table-body";

  return (
    <tr className="group">
      {/* Horário */}
      <td
        className={cn(
          "excel-cell sticky left-0 z-10 h-[44px] tabular-nums",
          cellBg,
          isLastRow && "!rounded-bl-[20px]"
        )}
      >
        <TimeSelector
          value={formattedTime}
          onChange={(val) => {
            if (val && val !== formattedTime) {
              onUpdate(record.id, { time: val });
            }
          }}
          flat
          isMuted={isEmpty}
          align="center"
          className="font-bold"
          ariaLabel={`Horário do agendamento de ${isEmpty ? "horário livre" : record.client}`}
        />
      </td>

      {/* Cliente */}
      <td className={cn("excel-cell h-[44px] relative focus-within:z-30", cellBg)}>
        <div className="flex items-center h-full min-w-0">
          {isUnregistered && (
            <span
              className="pl-3 flex items-center shrink-0"
              title="Cliente não cadastrado"
              aria-hidden="true"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-status-warning" />
            </span>
          )}
          <div className="flex-1 min-w-0 h-full">
            <InlineAutocomplete
              value={isEmpty ? "" : isBreak ? "PAUSA" : record.client}
              placeholder="---"
              suggestions={isBreak ? [] : clientSuggestions}
              onSave={handleClientSave}
              flat
              className={cn(
                "text-[14px] leading-[20px] truncate uppercase",
                isUnregistered && "pl-2",
                isBreak
                  ? "text-label-secondary font-bold"
                  : isEmpty
                  ? "text-label-tertiary font-normal"
                  : "text-label font-bold"
              )}
            />
          </div>
          {!isEmpty && !isBreak && (
            <div className="pr-1.5 flex items-center shrink-0">
              {isUnregistered ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onUpdate(record.id, { client: record.client });
                  }}
                  aria-label={`Cadastrar ${record.client}`}
                  className="w-7 h-7 rounded-[10px] text-label-tertiary hover:text-label hover:bg-surface-elevated active:scale-[0.97] transition-all duration-150 flex items-center justify-center shrink-0 border-0 cursor-pointer"
                  title={`Cadastrar ${record.client}`}
                >
                  <Plus size={13} strokeWidth={2} />
                </button>
              ) : (
                <Link
                  href={`/clientes/${clientObj.id}`}
                  aria-label={`Ver perfil de ${record.client}`}
                  className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100 w-7 h-7 rounded-[10px] text-label-tertiary hover:text-label hover:bg-surface-elevated transition-all duration-150 flex items-center justify-center shrink-0"
                  title={`Ver perfil de ${record.client}`}
                >
                  <ExternalLink size={13} strokeWidth={1.75} />
                </Link>
              )}
            </div>
          )}
        </div>
      </td>

      {/* Procedimento */}
      <td className={cn("excel-cell h-[44px] relative focus-within:z-30", cellBg)}>
        <InlineAutocomplete
          value={isEmpty ? "" : isBreak ? "RESERVADO" : record.service}
          placeholder="---"
          suggestions={isBreak ? [] : serviceSuggestions}
          flat
          onSave={(val, item) => {
            const trimmed = val?.trim() || "";
            const formattedVal = /^\d+$/.test(trimmed) ? `${trimmed}º DIA` : val;
            const updates: Partial<Appointment> = { service: formattedVal || "A DEFINIR" };
            const match = procedures.find(
              (p) => p.nome?.toLowerCase().trim() === formattedVal?.toLowerCase().trim()
            );
            if (match) {
              updates.value = match.preco ?? 0;
            } else if (item?.subLabel) {
              const raw = item.subLabel.replace("R$ ", "").replace(/\./g, "").replace(",", ".");
              const price = parseFloat(raw);
              if (!isNaN(price)) updates.value = price;
            }
            onUpdate(record.id, updates);
          }}
          className={cn(
            "text-[14px] leading-[20px] font-medium truncate uppercase",
            isBreak
              ? "text-label-tertiary"
              : isEmpty
              ? "text-label-tertiary"
              : record.service?.toUpperCase() === "A DEFINIR"
              ? "text-status-danger font-medium"
              : "text-label-secondary"
          )}
        />
      </td>

      {/* Observações */}
      <td className={cn("excel-cell h-[44px] relative", cellBg)}>
        <InlineInput
          value={isEmpty || isBreak ? "" : record.observations || ""}
          placeholder="---"
          onSave={(val) => onUpdate(record.id, { observations: val })}
          flat
          className="truncate text-[14px] leading-[20px] italic text-label-secondary normal-case placeholder:normal-case"
        />
      </td>

      {/* Valor */}
      <td className={cn("excel-cell h-[44px] relative", cellBg)}>
        <InlineInput
          type="number"
          allowMath
          prefix={isEmpty || isBreak ? undefined : "R$"}
          value={isEmpty || isBreak ? "" : record.value}
          placeholder="---"
          onSave={(val) => onUpdate(record.id, { value: parseFloat(val) || 0 })}
          flat
          className="text-[14px] leading-[20px] font-bold text-label tabular-nums"
        />
      </td>

      {/* Pagamento */}
      <td className={cn("excel-cell h-[44px] relative focus-within:z-30", cellBg)}>
        {isBreak ? (
          <span className="px-3 text-[13px] font-bold text-label-tertiary flex items-center h-full">---</span>
        ) : (
          <div
            className={cn(
              "relative w-full h-full transition-opacity duration-150",
              isEmpty && "opacity-0 group-hover:opacity-100 focus-within:opacity-100"
            )}
          >
            <PaymentSelector
              value={record.paymentMethod || ""}
              onChange={(val) => onUpdate(record.id, { paymentMethod: val })}
              isCompact
              flat
              className="uppercase"
              buttonClassName="font-bold"
            />
          </div>
        )}
      </td>

      {/* Ações */}
      <td className={cn("px-2 h-[44px] text-right relative", cellBg, isLastRow && "rounded-br-[20px]")}>
        <div className="inline-flex items-center justify-end gap-1">
          {!isEmpty ? (
            <>
              {hasPhone && (
                <button
                  type="button"
                  onClick={handleWhatsAppClick}
                  aria-label={`Enviar lembrete no WhatsApp para ${record.client}`}
                  title={
                    record.whatsappSent
                      ? "Lembrete já enviado — reenviar pelo WhatsApp"
                      : "Enviar lembrete pelo WhatsApp"
                  }
                  className={cn(
                    "relative w-[32px] h-[32px] rounded-[10px] inline-flex items-center justify-center hover:bg-surface-elevated border-0 active:scale-[0.97] transition-all duration-150 shrink-0 cursor-pointer",
                    record.whatsappSent
                      ? "text-status-warning hover:text-status-warning"
                      : "text-status-success hover:text-status-success"
                  )}
                >
                  <WhatsAppIcon className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => onEdit(record)}
                aria-label={`Editar agendamento de ${record.client}`}
                title="Editar agendamento"
                className="w-[32px] h-[32px] rounded-[10px] inline-flex items-center justify-center text-label-secondary hover:text-label hover:bg-surface-elevated border-0 active:scale-[0.97] transition-all duration-150 shrink-0 cursor-pointer"
              >
                <Edit size={15} strokeWidth={1.75} />
              </button>
              <button
                type="button"
                onClick={() => onCancel(record)}
                aria-label={`Cancelar agendamento de ${record.client}`}
                title="Cancelar agendamento"
                className="w-[32px] h-[32px] rounded-[10px] inline-flex items-center justify-center text-label-tertiary hover:text-status-danger hover:bg-surface-elevated border-0 active:scale-[0.97] transition-all duration-150 shrink-0 cursor-pointer"
              >
                <Trash2 size={15} strokeWidth={1.75} />
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => onAdd(record.time, record.date)}
              className="px-3 h-[32px] rounded-[10px] bg-surface-subtle text-[12px] font-medium text-label hover:bg-tint hover:text-on-tint active:scale-[0.97] transition-all duration-150 border-0 shrink-0 cursor-pointer"
            >
              Agendar
            </button>
          )}
        </div>
      </td>
    </tr>
  );
});

const MobileRecordCard = memo(function MobileRecordCardComponent({
  record,
  onUpdate,
  onCancel,
  onAdd,
  onEdit,
  onSendWhatsApp,
  clients,
}: {
  record: Appointment;
  onUpdate: (id: string, updates: Partial<Appointment>) => void;
  onCancel: (record: Appointment) => void;
  onAdd: (time: string, date: string) => void;
  onEdit: (record: Appointment) => void;
  onSendWhatsApp: (record: any) => void | Promise<void>;
  clients: any[];
}) {
  const isEmpty = record.isEmpty;
  const isBreak = record.client === "PAUSA";
  const formattedTime = record.time.substring(0, 5);

  const clientObj = useMemo(() => {
    if (isEmpty || isBreak) return null;
    return (clients || []).find(
      (c) => c.nome?.toLowerCase() === record.client?.toLowerCase()
    );
  }, [clients, record.client, isEmpty, isBreak]);

  const hasPhone = !!clientObj?.telefone;
  const isUnregistered = !isEmpty && !isBreak && !clientObj;

  if (isEmpty) {
    return (
      <article className="bg-table-body rounded-[14px] px-3.5 h-[48px] flex items-center justify-between gap-2">
        <div className="flex items-center gap-3 min-w-0">
          <span className="text-[13px] font-bold text-label-tertiary tabular-nums shrink-0">
            {formattedTime}
          </span>
          <span className="text-[13px] text-label-tertiary">---</span>
        </div>
        <button
          type="button"
          onClick={() => onAdd(record.time, record.date)}
          className="h-[34px] px-3.5 rounded-full bg-surface-subtle hover:bg-tint hover:text-on-tint text-[12px] font-bold text-label active:scale-[0.97] transition-all duration-150 border-0 shrink-0 cursor-pointer"
        >
          Agendar
        </button>
      </article>
    );
  }

  if (isBreak) {
    return (
      <article className="bg-table-header rounded-[14px] px-3.5 py-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-3 min-w-0">
          <span className="text-[13px] font-bold text-label-tertiary tabular-nums shrink-0">
            {formattedTime}
          </span>
          <span className="text-[14px] font-bold text-label-secondary uppercase truncate">
            PAUSA
          </span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => onEdit(record)}
            aria-label={`Editar pausa das ${formattedTime}`}
            className="w-[36px] h-[36px] rounded-[10px] bg-surface-subtle hover:bg-surface-elevated text-label-secondary hover:text-label inline-flex items-center justify-center border-0 active:scale-[0.97] transition-colors duration-150 cursor-pointer"
          >
            <Edit size={15} strokeWidth={1.75} />
          </button>
          <button
            type="button"
            onClick={() => onCancel(record)}
            aria-label={`Cancelar pausa das ${formattedTime}`}
            className="w-[36px] h-[36px] rounded-[10px] bg-surface-subtle hover:bg-surface-elevated text-label-tertiary hover:text-status-danger inline-flex items-center justify-center border-0 active:scale-[0.97] transition-colors duration-150 cursor-pointer"
          >
            <Trash2 size={15} strokeWidth={1.75} />
          </button>
        </div>
      </article>
    );
  }

  const formattedValue = Number(record.value || 0).toFixed(2).replace(".", ",");
  const isServiceUndefined = record.service?.toUpperCase() === "A DEFINIR";

  return (
    <article className="bg-table-body rounded-[16px] p-3.5 flex flex-col gap-2.5">
      <div className="flex items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <span className="px-2.5 h-[28px] rounded-[8px] bg-table-header text-[13px] font-bold tabular-nums text-label inline-flex items-center shrink-0">
            {formattedTime}
          </span>

          {clientObj ? (
            <Link
              href={`/clientes/${clientObj.id}`}
              className="text-[15px] font-bold text-label truncate uppercase hover:opacity-80 transition-opacity min-w-0"
            >
              {record.client}
            </Link>
          ) : (
            <button
              type="button"
              onClick={() => onUpdate(record.id, { client: record.client })}
              title={`Cadastrar ${record.client}`}
              className="inline-flex items-center gap-1.5 min-w-0 text-left bg-transparent border-0 p-0 cursor-pointer"
            >
              {isUnregistered && (
                <span
                  className="w-1.5 h-1.5 rounded-full bg-status-warning shrink-0"
                  aria-hidden="true"
                />
              )}
              <span className="text-[15px] font-bold text-label truncate uppercase">
                {record.client}
              </span>
            </button>
          )}
        </div>

        <span className="text-[15px] font-bold text-label tabular-nums shrink-0 whitespace-nowrap">
          R$ {formattedValue}
        </span>
      </div>

      <div className="flex flex-col gap-0.5 min-w-0">
        <p
          className={cn(
            "text-[13px] font-medium truncate uppercase",
            isServiceUndefined ? "text-status-danger" : "text-label-secondary"
          )}
        >
          {record.service || "A DEFINIR"}
        </p>
        {record.observations && (
          <p className="text-[12px] italic text-label-tertiary normal-case line-clamp-2">
            {record.observations}
          </p>
        )}
      </div>

      <div className="flex items-center justify-between gap-2 pt-2.5 shadow-[inset_0_1px_0_var(--table-grid)]">
        <PaymentSelector
          value={record.paymentMethod || ""}
          onChange={(val) => onUpdate(record.id, { paymentMethod: val })}
          isCompact
          className="uppercase w-auto min-w-[110px]"
          buttonClassName="font-bold min-h-[34px] h-[34px] px-2.5 rounded-[10px] bg-surface-subtle text-[12px]"
        />

        <div className="flex items-center gap-1.5 shrink-0">
          {hasPhone && (
            <button
              type="button"
              onClick={() => onSendWhatsApp(record)}
              aria-label={`Enviar lembrete no WhatsApp para ${record.client}`}
              title={
                record.whatsappSent
                  ? "Lembrete já enviado — reenviar pelo WhatsApp"
                  : "Enviar lembrete pelo WhatsApp"
              }
              className={cn(
                "w-[36px] h-[36px] rounded-[10px] bg-surface-subtle hover:bg-surface-elevated inline-flex items-center justify-center border-0 active:scale-[0.97] transition-all duration-150 shrink-0 cursor-pointer",
                record.whatsappSent
                  ? "text-status-warning hover:text-status-warning"
                  : "text-status-success hover:text-status-success"
              )}
            >
              <WhatsAppIcon className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => onEdit(record)}
            aria-label={`Editar agendamento de ${record.client}`}
            title="Editar agendamento"
            className="w-[36px] h-[36px] rounded-[10px] bg-surface-subtle hover:bg-surface-elevated inline-flex items-center justify-center text-label-secondary hover:text-label border-0 active:scale-[0.97] transition-all duration-150 shrink-0 cursor-pointer"
          >
            <Edit size={15} strokeWidth={1.75} />
          </button>
          <button
            type="button"
            onClick={() => onCancel(record)}
            aria-label={`Cancelar agendamento de ${record.client}`}
            title="Cancelar agendamento"
            className="w-[36px] h-[36px] rounded-[10px] bg-surface-subtle hover:bg-surface-elevated inline-flex items-center justify-center text-label-tertiary hover:text-status-danger border-0 active:scale-[0.97] transition-all duration-150 shrink-0 cursor-pointer"
          >
            <Trash2 size={15} strokeWidth={1.75} />
          </button>
        </div>
      </div>
    </article>
  );
});

// --- Main Page ---

export default function AgendaPage() {
  const { selectedDate: currentDate, setSelectedDate: setCurrentDate } = useAgenda();
  const [searchTerm, setSearchTerm] = useState("");
  const deferredSearchTerm = useDeferredValue(searchTerm);
  const [copied, setCopied] = useState(false);
  const [copiedSlots, setCopiedSlots] = useState<string[]>([]);
  const [periodFilterName, setPeriodFilterName] = useState("");
  const [showCopyMenu, setShowCopyMenu] = useState(false);
  const copyMenuRef = useRef<HTMLDivElement>(null);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<Partial<Appointment> | null>(null);
  const [isCancelModalOpen, setIsCancelModalOpen] = useState(false);
  const [recordToCancel, setRecordToCancel] = useState<Appointment | null>(null);

  // State for automatic client registration confirmation popup
  const [pendingRegistration, setPendingRegistration] = useState<{
    clientName: string;
    onConfirm: () => void;
    onCancelAction: () => void;
  } | null>(null);

  const registerClientMutation = useMutation({
    mutationFn: async (name: string) => {
      const { error } = await supabase.from("clientes").insert([{ 
        nome: name.trimEnd(),
        telefone: "",
        plano: "Nenhum",
        valor_plano: 0,
        limite_cortes: 0,
        observacoes_cliente: ""
      }]);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["clients"] });
    }
  });

  const queryClient = useQueryClient();
  const selectedDateStr = format(currentDate, "yyyy-MM-dd");

  const { data: clients } = useClients();
  const { data: procedures } = useProcedures();

  const { data: records = [], isLoading } = useQuery({
    queryKey: ["records", selectedDateStr],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("agendamentos_lucas")
        .select("*")
        .eq("data", selectedDateStr)
        .order("horario", { ascending: true });
      if (error) throw error;
      return (data || []).map((r: any) => ({
        id: String(r.id), 
        date: r.data, 
        time: r.horario, 
        client: r.cliente,
        service: r.procedimento || "A DEFINIR", 
        observations: r.observacoes,
        value: Number(r.valor) || 0, 
        paymentMethod: r.forma_pagamento || "PIX",
        barberId: 1,
        whatsappSent: r.whatsapp_enviado || false
      } as Appointment));
    },
    staleTime: 1000 * 60 * 2,
  });

  const filteredRecords = records;

  const clientSuggestions: Suggestion<string>[] = useMemo(() => 
    clients?.map(c => ({ id: c.id, label: c.nome, value: c.nome })) || [], [clients]
  );
  
  const serviceSuggestions: Suggestion<string>[] = useMemo(() => 
    procedures?.map(p => ({ 
      id: String(p.id), 
      label: p.nome, 
      value: p.nome, 
      subLabel: (p.preco !== undefined && p.preco !== null) 
        ? `R$ ${p.preco.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}` 
        : undefined 
    })) || [], [procedures]
  );

  const updateMutation = useMutation({
    mutationFn: async ({ id: rawId, updates, dateStr }: { id: string, updates: Partial<Appointment>, dateStr: string, barberId?: string | number | null }) => {
      const id = String(rawId);
      const dbUpdates: any = {};
      if (updates.client !== undefined) {
        dbUpdates.cliente = typeof updates.client === "string" ? updates.client.trimEnd() : updates.client;
      }
      if (updates.service !== undefined) {
        const trimmed = String(updates.service).trim();
        dbUpdates.procedimento = /^\d+$/.test(trimmed) ? `${trimmed}º DIA` : updates.service;
      }
      if (updates.value !== undefined) dbUpdates.valor = updates.value;
      if (updates.observations !== undefined) dbUpdates.observacoes = updates.observations;
      if (updates.paymentMethod !== undefined) dbUpdates.forma_pagamento = updates.paymentMethod;
      if (updates.time !== undefined) dbUpdates.horario = updates.time;
      if (updates.date !== undefined) dbUpdates.data = updates.date;
      if (updates.whatsappSent !== undefined) dbUpdates.whatsapp_enviado = updates.whatsappSent;

      if (id.startsWith('empty-')) {
        const cleanInsertName = typeof updates.client === "string" ? updates.client.trimEnd() : (updates.client || "---");
        const serviceVal = String(updates.service || "A DEFINIR").trim();
        const formattedService = /^\d+$/.test(serviceVal) ? `${serviceVal}º DIA` : (updates.service || "A DEFINIR");
        const { data, error } = await supabase.from("agendamentos_lucas").insert({
          cliente: cleanInsertName,
          procedimento: formattedService,
          valor: updates.value || 0,
          forma_pagamento: updates.paymentMethod || "PIX",
          observacoes: updates.observations || "",
          data: updates.date || dateStr,
          horario: updates.time || id.replace('empty-', ''),
          barbeiro_id: 1,
          barbeiro: "Lucas"
        }).select().single();
        if (error) throw error;
        return data; // Retorna o registro criado com o ID real
      } else {
        const queryId = /^\d+$/.test(id) ? parseInt(id, 10) : id;
        const { error } = await supabase.from("agendamentos_lucas").update(dbUpdates).eq('id', queryId);
        if (error) throw error;
        return null;
      }
    },
    onSuccess: (_data, variables) => {
      queryClient.refetchQueries({ queryKey: ["records", variables.dateStr] });
    },
    onError: (error) => {
      console.error('[AGENDA] updateMutation ERRO:', error);
    }
  });

  const cancelMutation = useMutation({
    mutationFn: async ({ id: rawId }: { id: string, barberId?: string | number | null }) => {
      const id = String(rawId);
      const { error } = await supabase.from("agendamentos_lucas").delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      console.log('[AGENDA] cancelMutation onSuccess, refetching all records');
      queryClient.refetchQueries({ queryKey: ["records"] });
    },
    onError: (error) => {
      console.error('[AGENDA] cancelMutation ERRO:', error);
    }
  });
  const handleUpdate = useCallback((id: string, updates: Partial<Appointment>) => {

    const proceedUpdate = (shouldRegister: boolean) => {
      const finalUpdates = { ...updates };
      
      const runMutate = () => {
        updateMutation.mutate({ id, updates: finalUpdates, dateStr: selectedDateStr });
        setPendingRegistration(null);
      };

      if (shouldRegister && updates.client) {
        registerClientMutation.mutate(updates.client, {
          onSuccess: () => {
            runMutate();
          }
        });
      } else {
        runMutate();
      }
    };

    const cleanClientName = updates.client?.trimEnd();
    if (cleanClientName && cleanClientName !== "---" && cleanClientName.toUpperCase() !== "PAUSA") {
      const exists = clients?.some((c: any) => c.nome?.toLowerCase() === cleanClientName.toLowerCase());
      if (!exists) {
        setPendingRegistration({
          clientName: cleanClientName,
          onConfirm: () => proceedUpdate(true),
          onCancelAction: () => proceedUpdate(false)
        });
        return;
      }
    }

    proceedUpdate(false);
  }, [updateMutation, selectedDateStr, clients]);

  const handleCancel = useCallback((record: Appointment) => {
    setRecordToCancel(record);
    setIsCancelModalOpen(true);
  }, []);

  const handleSendWhatsApp = useCallback(async (record: Appointment) => {
    try {
      let dateFormatted = record.date;
      let dateLabel = "";
      try {
        const appointmentDate = parse(record.date, "yyyy-MM-dd", new Date());
        dateFormatted = format(appointmentDate, "dd/MM/yyyy");

        const today = new Date();
        const tomorrow = new Date();
        tomorrow.setDate(today.getDate() + 1);

        const appointmentDateStr = format(appointmentDate, "yyyy-MM-dd");
        const todayStr = format(today, "yyyy-MM-dd");
        const tomorrowStr = format(tomorrow, "yyyy-MM-dd");

        if (appointmentDateStr === todayStr) {
          dateLabel = "Hoje";
        } else if (appointmentDateStr === tomorrowStr) {
          dateLabel = "Amanhã";
        } else {
          dateLabel = `dia ${format(appointmentDate, "dd/MM")}`;
        }
      } catch (e) {
        console.error(e);
        dateLabel = `dia ${dateFormatted}`;
      }

      const messageText = `Passando para lembrar do seu agendamento aqui em Lucas do Corte Barbearia. Podemos confirmar? ${dateLabel} às ${record.time.substring(0, 5)}`;

      const clientObj = (clients || []).find(
        (c: any) => c.nome?.toLowerCase() === record.client?.toLowerCase()
      );
      const phone = clientObj?.telefone;

      if (phone) {
        let cleanPhone = phone.replace(/\D/g, "");
        if (cleanPhone.length > 0 && !cleanPhone.startsWith("55")) {
          cleanPhone = "55" + cleanPhone;
        }
        window.open(`https://wa.me/${cleanPhone}?text=${encodeURIComponent(messageText)}`, "_blank");
        setPeriodFilterName("Lembrete no WhatsApp");
      } else {
        const success = await copyToClipboard(messageText);
        if (!success) {
          throw new Error("Copy failed");
        }
        setPeriodFilterName("Lembrete Copiado");
      }

      setCopiedSlots([`${record.time.substring(0, 5)} — ${record.client.toUpperCase()}`]);
      setCopied(true);
      
      updateMutation.mutate({
        id: record.id,
        updates: { whatsappSent: true },
        dateStr: selectedDateStr
      });
    } catch (error) {
      console.error(error);
      setPeriodFilterName("Erro no Lembrete");
      setCopiedSlots(["Falha ao processar ação"]);
      setCopied(true);
    }

    setTimeout(() => {
      setCopied(false);
      setCopiedSlots([]);
      setPeriodFilterName("");
    }, 3000);
  }, [selectedDateStr, updateMutation, clients]);

  const confirmCancel = () => {
    if (recordToCancel) {
      cancelMutation.mutate({ id: recordToCancel.id });
      setIsCancelModalOpen(false);
      
      // Notificação de Sucesso (Compacta)
      setPeriodFilterName("Cancelado com Sucesso");
      setCopiedSlots([`${recordToCancel.time.substring(0, 5)} — ${recordToCancel.client.toUpperCase()}`]);
      setCopied(true);
      
      // Resetar após 3s (tempo da barra de progresso)
      setTimeout(() => {
        setCopied(false);
        setCopiedSlots([]);
        setPeriodFilterName("");
      }, 3000);
      
      setRecordToCancel(null);
    }
  };

  const slots = useMemo(() => {
    if (deferredSearchTerm) {
      return filteredRecords.filter((r: Appointment) =>
        r.client.toLowerCase().includes(deferredSearchTerm.toLowerCase()) ||
        r.service.toLowerCase().includes(deferredSearchTerm.toLowerCase())
      );
    }
    const dayStartMin = 7 * 60 + 20;
    const dayEndMin = 20 * 60 + 40;
    const slotDuration = 40;
    const result: Appointment[] = [];
    const unhandledRecords = [...filteredRecords];
    let currentMin = dayStartMin;

    while (currentMin <= dayEndMin) {
      if (currentMin >= 12 * 60 && currentMin < 13 * 60) { currentMin = 13 * 60; continue; }

      const windowEnd = currentMin + slotDuration;
      let consumed = false;

      // Consume ALL records that fall within this slot's window
      while (unhandledRecords.length > 0) {
        const [h, m] = unhandledRecords[0].time.split(":").map(Number);
        const nextMin = h * 60 + m;
        if (nextMin < windowEnd) {
          result.push(unhandledRecords.shift()!);
          consumed = true;
        } else {
          break;
        }
      }

      // Only emit empty placeholder if no real record filled this window
      if (!consumed) {
        const h = Math.floor(currentMin / 60); const m = currentMin % 60;
        const timeStr = `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
        result.push({ id: `empty-${timeStr}`, time: timeStr, date: selectedDateStr, client: "---", service: "A DEFINIR", value: 0, paymentMethod: "PIX", isEmpty: true, barberId: 1 });
      }

      currentMin += slotDuration;
    }

    // Records outside the schedule window
    unhandledRecords.forEach(r => result.push(r));
    return result.sort((a, b) => a.time.localeCompare(b.time));
  }, [filteredRecords, deferredSearchTerm, selectedDateStr]);

  const handleDayChange = useCallback((delta: number) => setCurrentDate(prev => delta > 0 ? addDays(prev, delta) : subDays(prev, Math.abs(delta))), []);

  // Arrow keys day-by-day navigation
  useEffect(() => {
    const handleArrowKeys = (e: KeyboardEvent) => {
      const activeEl = document.activeElement;
      if (
        activeEl &&
        (activeEl.tagName === "INPUT" ||
          activeEl.tagName === "TEXTAREA" ||
          activeEl.tagName === "SELECT" ||
          activeEl.hasAttribute("contenteditable"))
      ) {
        return;
      }

      if (e.key === "ArrowLeft") {
        handleDayChange(-1);
      } else if (e.key === "ArrowRight") {
        handleDayChange(1);
      }
    };

    window.addEventListener("keydown", handleArrowKeys);
    return () => window.removeEventListener("keydown", handleArrowKeys);
  }, [handleDayChange]);
  const handleDaySelect = useCallback((day: number) => { setCurrentDate(prev => { const d = new Date(prev); d.setDate(day); return d; }); }, []);
  const handleMonthSelect = useCallback((month: number) => { setCurrentDate(prev => { const d = new Date(prev); d.setMonth(month - 1); return d; }); }, []);
  const handleYearSelect = useCallback((year: number) => { setCurrentDate(prev => { const d = new Date(prev); d.setFullYear(year); return d; }); }, []);

  const handleCopySchedule = useCallback((period: string = "todos") => {
    // Filtramos para manter APENAS os horários vazios/disponíveis
    let filtered = slots.filter(s => (s.isEmpty || s.client === "---") && !s.service?.includes("FECHADO") && s.client !== "PAUSA");
    
    if (period === "manha") {
      filtered = filtered.filter(s => parseInt(s.time.split(":")[0]) < 12);
    } else if (period === "tarde") {
      filtered = filtered.filter(s => {
        const h = parseInt(s.time.split(":")[0]);
        const m = parseInt(s.time.split(":")[1]);
        const totalMinutes = h * 60 + m;
        return totalMinutes >= 13 * 60 && totalMinutes <= (20 * 60 + 20);
      });
    }

    if (filtered.length === 0) return;

    const dateFormatted = format(currentDate, "dd/MM/yyyy", { locale: ptBR });
    const periodName = period === "manha" ? "Manhã" : period === "tarde" ? "Tarde" : "Todos";
    let text = `*AGENDA — ${dateFormatted}*\n\n`;
    
    const times: string[] = [];
    filtered.forEach(s => {
      const timeStr = s.time.substring(0, 5);
      times.push(timeStr);
    });

    text += times.join(" ; ");

    navigator.clipboard.writeText(text);
    setPeriodFilterName(periodName);
    setCopiedSlots(times);
    setCopied(true);
    setTimeout(() => {
      setCopied(false);
      setCopiedSlots([]);
      setPeriodFilterName("");
    }, 2500);
  }, [slots, currentDate]);

  const openAddModal = useCallback((time: string, date?: string, clientName?: string) => {
    setEditingRecord({ 
      time, 
      date: date || selectedDateStr, 
      client: clientName || "", 
      service: "", 
      value: 0, 
      paymentMethod: "PIX", 
      observations: "",
      barberId: 1
    }); 
    setIsModalOpen(true); 
  }, [selectedDateStr]);
  const openEditModal = useCallback((record: Appointment) => { setEditingRecord(record); setIsModalOpen(true); }, []);
  const handleSaveModal = useCallback(async (formData: Partial<Appointment>) => {
    if (!formData) return;
    
    const proceedSave = (shouldRegister: boolean) => {
      const finalData = { ...formData };
      
      const saveAppt = () => {
        updateMutation.mutate({ 
          id: finalData.id || `empty-${finalData.time}`, 
          updates: finalData, 
          dateStr: selectedDateStr
        });

        // Notificação de Sucesso
        const timeLabel = (finalData.time || "00:00").substring(0, 5);
        setPeriodFilterName("Agendado com Sucesso");
        setCopiedSlots([`${timeLabel} — ${finalData.client?.toUpperCase() || "CLIENTE"}`]);
        setCopied(true);
        setTimeout(() => {
          setCopied(false);
          setCopiedSlots([]);
          setPeriodFilterName("");
        }, 2800);

        setIsModalOpen(false);
        setEditingRecord(null);
        setPendingRegistration(null);
      };

      if (shouldRegister && finalData.client) {
        registerClientMutation.mutate(finalData.client, {
          onSuccess: () => {
            saveAppt();
          }
        });
      } else {
        saveAppt();
      }
    };

    const cleanClientName = formData.client?.trimEnd();
    if (cleanClientName && cleanClientName !== "---" && cleanClientName.toUpperCase() !== "PAUSA") {
      const exists = clients?.some((c: any) => c.nome?.toLowerCase() === cleanClientName.toLowerCase());
      if (!exists) {
        setPendingRegistration({
          clientName: cleanClientName,
          onConfirm: () => proceedSave(true),
          onCancelAction: () => proceedSave(false)
        });
        return;
      }
    }

    proceedSave(false);
  }, [updateMutation, selectedDateStr, clients]);

  const handleGoToday = useCallback(() => {
    setCurrentDate(new Date());
  }, [setCurrentDate]);

  useEffect(() => {
    if (!showCopyMenu) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (copyMenuRef.current && !copyMenuRef.current.contains(e.target as Node)) {
        setShowCopyMenu(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowCopyMenu(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [showCopyMenu]);

  const freeSlots = useMemo(() => slots.filter((s) => s.isEmpty), [slots]);
  const bookedCount = useMemo(
    () => records.filter((r) => !r.isEmpty && r.client !== "PAUSA").length,
    [records]
  );
  const freeCount = useMemo(
    () => freeSlots.length,
    [freeSlots]
  );

  const dayOptions = useMemo(() => {
    const daysInMonth = eachDayOfInterval({
      start: startOfMonth(currentDate),
      end: endOfMonth(currentDate),
    });
    return daysInMonth.map((d: Date) => {
      const weekday = capitalize(
        format(d, "EEE", { locale: ptBR }).replace(".", "").slice(0, 3)
      );
      return { value: d.getDate(), label: `${weekday}, ${format(d, "dd")}` };
    });
  }, [currentDate]);

  const yearOptions = useMemo(() => {
    const startYear = 2024;
    const endYear = new Date().getFullYear() + 2;
    const options = [];
    for (let y = startYear; y <= endYear; y++) {
      options.push({ value: y, label: String(y) });
    }
    return options;
  }, []);

  const todayActive = isToday(currentDate);
  const formattedFullDate = capitalize(
    format(currentDate, "EEEE, d 'de' MMMM", { locale: ptBR })
  );

  return (
    <div className="w-full px-4 sm:px-6 pt-6 md:pt-8 space-y-6">
      {/* Header & Unified Controls */}
      <header className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
        <div className="flex flex-col gap-1 shrink-0">
          <h1 className="text-[28px] leading-[34px] font-semibold tracking-[-0.02em] text-label">
            Agenda
          </h1>
          <p className="text-[14px] leading-[20px] font-medium text-label-secondary tabular-nums">
            {formattedFullDate}
            {!isLoading && (
              <>
                {" · "}
                {bookedCount} {bookedCount === 1 ? "agendado" : "agendados"}
                {!deferredSearchTerm && (
                  <>
                    {" · "}
                    {freeCount} {freeCount === 1 ? "livre" : "livres"}
                  </>
                )}
              </>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 flex-1 xl:justify-end">
          <ExpandableSearch
            value={searchTerm}
            onChange={setSearchTerm}
            placeholder="Buscar cliente ou serviço..."
            ariaLabel="Pesquisar cliente ou serviço"
          />

          <div className="relative" ref={copyMenuRef}>
            <button
              type="button"
              onClick={() => setShowCopyMenu(!showCopyMenu)}
              aria-expanded={showCopyMenu}
              aria-haspopup="menu"
              aria-label="Copiar horários livres"
              title="Copiar horários livres"
              className={cn(
                "w-[44px] h-[44px] md:w-[40px] md:h-[40px] rounded-[14px] text-label transition-all duration-150 active:scale-[0.97] border-0 flex items-center justify-center cursor-pointer",
                copied || showCopyMenu
                  ? "bg-surface-elevated"
                  : "bg-surface-subtle hover:bg-surface-elevated"
              )}
            >
              {copied ? (
                <Check size={16} strokeWidth={1.75} />
              ) : (
                <Copy size={16} strokeWidth={1.75} />
              )}
            </button>

            {showCopyMenu && (
              <div
                role="menu"
                className="liquid-glass absolute left-0 sm:left-auto sm:right-0 top-full mt-2 w-[220px] rounded-[14px] p-2 border-0 z-[120] flex flex-col gap-1"
              >
                <p className="px-2 py-1 text-[12px] leading-[16px] font-medium text-label-secondary">
                  Horários disponíveis
                </p>
                {PERIOD_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setShowCopyMenu(false);
                      handleCopySchedule(opt.value);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 h-[40px] rounded-[10px] text-[14px] font-medium text-label-secondary hover:bg-surface-elevated hover:text-label active:scale-[0.97] transition-all duration-150 text-left border-0 cursor-pointer"
                  >
                    <opt.icon size={15} strokeWidth={1.75} className="text-label-tertiary" />
                    <span>{opt.label}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="liquid-glass w-fit max-w-full rounded-full p-1 flex items-center gap-0.5 sm:gap-1 h-[44px] md:h-[40px]">
            <button
              type="button"
              onClick={() => handleDayChange(-1)}
              aria-label="Dia anterior"
              className="w-[34px] h-[34px] md:w-[32px] md:h-[32px] rounded-full flex items-center justify-center text-label-secondary hover:text-label hover:bg-surface-elevated active:scale-[0.97] transition-all duration-150 border-0 cursor-pointer shrink-0"
            >
              <ChevronLeft size={18} strokeWidth={1.75} />
            </button>
            <PremiumSelector
              value={currentDate.getDate()}
              options={dayOptions}
              onSelect={handleDaySelect}
              ariaLabel="Selecionar dia"
              className="min-w-[76px] sm:min-w-[92px] h-[34px] md:h-[32px] min-h-0 rounded-full hover:bg-surface-elevated"
            />
            <button
              type="button"
              onClick={() => handleDayChange(1)}
              aria-label="Próximo dia"
              className="w-[34px] h-[34px] md:w-[32px] md:h-[32px] rounded-full flex items-center justify-center text-label-secondary hover:text-label hover:bg-surface-elevated active:scale-[0.97] transition-all duration-150 border-0 cursor-pointer shrink-0"
            >
              <ChevronRight size={18} strokeWidth={1.75} />
            </button>
            <PremiumSelector
              value={currentDate.getMonth() + 1}
              options={MONTH_OPTIONS}
              onSelect={handleMonthSelect}
              ariaLabel="Selecionar mês"
              className="min-w-[58px] sm:min-w-[68px] h-[34px] md:h-[32px] min-h-0 rounded-full hover:bg-surface-elevated"
            />
            <PremiumSelector
              value={currentDate.getFullYear()}
              options={yearOptions}
              onSelect={handleYearSelect}
              ariaLabel="Selecionar ano"
              className="min-w-[64px] sm:min-w-[74px] h-[34px] md:h-[32px] min-h-0 rounded-full hover:bg-surface-elevated"
            />
          </div>

          {!todayActive && (
            <button
              type="button"
              onClick={handleGoToday}
              className="liquid-glass h-[44px] md:h-[40px] px-4 rounded-full inline-flex items-center gap-1.5 text-[13px] font-medium text-label-secondary hover:text-label hover:bg-surface-elevated active:scale-[0.97] transition-all duration-150 border-0 cursor-pointer"
            >
              <RotateCcw size={13} strokeWidth={1.75} />
              Hoje
            </button>
          )}

          <button
            type="button"
            onClick={() => openAddModal("08:00")}
            aria-label="Novo agendamento"
            title="Novo agendamento"
            className="inline-flex items-center justify-center w-[44px] h-[44px] md:w-[40px] md:h-[40px] rounded-full bg-tint text-on-tint border-0 outline-none focus-visible:ring-2 focus-visible:ring-tint/40 transition-transform duration-150 hover:opacity-90 active:scale-[0.97] shrink-0 cursor-pointer"
          >
            <Plus size={20} strokeWidth={2} />
          </button>
        </div>
      </header>

      {/* Feedback Toast */}
      <AnimatePresence>
        {copied && (
          <motion.div
            role="status"
            aria-live="polite"
            initial={{ opacity: 0, y: 24, x: "-50%" }}
            animate={{ opacity: 1, y: 0, x: "-50%" }}
            exit={{ opacity: 0, y: 24, x: "-50%" }}
            transition={{ duration: 0.18, ease: [0.2, 0, 0, 1] }}
            className="liquid-glass fixed bottom-[84px] left-1/2 rounded-[20px] p-4 border-0 z-[999] min-w-[280px] max-w-[90vw] overflow-hidden"
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-[14px] bg-tint text-on-tint flex items-center justify-center shrink-0">
                <Check size={18} strokeWidth={2.25} />
              </div>
              <div className="min-w-0">
                <p className="text-[14px] font-semibold text-label leading-tight">
                  {periodFilterName}
                </p>
                {copiedSlots.length > 0 && (
                  <p className="text-[12px] text-label-secondary mt-0.5 tabular-nums truncate">
                    {copiedSlots.join(" · ")}
                  </p>
                )}
              </div>
            </div>
            <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-surface-elevated">
              <motion.div
                initial={{ width: "100%" }}
                animate={{ width: "0%" }}
                transition={{ duration: 3, ease: "linear" }}
                className="h-full bg-tint"
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Excel-style borderless schedule table */}
      <section aria-label="Grade da agenda" className="bg-system-bg rounded-[20px] p-0">
        <div className="md:hidden flex flex-col gap-2">
          {isLoading ? (
            [0, 1, 2, 3, 4, 5].map((i) => (
              <div
                key={i}
                className="h-[64px] rounded-[16px] bg-table-body animate-pulse"
              />
            ))
          ) : slots.length === 0 ? (
            <div className="bg-table-body rounded-[20px] px-6 py-12 text-center">
              <p className="text-[14px] font-medium text-label">
                Nenhum agendamento encontrado
              </p>
              <p className="text-[13px] text-label-secondary mt-1">
                {deferredSearchTerm
                  ? "Tente buscar por outro cliente ou procedimento."
                  : "Clique no botão + para criar um novo agendamento."}
              </p>
            </div>
          ) : (
            slots.map((record) => (
              <MobileRecordCard
                key={record.id}
                record={record}
                onUpdate={handleUpdate}
                onCancel={handleCancel}
                onAdd={openAddModal}
                onEdit={openEditModal}
                onSendWhatsApp={handleSendWhatsApp}
                clients={clients || []}
              />
            ))
          )}
        </div>

        <div className="hidden md:block overflow-x-auto lg:overflow-visible">
          <table className="w-full border-collapse border-spacing-0 min-w-[820px]">
            <thead className="sticky top-0 z-20">
              <tr>
                <th
                  scope="col"
                  className="sticky left-0 z-30 bg-table-header w-[88px] rounded-tl-[20px] h-[40px] px-3 text-center text-[13px] font-black text-label-secondary"
                >
                  Horário
                </th>
                <th
                  scope="col"
                  className="bg-table-header h-[40px] px-3 text-left text-[13px] font-black text-label-secondary min-w-[210px]"
                >
                  Cliente
                </th>
                <th
                  scope="col"
                  className="bg-table-header h-[40px] px-3 text-left text-[13px] font-black text-label-secondary min-w-[180px]"
                >
                  Procedimento
                </th>
                <th
                  scope="col"
                  className="bg-table-header h-[40px] px-3 text-left text-[13px] font-black text-label-secondary min-w-[180px]"
                >
                  Observações
                </th>
                <th
                  scope="col"
                  className="bg-table-header h-[40px] px-3 text-left text-[13px] font-black text-label-secondary w-[124px]"
                >
                  Valor
                </th>
                <th
                  scope="col"
                  className="bg-table-header h-[40px] px-3 text-left text-[13px] font-black text-label-secondary w-[136px]"
                >
                  Pagamento
                </th>
                <th
                  scope="col"
                  className="bg-table-header h-[40px] px-3 text-right text-[13px] font-black text-label-secondary w-[132px] rounded-tr-[20px]"
                >
                  Ações
                </th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <AgendaSkeleton />
              ) : slots.length === 0 ? (
                <tr>
                  <td colSpan={7} className="bg-table-body px-6 py-12 text-center rounded-b-[20px]">
                    <p className="text-[14px] font-medium text-label">
                      Nenhum agendamento encontrado
                    </p>
                    <p className="text-[13px] text-label-secondary mt-1">
                      {deferredSearchTerm
                        ? "Tente buscar por outro cliente ou procedimento."
                        : "Clique no botão + para criar um novo agendamento."}
                    </p>
                  </td>
                </tr>
              ) : (
                slots.map((record, idx) => (
                  <RecordRow
                    key={record.id}
                    record={record}
                    onUpdate={handleUpdate}
                    onCancel={handleCancel}
                    onAdd={openAddModal}
                    onEdit={openEditModal}
                    onSendWhatsApp={handleSendWhatsApp}
                    clientSuggestions={clientSuggestions}
                    serviceSuggestions={serviceSuggestions}
                    clients={clients || []}
                    procedures={procedures || []}
                    isLastRow={idx === slots.length - 1}
                  />
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        hideHeader={!editingRecord?.id}
        ariaLabel={editingRecord?.id ? "Editar agendamento" : "Novo agendamento"}
        title={editingRecord?.id ? "Editar agendamento" : undefined}
        subtitle={editingRecord?.id ? editingRecord.client || "" : undefined}
        icon={editingRecord?.id ? <Edit size={18} strokeWidth={1.75} /> : undefined}
        className="!max-w-[820px]"
      >
        {isModalOpen && editingRecord && (
          <AppointmentForm
            key={editingRecord.id || editingRecord.time}
            initial={editingRecord}
            clientSuggestions={clientSuggestions}
            serviceSuggestions={serviceSuggestions}
            freeSlots={freeSlots}
            currentDate={currentDate}
            clients={clients || []}
            procedures={procedures || []}
            onSave={handleSaveModal}
            onDateChange={setCurrentDate}
            onCopy={(label, times) => {
              setPeriodFilterName(label);
              setCopiedSlots(times);
              setCopied(true);
              setTimeout(() => {
                setCopied(false);
                setCopiedSlots([]);
                setPeriodFilterName("");
              }, 2500);
            }}
          />
        )}
      </Modal>

      <Modal
        isOpen={isCancelModalOpen}
        onClose={() => setIsCancelModalOpen(false)}
        title="Cancelar horário"
        icon={<Trash2 size={18} strokeWidth={1.75} className="text-status-danger" />}
        className="modal-compact"
      >
        <div className="flex flex-col gap-5 pt-1">
          <p className="text-[14px] text-label-secondary leading-relaxed">
            Deseja cancelar o horário de{" "}
            <span className="text-label font-semibold">
              {recordToCancel?.client}
            </span>{" "}
            às{" "}
            <span className="text-label font-semibold tabular-nums">
              {recordToCancel?.time.substring(0, 5)}
            </span>
            ?
          </p>

          <div className="flex w-full gap-2">
            <button
              type="button"
              onClick={() => setIsCancelModalOpen(false)}
              className="flex-1 min-h-[44px] rounded-full bg-surface-subtle hover:bg-surface-elevated text-label text-[14px] font-medium transition-all duration-150 active:scale-[0.97] border-0 cursor-pointer"
            >
              Voltar
            </button>
            <button
              type="button"
              onClick={confirmCancel}
              className="flex-1 min-h-[44px] rounded-full bg-[#2b1416] hover:bg-status-danger text-status-danger hover:text-on-tint text-[14px] font-medium transition-all duration-150 active:scale-[0.97] border-0 cursor-pointer"
            >
              Confirmar
            </button>
          </div>
        </div>
      </Modal>

      {/* Auto Client Registration Confirm Modal */}
      <Modal
        isOpen={!!pendingRegistration}
        onClose={() => {
          if (pendingRegistration) pendingRegistration.onCancelAction();
        }}
        title="Cadastrar novo cliente?"
        className="modal-compact"
      >
        <div className="flex flex-col gap-5 pt-1">
          <p className="text-[14px] text-label-secondary leading-relaxed">
            O cliente{" "}
            <span className="text-label font-semibold">
              {pendingRegistration?.clientName}
            </span>{" "}
            ainda não está cadastrado. Deseja cadastrá-lo agora?
          </p>

          <div className="flex flex-col gap-2 w-full">
            <button
              type="button"
              onClick={() => {
                if (pendingRegistration) pendingRegistration.onConfirm();
              }}
              disabled={registerClientMutation.isPending}
              className="w-full min-h-[44px] rounded-full bg-tint hover:opacity-90 text-on-tint text-[14px] font-medium transition-all duration-150 active:scale-[0.97] disabled:opacity-50 disabled:cursor-not-allowed border-0 cursor-pointer"
            >
              {registerClientMutation.isPending ? "Cadastrando..." : "Sim, cadastrar cliente"}
            </button>

            <button
              type="button"
              onClick={() => {
                if (pendingRegistration) pendingRegistration.onCancelAction();
              }}
              className="w-full min-h-[44px] rounded-full bg-surface-subtle hover:bg-surface-elevated text-label text-[14px] font-medium transition-all duration-150 active:scale-[0.97] border-0 cursor-pointer"
            >
              Não, apenas agendar
            </button>
          </div>
        </div>
      </Modal>

      <WaitlistPanel
        dateStr={selectedDateStr}
        clientSuggestions={clientSuggestions}
        onAddAppointment={(clientName, timePref) => {
          openAddModal(timePref || "08:00", selectedDateStr, clientName);
        }}
      />
    </div>
  );
}
