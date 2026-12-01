// @ts-ignore Deno resolves npm specifiers in the Edge runtime.
import { createClient } from "npm:@supabase/supabase-js@2.106.2";
import { isoDay, stageCardTransaction, verifyPluggySignature } from "./normalize.ts";
import type { PluggyTransaction } from "./normalize.ts";

declare const Deno: {
  env: { get(name: string): string | undefined };
  serve(handler: (request: Request) => Response | Promise<Response>): void;
};
declare const EdgeRuntime: { waitUntil(promise: Promise<unknown>): void };

const env = (name: string) => Deno.env.get(name) || "";
const owner = env("PLUGGY_OWNER_USER_ID");
const itemId = env("PLUGGY_ITEM_ID");
const clientId = env("PLUGGY_CLIENT_ID");
const clientSecret = env("PLUGGY_CLIENT_SECRET");
const configured = Boolean(owner && itemId && clientId && clientSecret);
const authOptions = { auth: { persistSession: false, autoRefreshToken: false } };
const auth = createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"), authOptions);
const admin = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), authOptions);
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (data: object, status = 200) => Response.json(data, { status, headers: cors });

class SyncError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

interface Account {
  id: string;
  name: string;
  number?: string;
  type: string;
  subtype: string;
  currencyCode: string;
}
interface Bill { id: string; dueDate: string; billClosingDate?: string }
interface Mapping {
  user_id: string;
  item_id: string;
  account_id: string;
  payment_method: string;
  first_invoice_due_on: string | null;
  last_synced_at: string | null;
}

async function pluggy<T>(path: string, apiKey?: string): Promise<T> {
  const response = await fetch("https://api.pluggy.ai" + path, apiKey
    ? { headers: { "X-API-KEY": apiKey }, signal: AbortSignal.timeout(8_000) }
    : {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ clientId, clientSecret }),
      signal: AbortSignal.timeout(8_000),
    });
  if (!response.ok) {
    if (response.status === 429) throw new SyncError("A Pluggy atingiu o limite de consultas. Tente mais tarde.", 503);
    throw new SyncError("Não foi possível consultar a Pluggy. Confira a conexão e o consentimento.", 502);
  }
  return response.json();
}

async function openConnection() {
  const { apiKey } = await pluggy<{ apiKey: string }>("/auth");
  const item = await pluggy<{ consentExpiresAt?: string }>("/items/" + encodeURIComponent(itemId), apiKey);
  if (item.consentExpiresAt && Date.parse(item.consentExpiresAt) <= Date.now()) {
    throw new SyncError("O consentimento expirou. Renove a conexão no Meu Pluggy.", 409);
  }
  const { results } = await pluggy<{ results: Account[] }>("/accounts?itemId=" + encodeURIComponent(itemId), apiKey);
  return {
    apiKey,
    consentExpiresAt: item.consentExpiresAt,
    cards: results.filter((account) => account.type === "CREDIT" && account.subtype === "CREDIT_CARD" && account.currencyCode === "BRL"),
  };
}

async function getMapping(): Promise<Mapping | null> {
  const { data, error } = await admin.from("pluggy_card_mappings").select("*").eq("user_id", owner).maybeSingle();
  if (error) throw error;
  return data?.item_id === itemId ? data : null;
}

async function listClosedBills(apiKey: string, accountId: string) {
  const bills = new Map<string, string>();
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo" }).format(new Date());
  for (let page = 1; page <= 10; page += 1) {
    const { results, totalPages } = await pluggy<{ results: Bill[]; totalPages: number }>(
      "/bills?" + new URLSearchParams({ accountId, page: String(page), pageSize: "100" }), apiKey);
    for (const bill of results) {
      const dueDate = isoDay(bill.dueDate);
      const closingDate = isoDay(bill.billClosingDate);
      if (dueDate && (!closingDate || closingDate <= today)) bills.set(bill.id, dueDate);
    }
    if (page >= totalPages || results.length === 0) return bills;
  }
  throw new SyncError("A consulta retornou mais faturas do que o piloto suporta.", 502);
}

