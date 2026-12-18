"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useClients, useSupabase, useAppointments, useProcedures } from "@/hooks/use-data";
import { ChevronLeft, Crown, Wand2, Trash2, Calendar, History, Clock, CalendarPlus, Calculator } from "lucide-react";
import { cn, PLAN_TYPES } from "@/lib/utils";
import { useState, useMemo, useEffect, useRef } from "react";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useAgenda } from "@/lib/contexts/agenda-context";
import { InlineInput } from "@/components/shared/inline-input";
import { InlineAutocomplete } from "@/components/shared/inline-autocomplete";
import { PaymentSelector } from "@/components/shared/payment-selector";
import { PremiumSelector } from "@/components/shared/premium-selector";
import { TimeSelector } from "@/components/shared/time-selector";
import { Modal } from "@/components/shared/modal";
import { PlanCalculatorModal } from "@/components/shared/plan-calculator-modal";
import { DayPicker } from "react-day-picker";

function ClientProfileSkeleton() {
  return (
    <div className="w-full px-4 sm:px-6 pt-4 md:pt-5 pb-6 space-y-4 animate-pulse">
      <div className="bg-surface rounded-[16px] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-2 flex-1">
          <div className="h-6 w-44 rounded-[8px] bg-surface-subtle" />
          <div className="h-3.5 w-40 rounded-[6px] bg-surface-subtle" />
          <div className="h-3.5 w-56 rounded-[6px] bg-surface-subtle" />
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <div className="h-8 w-24 rounded-full bg-surface-subtle" />
          <div className="h-8 w-20 rounded-full bg-surface-subtle" />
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

      <div className="h-[144px] rounded-[16px] bg-surface p-4" />

      <div className="bg-surface rounded-[16px] p-4 space-y-2.5">
        <div className="h-4 w-44 rounded-[6px] bg-surface-subtle" />
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-[52px] rounded-[12px] bg-surface-row" />
        ))}
      </div>
    </div>
  );
}

