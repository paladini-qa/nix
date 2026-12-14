import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import {
  Alert, Box, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem,
  Paper, Stack, TextField, Typography, useMediaQuery, useTheme,
} from "@mui/material";
import { AccountBalanceOutlined, MoveToInboxOutlined, Sync } from "@mui/icons-material";
import type { Transaction } from "@/domain/entities";
import { supabase } from "@/infrastructure/database/supabaseClient";
import { useNotification, usePrivacy, useSettings } from "@/presentation/contexts";
import NixButton from "@/presentation/components/radix/Button";
import {
  callPluggy, PLUGGY_PAGE_SIZE, pluggyKey, pluggyQueryOptions, usePluggyImports,
} from "@/presentation/hooks/usePluggyImports";
import type { PluggyAccounts, PluggyDraft, PluggyImport } from "@/presentation/hooks/usePluggyImports";
import { VIEW_ROUTES } from "@/presentation/routes";
import { categoryLabel, paymentMethodLabel } from "@/shared/i18n/labels";
import { formatCurrency, formatDate } from "@/shared/utils/formatters";

type ReviewAction = "save" | "approve" | "discard" | "link";

function BankConnections({ userId }: { userId: string }) {
  const client = useQueryClient();
  const { paymentMethods } = useSettings();
  const { showError, showSuccess } = useNotification();
  const [cardId, setCardId] = useState<string | null>(null);
  const [method, setMethod] = useState<string | null>(null);
  const [working, setWorking] = useState<"map" | "sync" | null>(null);
  const status = useQuery({
    queryKey: [...pluggyKey(userId), "status"],
    ...pluggyQueryOptions,
    queryFn: () => callPluggy<{ available: boolean }>({ action: "status" }, "Não foi possível verificar a conexão."),
  });
  const accountQuery = useQuery({
    queryKey: [...pluggyKey(userId), "accounts"],
    ...pluggyQueryOptions,
    enabled: status.data?.available === true,
    queryFn: () => callPluggy<PluggyAccounts>({ action: "accounts" }, "Não foi possível carregar os cartões."),
  });
  const accounts = accountQuery.data;
  const selectedCard = cardId ?? accounts?.mapping?.accountId ?? "";
  const selectedMethod = method ?? accounts?.mapping?.paymentMethod ?? "";
  const validSelection = accounts?.cards.some((card) => card.id === selectedCard) && paymentMethods.includes(selectedMethod);
  const mapped = accounts?.mapping?.accountId === selectedCard && accounts.mapping.paymentMethod === selectedMethod;

  async function run(action: "map" | "sync") {
    setWorking(action);
    try {
      if (action === "map") {
        await callPluggy({ action, accountId: selectedCard, paymentMethod: selectedMethod }, "Não foi possível vincular o cartão.");
        showSuccess("Cartão vinculado.");
      } else {
        const result = await callPluggy<{ imported: number; noClosedBills?: boolean }>(
          { action }, "Não foi possível buscar novas transações.");
        showSuccess(result.noClosedBills
          ? "A Pluggy ainda não disponibilizou faturas fechadas para esse cartão."
          : result.imported > 0 ? `${result.imported} lançamento(s) para revisar.` : "Nenhum lançamento novo para revisar.");
      }
      await client.invalidateQueries({ queryKey: pluggyKey(userId) });
    } catch (error) {
      showError(error instanceof Error ? error.message : "Não foi possível concluir a operação.");
    } finally {
      setWorking(null);
    }
  }

  return (
    <Paper variant="outlined" sx={{ p: { xs: 2, md: 3 }, borderRadius: "20px" }}>
      <Stack spacing={2}>
        <Typography component="h2" variant="h6" fontWeight={700}>Conexões bancárias</Typography>
        <Typography variant="body2" color="text.secondary">
          O piloto do Meu Pluggy acompanha um cartão de crédito em reais. A primeira busca considera a fatura fechada mais recente.
        </Typography>
        {status.isPending || (status.data?.available && accountQuery.isPending) ? (
          <CircularProgress size={22} aria-label="Carregando conexão" />
        ) : status.isError || accountQuery.isError ? (
          <Alert severity="error" action={<NixButton variant="ghost" size="sm" onClick={() => {
            if (status.isError) void status.refetch();
            else void accountQuery.refetch();
          }}>Tentar novamente</NixButton>}>
            {status.error?.message ?? accountQuery.error?.message}
          </Alert>
        ) : !status.data?.available ? (
          <Alert severity="info">O Meu Pluggy ainda não está configurado para esta conta.</Alert>
        ) : accounts?.cards.length === 0 ? (
          <Alert severity="info">Nenhum cartão de crédito em reais foi encontrado na conexão.</Alert>
        ) : (
          <>
            <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
              <TextField select fullWidth label="Cartão no Meu Pluggy" value={accounts?.cards.some((card) => card.id === selectedCard) ? selectedCard : ""} onChange={(event) => setCardId(event.target.value)} disabled={!!working}>
                {accounts?.cards.map((card) => (
                  <MenuItem key={card.id} value={card.id}>{card.name}{card.lastFour ? ` • ${card.lastFour}` : ""}</MenuItem>
                ))}
              </TextField>
              <TextField select fullWidth label="Método de pagamento no Nix" value={paymentMethods.includes(selectedMethod) ? selectedMethod : ""} onChange={(event) => setMethod(event.target.value)} disabled={!!working}>
                {paymentMethods.map((name) => <MenuItem key={name} value={name}>{paymentMethodLabel(name)}</MenuItem>)}
              </TextField>
            </Stack>
            <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5}>
              <NixButton variant="soft" loading={working === "map"} disabled={!validSelection || mapped || !!working} onClick={() => void run("map")}>
                Vincular cartão
              </NixButton>
              <NixButton loading={working === "sync"} disabled={!mapped || !validSelection || !!working} onClick={() => void run("sync")}>
                <Sync fontSize="small" /> Buscar agora
              </NixButton>
            </Stack>
            <Typography variant="body2" color="text.secondary">
              O Meu Pluggy atualiza os dados do banco aproximadamente a cada 24 horas. Buscar agora consulta os dados já disponíveis.
            </Typography>
            {accounts?.mapping?.lastSyncedAt && (
              <Typography variant="caption" color="text.secondary">
                Última busca concluída em {new Date(accounts.mapping.lastSyncedAt).toLocaleString("pt-BR")}.
              </Typography>
            )}
            {accounts?.consentExpiresAt && (
              <Typography variant="caption" color="text.secondary">
                Consentimento válido até {formatDate(accounts.consentExpiresAt)}.
              </Typography>
            )}
          </>
        )}
      </Stack>
    </Paper>
  );
}

