import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { supabase } from "@/lib/supabase";

export function useClients() {
  const queryClient = useQueryClient();

  useEffect(() => {
    const channel = supabase
      .channel("clients_realtime")
      .on("postgres_changes", { event: "*", schema: "public", table: "clientes" }, () => {
        queryClient.invalidateQueries({ queryKey: ["clients"] });
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [queryClient]);

  return useQuery({
    queryKey: ["clients"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("clientes")
        .select("*")
        .order("nome", { ascending: true });
      if (error) throw error;
      return data;
    },
    staleTime: 1000 * 60 * 5,
  });
}

export interface Procedure {
  id: number;
  nome: string;
  preco: number | null;
  created_at?: string;
}

export function useProcedures() {
  return useQuery<Procedure[]>({
    queryKey: ["procedures"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("procedimentos")
        .select("*")
        .order("nome", { ascending: true });
      if (error) throw error;
      return data;
    },
    staleTime: 1000 * 60 * 5,
  });
}

export function useBarbers() {
  const queryClient = useQueryClient();

  useEffect(() => {
    const channel = supabase
      .channel("barbers_realtime")
      .on("postgres_changes", { event: "*", schema: "public", table: "barbeiros" }, () => {
        queryClient.invalidateQueries({ queryKey: ["barbers"] });
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [queryClient]);

  return useQuery({
    queryKey: ["barbers"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("barbeiros")
        .select("*")
        .order("nome", { ascending: true });
      if (error) throw error;
      return data;
    },
    staleTime: 1000 * 60 * 5,
  });
}

export interface DbAppointment {
  id: string;
  data: string;
  horario: string;
  cliente: string;
  procedimento: string | null;
  observacoes: string | null;
  valor: number | null;
  forma_pagamento: string | null;
  barbeiro_id: string | null;
  barbeiro: string | null;
  whatsapp_enviado: boolean | null;
}

export interface Appointment {
  id: string;
  date: string;
  time: string;
  client: string;
  service: string;
  observations: string | null;
  value: number;
  paymentMethod: string;
  barberId: string | null;
  whatsappSent: boolean;
}

export function useAppointments() {
  const queryClient = useQueryClient();

  useEffect(() => {
    const channel = supabase
      .channel("appointments_realtime")
      .on("postgres_changes", { event: "*", schema: "public", table: "agendamentos_lucas" }, () => {
        queryClient.invalidateQueries({ queryKey: ["appointments"] });
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [queryClient]);

  return useQuery<Appointment[]>({
    queryKey: ["appointments"],
    queryFn: async () => {
      const all: DbAppointment[] = [];
      let from = 0;
      const PAGE_SIZE = 1000;

      while (true) {
        const { data, error } = await supabase
          .from("agendamentos")
          .select("*")
          .order("data", { ascending: false })
          .order("id", { ascending: false })
          .range(from, from + PAGE_SIZE - 1);

        if (error) throw error;
        if (!data || data.length === 0) break;

        all.push(...(data as DbAppointment[]));
        if (data.length < PAGE_SIZE) break;
        from += PAGE_SIZE;
      }

      return all.map((r) => ({
        id: r.id,
        date: r.data,
        time: r.horario,
        client: r.cliente,
        service: r.procedimento || "A DEFINIR",
        observations: r.observacoes,
        value: Number(r.valor) || 0,
        paymentMethod: r.forma_pagamento || "PIX",
        barberId: r.barbeiro_id ? String(r.barbeiro_id) : "1",
        whatsappSent: r.whatsapp_enviado || false,
      }));
    },
    staleTime: 1000 * 60 * 2,
  });
}

export function useSupabase() {
  return supabase;
}

export interface WaitlistItem {
  id: string;
  data: string;
  cliente_nome: string;
  sem_preferencia: boolean;
  hora_inicio: string | null;
  hora_fim: string | null;
}

export function useWaitlist(dateStr: string) {
  const queryClient = useQueryClient();

  useEffect(() => {
    const channel = supabase
      .channel(`waitlist_${dateStr}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "lista_espera", filter: `data=eq.${dateStr}` },
        () => {
          queryClient.invalidateQueries({ queryKey: ["waitlist", dateStr] });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [queryClient, dateStr]);

  return useQuery<WaitlistItem[]>({
    queryKey: ["waitlist", dateStr],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("lista_espera")
        .select("*")
        .eq("data", dateStr)
        .order("created_at", { ascending: true });
      if (error) throw error;
      return (data || []) as WaitlistItem[];
    },
    staleTime: 1000 * 30,
  });
}

export interface RegisteredAccount {
  id: number;
  descricao: string;
  tipo: string;
  titular: string | null;
  dia_vencimento: number | null;
  observacao: string | null;
  created_at?: string;
}

export function useRegisteredAccounts() {
  const queryClient = useQueryClient();

  useEffect(() => {
    const channel = supabase
      .channel("registered_accounts_realtime")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "contas_cadastradas" },
        () => {
          queryClient.invalidateQueries({ queryKey: ["registered_accounts"] });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [queryClient]);

  return useQuery<RegisteredAccount[]>({
    queryKey: ["registered_accounts"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("contas_cadastradas")
        .select("*")
        .order("descricao", { ascending: true });
      if (error) throw error;
      return (data || []) as RegisteredAccount[];
    },
    staleTime: 1000 * 60 * 5,
  });
}

export interface Expense {
  id: number;
  conta_id: number | null;
  competencia: string;
  data_vencimento: string | null;
  descricao: string;
  valor: number;
  pago: boolean;
  data_pagamento: string | null;
  observacoes: string | null;
  created_at?: string;
}

export function useExpenses(competencia?: string) {
  const queryClient = useQueryClient();

  useEffect(() => {
    const channel = supabase
      .channel(`expenses_realtime_${competencia || "all"}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "saidas" },
        () => {
          queryClient.invalidateQueries({ queryKey: ["expenses"] });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [queryClient, competencia]);

  return useQuery<Expense[]>({
    queryKey: ["expenses", competencia || "all"],
    queryFn: async () => {
      let query = supabase
        .from("saidas")
        .select("*")
        .order("data_vencimento", { ascending: true, nullsFirst: false })
        .order("id", { ascending: true });

      if (competencia) {
        query = query.eq("competencia", competencia);
      }

      const { data, error } = await query;
      if (error) throw error;

      return (data || []).map((r) => ({
        id: r.id,
        conta_id: r.conta_id ?? null,
        competencia: r.competencia,
        data_vencimento: r.data_vencimento ?? null,
        descricao: r.descricao || "",
        valor: Number(r.valor) || 0,
        pago: Boolean(r.pago),
        data_pagamento: r.data_pagamento ?? null,
        observacoes: r.observacoes ?? null,
        created_at: r.created_at,
      }));
    },
    staleTime: 1000 * 60 * 2,
  });
}

