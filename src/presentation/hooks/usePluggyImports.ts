import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/infrastructure/database/supabaseClient";

export interface PluggyDraft {
  description: string;
  amount: number;
  category: string;
  payment_method: string;
  date: string;
  invoice_due_date: string | null;
}

export interface PluggyImport extends Omit<PluggyDraft, "category"> {
  id: string;
  category: string | null;
  type: "income" | "expense";
  original_description: string;
  original_amount: number;
  original_date: string;
}

export interface PluggyAccounts {
  cards: { id: string; name: string; lastFour?: string }[];
  mapping: { accountId: string; paymentMethod: string; lastSyncedAt: string | null } | null;
  consentExpiresAt?: string;
}

export const pluggyKey = (userId: string) => ["pluggy", userId];
export const pluggyQueryOptions = { meta: { persist: false }, retry: false, gcTime: 0 } as const;
export const PLUGGY_PAGE_SIZE = 20;

export function usePluggyCount(userId: string, enabled: boolean) {
  return useQuery({
    queryKey: [...pluggyKey(userId), "count"],
    ...pluggyQueryOptions,
    enabled,
    refetchInterval: 60_000,
    queryFn: async () => {
      const { error, count } = await supabase.from("pluggy_imports").select("id", { count: "exact", head: true })
        .eq("user_id", userId).eq("status", "pending");
      if (error) throw error;
      return count ?? 0;
    },
  });
}

export function usePluggyImports(userId: string, page: number) {
  return useQuery({
    queryKey: [...pluggyKey(userId), "imports", page],
    ...pluggyQueryOptions,
    refetchInterval: 60_000,
    queryFn: async () => {
      const start = page * PLUGGY_PAGE_SIZE;
      const { data, error, count } = await supabase.from("pluggy_imports")
        .select("id,description,amount,type,category,payment_method,date,invoice_due_date,original_description,original_amount,original_date", { count: "exact" })
        .eq("user_id", userId).eq("status", "pending").order("date", { ascending: false }).order("id")
        .range(start, start + PLUGGY_PAGE_SIZE - 1);
      if (error) throw error;
      return { rows: (data ?? []) as PluggyImport[], count: count ?? 0 };
    },
  });
}

export async function callPluggy<T>(body: object, fallback: string): Promise<T> {
  const { data, error } = await supabase.functions.invoke<T>("pluggy-pilot", { body });
  if (error) {
    const payload = await error.context?.json?.().catch(() => null);
    throw new Error(payload?.message || fallback);
  }
  if (data === null) throw new Error(fallback);
  return data;
}
