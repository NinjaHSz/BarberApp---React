"use client";

import { useState, useMemo } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import {
  useRegisteredAccounts,
  useSupabase,
  type RegisteredAccount,
} from "@/hooks/use-data";
import { cn, normalizeText } from "@/lib/utils";
import { Plus, Edit2, Trash2, Landmark, ExternalLink } from "lucide-react";
import { Modal } from "@/components/shared/modal";
import { PremiumSelector } from "@/components/shared/premium-selector";
import { ExpandableSearch } from "@/components/shared/expandable-search";
import { InlineInput } from "@/components/shared/inline-input";

const ACCOUNT_TYPES = ["Cartão", "Conta fixa", "DAS MEI", "Outros"];

function ContasSkeleton() {
  return (
    <div className="w-full px-4 sm:px-6 pt-6 md:pt-8 pb-8 space-y-6 animate-pulse">
      <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4 pr-14 md:pr-0">
        <div className="space-y-2">
          <div className="h-8 w-56 rounded-[10px] bg-surface-subtle" />
          <div className="h-4 w-72 rounded-[6px] bg-surface" />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="h-[44px] md:h-[40px] w-full sm:w-[220px] rounded-[14px] bg-surface-subtle" />
          <div className="h-[44px] md:h-[40px] w-[140px] rounded-[14px] bg-surface-subtle" />
          <div className="h-[44px] md:h-[40px] w-[140px] rounded-[14px] bg-surface-subtle" />
          <div className="h-[44px] md:h-[40px] w-[150px] rounded-full bg-surface-subtle" />
          <div className="h-[44px] md:h-[40px] w-[44px] md:w-[40px] rounded-full bg-surface-elevated" />
        </div>
      </div>

      <div className="rounded-[20px] bg-surface overflow-hidden">
        <div className="h-[42px] bg-surface-elevated" />
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div
            key={i}
            className={cn(
              "h-[44px] px-4 flex items-center justify-between gap-4",
              i % 2 === 0 ? "bg-surface" : "bg-surface-row"
            )}
          >
            <div className="h-4 w-44 rounded bg-surface-subtle" />
            <div className="h-4 w-24 rounded bg-surface-subtle" />
            <div className="h-4 w-24 rounded bg-surface-subtle hidden md:block" />
            <div className="h-4 w-36 rounded bg-surface-subtle hidden lg:block" />
            <div className="h-4 w-20 rounded bg-surface-subtle" />
          </div>
        ))}
      </div>
    </div>
  );
}

