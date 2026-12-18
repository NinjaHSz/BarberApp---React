"use client";

import { useProcedures, useSupabase, type Procedure } from "@/hooks/use-data";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, Scissors, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { Modal } from "@/components/shared/modal";
import { InlineInput } from "@/components/shared/inline-input";
import { ExpandableSearch } from "@/components/shared/expandable-search";

const parsePrice = (value: string | number) => {
  const parsed = Number(String(value).replace(",", "."));
  return isNaN(parsed) ? 0 : parsed;
};

function ProceduresSkeleton() {
  return (
    <div className="w-full px-4 sm:px-6 pt-6 md:pt-8 space-y-6 animate-pulse">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-2 shrink-0">
          <div className="h-[34px] w-44 rounded-[10px] bg-surface-subtle" />
          <div className="h-4 w-48 rounded-[6px] bg-surface" />
        </div>
        <div className="flex flex-wrap items-center gap-2 flex-1 lg:justify-end">
          <div className="h-[44px] md:h-[40px] w-full sm:w-[240px] rounded-[14px] bg-surface-subtle" />
          <div className="w-[44px] h-[44px] md:w-[40px] md:h-[40px] rounded-full bg-surface-subtle shrink-0" />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div
            key={i}
            className="bg-surface rounded-[20px] p-4 flex flex-col justify-between gap-2"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="h-6 w-36 rounded-[10px] bg-surface-subtle" />
              <div className="w-[44px] h-[44px] md:w-[36px] md:h-[36px] rounded-[10px] bg-surface-subtle shrink-0" />
            </div>
            <div className="h-6 w-24 rounded-[8px] bg-surface-subtle" />
          </div>
        ))}
      </div>
    </div>
  );
}