function ReviewDialog({ row, transactions, userId, onClose }: {
  row: PluggyImport;
  transactions: Transaction[];
  userId: string;
  onClose: () => void;
}) {
  const { categories, paymentMethods } = useSettings();
  const { isPrivacyMode } = usePrivacy();
  const { showSuccess } = useNotification();
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("sm"));
  const client = useQueryClient();
  const [draft, setDraft] = useState<PluggyDraft>(() => ({
    description: row.description,
    amount: row.amount,
    category: row.category ?? "",
    payment_method: row.payment_method,
    date: row.date,
    invoice_due_date: row.invoice_due_date,
  }));
  const [amountText, setAmountText] = useState(String(row.amount).replace(".", ","));
  const [action, setAction] = useState<ReviewAction | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [linkedId, setLinkedId] = useState("");
  const [error, setError] = useState("");
  const amount = Number(amountText.trim().replace(",", "."));
  const valid = draft.description.trim() && /^\d+(?:[.,]\d{1,2})?$/.test(amountText.trim()) && amount > 0 && amount < 1e10 &&
    draft.date && draft.payment_method;
  const dateMs = Date.parse(draft.date);
  const matches = transactions.filter((transaction) =>
    transaction.type === row.type && Math.round(transaction.amount * 100) === Math.round(amount * 100) &&
    transaction.paymentMethod === draft.payment_method &&
    Math.abs(Date.parse(transaction.date) - dateMs) <= 3 * 86_400_000
  );
  const selectedMatch = matches.find((transaction) => transaction.id === linkedId);
  const change = <K extends keyof PluggyDraft>(key: K, value: PluggyDraft[K]) => {
    setDraft((current) => ({ ...current, [key]: value }));
  };

  async function review(nextAction: ReviewAction) {
    setAction(nextAction);
    setError("");
    try {
      const { error: reviewError } = await supabase.rpc("review_pluggy_import", {
        p_id: row.id,
        p_action: nextAction,
        p_draft: nextAction === "save" || nextAction === "approve" ? { ...draft, amount } : null,
        p_transaction_id: nextAction === "link" ? selectedMatch?.id : null,
      });
      if (reviewError) {
        setError(reviewError.code === "23505" && nextAction === "link"
          ? "Esse lançamento já está vinculado a uma importação."
          : reviewError.code === "P0002" || reviewError.code === "P0001"
            ? reviewError.message : "Não foi possível concluir a revisão. Confira os campos ou tente novamente.");
        return;
      }
      void client.invalidateQueries({ queryKey: pluggyKey(userId) });
      if (nextAction === "approve") void client.invalidateQueries({ queryKey: ["transactions", userId] });
      showSuccess({
        save: "Rascunho salvo.",
        approve: "Lançamento adicionado às transações com pagamento pendente.",
        discard: "Lançamento descartado.",
        link: "Lançamento vinculado à transação existente.",
      }[nextAction]);
      onClose();
    } catch {
      setError("Não foi possível concluir a revisão. Verifique a conexão e tente novamente.");
    } finally {
      setAction(null);
    }
  }

  return (
    <Dialog open onClose={action ? undefined : onClose} fullScreen={isMobile} fullWidth maxWidth="sm" aria-labelledby="pluggy-review-title">
      <DialogTitle id="pluggy-review-title">Revisar lançamento</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2}>
          <Typography variant="body2" color="text.secondary">
            Original do cartão · {row.original_description} · {formatDate(row.original_date)} · {isPrivacyMode ? "••••" : formatCurrency(row.original_amount)}
          </Typography>
          {error && <Alert severity="error">{error}</Alert>}
          {confirmDiscard ? (
            <Alert severity="warning">Descartar remove este lançamento da fila. Ele continuará descartado nas próximas buscas.</Alert>
          ) : (
            <>
              <TextField label="Descrição" value={draft.description} onChange={(event) => change("description", event.target.value)} required inputProps={{ maxLength: 300 }} disabled={!!action} />
              <TextField label="Valor (R$)" value={amountText} onChange={(event) => setAmountText(event.target.value)} required inputProps={{ inputMode: "decimal" }} disabled={!!action} />
              <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
                <TextField type="date" fullWidth label="Data da transação" value={draft.date} onChange={(event) => change("date", event.target.value)} slotProps={{ inputLabel: { shrink: true } }} required disabled={!!action} />
                <TextField type="date" fullWidth label="Vencimento da fatura" value={draft.invoice_due_date ?? ""} onChange={(event) => change("invoice_due_date", event.target.value || null)} slotProps={{ inputLabel: { shrink: true } }} disabled={!!action} />
              </Stack>
              <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
                <TextField select fullWidth label="Categoria" value={draft.category} onChange={(event) => change("category", event.target.value)} disabled={!!action}>
                  <MenuItem value="">Selecionar</MenuItem>
                  {[...new Set([...categories[row.type], ...(row.category ? [row.category] : [])])].map((name) => (
                    <MenuItem key={name} value={name}>{categoryLabel(name)}</MenuItem>
                  ))}
                </TextField>
                <TextField select fullWidth label="Método de pagamento" value={draft.payment_method} onChange={(event) => change("payment_method", event.target.value)} disabled={!!action}>
                  {[...new Set([...paymentMethods, row.payment_method])].map((name) => (
                    <MenuItem key={name} value={name}>{paymentMethodLabel(name)}</MenuItem>
                  ))}
                </TextField>
              </Stack>
              {matches.length > 0 && (
                <Stack spacing={1.5}>
                  <Alert severity="info">Há lançamentos com valor, data e método de pagamento semelhantes. Se for a mesma compra, vincule os registros.</Alert>
                  <TextField select label="Possível lançamento existente" value={selectedMatch?.id ?? ""} onChange={(event) => setLinkedId(event.target.value)} disabled={!!action}>
                    <MenuItem value="">Selecionar</MenuItem>
                    {matches.map((transaction) => (
                      <MenuItem key={transaction.id} value={transaction.id}>
                        {transaction.description} · {formatDate(transaction.date)}
                      </MenuItem>
                    ))}
                  </TextField>
                  <NixButton variant="soft" style={{ alignSelf: "flex-start" }} disabled={!selectedMatch || !!action} loading={action === "link"} onClick={() => void review("link")}>
                    Vincular lançamento
                  </NixButton>
                </Stack>
              )}
            </>
          )}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ flexWrap: "wrap", gap: 1, p: 2, "& > :not(style) ~ :not(style)": { ml: 0 } }}>
        <NixButton variant="ghost" disabled={!!action} onClick={confirmDiscard ? () => setConfirmDiscard(false) : onClose}>Cancelar</NixButton>
        {confirmDiscard ? (
          <NixButton color="red" loading={action === "discard"} onClick={() => void review("discard")}>Confirmar descarte</NixButton>
        ) : (
          <>
            <NixButton variant="ghost" color="red" disabled={!!action} onClick={() => setConfirmDiscard(true)}>Descartar</NixButton>
            <NixButton variant="soft" disabled={!valid || !!action} loading={action === "save"} onClick={() => void review("save")}>Salvar rascunho</NixButton>
            <NixButton disabled={!valid || !draft.category || !!action || !!selectedMatch} loading={action === "approve"} onClick={() => void review("approve")}>Aprovar</NixButton>
          </>
        )}
      </DialogActions>
    </Dialog>
  );
}

