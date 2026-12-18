"use client";

import { Suspense, useMemo, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { addMonths, format, subMonths } from "date-fns";
import { ptBR } from "date-fns/locale";
import { ChevronLeft, ChevronRight, Plus, X } from "lucide-react";
import {
  useExpenses,
  useRegisteredAccounts,
  useSupabase,
  type Expense,
  type RegisteredAccount,
} from "@/hooks/use-data";
import {
  cn,
  formatCurrency,
  formatDateBR,
  normalizeText,
  parseDateBR,
} from "@/lib/utils";
import { InlineInput } from "@/components/shared/inline-input";
import { InlineAutocomplete } from "@/components/shared/inline-autocomplete";
import { type Suggestion } from "@/components/shared/autocomplete-input";
import { ExpandableSearch } from "@/components/shared/expandable-search";

type StatusFilter = "todas" | "abertas" | "pagas";

function appendHolderSuffix(descricao: string, titular: string | null | undefined): string {
  const trimmedDesc = descricao.trim();
  const trimmedHolder = (titular || "").trim();
  if (!trimmedDesc || !trimmedHolder) return trimmedDesc;
  if (normalizeText(trimmedDesc).endsWith(normalizeText(` - ${trimmedHolder}`))) {
    return trimmedDesc;
  }
  return `${trimmedDesc} - ${trimmedHolder}`;
}

function buildDueDateForAccount(account: RegisteredAccount | undefined, monthDate: Date): string | null {
  if (!account?.dia_vencimento) return null;
  const year = monthDate.getFullYear();
  const monthIndex = monthDate.getMonth();
  const lastDay = new Date(year, monthIndex + 1, 0).getDate();
  const clampedDay = Math.min(Math.max(account.dia_vencimento, 1), lastDay);
  return `${String(year).padStart(4, "0")}-${String(monthIndex + 1).padStart(2, "0")}-${String(clampedDay).padStart(2, "0")}`;
}

function SaidasSkeleton() {
  return (
    <div className="w-full px-4 sm:px-6 pt-6 md:pt-8 pb-8 space-y-6 animate-pulse">
      <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4 pr-14 md:pr-0">
        <div className="space-y-2">
          <div className="h-8 w-48 rounded-[10px] bg-surface-subtle" />
          <div className="h-4 w-72 rounded-[6px] bg-surface" />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="h-[44px] md:h-[40px] w-[44px] md:w-[40px] rounded-full bg-surface-subtle" />
          <div className="h-[44px] md:h-[40px] w-[240px] rounded-[14px] bg-surface-subtle" />
          <div className="h-[44px] md:h-[40px] w-[190px] rounded-full bg-surface-subtle" />
          <div className="h-[44px] md:h-[40px] w-[110px] rounded-full bg-surface-subtle" />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-[96px] rounded-[16px] bg-surface p-4" />
        ))}
      </div>

      <div className="rounded-[20px] bg-system-bg overflow-hidden">
        <div className="h-[40px] bg-table-header" />
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="h-[44px] bg-table-body" />
        ))}
      </div>
    </div>
  );
}

