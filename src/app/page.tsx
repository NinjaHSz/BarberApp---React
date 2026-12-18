"use client";

import { useDashboardRevenue } from "@/hooks/use-dashboard-revenue";
import { buildChartLabels, type ChartGranularity } from "@/lib/dashboard-revenue";
import {
  Clock,
  Calendar,
  TrendingUp,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { cn, MONTH_OPTIONS, formatCurrency, capitalize } from "@/lib/utils";
import { useState, useMemo, useCallback, useEffect } from "react";
import {
  format,
  isToday,
  isThisMonth,
  startOfMonth,
  endOfMonth,
  addDays,
  subDays,
  eachDayOfInterval,
} from "date-fns";
import { ptBR } from "date-fns/locale";
import { PremiumSelector } from "@/components/shared/premium-selector";
import { useAgenda } from "@/lib/contexts/agenda-context";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Filler,
  Legend,
  type ChartOptions,
  type ScriptableContext,
} from "chart.js";
import { Line } from "react-chartjs-2";

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Filler,
  Legend
);

const TIMEFRAME_OPTIONS: { value: ChartGranularity; label: string }[] = [
  { value: "diario", label: "Diário" },
  { value: "semanal", label: "Semanal" },
  { value: "mensal", label: "Mensal" },
  { value: "anual", label: "Anual" },
];

interface KPICardProps {
  title: string;
  value: string;
  icon: React.ElementType;
  meta?: string;
}

function KPICard({ title, value, icon: Icon, meta }: KPICardProps) {
  return (
    <article className="bg-surface text-on-surface rounded-[20px] p-5 md:p-6 border-0 flex flex-col justify-between gap-4 h-full">
      <header className="flex items-center justify-between gap-2">
        <h2 className="text-[13px] font-medium leading-4 text-label-secondary">
          {title}
        </h2>
        <Icon size={18} strokeWidth={1.75} className="text-label-tertiary shrink-0" aria-hidden="true" />
      </header>
      <div className="flex flex-col gap-1">
        <p className="text-[28px] leading-[34px] font-semibold tracking-[-0.02em] text-label tabular-nums truncate">
          {value}
        </p>
        {meta && (
          <p className="text-xs font-medium leading-4 text-label-tertiary tabular-nums truncate">
            {meta}
          </p>
        )}
      </div>
    </article>
  );
}

function DashboardSkeleton() {
  return (
    <div className="w-full px-4 sm:px-6 pt-6 md:pt-8 space-y-6 animate-pulse">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="h-[34px] w-28 rounded-[10px] bg-surface-subtle" />
          <div className="h-5 w-52 rounded-[8px] bg-surface" />
        </div>
        <div className="h-[44px] md:h-[40px] w-full sm:w-72 rounded-full bg-surface" />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-[136px] rounded-[20px] bg-surface p-6 space-y-4">
            <div className="flex justify-between">
              <div className="h-4 w-20 rounded bg-surface-subtle" />
              <div className="h-4 w-4 rounded bg-surface-subtle" />
            </div>
            <div className="h-8 w-36 rounded bg-surface-subtle" />
          </div>
        ))}
      </div>
      <div className="h-[400px] rounded-[20px] bg-surface p-6" />
    </div>
  );
}