export default function ContasCadastradasPage() {
  const queryClient = useQueryClient();
  const supabase = useSupabase();
  const { data: accounts = [], isLoading } = useRegisteredAccounts();

  const [searchTerm, setSearchTerm] = useState("");
  const [typeFilter, setTypeFilter] = useState("todos");
  const [holderFilter, setHolderFilter] = useState("todos");

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<RegisteredAccount | null>(null);
  const [formType, setFormType] = useState("Outros");
  const [formDay, setFormDay] = useState("");
  const [formDescription, setFormDescription] = useState("");
  const [formHolder, setFormHolder] = useState("");
  const [formNote, setFormNote] = useState("");
  const [formError, setFormError] = useState("");

  const [accountToDelete, setAccountToDelete] = useState<RegisteredAccount | null>(null);

  const holderOptions = useMemo(() => {
    const unique = Array.from(
      new Set(
        accounts
          .map((a) => (a.titular || "").trim())
          .filter(Boolean)
      )
    ).sort((a, b) => a.localeCompare(b, "pt-BR"));

    return [
      { value: "todos", label: "Todos titulares" },
      ...unique.map((holder) => ({ value: holder, label: holder })),
    ];
  }, [accounts]);

  const typeOptions = useMemo(
    () => [
      { value: "todos", label: "Todos os tipos" },
      ...ACCOUNT_TYPES.map((t) => ({ value: t, label: t })),
    ],
    []
  );

  const filteredAccounts = useMemo(() => {
    const q = normalizeText(searchTerm.trim());
    return accounts.filter((account) => {
      const matchesSearch =
        !q ||
        normalizeText(account.descricao).includes(q) ||
        normalizeText(account.titular || "").includes(q) ||
        normalizeText(account.observacao || "").includes(q);
      const matchesType = typeFilter === "todos" || account.tipo === typeFilter;
      const matchesHolder =
        holderFilter === "todos" ||
        (account.titular || "").trim().toLowerCase() === holderFilter.toLowerCase();

      return matchesSearch && matchesType && matchesHolder;
    });
  }, [accounts, searchTerm, typeFilter, holderFilter]);

  const saveMutation = useMutation({
    mutationFn: async (payload: {
      id?: number;
      descricao: string;
      tipo: string;
      titular: string | null;
      dia_vencimento: number | null;
      observacao: string | null;
    }) => {
      if (payload.id) {
        const { id, ...updates } = payload;
        const { error } = await supabase
          .from("contas_cadastradas")
          .update(updates)
          .eq("id", id);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("contas_cadastradas")
          .insert([payload]);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["registered_accounts"] });
      setIsModalOpen(false);
      setEditingAccount(null);
    },
  });

  const inlineUpdateMutation = useMutation({
    mutationFn: async ({
      id,
      updates,
    }: {
      id: number;
      updates: Partial<Omit<RegisteredAccount, "id" | "created_at">>;
    }) => {
      const { error } = await supabase
        .from("contas_cadastradas")
        .update(updates)
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["registered_accounts"] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      const { error } = await supabase
        .from("contas_cadastradas")
        .delete()
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["registered_accounts"] });
      setAccountToDelete(null);
    },
  });

  const handleOpenModal = (account?: RegisteredAccount) => {
    setFormError("");
    if (account) {
      setEditingAccount(account);
      setFormType(account.tipo || "Outros");
      setFormDay(account.dia_vencimento ? String(account.dia_vencimento) : "");
      setFormDescription(account.descricao || "");
      setFormHolder(account.titular || "");
      setFormNote(account.observacao || "");
    } else {
      setEditingAccount(null);
      setFormType("Cartão");
      setFormDay("");
      setFormDescription("");
      setFormHolder("");
      setFormNote("");
    }
    setIsModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const desc = formDescription.trim();
    if (!desc) {
      setFormError("Informe a descrição da conta.");
      return;
    }

    let parsedDay: number | null = null;
    if (formDay.trim()) {
      const n = parseInt(formDay.trim(), 10);
      if (!Number.isInteger(n) || n < 1 || n > 31) {
        setFormError("Dia de vencimento deve ser entre 1 e 31.");
        return;
      }
      parsedDay = n;
    }

    saveMutation.mutate({
      ...(editingAccount ? { id: editingAccount.id } : {}),
      descricao: desc,
      tipo: formType || "Outros",
      titular: formHolder.trim() || null,
      dia_vencimento: parsedDay,
      observacao: formNote.trim() || null,
    });
  };

  if (isLoading) {
    return <ContasSkeleton />;
  }

  return (
    <div className="w-full px-4 sm:px-6 pt-6 md:pt-8 pb-8 space-y-6">
      <header className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
        <div className="flex flex-col gap-1 shrink-0">
          <h1 className="text-[28px] leading-[34px] tracking-[-0.02em] font-semibold text-label">
            Contas cadastradas
          </h1>
          <p className="text-[13px] leading-[18px] text-label-secondary tabular-nums">
            {accounts.length}{" "}
            {accounts.length === 1 ? "conta cadastrada" : "contas cadastradas"} · Base para a planilha de saídas
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 flex-1 xl:justify-end">
          <ExpandableSearch
            value={searchTerm}
            onChange={setSearchTerm}
            placeholder="Buscar descrição ou titular..."
            ariaLabel="Buscar conta por descrição ou titular"
          />

          <PremiumSelector
            value={typeFilter}
            options={typeOptions}
            onSelect={setTypeFilter}
            ariaLabel="Filtrar por tipo"
            className="w-auto h-[44px] md:h-[40px] px-3 rounded-[14px] bg-surface-subtle hover:bg-surface-elevated text-label text-[13px] font-medium border-0"
          />

          <PremiumSelector
            value={holderFilter}
            options={holderOptions}
            onSelect={setHolderFilter}
            ariaLabel="Filtrar por titular"
            className="w-auto h-[44px] md:h-[40px] px-3 rounded-[14px] bg-surface-subtle hover:bg-surface-elevated text-label text-[13px] font-medium border-0"
          />

          <Link
            href="/saidas"
            className="inline-flex items-center justify-center h-[44px] md:h-[40px] px-4 rounded-full bg-surface-subtle hover:bg-surface-elevated text-label text-[13px] font-medium border-0 transition-colors duration-150 active:scale-[0.97] whitespace-nowrap"
          >
            Planilha de saídas
          </Link>

          <button
            type="button"
            onClick={() => handleOpenModal()}
            aria-label="Nova conta"
            title="Nova conta"
            className="inline-flex items-center justify-center w-[44px] h-[44px] md:w-[40px] md:h-[40px] rounded-full bg-tint text-on-tint border-0 transition-all duration-150 hover:opacity-90 active:scale-[0.97] cursor-pointer shrink-0"
          >
            <Plus size={18} strokeWidth={2.25} aria-hidden="true" />
          </button>
        </div>
      </header>

      <main className="flex flex-col gap-6">
        {filteredAccounts.length === 0 ? (
          <div className="bg-surface rounded-[20px] p-12 text-center border-0">
            <div className="w-12 h-12 rounded-[16px] bg-surface-subtle flex items-center justify-center mx-auto mb-3 text-label-tertiary">
              <Landmark size={22} strokeWidth={1.75} aria-hidden="true" />
            </div>
            <h2 className="text-[17px] font-semibold text-label">
              Nenhuma conta encontrada
            </h2>
            <p className="text-[13px] text-label-secondary mt-1">
              {searchTerm || typeFilter !== "todos" || holderFilter !== "todos"
                ? "Tente buscar por outra descrição ou limpe os filtros."
                : "Cadastre cartões, contas fixas ou fornecedores para gerar sugestões na planilha de saídas."}
            </p>
          </div>
        ) : (
          <div className="bg-system-bg rounded-[20px]">
            <div className="md:hidden flex flex-col gap-2.5">
              {filteredAccounts.map((account) => (
                <article
                  key={account.id}
                  className="bg-table-body rounded-[16px] p-3.5 flex flex-col gap-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <Link
                      href={`/contas-cadastradas/${account.id}`}
                      className="text-[15px] font-bold text-label truncate flex-1 hover:opacity-80 transition-opacity"
                    >
                      {account.descricao}
                    </Link>
                    <span className="px-2.5 py-1 rounded-[8px] bg-surface-subtle text-[11px] font-bold text-label-secondary shrink-0 whitespace-nowrap">
                      {account.tipo || "Outros"}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div className="flex flex-col gap-0.5">
                      <span className="text-[10px] font-black text-label-tertiary">
                        Vencimento
                      </span>
                      <span className="text-[13px] font-bold text-label-secondary tabular-nums">
                        {account.dia_vencimento
                          ? `TODO DIA ${String(account.dia_vencimento).padStart(2, "0")}`
                          : "---"}
                      </span>
                    </div>
                    <div className="flex flex-col gap-0.5 min-w-0">
                      <span className="text-[10px] font-black text-label-tertiary">
                        Titular
                      </span>
                      <span className="text-[13px] font-bold text-label-secondary truncate">
                        {account.titular || "---"}
                      </span>
                    </div>
                  </div>

                  {account.observacao && (
                    <p className="text-[12px] italic text-label-tertiary normal-case line-clamp-2">
                      {account.observacao}
                    </p>
                  )}

                  <div className="flex items-center justify-between gap-2 pt-2.5 shadow-[inset_0_1px_0_var(--table-grid)]">
                    <Link
                      href={`/contas-cadastradas/${account.id}`}
                      className="h-[34px] px-3 rounded-full bg-surface-subtle hover:bg-surface-elevated text-[12px] font-medium text-label inline-flex items-center gap-1.5 active:scale-[0.97] transition-colors duration-150"
                    >
                      <span>Detalhes</span>
                      <ExternalLink size={12} strokeWidth={1.75} />
                    </Link>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleOpenModal(account)}
                        aria-label={`Editar ${account.descricao}`}
                        className="w-[36px] h-[36px] rounded-[10px] bg-surface-subtle hover:bg-surface-elevated text-label-secondary hover:text-label flex items-center justify-center border-0 active:scale-[0.97] transition-colors duration-150 cursor-pointer shrink-0"
                      >
                        <Edit2 size={15} strokeWidth={1.75} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setAccountToDelete(account)}
                        aria-label={`Excluir ${account.descricao}`}
                        className="w-[36px] h-[36px] rounded-[10px] bg-surface-subtle hover:bg-surface-elevated text-label-secondary hover:text-status-danger flex items-center justify-center border-0 active:scale-[0.97] transition-colors duration-150 cursor-pointer shrink-0"
                      >
                        <Trash2 size={15} strokeWidth={1.75} />
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>

            <div className="hidden md:block overflow-x-auto lg:overflow-visible rounded-[20px]">
              <table className="w-full border-collapse border-spacing-0 min-w-[760px]">
                <thead>
                  <tr>
                    <th
                      scope="col"
                      className="bg-table-header px-4 h-[40px] text-left text-[12px] font-black text-label-secondary rounded-tl-[20px]"
                    >
                      Descrição
                    </th>
                    <th
                      scope="col"
                      className="bg-table-header px-3 h-[40px] text-left w-[150px] text-[12px] font-black text-label-secondary"
                    >
                      Vencimento
                    </th>
                    <th
                      scope="col"
                      className="bg-table-header px-3 h-[40px] text-left w-[160px] text-[12px] font-black text-label-secondary"
                    >
                      Titular
                    </th>
                    <th
                      scope="col"
                      className="bg-table-header px-3 h-[40px] text-left max-w-[260px] text-[12px] font-black text-label-secondary"
                    >
                      Observação
                    </th>
                    <th
                      scope="col"
                      className="bg-table-header px-3 h-[40px] text-left w-[140px] text-[12px] font-black text-label-secondary"
                    >
                      Tipo
                    </th>
                    <th
                      scope="col"
                      className="bg-table-header px-4 h-[40px] text-right w-[104px] text-[12px] font-black text-label-secondary rounded-tr-[20px]"
                    >
                      Ações
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filteredAccounts.map((account, idx) => {
                    const isLastRow = idx === filteredAccounts.length - 1;

                    return (
                      <tr key={account.id} className="group bg-table-body">
                        <td className={cn("excel-cell", isLastRow && "rounded-bl-[20px]")}>
                          <div className="flex items-center h-[44px] min-w-0">
                            <div className="flex-1 min-w-0 h-full">
                              <InlineInput
                                flat
                                value={account.descricao}
                                placeholder="---"
                                onSave={(v) => {
                                  const t = v.trim();
                                  if (t) {
                                    inlineUpdateMutation.mutate({
                                      id: account.id,
                                      updates: { descricao: t },
                                    });
                                  }
                                }}
                                className="text-[14px] leading-5 font-bold text-label"
                              />
                            </div>
                            <Link
                              href={`/contas-cadastradas/${account.id}`}
                              aria-label={`Ver detalhes de ${account.descricao}`}
                              title="Ver detalhes"
                              className="mr-1.5 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 w-7 h-7 rounded-[8px] text-label-tertiary hover:text-label hover:bg-surface-elevated transition-all duration-150 flex items-center justify-center shrink-0"
                            >
                              <ExternalLink size={13} strokeWidth={1.75} />
                            </Link>
                          </div>
                        </td>

                        <td className="excel-cell">
                          <InlineInput
                            flat
                            type="number"
                            prefix={account.dia_vencimento ? "TODO DIA" : undefined}
                            value={
                              account.dia_vencimento
                                ? String(account.dia_vencimento).padStart(2, "0")
                                : ""
                            }
                            placeholder="---"
                            onSave={(v) => {
                              const t = v.trim();
                              if (!t) {
                                inlineUpdateMutation.mutate({
                                  id: account.id,
                                  updates: { dia_vencimento: null },
                                });
                                return;
                              }
                              const n = parseInt(t, 10);
                              if (Number.isInteger(n) && n >= 1 && n <= 31) {
                                inlineUpdateMutation.mutate({
                                  id: account.id,
                                  updates: { dia_vencimento: n },
                                });
                              }
                            }}
                            className="text-[13px] font-bold text-label-secondary tabular-nums"
                          />
                        </td>

                        <td className="excel-cell">
                          <InlineInput
                            flat
                            value={account.titular || ""}
                            placeholder="---"
                            onSave={(v) =>
                              inlineUpdateMutation.mutate({
                                id: account.id,
                                updates: { titular: v.trim() || null },
                              })
                            }
                            className="text-[13px] font-bold text-label-secondary"
                          />
                        </td>

                        <td className="excel-cell max-w-[260px]">
                          <InlineInput
                            flat
                            value={account.observacao || ""}
                            placeholder="---"
                            onSave={(v) =>
                              inlineUpdateMutation.mutate({
                                id: account.id,
                                updates: { observacao: v.trim() || null },
                              })
                            }
                            className="text-[13px] italic text-label-secondary normal-case placeholder:normal-case"
                          />
                        </td>

                        <td className="excel-cell focus-within:z-30">
                          <PremiumSelector
                            flat
                            value={account.tipo || "Outros"}
                            options={ACCOUNT_TYPES.map((t) => ({ value: t, label: t }))}
                            onSelect={(val) =>
                              inlineUpdateMutation.mutate({
                                id: account.id,
                                updates: { tipo: val },
                              })
                            }
                            ariaLabel={`Tipo da conta ${account.descricao}`}
                            className="text-[13px] font-bold text-label-secondary"
                          />
                        </td>

                        <td className={cn("excel-cell text-right", isLastRow && "rounded-br-[20px]")}>
                          <div className="px-4 h-[44px] inline-flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => handleOpenModal(account)}
                              aria-label={`Editar ${account.descricao}`}
                              className="w-8 h-8 rounded-[8px] bg-transparent hover:bg-surface-elevated text-label-secondary hover:text-label flex items-center justify-center border-0 active:scale-[0.97] transition-colors duration-150 cursor-pointer shrink-0"
                            >
                              <Edit2 size={15} strokeWidth={1.75} />
                            </button>
                            <button
                              type="button"
                              onClick={() => setAccountToDelete(account)}
                              aria-label={`Excluir ${account.descricao}`}
                              className="w-8 h-8 rounded-[8px] bg-transparent hover:bg-surface-elevated text-label-secondary hover:text-status-danger flex items-center justify-center border-0 active:scale-[0.97] transition-colors duration-150 cursor-pointer shrink-0"
                            >
                              <Trash2 size={15} strokeWidth={1.75} />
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
      </main>

      {/* Create / Edit Registered Account Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setEditingAccount(null);
        }}
        title={editingAccount ? "Editar conta cadastrada" : "Nova conta cadastrada"}
        className="!max-w-[520px]"
      >
        <form onSubmit={handleSubmit} className="flex flex-col gap-4 py-1">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="figma-form-group">
              <label className="figma-form-label">Tipo</label>
              <PremiumSelector
                value={formType}
                options={ACCOUNT_TYPES.map((t) => ({ value: t, label: t }))}
                onSelect={setFormType}
                fullWidth
                ariaLabel="Tipo da conta"
              />
            </div>

            <div className="figma-form-group">
              <label htmlFor="account-due-day" className="figma-form-label">
                Dia de vencimento
              </label>
              <input
                id="account-due-day"
                type="text"
                inputMode="numeric"
                placeholder="Ex: 10"
                value={formDay}
                onChange={(e) => setFormDay(e.target.value)}
                className="figma-form-input tabular-nums"
              />
            </div>
          </div>

          <div className="figma-form-group">
            <label htmlFor="account-description" className="figma-form-label">
              Descrição (banco ou conta)
            </label>
            <input
              id="account-description"
              type="text"
              required
              placeholder="Descrição da conta..."
              value={formDescription}
              onChange={(e) => setFormDescription(e.target.value)}
              className="figma-form-input"
            />
          </div>

          <div className="figma-form-group">
            <label htmlFor="account-holder" className="figma-form-label">
              Titular (opcional)
            </label>
            <input
              id="account-holder"
              type="text"
              placeholder="Titular..."
              value={formHolder}
              onChange={(e) => setFormHolder(e.target.value)}
              className="figma-form-input"
            />
          </div>

          <div className="figma-form-group">
            <label htmlFor="account-note" className="figma-form-label">
              Observação (opcional)
            </label>
            <input
              id="account-note"
              type="text"
              placeholder="Observação..."
              value={formNote}
              onChange={(e) => setFormNote(e.target.value)}
              className="figma-form-input normal-case placeholder:normal-case"
            />
          </div>

          {formError && (
            <p className="text-[12px] text-status-danger font-medium">{formError}</p>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                setIsModalOpen(false);
                setEditingAccount(null);
              }}
              className="h-[44px] px-4 rounded-full bg-surface-subtle hover:bg-surface-elevated text-label text-[14px] font-medium border-0 transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saveMutation.isPending}
              className="h-[44px] px-5 rounded-full bg-tint text-on-tint text-[14px] font-medium border-0 hover:opacity-90 active:scale-[0.97] transition-all cursor-pointer disabled:opacity-50"
            >
              {saveMutation.isPending ? "Salvando..." : "Salvar conta"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        isOpen={Boolean(accountToDelete)}
        onClose={() => setAccountToDelete(null)}
        title="Excluir conta cadastrada"
        className="modal-compact"
      >
        <div className="flex flex-col gap-4 py-1">
          <p className="text-[14px] text-label-secondary leading-relaxed">
            Deseja excluir a conta{" "}
            <span className="text-label font-semibold">
              &ldquo;{accountToDelete?.descricao}&rdquo;
            </span>
            ? Os lançamentos já salvos na planilha de saídas serão mantidos.
          </p>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setAccountToDelete(null)}
              className="h-[44px] px-4 rounded-full bg-surface-subtle hover:bg-surface-elevated text-label text-[14px] font-medium border-0 transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => accountToDelete && deleteMutation.mutate(accountToDelete.id)}
              disabled={deleteMutation.isPending}
              className="h-[44px] px-5 rounded-full bg-status-danger text-on-tint text-[14px] font-medium border-0 hover:opacity-90 active:scale-[0.97] transition-all cursor-pointer disabled:opacity-50"
            >
              {deleteMutation.isPending ? "Excluindo..." : "Excluir"}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
