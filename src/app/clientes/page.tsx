"use client";

import { useClients, useSupabase } from "@/hooks/use-data";
import {
  Plus,
  Trash2,
  Edit2,
  Users,
  Crown,
  ChevronRight,
  X,
  LayoutGrid,
  List,
  Calendar,
  Calculator,
} from "lucide-react";
import { cn, PLAN_TYPES } from "@/lib/utils";
import { useState, useMemo } from "react";
import { PremiumSelector } from "@/components/shared/premium-selector";
import { Modal } from "@/components/shared/modal";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { InlineInput } from "@/components/shared/inline-input";
import { ExpandableSearch } from "@/components/shared/expandable-search";
import { PlanCalculatorModal } from "@/components/shared/plan-calculator-modal";

function cleanPhone(phone: string): string {
  if (!phone) return "";
  return phone.replace(/\D/g, "");
}

function ClientsSkeleton() {
  return (
    <div className="w-full px-4 sm:px-6 pt-6 md:pt-8 pb-8 space-y-6 animate-pulse">
      <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4 pr-14 md:pr-0">
        <div className="space-y-2 shrink-0">
          <div className="h-8 w-32 rounded-[10px] bg-surface-subtle" />
          <div className="h-4 w-48 rounded-[6px] bg-surface" />
        </div>
        <div className="flex flex-wrap items-center gap-2 flex-1 xl:justify-end">
          <div className="h-[44px] md:h-[40px] w-full sm:w-[220px] rounded-[14px] bg-surface-subtle" />
          <div className="h-[44px] md:h-[40px] w-36 rounded-[14px] bg-surface-subtle" />
          <div className="h-[44px] md:h-[40px] w-20 rounded-[14px] bg-surface-subtle" />
          <div className="h-[44px] md:h-[40px] w-36 rounded-full bg-surface-subtle" />
          <div className="w-[44px] h-[44px] md:w-[40px] md:h-[40px] rounded-full bg-surface-elevated shrink-0" />
        </div>
      </div>

      <div className="bg-surface rounded-[20px] border-0">
        <div className="h-[38px] rounded-t-[20px] bg-surface-subtle" />
        {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
          <div
            key={i}
            className={cn(
              "h-[44px] px-4 flex items-center justify-between gap-4",
              i % 2 === 0 ? "bg-surface" : "bg-surface-row",
              i === 7 && "rounded-b-[20px]"
            )}
          >
            <div className="h-3.5 w-36 rounded-[6px] bg-surface-subtle" />
            <div className="hidden sm:block h-3.5 w-28 rounded-[6px] bg-surface-subtle" />
            <div className="hidden md:block h-3.5 w-40 rounded-[6px] bg-surface-subtle" />
            <div className="flex items-center gap-2">
              <div className="h-[26px] w-16 rounded-full bg-surface-subtle" />
              <div className="w-8 h-8 rounded-[8px] bg-surface-subtle" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

const PLAN_OPTIONS = [
  { value: "TODOS", label: "Todos os planos" },
  { value: "Nenhum", label: "Sem plano" },
  ...PLAN_TYPES.map((p) => ({ value: p, label: `Plano ${p.toLowerCase()}` })),
  { value: "Pausado", label: "Pausado" },
];

export default function ClientsPage() {
  const queryClient = useQueryClient();
  const supabase = useSupabase();
  const { data: clients = [], isLoading: loadingClients } = useClients();

  const [searchTerm, setSearchTerm] = useState("");
  const [planFilter, setPlanFilter] = useState("TODOS");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingClient, setEditingClient] = useState<any>(null);
  const [modalPlan, setModalPlan] = useState("Nenhum");
  const [modalPlanValue, setModalPlanValue] = useState("");
  const [modalPlanLimit, setModalPlanLimit] = useState("0");
  const [modalPlanObs, setModalPlanObs] = useState("");
  const [isCalculatorOpen, setIsCalculatorOpen] = useState(false);
  const [viewMode, setViewMode] = useState<"grid" | "list">("list");

  // State for Delete Confirmation Modal
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [clientToDelete, setClientToDelete] = useState<any>(null);

  // State for Name Edit/Migration Modal
  const [isEditNameModalOpen, setIsEditNameModalOpen] = useState(false);
  const [pendingClientData, setPendingClientData] = useState<any>(null);
  const [alertMessage, setAlertMessage] = useState<string | null>(null);

  const filteredClients = useMemo(() => {
    let result = [...clients];

    if (searchTerm) {
      const s = searchTerm.toLowerCase();
      result = result.filter(
        (c) =>
          c.nome?.toLowerCase().startsWith(s) ||
          c.telefone?.toLowerCase().startsWith(s)
      );
    }

    if (planFilter !== "TODOS") {
      result = result.filter((c) => c.plano === planFilter);
    }

    return result;
  }, [clients, searchTerm, planFilter]);

  const stats = useMemo(() => {
    const vip = clients.filter((c) => c.plano && c.plano !== "Nenhum").length;
    return { total: clients.length, vip };
  }, [clients]);

  const saveMutation = useMutation({
    mutationFn: async ({ data, migrate }: { data: any; migrate?: boolean }) => {
      const cleanData = { ...data };
      if (typeof cleanData.nome === "string") {
        cleanData.nome = cleanData.nome.trimEnd();
      }

      const clientObj = cleanData.id
        ? clients.find((c) => String(c.id) === String(cleanData.id))
        : null;
      const oldName = clientObj?.nome;

      if (cleanData.id) {
        const { error } = await supabase
          .from("clientes")
          .update(cleanData)
          .eq("id", cleanData.id);
        if (error) throw error;

        if (migrate && oldName && cleanData.nome && oldName !== cleanData.nome) {
          const newName = cleanData.nome;
          await supabase
            .from("agendamentos_lucas")
            .update({ cliente: newName })
            .ilike("cliente", oldName);
        }
      } else {
        const { error } = await supabase
          .from("clientes")
          .insert([cleanData]);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["clients"] });
      queryClient.invalidateQueries({ queryKey: ["appointments"] });
      setIsModalOpen(false);
      setEditingClient(null);
      setIsEditNameModalOpen(false);
      setPendingClientData(null);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async ({
      id,
      deleteHistory,
    }: {
      id: string;
      deleteHistory: boolean;
    }) => {
      const clientObj = clients.find((c) => String(c.id) === String(id));
      const { error: clientError } = await supabase
        .from("clientes")
        .delete()
        .eq("id", id);
      if (clientError) throw clientError;

      if (deleteHistory && clientObj?.nome) {
        const clientName = clientObj.nome;
        await supabase
          .from("agendamentos_lucas")
          .delete()
          .ilike("cliente", clientName);
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["clients"] });
      queryClient.invalidateQueries({ queryKey: ["appointments"] });
      setIsDeleteModalOpen(false);
      setClientToDelete(null);
    },
    onError: (err) => {
      console.error(err);
      setAlertMessage("Erro ao excluir o cliente.");
    },
  });

  const handleDelete = (client: any, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setClientToDelete(client);
    setIsDeleteModalOpen(true);
  };

  const handleOpenModal = (client: any = null) => {
    setModalPlan(client?.plano || "Nenhum");
    setModalPlanValue(
      client?.valor_plano != null ? String(client.valor_plano) : ""
    );
    setModalPlanLimit(
      client?.limite_cortes != null ? String(client.limite_cortes) : "0"
    );
    setModalPlanObs(client?.observacoes_plano || "");
    setEditingClient(
      client || {
        nome: "",
        telefone: "",
        plano: "Nenhum",
        valor_plano: 0,
        limite_cortes: 0,
        observacoes_cliente: "",
      }
    );
    setIsModalOpen(true);
  };

  const hasActiveFilters = Boolean(searchTerm || planFilter !== "TODOS");

  if (loadingClients) {
    return <ClientsSkeleton />;
  }

  return (
    <div className="w-full px-4 sm:px-6 pt-6 md:pt-8 pb-8 space-y-6">
      {/* Header */}
      <header className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
        <div className="flex flex-col gap-1 shrink-0">
          <h1 className="text-[28px] leading-[34px] tracking-[-0.02em] font-semibold text-label">
            Clientes
          </h1>
          <p className="text-[14px] leading-[20px] font-medium text-label-secondary tabular-nums">
            {hasActiveFilters
              ? `${filteredClients.length} de ${stats.total} ${
                  stats.total === 1 ? "cliente" : "clientes"
                }`
              : `${stats.total} ${stats.total === 1 ? "cliente" : "clientes"}`}
            {" · "}
            {stats.vip} VIP
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 flex-1 xl:justify-end">
          <ExpandableSearch
            value={searchTerm}
            onChange={setSearchTerm}
            placeholder="Buscar por nome ou telefone..."
            ariaLabel="Buscar por nome ou telefone"
          />

          <PremiumSelector
            value={planFilter}
            options={PLAN_OPTIONS}
            onSelect={setPlanFilter}
            ariaLabel="Filtrar por plano"
            className="w-auto h-[44px] md:h-[40px] px-3 rounded-[14px] bg-surface-subtle hover:bg-surface-elevated text-label text-[14px] font-medium border-0"
          />

          <div
            role="group"
            aria-label="Modo de visualização"
            className="inline-flex items-center bg-surface-subtle rounded-[14px] p-1 gap-1 shrink-0 border-0"
          >
            <button
              type="button"
              onClick={() => setViewMode("grid")}
              aria-label="Visualização em grade"
              aria-pressed={viewMode === "grid"}
              className={cn(
                "min-h-[36px] min-w-[36px] sm:min-h-[32px] sm:min-w-[32px] flex items-center justify-center rounded-[10px] border-0 active:scale-[0.97] transition-all duration-150 cursor-pointer",
                viewMode === "grid"
                  ? "bg-tint text-on-tint"
                  : "text-label-secondary hover:text-label hover:bg-surface-elevated"
              )}
            >
              <LayoutGrid size={15} strokeWidth={1.75} />
            </button>
            <button
              type="button"
              onClick={() => setViewMode("list")}
              aria-label="Visualização em lista"
              aria-pressed={viewMode === "list"}
              className={cn(
                "min-h-[36px] min-w-[36px] sm:min-h-[32px] sm:min-w-[32px] flex items-center justify-center rounded-[10px] border-0 active:scale-[0.97] transition-all duration-150 cursor-pointer",
                viewMode === "list"
                  ? "bg-tint text-on-tint"
                  : "text-label-secondary hover:text-label hover:bg-surface-elevated"
              )}
            >
              <List size={15} strokeWidth={1.75} />
            </button>
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => {
                setSearchTerm("");
                setPlanFilter("TODOS");
              }}
              className="inline-flex items-center justify-center gap-1 h-[44px] md:h-[40px] px-3 rounded-[14px] bg-surface-subtle hover:bg-surface-elevated text-label-secondary hover:text-label text-[13px] font-medium border-0 active:scale-[0.97] transition-colors duration-150 cursor-pointer shrink-0"
            >
              <X size={14} strokeWidth={1.75} />
              <span>Limpar</span>
            </button>
          )}

          <Link
            href="/clientes/padrao"
            className="inline-flex items-center justify-center gap-2 h-[44px] md:h-[40px] px-4 rounded-full bg-surface-subtle text-label hover:bg-surface-elevated text-[14px] font-medium border-0 transition-all duration-150 active:scale-[0.97] shrink-0"
          >
            <Calendar size={15} strokeWidth={1.75} className="text-label-secondary" />
            <span>Clientes padrão</span>
          </Link>

          <button
            type="button"
            onClick={() => handleOpenModal()}
            aria-label="Novo cliente"
            title="Novo cliente"
            className="inline-flex items-center justify-center w-[44px] h-[44px] md:w-[40px] md:h-[40px] rounded-full bg-tint text-on-tint border-0 transition-transform duration-150 hover:opacity-90 active:scale-[0.97] shrink-0 cursor-pointer"
          >
            <Plus size={20} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* Grid or List View */}
      {filteredClients.length === 0 ? (
        <section className="bg-surface rounded-[20px] p-10 sm:p-14 text-center flex flex-col items-center gap-3 border-0">
          <div className="w-11 h-11 rounded-[14px] bg-surface-subtle flex items-center justify-center text-label-secondary border-0">
            <Users size={20} strokeWidth={1.75} />
          </div>
          <div className="space-y-1">
            <p className="text-[15px] font-medium text-label">
              Nenhum cliente encontrado
            </p>
            <p className="text-[13px] text-label-secondary">
              {hasActiveFilters
                ? "Tente ajustar a busca ou o filtro de plano."
                : "Cadastre o primeiro cliente para começar."}
            </p>
          </div>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => {
                setSearchTerm("");
                setPlanFilter("TODOS");
              }}
              className="mt-1 inline-flex items-center justify-center px-4 h-[40px] rounded-full bg-surface-subtle hover:bg-surface-elevated text-[13px] font-medium text-label border-0 active:scale-[0.97] transition-all duration-150 cursor-pointer"
            >
              Limpar filtros
            </button>
          )}
        </section>
      ) : viewMode === "grid" ? (
        <section
          aria-label="Lista de clientes em grade"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4"
        >
          {filteredClients.map((client) => {
            const hasPlan = Boolean(client.plano && client.plano !== "Nenhum");
            const isPaused = client.plano === "Pausado";
            return (
              <article
                key={client.id}
                className="group bg-surface hover:bg-surface-row rounded-[20px] p-5 transition-colors duration-150 flex flex-col gap-4 relative border-0"
              >
                {hasPlan && (
                  <div
                    className={cn(
                      "absolute top-4 right-4",
                      isPaused ? "text-status-warning" : "text-status-success"
                    )}
                    title={`Plano ${client.plano}`}
                    aria-label={`Plano ${client.plano}`}
                  >
                    <Crown size={15} strokeWidth={1.75} />
                  </div>
                )}

                <Link
                  href={`/clientes/${client.id}`}
                  className="flex flex-col items-start text-left pr-6 rounded-[14px] focus-visible:outline-offset-4"
                >
                  <div className="min-w-0 w-full">
                    <h2 className="text-[17px] leading-[22px] tracking-[-0.01em] font-semibold text-label group-hover:opacity-85 transition-opacity truncate uppercase">
                      {client.nome}
                    </h2>
                    <p className="text-[13px] text-label-secondary tabular-nums mt-0.5 truncate">
                      {client.telefone || "Sem telefone"}
                    </p>
                  </div>
                </Link>

                <div className="flex flex-col gap-1.5 text-[12px]">
                  <div className="flex items-center justify-between px-3 py-2 bg-surface-subtle rounded-[14px] border-0">
                    <span className="text-label-tertiary">Plano</span>
                    <span
                      className={cn(
                        "font-medium uppercase",
                        isPaused
                          ? "text-status-warning"
                          : hasPlan
                            ? "text-status-success"
                            : "text-label-secondary"
                      )}
                    >
                      {hasPlan ? client.plano : "Avulso"}
                    </span>
                  </div>
                  <div className="flex items-center justify-between px-3 py-2 bg-surface-subtle rounded-[14px] border-0">
                    <span className="text-label-tertiary">Membro desde</span>
                    <span className="font-medium text-label-secondary tabular-nums">
                      {client.created_at
                        ? new Date(client.created_at).getFullYear()
                        : "—"}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-1 mt-auto">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      handleOpenModal(client);
                    }}
                    aria-label={`Editar ${client.nome}`}
                    className="w-[44px] h-[44px] sm:w-[36px] sm:h-[36px] flex items-center justify-center rounded-[10px] bg-surface-subtle hover:bg-surface-elevated text-label-secondary hover:text-label border-0 active:scale-[0.97] transition-colors duration-150 cursor-pointer"
                  >
                    <Edit2 size={15} strokeWidth={1.75} />
                  </button>

                  <Link
                    href={`/clientes/${client.id}`}
                    className="inline-flex items-center gap-1 px-3 h-[44px] sm:h-[36px] rounded-full bg-surface-subtle hover:bg-surface-elevated text-[12px] font-medium text-label-secondary hover:text-label active:scale-[0.97] transition-colors duration-150"
                  >
                    <span>Perfil</span>
                    <ChevronRight size={14} strokeWidth={1.75} />
                  </Link>

                  <button
                    type="button"
                    onClick={(e) => handleDelete(client, e)}
                    aria-label={`Excluir ${client.nome}`}
                    className="w-[44px] h-[44px] sm:w-[36px] sm:h-[36px] flex items-center justify-center rounded-[10px] bg-surface-subtle hover:bg-surface-elevated text-label-secondary hover:text-status-danger border-0 active:scale-[0.97] transition-colors duration-150 cursor-pointer"
                  >
                    <Trash2 size={15} strokeWidth={1.75} />
                  </button>
                </div>
              </article>
            );
          })}
        </section>
      ) : (
        <section aria-label="Lista de clientes" className="bg-system-bg rounded-[20px] border-0">
          <div className="md:hidden flex flex-col gap-2">
            {filteredClients.map((client) => {
              const hasPlan = Boolean(client.plano && client.plano !== "Nenhum");
              const isPaused = client.plano === "Pausado";
              return (
                <article
                  key={client.id}
                  className="bg-table-body rounded-[16px] p-3.5 flex flex-col gap-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <Link
                      href={`/clientes/${client.id}`}
                      className="text-[15px] font-bold text-label truncate uppercase flex-1 hover:opacity-80 transition-opacity"
                    >
                      {client.nome}
                    </Link>
                    <span
                      className={cn(
                        "text-[12px] font-bold uppercase shrink-0 whitespace-nowrap",
                        isPaused
                          ? "text-status-warning"
                          : hasPlan
                            ? "text-status-success"
                            : "text-label-tertiary"
                      )}
                    >
                      {hasPlan ? client.plano : "Avulso"}
                    </span>
                  </div>

                  <p className="text-[13px] font-bold text-label-secondary tabular-nums truncate">
                    {client.telefone || "---"}
                  </p>

                  {client.observacoes_cliente && (
                    <p className="text-[12px] italic text-label-tertiary normal-case line-clamp-2">
                      {client.observacoes_cliente}
                    </p>
                  )}

                  <div className="flex items-center justify-between gap-2 pt-2 shadow-[inset_0_1px_0_var(--table-grid)]">
                    <Link
                      href={`/clientes/${client.id}`}
                      className="h-[34px] px-3 rounded-full bg-surface-subtle hover:bg-surface-elevated text-[12px] font-medium text-label inline-flex items-center gap-1 active:scale-[0.97] transition-colors duration-150"
                    >
                      <span>Perfil</span>
                      <ChevronRight size={13} strokeWidth={1.75} />
                    </Link>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          handleOpenModal(client);
                        }}
                        aria-label={`Editar ${client.nome}`}
                        className="w-[36px] h-[36px] rounded-[10px] bg-surface-subtle hover:bg-surface-elevated text-label-secondary hover:text-label flex items-center justify-center border-0 active:scale-[0.97] transition-colors duration-150 cursor-pointer shrink-0"
                      >
                        <Edit2 size={15} strokeWidth={1.75} />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => handleDelete(client, e)}
                        aria-label={`Excluir ${client.nome}`}
                        className="w-[36px] h-[36px] rounded-[10px] bg-surface-subtle hover:bg-surface-elevated text-label-secondary hover:text-status-danger flex items-center justify-center border-0 active:scale-[0.97] transition-colors duration-150 cursor-pointer shrink-0"
                      >
                        <Trash2 size={15} strokeWidth={1.75} />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          <div className="hidden md:block overflow-x-auto lg:overflow-visible">
            <table className="w-full border-collapse border-spacing-0 min-w-[680px]">
              <thead>
                <tr className="bg-table-header h-[38px]">
                  <th scope="col" className="bg-table-header px-4 text-left text-[12px] font-black text-label-secondary min-w-[200px] rounded-tl-[20px]">
                    Cliente
                  </th>
                  <th scope="col" className="bg-table-header px-3 text-left text-[12px] font-black text-label-secondary w-[160px]">
                    Telefone
                  </th>
                  <th scope="col" className="bg-table-header px-3 text-left text-[12px] font-black text-label-secondary min-w-[180px]">
                    Observações
                  </th>
                  <th scope="col" className="bg-table-header px-3 text-left text-[12px] font-black text-label-secondary w-[120px]">
                    Plano
                  </th>
                  <th scope="col" className="bg-table-header px-4 text-right text-[12px] font-black text-label-secondary w-[96px] rounded-tr-[20px]">
                    Ações
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredClients.map((client, idx) => {
                  const hasPlan = Boolean(client.plano && client.plano !== "Nenhum");
                  const isPaused = client.plano === "Pausado";
                  const isLastRow = idx === filteredClients.length - 1;
                  return (
                    <tr
                      key={client.id}
                      className="h-[44px] bg-table-body"
                    >
                      <td className={cn("excel-cell", isLastRow && "!rounded-bl-[20px]")}>
                        <Link
                          href={`/clientes/${client.id}`}
                          className="flex items-center px-4 h-[44px] text-[14px] leading-5 font-bold text-label truncate hover:opacity-80 transition-opacity min-w-0"
                        >
                          <span className="truncate uppercase">{client.nome}</span>
                        </Link>
                      </td>

                      <td className="excel-cell" onClick={(e) => e.stopPropagation()}>
                        <InlineInput
                          flat
                          value={client.telefone || ""}
                          placeholder="---"
                          onSave={(val) =>
                            saveMutation.mutate({
                              data: { id: client.id, telefone: cleanPhone(val) },
                            })
                          }
                          className="text-[13px] font-bold text-label-secondary tabular-nums"
                        />
                      </td>

                      <td className="excel-cell max-w-[260px]">
                        <p className="px-3 py-2 text-[13px] italic text-label-secondary truncate normal-case">
                          {client.observacoes_cliente || (
                            <span className="text-label-tertiary">---</span>
                          )}
                        </p>
                      </td>

                      <td className="excel-cell">
                        <div className="px-3 flex items-center h-[44px]">
                          <span
                            className={cn(
                              "text-[13px] font-bold whitespace-nowrap uppercase",
                              isPaused
                                ? "text-status-warning"
                                : hasPlan
                                  ? "text-status-success"
                                  : "text-label-secondary"
                            )}
                          >
                            {hasPlan ? client.plano : "Avulso"}
                          </span>
                        </div>
                      </td>

                      <td className={cn("excel-cell text-right", isLastRow && "!rounded-br-[20px]")}>
                        <div className="px-4 h-[44px] inline-flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              handleOpenModal(client);
                            }}
                            aria-label={`Editar ${client.nome}`}
                            className="w-8 h-8 rounded-[8px] bg-transparent hover:bg-surface-elevated text-label-secondary hover:text-label flex items-center justify-center border-0 active:scale-[0.97] transition-colors duration-150 cursor-pointer shrink-0"
                          >
                            <Edit2 size={15} strokeWidth={1.75} />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => handleDelete(client, e)}
                            aria-label={`Excluir ${client.nome}`}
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
        </section>
      )}

      {/* Create/Edit Client Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => {
          if (!isCalculatorOpen) setIsModalOpen(false);
        }}
        title={editingClient?.id ? "Editar cliente" : "Novo cliente"}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const formData = new FormData(e.currentTarget);
            const data: any = {
              nome: String(formData.get("nome")),
              telefone: cleanPhone(String(formData.get("telefone"))),
              plano: String(formData.get("plano")),
              valor_plano: parseFloat(String(formData.get("valor_plano"))) || 0,
              limite_cortes:
                parseInt(String(formData.get("limite_cortes"))) || 0,
              observacoes_plano: String(formData.get("observacoes_plano") || ""),
              observacoes_cliente: String(formData.get("observacoes_cliente")),
            };
            if (editingClient?.id) data.id = editingClient.id;

            const oldName = editingClient?.nome;
            const newName = data.nome?.trimEnd();

            if (editingClient?.id && oldName && newName && oldName !== newName) {
              setPendingClientData(data);
              setIsEditNameModalOpen(true);
            } else {
              saveMutation.mutate({ data });
            }
          }}
          className="flex flex-col gap-4 py-1 w-full"
        >
          <div className="figma-form-group">
            <label htmlFor="client-nome" className="figma-form-label">
              Nome completo
            </label>
            <input
              id="client-nome"
              name="nome"
              required
              defaultValue={editingClient?.nome}
              placeholder="Nome completo..."
              className="figma-form-input"
            />
          </div>

          <div className="figma-form-group">
            <label htmlFor="client-telefone" className="figma-form-label">
              Telefone
            </label>
            <input
              id="client-telefone"
              name="telefone"
              type="tel"
              defaultValue={editingClient?.telefone}
              placeholder="(00) 00000-0000"
              className="figma-form-input tabular-nums"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="figma-form-group">
              <span className="figma-form-label">
                Plano especial
              </span>
              <PremiumSelector
                name="plano"
                value={modalPlan}
                onSelect={setModalPlan}
                options={[
                  { value: "Nenhum", label: "Nenhum" },
                  ...PLAN_TYPES.map((p) => ({ value: p, label: p })),
                  { value: "Pausado", label: "Pausado" },
                ]}
                fullWidth
                ariaLabel="Plano"
              />
            </div>
            <div className="figma-form-group">
              <div className="figma-form-label-row">
                <label htmlFor="client-valor-plano" className="figma-form-label">
                  Valor do plano (R$)
                </label>
                <button
                  type="button"
                  onClick={() => setIsCalculatorOpen(true)}
                  className="inline-flex items-center gap-1 h-7 px-2.5 rounded-full bg-surface-subtle hover:bg-surface-elevated text-[11px] font-bold text-label border-0 transition-colors cursor-pointer"
                >
                  <Calculator size={13} strokeWidth={1.75} aria-hidden="true" />
                  <span>Calcular</span>
                </button>
              </div>
              <input type="hidden" name="limite_cortes" value={modalPlanLimit} />
              <input type="hidden" name="observacoes_plano" value={modalPlanObs} />
              <input
                id="client-valor-plano"
                type="number"
                name="valor_plano"
                step="0.01"
                value={modalPlanValue}
                onChange={(e) => setModalPlanValue(e.target.value)}
                className="figma-form-input tabular-nums"
              />
            </div>
          </div>

          <div className="figma-form-group">
            <label htmlFor="client-observacoes" className="figma-form-label">
              Notas internas
            </label>
            <textarea
              id="client-observacoes"
              name="observacoes_cliente"
              defaultValue={editingClient?.observacoes_cliente}
              placeholder="Preferência de corte, máquina, acabamento..."
              className="figma-form-textarea normal-case placeholder:normal-case"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              className="h-[44px] px-4 rounded-full bg-surface-subtle hover:bg-surface-elevated text-label-secondary hover:text-label text-[14px] font-medium border-0 transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saveMutation.isPending}
              className="h-[44px] px-5 rounded-full bg-tint text-on-tint text-[14px] font-medium border-0 hover:opacity-90 active:scale-[0.97] transition-all cursor-pointer disabled:opacity-50"
            >
              {saveMutation.isPending ? "Salvando..." : "Salvar cliente"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Client Confirmation Modal */}
      <Modal
        isOpen={isDeleteModalOpen}
        onClose={() => {
          setIsDeleteModalOpen(false);
          setClientToDelete(null);
        }}
        title="Excluir cliente"
        className="modal-compact"
      >
        <div className="flex flex-col gap-4 py-1 text-center">
          <p className="text-[14px] text-label-secondary leading-relaxed">
            Deseja excluir{" "}
            <span className="text-label font-semibold">
              {clientToDelete?.nome}
            </span>
            ?
          </p>

          <div className="flex flex-col gap-2 w-full">
            <button
              type="button"
              onClick={() =>
                deleteMutation.mutate({
                  id: clientToDelete.id,
                  deleteHistory: true,
                })
              }
              disabled={deleteMutation.isPending}
              className="w-full min-h-[44px] px-4 rounded-full bg-status-danger text-on-tint text-[13px] font-semibold border-0 hover:opacity-90 active:scale-[0.97] transition-all duration-150 cursor-pointer disabled:opacity-50"
            >
              {deleteMutation.isPending
                ? "Excluindo..."
                : "Excluir cliente e apagar histórico"}
            </button>

            <button
              type="button"
              onClick={() =>
                deleteMutation.mutate({
                  id: clientToDelete.id,
                  deleteHistory: false,
                })
              }
              disabled={deleteMutation.isPending}
              className="w-full min-h-[44px] px-4 rounded-full bg-surface-subtle hover:bg-surface-elevated text-label text-[13px] font-medium border-0 active:scale-[0.97] transition-colors duration-150 cursor-pointer disabled:opacity-50"
            >
              Excluir apenas cadastro (manter histórico)
            </button>

            <button
              type="button"
              onClick={() => {
                setIsDeleteModalOpen(false);
                setClientToDelete(null);
              }}
              className="w-full min-h-[44px] px-4 rounded-full bg-transparent hover:bg-surface-subtle text-label-secondary hover:text-label text-[13px] font-medium border-0 active:scale-[0.97] transition-colors duration-150 cursor-pointer"
            >
              Cancelar
            </button>
          </div>
        </div>
      </Modal>

      {/* Edit Name Migration Confirm Modal */}
      <Modal
        isOpen={isEditNameModalOpen}
        onClose={() => {
          setIsEditNameModalOpen(false);
          setPendingClientData(null);
        }}
        title="Atualizar nome e histórico"
        className="modal-compact"
      >
        <div className="flex flex-col gap-4 py-1 text-center">
          <p className="text-[14px] text-label-secondary leading-relaxed">
            Você está alterando o nome de{" "}
            <span className="text-label font-semibold">
              {editingClient?.nome}
            </span>{" "}
            para{" "}
            <span className="text-label font-semibold">
              {pendingClientData?.nome}
            </span>
            . Deseja migrar o histórico de agendamentos antigos para o novo nome?
          </p>

          <div className="flex flex-col gap-2 w-full">
            <button
              type="button"
              onClick={() =>
                saveMutation.mutate({ data: pendingClientData, migrate: true })
              }
              disabled={saveMutation.isPending}
              className="w-full min-h-[44px] px-4 rounded-full bg-tint text-on-tint text-[13px] font-semibold border-0 hover:opacity-90 active:scale-[0.97] transition-all duration-150 cursor-pointer disabled:opacity-50"
            >
              {saveMutation.isPending
                ? "Salvando..."
                : "Salvar e migrar histórico"}
            </button>

            <button
              type="button"
              onClick={() =>
                saveMutation.mutate({ data: pendingClientData, migrate: false })
              }
              disabled={saveMutation.isPending}
              className="w-full min-h-[44px] px-4 rounded-full bg-surface-subtle hover:bg-surface-elevated text-label text-[13px] font-medium border-0 active:scale-[0.97] transition-colors duration-150 cursor-pointer disabled:opacity-50"
            >
              Apenas mudar nome (manter separado)
            </button>

            <button
              type="button"
              onClick={() => {
                setIsEditNameModalOpen(false);
                setPendingClientData(null);
              }}
              className="w-full min-h-[44px] px-4 rounded-full bg-transparent hover:bg-surface-subtle text-label-secondary hover:text-label text-[13px] font-medium border-0 active:scale-[0.97] transition-colors duration-150 cursor-pointer"
            >
              Cancelar
            </button>
          </div>
        </div>
      </Modal>

      {/* Alert Modal */}
      <Modal
        isOpen={!!alertMessage}
        onClose={() => setAlertMessage(null)}
        title="Aviso"
        className="modal-compact"
      >
        <div className="flex flex-col gap-4 py-1 text-center">
          <p className="text-[14px] text-label-secondary leading-relaxed">
            {alertMessage}
          </p>
          <button
            type="button"
            onClick={() => setAlertMessage(null)}
            className="w-full min-h-[44px] px-4 rounded-full bg-tint text-on-tint text-[13px] font-semibold border-0 hover:opacity-90 active:scale-[0.97] transition-all duration-150 cursor-pointer"
          >
            Ok
          </button>
        </div>
      </Modal>

      <PlanCalculatorModal
        isOpen={isCalculatorOpen}
        onClose={() => setIsCalculatorOpen(false)}
        clientName={editingClient?.nome || undefined}
        onApply={({ totalValue, summary }) => {
          setModalPlanValue(totalValue.toFixed(2));
          setModalPlanObs(summary);
          setIsCalculatorOpen(false);
        }}
      />
    </div>
  );
}