export default function DashboardPage() {
  const { selectedDate: currentDate, setSelectedDate: setCurrentDate } = useAgenda();
  const [chartTimeframe, setChartTimeframe] = useState<ChartGranularity>("mensal");
  const {
    data: revenueData,
    isLoading,
    isError,
    refetch,
  } = useDashboardRevenue(currentDate, chartTimeframe);

  const handleDayChange = useCallback(
    (delta: number) =>
      setCurrentDate((prev) =>
        delta > 0 ? addDays(prev, delta) : subDays(prev, Math.abs(delta))
      ),
    [setCurrentDate]
  );

  useEffect(() => {
    const handleArrowKeys = (e: KeyboardEvent) => {
      const activeEl = document.activeElement;
      if (
        activeEl &&
        (activeEl.tagName === "INPUT" ||
          activeEl.tagName === "TEXTAREA" ||
          activeEl.tagName === "SELECT" ||
          activeEl.hasAttribute("contenteditable"))
      ) {
        return;
      }

      if (e.key === "ArrowLeft") {
        handleDayChange(-1);
      } else if (e.key === "ArrowRight") {
        handleDayChange(1);
      }
    };

    window.addEventListener("keydown", handleArrowKeys);
    return () => window.removeEventListener("keydown", handleArrowKeys);
  }, [handleDayChange]);

  const handleDaySelect = useCallback(
    (day: number) => {
      setCurrentDate((prev) => {
        const d = new Date(prev);
        d.setDate(day);
        return d;
      });
    },
    [setCurrentDate]
  );

  const handleMonthSelect = useCallback(
    (month: number) => {
      setCurrentDate((prev) => {
        const d = new Date(prev);
        d.setMonth(month - 1);
        return d;
      });
    },
    [setCurrentDate]
  );

  const handleYearSelect = useCallback(
    (year: number) => {
      setCurrentDate((prev) => {
        const d = new Date(prev);
        d.setFullYear(year);
        return d;
      });
    },
    [setCurrentDate]
  );

  const handleGoToday = useCallback(() => {
    setCurrentDate(new Date());
  }, [setCurrentDate]);

  const stats = revenueData?.stats ?? { day: 0, month: 0, year: 0 };

  const dayOptions = useMemo(() => {
    const daysInMonth = eachDayOfInterval({
      start: startOfMonth(currentDate),
      end: endOfMonth(currentDate),
    });
    return daysInMonth.map((d: Date) => {
      const weekday = capitalize(format(d, "EEE", { locale: ptBR }).replace(".", "").slice(0, 3));
      return { value: d.getDate(), label: `${weekday}, ${format(d, "dd")}` };
    });
  }, [currentDate]);

  const yearOptions = useMemo(() => {
    const startYear = 2024;
    const endYear = new Date().getFullYear() + 2;
    const options = [];
    for (let y = startYear; y <= endYear; y++) {
      options.push({ value: y, label: String(y) });
    }
    return options;
  }, []);

  const chartData = useMemo(() => {
    const labels = buildChartLabels(currentDate, chartTimeframe);
    const revenues = revenueData?.chartValues ?? [];

    return {
      labels,
      datasets: [
        {
          fill: true,
          label: "Faturamento",
          data: revenues,
          borderColor: "#FAFAFA",
          backgroundColor: (context: ScriptableContext<"line">) => {
            const { chart } = context;
            const { ctx, chartArea } = chart;
            if (!chartArea) return "rgba(250, 250, 250, 0.08)";
            const gradient = ctx.createLinearGradient(0, chartArea.top, 0, chartArea.bottom);
            gradient.addColorStop(0, "rgba(250, 250, 250, 0.18)");
            gradient.addColorStop(1, "rgba(250, 250, 250, 0)");
            return gradient;
          },
          tension: 0.35,
          borderWidth: 2.25,
          pointRadius: 0,
          pointHoverRadius: 5,
          pointHoverBackgroundColor: "#FAFAFA",
          pointHoverBorderColor: "#09090B",
          pointHoverBorderWidth: 0,
        },
      ],
    };
  }, [revenueData?.chartValues, currentDate, chartTimeframe]);

  const chartOptions = useMemo<ChartOptions<"line">>(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      interaction: {
        mode: "index",
        intersect: false,
      },
      plugins: {
        legend: {
          display: false,
        },
        tooltip: {
          backgroundColor: "#18181C",
          titleColor: "#A1A1AA",
          bodyColor: "#FAFAFA",
          borderWidth: 0,
          padding: 12,
          cornerRadius: 14,
          displayColors: false,
          titleFont: { size: 12, weight: 500 },
          bodyFont: { size: 14, weight: 600 },
          callbacks: {
            label: (ctx) => formatCurrency(Number(ctx.parsed.y ?? 0)),
          },
        },
      },
      scales: {
        y: {
          beginAtZero: true,
          border: { display: false },
          grid: {
            color: "rgba(250, 250, 250, 0.06)",
          },
          ticks: {
            color: "#82828C",
            font: { size: 12 },
            padding: 8,
            callback: (value) => {
              const num = Number(value);
              if (num === 0) return "R$ 0";
              if (num >= 1000) {
                return `R$ ${(num / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}k`;
              }
              return `R$ ${num}`;
            },
          },
        },
        x: {
          border: { display: false },
          grid: {
            display: false,
          },
          ticks: {
            color: "#82828C",
            font: { size: 12 },
            padding: 8,
            maxRotation: 0,
            autoSkipPadding: 16,
          },
        },
      },
    }),
    []
  );

  if (isLoading) {
    return <DashboardSkeleton />;
  }

  const todayActive = isToday(currentDate);
  const formattedMonth = capitalize(format(currentDate, "MMMM", { locale: ptBR }));
  const formattedFullDate = capitalize(
    format(currentDate, "EEEE, d 'de' MMMM 'de' yyyy", { locale: ptBR })
  );
  const activeTimeframeLabel =
    TIMEFRAME_OPTIONS.find((t) => t.value === chartTimeframe)?.label.toLowerCase() ?? "mensal";

  return (
    <div className="w-full px-4 sm:px-6 pt-6 md:pt-8 space-y-6">
      <header className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-[28px] leading-[34px] font-semibold tracking-[-0.02em] text-label">
            Painel
          </h1>
          <p className="text-[14px] font-medium leading-5 text-label-secondary">
            Lucas do Corte · {formattedFullDate}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="liquid-glass rounded-full p-[4px] flex items-center gap-1 h-[44px] md:h-[40px]">
            <button
              type="button"
              onClick={() => handleDayChange(-1)}
              aria-label="Dia anterior"
              className="w-9 h-9 md:w-8 md:h-8 rounded-full flex items-center justify-center text-label-secondary hover:text-label hover:bg-surface-elevated transition-all duration-150 ease-out active:scale-[0.97] border-0 cursor-pointer"
            >
              <ChevronLeft size={18} strokeWidth={1.75} aria-hidden="true" />
            </button>

            <div className="flex items-center gap-1 px-1">
              <PremiumSelector
                value={currentDate.getDate()}
                options={dayOptions}
                onSelect={handleDaySelect}
                ariaLabel="Selecionar dia"
                className="bg-transparent hover:bg-surface-elevated rounded-[10px] h-8 min-h-0 px-2"
              />
              <PremiumSelector
                value={currentDate.getMonth() + 1}
                options={MONTH_OPTIONS}
                onSelect={handleMonthSelect}
                ariaLabel="Selecionar mês"
                className="bg-transparent hover:bg-surface-elevated rounded-[10px] h-8 min-h-0 px-2"
              />
              <PremiumSelector
                value={currentDate.getFullYear()}
                options={yearOptions}
                onSelect={handleYearSelect}
                ariaLabel="Selecionar ano"
                className="bg-transparent hover:bg-surface-elevated rounded-[10px] h-8 min-h-0 px-2"
              />
            </div>

            <button
              type="button"
              onClick={() => handleDayChange(1)}
              aria-label="Próximo dia"
              className="w-9 h-9 md:w-8 md:h-8 rounded-full flex items-center justify-center text-label-secondary hover:text-label hover:bg-surface-elevated transition-all duration-150 ease-out active:scale-[0.97] border-0 cursor-pointer"
            >
              <ChevronRight size={18} strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>

          {!todayActive && (
            <button
              type="button"
              onClick={handleGoToday}
              className="liquid-glass h-[44px] md:h-[40px] px-4 rounded-full text-[14px] font-medium text-label hover:bg-surface-elevated transition-all duration-150 ease-out active:scale-[0.97] border-0 cursor-pointer"
            >
              Hoje
            </button>
          )}
        </div>
      </header>

      {isError ? (
        <section className="bg-surface rounded-[20px] p-8 text-center space-y-3 border-0">
          <p className="text-[15px] font-medium text-label">
            Não foi possível carregar o faturamento.
          </p>
          <p className="text-[13px] text-label-secondary">
            Verifique a conexão e tente novamente.
          </p>
          <button
            type="button"
            onClick={() => refetch()}
            className="inline-flex items-center justify-center px-5 h-[40px] rounded-full bg-tint text-on-tint text-[14px] font-medium hover:opacity-90 active:scale-[0.97] transition-all duration-150 border-0 cursor-pointer"
          >
            Tentar novamente
          </button>
        </section>
      ) : (
        <div className="flex flex-col gap-6">
          <section
            aria-label="Resumo financeiro"
            className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch"
          >
            <KPICard
              title={todayActive ? "Hoje" : format(currentDate, "dd/MM/yyyy")}
              value={formatCurrency(stats.day)}
              icon={Clock}
              meta={todayActive ? "Faturamento do dia" : "Faturamento da data"}
            />
            <KPICard
              title={isThisMonth(currentDate) ? "Mês atual" : formattedMonth}
              value={formatCurrency(stats.month)}
              icon={Calendar}
              meta={`Acumulado de ${formattedMonth.toLowerCase()}`}
            />
            <KPICard
              title="Ano"
              value={formatCurrency(stats.year)}
              icon={TrendingUp}
              meta={`Acumulado em ${currentDate.getFullYear()}`}
            />
          </section>

          <section
            aria-label="Gráfico de faturamento"
            className="bg-surface rounded-[20px] p-5 md:p-6 flex flex-col gap-6 border-0"
          >
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div className="flex flex-col gap-1">
                <h2 className="text-[17px] leading-[22px] font-semibold tracking-[-0.01em] text-label">
                  Faturamento
                </h2>
                <p className="text-[13px] font-medium leading-4 text-label-secondary tabular-nums">
                  Período {activeTimeframeLabel}
                </p>
              </div>

              <div
                role="tablist"
                aria-label="Período do faturamento"
                className="bg-surface-subtle p-[4px] rounded-[14px] inline-flex items-center gap-[2px] h-[40px] self-start sm:self-auto"
              >
                {TIMEFRAME_OPTIONS.map((option) => {
                  const active = option.value === chartTimeframe;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setChartTimeframe(option.value)}
                      className={cn(
                        "h-[32px] px-3 rounded-[10px] text-[13px] font-medium leading-4 transition-all duration-150 ease-out active:scale-[0.97] border-0 cursor-pointer",
                        active
                          ? "bg-surface-elevated text-label"
                          : "text-label-secondary hover:text-label"
                      )}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="h-[280px] sm:h-[320px] w-full">
              <Line data={chartData} options={chartOptions} />
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