function SaidasContent({ initialMes }: { initialMes: string }) {
  const queryClient = useQueryClient();
  const supabase = useSupabase();

  const [selectedMonth, setSelectedMonth] = useState<Date>(() => {
    if (initialMes && /^\d{4}-\d{2}$/.test(initialMes)) {
      const [y, m] = initialMes.split("-").map(Number);
      return new Date(y, m - 1, 1);
    }
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });

  const competencia = useMemo(() => format(selectedMonth, "yyyy-MM"), [selectedMonth]);

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("todas");
  const [draftRows, setDraftRows] = useState<Array<{ key: string }>>([]);
  const tbodyRef = useRef<HTMLTableSectionElement>(null);

  const handleChangeMonth = (next: Date) => {
    setSelectedMonth(next);
    setDraftRows([]);
  };

  const { data: expenses = [], isLoading } = useExpenses(competencia);
  const { data: registeredAccounts = [] } = useRegisteredAccounts();

  const accountById = useMemo(() => {
    const map = new Map<number, RegisteredAccount>();
    for (const acc of registeredAccounts) {
      map.set(acc.id, acc);
    }
    return map;
  }, [registeredAccounts]);

  const accountSuggestions = useMemo<Suggestion<string>[]>(() => {
    return registeredAccounts.map((acc) => {
      const fullLabel = appendHolderSuffix(acc.descricao, acc.titular);
      return {
        id: String(acc.id),
        label: fullLabel,
        subLabel: acc.dia_vencimento
          ? `Dia ${String(acc.dia_vencimento).padStart(2, "0")}`
          : acc.tipo,
        value: fullLabel,
      };
    });
  }, [registeredAccounts]);

  const findAccountForInput = (
    input: string,
    selectedItem?: Suggestion<string>
  ): RegisteredAccount | undefined => {
    if (selectedItem?.id) {
      const byId = registeredAccounts.find(
        (a) => String(a.id) === selectedItem.id
      );
      if (byId) return byId;
    }
    const norm = normalizeText(input.trim());
    if (!norm) return undefined;
    return registeredAccounts.find(
      (a) =>
        normalizeText(a.descricao.trim()) === norm ||
        normalizeText(appendHolderSuffix(a.descricao, a.titular)) === norm
    );
  };

  const upsertMutation = useMutation({
    mutationFn: async ({
      id,
      updates,
      draftKey,
    }: {
      id?: number;
      updates: Partial<Omit<Expense, "id" | "created_at">>;
      draftKey?: string;
    }) => {
      if (id) {
        const { error } = await supabase
          .from("saidas")
          .update(updates)
          .eq("id", id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("saidas").insert([
          {
            competencia,
            conta_id: updates.conta_id ?? null,
            data_vencimento: updates.data_vencimento ?? null,
            descricao: updates.descricao ?? "",
            valor: updates.valor ?? 0,
            pago: updates.pago ?? false,
            data_pagamento: updates.data_pagamento ?? null,
            observacoes: updates.observacoes ?? null,
          },
        ]);
        if (error) throw error;
      }
      return draftKey;
    },
    onSuccess: (draftKey) => {
      if (draftKey) {
        setDraftRows((prev) => prev.filter((r) => r.key !== draftKey));
      }
      queryClient.invalidateQueries({ queryKey: ["expenses"] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      const { error } = await supabase.from("saidas").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["expenses"] });
    },
  });

  const filteredExpenses = useMemo(() => {
    const q = normalizeText(searchQuery.trim());
    return expenses.filter((exp) => {
      const linked = exp.conta_id ? accountById.get(exp.conta_id) : undefined;
      const displayDesc = appendHolderSuffix(exp.descricao, linked?.titular);
      const matchesSearch =
        !q ||
        normalizeText(displayDesc).includes(q) ||
        normalizeText(formatDateBR(exp.data_vencimento)).includes(q);
      const matchesStatus =
        statusFilter === "todas" ||
        (statusFilter === "pagas" && exp.pago) ||
        (statusFilter === "abertas" && !exp.pago);
      return matchesSearch && matchesStatus;
    });
  }, [expenses, searchQuery, statusFilter, accountById]);

  const kpis = useMemo(() => {
    let paidSum = 0;
    let paidCount = 0;
    let pendingSum = 0;
    let pendingCount = 0;
    let totalCount = 0;

    for (const exp of expenses) {
      if (exp.valor > 0 || exp.descricao.trim() !== "") {
        totalCount++;
      }
      if (exp.pago) {
        paidSum += exp.valor;
        paidCount++;
      } else {
        pendingSum += exp.valor;
        pendingCount++;
      }
    }

    return {
      paidSum,
      paidCount,
      pendingSum,
      pendingCount,
      totalSum: paidSum + pendingSum,
      totalCount,
    };
  }, [expenses]);

  const handleAddDraftRow = () => {
    setDraftRows((prev) => [
      ...prev,
      { key: `draft-${Date.now()}-${Math.random().toString(36).slice(2, 6)}` },
    ]);
  };

  if (isLoading) {
    return <SaidasSkeleton />;
  }

  const allRows: Array<{ expense?: Expense; draftKey?: string; key: string }> = [
    ...filteredExpenses.map((expense) => ({
      expense,
      key: `exp-${expense.id}`,
    })),
    ...draftRows.map((d) => ({
      draftKey: d.key,
      key: d.key,
    })),
  ];

  const handleTableKeyDown = (e: React.KeyboardEvent<HTMLTableSectionElement>) => {
    if (
      e.key !== "ArrowUp" &&
      e.key !== "ArrowDown" &&
      e.key !== "ArrowLeft" &&
      e.key !== "ArrowRight"
    ) {
      return;
    }

    const target = e.target as HTMLElement;
    const cell = target.closest("td[data-row][data-col]") as HTMLElement | null;
    if (!cell) return;

    const row = Number(cell.dataset.row);
    const col = Number(cell.dataset.col);
    if (!Number.isFinite(row) || !Number.isFinite(col)) return;

    if (target instanceof HTMLInputElement) {
      if (
        (e.key === "ArrowUp" || e.key === "ArrowDown") &&
        target.getAttribute("aria-expanded") === "true"
      ) {
        return;
      }
      if (
        e.key === "ArrowLeft" &&
        target.selectionStart !== null &&
        (target.selectionStart !== 0 || target.selectionEnd !== 0)
      ) {
        return;
      }
      if (
        e.key === "ArrowRight" &&
        target.selectionStart !== null &&
        (target.selectionStart !== target.value.length ||
          target.selectionEnd !== target.value.length)
      ) {
        return;
      }
    }

    const maxRow = allRows.length;
    let nextRow = row;
    let nextCol = col;

    if (e.key === "ArrowUp") nextRow = Math.max(0, row - 1);
    else if (e.key === "ArrowDown") nextRow = Math.min(maxRow, row + 1);
    else if (e.key === "ArrowLeft") nextCol = row === maxRow ? 0 : Math.max(0, col - 1);
    else if (e.key === "ArrowRight") nextCol = row === maxRow ? 0 : Math.min(5, col + 1);

    if (nextRow === maxRow) nextCol = 0;
    if (nextRow === row && nextCol === col) return;

    e.preventDefault();

    const focusTarget = () => {
      const nextCell = tbodyRef.current?.querySelector(
        `td[data-row="${nextRow}"][data-col="${nextCol}"]`
      );
      const focusable = nextCell?.querySelector("button, input") as HTMLElement | null;
      focusable?.focus();
    };

    if (target instanceof HTMLInputElement) {
      target.blur();
      requestAnimationFrame(focusTarget);
    } else {
      focusTarget();
    }
  };

  const handleSaveDueDate = (
    expense: Expense | undefined,
    draftKey: string | undefined,
    val: string
  ) => {
    const trimmed = val.trim();
    if (!trimmed) {
      if (expense?.id) {
        upsertMutation.mutate({
          id: expense.id,
          updates: { data_vencimento: null },
        });
      }
      return;
    }
    const parsed = parseDateBR(
      trimmed,
      selectedMonth.getFullYear(),
      selectedMonth.getMonth() + 1
    );
    if (!parsed) return;
    upsertMutation.mutate({
      id: expense?.id,
      draftKey,
      updates: { data_vencimento: parsed },
    });
  };

  const handleSaveDescription = (
    expense: Expense | undefined,
    draftKey: string | undefined,
    val: string,
    selectedItem?: Suggestion<string>
  ) => {
    const trimmed = val.trim();
    if (!trimmed && !expense?.id) return;

    const matched = findAccountForInput(trimmed, selectedItem);
    const updates: Partial<Omit<Expense, "id" | "created_at">> = {
      descricao: matched
        ? appendHolderSuffix(matched.descricao, matched.titular)
        : trimmed,
      conta_id: matched ? matched.id : null,
    };

    if (!expense?.data_vencimento && matched?.dia_vencimento) {
      updates.data_vencimento = buildDueDateForAccount(matched, selectedMonth);
    }

    upsertMutation.mutate({
      id: expense?.id,
      draftKey,
      updates,
    });
  };

  const handleSaveValue = (
    expense: Expense | undefined,
    draftKey: string | undefined,
    val: string
  ) => {
    const numeric = parseFloat(val) || 0;
    if (!expense?.id && numeric === 0) return;
    upsertMutation.mutate({
      id: expense?.id,
      draftKey,
      updates: { valor: numeric },
    });
  };

  const handleTogglePaid = (
    expense: Expense | undefined,
    draftKey: string | undefined,
    isPaid: boolean
  ) => {
    const nextPaid = !isPaid;
    upsertMutation.mutate({
      id: expense?.id,
      draftKey,
      updates: {
        pago: nextPaid,
        data_pagamento: nextPaid ? format(new Date(), "yyyy-MM-dd") : null,
      },
    });
  };

  const handleSavePaidDate = (
    expense: Expense | undefined,
    draftKey: string | undefined,
    val: string
  ) => {
    const trimmed = val.trim();
    if (!trimmed) {
      if (expense?.id) {
        upsertMutation.mutate({
          id: expense.id,
          updates: {
            data_pagamento: null,
            pago: false,
          },
        });
      }
      return;
    }
    const parsed = parseDateBR(
      trimmed,
      selectedMonth.getFullYear(),
      selectedMonth.getMonth() + 1
    );
    if (!parsed) return;
    upsertMutation.mutate({
      id: expense?.id,
      draftKey,
      updates: {
        data_pagamento: parsed,
        pago: true,
      },
    });
  };

  const handleDeleteRow = (
    expense: Expense | undefined,
    draftKey: string | undefined
  ) => {
    if (expense) {
      deleteMutation.mutate(expense.id);
    } else if (draftKey) {
      setDraftRows((prev) => prev.filter((r) => r.key !== draftKey));
    }
  };

  return (
    <div className="w-full px-4 sm:px-6 pt-6 md:pt-8 pb-8 space-y-6">
      {/* Header */}
      <header className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
        <div className="flex flex-col gap-1 shrink-0">
          <h1 className="text-[28px] leading-[34px] tracking-[-0.02em] font-semibold text-label">
            Contas a pagar
          </h1>
          <p className="text-[13px] leading-[18px] text-label-secondary tabular-nums">
            Contas do mês · Clique no status para dar baixa automática
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 flex-1 xl:justify-end">
          <ExpandableSearch
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder="Buscar conta ou cartão..."
            ariaLabel="Buscar conta ou cartão"
          />

          <div
            role="group"
            aria-label="Filtrar por situação"
            className="bg-surface-subtle rounded-[14px] p-1 flex items-center gap-1"
          >
            {(
              [
                { value: "todas", label: "Todas" },
                { value: "abertas", label: "Falta pagar" },
                { value: "pagas", label: "Pagas" },
              ] as const
            ).map((opt) => {
              const isActive = statusFilter === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setStatusFilter(opt.value)}
                  aria-pressed={isActive}
                  className={cn(
                    "h-[36px] md:h-[32px] px-3 rounded-[10px] text-[13px] font-medium border-0 transition-colors duration-150 cursor-pointer whitespace-nowrap",
                    isActive
                      ? "bg-surface-elevated text-label"
                      : "text-label-secondary hover:text-label"
                  )}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <div className="bg-surface-subtle rounded-full p-1 flex items-center gap-1 h-[44px] md:h-[40px]">
            <button
              type="button"
              onClick={() => handleChangeMonth(subMonths(selectedMonth, 1))}
              aria-label="Mês anterior"
              className="w-[36px] h-[36px] md:w-[32px] md:h-[32px] rounded-full flex items-center justify-center text-label-secondary hover:text-label hover:bg-surface-elevated transition-colors duration-150 active:scale-[0.97] border-0 cursor-pointer"
            >
              <ChevronLeft size={16} strokeWidth={1.75} aria-hidden="true" />
            </button>
            <span className="px-3 text-[13px] font-medium text-label tabular-nums whitespace-nowrap">
              {format(selectedMonth, "MMMM yyyy", { locale: ptBR })}
            </span>
            <button
              type="button"
              onClick={() => handleChangeMonth(addMonths(selectedMonth, 1))}
              aria-label="Próximo mês"
              className="w-[36px] h-[36px] md:w-[32px] md:h-[32px] rounded-full flex items-center justify-center text-label-secondary hover:text-label hover:bg-surface-elevated transition-colors duration-150 active:scale-[0.97] border-0 cursor-pointer"
            >
              <ChevronRight size={16} strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>

          <Link
            href="/contas-cadastradas"
            className="inline-flex items-center justify-center h-[44px] md:h-[40px] px-4 rounded-full bg-surface-subtle hover:bg-surface-elevated text-label text-[13px] font-medium border-0 transition-colors duration-150 active:scale-[0.97] whitespace-nowrap"
          >
            Contas
          </Link>
        </div>
      </header>

      <main className="flex flex-col gap-6">
        {/* KPI Cards */}
        <section
          aria-label="Resumo das contas"
          className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3"
        >
          <article className="bg-surface rounded-[16px] p-4 flex flex-col gap-1 border-0">
            <span className="text-[12px] font-medium text-label-secondary">
              Total pago
            </span>
            <span className="text-[20px] leading-[26px] font-semibold text-status-success tabular-nums">
              {formatCurrency(kpis.paidSum)}
            </span>
            <span className="text-[11px] font-medium text-label-tertiary tabular-nums">
              {kpis.paidCount}{" "}
              {kpis.paidCount === 1 ? "conta paga" : "contas pagas"}
            </span>
          </article>

          <article className="bg-surface rounded-[16px] p-4 flex flex-col gap-1 border-0">
            <span className="text-[12px] font-medium text-label-secondary">
              Falta pagar
            </span>
            <span className="text-[20px] leading-[26px] font-semibold text-label-secondary tabular-nums">
              {formatCurrency(kpis.pendingSum)}
            </span>
            <span className="text-[11px] font-medium text-label-tertiary tabular-nums">
              {kpis.pendingCount}{" "}
              {kpis.pendingCount === 1 ? "conta em aberto" : "contas em aberto"}
            </span>
          </article>

          <article className="col-span-2 sm:col-span-1 bg-surface rounded-[16px] p-4 flex flex-col gap-1 border-0">
            <span className="text-[12px] font-medium text-label-secondary">
              Total do mês
            </span>
            <span className="text-[20px] leading-[26px] font-semibold text-label tabular-nums">
              {formatCurrency(kpis.totalSum)}
            </span>
            <span className="text-[11px] font-medium text-label-tertiary tabular-nums">
              {kpis.totalCount}{" "}
              {kpis.totalCount === 1 ? "conta lançada" : "contas lançadas"}
            </span>
          </article>
        </section>

        {/* Excel-style Spreadsheet Table */}
        <section
          aria-label="Planilha de contas a pagar"
          className="bg-system-bg rounded-[20px] p-0"
        >
          <div className="md:hidden flex flex-col gap-2.5">
            {allRows.map(({ expense, draftKey, key }) => {
              const dueLabel = expense ? formatDateBR(expense.data_vencimento) : "";
              const paidLabel = expense ? formatDateBR(expense.data_pagamento) : "";
              const isPaid = expense?.pago ?? false;
              const linkedAccount = expense?.conta_id
                ? accountById.get(expense.conta_id)
                : undefined;
              const displayDesc = expense
                ? appendHolderSuffix(expense.descricao || "", linkedAccount?.titular)
                : "";

              return (
                <article
                  key={key}
                  className="bg-table-body rounded-[16px] p-3.5 flex flex-col gap-2.5"
                >
                  <div className="flex items-center gap-2">
                    <div className="flex-1 min-w-0 min-h-[38px] rounded-[10px] bg-table-header relative focus-within:z-30">
                      <InlineAutocomplete
                        flat
                        value={displayDesc}
                        suggestions={accountSuggestions}
                        placeholder="---"
                        onSave={(val, selectedItem) =>
                          handleSaveDescription(expense, draftKey, val, selectedItem)
                        }
                        className="min-h-[38px] text-[14px] font-bold text-label"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteRow(expense, draftKey)}
                      aria-label={`Excluir ${expense?.descricao || "linha"}`}
                      title="Excluir lançamento"
                      className="w-[38px] h-[38px] rounded-[10px] bg-surface-subtle hover:bg-surface-elevated text-label-tertiary hover:text-status-danger inline-flex items-center justify-center border-0 transition-colors duration-150 shrink-0 cursor-pointer"
                    >
                      <X size={15} strokeWidth={1.75} />
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="flex-1 h-[38px] rounded-[10px] bg-table-header">
                      <InlineInput
                        flat
                        allowMath
                        type="number"
                        prefix={expense ? "R$" : undefined}
                        value={expense ? expense.valor : ""}
                        placeholder="---"
                        onSave={(val) => handleSaveValue(expense, draftKey, val)}
                        className="min-h-0 h-[38px] rounded-[10px] text-[14px] font-bold text-label tabular-nums"
                      />
                    </div>
                    <button
                      type="button"
                      aria-pressed={isPaid}
                      onClick={() => handleTogglePaid(expense, draftKey, isPaid)}
                      className={cn(
                        "h-[38px] px-3.5 rounded-[10px] text-[12px] font-bold border-0 cursor-pointer transition-colors shrink-0",
                        isPaid
                          ? "bg-[#12261a] text-status-success"
                          : "bg-surface-subtle text-label-secondary hover:text-label"
                      )}
                    >
                      {isPaid ? "Paga" : "Em aberto"}
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div className="flex flex-col gap-1">
                      <span className="text-[10px] font-black text-label-tertiary px-1">
                        Vencimento
                      </span>
                      <div className="h-[36px] rounded-[10px] bg-table-header">
                        <InlineInput
                          flat
                          value={dueLabel}
                          placeholder="---"
                          onSave={(val) => handleSaveDueDate(expense, draftKey, val)}
                          className="min-h-0 h-[36px] rounded-[10px] text-[13px] font-bold text-label tabular-nums"
                        />
                      </div>
                    </div>

                    <div className="flex flex-col gap-1">
                      <span className="text-[10px] font-black text-label-tertiary px-1">
                        Pagamento
                      </span>
                      <div className="h-[36px] rounded-[10px] bg-table-header">
                        <InlineInput
                          flat
                          value={paidLabel}
                          placeholder="---"
                          onSave={(val) => handleSavePaidDate(expense, draftKey, val)}
                          className="min-h-0 h-[36px] rounded-[10px] text-[13px] font-bold text-label-secondary tabular-nums"
                        />
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}

            <button
              type="button"
              onClick={handleAddDraftRow}
              aria-label="Adicionar nova conta"
              className="w-full h-[46px] rounded-[14px] bg-table-body active:bg-table-active text-label-secondary hover:text-label inline-flex items-center justify-center gap-2 text-[13px] font-bold border-0 cursor-pointer transition-colors duration-150"
            >
              <Plus size={18} strokeWidth={1.75} aria-hidden="true" />
              <span>Nova conta</span>
            </button>

            <div className="bg-table-header rounded-[16px] p-3.5 flex items-center justify-between gap-2 text-[13px] font-bold tabular-nums">
              <span className="text-label">Total: {formatCurrency(kpis.totalSum)}</span>
              <span className="text-label-secondary">
                Falta: {formatCurrency(kpis.pendingSum)}
              </span>
            </div>
          </div>

          <div className="hidden md:block overflow-x-auto lg:overflow-visible rounded-[20px]">
            <table className="w-full border-collapse border-spacing-0 min-w-[880px]">
              <thead className="sticky top-0 z-20">
                <tr>
                  <th
                    scope="col"
                    className="bg-table-header px-3 h-[40px] text-left w-[140px] text-[13px] font-black text-label-secondary whitespace-nowrap rounded-tl-[20px]"
                  >
                    Vencimento
                  </th>
                  <th
                    scope="col"
                    className="bg-table-header px-3 h-[40px] text-left min-w-[180px] text-[13px] font-black text-label-secondary whitespace-nowrap"
                  >
                    Descrição
                  </th>
                  <th
                    scope="col"
                    className="bg-table-header px-3 h-[40px] text-left w-[156px] text-[13px] font-black text-label-secondary whitespace-nowrap"
                  >
                    Valor
                  </th>
                  <th
                    scope="col"
                    className="bg-table-header px-3 h-[40px] text-left w-[132px] text-[13px] font-black text-label-secondary whitespace-nowrap"
                  >
                    Status
                  </th>
                  <th
                    scope="col"
                    className="bg-table-header px-3 h-[40px] text-left w-[190px] text-[13px] font-black text-label-secondary whitespace-nowrap"
                  >
                    Data do pagamento
                  </th>
                  <th
                    scope="col"
                    className="bg-table-header px-3 h-[40px] text-right w-[64px] text-[13px] font-black text-label-secondary whitespace-nowrap rounded-tr-[20px]"
                  >
                    Ações
                  </th>
                </tr>
              </thead>

              <tbody ref={tbodyRef} onKeyDown={handleTableKeyDown}>
                {allRows.map(({ expense, draftKey, key }, rowIdx) => {
                  const dueLabel = expense ? formatDateBR(expense.data_vencimento) : "";
                  const paidLabel = expense ? formatDateBR(expense.data_pagamento) : "";
                  const isPaid = expense?.pago ?? false;
                  const linkedAccount = expense?.conta_id
                    ? accountById.get(expense.conta_id)
                    : undefined;
                  const displayDesc = expense
                    ? appendHolderSuffix(expense.descricao || "", linkedAccount?.titular)
                    : "";

                  return (
                    <tr key={key} className="group">
                      {/* Vencimento */}
                      <td data-row={rowIdx} data-col={0} className="excel-cell h-[44px] bg-table-body">
                        <InlineInput
                          flat
                          value={dueLabel}
                          placeholder="---"
                          onSave={(val) => handleSaveDueDate(expense, draftKey, val)}
                          className="text-[13px] font-bold text-label tabular-nums"
                        />
                      </td>

                      {/* Descrição com sugestões das contas cadastradas */}
                      <td data-row={rowIdx} data-col={1} className="excel-cell h-[44px] focus-within:z-30 bg-table-body">
                        <InlineAutocomplete
                          flat
                          value={displayDesc}
                          suggestions={accountSuggestions}
                          placeholder="---"
                          onSave={(val, selectedItem) =>
                            handleSaveDescription(expense, draftKey, val, selectedItem)
                          }
                          className="text-[14px] font-bold text-label"
                        />
                      </td>

                      {/* Valor (aceita +, -, *, /) */}
                      <td data-row={rowIdx} data-col={2} className="excel-cell h-[44px] bg-table-body">
                        <InlineInput
                          flat
                          allowMath
                          type="number"
                          prefix={expense ? "R$" : undefined}
                          value={expense ? expense.valor : ""}
                          placeholder="---"
                          onSave={(val) => handleSaveValue(expense, draftKey, val)}
                          className="text-[14px] font-bold text-label tabular-nums"
                        />
                      </td>

                      {/* Status */}
                      <td data-row={rowIdx} data-col={3} className="excel-cell h-[44px] bg-table-body">
                        <button
                          type="button"
                          aria-pressed={isPaid}
                          onClick={() => handleTogglePaid(expense, draftKey, isPaid)}
                          className={cn(
                            "w-full h-full px-3 flex items-center text-[13px] font-bold border-0 bg-transparent cursor-pointer transition-colors",
                            isPaid
                              ? "text-status-success"
                              : "text-label-tertiary hover:text-label"
                          )}
                        >
                          {isPaid ? "Paga" : "Em aberto"}
                        </button>
                      </td>

                      {/* Data do pagamento */}
                      <td data-row={rowIdx} data-col={4} className="excel-cell h-[44px] bg-table-body">
                        <InlineInput
                          flat
                          value={paidLabel}
                          placeholder="---"
                          onSave={(val) => handleSavePaidDate(expense, draftKey, val)}
                          className="text-[13px] font-bold text-label-secondary tabular-nums"
                        />
                      </td>

                      {/* Ações */}
                      <td data-row={rowIdx} data-col={5} className="excel-cell h-[44px] text-right bg-table-body">
                        <div className="px-3 h-[44px] inline-flex items-center justify-end">
                          <button
                            type="button"
                            onClick={() => handleDeleteRow(expense, draftKey)}
                            aria-label={`Excluir ${expense?.descricao || "linha"}`}
                            title="Excluir lançamento"
                            className="w-[32px] h-[32px] rounded-[8px] inline-flex items-center justify-center text-label-tertiary hover:text-status-danger hover:bg-surface-elevated border-0 transition-colors duration-150 cursor-pointer"
                          >
                            <X size={15} strokeWidth={1.75} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}

                <tr className="group">
                  <td data-row={allRows.length} data-col={0} colSpan={6} className="excel-cell h-[44px] p-0 bg-table-body">
                    <button
                      type="button"
                      onClick={handleAddDraftRow}
                      aria-label="Adicionar nova linha"
                      title="Adicionar nova linha"
                      className="w-full h-full flex items-center justify-center text-label-secondary hover:text-label bg-transparent border-0 cursor-pointer transition-colors duration-150"
                    >
                      <Plus size={18} strokeWidth={1.75} aria-hidden="true" />
                    </button>
                  </td>
                </tr>
              </tbody>

              <tfoot>
                <tr>
                  <td
                    colSpan={2}
                    className="bg-table-header px-3 h-[44px] rounded-bl-[20px] text-[13px] font-black text-label-secondary"
                  >
                    Soma geral das contas
                  </td>
                  <td className="bg-table-header px-3 h-[44px] text-[14px] font-bold text-label tabular-nums">
                    {formatCurrency(kpis.totalSum)}
                  </td>
                  <td
                    colSpan={3}
                    className="bg-table-header px-3 h-[44px] text-right rounded-br-[20px] text-[12px] font-bold text-label-secondary tabular-nums"
                  >
                    Falta pagar: {formatCurrency(kpis.pendingSum)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </section>
      </main>
    </div>
  );
}

function SaidasWithParams() {
  const mes = useSearchParams().get("mes") || "";
  return <SaidasContent key={mes} initialMes={mes} />;
}

export default function SaidasPage() {
  return (
    <Suspense fallback={<SaidasSkeleton />}>
      <SaidasWithParams />
    </Suspense>
  );
}