export default function ProceduresPage() {
  const queryClient = useQueryClient();
  const supabase = useSupabase();
  const { data: procedures = [], isLoading } = useProcedures();

  const [searchTerm, setSearchTerm] = useState("");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [procedureToDelete, setProcedureToDelete] = useState<Procedure | null>(null);

  const filteredProcedures = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    if (!term) return procedures;
    return procedures.filter((p) => p.nome?.toLowerCase().includes(term));
  }, [procedures, searchTerm]);

  const updateMutation = useMutation({
    mutationFn: async ({
      id,
      data,
    }: {
      id: number;
      data: Partial<Pick<Procedure, "nome" | "preco">>;
    }) => {
      const { error } = await supabase
        .from("procedimentos")
        .update(data)
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["procedures"] }),
  });

  const createMutation = useMutation({
    mutationFn: async ({ nome, preco }: { nome: string; preco: number }) => {
      const existing = procedures.find(
        (p) => p.nome?.trim().toLowerCase() === nome.toLowerCase()
      );

      if (existing) {
        const { error } = await supabase
          .from("procedimentos")
          .update({ preco })
          .eq("id", existing.id);
        if (error) throw error;
        return;
      }

      const { error } = await supabase.from("procedimentos").insert([{ nome, preco }]);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["procedures"] });
      setIsModalOpen(false);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      const { error } = await supabase.from("procedimentos").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["procedures"] });
      setProcedureToDelete(null);
    },
  });

  if (isLoading) {
    return <ProceduresSkeleton />;
  }

  return (
    <div className="w-full px-4 sm:px-6 pt-6 md:pt-8 space-y-6">
      <header className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex flex-col gap-1 shrink-0">
          <h1 className="text-[28px] leading-[34px] font-semibold tracking-[-0.02em] text-label">
            Procedimentos
          </h1>
          <p className="text-[14px] leading-[20px] font-medium text-label-secondary tabular-nums">
            {filteredProcedures.length}{" "}
            {filteredProcedures.length === 1
              ? "procedimento cadastrado"
              : "procedimentos cadastrados"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 flex-1 lg:justify-end">
          <ExpandableSearch
            value={searchTerm}
            onChange={setSearchTerm}
            placeholder="Buscar procedimento..."
            ariaLabel="Buscar procedimento"
          />

          <button
            type="button"
            onClick={() => setIsModalOpen(true)}
            aria-label="Novo procedimento"
            title="Novo procedimento"
            className="inline-flex items-center justify-center w-[44px] h-[44px] md:w-[40px] md:h-[40px] rounded-full bg-tint text-on-tint border-0 transition-transform duration-150 hover:opacity-90 active:scale-[0.97] shrink-0 cursor-pointer"
          >
            <Plus size={20} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>
      </header>

      <section aria-label="Catálogo de procedimentos">
        {filteredProcedures.length === 0 ? (
          <div className="bg-surface rounded-[20px] border-0 py-16 px-6 flex flex-col items-center justify-center text-center">
            <div className="w-11 h-11 rounded-[14px] bg-surface-subtle border-0 flex items-center justify-center text-label-secondary mb-3">
              <Scissors size={18} strokeWidth={1.75} aria-hidden="true" />
            </div>
            <p className="text-[15px] font-medium text-label">
              Nenhum procedimento encontrado
            </p>
            <p className="text-[13px] text-label-secondary mt-1 max-w-xs">
              {searchTerm
                ? "Tente buscar com outro termo ou limpe o filtro."
                : "Adicione o primeiro procedimento à sua tabela de preços."}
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
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {filteredProcedures.map((procedure) => (
              <article
                key={procedure.id}
                className="bg-surface rounded-[20px] p-4 flex flex-col justify-between gap-2 border-0"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <InlineInput
                      value={procedure.nome || ""}
                      placeholder="Nome do procedimento..."
                      onSave={(value) => {
                        const nome = value.trim();
                        if (!nome || nome === procedure.nome) return;
                        updateMutation.mutate({ id: procedure.id, data: { nome } });
                      }}
                      className="px-2 py-1 -mx-2 rounded-[10px] bg-transparent focus:bg-surface-subtle text-[17px] leading-[22px] tracking-[-0.01em] font-semibold text-label uppercase border-0"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => setProcedureToDelete(procedure)}
                    aria-label={`Excluir ${procedure.nome}`}
                    title="Excluir procedimento"
                    className="w-[44px] h-[44px] md:w-[36px] md:h-[36px] shrink-0 rounded-[10px] bg-surface-subtle hover:bg-surface-elevated text-label-secondary hover:text-status-danger flex items-center justify-center transition-colors duration-150 active:scale-[0.97] border-0 cursor-pointer"
                  >
                    <Trash2 size={16} strokeWidth={1.75} aria-hidden="true" />
                  </button>
                </div>

                <div className="flex items-baseline gap-1 text-[17px] leading-[22px] tracking-[-0.01em] font-semibold text-label tabular-nums">
                  <span className="text-[13px] leading-4 font-medium text-label-secondary shrink-0">
                    R$
                  </span>
                  <div className="min-w-0 flex-1">
                    <InlineInput
                      type="number"
                      value={Number(procedure.preco ?? 0).toFixed(2)}
                      onSave={(value) =>
                        updateMutation.mutate({
                          id: procedure.id,
                          data: { preco: parsePrice(value) },
                        })
                      }
                      className="px-2 py-0.5 -mx-2 rounded-[10px] bg-transparent focus:bg-surface-subtle text-[17px] leading-[22px] tracking-[-0.01em] font-semibold text-label tabular-nums border-0"
                    />
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Novo procedimento"
        subtitle="Nome e valor padrão"
        icon={<Scissors size={18} strokeWidth={1.75} />}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const formData = new FormData(e.currentTarget);
            const nome = String(formData.get("nome") || "").trim();
            if (!nome) return;
            createMutation.mutate({
              nome,
              preco: parsePrice(String(formData.get("preco") || "0")),
            });
          }}
          className="flex flex-col gap-3.5 py-1 w-full"
        >
          <div className="figma-form-group">
            <label htmlFor="procedure-name" className="figma-form-label">
              Nome do procedimento
            </label>
            <input
              id="procedure-name"
              name="nome"
              required
              placeholder="Ex.: Corte + barba"
              className="figma-form-input"
            />
          </div>

          <div className="figma-form-group">
            <label htmlFor="procedure-price" className="figma-form-label">
              Valor padrão (R$)
            </label>
            <input
              id="procedure-price"
              type="number"
              step="0.01"
              min="0"
              name="preco"
              required
              placeholder="0,00"
              className="figma-form-input tabular-nums"
            />
          </div>

          <button
            type="submit"
            disabled={createMutation.isPending}
            className="figma-form-button-save"
          >
            {createMutation.isPending ? "Salvando..." : "Salvar"}
          </button>
        </form>
      </Modal>

      <Modal
        isOpen={!!procedureToDelete}
        onClose={() => setProcedureToDelete(null)}
        title="Excluir procedimento"
      >
        <div className="flex flex-col gap-5 py-1">
          <p className="text-[14px] text-label-secondary leading-relaxed">
            Deseja excluir{" "}
            <span className="text-label font-semibold">
              &ldquo;{procedureToDelete?.nome}&rdquo;
            </span>{" "}
            da tabela de preços? Os agendamentos antigos mantêm o nome registrado
            no histórico.
          </p>

          <div className="flex flex-col-reverse sm:flex-row gap-2.5 w-full">
            <button
              type="button"
              onClick={() => setProcedureToDelete(null)}
              className="flex-1 min-h-[44px] sm:min-h-[40px] px-4 rounded-full bg-surface-subtle hover:bg-surface-elevated text-label text-[14px] font-medium border-0 active:scale-[0.97] transition-all duration-150 cursor-pointer"
            >
              Cancelar
            </button>

            <button
              type="button"
              onClick={() =>
                procedureToDelete && deleteMutation.mutate(procedureToDelete.id)
              }
              disabled={deleteMutation.isPending}
              className="flex-1 min-h-[44px] sm:min-h-[40px] px-4 rounded-full bg-status-danger hover:opacity-90 text-white text-[14px] font-semibold border-0 active:scale-[0.97] transition-all duration-150 disabled:opacity-50 cursor-pointer"
            >
              {deleteMutation.isPending ? "Excluindo..." : "Excluir procedimento"}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