async function synchronize(background = false) {
  const mapping = await getMapping();
  if (!mapping) throw new SyncError("Vincule um cartão ao método de pagamento antes de buscar.", 409);
  if (background && mapping.last_synced_at && Date.now() - Date.parse(mapping.last_synced_at) < 60_000) {
    return { imported: 0, skipped: true };
  }
  const { cards, apiKey } = await openConnection();
  if (!cards.some((card) => card.id === mapping.account_id)) {
    throw new SyncError("O cartão vinculado não está disponível. Escolha um cartão na conexão.", 409);
  }

  const bills = await listClosedBills(apiKey, mapping.account_id);
  const latestDue = [...bills.values()].sort().at(-1);
  if (!latestDue) return { imported: 0, noClosedBills: true };
  const firstDue = mapping.first_invoice_due_on ?? latestDue;
  const eligibleBills = new Map([...bills].filter(([, dueDate]) => dueDate >= firstDue));

  const rows = [];
  let query = "?" + new URLSearchParams({ accountId: mapping.account_id });
  for (let page = 1; ; page += 1) {
    const { results, next } = await pluggy<{ results: PluggyTransaction[]; next: string | null }>("/v2/transactions" + query, apiKey);
    for (const transaction of results) {
      const row = stageCardTransaction(transaction, mapping, eligibleBills);
      if (row) rows.push(row);
    }
    if (!next) break;
    if (page >= 20 || !next.startsWith("?") || next === query) {
      throw new SyncError("A consulta retornou mais transações do que o piloto suporta.", 502);
    }
    query = next;
  }

  // Staging and replays preserve all decisions already made in the review inbox.
  const { data: imported, error: stageError } = await admin.rpc("stage_pluggy_imports", {
    p_user: owner,
    p_item: itemId,
    p_account: mapping.account_id,
    p_method: mapping.payment_method,
    p_first_due: firstDue,
    p_rows: rows,
  });
  if (stageError?.code === "P0001") throw new SyncError(stageError.message, 409);
  if (stageError) throw stageError;
  return { imported, firstInvoiceDueOn: firstDue };
}

async function webhook(request: Request) {
  const raw = await request.text();
  const signature = request.headers.get("x-pluggy-signature") || "";
  if (!await verifyPluggySignature(raw, signature, env("PLUGGY_WEBHOOK_SECRET"))) return json({}, 401);
  const event = JSON.parse(raw);
  if (configured && event.clientId === clientId && event.itemId === itemId && event.event === "item/updated") {
    EdgeRuntime.waitUntil(synchronize(true).catch((error) => {
      // No bank data or credentials in the logs.
      if (!(error instanceof SyncError && error.status === 409)) console.error("Pluggy webhook sync failed");
    }));
  }
  return json({ received: true }, 202);
}

async function scheduled(request: Request) {
  const secret = env("PLUGGY_CRON_SECRET");
  if (!secret || request.headers.get("Authorization") !== "Bearer " + secret) return json({}, 401);
  if (!configured || !await getMapping()) return json({ skipped: true });
  return json(await synchronize(true));
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response(null, { headers: cors });
  if (request.method !== "POST") return json({}, 405);
  const path = new URL(request.url).pathname.split("/").at(-1);

  try {
    if (path === "webhook") return await webhook(request);
    if (path === "scheduled") return await scheduled(request);
    if (path !== "pluggy-pilot") return json({}, 404);

    const token = request.headers.get("Authorization")?.match(/^Bearer (\S+)$/i)?.[1];
    if (!token) return json({}, 401);
    const { data: { user }, error } = await auth.auth.getUser(token);
    if (error || !user) return json({}, 401);

    const body = await request.json();
    if (body.action === "status") return json({ available: configured && user.id === owner });
    if (!configured || user.id !== owner) return json({ message: "Meu Pluggy indisponível para esta conta." }, 403);

    if (body.action === "sync") return json(await synchronize());
    if (body.action === "accounts") {
      const [{ cards, consentExpiresAt }, mapping] = await Promise.all([openConnection(), getMapping()]);
      return json({
        consentExpiresAt,
        cards: cards.map((card) => ({
          id: card.id,
          name: card.name,
          lastFour: card.number?.replace(/\D/g, "").slice(-4),
        })),
        mapping: mapping && {
          accountId: mapping.account_id,
          paymentMethod: mapping.payment_method,
          lastSyncedAt: mapping.last_synced_at,
        },
      });
    }
    if (body.action === "map") {
      const { cards } = await openConnection();
      const method = typeof body.paymentMethod === "string" ? body.paymentMethod.trim() : "";
      if (!cards.some((card) => card.id === body.accountId) || !method || method.length > 120) {
        throw new SyncError("Escolha um cartão e um método de pagamento válidos.", 400);
      }
      const { data: settings, error: settingsError } = await admin.from("user_settings")
        .select("payment_methods").eq("user_id", owner).maybeSingle();
      if (settingsError) throw settingsError;
      if (!settings?.payment_methods?.includes(method)) {
        throw new SyncError("Cadastre o método de pagamento no Nix antes de vinculá-lo.", 400);
      }
      const previous = await getMapping();
      const sameAccount = previous?.account_id === body.accountId;
      const { error: mapError } = await admin.from("pluggy_card_mappings").upsert({
        user_id: owner,
        item_id: itemId,
        account_id: body.accountId,
        payment_method: method,
        ...(sameAccount ? {} : { first_invoice_due_on: null, last_synced_at: null }),
      });
      if (mapError) throw mapError;
      return json({ saved: true });
    }
    return json({}, 400);
  } catch (error) {
    if (error instanceof SyncError) return json({ message: error.message }, error.status);
    if (error instanceof SyntaxError) return json({ message: "Solicitação inválida." }, 400);
    console.error("Pluggy pilot request failed");
    return json({ message: "Não foi possível concluir a operação no Meu Pluggy." }, 500);
  }
});