export default function PendingTransactionsView({ userId, transactions }: { userId: string; transactions: Transaction[] }) {
  const [params, setParams] = useSearchParams();
  const connectionsOpen = params.has("conexao");
  const [page, setPage] = useState(0);
  const [reviewing, setReviewing] = useState<PluggyImport | null>(null);
  const { isPrivacyMode } = usePrivacy();
  const { data, isPending, isError, refetch, isFetching } = usePluggyImports(userId, page);
  const lastPage = Math.max(0, Math.ceil((data?.count ?? 0) / PLUGGY_PAGE_SIZE) - 1);
  useEffect(() => {
    if (data && page > lastPage) setPage(lastPage);
  }, [data, page, lastPage]);

  return (
    <Stack spacing={2.5} sx={{ px: { md: "28px" }, py: { md: "24px" }, pb: 3 }}>
      <Stack direction={{ xs: "column", sm: "row" }} alignItems={{ xs: "flex-start", sm: "center" }} justifyContent="space-between" gap={1.5}>
        <Box>
          <Typography component="h1" sx={{ fontSize: { xs: 20, md: 26 }, fontWeight: 700, letterSpacing: "-0.02em" }}>
            Transações pendentes
          </Typography>
          <Typography variant="body2" color="text.secondary">Revise os lançamentos importados antes de incluí-los nas transações.</Typography>
        </Box>
        <NixButton
          variant="soft"
          aria-expanded={connectionsOpen}
          onClick={() => setParams((current) => {
            const next = new URLSearchParams(current);
            if (connectionsOpen) next.delete("conexao");
            else next.set("conexao", "1");
            return next;
          }, { replace: true })}
        >
          <AccountBalanceOutlined fontSize="small" /> Conexões bancárias
        </NixButton>
      </Stack>
      {connectionsOpen && <BankConnections userId={userId} />}
      <Paper variant="outlined" sx={{ p: { xs: 2, md: 3 }, borderRadius: "20px" }}>
        <Stack spacing={1.5}>
          <Stack direction="row" spacing={1} alignItems="center">
            <MoveToInboxOutlined color="primary" />
            <Typography component="h2" variant="h6">Fila de revisão</Typography>
            {data && <Chip size="small" label={data.count} />}
          </Stack>
          {isPending ? (
            <CircularProgress size={22} aria-label="Carregando transações pendentes" />
          ) : isError ? (
            <Alert severity="error" action={<NixButton size="sm" variant="ghost" onClick={() => void refetch()}>Tentar novamente</NixButton>}>
              Não foi possível carregar a fila.
            </Alert>
          ) : data.rows.length === 0 ? (
            <Typography color="text.secondary">Nenhum lançamento aguardando revisão.</Typography>
          ) : (
            <Stack component="ul" spacing={0} sx={{ p: 0, m: 0, listStyle: "none" }}>
              {data.rows.map((row) => (
                <Box component="li" key={row.id} sx={{ borderTop: 1, borderColor: "divider" }}>
                  <Box component="button" type="button" onClick={() => setReviewing(row)} sx={{
                    border: 0, bgcolor: "transparent", color: "text.primary", width: "100%", textAlign: "left",
                    cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "space-between",
                    gap: 1.5, py: 1.5, px: 0.5, minHeight: 52, font: "inherit",
                    "&:hover": { bgcolor: "action.hover" },
                  }}>
                    <Box sx={{ minWidth: 0, overflowWrap: "anywhere" }}>
                      <Typography fontWeight={700}>{row.description}</Typography>
                      <Typography variant="body2" color="text.secondary">{paymentMethodLabel(row.payment_method)} · {formatDate(row.date)}</Typography>
                    </Box>
                    <Typography color={row.type === "expense" ? "error.main" : "success.main"} fontWeight={700} sx={{ flexShrink: 0 }}>
                      {isPrivacyMode ? "••••" : formatCurrency(row.type === "expense" ? -row.amount : row.amount)}
                    </Typography>
                  </Box>
                </Box>
              ))}
            </Stack>
          )}
          {lastPage > 0 && (
            <Stack direction="row" justifyContent="space-between" alignItems="center" gap={1}>
              <NixButton variant="ghost" disabled={page === 0 || isFetching} onClick={() => setPage(page - 1)}>Anterior</NixButton>
              <Typography variant="body2">Página {page + 1} de {lastPage + 1}</Typography>
              <NixButton variant="ghost" disabled={page >= lastPage || isFetching} onClick={() => setPage(page + 1)}>Próxima</NixButton>
            </Stack>
          )}
        </Stack>
      </Paper>
      <NixButton variant="ghost" asChild style={{ alignSelf: "flex-start" }}>
        <Link to={VIEW_ROUTES.transactions}>Voltar às transações</Link>
      </NixButton>
      {reviewing && <ReviewDialog key={reviewing.id} row={reviewing} transactions={transactions} userId={userId} onClose={() => setReviewing(null)} />}
    </Stack>
  );
}
