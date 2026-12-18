"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { LayoutGroup, motion, useReducedMotion } from "framer-motion";
import {
  LayoutGrid,
  Calendar,
  Users,
  CreditCard,
  Scissors,
  Receipt,
  Landmark,
  RefreshCw,
} from "lucide-react";
import { cn } from "@/lib/utils";

const navItems = [
  { href: "/", icon: LayoutGrid, label: "Painel" },
  { href: "/agenda", icon: Calendar, label: "Agenda" },
  { href: "/clientes", icon: Users, label: "Clientes" },
  { href: "/planos", icon: CreditCard, label: "Planos" },
  { href: "/procedimentos", icon: Scissors, label: "Procedimentos" },
  { href: "/saidas", icon: Receipt, label: "Saídas" },
  { href: "/contas-cadastradas", icon: Landmark, label: "Contas" },
];

export function FloatingDock() {
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const shouldReduceMotion = useReducedMotion() ?? false;
  const [isSyncing, setIsSyncing] = useState(false);
  const [showToast, setShowToast] = useState(false);

  const pillTransition = shouldReduceMotion
    ? { duration: 0 }
    : { type: "spring" as const, stiffness: 420, damping: 32, mass: 0.8 };

  const handleSync = async () => {
    if (isSyncing) return;
    setIsSyncing(true);
    await queryClient.invalidateQueries();
    await new Promise((r) => setTimeout(r, 600));
    setIsSyncing(false);
    setShowToast(true);
    setTimeout(() => setShowToast(false), 2200);
  };

  return (
    <>
      {showToast && (
        <div
          role="status"
          aria-live="polite"
          className="liquid-glass fixed bottom-[84px] left-1/2 -translate-x-1/2 px-4 py-2 rounded-full text-[13px] font-medium text-label z-50 pointer-events-none"
        >
          Dados sincronizados
        </div>
      )}

      <div
        suppressHydrationWarning
        className="fixed bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-1.5 sm:gap-3 z-40 max-w-[calc(100vw-16px)] pb-[env(safe-area-inset-bottom)]"
      >
        <LayoutGroup id="floating-dock">
          <nav
            aria-label="Navegação principal"
            className="liquid-glass w-fit h-[48px] sm:h-[56px] p-[5px] sm:p-[6px] rounded-full flex items-center gap-[2px] sm:gap-[4px]"
          >
            {navItems.map((item) => {
              const isActive =
                item.href === "/"
                  ? pathname === "/"
                  : pathname === item.href || pathname.startsWith(`${item.href}/`);
              const Icon = item.icon;

              return (
                <div key={item.href} className="relative flex items-center">
                  <Link
                    href={item.href}
                    aria-label={item.label}
                    aria-current={isActive ? "page" : undefined}
                    title={item.label}
                    className={cn(
                      "group relative w-[38px] h-[38px] sm:w-[44px] sm:h-[44px] rounded-full inline-flex items-center justify-center transition-colors duration-150",
                      isActive
                        ? "text-on-tint"
                        : "text-label-secondary hover:text-label hover:bg-surface-elevated active:scale-[0.97]"
                    )}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="dock-active-pill"
                        transition={pillTransition}
                        className="absolute inset-0 rounded-full bg-tint"
                        aria-hidden="true"
                      />
                    )}

                    <Icon
                      size={18}
                      strokeWidth={isActive ? 2 : 1.75}
                      className="relative z-10 shrink-0 sm:w-5 sm:h-5"
                      aria-hidden="true"
                    />

                    <span className="hidden md:block pointer-events-none opacity-0 group-hover:opacity-100 liquid-glass px-3 py-1 rounded-[10px] text-xs font-medium text-label absolute -top-10 left-1/2 -translate-x-1/2 whitespace-nowrap transition-opacity duration-150">
                      {item.label}
                    </span>
                  </Link>
                </div>
              );
            })}
          </nav>
        </LayoutGroup>

        <button
          type="button"
          onClick={handleSync}
          disabled={isSyncing}
          aria-label="Sincronizar dados"
          aria-busy={isSyncing}
          title="Sincronizar dados"
          className="liquid-glass w-[42px] h-[42px] sm:w-[56px] sm:h-[56px] rounded-full flex items-center justify-center text-label hover:bg-surface-elevated transition-all duration-150 ease-out active:scale-[0.97] shrink-0 border-0 cursor-pointer disabled:opacity-60"
        >
          <RefreshCw
            size={18}
            strokeWidth={1.75}
            aria-hidden="true"
            className={cn("sm:w-5 sm:h-5", isSyncing && "animate-spin")}
          />
        </button>
      </div>
    </>
  );
}
