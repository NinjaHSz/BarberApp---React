"use client";

import { useMemo, useState } from "react";
import { Minus, Plus } from "lucide-react";
import { useProcedures } from "@/hooks/use-data";
import { cn, formatCurrency } from "@/lib/utils";
import { Modal } from "@/components/shared/modal";

export interface PlanCalculationResult {
  totalValue: number;
  totalCount: number;
  normalValue: number;
  totalDiscount: number;
  summary: string;
}

interface PlanCalculatorModalProps {
  isOpen: boolean;
  onClose: () => void;
  onApply: (result: PlanCalculationResult) => void;
  clientName?: string;
}

export function PlanCalculatorModal({
  isOpen,
  onClose,
  onApply,
  clientName,
}: PlanCalculatorModalProps) {
  const { data: procedures = [] } = useProcedures();
  const [quantities, setQuantities] = useState<Record<number, number>>({});
  const [discountPerItem, setDiscountPerItem] = useState("5");

  const billableProcedures = useMemo(() => {
    return procedures
      .filter((p) => Number(p.preco) > 0)
      .sort((a, b) => (a.nome || "").localeCompare(b.nome || "", "pt-BR"));
  }, [procedures]);

  const calculation = useMemo<PlanCalculationResult>(() => {
    let totalCount = 0;
    let normalValue = 0;
    const parts: string[] = [];

    for (const proc of billableProcedures) {
      const qty = quantities[proc.id] || 0;
      if (qty <= 0) continue;
      const price = Number(proc.preco) || 0;
      totalCount += qty;
      normalValue += qty * price;
      parts.push(`${qty}x ${proc.nome}`);
    }

    const unitDiscount = Math.max(
      0,
      parseFloat(discountPerItem.replace(",", ".")) || 0
    );
    const totalDiscount = Math.round(totalCount * unitDiscount * 100) / 100;
    const totalValue = Math.max(
      0,
      Math.round((normalValue - totalDiscount) * 100) / 100
    );

    return {
      totalValue,
      totalCount,
      normalValue: Math.round(normalValue * 100) / 100,
      totalDiscount,
      summary: parts.join(", "),
    };
  }, [billableProcedures, quantities, discountPerItem]);

  const resetState = () => {
    setQuantities({});
    setDiscountPerItem("5");
  };

  const handleClose = () => {
    resetState();
    onClose();
  };

  const handleApply = () => {
    if (calculation.totalCount === 0) return;
    const result = calculation;
    resetState();
    onApply(result);
  };

  const updateQuantity = (id: number, delta: number) => {
    setQuantities((prev) => {
      const next = Math.max(0, (prev[id] || 0) + delta);
      if (next === 0) {
        const copy = { ...prev };
        delete copy[id];
        return copy;
      }
      return { ...prev, [id]: next };
    });
  };

  const setQuantity = (id: number, raw: string) => {
    const digits = raw.replace(/\D/g, "");
    const parsed = digits ? parseInt(digits, 10) : 0;
    setQuantities((prev) => {
      if (!parsed || parsed <= 0) {
        const copy = { ...prev };
        delete copy[id];
        return copy;
      }
      return { ...prev, [id]: parsed };
    });
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title="Calculadora de plano"
      subtitle={
        clientName
          ? `Cliente: ${clientName}`
          : "Selecione os procedimentos do ciclo"
      }
      className="!max-w-[540px]"
    >
      <div className="flex flex-col gap-4 py-1">
        <div className="max-h-[260px] overflow-y-auto custom-scroll space-y-1.5 pr-1">
          {billableProcedures.length === 0 ? (
            <div className="rounded-[14px] bg-surface-subtle p-6 text-center text-[13px] text-label-secondary">
              Nenhum procedimento com valor cadastrado.
            </div>
          ) : (
            billableProcedures.map((proc) => {
              const qty = quantities[proc.id] || 0;
              const price = Number(proc.preco) || 0;

              return (
                <div
                  key={proc.id}
                  className={cn(
                    "flex items-center justify-between gap-3 rounded-[14px] px-3.5 py-2.5 transition-colors duration-150 border-0",
                    qty > 0 ? "bg-surface-elevated" : "bg-surface-subtle"
                  )}
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-bold text-label truncate">
                      {proc.nome}
                    </p>
                    <p className="text-[12px] text-label-secondary tabular-nums">
                      {formatCurrency(price)}
                      {qty > 0 && (
                        <span className="text-label-tertiary">
                          {" "}
                          · {formatCurrency(price * qty)}
                        </span>
                      )}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => updateQuantity(proc.id, -1)}
                      disabled={qty === 0}
                      aria-label={`Remover 1 ${proc.nome}`}
                      className="w-8 h-8 rounded-[10px] bg-surface hover:bg-surface-row text-label disabled:opacity-30 disabled:cursor-not-allowed flex items-center justify-center border-0 transition-colors cursor-pointer"
                    >
                      <Minus size={14} strokeWidth={2} aria-hidden="true" />
                    </button>

                    <input
                      type="text"
                      inputMode="numeric"
                      aria-label={`Quantidade de ${proc.nome}`}
                      value={qty === 0 ? "" : String(qty)}
                      placeholder="0"
                      onChange={(e) => setQuantity(proc.id, e.target.value)}
                      onFocus={(e) => e.target.select()}
                      className="w-10 h-8 px-1 rounded-[10px] bg-surface text-center text-[14px] font-bold text-label placeholder:text-label-tertiary tabular-nums border-0 focus:outline-none"
                    />

                    <button
                      type="button"
                      onClick={() => updateQuantity(proc.id, 1)}
                      aria-label={`Adicionar 1 ${proc.nome}`}
                      className="w-8 h-8 rounded-[10px] bg-tint text-on-tint hover:opacity-90 active:scale-[0.97] flex items-center justify-center border-0 transition-all cursor-pointer"
                    >
                      <Plus size={14} strokeWidth={2.25} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-between gap-3 rounded-[14px] bg-surface-subtle px-3.5 py-2.5 border-0">
          <label
            htmlFor="plan-calc-discount"
            className="text-[12px] font-medium text-label-secondary"
          >
            Desconto por procedimento
          </label>
          <div className="flex items-center gap-1.5 tabular-nums">
            <span className="text-[12px] font-medium text-label-tertiary">
              R$
            </span>
            <input
              id="plan-calc-discount"
              type="text"
              inputMode="decimal"
              value={discountPerItem}
              onChange={(e) => setDiscountPerItem(e.target.value)}
              className="w-16 h-8 px-2 rounded-[10px] bg-surface text-right text-[14px] font-bold text-label tabular-nums border-0 focus:outline-none"
            />
          </div>
        </div>

        <div className="bg-table-body rounded-[14px] p-3.5 space-y-1.5 tabular-nums border-0">
          <div className="flex items-center justify-between text-[12px]">
            <span className="text-label-secondary">Procedimentos</span>
            <span className="font-bold text-label">
              {calculation.totalCount}
            </span>
          </div>

          <div className="flex items-center justify-between text-[12px]">
            <span className="text-label-secondary">Valor normal</span>
            <span
              className={cn(
                "font-bold text-label-secondary",
                calculation.totalDiscount > 0 && "line-through"
              )}
            >
              {formatCurrency(calculation.normalValue)}
            </span>
          </div>

          <div className="flex items-center justify-between text-[12px]">
            <span className="text-label-secondary">Desconto</span>
            <span className="font-bold text-status-success">
              -{formatCurrency(calculation.totalDiscount)}
            </span>
          </div>

          <div className="flex items-center justify-between pt-1.5">
            <span className="text-[13px] font-bold text-label">
              Valor com plano
            </span>
            <span className="text-[20px] leading-[26px] font-bold text-label">
              {formatCurrency(calculation.totalValue)}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          {calculation.totalCount > 0 ? (
            <button
              type="button"
              onClick={resetState}
              className="h-[44px] px-4 rounded-full bg-surface-subtle hover:bg-surface-elevated text-label-secondary hover:text-label text-[13px] font-medium border-0 transition-colors cursor-pointer"
            >
              Limpar
            </button>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleClose}
              className="h-[44px] px-4 rounded-full bg-surface-subtle hover:bg-surface-elevated text-label text-[14px] font-medium border-0 transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleApply}
              disabled={calculation.totalCount === 0}
              className="h-[44px] px-5 rounded-full bg-tint text-on-tint text-[14px] font-medium border-0 hover:opacity-90 active:scale-[0.97] transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Aplicar no plano
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
