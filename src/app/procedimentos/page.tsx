"use client";

import { useProcedures, useSupabase, type Procedure } from "@/hooks/use-data";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, Search, Scissors, Trash2, XCircle } from "lucide-react";
import { useMemo, useState } from "react";
import { Modal } from "@/components/shared/modal";
import { InlineInput } from "@/components/shared/inline-input";

const parsePrice = (value: string | number) => {
  const parsed = Number(String(value).replace(",", "."));
  return isNaN(parsed) ? 0 : parsed;
};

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
      const { error } = await supabase.from("procedimentos").update(data).eq("id", id);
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
    return (
      <div className="flex items-center justify-center h-full">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-brand-primary"></div>
      </div>
    );
  }

  return (
    <div className="px-4 pt-6 sm:px-8 sm:pt-6 space-y-6 animate-in fade-in duration-500 pb-32 max-w-5xl mx-auto">
      {/* Header and Search/Controls Row */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div>
          <h2 className="text-3xl font-black tracking-tight text-text-primary uppercase italic leading-none">
            Procedimentos{" "}
            <span className="text-text-secondary font-medium lowercase">
              ({filteredProcedures.length})
            </span>
          </h2>
          <p className="text-[8px] font-black text-text-muted uppercase tracking-[0.2em] mt-1">
            Tabela de Preços Padrão
          </p>
        </div>

        {/* Controls Container */}
        <div className="flex flex-wrap items-center gap-3 flex-1 xl:justify-end">
          <div className="flex flex-wrap gap-2 items-center bg-surface-section/30 p-2 rounded-2xl border-none shadow-2xl flex-1 max-w-xl">
            <div className="flex-1 min-w-[200px] relative group">
              <Search
                className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted group-focus-within:text-brand-primary transition-colors"
                size={14}
              />
              <input
                type="text"
                placeholder="Buscar procedimento..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full bg-surface-page/50 border-none pl-9 pr-3 h-9 rounded-xl outline-none focus:bg-surface-page/80 transition-all font-bold text-[10px] uppercase text-white shadow-inner"
              />
            </div>
            {searchTerm && (
              <button
                onClick={() => setSearchTerm("")}
                className="text-[9px] font-black text-text-muted uppercase tracking-widest hover:text-white transition-colors flex items-center gap-1.5 px-2 border-none cursor-pointer"
              >
                <XCircle size={12} /> Limpar
              </button>
            )}
          </div>

          <button
            onClick={() => setIsModalOpen(true)}
            className="w-10 h-10 bg-brand-primary text-surface-page rounded-2xl flex items-center justify-center hover:scale-105 active:scale-95 transition-all shadow-lg shadow-brand-primary/10 border-none shrink-0 cursor-pointer"
            title="Novo Procedimento"
          >
            <Plus size={18} />
          </button>
        </div>
      </div>

      {/* Procedure Rows */}
      {filteredProcedures.length === 0 ? (
        <div className="py-20 text-center text-text-muted italic text-[10px] uppercase font-bold tracking-widest opacity-30">
          Nenhum procedimento encontrado
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 lg:gap-4">
          {filteredProcedures.map((procedure) => (
            <div
              key={procedure.id}
              className="bg-surface-section/30 hover:bg-surface-section/50 rounded-[1.5rem] p-4 lg:p-5 transition-all duration-300 flex flex-col gap-4 h-full border-none group shadow-lg hover:shadow-2xl hover:-translate-y-0.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="w-9 h-9 rounded-xl bg-surface-page flex items-center justify-center text-brand-primary shrink-0 shadow-xl group-hover:scale-110 transition-transform">
                  <Scissors size={15} />
                </div>

                <button
                  onClick={() => setProcedureToDelete(procedure)}
                  className="p-2 rounded-xl text-text-muted hover:text-rose-500 hover:bg-white/5 transition-all border-none shrink-0 cursor-pointer opacity-60 group-hover:opacity-100"
                  title="Excluir procedimento"
                >
                  <Trash2 size={14} />
                </button>
              </div>

              <div className="min-w-0">
                <InlineInput
                  value={procedure.nome || ""}
                  placeholder="Nome do procedimento..."
                  onSave={(value) => {
                    const nome = value.trim();
                    if (!nome || nome === procedure.nome) return;
                    updateMutation.mutate({ id: procedure.id, data: { nome } });
                  }}
                  className="text-xs lg:text-[13px] font-black uppercase tracking-tight text-white"
                />
              </div>

              <div className="mt-auto flex items-end justify-between gap-3 bg-surface-page/50 rounded-2xl px-3 py-2">
                <span className="text-[7px] lg:text-[8px] font-black text-text-muted uppercase tracking-widest leading-tight">
                  Valor padrão
                </span>
                <InlineInput
                  type="number"
                  prefix="R$"
                  value={Number(procedure.preco ?? 0).toFixed(2)}
                  onSave={(value) =>
                    updateMutation.mutate({
                      id: procedure.id,
                      data: { preco: parsePrice(value) },
                    })
                  }
                  className="w-24 shrink-0 text-sm lg:text-base font-black text-brand-primary justify-end"
                />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* New Procedure Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Novo Procedimento"
        subtitle="Nome e valor padrão"
        icon={<Scissors size={18} />}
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
          className="flex flex-col gap-3 py-2 w-full"
        >
          <div className="figma-form-group">
            <label className="figma-form-label">Nome do Procedimento</label>
            <input
              name="nome"
              required
              placeholder="CORTE + BARBA"
              className="figma-form-input uppercase font-bold"
            />
          </div>

          <div className="figma-form-group">
            <label className="figma-form-label">Valor Padrão (R$)</label>
            <input
              type="number"
              step="0.01"
              min="0"
              name="preco"
              required
              placeholder="0,00"
              className="figma-form-input font-bold"
            />
          </div>

          <button
            type="submit"
            disabled={createMutation.isPending}
            className="figma-form-button-save border-none"
          >
            {createMutation.isPending ? "Salvando..." : "Salvar"}
          </button>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        isOpen={!!procedureToDelete}
        onClose={() => setProcedureToDelete(null)}
        title="Excluir Procedimento"
      >
        <div className="flex flex-col gap-4 py-1 text-center">
          <p className="text-[11px] font-bold text-text-secondary leading-normal">
            Deseja excluir{" "}
            <span className="text-white font-black uppercase">
              &quot;{procedureToDelete?.nome}&quot;
            </span>{" "}
            da tabela de preços?
            <br />
            Os agendamentos antigos mantêm o nome registrado no histórico.
          </p>

          <div className="flex flex-col gap-2 w-full">
            <button
              onClick={() => procedureToDelete && deleteMutation.mutate(procedureToDelete.id)}
              disabled={deleteMutation.isPending}
              className="w-full py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-[9px] font-black uppercase tracking-wider border-none transition-all active:scale-95 cursor-pointer"
            >
              {deleteMutation.isPending ? "Excluindo..." : "Excluir Procedimento"}
            </button>

            <button
              onClick={() => setProcedureToDelete(null)}
              className="w-full py-2 bg-transparent text-text-muted hover:text-white text-[9px] font-black uppercase tracking-wider border-none cursor-pointer"
            >
              Cancelar
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
