"use client";

import { useSupabase, useClients } from "@/hooks/use-data";
import { cn } from "@/lib/utils";
import { useMemo, useState } from "react";
import Link from "next/link";
import { InlineAutocomplete } from "@/components/shared/inline-autocomplete";
import { User, Plus, ChevronLeft } from "lucide-react";
import { useMutation, useQueryClient, useQuery } from "@tanstack/react-query";
import { Modal } from "@/components/shared/modal";
import { AutocompleteInput } from "@/components/shared/autocomplete-input";
import { PremiumSelector } from "@/components/shared/premium-selector";
import { TimeSelector } from "@/components/shared/time-selector";

function ClientesPadraoSkeleton() {
  return (
    <div className="w-full px-4 sm:px-6 pt-6 md:pt-8 pb-8 space-y-6 animate-pulse">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-2">
          <div className="h-4 w-20 rounded-[6px] bg-surface-subtle" />
          <div className="h-8 w-44 rounded-[10px] bg-surface-subtle" />
          <div className="h-4 w-56 rounded-[6px] bg-surface" />
        </div>
        <div className="h-[44px] md:h-[40px] w-44 rounded-full bg-surface-elevated" />
      </div>

      <div className="bg-system-bg rounded-[20px] p-[2px]">
        <div className="space-y-[2px]">
          <div className="grid grid-cols-8 gap-[2px]">
            <div className="h-[42px] rounded-tl-[20px] bg-surface-elevated" />
            {[0, 1, 2, 3, 4, 5].map((j) => (
              <div key={j} className="h-[42px] bg-surface-elevated" />
            ))}
            <div className="h-[42px] rounded-tr-[20px] bg-surface-elevated" />
          </div>
          {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
            <div key={i} className="grid grid-cols-8 gap-[2px]">
              <div className={cn("h-[44px] bg-surface", i === 7 && "rounded-bl-[20px]")} />
              {[0, 1, 2, 3, 4, 5].map((j) => (
                <div key={j} className="h-[44px] bg-surface" />
              ))}
              <div className={cn("h-[44px] bg-surface", i === 7 && "rounded-br-[20px]")} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function ClientesPadraoPage() {
  const queryClient = useQueryClient();
  const supabase = useSupabase();
  const { data: clients = [] } = useClients();

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalDay, setModalDay] = useState("Segunda-feira");
  const [modalTime, setModalTime] = useState("08:00");
  const [modalClientName, setModalClientName] = useState("");
  const [customTimeSlots, setCustomTimeSlots] = useState<string[]>([]);
  const [removedTimeSlots, setRemovedTimeSlots] = useState<string[]>([]);
  const [selectedMobileDay, setSelectedMobileDay] = useState("Segunda-feira");

  const clientSuggestions = useMemo(() => {
    return clients.map((c: any) => ({
      id: String(c.id),
      label: c.nome,
      value: String(c.id),
    }));
  }, [clients]);

  // Fetch all presets from clientes_padrao table
  const { data: presets = [], isLoading: loadingPresets } = useQuery({
    queryKey: ["clientes_padrao_presets"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("clientes_padrao")
        .select("*, clientes(nome)")
        .order("horario", { ascending: true });
      if (error) throw error;
      return data || [];
    },
  });

  const updateNameMutation = useMutation({
    mutationFn: async ({
      presetId,
      newName,
      oldName,
    }: {
      presetId: number;
      newName: string;
      oldName: string;
    }) => {
      const trimmed = newName.trim();

      // If the name is cleared, delete the preset from this slot!
      if (!trimmed) {
        const { error } = await supabase
          .from("clientes_padrao")
          .delete()
          .eq("id", presetId);
        if (error) throw error;
        return;
      }

      if (trimmed === oldName) return;

      // 1. Find or create client for newName
      const { data: client, error: findError } = await supabase
        .from("clientes")
        .select("id")
        .ilike("nome", trimmed)
        .maybeSingle();

      if (findError) throw findError;

      let clientId = client?.id;
      if (!clientId) {
        const { data: newClient, error: createError } = await supabase
          .from("clientes")
          .insert([{ nome: trimmed, plano: "Nenhum" }])
          .select("id")
          .single();

        if (createError) throw createError;
        clientId = newClient.id;
      }

      // 2. Update client_id in clientes_padrao
      const { error } = await supabase
        .from("clientes_padrao")
        .update({ cliente_id: clientId })
        .eq("id", presetId);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["clientes_padrao_presets"] });
      queryClient.invalidateQueries({ queryKey: ["clients"] });
      queryClient.invalidateQueries({ queryKey: ["appointments"] });
    },
  });

  const handleSaveClientName = (
    id: string,
    presetId: number,
    oldName: string,
    newName: string
  ) => {
    updateNameMutation.mutate({ presetId, newName, oldName });
  };

  const createPresetMutation = useMutation({
    mutationFn: async ({
      time,
      day,
      clientName,
    }: {
      time: string;
      day: string;
      clientName: string;
    }) => {
      const trimmed = clientName.trim();
      if (!trimmed) return;

      // 1. Find or create client
      const { data: client, error: findError } = await supabase
        .from("clientes")
        .select("id")
        .ilike("nome", trimmed)
        .maybeSingle();

      if (findError) throw findError;

      let clientId = client?.id;
      if (!clientId) {
        const { data: newClient, error: createError } = await supabase
          .from("clientes")
          .insert([{ nome: trimmed, plano: "Nenhum" }])
          .select("id")
          .single();

        if (createError) throw createError;
        clientId = newClient.id;
      }

      // 2. Insert into clientes_padrao
      const { error: insertError } = await supabase
        .from("clientes_padrao")
        .insert([
          {
            cliente_id: clientId,
            dia_semana: day,
            horario: time,
            barbeiro_id: 1,
          },
        ]);

      if (insertError) throw insertError;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["clientes_padrao_presets"] });
      queryClient.invalidateQueries({ queryKey: ["clients"] });
      queryClient.invalidateQueries({ queryKey: ["appointments"] });
    },
  });

  const handleSaveNewPreset = (time: string, day: string, clientName: string) => {
    createPresetMutation.mutate({ time, day, clientName });
  };

  const updateRowTimeMutation = useMutation({
    mutationFn: async ({ ids, newTime }: { ids: number[]; newTime: string }) => {
      if (ids.length === 0) return;
      const { error } = await supabase
        .from("clientes_padrao")
        .update({ horario: newTime })
        .in("id", ids);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["clientes_padrao_presets"] });
      queryClient.invalidateQueries({ queryKey: ["appointments"] });
    },
  });

  const handleUpdateRowTime = (oldTime: string, newTime: string) => {
    if (!newTime || newTime === oldTime) return;

    const matchingIds = presets
      .filter((p: any) => p.horario?.substring(0, 5).trim() === oldTime)
      .map((p: any) => Number(p.id))
      .filter((id: number) => Number.isFinite(id));

    if (matchingIds.length > 0) {
      updateRowTimeMutation.mutate({ ids: matchingIds, newTime });
    }

    setCustomTimeSlots((prev) =>
      Array.from(new Set([...prev.filter((t) => t !== oldTime), newTime]))
    );
    setRemovedTimeSlots((prev) =>
      Array.from(new Set([...prev.filter((t) => t !== newTime), oldTime]))
    );
  };

  const getClientName = (p: any) => {
    if (!p) return "";
    const clientObj = p.clientes || p.cliente;
    if (!clientObj) return "";
    if (Array.isArray(clientObj)) {
      return clientObj[0]?.nome || "";
    }
    return clientObj.nome || "";
  };

  const weekdays = useMemo(
    () => [
      { key: "Segunda-feira", label: "Seg" },
      { key: "Terça-feira", label: "Ter" },
      { key: "Quarta-feira", label: "Qua" },
      { key: "Quinta-feira", label: "Qui" },
      { key: "Sexta-feira", label: "Sex" },
      { key: "Sábado", label: "Sáb" },
      { key: "Domingo", label: "Dom" },
    ],
    []
  );

  const rowTimes = useMemo(() => {
    const dayStartMin = 7 * 60 + 20; // 07:20
    const dayEndMin = 20 * 60 + 40; // 20:40
    const slotDuration = 40;
    const timesSet = new Set<string>();

    let currentMin = dayStartMin;
    while (currentMin <= dayEndMin) {
      if (currentMin >= 12 * 60 && currentMin < 13 * 60) {
        currentMin = 13 * 60;
        continue;
      }
      const h = Math.floor(currentMin / 60);
      const m = currentMin % 60;
      const timeStr = `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
      timesSet.add(timeStr);
      currentMin += slotDuration;
    }

    removedTimeSlots.forEach((t) => timesSet.delete(t));
    customTimeSlots.forEach((t) => timesSet.add(t));

    // Add any custom times from presets that don't match standard slots
    presets.forEach((p: any) => {
      if (p.horario) {
        const clean = p.horario.substring(0, 5).trim();
        if (/^\d{2}:\d{2}$/.test(clean)) {
          timesSet.add(clean);
        }
      }
    });

    return Array.from(timesSet).sort((a, b) => a.localeCompare(b));
  }, [presets, customTimeSlots, removedTimeSlots]);

  const handleOpenModal = (dayKey: string) => {
    setModalDay(dayKey);
    if (rowTimes.length > 0 && !rowTimes.includes(modalTime)) {
      setModalTime(rowTimes[0]);
    }
    setModalClientName("");
    setIsModalOpen(true);
  };

  const handleModalSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = modalClientName.trim();
    if (!trimmed) return;
    createPresetMutation.mutate({
      time: modalTime,
      day: modalDay,
      clientName: trimmed,
    });
    setIsModalOpen(false);
    setModalClientName("");
  };

  const getClientsForSlot = (time: string, day: string) => {
    return presets.filter((p: any) => {
      if (!p.dia_semana || !p.horario) return false;
      const cleanTime = p.horario.substring(0, 5).trim();
      return (
        p.dia_semana.toLowerCase() === day.toLowerCase() && cleanTime === time
      );
    });
  };

  if (loadingPresets) {
    return <ClientesPadraoSkeleton />;
  }

  return (
    <div className="w-full px-4 sm:px-6 pt-6 md:pt-8 pb-8 space-y-6">
      {/* Header */}
      <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex flex-col gap-2">
          <Link
            href="/clientes"
            className="inline-flex items-center gap-1 text-[14px] font-medium text-label-secondary hover:text-label w-fit transition-colors duration-150"
          >
            <ChevronLeft size={16} strokeWidth={1.75} />
            <span>Clientes</span>
          </Link>
          <div className="flex flex-col gap-1">
            <h1 className="text-[28px] leading-[34px] tracking-[-0.02em] font-semibold text-label">
              Clientes padrão
            </h1>
            <p className="text-[14px] leading-[20px] font-medium text-label-secondary tabular-nums">
              {presets.length}{" "}
              {presets.length === 1 ? "horário fixo" : "horários fixos"} ·
              Horários fixos na grade semanal
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => handleOpenModal(selectedMobileDay)}
          className="inline-flex items-center justify-center gap-2 h-[44px] md:h-[40px] px-5 rounded-full bg-tint text-on-tint text-[14px] font-medium border-0 transition-all duration-150 hover:opacity-90 active:scale-[0.97] self-start sm:self-auto shrink-0 cursor-pointer"
        >
          <Plus size={18} strokeWidth={1.75} />
          <span>Adicionar horário</span>
        </button>
      </header>

      {/* Weekly Spreadsheet Grid (Zero Borders) */}
      <section
        aria-label="Grade semanal de clientes padrão"
        className="bg-system-bg rounded-[20px] p-0"
      >
        <div className="md:hidden space-y-3">
          <div
            role="tablist"
            aria-label="Dias da semana"
            className="flex items-center gap-1.5 overflow-x-auto pb-1"
          >
            {weekdays.map((day) => {
              const dayCount = presets.filter(
                (p: any) => p.dia_semana?.toLowerCase() === day.key.toLowerCase()
              ).length;
              const isSelected = selectedMobileDay === day.key;
              return (
                <button
                  key={day.key}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setSelectedMobileDay(day.key)}
                  className={cn(
                    "h-[36px] px-3 rounded-full text-[12px] shrink-0 border-0 cursor-pointer transition-colors duration-150 whitespace-nowrap",
                    isSelected
                      ? "bg-tint text-on-tint font-bold"
                      : "bg-surface-subtle text-label-secondary hover:text-label font-medium"
                  )}
                >
                  {day.label}
                  {dayCount > 0 ? ` · ${dayCount}` : ""}
                </button>
              );
            })}
          </div>

          <div className="flex flex-col gap-2">
            {rowTimes.map((time) => {
              const slotClients = getClientsForSlot(time, selectedMobileDay);
              const isOccupied = slotClients.length > 0;
              return (
                <div
                  key={time}
                  className="bg-table-body rounded-[14px] px-3 py-2 flex items-center gap-2.5 min-h-[48px]"
                >
                  <div className="w-[70px] shrink-0 h-[36px] rounded-[8px] bg-table-header relative focus-within:z-30">
                    <TimeSelector
                      flat
                      align="center"
                      value={time}
                      onChange={(val) => handleUpdateRowTime(time, val)}
                      ariaLabel={`Editar horário ${time}`}
                      className="min-h-0 h-full rounded-[8px] font-bold text-label-tertiary hover:text-label"
                    />
                  </div>

                  <div className="flex-1 min-w-0">
                    {isOccupied ? (
                      <div className="flex flex-col gap-1">
                        {slotClients.map((c: any) => {
                          const clientName = getClientName(c);
                          return (
                            <div
                              key={c.id}
                              className="flex items-center justify-between gap-1.5 min-h-[36px] relative focus-within:z-30"
                            >
                              <div className="flex-1 min-w-0">
                                <InlineAutocomplete
                                  flat
                                  value={clientName}
                                  suggestions={clientSuggestions}
                                  onSave={(val) =>
                                    handleSaveClientName(
                                      c.cliente_id,
                                      c.id,
                                      clientName,
                                      val
                                    )
                                  }
                                  className="text-[14px] text-label font-bold leading-tight uppercase min-h-[36px]"
                                />
                              </div>
                              <Link
                                href={`/clientes/${c.cliente_id}`}
                                aria-label={`Ver perfil de ${clientName}`}
                                title="Ver perfil"
                                className="w-8 h-8 rounded-[8px] bg-surface-subtle hover:bg-surface-elevated text-label-secondary hover:text-label flex items-center justify-center shrink-0 transition-colors duration-150"
                              >
                                <User size={14} strokeWidth={1.75} />
                              </Link>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="relative focus-within:z-30">
                        <InlineAutocomplete
                          flat
                          value=""
                          placeholder="---"
                          suggestions={clientSuggestions}
                          onSave={(val) =>
                            handleSaveNewPreset(time, selectedMobileDay, val)
                          }
                          className="text-[14px] text-label-secondary hover:text-label font-bold uppercase min-h-[36px]"
                        />
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="hidden md:block overflow-x-auto lg:overflow-visible rounded-[20px]">
          <table className="w-full border-collapse border-spacing-0 min-w-[900px]">
            <thead>
              <tr>
                <th
                  scope="col"
                  className="sticky left-0 z-20 bg-table-header px-3 h-[42px] text-center w-[88px] rounded-tl-[20px]"
                >
                  <span className="text-[13px] font-black text-label-secondary">
                    Horário
                  </span>
                </th>
                {weekdays.map((day, idx) => {
                  const isLast = idx === weekdays.length - 1;
                  return (
                    <th
                      key={day.key}
                      scope="col"
                      className={cn(
                        "bg-table-header px-1 h-[42px] text-left",
                        isLast && "rounded-tr-[20px]"
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => handleOpenModal(day.key)}
                        aria-label={`Adicionar cliente padrão em ${day.key}`}
                        className="w-full h-full px-2 inline-flex items-center justify-between gap-1 text-[13px] font-black text-label-secondary hover:text-label transition-colors duration-150 group cursor-pointer border-0 bg-transparent"
                      >
                        <span>{day.label}</span>
                        <Plus
                          size={12}
                          strokeWidth={2}
                          className="opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity duration-150 text-label"
                        />
                      </button>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {rowTimes.map((time, rowIdx) => {
                const isLastRow = rowIdx === rowTimes.length - 1;
                return (
                  <tr key={time}>
                    {/* Sticky Time Column */}
                    <th
                      scope="row"
                      className={cn(
                        "excel-cell sticky left-0 z-10 focus-within:z-30 bg-table-body h-[44px] text-center tabular-nums select-none font-bold",
                        isLastRow && "rounded-bl-[20px]"
                      )}
                    >
                      <TimeSelector
                        flat
                        align="center"
                        value={time}
                        onChange={(val) => handleUpdateRowTime(time, val)}
                        ariaLabel={`Editar horário ${time}`}
                        className="font-bold text-label-tertiary hover:text-label"
                      />
                    </th>

                    {/* Weekdays Columns */}
                    {weekdays.map((day, colIdx) => {
                      const slotClients = getClientsForSlot(time, day.key);
                      const isOccupied = slotClients.length > 0;
                      const isLastCol = colIdx === weekdays.length - 1;
                      return (
                        <td
                          key={day.key}
                          className={cn(
                            "excel-cell bg-table-body h-[44px] align-middle min-w-[116px] max-w-[170px] relative focus-within:z-30",
                            isLastRow && isLastCol && "!rounded-br-[20px]"
                          )}
                        >
                          {isOccupied ? (
                            <div className="flex flex-col">
                              {slotClients.map((c: any) => {
                                const clientName = getClientName(c);
                                return (
                                  <div
                                    key={c.id}
                                    className="flex items-center justify-between gap-1 w-full h-[44px] relative group"
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <div className="flex-1 min-w-0 h-full">
                                      <InlineAutocomplete
                                        flat
                                        value={clientName}
                                        suggestions={clientSuggestions}
                                        onSave={(val) =>
                                          handleSaveClientName(
                                            c.cliente_id,
                                            c.id,
                                            clientName,
                                            val
                                          )
                                        }
                                        className="text-[14px] text-label font-bold leading-tight uppercase"
                                      />
                                    </div>
                                    <Link
                                      href={`/clientes/${c.cliente_id}`}
                                      aria-label={`Ver perfil de ${clientName}`}
                                      title="Ver perfil"
                                      className="text-label-tertiary hover:text-label hover:bg-surface-elevated shrink-0 flex items-center justify-center w-6 h-6 rounded-[6px] mr-1.5 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity duration-150"
                                    >
                                      <User size={12} strokeWidth={1.75} />
                                    </Link>
                                  </div>
                                );
                              })}
                            </div>
                          ) : (
                            <InlineAutocomplete
                              flat
                              value=""
                              placeholder="---"
                              suggestions={clientSuggestions}
                              onSave={(val) =>
                                handleSaveNewPreset(time, day.key, val)
                              }
                              className="text-[14px] text-label-secondary hover:text-label font-bold uppercase"
                            />
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Adicionar cliente padrão"
        subtitle="Defina o nome, horário e dia da semana"
        icon={<Plus size={18} strokeWidth={2} />}
      >
        <form onSubmit={handleModalSubmit} className="space-y-4 pt-1">
          <div className="figma-form-group">
            <label className="figma-form-label">Nome do cliente</label>
            <AutocompleteInput
              value={modalClientName}
              onChange={setModalClientName}
              onSelect={(item) => setModalClientName(item.label)}
              suggestions={clientSuggestions}
              placeholder="Digite ou selecione o nome..."
              inputClassName="figma-form-input"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="figma-form-group">
              <span className="figma-form-label">
                Horário
              </span>
              <PremiumSelector
                value={modalTime}
                onSelect={setModalTime}
                options={rowTimes.map((t) => ({ value: t, label: t }))}
                fullWidth
                placeholder="Selecionar horário"
                ariaLabel="Horário"
              />
            </div>

            <div className="figma-form-group">
              <span className="figma-form-label">
                Dia da semana
              </span>
              <PremiumSelector
                value={modalDay}
                onSelect={setModalDay}
                options={weekdays.map((d) => ({ value: d.key, label: d.key }))}
                fullWidth
                placeholder="Selecionar dia"
                ariaLabel="Dia da semana"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              className="h-[44px] px-4 rounded-full bg-surface-subtle hover:bg-surface-elevated text-[14px] font-medium text-label-secondary hover:text-label border-0 active:scale-[0.97] transition-all duration-150 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={!modalClientName.trim() || createPresetMutation.isPending}
              className="h-[44px] px-5 rounded-full text-[14px] font-medium text-on-tint bg-tint hover:opacity-90 border-0 active:scale-[0.97] transition-all duration-150 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              {createPresetMutation.isPending ? "Salvando..." : "Salvar"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
