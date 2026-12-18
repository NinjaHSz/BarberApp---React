"use client";

import { useState, useSyncExternalStore } from "react";
import { motion, useDragControls, useReducedMotion } from "framer-motion";
import { ChevronDown, ChevronUp, Plus, Trash2, Calendar, List } from "lucide-react";
import { AutocompleteInput, type Suggestion } from "./autocomplete-input";
import { useWaitlist, useSupabase } from "@/hooks/use-data";
import { useMutation, useQueryClient } from "@tanstack/react-query";

interface WaitlistPanelProps {
  dateStr: string;
  clientSuggestions: Suggestion<string>[];
  onAddAppointment: (clientName: string, timePref?: string) => void;
}

export function WaitlistPanel({
  dateStr,
  clientSuggestions,
  onAddAppointment,
}: WaitlistPanelProps) {
  const [isMinimized, setIsMinimized] = useState(true);
  const [isCollapsed, setIsCollapsed] = useState(true);
  const [clientInput, setClientInput] = useState("");
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );

  const supabase = useSupabase();
  const queryClient = useQueryClient();
  const dragControls = useDragControls();
  const shouldReduceMotion = useReducedMotion();

  const { data: items = [], isLoading } = useWaitlist(dateStr);

  const addMutation = useMutation({
    mutationFn: async () => {
      if (!clientInput.trim()) return;
      const { error } = await supabase
        .from("lista_espera")
        .insert([
          {
            data: dateStr,
            cliente_nome: clientInput.trim(),
            sem_preferencia: true,
            hora_inicio: null,
            hora_fim: null,
          },
        ]);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["waitlist", dateStr] });
      setClientInput("");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from("lista_espera")
        .delete()
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["waitlist", dateStr] });
    },
  });

  if (!mounted) {
    return null;
  }

  const handleAdd = () => {
    addMutation.mutate();
  };

  const handleDelete = (id: string) => {
    deleteMutation.mutate(id);
  };

  return (
    <div className="fixed bottom-24 md:bottom-4 right-2 md:right-4 z-[999] pointer-events-none flex flex-col items-end">
      {/* Mobile Toggle Button */}
      {isMinimized && (
        <motion.button
          type="button"
          layout={!shouldReduceMotion}
          transition={shouldReduceMotion ? { duration: 0 } : undefined}
          onClick={() => {
            setIsMinimized(false);
            setIsCollapsed(false);
          }}
          aria-label="Abrir lista de espera"
          aria-expanded={false}
          className="md:hidden pointer-events-auto w-12 h-12 liquid-glass rounded-full border-0 hover:bg-surface-elevated flex items-center justify-center cursor-pointer relative active:scale-[0.97] transition-[background-color,transform] duration-150 ease-out text-label"
        >
          <List size={20} strokeWidth={1.75} />
          {!isLoading && items.length > 0 && (
            <span className="absolute -top-1 -right-1 min-w-[20px] h-5 px-1 rounded-full bg-tint text-on-tint font-semibold text-[11px] tabular-nums flex items-center justify-center shadow-sm">
              {items.length}
            </span>
          )}
        </motion.button>
      )}

      {/* Main Panel */}
      {(!isMinimized || (typeof window !== "undefined" && window.innerWidth >= 768)) && (
        <motion.div
          layout={!shouldReduceMotion}
          transition={shouldReduceMotion ? { duration: 0 } : undefined}
          drag
          dragListener={false}
          dragControls={dragControls}
          dragMomentum={false}
          className={`${
            isMinimized ? "flex md:flex" : "flex"
          } pointer-events-auto liquid-glass rounded-[20px] border-0 flex-col w-[288px] max-w-[92vw] overflow-hidden`}
        >
          {/* Top Grab Handle */}
          <div
            onPointerDown={(e) => dragControls.start(e)}
            className="w-full pt-2.5 pb-1.5 cursor-grab active:cursor-grabbing flex justify-center shrink-0 hover:bg-surface-subtle transition-colors duration-150 ease-out"
          >
            <div className="w-9 h-1 bg-surface-elevated rounded-full" />
          </div>

          {/* Form Header */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleAdd();
            }}
            className="px-3 pb-2.5 flex gap-1.5 items-center shrink-0"
          >
            <div className="flex-1 min-w-0">
              <AutocompleteInput
                value={clientInput}
                onChange={setClientInput}
                onSelect={(item) => setClientInput(item.label)}
                suggestions={clientSuggestions}
                placeholder="Aguardando..."
                className="z-[1050]"
                inputClassName="w-full min-h-[36px] bg-surface-subtle hover:bg-surface-elevated focus:bg-surface-elevated border-0 rounded-xl px-3 text-[13px] text-label placeholder:text-label-tertiary transition-colors duration-150 ease-out"
              />
            </div>

            <button
              type="submit"
              disabled={!clientInput.trim() || addMutation.isPending}
              aria-label="Adicionar à lista de espera"
              title="Adicionar à espera"
              className="w-9 h-9 bg-tint hover:bg-brand-hover disabled:opacity-40 disabled:cursor-not-allowed text-on-tint border-0 rounded-xl flex items-center justify-center active:scale-[0.97] transition-[background-color,opacity,transform] duration-150 ease-out cursor-pointer shrink-0"
            >
              <Plus size={16} strokeWidth={1.75} />
            </button>

            {/* Collapse toggle (Desktop only) */}
            <button
              type="button"
              onClick={() => setIsCollapsed(!isCollapsed)}
              aria-label={isCollapsed ? "Expandir lista de espera" : "Recolher lista de espera"}
              aria-expanded={!isCollapsed}
              title={isCollapsed ? "Expandir lista" : "Recolher lista"}
              className="hidden md:flex w-9 h-9 rounded-xl bg-surface-subtle border-0 hover:bg-surface-elevated text-label-secondary hover:text-label items-center justify-center active:scale-[0.97] transition-[background-color,color,transform] duration-150 ease-out cursor-pointer shrink-0"
            >
              {isCollapsed ? (
                <ChevronDown size={16} strokeWidth={1.75} />
              ) : (
                <ChevronUp size={16} strokeWidth={1.75} />
              )}
            </button>

            {/* Minimize button (Mobile only) */}
            <button
              type="button"
              onClick={() => setIsMinimized(true)}
              aria-label="Minimizar lista de espera"
              title="Minimizar"
              className="md:hidden flex w-9 h-9 rounded-xl bg-surface-subtle border-0 hover:bg-surface-elevated text-label-secondary hover:text-label items-center justify-center active:scale-[0.97] transition-[background-color,color,transform] duration-150 ease-out cursor-pointer shrink-0"
            >
              <ChevronDown size={16} strokeWidth={1.75} />
            </button>
          </form>

          {/* List Section */}
          {!isCollapsed && (
            <div className="px-3 pb-3 pt-0.5 flex flex-col gap-1.5 shrink-0">
              {isLoading ? (
                <div className="py-3 text-center text-xs font-medium text-label-tertiary motion-safe:animate-pulse">
                  Carregando fila...
                </div>
              ) : items.length === 0 ? (
                <div className="py-3 text-center text-xs font-medium text-label-tertiary">
                  Fila vazia
                </div>
              ) : (
                <div className="flex flex-col gap-1 max-h-[200px] overflow-y-auto custom-scroll pr-0.5">
                  {items.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between pl-2.5 pr-1 py-1 bg-surface-row border-0 rounded-xl hover:bg-surface-subtle transition-colors duration-150 ease-out gap-2"
                    >
                      <span className="text-[13px] font-medium text-label truncate flex-1">
                        {item.cliente_nome}
                      </span>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => onAddAppointment(item.cliente_nome)}
                          aria-label={`Agendar ${item.cliente_nome}`}
                          title="Agendar cliente"
                          className="w-9 h-9 rounded-lg bg-surface-elevated border-0 hover:bg-tint hover:text-on-tint text-label flex items-center justify-center active:scale-[0.97] transition-[background-color,color,transform] duration-150 ease-out cursor-pointer"
                        >
                          <Calendar size={14} strokeWidth={1.75} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(item.id)}
                          disabled={deleteMutation.isPending}
                          aria-label={`Remover ${item.cliente_nome} da espera`}
                          title="Remover"
                          className="w-9 h-9 rounded-lg border-0 bg-transparent hover:bg-surface-elevated text-label-tertiary hover:text-label disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center active:scale-[0.97] transition-[background-color,color,transform] duration-150 ease-out cursor-pointer"
                        >
                          <Trash2 size={14} strokeWidth={1.75} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </motion.div>
      )}
    </div>
  );
}
