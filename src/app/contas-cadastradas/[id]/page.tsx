"use client";

import { useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { ChevronLeft, Trash2, History } from "lucide-react";
import {
  useExpenses,
  useRegisteredAccounts,
  useSupabase,
} from "@/hooks/use-data";
import { cn, formatCurrency } from "@/lib/utils";
import { InlineInput } from "@/components/shared/inline-input";
import { PremiumSelector } from "@/components/shared/premium-selector";

const ACCOUNT_TYPES = ["Cartão", "Conta fixa", "DAS MEI", "Outros"];

function AccountProfileSkeleton() {
  return (
    <div className="w-full px-4 sm:px-6 pt-4 md:pt-5 pb-6 space-y-4 animate-pulse">
      <div className="bg-surface rounded-[16px] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-2 flex-1">
          <div className="h-6 w-52 rounded-[8px] bg-surface-subtle" />
          <div className="h-3.5 w-44 rounded-[6px] bg-surface-subtle" />
          <div className="h-3.5 w-60 rounded-[6px] bg-surface-subtle" />
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <div className="h-8 w-28 rounded-full bg-surface-subtle" />
          <div className="h-8 w-32 rounded-full bg-surface-subtle" />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="h-[88px] rounded-[16px] bg-surface p-3.5 md:p-4 flex flex-col justify-between"
          >
            <div className="h-3.5 w-24 rounded-[6px] bg-surface-subtle" />
            <div className="h-6 w-28 rounded-[8px] bg-surface-subtle" />
          </div>
        ))}
      </div>

      <div className="bg-surface rounded-[16px] p-4 space-y-2.5">
        <div className="h-4 w-44 rounded-[6px] bg-surface-subtle" />
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-[60px] rounded-[14px] bg-surface-row" />
        ))}
      </div>
    </div>
  );
}

