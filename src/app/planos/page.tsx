"use client";

import { useClients, useSupabase } from "@/hooks/use-data";
import { Plus, Users, Pause, Play, Calculator } from "lucide-react";
import { cn, PLAN_TYPES } from "@/lib/utils";
import { useState, useMemo, useEffect } from "react";
import { Modal } from "@/components/shared/modal";
import { InlineInput } from "@/components/shared/inline-input";
import { AutocompleteInput } from "@/components/shared/autocomplete-input";
import { PremiumSelector } from "@/components/shared/premium-selector";
import { ExpandableSearch } from "@/components/shared/expandable-search";
import { PlanCalculatorModal } from "@/components/shared/plan-calculator-modal";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";

function PlansSkeleton() {
  return (
    <div className="w-full px-4 sm:px-6 pt-6 md:pt-8 space-y-6 animate-pulse">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-2 shrink-0">
          <div className="h-[34px] w-32 rounded-[10px] bg-surface-subtle" />
          <div className="h-4 w-64 rounded-[6px] bg-surface" />
        </div>
        <div className="flex flex-wrap items-center gap-2 flex-1 lg:justify-end">
          <div className="h-[44px] md:h-[40px] w-full sm:w-[240px] rounded-[14px] bg-surface-subtle" />
          <div className="w-[44px] h-[44px] md:w-[40px] md:h-[40px] rounded-full bg-surface-subtle shrink-0" />
        </div>
      </div>

      <div className="bg-surface rounded-[20px] border-0">
        <div className="h-[38px] bg-surface-subtle rounded-t-[20px]" />
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div
            key={i}
            className={cn(
              "h-[48px] px-4 flex items-center justify-between gap-4",
              i % 2 === 0 ? "bg-surface" : "bg-surface-row",
              i === 5 && "rounded-b-[20px]"
            )}
          >
            <div className="h-3.5 w-36 rounded-[6px] bg-surface-subtle" />
            <div className="hidden sm:block h-[26px] w-28 rounded-full bg-surface-subtle" />
            <div className="hidden md:block h-3.5 w-36 rounded-[6px] bg-surface-subtle" />
            <div className="hidden lg:block h-3.5 w-28 rounded-[6px] bg-surface-subtle" />
            <div className="flex items-center gap-3">
              <div className="h-4 w-20 rounded-[6px] bg-surface-subtle" />
              <div className="w-8 h-8 rounded-full bg-surface-subtle shrink-0" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function PlansPage() {
  const queryClient = useQueryClient();
  const supabase = useSupabase();
  const { data: clients = [], isLoading: loadingClients } = useClients();

  const [searchTerm, setSearchTerm] = useState("");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalPlan, setModalPlan] = useState("Mensal");
  const [modalLimit, setModalLimit] = useState("4");
  const [modalValue, setModalValue] = useState("");
  const [modalPlanObs, setModalPlanObs] = useState("");
  const [calculatorTarget, setCalculatorTarget] = useState<
    null | { mode: "modal" } | { mode: "client"; id: string; nome: string }
  >(null);
  const [editingPlan, setEditingPlan] = useState<any>(null);
  const [usageByClient, setUsageByClient] = useState<Record<string, number>>({});

  const clientsWithPlans = useMemo(() => {
    return clients.filter((c) => c.plano && c.plano !== "Nenhum");
  }, [clients]);

  const totalMonthlyRevenue = useMemo(() => {
    return clientsWithPlans
      .filter((c) => c.plano !== "Pausado")
      .reduce((sum, c) => sum + (Number(c.valor_plano) || 0), 0);
  }, [clientsWithPlans]);

  const formattedRevenue = useMemo(() => {
    return totalMonthlyRevenue.toLocaleString("pt-BR", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  }, [totalMonthlyRevenue]);

  const filteredPlans = useMemo(() => {
    let result = [...clientsWithPlans];
    if (searchTerm) {
      const s = searchTerm.toLowerCase();
      result = result.filter((c) => c.nome?.toLowerCase().includes(s));
    }
    return result.sort((a, b) => (a.nome || "").localeCompare(b.nome || ""));
  }, [clientsWithPlans, searchTerm]);

  // Real usage per client: query appointments since the latest renewal appointment
  useEffect(() => {
    if (!clientsWithPlans.length) return;
    const fetchUsage = async () => {
      const map: Record<string, number> = {};
      await Promise.all(
        clientsWithPlans.map(async (c) => {
          const clientName = c.nome || "";

          const { data: latestRenov } = await supabase
            .from("agendamentos")
            .select("data")
            .ilike("cliente", clientName)
            .ilike("procedimento", "%renova%")
            .order("data", { ascending: false })
            .limit(1);

          const startDate = latestRenov?.[0]?.data;

          let query = supabase
            .from("agendamentos")
            .select("data, procedimento")
            .ilike("cliente", clientName)
            .neq("cliente", "PAUSA");

          if (startDate) {
            query = query.gte("data", startDate);
          }

          const { data: usageData } = await query;

          const filteredUsage = (usageData || []).filter((u) => {
            const proc = (u.procedimento || "").toUpperCase().trim();
            if (proc === "RENOVAÇÃO 1º DIA") return true;
            return /^(\d+)º\s*DIA$/.test(proc);
          });

          map[c.id] = filteredUsage.length;
        })
      );
      setUsageByClient(map);
    };
    fetchUsage();
  }, [clientsWithPlans, supabase]);

  const updateMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: any }) => {
      const { error } = await supabase.from("clientes").update(data).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["clients"] }),
  });

  const saveMutation = useMutation({
    mutationFn: async (data: any) => {
      const existing = clients.find(
        (c) => c.nome?.toLowerCase() === data.nome.toLowerCase()
      );
      if (existing) {
        const { error } = await supabase
          .from("clientes")
          .update(data)
          .eq("id", existing.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("clientes").insert([data]);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["clients"] });
      setIsModalOpen(false);
      setEditingPlan(null);
    },
  });

  const handleToggleStatus = (client: any) => {
    const newStatus = client.plano === "Pausado" ? "Mensal" : "Pausado";
    updateMutation.mutate({
      id: client.id,
      data: { plano: newStatus },
    });
  };

  if (loadingClients) {
    return <PlansSkeleton />;
  }

  return (
    <div className="w-full px-4 sm:px-6 pt-6 md:pt-8 space-y-6">
      <header className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex flex-col gap-1 shrink-0">
          <h1 className="text-[28px] leading-[34px] font-semibold tracking-[-0.02em] text-label">
            Planos
          </h1>
          <p className="text-[14px] leading-[20px] font-medium text-label-secondary tabular-nums">
            {clientsWithPlans.length}{" "}
            {clientsWithPlans.length === 1 ? "assinante" : "assinantes"} · Receita mensal R${" "}
            {formattedRevenue}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 flex-1 lg:justify-end">
          <ExpandableSearch
            value={searchTerm}
            onChange={setSearchTerm}
            placeholder="Buscar assinante pelo nome..."
            ariaLabel="Buscar assinante por nome"
          />

          <button
            type="button"
            onClick={() => {
              setModalPlan("Mensal");
              setModalLimit("4");
              setModalValue("");
              setModalPlanObs("");
              setIsModalOpen(true);
            }}
            aria-label="Novo assinante"
            title="Novo assinante"
            className="inline-flex items-center justify-center w-[44px] h-[44px] md:w-[40px] md:h-[40px] rounded-full bg-tint text-on-tint border-0 transition-transform duration-150 hover:opacity-90 active:scale-[0.97] shrink-0 cursor-pointer"
          >
            <Plus size={20} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>
      </header>

      <section aria-label="Lista de assinantes">
        {filteredPlans.length === 0 ? (
          <div className="bg-surface rounded-[20px] border-0 py-16 px-6 flex flex-col items-center justify-center text-center">
            <div className="w-11 h-11 rounded-full bg-surface-subtle border-0 flex items-center justify-center text-label-secondary mb-3">
              <Users size={18} strokeWidth={1.75} aria-hidden="true" />
            </div>
            <p className="text-[15px] font-medium text-label">
              Nenhum assinante encontrado
            </p>
            <p className="text-[13px] text-label-secondary mt-1 max-w-xs">
              {searchTerm
                ? "Tente ajustar o termo de busca para localizar o cliente."
                : "Cadastre um novo assinante para acompanhar o uso do plano."}
            </p>
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm("")}
                className="mt-4 inline-flex items-center gap-1.5 px-4 h-[36px] rounded-full bg-surface-subtle hover:bg-surface-elevated border-0 text-[13px] font-medium text-label active:scale-[0.97] transition-all duration-150 cursor-pointer"
              >
                Limpar busca
              </button>
            )}
          </div>
        ) : (
          <div className="bg-system-bg rounded-[20px] border-0">
            <div className="md:hidden flex flex-col gap-2.5">
              {filteredPlans.map((c) => {
                const used = usageByClient[c.id] ?? 0;
                const limit = c.limite_cortes || 0;
                const isAtLimit = used >= (limit || Infinity);
                const percentage =
                  limit > 0 ? Math.min(Math.round((used / limit) * 100), 100) : 0;
                const isPaused = c.plano === "Pausado";

                return (
                  <article
                    key={c.id}
                    className="bg-table-body rounded-[16px] p-3.5 flex flex-col gap-3"
                  >
                    <div className="flex items-center justify-between gap-2.5">
                      <Link
                        href={`/clientes/${c.id}`}
                        className={cn(
                          "text-[15px] font-bold truncate uppercase flex-1 hover:opacity-80 transition-opacity min-w-0",
                          isPaused ? "text-label-tertiary" : "text-label"
                        )}
                      >
                        {c.nome}
                      </Link>
                      <div className="w-[124px] shrink-0 h-[38px] rounded-[10px] bg-table-header tabular-nums">
                        <InlineInput
                          flat
                          allowMath
                          type="number"
                          prefix="R$"
                          value={Number(c.valor_plano ?? 0).toFixed(2)}
                          onSave={(v) =>
                            updateMutation.mutate({
                              id: c.id,
                              data: {
                                valor_plano:
                                  parseFloat(String(v).replace(",", ".")) || 0,
                              },
                            })
                          }
                          className={cn(
                            "min-h-0 h-[38px] rounded-[10px] justify-end text-right text-[14px] font-bold tabular-nums",
                            isPaused ? "text-label-tertiary" : "text-label"
                          )}
                        />
                      </div>
                    </div>

                    <div className="rounded-[10px] bg-table-header relative focus-within:z-30">
                      <PremiumSelector
                        value={c.plano || ""}
                        options={[
                          ...PLAN_TYPES.map((p) => ({
                            value: p,
                            label: `Plano ${p.toLowerCase()}`,
                          })),
                          { value: "Pausado", label: "Pausado" },
                        ]}
                        onSelect={(val) =>
                          updateMutation.mutate({ id: c.id, data: { plano: val } })
                        }
                        flat
                        ariaLabel={`Modalidade do plano de ${c.nome}`}
                        className={cn(
                          "min-h-0 h-[40px] rounded-[10px] uppercase font-bold text-[13px]",
                          isPaused ? "text-status-warning" : "text-label"
                        )}
                      />
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <div className="flex items-center justify-between gap-2 text-[12px] leading-4 tabular-nums">
                        <div className="flex items-center gap-1">
                          <span
                            className={cn(
                              "font-bold",
                              isAtLimit
                                ? "text-status-danger"
                                : isPaused
                                  ? "text-label-tertiary"
                                  : "text-label"
                            )}
                          >
                            {used}
                          </span>
                          <span className="text-label-tertiary">/</span>
                          <InlineInput
                            type="number"
                            value={limit}
                            onSave={(v) =>
                              updateMutation.mutate({
                                id: c.id,
                                data: { limite_cortes: parseInt(v, 10) || 0 },
                              })
                            }
                            className="text-label-secondary font-bold p-0 w-8 min-h-0 h-auto text-[12px] tabular-nums bg-transparent hover:bg-transparent border-0"
                          />
                        </div>
                        <span className="text-label-tertiary font-bold">{percentage}%</span>
                      </div>
                      <div
                        className="w-full h-[5px] rounded-full bg-surface-elevated overflow-hidden"
                        role="progressbar"
                        aria-label={`Uso do plano de ${c.nome}`}
                        aria-valuenow={percentage}
                        aria-valuemin={0}
                        aria-valuemax={100}
                      >
                        <div
                          className={cn(
                            "h-full rounded-full transition-[width] duration-150 ease-out",
                            isAtLimit ? "bg-status-danger" : "bg-tint"
                          )}
                          style={{ width: `${percentage}%` }}
                        />
                      </div>
                    </div>

                    <div className="rounded-[10px] bg-table-header">
                      <InlineInput
                        flat
                        value={c.observacoes_plano || ""}
                        placeholder="---"
                        onSave={(v) =>
                          updateMutation.mutate({
                            id: c.id,
                            data: { observacoes_plano: v },
                          })
                        }
                        className={cn(
                          "min-h-[38px] rounded-[10px] text-[13px] italic hover:text-label normal-case placeholder:normal-case",
                          isPaused ? "text-label-tertiary" : "text-label-secondary"
                        )}
                      />
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-2.5 shadow-[inset_0_1px_0_var(--table-grid)]">
                      <button
                        type="button"
                        onClick={() =>
                          setCalculatorTarget({
                            mode: "client",
                            id: String(c.id),
                            nome: c.nome,
                          })
                        }
                        aria-label={`Calcular plano de ${c.nome}`}
                        className="h-[36px] px-3 rounded-full inline-flex items-center gap-1.5 border-0 bg-surface-subtle hover:bg-surface-elevated text-[12px] font-medium text-label transition-all duration-150 active:scale-[0.97] cursor-pointer"
                      >
                        <Calculator size={14} strokeWidth={1.75} aria-hidden="true" />
                        <span>Calcular</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleStatus(c)}
                        aria-label={
                          isPaused
                            ? `Ativar assinatura de ${c.nome}`
                            : `Pausar assinatura de ${c.nome}`
                        }
                        className={cn(
                          "h-[36px] px-3 rounded-full inline-flex items-center gap-1.5 border-0 text-[12px] font-medium transition-all duration-150 active:scale-[0.97] cursor-pointer",
                          isPaused
                            ? "bg-tint text-on-tint hover:opacity-90"
                            : "bg-surface-elevated text-label hover:opacity-85"
                        )}
                      >
                        {isPaused ? (
                          <>
                            <Play size={13} fill="currentColor" aria-hidden="true" />
                            <span>Ativar</span>
                          </>
                        ) : (
                          <>
                            <Pause size={13} fill="currentColor" aria-hidden="true" />
                            <span>Pausar</span>
                          </>
                        )}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>

            <div className="hidden md:block overflow-x-auto lg:overflow-visible">
              <table className="w-full border-collapse border-spacing-0 min-w-[780px]">
                <thead>
                  <tr className="bg-table-header h-[38px]">
                    <th scope="col" className="bg-table-header px-4 text-left text-[12px] font-black text-label-secondary min-w-[200px] rounded-tl-[20px]">
                      Assinante
                    </th>
                    <th scope="col" className="bg-table-header px-3 text-left text-[12px] font-black text-label-secondary w-[156px]">
                      Plano
                    </th>
                    <th scope="col" className="bg-table-header px-3 text-left text-[12px] font-black text-label-secondary min-w-[180px]">
                      Observações
                    </th>
                    <th scope="col" className="bg-table-header px-3 text-left text-[12px] font-black text-label-secondary w-[164px]">
                      Uso
                    </th>
                    <th scope="col" className="bg-table-header px-3 text-right text-[12px] font-black text-label-secondary w-[116px]">
                      Valor
                    </th>
                    <th scope="col" className="bg-table-header px-4 text-right text-[12px] font-black text-label-secondary w-[96px] rounded-tr-[20px]">
                      Ação
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filteredPlans.map((c, idx) => {
                    const used = usageByClient[c.id] ?? 0;
                    const limit = c.limite_cortes || 0;
                    const isAtLimit = used >= (limit || Infinity);
                    const percentage =
                      limit > 0 ? Math.min(Math.round((used / limit) * 100), 100) : 0;
                    const isPaused = c.plano === "Pausado";
                    const isLastRow = idx === filteredPlans.length - 1;

                    return (
                      <tr
                        key={c.id}
                        className="h-[48px] bg-table-body"
                      >
                        <td className={cn("excel-cell", isLastRow && "rounded-bl-[20px]")}>
                          <Link
                            href={`/clientes/${c.id}`}
                            className={cn(
                              "flex items-center px-4 h-[48px] text-[14px] leading-5 font-bold hover:opacity-80 truncate transition-opacity uppercase min-w-0",
                              isPaused ? "text-label-tertiary" : "text-label"
                            )}
                          >
                            <span className="truncate">{c.nome}</span>
                          </Link>
                        </td>

                        <td className="excel-cell">
                          <PremiumSelector
                            value={c.plano || ""}
                            options={[
                              ...PLAN_TYPES.map((p) => ({
                                value: p,
                                label: `Plano ${p.toLowerCase()}`,
                              })),
                              { value: "Pausado", label: "Pausado" },
                            ]}
                            onSelect={(val) =>
                              updateMutation.mutate({ id: c.id, data: { plano: val } })
                            }
                            flat
                            ariaLabel={`Modalidade do plano de ${c.nome}`}
                            className={cn("uppercase font-bold", isPaused ? "text-status-warning" : "text-label")}
                          />
                        </td>

                        <td className="excel-cell max-w-[260px]">
                          <InlineInput
                            flat
                            value={c.observacoes_plano || ""}
                            placeholder="---"
                            onSave={(v) =>
                              updateMutation.mutate({
                                id: c.id,
                                data: { observacoes_plano: v },
                              })
                            }
                            className={cn(
                              "text-[13px] italic hover:text-label normal-case placeholder:normal-case",
                              isPaused ? "text-label-tertiary" : "text-label-secondary"
                            )}
                          />
                        </td>

                        <td className="excel-cell">
                          <div className="px-3 py-1 flex flex-col gap-1 w-[144px]">
                            <div className="flex items-center justify-between gap-2 text-[12px] leading-4 tabular-nums">
                              <div className="flex items-center gap-1">
                                <span
                                  className={cn(
                                    "font-bold",
                                    isAtLimit
                                      ? "text-status-danger"
                                      : isPaused
                                        ? "text-label-tertiary"
                                        : "text-label"
                                  )}
                                >
                                  {used}
                                </span>
                                <span className="text-label-tertiary">/</span>
                                <InlineInput
                                  type="number"
                                  value={limit}
                                  onSave={(v) =>
                                    updateMutation.mutate({
                                      id: c.id,
                                      data: { limite_cortes: parseInt(v, 10) || 0 },
                                    })
                                  }
                                  className="text-label-secondary font-bold p-0 w-8 min-h-0 h-auto text-[12px] tabular-nums bg-transparent hover:bg-transparent border-0"
                                />
                              </div>
                              <span className="text-label-tertiary font-bold">{percentage}%</span>
                            </div>
                            <div
                              className="w-full h-[4px] rounded-full bg-surface-elevated overflow-hidden"
                              role="progressbar"
                              aria-label={`Uso do plano de ${c.nome}`}
                              aria-valuenow={percentage}
                              aria-valuemin={0}
                              aria-valuemax={100}
                            >
                              <div
                                className={cn(
                                  "h-full rounded-full transition-[width] duration-150 ease-out",
                                  isAtLimit ? "bg-status-danger" : "bg-tint"
                                )}
                                style={{ width: `${percentage}%` }}
                              />
                            </div>
                          </div>
                        </td>

                        <td className="excel-cell text-right">
                          <div className="flex items-center justify-end h-full tabular-nums">
                            <InlineInput
                              flat
                              allowMath
                              type="number"
                              prefix="R$"
                              value={Number(c.valor_plano ?? 0).toFixed(2)}
                              onSave={(v) =>
                                updateMutation.mutate({
                                  id: c.id,
                                  data: {
                                    valor_plano:
                                      parseFloat(String(v).replace(",", ".")) || 0,
                                  },
                                })
                              }
                              className={cn(
                                "justify-end text-right text-[14px] font-bold tabular-nums",
                                isPaused ? "text-label-tertiary" : "text-label"
                              )}
                            />
                          </div>
                        </td>

                        <td className={cn("px-4 py-1 text-right", isLastRow && "rounded-br-[20px]")}>
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                setCalculatorTarget({
                                  mode: "client",
                                  id: String(c.id),
                                  nome: c.nome,
                                })
                              }
                              aria-label={`Calcular plano de ${c.nome}`}
                              title="Calcular plano"
                              className="w-8 h-8 rounded-full inline-flex items-center justify-center border-0 bg-surface-subtle hover:bg-surface-elevated text-label-secondary hover:text-label transition-all duration-150 active:scale-[0.97] shrink-0 cursor-pointer"
                            >
                              <Calculator size={14} strokeWidth={1.75} aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleStatus(c)}
                              aria-label={
                                isPaused
                                  ? `Ativar assinatura de ${c.nome}`
                                  : `Pausar assinatura de ${c.nome}`
                              }
                              title={isPaused ? "Ativar plano" : "Pausar plano"}
                              className={cn(
                                "w-8 h-8 rounded-full inline-flex items-center justify-center border-0 transition-all duration-150 active:scale-[0.97] shrink-0 cursor-pointer",
                                isPaused
                                  ? "bg-tint text-on-tint hover:opacity-90"
                                  : "bg-surface-elevated text-label hover:opacity-85"
                              )}
                            >
                              {isPaused ? (
                                <Play size={14} fill="currentColor" aria-hidden="true" />
                              ) : (
                                <Pause size={14} fill="currentColor" aria-hidden="true" />
                              )}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      <Modal
        isOpen={isModalOpen}
        onClose={() => {
          if (!calculatorTarget) setIsModalOpen(false);
        }}
        title="Novo assinante"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const formData = new FormData(e.currentTarget);
            const data: any = {
              nome: String(formData.get("nome")),
              plano: String(formData.get("plano")),
              plano_pagamento: new Date().toISOString().split("T")[0],
              limite_cortes: parseInt(String(formData.get("limite_cortes"))) || 99,
              valor_plano: parseFloat(String(formData.get("valor_plano"))) || 0,
              ...(modalPlanObs ? { observacoes_plano: modalPlanObs } : {}),
            };
            saveMutation.mutate(data);
          }}
          className="flex flex-col gap-3.5 py-1 w-full"
        >
          <div className="figma-form-group">
            <label htmlFor="plan-client" className="figma-form-label">
              Cliente
            </label>
            <AutocompleteInput
              value={editingPlan?.nome || ""}
              onChange={(v) =>
                setEditingPlan((prev: any) => ({ ...prev, nome: v }))
              }
              suggestions={clients.map((c) => ({
                id: c.nome,
                label: c.nome,
                value: c,
              }))}
              onSelect={(v) =>
                setEditingPlan((prev: any) => ({ ...prev, nome: v.label }))
              }
              placeholder="Buscar ou digitar nome..."
              inputClassName="figma-form-input"
            />
            <input
              id="plan-client"
              type="hidden"
              name="nome"
              value={editingPlan?.nome || ""}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="figma-form-group">
              <span className="figma-form-label">Modalidade</span>
              <PremiumSelector
                name="plano"
                value={modalPlan}
                onSelect={setModalPlan}
                options={PLAN_TYPES.map((p) => ({
                  value: p,
                  label: `Plano ${p.toLowerCase()}`,
                }))}
                fullWidth
                ariaLabel="Tipo de plano"
              />
            </div>
            <div className="figma-form-group">
              <label htmlFor="plan-limit" className="figma-form-label">
                Cortes no ciclo
              </label>
              <input
                id="plan-limit"
                type="number"
                name="limite_cortes"
                value={modalLimit}
                onChange={(e) => setModalLimit(e.target.value)}
                className="figma-form-input tabular-nums"
              />
            </div>
          </div>

          <div className="figma-form-group">
            <div className="figma-form-label-row">
              <label htmlFor="plan-value" className="figma-form-label">
                Valor do plano (R$)
              </label>
              <button
                type="button"
                onClick={() => setCalculatorTarget({ mode: "modal" })}
                className="inline-flex items-center gap-1 h-7 px-2.5 rounded-full bg-surface-subtle hover:bg-surface-elevated text-[11px] font-bold text-label border-0 transition-colors cursor-pointer"
              >
                <Calculator size={13} strokeWidth={1.75} aria-hidden="true" />
                <span>Calcular</span>
              </button>
            </div>
            <input
              id="plan-value"
              type="number"
              step="0.01"
              name="valor_plano"
              placeholder="0,00"
              value={modalValue}
              onChange={(e) => setModalValue(e.target.value)}
              required
              className="figma-form-input tabular-nums"
            />
          </div>

          <button
            type="submit"
            disabled={saveMutation.isPending}
            className="figma-form-button-save"
          >
            {saveMutation.isPending ? "Processando..." : "Salvar"}
          </button>
        </form>
      </Modal>

      <PlanCalculatorModal
        isOpen={Boolean(calculatorTarget)}
        clientName={
          calculatorTarget?.mode === "client"
            ? calculatorTarget.nome
            : undefined
        }
        onClose={() => setCalculatorTarget(null)}
        onApply={({ totalValue, summary }) => {
          if (calculatorTarget?.mode === "modal") {
            setModalValue(totalValue.toFixed(2));
            setModalPlanObs(summary);
          } else if (calculatorTarget?.mode === "client") {
            updateMutation.mutate({
              id: calculatorTarget.id,
              data: {
                valor_plano: totalValue,
                observacoes_plano: summary,
              },
            });
          }
          setCalculatorTarget(null);
        }}
      />
    </div>
  );
}