export default function ClientProfilePage() {
  const { id } = useParams();
  const router = useRouter();
  const { setSelectedDate } = useAgenda();
  const queryClient = useQueryClient();
  const supabase = useSupabase();
  const { data: clients = [], isLoading: loadingClients } = useClients();
  const { data: appointments = [] } = useAppointments();
  const { data: procedures = [] } = useProcedures();

  const client = useMemo(() => clients.find(c => String(c.id) === id), [clients, id]);

  const [showPreset, setShowPreset] = useState(false);
  const [dbUsage, setDbUsage] = useState(0);

  // Local preset state to prevent async saving delay issues
  const [localPreset, setLocalPreset] = useState<any>(null);
  const localPresetRef = useRef<any>({});

  useEffect(() => {
    localPresetRef.current = localPreset;
  }, [localPreset]);

  useEffect(() => {
    if (client?.preset) {
      try {
        const parsed = typeof client.preset === "string" ? JSON.parse(client.preset) : client.preset;
        setLocalPreset(parsed || {});
      } catch {
        setLocalPreset(client.preset || {});
      }
    } else {
      setLocalPreset({});
    }
  }, [client?.id]);

  // States for automatic batch plan scheduling
  const [isGenerateModalOpen, setIsGenerateModalOpen] = useState(false);
  const [generatedAppointments, setGeneratedAppointments] = useState<{ date: string; time: string }[]>([]);
  const [firstDate, setFirstDate] = useState<string>("");
  const [showFirstDatePicker, setShowFirstDatePicker] = useState(false);
  const [activeDatePickerIdx, setActiveDatePickerIdx] = useState<number | null>(null);
  const [intervalDays, setIntervalDays] = useState<number>(7);
  const [batchCount, setBatchCount] = useState<number>(4);
  const [procedureNaming, setProcedureNaming] = useState<"preset" | "x-dia">("x-dia");

  // Second default day states for batch scheduling
  const [hasSecondDay, setHasSecondDay] = useState(false);
  const [secondDayOfWeek, setSecondDayOfWeek] = useState("Terça-feira");
  const [secondDayTime, setSecondDayTime] = useState("14:00");

  // Multi-selection states for timeline appointments
  const [isSelectionMode, setIsSelectionMode] = useState(false);
  const [selectedApptIds, setSelectedApptIds] = useState<string[]>([]);

  // Pending Name Migration State
  const [isNameModalOpen, setIsNameModalOpen] = useState(false);
  const [pendingName, setPendingName] = useState("");

  // Delete Confirmation State
  const [confirmingDeleteId, setConfirmingDeleteId] = useState<string | null>(null);

  // Custom alerts/confirms states
  const [alertConfig, setAlertConfig] = useState<{ isOpen: boolean; title: string; message: string }>({
    isOpen: false,
    title: "",
    message: ""
  });
  const [isRemovePresetModalOpen, setIsRemovePresetModalOpen] = useState(false);
  const [isCalculatorOpen, setIsCalculatorOpen] = useState(false);

  const triggerAlert = (title: string, message: string) => {
    setAlertConfig({ isOpen: true, title, message });
  };

  const handleDeleteClick = (e: React.MouseEvent, apptId: string) => {
    e.stopPropagation();
    if (confirmingDeleteId !== apptId) {
      setConfirmingDeleteId(apptId);
      setTimeout(() => {
        setConfirmingDeleteId(prev => prev === apptId ? null : prev);
      }, 4000);
    } else {
      deleteAppointmentMutation.mutate({ apptId });
      setConfirmingDeleteId(null);
    }
  };

  const clientAppointments = useMemo(() => {
    if (!client) return [];
    return appointments
      .filter(a => a.client?.toLowerCase() === client.nome?.toLowerCase())
      .sort((a, b) => {
        const dateA = new Date(`${a.date}T${a.time || "00:00"}`);
        const dateB = new Date(`${b.date}T${b.time || "00:00"}`);
        return dateB.getTime() - dateA.getTime();
      });
  }, [appointments, client]);

  const handleSuggestPresets = () => {
    if (clientAppointments.length === 0) {
      triggerAlert("Preset", "Nenhum agendamento anterior encontrado para este cliente.");
      return;
    }
    const recentAppts = clientAppointments.slice(0, 10);

    const paymentCounts: { [key: string]: number } = {};
    const timeCounts: { [key: string]: number } = {};
    const dayOfWeekCounts: { [key: string]: number } = {};

    const weekdaysPT = [
      "Domingo",
      "Segunda-feira",
      "Terça-feira",
      "Quarta-feira",
      "Quinta-feira",
      "Sexta-feira",
      "Sábado"
    ];

    recentAppts.forEach(appt => {
      if (appt.paymentMethod) paymentCounts[appt.paymentMethod] = (paymentCounts[appt.paymentMethod] || 0) + 1;
      if (appt.time) {
        const cleanTime = appt.time.substring(0, 5);
        timeCounts[cleanTime] = (timeCounts[cleanTime] || 0) + 1;
      }
      if (appt.date) {
        try {
          const d = parseISO(appt.date);
          const dayName = weekdaysPT[d.getDay()];
          dayOfWeekCounts[dayName] = (dayOfWeekCounts[dayName] || 0) + 1;
        } catch {}
      }
    });

    const getMostFrequent = (counts: { [key: string]: number }) => {
      let max = 0;
      let result = "";
      Object.entries(counts).forEach(([k, v]) => {
        if (v > max) {
          max = v;
          result = k;
        }
      });
      return result;
    };

    const suggestedPayment = getMostFrequent(paymentCounts);
    const suggestedTime = getMostFrequent(timeCounts);
    const suggestedDay = getMostFrequent(dayOfWeekCounts);

    const newPreset = {
      service: localPresetRef.current?.service || "",
      value: localPresetRef.current?.value || "",
      payment: suggestedPayment || localPresetRef.current?.payment || "PIX",
      dayOfWeek: suggestedDay || localPresetRef.current?.dayOfWeek || "",
      time: suggestedTime || localPresetRef.current?.time || ""
    };

    setLocalPreset(newPreset);
    updateMutation.mutate({ preset: newPreset });
  };

  const lastAppointmentId = useMemo(() => {
    const todayStr = format(new Date(), "yyyy-MM-dd");
    const pastOrToday = clientAppointments.find(a => a.date <= todayStr);
    return pastOrToday ? pastOrToday.id : null;
  }, [clientAppointments]);

  const lastPlanDayNumber = useMemo(() => {
    if (!client) return 0;
    const limit = client.limite_cortes || 4;
    for (const appt of clientAppointments) {
      const serviceName = appt.service?.toUpperCase().trim() || "";
      if (serviceName === "RENOVAÇÃO 1º DIA") {
        return 1;
      }
      const match = serviceName.match(/^(\d+)º\s*DIA$/);
      if (match) {
        const num = parseInt(match[1]);
        if (num > 0 && num <= limit) {
          return num;
        }
      }
    }
    return 0;
  }, [clientAppointments, client?.limite_cortes]);

  const computedAppointmentsWithNames = useMemo(() => {
    if (!client) return [];

    if (procedureNaming === "preset") {
      const presetService = localPreset?.service || "A DEFINIR";
      return generatedAppointments.map(appt => ({
        ...appt,
        procedureName: presetService
      }));
    }

    const limit = client.limite_cortes || 4;
    let currentDayNumber = lastPlanDayNumber;
    const isFirstEver = lastPlanDayNumber === 0;

    return generatedAppointments.map((appt, idx) => {
      currentDayNumber++;
      if (currentDayNumber > limit) {
        currentDayNumber = 1;
      }

      let name = "";
      if (currentDayNumber === 1) {
        name = (isFirstEver && idx === 0) ? "1º DIA" : "RENOVAÇÃO 1º DIA";
      } else {
        name = `${currentDayNumber}º DIA`;
      }

      return {
        ...appt,
        procedureName: name
      };
    });
  }, [generatedAppointments, procedureNaming, client, lastPlanDayNumber, localPreset?.service]);

  const stats = useMemo(() => {
    const todayStr = format(new Date(), "yyyy-MM-dd");

    // Filter only records that already happened (up to today)
    const history = clientAppointments.filter(a => a.date <= todayStr);

    // Count UNIQUE DAYS for visits
    const uniqueDays = new Set(history.map(a => a.date)).size;

    const totalSpent = history.reduce((acc, a) => acc + (a.value || 0), 0);
    const lastVisit = history[0]?.date ? parseISO(history[0].date) : null;

    return {
      totalSpent,
      visitCount: uniqueDays,
      ticketMedio: uniqueDays ? totalSpent / uniqueDays : 0,
      lastVisit
    };
  }, [clientAppointments]);

  const planUsage = useMemo(() => {
    if (!client?.plano || client.plano === "Nenhum") return { used: 0, pct: 0, over: false };
    const used = dbUsage;
    const limit = client.limite_cortes || 0;
    const pct = limit > 0 ? Math.min(Math.round((used / limit) * 100), 100) : 0;
    return { used, pct, over: used >= limit && limit > 0 };
  }, [dbUsage, client]);

  const serviceSuggestions = useMemo(() =>
    procedures.map(p => ({
      id: String(p.id), label: p.nome, value: p.nome,
      subLabel: p.preco ? `R$ ${p.preco.toFixed(2)}` : undefined
    })), [procedures]);

  // Fetch real usage count from DB
  useEffect(() => {
    if (!client?.nome) return;
    const fetchUsage = async () => {
      // Find the latest "RENOVAÇÃO" appointment date for this client
      const { data: latestRenov } = await supabase
        .from("agendamentos")
        .select("data")
        .ilike("cliente", client.nome)
        .ilike("procedimento", "%renova%")
        .order("data", { ascending: false })
        .limit(1);

      const startDate = latestRenov?.[0]?.data;

      // Count UNIQUE DAYS of usage from that date forward
      let query = supabase
        .from("agendamentos")
        .select("data, procedimento")
        .ilike("cliente", client.nome)
        .neq("cliente", "PAUSA");

      if (startDate) {
        query = query.gte("data", startDate);
      }

      const { data: usageData } = await query;

      const filteredUsage = (usageData || []).filter(u => {
        const proc = (u.procedimento || "").toUpperCase().trim();
        if (proc === "RENOVAÇÃO 1º DIA") return true;
        return /^(\d+)º\s*DIA$/.test(proc);
      });

      setDbUsage(filteredUsage.length);
    };
    fetchUsage();
  }, [client, supabase, appointments]);

  // Mutations
  const updateMutation = useMutation({
    mutationFn: async (data: any) => {
      const { error } = await supabase.from("clientes").update(data).eq("id", Number(id));
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["clients"] }),
    onError: (err: any) => {
      const details = {
        message: err.message,
        details: err.details,
        hint: err.hint,
        code: err.code,
      };
      console.error("Update mutation error details:", details);
      triggerAlert("Erro", `Erro ao salvar dados do cliente: ${err.message || err.details || JSON.stringify(details)}`);
    }
  });

  const updateClientAndMigrateHistoryMutation = useMutation({
    mutationFn: async ({ newName, migrate }: { newName: string, migrate: boolean }) => {
      const { error: clientError } = await supabase
        .from("clientes")
        .update({ nome: newName })
        .eq("id", Number(id));
      if (clientError) throw clientError;

      if (migrate && client?.nome) {
        const oldName = client.nome;
        const { error: err1 } = await supabase
          .from("agendamentos_lucas")
          .update({ cliente: newName })
          .ilike("cliente", oldName);
        if (err1) throw err1;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["clients"] });
      queryClient.invalidateQueries({ queryKey: ["appointments"] });
      setIsNameModalOpen(false);
      setPendingName("");
    },
    onError: (err: any) => {
      console.error("Name update mutation error detail:", err.message || err.details || err);
      triggerAlert("Erro", `Erro ao atualizar o nome do cliente: ${err.message || JSON.stringify(err)}`);
    }
  });

  const handleStartNameUpdate = (v: string) => {
    if (!v.trim() || v.trim() === client?.nome) return;
    setPendingName(v.trim());
    setIsNameModalOpen(true);
  };

  const updateAppointmentMutation = useMutation({
    mutationFn: async ({ id: apptId, updates }: { id: string, updates: any, barberId?: string | number | null }) => {
      const dbUpdates: any = {};
      if (updates.service !== undefined) {
        const trimmed = String(updates.service).trim();
        dbUpdates.procedimento = /^\d+$/.test(trimmed) ? `${trimmed}º DIA` : updates.service;
      }
      if (updates.value !== undefined) dbUpdates.valor = updates.value;
      if (updates.observations !== undefined) dbUpdates.observacoes = updates.observations;
      if (updates.paymentMethod !== undefined) dbUpdates.forma_pagamento = updates.paymentMethod;
      if (updates.time !== undefined) dbUpdates.horario = updates.time;

      const { error } = await supabase.from("agendamentos_lucas").update(dbUpdates).eq("id", apptId);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["appointments"] }),
  });

  const deleteAppointmentMutation = useMutation({
    mutationFn: async ({ apptId }: { apptId: string, barberId?: string | number | null }) => {
      const { error } = await supabase.from("agendamentos_lucas").delete().eq("id", apptId);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["appointments"] }),
  });

  const deleteMultipleAppointmentsMutation = useMutation({
    mutationFn: async (appts: { id: string }[]) => {
      for (const appt of appts) {
        const { error } = await supabase.from("agendamentos_lucas").delete().eq("id", appt.id);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["appointments"] });
      setSelectedApptIds([]);
      setIsSelectionMode(false);
    },
    onError: (err: any) => {
      triggerAlert("Erro", `Erro ao excluir agendamentos: ${err.message}`);
    }
  });

  const saveBatchMutation = useMutation({
    mutationFn: async () => {
      const appointmentsToSave = computedAppointmentsWithNames;
      for (let i = 0; i < appointmentsToSave.length; i++) {
        const appt = appointmentsToSave[i];
        const { error } = await supabase.from("agendamentos_lucas").insert({
          cliente: client.nome,
          procedimento: appt.procedureName,
          valor: procedureNaming === "preset" ? (parseFloat(localPreset?.value) || 0) : 0,
          forma_pagamento: procedureNaming === "preset" ? (localPreset?.payment || "PLANO") : "PLANO",
          observacoes: "AGENDAMENTO AUTOMÁTICO",
          data: appt.date,
          horario: appt.time,
          barbeiro_id: 1,
          barbeiro: "Lucas"
        });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["appointments"] });
      setIsGenerateModalOpen(false);
      setGeneratedAppointments([]);
    }
  });

  const getNextFourDates = (dayOfWeekName: string, count: number = 4, startDate: Date = new Date()): string[] => {
    const daysMap: { [key: string]: number } = {
      "domingo": 0, "segunda-feira": 1, "terça-feira": 2, "quarta-feira": 3,
      "quinta-feira": 4, "sexta-feira": 5, "sábado": 6
    };
    const targetDay = daysMap[dayOfWeekName.toLowerCase()];
    if (targetDay === undefined) return [];

    const dates: string[] = [];
    const currentDate = new Date(startDate.getTime());

    while (dates.length < count) {
      currentDate.setDate(currentDate.getDate() + 1);
      if (currentDate.getDay() === targetDay) {
        dates.push(format(currentDate, "yyyy-MM-dd"));
      }
    }
    return dates;
  };

  const cleanPhone = (phone: string): string => {
    if (!phone) return "";
    return phone.replace(/\D/g, "");
  };

  const formatTimeHHMM = (timeStr: string): string => {
    if (!timeStr) return "14:00";
    const clean = timeStr.trim();
    const parts = clean.split(":");
    if (parts.length < 2) return "14:00";
    const h = parts[0].padStart(2, "0");
    const m = parts[1].padStart(2, "0");
    return `${h}:${m}`;
  };

  const regenerateList = (
    newFirstDate: string,
    currentInterval: number = intervalDays,
    currentCount: number = batchCount,
    useSecondDay: boolean = hasSecondDay,
    secDayName: string = secondDayOfWeek,
    secTime: string = secondDayTime
  ) => {
    const presetDay = localPreset?.dayOfWeek;
    const presetTime = localPreset?.time || "14:00";
    const formattedTime = formatTimeHHMM(presetTime);
    const formattedSecondTime = formatTimeHHMM(secTime);

    if (useSecondDay && presetDay && secDayName) {
      const daysMap: { [key: string]: number } = {
        "domingo": 0, "segunda-feira": 1, "terça-feira": 2, "quarta-feira": 3,
        "quinta-feira": 4, "sexta-feira": 5, "sábado": 6
      };

      const getDatesForDay = (dayName: string, count: number, start: string) => {
        const targetDay = daysMap[dayName.toLowerCase()];
        if (targetDay === undefined) return [];
        const datesList: string[] = [];
        const cur = new Date(start + "T12:00:00");

        if (cur.getDay() === targetDay) {
          datesList.push(format(cur, "yyyy-MM-dd"));
        }

        while (datesList.length < count) {
          cur.setDate(cur.getDate() + 1);
          if (cur.getDay() === targetDay) {
            datesList.push(format(cur, "yyyy-MM-dd"));
          }
        }
        return datesList;
      };

      const dates1 = getDatesForDay(presetDay, currentCount, newFirstDate);
      const dates2 = getDatesForDay(secDayName, currentCount, newFirstDate);

      interface ApptListItem {
        date: string;
        time: string;
      }
      const combined: ApptListItem[] = [];
      dates1.forEach(d => {
        combined.push({ date: d, time: formattedTime });
      });
      dates2.forEach(d => {
        combined.push({ date: d, time: formattedSecondTime });
      });

      combined.sort((a, b) => a.date.localeCompare(b.date));
      setGeneratedAppointments(combined.slice(0, currentCount));
    } else {
      const list = Array.from({ length: currentCount }).map((_, idx) => {
        const date = new Date(newFirstDate + "T12:00:00");
        date.setDate(date.getDate() + (idx * currentInterval));
        return {
          date: format(date, "yyyy-MM-dd"),
          time: formattedTime
        };
      });
      setGeneratedAppointments(list);
    }
  };

  const getDatesRangeLabel = () => {
    if (generatedAppointments.length < 2) return "";
    try {
      const first = new Date(generatedAppointments[0].date + "T12:00:00");
      const last = new Date(generatedAppointments[generatedAppointments.length - 1].date + "T12:00:00");

      const diffTime = Math.abs(last.getTime() - first.getTime());
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;

      const firstLabel = format(first, "dd/MM");
      const lastLabel = format(last, "dd/MM");

      return `"${diffDays} dias" ${firstLabel} - ${lastLabel}`;
    } catch {
      return "";
    }
  };

  const handleGenerateBatch = () => {
    const presetDay = localPreset?.dayOfWeek;
    const rawTime = localPreset?.time || "14:00";
    const presetTime = formatTimeHHMM(rawTime);

    if (!presetDay) {
      triggerAlert("Aviso", "Por favor, configure o Dia da Semana Padrão no Preset primeiro.");
      return;
    }

    const hasPlan = client.plano && client.plano !== "Nenhum";
    const batchSize = hasPlan ? (client.limite_cortes || 4) : 4;

    const latestAppt = clientAppointments[0];
    const baseDate = latestAppt ? new Date(latestAppt.date + "T12:00:00") : new Date();

    const nextDates = getNextFourDates(presetDay, batchSize, baseDate);
    if (nextDates.length === 0) return;

    // Reset settings to defaults
    setIntervalDays(7);
    setBatchCount(batchSize);
    setHasSecondDay(false);
    if (localPreset?.service) {
      setProcedureNaming("preset");
    } else {
      setProcedureNaming("x-dia");
    }
    const initialFirstDate = nextDates[0];
    setFirstDate(initialFirstDate);

    // Initial list based on defaults
    const list = Array.from({ length: batchSize }).map((_, idx) => {
      const date = new Date(initialFirstDate + "T12:00:00");
      date.setDate(date.getDate() + (idx * 7));
      return {
        date: format(date, "yyyy-MM-dd"),
        time: presetTime
      };
    });

    setGeneratedAppointments(list);
    setIsGenerateModalOpen(true);
  };

  if (loadingClients || !client) {
    return <ClientProfileSkeleton />;
  }

  const isPlanActive = Boolean(client.plano && client.plano !== "Nenhum");
  const isPlanPaused = client.plano === "Pausado";
  const batchTargetCount = isPlanActive ? (client.limite_cortes || 4) : 4;

  return (
    <div className="w-full px-4 sm:px-6 pt-4 md:pt-5 pb-6 space-y-4">
      <main className="flex flex-col gap-4">
        {/* Profile Header Card */}
        <section
          aria-label="Dados do cliente"
          className="bg-surface rounded-[16px] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-0"
        >
          <div className="flex items-start gap-3 flex-1 min-w-0">
            <Link
              href="/clientes"
              aria-label="Voltar para clientes"
              title="Voltar para clientes"
              className="w-8 h-8 rounded-full bg-surface-subtle hover:bg-surface-elevated text-label-secondary hover:text-label flex items-center justify-center shrink-0 transition-colors duration-150 mt-0.5"
            >
              <ChevronLeft size={16} strokeWidth={1.75} />
            </Link>

            <div className="flex flex-col gap-1 flex-1 min-w-0">
              <div className="min-w-0 max-w-full">
                <InlineInput
                  value={client.nome}
                  onSave={handleStartNameUpdate}
                  className="text-[20px] leading-[26px] tracking-[-0.02em] font-semibold text-label uppercase bg-transparent p-0 rounded-[8px] hover:bg-surface-subtle transition-colors duration-150 h-auto min-h-[28px] w-full border-0"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2.5 text-[12px] leading-4 font-medium text-label-secondary tabular-nums">
                <div className="inline-flex items-center">
                  <InlineInput
                    value={client.telefone || ""}
                    placeholder="Adicionar telefone..."
                    onSave={(v) => updateMutation.mutate({ telefone: cleanPhone(v) })}
                    className="p-0 text-[12px] text-label-secondary font-medium tabular-nums h-auto min-h-[22px] w-auto bg-transparent border-0"
                  />
                </div>
                <span className="text-label-tertiary">·</span>
                <span>
                  {client.created_at
                    ? `Desde ${new Date(client.created_at).getFullYear()}`
                    : "Cadastro"}
                </span>
              </div>

              <InlineInput
                value={client.observacoes_cliente || ""}
                placeholder="Adicionar observação do cliente..."
                onSave={(v) => updateMutation.mutate({ observacoes_cliente: v })}
                className="text-[13px] leading-5 italic text-label-secondary font-normal normal-case placeholder:normal-case p-0 hover:text-label transition-colors duration-150 h-auto min-h-[24px] w-full max-w-full bg-transparent border-0"
              />
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 pl-11 sm:pl-0">
            <span
              className={cn(
                "inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface-subtle text-[12px] font-semibold uppercase border-0",
                isPlanPaused
                  ? "text-status-warning"
                  : isPlanActive
                    ? "text-status-success"
                    : "text-label-secondary"
              )}
            >
              {isPlanActive && <Crown size={13} strokeWidth={1.75} />}
              <span>{isPlanActive ? (isPlanPaused ? "Pausado" : client.plano) : "Avulso"}</span>
            </span>

            <button
              type="button"
              onClick={() => setShowPreset(true)}
              className="inline-flex items-center justify-center gap-1.5 h-8 px-3 rounded-full bg-surface-subtle hover:bg-surface-elevated text-label text-[12px] font-medium border-0 transition-colors duration-150 active:scale-[0.97] cursor-pointer"
            >
              <Wand2 size={13} strokeWidth={1.75} />
              <span>Preset</span>
            </button>
          </div>
        </section>

        {/* 3 KPI Cards */}
        <section aria-label="Métricas do cliente" className="grid grid-cols-1 md:grid-cols-3 gap-3 items-stretch">
          <article className="bg-surface rounded-[16px] p-3.5 md:p-4 flex flex-col justify-between gap-1.5 border-0">
            <span className="text-[12px] leading-4 font-medium text-label-secondary">
              Total gasto
            </span>
            <p className="text-[20px] leading-[26px] tracking-[-0.02em] font-semibold text-label tabular-nums">
              R$ {stats.totalSpent.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </p>
          </article>

          <article className="bg-surface rounded-[16px] p-3.5 md:p-4 flex flex-col justify-between gap-1.5 border-0">
            <span className="text-[12px] leading-4 font-medium text-label-secondary">
              Total de atendimentos
            </span>
            <p className="text-[20px] leading-[26px] tracking-[-0.02em] font-semibold text-label tabular-nums">
              {stats.visitCount}
            </p>
          </article>

          <article className="bg-surface rounded-[16px] p-3.5 md:p-4 flex flex-col justify-between gap-1.5 border-0">
            <span className="text-[12px] leading-4 font-medium text-label-secondary">
              Última visita
            </span>
            <p className="text-[20px] leading-[26px] tracking-[-0.02em] font-semibold text-label tabular-nums">
              {stats.lastVisit ? format(stats.lastVisit, "dd/MM/yyyy") : "—"}
            </p>
          </article>
        </section>

        {/* Plan Details Card */}
        {isPlanActive && (
          <section
            aria-label="Detalhes do plano"
            className="bg-surface rounded-[16px] p-4 flex flex-col gap-3.5 border-0"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <h2 className="text-[15px] leading-5 tracking-[-0.01em] font-semibold text-label">
                  Detalhes do plano
                </h2>
                <span
                  className={cn(
                    "inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-surface-subtle text-[11px] font-medium uppercase border-0",
                    isPlanPaused
                      ? "text-status-warning"
                      : isPlanActive
                        ? "text-status-success"
                        : "text-label-secondary"
                  )}
                >
                  <span
                    className={cn(
                      "w-1.5 h-1.5 rounded-full",
                      isPlanPaused
                        ? "bg-status-warning"
                        : isPlanActive
                          ? "bg-status-success"
                          : "bg-label-tertiary"
                    )}
                  />
                  {isPlanPaused ? "Pausado" : isPlanActive ? "Ativo" : "Avulso"}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsCalculatorOpen(true)}
                  className="inline-flex items-center gap-1 h-7 px-2.5 rounded-full bg-surface-subtle hover:bg-surface-elevated text-[11px] font-bold text-label border-0 transition-colors cursor-pointer"
                >
                  <Calculator size={13} strokeWidth={1.75} aria-hidden="true" />
                  <span>Calcular</span>
                </button>
                <div className="flex items-center gap-1 text-[15px] leading-5 font-semibold text-label tabular-nums">
                  <span>R$</span>
                  <InlineInput
                    type="number"
                    value={client.valor_plano?.toFixed(2) ?? "0.00"}
                    onSave={(v) => updateMutation.mutate({ valor_plano: parseFloat(v) || 0 })}
                    className="text-[15px] font-semibold text-label tabular-nums p-0 h-auto min-h-[24px] w-16 bg-transparent border-0"
                  />
                  <span className="text-[12px] font-medium text-label-secondary">/ mês</span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-center">
              <div className="flex flex-col gap-1.5">
                <span className="text-[12px] leading-4 font-medium text-label-secondary">
                  Plano contratado
                </span>
                <PremiumSelector
                  value={client.plano || "Nenhum"}
                  onSelect={(val) => updateMutation.mutate({ plano: val })}
                  options={["Nenhum", ...PLAN_TYPES, "Pausado"].map((p) => ({
                    value: p,
                    label:
                      p === "Nenhum"
                        ? "Sem plano (Avulso)"
                        : p === "Pausado"
                          ? "Pausado"
                          : `Plano ${p.toLowerCase()}`,
                  }))}
                  fullWidth
                  className="min-h-[36px] text-[13px] rounded-[12px] uppercase"
                  ariaLabel="Plano contratado"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-[12px] leading-4">
                  <span className="text-label-secondary font-medium">Créditos usados no mês</span>
                  <div className="flex items-center gap-1 text-label tabular-nums font-medium">
                    <span className={cn(planUsage.over ? "text-status-danger" : "text-label")}>
                      {planUsage.used}
                    </span>
                    <span className="text-label-tertiary">/</span>
                    <InlineInput
                      type="number"
                      value={client.limite_cortes || 0}
                      onSave={(v) => updateMutation.mutate({ limite_cortes: parseInt(v) || 0 })}
                      className="text-[12px] font-medium text-label tabular-nums p-0 w-9 bg-transparent h-auto min-h-[22px] border-0"
                    />
                  </div>
                </div>
                <div className="w-full h-[6px] rounded-full bg-surface-subtle overflow-hidden">
                  <div
                    className={cn(
                      "h-full rounded-full transition-[width] duration-150 ease-out",
                      planUsage.over ? "bg-status-danger" : "bg-tint"
                    )}
                    style={{ width: `${planUsage.pct}%` }}
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <InlineInput
                value={client.observacoes_plano || ""}
                placeholder="Adicionar observação do plano..."
                onSave={(v) => updateMutation.mutate({ observacoes_plano: v })}
                className="text-[12px] leading-4 italic text-label-secondary normal-case placeholder:normal-case p-0 hover:text-label transition-colors duration-150 h-auto min-h-[24px] flex-1 bg-transparent border-0"
              />
            </div>
          </section>
        )}

        {/* History Timeline Card */}
        <section
          aria-label="Histórico de atendimentos"
          className="bg-surface rounded-[16px] p-4 flex flex-col gap-3 border-0"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-baseline gap-2">
              <h2 className="text-[15px] leading-5 tracking-[-0.01em] font-semibold text-label">
                Histórico de atendimentos
              </h2>
              <span className="text-[12px] font-medium text-label-tertiary tabular-nums">
                {clientAppointments.length} {clientAppointments.length === 1 ? "registro" : "registros"}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {isSelectionMode ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      const selectedAppts = clientAppointments
                        .filter(a => selectedApptIds.includes(a.id))
                        .map(a => ({ id: a.id }));
                      if (selectedAppts.length > 0) {
                        deleteMultipleAppointmentsMutation.mutate(selectedAppts);
                      }
                    }}
                    disabled={selectedApptIds.length === 0 || deleteMultipleAppointmentsMutation.isPending}
                    className="h-8 px-3.5 rounded-full bg-status-danger text-on-tint text-[12px] font-medium border-0 transition-all duration-150 hover:opacity-90 active:scale-[0.97] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed tabular-nums"
                  >
                    {deleteMultipleAppointmentsMutation.isPending
                      ? "Excluindo..."
                      : `Excluir selecionados (${selectedApptIds.length})`}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsSelectionMode(false);
                      setSelectedApptIds([]);
                    }}
                    className="h-8 px-3.5 rounded-full bg-surface-subtle hover:bg-surface-elevated text-label-secondary hover:text-label text-[12px] font-medium border-0 transition-colors duration-150 active:scale-[0.97] cursor-pointer"
                  >
                    Cancelar
                  </button>
                </>
              ) : (
                clientAppointments.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setIsSelectionMode(true)}
                    className="h-8 px-3.5 rounded-full bg-surface-subtle hover:bg-surface-elevated text-label text-[12px] font-medium border-0 transition-colors duration-150 active:scale-[0.97] cursor-pointer"
                  >
                    Selecionar vários
                  </button>
                )
              )}
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            {clientAppointments.length === 0 ? (
              <div className="bg-surface-row rounded-[12px] py-8 px-4 text-center flex flex-col items-center gap-1.5 border-0">
                <div className="w-8 h-8 rounded-[10px] bg-surface-subtle flex items-center justify-center text-label-tertiary mb-0.5">
                  <History size={16} strokeWidth={1.75} />
                </div>
                <p className="text-[13px] font-medium text-label-secondary">
                  Nenhum atendimento registrado
                </p>
                <p className="text-[12px] text-label-tertiary">
                  Os agendamentos deste cliente aparecerão aqui.
                </p>
              </div>
            ) : (
              clientAppointments.map((appt) => {
                const isLast = appt.id === lastAppointmentId;
                const isSelected = selectedApptIds.includes(appt.id);
                const parsedDate = parseISO(appt.date);
                const handleCardClick = (e: React.MouseEvent) => {
                  const target = e.target as HTMLElement;
                  if (target.closest("input, button, select, [role='button'], .interactive")) {
                    return;
                  }
                  if (isSelectionMode) {
                    setSelectedApptIds(prev =>
                      prev.includes(appt.id)
                        ? prev.filter(itemId => itemId !== appt.id)
                        : [...prev, appt.id]
                    );
                    return;
                  }
                  setSelectedDate(parsedDate);
                  router.push("/agenda");
                };

                return (
                  <div
                    key={appt.id}
                    onClick={handleCardClick}
                    title={isLast ? "Último atendimento" : undefined}
                    data-last-visit={isLast ? "true" : undefined}
                    className={cn(
                      "rounded-[14px] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 transition-colors duration-150 cursor-pointer border-0",
                      isSelected
                        ? "bg-[#38383f]"
                        : isLast
                          ? "bg-surface-elevated hover:bg-[#323238]"
                          : "bg-surface-row hover:bg-surface-subtle"
                    )}
                  >
                    <div className="flex items-center gap-4 min-w-0 flex-1 w-full">
                      {isSelectionMode && (
                        <div
                          className="flex items-center justify-center shrink-0 interactive"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="checkbox"
                            aria-label={`Selecionar atendimento de ${format(parsedDate, "dd/MM/yyyy")}`}
                            checked={isSelected}
                            onChange={() => {
                              setSelectedApptIds(prev =>
                                prev.includes(appt.id)
                                  ? prev.filter(itemId => itemId !== appt.id)
                                  : [...prev, appt.id]
                              );
                            }}
                          />
                        </div>
                      )}

                      <div className="w-11 h-11 rounded-[12px] bg-surface flex flex-col items-center justify-center shrink-0 tabular-nums leading-none">
                        <span className="text-[15px] font-semibold text-label">
                          {format(parsedDate, "dd")}
                        </span>
                        <span className="text-[10px] font-semibold text-label-tertiary mt-0.5 uppercase">
                          {format(parsedDate, "MMM", { locale: ptBR }).replace(".", "").toUpperCase()}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 text-label-secondary shrink-0 tabular-nums" onClick={(e) => e.stopPropagation()}>
                        <Clock size={13} strokeWidth={1.75} className="text-label-tertiary shrink-0" />
                        <InlineInput
                          type="text"
                          value={appt.time?.substring(0, 5)}
                          onSave={(v) => updateAppointmentMutation.mutate({ id: appt.id, updates: { time: v } })}
                          className="text-[13px] font-medium text-label-secondary tabular-nums p-0 bg-transparent hover:bg-transparent h-auto min-h-[22px] w-11 border-0"
                        />
                      </div>

                      <div className="flex-1 min-w-0 flex flex-col items-start" onClick={(e) => e.stopPropagation()}>
                        <InlineAutocomplete
                          value={appt.service}
                          suggestions={serviceSuggestions}
                          onSave={(v) => updateAppointmentMutation.mutate({ id: appt.id, updates: { service: v } })}
                          className={cn(
                            "text-[14px] leading-5 font-semibold uppercase h-auto min-h-[22px] w-auto max-w-full border-0",
                            appt.service?.toUpperCase() === "A DEFINIR" ? "text-status-danger" : "text-label"
                          )}
                        />
                        <InlineInput
                          value={appt.observations || ""}
                          placeholder="Adicionar observação..."
                          onSave={(v) => updateAppointmentMutation.mutate({ id: appt.id, updates: { observations: v } })}
                          className="text-[11px] sm:text-[12px] leading-4 italic text-label-tertiary normal-case placeholder:normal-case truncate max-w-full p-0 bg-transparent h-auto min-h-[18px] text-left border-0"
                        />
                      </div>
                    </div>

                    <div
                      className="flex items-center justify-end gap-4 sm:gap-6 w-full sm:w-auto shrink-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <PaymentSelector
                        value={appt.paymentMethod || "PIX"}
                        onChange={(val) => updateAppointmentMutation.mutate({ id: appt.id, updates: { paymentMethod: val } })}
                        isCompact
                        className="w-auto uppercase"
                      />

                      <div className="flex items-baseline gap-1 text-label tabular-nums">
                        <span className="text-[12px] font-medium text-label-tertiary">R$</span>
                        <InlineInput
                          type="number"
                          allowMath
                          value={appt.value?.toString() || "0"}
                          onSave={(v) => updateAppointmentMutation.mutate({ id: appt.id, updates: { value: parseFloat(v) || 0 } })}
                          className="text-[16px] leading-5 font-semibold text-label p-0 bg-transparent h-auto min-h-[24px] w-14 tabular-nums border-0"
                        />
                      </div>

                      {!isSelectionMode && (
                        <button
                          type="button"
                          aria-label={
                            confirmingDeleteId === appt.id
                              ? "Confirmar exclusão do agendamento"
                              : "Excluir registro"
                          }
                          onClick={(e) => handleDeleteClick(e, appt.id)}
                          className={cn(
                            "w-9 h-9 rounded-[10px] border-0 transition-colors duration-150 active:scale-[0.97] shrink-0 flex items-center justify-center cursor-pointer",
                            confirmingDeleteId === appt.id
                              ? "bg-status-danger text-on-tint"
                              : "bg-surface-subtle hover:bg-surface-elevated text-label-secondary hover:text-status-danger"
                          )}
                        >
                          {confirmingDeleteId === appt.id ? (
                            <span className="font-semibold text-[13px] leading-none">?</span>
                          ) : (
                            <Trash2 size={15} strokeWidth={1.75} />
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>
      </main>

      {/* Preset Modal */}
      <Modal
        isOpen={showPreset}
        onClose={() => setShowPreset(false)}
        title="Preset de agendamento"
        subtitle="Preferências usadas para gerar agendamentos em lote"
        className="!max-w-[700px]"
      >
        <div className="flex flex-col gap-4 py-1">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleSuggestPresets}
              className="h-[36px] px-3.5 rounded-full bg-surface-subtle hover:bg-surface-elevated text-[12px] font-medium text-label border-0 transition-colors duration-150 active:scale-[0.97] cursor-pointer"
            >
              Sugerir via histórico
            </button>
            {client.preset && (
              <button
                type="button"
                onClick={() => setIsRemovePresetModalOpen(true)}
                className="h-[36px] px-3.5 rounded-full bg-surface-subtle hover:bg-surface-elevated text-[12px] font-medium text-label-secondary hover:text-status-danger border-0 transition-colors duration-150 active:scale-[0.97] cursor-pointer"
              >
                Limpar preset
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {[
              { label: "Serviço padrão", field: "service", placeholder: "Ex: Corte", value: localPreset?.service || "" },
              { label: "Valor padrão", field: "value", placeholder: "R$ 0,00", value: localPreset?.value || "" },
              { label: "Forma de pagamento", field: "payment", options: ["PIX", "DINHEIRO", "CARTÃO", "CORTESIA"], value: localPreset?.payment || "PIX" },
              { label: "Dia da semana", field: "dayOfWeek", value: localPreset?.dayOfWeek || "" },
              { label: "Horário padrão", field: "time", placeholder: "Ex: 14:00", value: localPreset?.time || "" }
            ].map((cfg) => (
              <div
                key={cfg.field}
                className="bg-surface-subtle focus-within:bg-surface-elevated rounded-[14px] px-3.5 py-2.5 space-y-1 transition-colors duration-150 border-0"
              >
                <label className="text-[12px] font-medium text-label-secondary block leading-4">
                  {cfg.label}
                </label>
                {cfg.field === "payment" ? (
                  <PaymentSelector
                    value={cfg.value}
                    onChange={(val) => {
                      const updatedPreset = { ...(localPresetRef.current || {}), payment: val };
                      setLocalPreset(updatedPreset);
                      updateMutation.mutate({ preset: updatedPreset });
                    }}
                    isCompact
                    className="uppercase"
                  />
                ) : cfg.field === "dayOfWeek" ? (
                  <PremiumSelector
                    value={cfg.value}
                    options={[
                      { value: "", label: "Selecionar dia" },
                      ...["Segunda-feira", "Terça-feira", "Quarta-feira", "Quinta-feira", "Sexta-feira", "Sábado", "Domingo"].map(d => ({ value: d, label: d }))
                    ]}
                    onSelect={(val) => {
                      const updatedPreset = { ...(localPresetRef.current || {}), dayOfWeek: val };
                      setLocalPreset(updatedPreset);
                      updateMutation.mutate({ preset: updatedPreset });
                    }}
                    className="w-full text-left px-0 py-0.5 justify-start text-[14px] font-medium text-label uppercase h-auto bg-transparent hover:bg-transparent border-0"
                    dropdownClassName="left-0 right-auto min-w-[160px]"
                  />
                ) : (
                  <input
                    type="text"
                    aria-label={cfg.label}
                    value={cfg.value}
                    placeholder={cfg.placeholder}
                    onChange={(e) => {
                      setLocalPreset({ ...(localPreset || {}), [cfg.field]: e.target.value });
                    }}
                    onBlur={(e) => {
                      const val = e.target.value;
                      let formattedVal = val;
                      if (cfg.field === "service") {
                        const trimmed = val.trim();
                        formattedVal = /^\d+$/.test(trimmed) ? `${trimmed}º DIA` : trimmed;
                        formattedVal = formattedVal.toUpperCase();
                      }
                      const updatedPreset = { ...(localPresetRef.current || {}), [cfg.field]: formattedVal };
                      updateMutation.mutate({ preset: updatedPreset });
                    }}
                    className={cn(
                      "bg-transparent text-[14px] font-medium text-label placeholder:text-label-tertiary tabular-nums w-full p-0 border-0 focus:outline-none",
                      cfg.field === "service" && "uppercase"
                    )}
                  />
                )}
              </div>
            ))}
          </div>

          <div className="flex justify-end pt-1">
            <button
              type="button"
              onClick={() => {
                setShowPreset(false);
                handleGenerateBatch();
              }}
              className="w-full sm:w-auto px-5 h-[44px] md:h-[40px] rounded-full bg-tint text-on-tint text-[14px] font-medium border-0 transition-all duration-150 hover:opacity-90 active:scale-[0.97] cursor-pointer inline-flex items-center justify-center gap-2"
            >
              <CalendarPlus size={16} strokeWidth={1.75} />
              <span>
                Gerar lote de {batchTargetCount} {batchTargetCount === 1 ? "agendamento" : "agendamentos"}
              </span>
            </button>
          </div>
        </div>
      </Modal>

      {/* Name Change Migration Confirm Modal */}
      <Modal
        isOpen={isNameModalOpen}
        onClose={() => {
          setIsNameModalOpen(false);
          setPendingName("");
        }}
        title="Atualizar nome e histórico"
        className="modal-compact"
      >
        <div className="flex flex-col gap-4 py-1">
          <p className="text-[14px] text-label-secondary leading-relaxed">
            Deseja migrar todos os agendamentos antigos de{" "}
            <span className="text-label font-semibold">&ldquo;{client.nome}&rdquo;</span> para o novo nome{" "}
            <span className="text-label font-semibold">&ldquo;{pendingName}&rdquo;</span>?
          </p>

          <div className="flex flex-col gap-2 w-full">
            <button
              type="button"
              onClick={() => updateClientAndMigrateHistoryMutation.mutate({ newName: pendingName, migrate: true })}
              disabled={updateClientAndMigrateHistoryMutation.isPending}
              className="w-full min-h-[44px] px-4 rounded-full bg-tint text-on-tint text-[14px] font-medium border-0 hover:opacity-90 transition-all duration-150 active:scale-[0.97] cursor-pointer disabled:opacity-50"
            >
              {updateClientAndMigrateHistoryMutation.isPending ? "Migrando..." : "Sim, migrar todo o histórico"}
            </button>

            <button
              type="button"
              onClick={() => updateClientAndMigrateHistoryMutation.mutate({ newName: pendingName, migrate: false })}
              disabled={updateClientAndMigrateHistoryMutation.isPending}
              className="w-full min-h-[44px] px-4 rounded-full bg-surface-subtle hover:bg-surface-elevated text-label text-[14px] font-medium border-0 transition-colors duration-150 active:scale-[0.97] cursor-pointer disabled:opacity-50"
            >
              Apenas mudar nome (manter histórico separado)
            </button>

            <button
              type="button"
              onClick={() => {
                setIsNameModalOpen(false);
                setPendingName("");
              }}
              className="w-full min-h-[44px] px-4 rounded-full bg-transparent hover:bg-surface-subtle text-label-secondary hover:text-label text-[14px] font-medium border-0 transition-colors duration-150 active:scale-[0.97] cursor-pointer"
            >
              Cancelar
            </button>
          </div>
        </div>
      </Modal>

      {/* Auto Batch Scheduling Modal */}
      <Modal
        isOpen={isGenerateModalOpen}
        onClose={() => {
          setIsGenerateModalOpen(false);
          setShowFirstDatePicker(false);
          setActiveDatePickerIdx(null);
        }}
        title="Gerar agendamentos em lote"
      >
        <div className="flex flex-col gap-4 py-1">
          {/* First Date Calendar Picker Selector */}
          <div className="figma-form-group relative">
            <div className="figma-form-label-row">
              <label className="figma-form-label">Data do primeiro agendamento</label>
              {generatedAppointments.length >= 2 && (
                <span className="text-[12px] font-medium text-label-secondary tabular-nums bg-surface-subtle px-2.5 py-0.5 rounded-full border-0">
                  {getDatesRangeLabel()}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                setShowFirstDatePicker(!showFirstDatePicker);
                setActiveDatePickerIdx(null);
              }}
              className="figma-form-input text-left flex items-center justify-between cursor-pointer tabular-nums"
            >
              <span>{firstDate ? format(new Date(firstDate + "T12:00:00"), "dd/MM/yyyy") : "Selecionar data"}</span>
              <Calendar size={15} strokeWidth={1.75} className="text-label-secondary shrink-0" />
            </button>
            {showFirstDatePicker && (
              <div className="absolute left-0 top-full mt-2 z-[9999] bg-surface rounded-[20px] shadow-2xl p-3 figma-datepicker-popover border-0">
                <DayPicker
                  mode="single"
                  selected={firstDate ? new Date(firstDate + "T12:00:00") : undefined}
                  onSelect={(d) => {
                    if (d) {
                      const formatted = format(d, "yyyy-MM-dd");
                      setFirstDate(formatted);
                      regenerateList(formatted);
                      setShowFirstDatePicker(false);
                    }
                  }}
                />
              </div>
            )}
          </div>

          {/* Interval and Quantity Configuration Row */}
          <div className="grid grid-cols-2 gap-3">
            <div className="figma-form-group">
              <label className="figma-form-label" htmlFor="batch-interval-days">Intervalo (dias)</label>
              <input
                id="batch-interval-days"
                type="number"
                min="1"
                max="90"
                value={intervalDays}
                onChange={(e) => {
                  const val = Math.max(1, parseInt(e.target.value) || 1);
                  setIntervalDays(val);
                  regenerateList(firstDate, val, batchCount);
                }}
                className="figma-form-input tabular-nums"
              />
            </div>
            <div className="figma-form-group">
              <label className="figma-form-label" htmlFor="batch-count">Quantidade</label>
              <input
                id="batch-count"
                type="number"
                min="1"
                max="24"
                value={batchCount}
                onChange={(e) => {
                  const val = Math.max(1, parseInt(e.target.value) || 1);
                  setBatchCount(val);
                  regenerateList(firstDate, intervalDays, val);
                }}
                className="figma-form-input tabular-nums"
              />
            </div>
          </div>

          {/* Procedure Naming Selection Dropdown */}
          <div className="figma-form-group">
            <span className="figma-form-label">Procedimento nos agendamentos</span>
            <PremiumSelector
              value={procedureNaming}
              onSelect={(val) => setProcedureNaming(val as "preset" | "x-dia")}
              options={[
                {
                  value: "preset",
                  label: `Usar preset do cliente (${localPreset?.service || "A definir"})`,
                },
                {
                  value: "x-dia",
                  label: 'Usar contagem do plano ("Xº dia")',
                },
              ]}
              fullWidth
              ariaLabel="Procedimento nos agendamentos"
            />
          </div>

          {/* Second Day Setup */}
          <div className="p-3.5 bg-surface-subtle rounded-[14px] space-y-3 border-0">
            <div className="flex items-center justify-between gap-3">
              <label className="text-[13px] font-medium text-label cursor-pointer select-none" htmlFor="toggle-second-day">
                Ativar segundo dia padrão
              </label>
              <input
                id="toggle-second-day"
                type="checkbox"
                checked={hasSecondDay}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setHasSecondDay(checked);
                  regenerateList(firstDate, intervalDays, batchCount, checked, secondDayOfWeek, secondDayTime);
                }}
              />
            </div>

            {hasSecondDay && (
              <div className="grid grid-cols-2 gap-3 pt-1">
                <div className="figma-form-group">
                  <span className="figma-form-label">Segundo dia</span>
                  <PremiumSelector
                    value={secondDayOfWeek}
                    onSelect={(day) => {
                      setSecondDayOfWeek(day);
                      regenerateList(firstDate, intervalDays, batchCount, hasSecondDay, day, secondDayTime);
                    }}
                    options={[
                      "Segunda-feira",
                      "Terça-feira",
                      "Quarta-feira",
                      "Quinta-feira",
                      "Sexta-feira",
                      "Sábado",
                      "Domingo",
                    ].map((d) => ({ value: d, label: d }))}
                    fullWidth
                    ariaLabel="Segundo dia"
                    className="bg-surface-elevated"
                  />
                </div>
                <div className="figma-form-group">
                  <span className="figma-form-label">Horário</span>
                  <TimeSelector
                    value={secondDayTime}
                    onChange={(time) => {
                      setSecondDayTime(time);
                      regenerateList(firstDate, intervalDays, batchCount, hasSecondDay, secondDayOfWeek, time);
                    }}
                    ariaLabel="Horário do segundo dia"
                    showIcon
                    className="bg-surface-elevated"
                  />
                </div>
              </div>
            )}
          </div>

          <div className="rounded-[14px] bg-surface-subtle p-3 flex items-center justify-between gap-3 border-0">
            <span className="text-[13px] text-label-secondary">Resumo do lote</span>
            <span className="text-[14px] font-medium text-label tabular-nums">
              {batchCount} {batchCount === 1 ? "agendamento" : "agendamentos"} · {client.nome}
            </span>
          </div>

          <div className="space-y-2">
            {computedAppointmentsWithNames.map((appt, idx) => (
              <div
                key={idx}
                className="bg-surface-subtle p-3 rounded-[14px] flex items-center justify-between gap-3 relative border-0"
              >
                {/* Calendar Button for Individual Week Date */}
                <div className="flex flex-col gap-0.5 relative">
                  <span className="text-[11px] font-medium text-label-tertiary">Semana {idx + 1}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setShowFirstDatePicker(false);
                      setActiveDatePickerIdx(activeDatePickerIdx === idx ? null : idx);
                    }}
                    className="bg-transparent text-[14px] font-medium text-label tabular-nums flex items-center gap-1.5 cursor-pointer p-0 min-h-[28px] border-0"
                  >
                    <span>{appt.date ? format(new Date(appt.date + "T12:00:00"), "dd/MM/yyyy") : "—"}</span>
                    <Calendar size={13} strokeWidth={1.75} className="text-label-secondary" />
                  </button>
                  {activeDatePickerIdx === idx && (
                    <div className="absolute left-0 top-full mt-2 z-[9999] bg-surface rounded-[20px] shadow-2xl p-3 figma-datepicker-popover border-0">
                      <DayPicker
                        mode="single"
                        selected={appt.date ? new Date(appt.date + "T12:00:00") : undefined}
                        onSelect={(d) => {
                          if (d) {
                            const updated = [...generatedAppointments];
                            updated[idx].date = format(d, "yyyy-MM-dd");
                            setGeneratedAppointments(updated);
                            setActiveDatePickerIdx(null);
                          }
                        }}
                      />
                    </div>
                  )}
                </div>

                <div className="flex flex-col gap-0.5">
                  <span className="text-[11px] font-medium text-label-tertiary">
                    Horário
                  </span>
                  <TimeSelector
                    value={appt.time}
                    onChange={(val) => {
                      const updated = [...generatedAppointments];
                      updated[idx].time = val;
                      setGeneratedAppointments(updated);
                    }}
                    ariaLabel={`Horário da semana ${idx + 1}`}
                    showIcon
                    className="min-h-[34px] px-2.5 py-1 rounded-[10px] bg-surface-elevated w-auto gap-2"
                  />
                </div>

                <div className="flex flex-col gap-0.5 min-w-[96px] shrink-0 text-right">
                  <span className="text-[11px] font-medium text-label-tertiary">Procedimento</span>
                  <span className="text-[13px] font-medium text-label-secondary truncate max-w-[130px]">
                    {appt.procedureName}
                  </span>
                </div>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => {
                setIsGenerateModalOpen(false);
                setShowFirstDatePicker(false);
                setActiveDatePickerIdx(null);
              }}
              className="h-[44px] px-4 rounded-full bg-surface-subtle hover:bg-surface-elevated text-label-secondary hover:text-label text-[14px] font-medium border-0 transition-colors duration-150 cursor-pointer"
            >
              Cancelar
            </button>

            <button
              type="button"
              onClick={() => saveBatchMutation.mutate()}
              disabled={saveBatchMutation.isPending}
              className="h-[44px] px-5 rounded-full bg-tint text-on-tint text-[14px] font-medium border-0 hover:opacity-90 transition-all duration-150 active:scale-[0.97] cursor-pointer disabled:opacity-50"
            >
              {saveBatchMutation.isPending ? "Agendando lote..." : "Confirmar e salvar lote"}
            </button>
          </div>
        </div>
      </Modal>

      {/* Alert Modal */}
      <Modal
        isOpen={alertConfig.isOpen}
        onClose={() => setAlertConfig(prev => ({ ...prev, isOpen: false }))}
        title={alertConfig.title}
        className="modal-compact"
      >
        <div className="flex flex-col gap-4 py-1">
          <p className="text-[14px] text-label-secondary leading-relaxed">
            {alertConfig.message}
          </p>
          <button
            type="button"
            onClick={() => setAlertConfig(prev => ({ ...prev, isOpen: false }))}
            className="w-full min-h-[44px] px-4 rounded-full bg-tint text-on-tint text-[14px] font-medium border-0 hover:opacity-90 transition-all duration-150 active:scale-[0.97] cursor-pointer"
          >
            Ok
          </button>
        </div>
      </Modal>

      {/* Remove Preset Confirm Modal */}
      <Modal
        isOpen={isRemovePresetModalOpen}
        onClose={() => setIsRemovePresetModalOpen(false)}
        title="Remover preset"
        className="modal-compact"
      >
        <div className="flex flex-col gap-4 py-1">
          <p className="text-[14px] text-label-secondary leading-relaxed">
            Deseja mesmo remover o preset de automação deste cliente?
          </p>
          <div className="flex flex-col gap-2 w-full">
            <button
              type="button"
              onClick={() => {
                updateMutation.mutate({ preset: null });
                setLocalPreset({});
                setIsRemovePresetModalOpen(false);
              }}
              className="w-full min-h-[44px] px-4 rounded-full bg-status-danger text-on-tint text-[14px] font-medium border-0 hover:opacity-90 transition-all duration-150 active:scale-[0.97] cursor-pointer"
            >
              Remover preset
            </button>
            <button
              type="button"
              onClick={() => setIsRemovePresetModalOpen(false)}
              className="w-full min-h-[44px] px-4 rounded-full bg-transparent hover:bg-surface-subtle text-label-secondary hover:text-label text-[14px] font-medium border-0 transition-colors duration-150 active:scale-[0.97] cursor-pointer"
            >
              Cancelar
            </button>
          </div>
        </div>
      </Modal>

      <PlanCalculatorModal
        isOpen={isCalculatorOpen}
        onClose={() => setIsCalculatorOpen(false)}
        clientName={client.nome}
        onApply={({ totalValue, summary }) => {
          updateMutation.mutate({
            valor_plano: totalValue,
            observacoes_plano: summary,
          });
          setIsCalculatorOpen(false);
        }}
      />
    </div>
  );
}