export default function ContaCadastradaDetailPage() {
  const params = useParams();
  const router = useRouter();
  const queryClient = useQueryClient();
  const supabase = useSupabase();

  const rawId = Array.isArray(params?.id) ? params.id[0] : params?.id;
  const accountId = Number(rawId);

  const { data: accounts = [], isLoading: loadingAccounts } = useRegisteredAccounts();
  const { data: allExpenses = [] } = useExpenses();

  const [confirmingDeleteId, setConfirmingDeleteId] = useState<number | null>(null);

  const account = useMemo(
    () => accounts.find((a) => a.id === accountId),
    [accounts, accountId]
  );

  const accountExpenses = useMemo(() => {
    if (!account) return [];
    const targetDesc = account.descricao.trim().toUpperCase();
    return allExpenses
      .filter(
        (e) =>
          e.conta_id === account.id ||
          (targetDesc !== "" && e.descricao.trim().toUpperCase() === targetDesc)
      )
      .sort((a, b) => {
        const keyA = a.data_vencimento || `${a.competencia}-01`;
        const keyB = b.data_vencimento || `${b.competencia}-01`;
        if (keyA !== keyB) return keyB.localeCompare(keyA);
        return b.id - a.id;
      });
  }, [allExpenses, account]);

  const stats = useMemo(() => {
    let totalPaid = 0;
    let totalPending = 0;
    for (const exp of accountExpenses) {
      if (exp.pago) {
        totalPaid += exp.valor;
      } else {
        totalPending += exp.valor;
      }
    }
    return {
      totalPaid,
      totalPending,
      totalCount: accountExpenses.length,
      totalAll: totalPaid + totalPending,
    };
  }, [accountExpenses]);

  const lastPaidId = useMemo(() => {
    const latestPaid = accountExpenses.find((e) => e.pago);
    return latestPaid ? latestPaid.id : null;
  }, [accountExpenses]);

  const updateAccountMutation = useMutation({
    mutationFn: async (updates: {
      descricao?: string;
      tipo?: string;
      titular?: string | null;
      dia_vencimento?: number | null;
      observacao?: string | null;
    }) => {
      const { error } = await supabase
        .from("contas_cadastradas")
        .update(updates)
        .eq("id", accountId);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["registered_accounts"] });
    },
  });

  const updateExpenseMutation = useMutation({
    mutationFn: async ({
      id,
      updates,
    }: {
      id: number;
      updates: {
        descricao?: string;
        valor?: number;
        pago?: boolean;
        data_pagamento?: string | null;
        observacoes?: string | null;
      };
    }) => {
      const { error } = await supabase
        .from("saidas")
        .update(updates)
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["expenses"] });
    },
  });

  const deleteExpenseMutation = useMutation({
    mutationFn: async (id: number) => {
      const { error } = await supabase.from("saidas").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["expenses"] });
      setConfirmingDeleteId(null);
    },
  });

  const handleDeleteClick = (e: React.MouseEvent, id: number) => {
    e.stopPropagation();
    if (confirmingDeleteId !== id) {
      setConfirmingDeleteId(id);
      setTimeout(() => {
        setConfirmingDeleteId((prev) => (prev === id ? null : prev));
      }, 4000);
    } else {
      deleteExpenseMutation.mutate(id);
    }
  };

  if (loadingAccounts) {
    return <AccountProfileSkeleton />;
  }

  if (!account) {
    return (
      <div className="w-full px-4 sm:px-6 pt-6 space-y-4">
        <div className="bg-surface rounded-[16px] p-8 text-center space-y-3 border-0">
          <p className="text-[16px] font-semibold text-label">
            Conta não encontrada
          </p>
          <Link
            href="/contas-cadastradas"
            className="inline-flex items-center justify-center h-9 px-4 rounded-full bg-surface-subtle hover:bg-surface-elevated text-label text-[13px] font-medium"
          >
            Voltar para contas cadastradas
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full px-4 sm:px-6 pt-4 md:pt-5 pb-6 space-y-4">
      <main className="flex flex-col gap-4">
        {/* Account Header Card */}
        <section
          aria-label="Dados da conta cadastrada"
          className="bg-surface rounded-[16px] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-0"
        >
          <div className="flex items-start gap-3 flex-1 min-w-0">
            <Link
              href="/contas-cadastradas"
              aria-label="Voltar para contas cadastradas"
              title="Voltar para contas cadastradas"
              className="w-8 h-8 rounded-full bg-surface-subtle hover:bg-surface-elevated text-label-secondary hover:text-label flex items-center justify-center shrink-0 transition-colors duration-150 mt-0.5"
            >
              <ChevronLeft size={16} strokeWidth={1.75} />
            </Link>

            <div className="flex flex-col gap-1 flex-1 min-w-0">
              <div className="min-w-0 max-w-full">
                <InlineInput
                  value={account.descricao}
                  onSave={(v) => {
                    const trimmed = v.trim();
                    if (trimmed) updateAccountMutation.mutate({ descricao: trimmed });
                  }}
                  className="text-[20px] leading-[26px] tracking-[-0.02em] font-semibold text-label bg-transparent p-0 rounded-[8px] hover:bg-surface-subtle transition-colors duration-150 h-auto min-h-[28px] w-full border-0"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2.5 text-[12px] leading-4 font-medium text-label-secondary tabular-nums">
                <div className="inline-flex items-center">
                  <InlineInput
                    value={account.titular || ""}
                    placeholder="Adicionar titular..."
                    onSave={(v) =>
                      updateAccountMutation.mutate({ titular: v.trim() || null })
                    }
                    className="p-0 text-[12px] text-label-secondary font-medium h-auto min-h-[22px] w-auto bg-transparent border-0"
                  />
                </div>
                <span className="text-label-tertiary">·</span>
                <div className="inline-flex items-center gap-1">
                  <span>Vencimento dia</span>
                  <InlineInput
                    type="number"
                    value={account.dia_vencimento ? String(account.dia_vencimento) : ""}
                    placeholder="00"
                    onSave={(v) => {
                      const trimmed = v.trim();
                      if (!trimmed) {
                        updateAccountMutation.mutate({ dia_vencimento: null });
                        return;
                      }
                      const num = parseInt(trimmed, 10);
                      if (Number.isInteger(num) && num >= 1 && num <= 31) {
                        updateAccountMutation.mutate({ dia_vencimento: num });
                      }
                    }}
                    className="p-0 text-[12px] text-label-secondary font-medium tabular-nums h-auto min-h-[22px] w-10 bg-transparent border-0"
                  />
                </div>
              </div>

              <InlineInput
                value={account.observacao || ""}
                placeholder="Adicionar observação da conta..."
                onSave={(v) =>
                  updateAccountMutation.mutate({ observacao: v.trim() || null })
                }
                className="text-[13px] leading-5 italic text-label-secondary font-normal normal-case placeholder:normal-case p-0 hover:text-label transition-colors duration-150 h-auto min-h-[24px] w-full max-w-full bg-transparent border-0"
              />
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 pl-11 sm:pl-0">
            <PremiumSelector
              value={account.tipo || "Outros"}
              options={ACCOUNT_TYPES.map((t) => ({ value: t, label: t }))}
              onSelect={(val) => updateAccountMutation.mutate({ tipo: val })}
              ariaLabel="Tipo da conta"
              className="h-8 px-3 rounded-full bg-surface-subtle hover:bg-surface-elevated text-[12px] font-semibold text-label border-0"
            />

            <Link
              href="/saidas"
              className="inline-flex items-center justify-center h-8 px-3 rounded-full bg-surface-subtle hover:bg-surface-elevated text-label text-[12px] font-medium border-0 transition-colors duration-150 active:scale-[0.97] whitespace-nowrap"
            >
              Planilha de saídas
            </Link>
          </div>
        </section>

        {/* 3 KPI Cards */}
        <section
          aria-label="Métricas da conta"
          className="grid grid-cols-1 md:grid-cols-3 gap-3 items-stretch"
        >
          <article className="bg-surface rounded-[16px] p-3.5 md:p-4 flex flex-col justify-between gap-1.5 border-0">
            <span className="text-[12px] leading-4 font-medium text-label-secondary">
              Total pago
            </span>
            <p className="text-[20px] leading-[26px] tracking-[-0.02em] font-semibold text-status-success tabular-nums">
              {formatCurrency(stats.totalPaid)}
            </p>
          </article>

          <article className="bg-surface rounded-[16px] p-3.5 md:p-4 flex flex-col justify-between gap-1.5 border-0">
            <span className="text-[12px] leading-4 font-medium text-label-secondary">
              Falta pagar
            </span>
            <p className="text-[20px] leading-[26px] tracking-[-0.02em] font-semibold text-label-secondary tabular-nums">
              {formatCurrency(stats.totalPending)}
            </p>
          </article>

          <article className="bg-surface rounded-[16px] p-3.5 md:p-4 flex flex-col justify-between gap-1.5 border-0">
            <span className="text-[12px] leading-4 font-medium text-label-secondary">
              Total de lançamentos
            </span>
            <p className="text-[20px] leading-[26px] tracking-[-0.02em] font-semibold text-label tabular-nums">
              {stats.totalCount}{" "}
              <span className="text-[13px] font-medium text-label-tertiary">
                · {formatCurrency(stats.totalAll)}
              </span>
            </p>
          </article>
        </section>

        {/* Expenses Timeline Card */}
        <section
          aria-label="Histórico de saídas"
          className="bg-surface rounded-[16px] p-4 flex flex-col gap-3 border-0"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-baseline gap-2">
              <h2 className="text-[15px] leading-5 tracking-[-0.01em] font-semibold text-label">
                Histórico de saídas
              </h2>
              <span className="text-[12px] font-medium text-label-tertiary tabular-nums">
                {accountExpenses.length}{" "}
                {accountExpenses.length === 1 ? "registro" : "registros"}
              </span>
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            {accountExpenses.length === 0 ? (
              <div className="bg-surface-row rounded-[12px] py-8 px-4 text-center flex flex-col items-center gap-1.5 border-0">
                <div className="w-8 h-8 rounded-[10px] bg-surface-subtle flex items-center justify-center text-label-tertiary mb-0.5">
                  <History size={16} strokeWidth={1.75} />
                </div>
                <p className="text-[13px] font-medium text-label-secondary">
                  Nenhum lançamento registrado
                </p>
                <p className="text-[12px] text-label-tertiary">
                  Os lançamentos desta conta na planilha de saídas aparecerão aqui.
                </p>
              </div>
            ) : (
              accountExpenses.map((exp) => {
                const isLastPaid = exp.id === lastPaidId;
                const parsedDate = exp.data_vencimento
                  ? parseISO(exp.data_vencimento)
                  : parseISO(`${exp.competencia}-01`);

                const handleCardClick = (e: React.MouseEvent) => {
                  const target = e.target as HTMLElement;
                  if (target.closest("input, button, select, [role='button'], .interactive")) {
                    return;
                  }
                  router.push(`/saidas?mes=${exp.competencia}`);
                };

                return (
                  <div
                    key={exp.id}
                    onClick={handleCardClick}
                    title={isLastPaid ? "Último pagamento" : undefined}
                    className={cn(
                      "rounded-[14px] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 transition-colors duration-150 cursor-pointer border-0",
                      isLastPaid
                        ? "bg-surface-elevated hover:bg-[#323238]"
                        : "bg-surface-row hover:bg-surface-subtle"
                    )}
                  >
                    <div className="flex items-center gap-4 min-w-0 flex-1 w-full">
                      <div className="w-11 h-11 rounded-[12px] bg-surface flex flex-col items-center justify-center shrink-0 tabular-nums leading-none">
                        <span className="text-[15px] font-semibold text-label">
                          {exp.data_vencimento ? format(parsedDate, "dd") : "—"}
                        </span>
                        <span className="text-[10px] font-semibold text-label-tertiary mt-0.5 uppercase">
                          {format(parsedDate, "MMM", { locale: ptBR })
                            .replace(".", "")
                            .toUpperCase()}
                        </span>
                      </div>

                      <div
                        className="shrink-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            const nextPaid = !exp.pago;
                            updateExpenseMutation.mutate({
                              id: exp.id,
                              updates: {
                                pago: nextPaid,
                                data_pagamento: nextPaid
                                  ? format(new Date(), "yyyy-MM-dd")
                                  : null,
                              },
                            });
                          }}
                          className={cn(
                            "h-7 px-2.5 rounded-[8px] bg-surface-subtle hover:bg-surface-elevated text-[11px] font-semibold border-0 transition-colors cursor-pointer whitespace-nowrap",
                            exp.pago ? "text-status-success" : "text-label-tertiary"
                          )}
                        >
                          {exp.pago ? "Paga" : "Em aberto"}
                        </button>
                      </div>

                      <div
                        className="flex-1 min-w-0 flex flex-col items-start"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <InlineInput
                          value={exp.descricao}
                          onSave={(v) => {
                            const trimmed = v.trim();
                            if (trimmed) {
                              updateExpenseMutation.mutate({
                                id: exp.id,
                                updates: { descricao: trimmed },
                              });
                            }
                          }}
                          className="text-[14px] leading-5 font-semibold text-label h-auto min-h-[22px] w-auto max-w-full border-0"
                        />
                        <InlineInput
                          value={exp.observacoes || ""}
                          placeholder="Adicionar observação..."
                          onSave={(v) =>
                            updateExpenseMutation.mutate({
                              id: exp.id,
                              updates: { observacoes: v.trim() || null },
                            })
                          }
                          className="text-[11px] sm:text-[12px] leading-4 italic text-label-tertiary normal-case placeholder:normal-case truncate max-w-full p-0 bg-transparent h-auto min-h-[18px] text-left border-0"
                        />
                      </div>
                    </div>

                    <div
                      className="flex items-center justify-end gap-4 sm:gap-6 w-full sm:w-auto shrink-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <span className="text-[12px] text-label-tertiary tabular-nums">
                        {exp.data_pagamento
                          ? `Pago em ${format(parseISO(exp.data_pagamento), "dd/MM/yyyy")}`
                          : "Sem pagamento"}
                      </span>

                      <div className="flex items-baseline gap-1 text-label tabular-nums">
                        <span className="text-[12px] font-medium text-label-tertiary">
                          R$
                        </span>
                        <InlineInput
                          type="number"
                          allowMath
                          value={exp.valor.toString()}
                          onSave={(v) =>
                            updateExpenseMutation.mutate({
                              id: exp.id,
                              updates: { valor: parseFloat(v) || 0 },
                            })
                          }
                          className="text-[16px] leading-5 font-semibold text-label p-0 bg-transparent h-auto min-h-[24px] w-16 tabular-nums border-0"
                        />
                      </div>

                      <button
                        type="button"
                        aria-label={
                          confirmingDeleteId === exp.id
                            ? "Confirmar exclusão do lançamento"
                            : "Excluir lançamento"
                        }
                        onClick={(e) => handleDeleteClick(e, exp.id)}
                        className={cn(
                          "w-9 h-9 rounded-[10px] border-0 transition-colors duration-150 active:scale-[0.97] shrink-0 flex items-center justify-center cursor-pointer",
                          confirmingDeleteId === exp.id
                            ? "bg-status-danger text-on-tint"
                            : "bg-surface-subtle hover:bg-surface-elevated text-label-secondary hover:text-status-danger"
                        )}
                      >
                        {confirmingDeleteId === exp.id ? (
                          <span className="font-semibold text-[13px] leading-none">
                            ?
                          </span>
                        ) : (
                          <Trash2 size={15} strokeWidth={1.75} />
                        )}
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
