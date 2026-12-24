import { useCallback, useId, useMemo, useRef, useState } from "react";
import {
  Box, Card, CardContent, Checkbox, Chip, Dialog, DialogActions, DialogContent,
  DialogTitle, FormControlLabel, IconButton, Paper, Table, TableBody, TableCell,
  TableContainer, TableFooter, TableHead, TablePagination, TableRow, TableSortLabel,
  Tooltip, Typography, alpha, useMediaQuery, useTheme,
} from "@mui/material";
import {
  AccountBalanceWallet as WalletIcon, ArrowDownward as ArrowDownIcon,
  ArrowUpward as ArrowUpIcon, Delete as DeleteIcon, Edit as EditIcon,
  UnfoldMore as UnsortedIcon, FilterList as FilterIcon,
  CheckCircleOutline as PaidFilterIcon, RadioButtonUnchecked as PendingFilterIcon,
} from "@mui/icons-material";
import { useVirtualizer } from "@tanstack/react-virtual";
import type { PaymentMethodConfig, Transaction } from "@/domain/entities";
import { getEffectiveReportDate } from "@/domain/usecases/transactionUtils";
import { useNotification } from "@/presentation/contexts";
import { useCurrency, usePrivacyMode } from "@/presentation/hooks";
import { categoryLabel, paymentMethodLabel } from "@/shared/i18n/labels";
import EmptyState from "@/presentation/components/ui/EmptyState";
import MobileTransactionRow from "@/presentation/components/ui/MobileTransactionRow";
import NixButton from "@/presentation/components/radix/Button";
import { panelSx } from "@/shared/theme/surfaces";
import TransactionTags from "@/presentation/components/ui/TransactionTags";

type SortDirection = "asc" | "desc";
type SortColumn =
  | "date"
  | "description"
  | "category"
  | "paymentMethod"
  | "type"
  | "amount";

interface SortConfig {
  column: SortColumn;
  direction: SortDirection;
}

const sortValues: Record<SortColumn, (transaction: Transaction) => string | number> = {
  date: (transaction) => transaction.date,
  description: (transaction) => transaction.description.toLowerCase(),
  category: (transaction) => transaction.category.toLowerCase(),
  paymentMethod: (transaction) => transaction.paymentMethod.toLowerCase(),
  type: (transaction) => transaction.type,
  amount: (transaction) => transaction.type === "expense" ? -transaction.amount : transaction.amount,
};

export function sortTransactions(rows: Transaction[], sort: SortConfig): Transaction[] {
  const value = sortValues[sort.column];
  const direction = sort.direction === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => {
    const left = value(a);
    const right = value(b);
    if (left !== right) return left < right ? -direction : direction;
    return sort.column === "date" ? direction * ((a.createdAt || 0) - (b.createdAt || 0)) : 0;
  });
}

export function useTransactionGridSort() {
  const [sortConfig, setSortConfig] = useState<SortConfig>({ column: "date", direction: "desc" });

  // Handler de ordenação
  const handleSort = useCallback((column: SortColumn) => {
    setSortConfig((prev) => ({
      column,
      direction:
        prev.column === column && prev.direction === "asc" ? "desc" : "asc",
    }));
  }, []);

  return { sortConfig, handleSort };
}

export type PaymentStatusFilter = "all" | "paid" | "pending";
const paymentFilterLabels: Record<PaymentStatusFilter, string> = {
  all: "Todas", paid: "Pagas", pending: "Não pagas",
};

interface TransactionGridProps {
  paymentFilter?: PaymentStatusFilter;
  onCyclePaymentFilter?: () => void;
  rows: Transaction[];
  periodTransactions: Transaction[];
  paymentMethodConfigs: PaymentMethodConfig[];
  balance: number;
  sortConfig: SortConfig;
  onSort: (column: SortColumn) => void;
  onEdit: (transaction: Transaction) => void;
  onDelete: (transaction: Transaction) => void;
  onTogglePaid: (id: string, isPaid: boolean) => void | Promise<void>;
}

export default function TransactionGrid({
  rows, periodTransactions, paymentMethodConfigs, balance, sortConfig, onSort, onEdit, onDelete, onTogglePaid, paymentFilter = "all", onCyclePaymentFilter,
}: TransactionGridProps) {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("md"));
  const isDarkMode = theme.palette.mode === "dark";
  const { showError } = useNotification();
  const { formatWithSign } = useCurrency();
  const { formatPrivateValue } = usePrivacyMode();
  const [pageIndex, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(25);
  const page = Math.min(pageIndex, Math.max(0, Math.ceil(rows.length / rowsPerPage) - 1));
  const [detailId, setDetailId] = useState<string | null>(null);
  const [isUpdatingPayment, setIsUpdatingPayment] = useState(false);
  const detailTitleId = useId();

  // Dados paginados
  const paginatedData = useMemo(() => {
    if (isMobile) return rows;
    const start = page * rowsPerPage;
    return rows.slice(start, start + rowsPerPage);
  }, [rows, page, rowsPerPage, isMobile]);

  const DESKTOP_ROW_HEIGHT = 34;
  const VIRTUALIZE_THRESHOLD = 40;
  const isDesktopVirtualized = !isMobile && paginatedData.length > VIRTUALIZE_THRESHOLD;
  const desktopTableParentRef = useRef<HTMLDivElement>(null);
  const desktopRowVirtualizer = useVirtualizer({
    count: paginatedData.length,
    getScrollElement: () => desktopTableParentRef.current,
    estimateSize: () => DESKTOP_ROW_HEIGHT,
    overscan: 5,
    enabled: isDesktopVirtualized,
  });

  const mobileListParentRef = useRef<HTMLDivElement>(null);
  const CARD_ESTIMATE_HEIGHT = 61;
  const mobileListVirtualizer = useVirtualizer({
    count: paginatedData.length,
    getScrollElement: () => mobileListParentRef.current,
    estimateSize: () => CARD_ESTIMATE_HEIGHT,
    measureElement: (el) => el?.getBoundingClientRect().height ?? CARD_ESTIMATE_HEIGHT,
    overscan: 3,
    enabled: isMobile && paginatedData.length > 30,
  });

  const desktopRows = desktopRowVirtualizer.getVirtualItems();
  const desktopTopSpace = desktopRows[0]?.start ?? 0;
  const desktopBottomSpace = Math.max(0, desktopRowVirtualizer.getTotalSize() - (desktopRows.at(-1)?.end ?? 0));

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: "BRL",
    }).format(value);
  };

  const formatDate = (dateString: string) => {
    const [year, month, day] = dateString.split("-");
    return `${day}/${month}/${year}`;
  };

  const selectedTransaction = periodTransactions.find((transaction) => transaction.id === detailId);
  const detailInvoiceDate = selectedTransaction && getEffectiveReportDate(selectedTransaction, paymentMethodConfigs);
  const mobileAmount = (transaction: Transaction) =>
    formatPrivateValue(formatWithSign(transaction.type === "income" ? transaction.amount : -transaction.amount));

  const handleDetailPaymentChange = async (transaction: Transaction, isPaid: boolean) => {
    setIsUpdatingPayment(true);
    try {
      await onTogglePaid(transaction.id, isPaid);
    } catch {
      showError("Não foi possível alterar o status do pagamento. Tente novamente.");
    } finally {
      setIsUpdatingPayment(false);
    }
  };

  const renderMobileRow = (transaction: Transaction, index: number) => (
    <MobileTransactionRow
      key={transaction.id}
      transaction={transaction}
      amount={mobileAmount(transaction)}
      onOpenDetails={setDetailId}
      isLast={index === paginatedData.length - 1}
    />
  );

  // Header com estilo de ordenação
  const headerCellSx = {
    fontWeight: 600,
    fontSize: 11,
    letterSpacing: "0.08em",
    textTransform: "uppercase" as const,
    color: "text.secondary",
    py: 0.75,
    px: 1,
    bgcolor: isDarkMode
      ? alpha(theme.palette.background.default, 0.5)
      : alpha(theme.palette.grey[50], 0.95),
    borderBottom: `1px solid ${
      isDarkMode ? alpha("#FFFFFF", 0.08) : alpha("#000000", 0.08)
    }`,
    whiteSpace: "nowrap" as const,
  };

  const renderSortableHeader = (
    column: SortColumn,
    label: string,
    width?: number | string
  ) => (
    <TableCell sx={{ ...headerCellSx, width }}>
      <TableSortLabel
        active={sortConfig.column === column}
        direction={sortConfig.column === column ? sortConfig.direction : "asc"}
        onClick={() => onSort(column)}
        IconComponent={sortConfig.column === column ? undefined : UnsortedIcon}
        sx={{
          "& .MuiTableSortLabel-icon": {
            opacity: sortConfig.column === column ? 1 : 0.4,
            color:
              sortConfig.column === column ? "primary.main" : "text.disabled",
          },
          "&:hover": {
            color: "primary.main",
            "& .MuiTableSortLabel-icon": { opacity: 1 },
          },
        }}
      >
        {label}
      </TableSortLabel>
    </TableCell>
  );

  // Estilos de linha - transações recorrentes/auto usam apenas tags para identificação
  const getRowSx = (index: number) => ({
    transition: "all 0.15s ease",
    cursor: "pointer",
    bgcolor:
      index % 2 === 0
        ? "transparent"
        : isDarkMode
        ? alpha(theme.palette.action.hover, 0.08)
        : alpha(theme.palette.action.hover, 0.06),
    "&:hover": {
      bgcolor: isDarkMode
        ? alpha(theme.palette.primary.main, 0.08)
        : alpha(theme.palette.primary.main, 0.04),
    },
    "& td": {
      borderBottom: `1px solid ${
        isDarkMode ? alpha("#FFFFFF", 0.04) : alpha("#000000", 0.04)
      }`,
      py: 0,
      px: 1,
      height: DESKTOP_ROW_HEIGHT,
      whiteSpace: "nowrap",
      overflow: "hidden",
      textOverflow: "ellipsis",
    },
  });

  const renderDesktopRow = (t: Transaction, index: number) => (
    <TableRow key={t.id} onClick={() => onEdit(t)} sx={getRowSx(index)}>
      <TableCell align="center" onClick={(event) => event.stopPropagation()}>
        <Tooltip title={t.isVirtual ? "Marcar ocorrência recorrente" : t.isPaid === true ? "Pago" : "Não pago"}>
          <Checkbox
            checked={t.isPaid === true}
            onChange={(event) => onTogglePaid(t.id, event.target.checked)}
            inputProps={{ "aria-label": `Status de pagamento de ${t.description}` }}
            size="small"
            color={t.isVirtual ? "info" : "success"}
            sx={{ p: 0.5 }}
          />
        </Tooltip>
      </TableCell>
      <TableCell sx={{ fontFamily: "monospace", fontSize: 12 }}>{formatDate(t.date)}</TableCell>
      <TableCell>
        <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, minWidth: 0 }}>
          <Typography variant="body2" fontWeight={500} noWrap title={t.description}>
            {t.description}
          </Typography>
          <TransactionTags transaction={t} compact />
        </Box>
      </TableCell>
      <TableCell>
        <Chip label={categoryLabel(t.category)} title={categoryLabel(t.category)} size="small" variant="outlined" sx={{ height: 20 }} />
      </TableCell>
      <TableCell>
        <Typography variant="caption" color="text.secondary" display="block" noWrap title={paymentMethodLabel(t.paymentMethod)}>
          {paymentMethodLabel(t.paymentMethod)}
        </Typography>
      </TableCell>
      <TableCell align="center">
        {t.type === "income" ? <ArrowUpIcon titleAccess="Receita" sx={{ fontSize: 16, color: "success.main" }} /> : <ArrowDownIcon titleAccess="Despesa" sx={{ fontSize: 16, color: "error.main" }} />}
      </TableCell>
      <TableCell align="right" sx={{ fontFamily: "monospace", fontWeight: 600, color: t.type === "income" ? "success.main" : "error.main" }}>
        {formatPrivateValue(`${t.type === "expense" ? "- " : ""}${formatCurrency(t.amount || 0)}`)}
      </TableCell>
      <TableCell align="center" onClick={(event) => event.stopPropagation()}>
        <Box sx={{ display: "flex", justifyContent: "center", gap: 0.5 }}>
          <Tooltip title={t.isVirtual ? "Editar transação recorrente" : "Editar"}>
            <IconButton size="small" aria-label={`Editar ${t.description}`} onClick={() => onEdit(t)} color="primary">
              <EditIcon sx={{ fontSize: 16 }} />
            </IconButton>
          </Tooltip>
          <Tooltip title={t.isVirtual ? "Excluir transação recorrente" : "Excluir"}>
            <IconButton size="small" aria-label={`Excluir ${t.description}`} onClick={() => onDelete(t)} color="error">
              <DeleteIcon sx={{ fontSize: 16 }} />
            </IconButton>
          </Tooltip>
        </Box>
      </TableCell>
    </TableRow>
  );

  return isMobile ? (
    <Box>
      {paginatedData.length > 0 ? (
        <>
          {isMobile && paginatedData.length > 30 ? (
            <Paper
              ref={mobileListParentRef}
              elevation={0}
              sx={{
                maxHeight: "70vh",
                overflow: "auto",
                borderRadius: "20px",
                border: `1px solid ${isDarkMode ? alpha("#FFFFFF", 0.08) : alpha("#000000", 0.07)}`,
                bgcolor: isDarkMode ? alpha(theme.palette.background.paper, 0.4) : "#ffffff",
                boxShadow: isDarkMode
                  ? "0 4px 20px -4px rgba(0,0,0,0.3)"
                  : "0 4px 20px -4px rgba(99,102,241,0.05)",
              }}
            >
              <Box
                sx={{
                  height: `${mobileListVirtualizer.getTotalSize()}px`,
                  width: "100%",
                  position: "relative",
                }}
              >
                {mobileListVirtualizer.getVirtualItems().map((virtualRow) => {
                  const t = paginatedData[virtualRow.index];
                  return (
                    <Box
                      key={t.id}
                      ref={mobileListVirtualizer.measureElement}
                      data-index={virtualRow.index}
                      sx={{
                        position: "absolute",
                        top: 0,
                        left: 0,
                        width: "100%",
                        transform: `translateY(${virtualRow.start}px)`,
                        pb: 0,
                      }}
                    >
                      {renderMobileRow(t, virtualRow.index)}
                    </Box>
                  );
                })}
              </Box>
            </Paper>
          ) : (
            <Paper
              elevation={0}
              sx={{
                borderRadius: "20px",
                overflow: "hidden",
                border: `1px solid ${isDarkMode ? alpha("#FFFFFF", 0.08) : alpha("#000000", 0.07)}`,
                bgcolor: isDarkMode ? alpha(theme.palette.background.paper, 0.4) : "#ffffff",
                boxShadow: isDarkMode
                  ? "0 4px 20px -4px rgba(0,0,0,0.3)"
                  : "0 4px 20px -4px rgba(99,102,241,0.05)",
              }}
            >
              {paginatedData.map(renderMobileRow)}
            </Paper>
          )}

          {/* Summary Footer */}
          <Card
            elevation={0}
            sx={{
              position: "relative",
              overflow: "hidden",
              mt: 1,
              background: isDarkMode
                ? `linear-gradient(135deg, ${alpha(
                    theme.palette.background.paper,
                    0.7
                  )} 0%, ${alpha(
                    theme.palette.background.paper,
                    0.5
                  )} 100%)`
                : `linear-gradient(135deg, ${alpha(
                    "#FFFFFF",
                    0.85
                  )} 0%, ${alpha("#FFFFFF", 0.65)} 100%)`,
              backdropFilter: "blur(12px)",
              border: `1px solid ${
                isDarkMode ? alpha("#FFFFFF", 0.08) : alpha("#000000", 0.06)
              }`,
              borderRadius: "14px",
              boxShadow: isDarkMode
                ? `0 4px 16px -4px ${alpha(
                    balance >= 0 ? "#059669" : "#DC2626",
                    0.2
                  )}`
                : `0 4px 16px -4px ${alpha(
                    balance >= 0 ? "#059669" : "#DC2626",
                    0.15
                  )}`,
              "&::before": {
                content: '""',
                position: "absolute",
                top: 0,
                left: 0,
                right: 0,
                bottom: 0,
                background:
                  balance >= 0
                    ? isDarkMode
                      ? "linear-gradient(135deg, rgba(5, 150, 105, 0.1) 0%, rgba(16, 185, 129, 0.04) 100%)"
                      : "linear-gradient(135deg, rgba(5, 150, 105, 0.05) 0%, rgba(16, 185, 129, 0.02) 100%)"
                    : isDarkMode
                    ? "linear-gradient(135deg, rgba(220, 38, 38, 0.1) 0%, rgba(239, 68, 68, 0.04) 100%)"
                    : "linear-gradient(135deg, rgba(220, 38, 38, 0.05) 0%, rgba(239, 68, 68, 0.02) 100%)",
                pointerEvents: "none",
                zIndex: 0,
              },
            }}
          >
            <CardContent
              sx={{
                position: "relative",
                zIndex: 1,
                p: 1.5,
                "&:last-child": { pb: 1.5 },
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <Typography
                variant="body2"
                fontWeight={600}
                sx={{ color: "text.secondary" }}
              >
                Saldo
              </Typography>
              <Typography
                variant="body1"
                fontWeight={700}
                sx={{
                  color: balance >= 0 ? "#059669" : "#DC2626",
                  letterSpacing: "-0.02em",
                }}
              >
                {formatPrivateValue(formatCurrency(balance))}
              </Typography>
            </CardContent>
          </Card>
        </>
      ) : (
        <EmptyState
          type="transactions"
          title="Nenhuma transação encontrada"
          description="Nenhuma transação corresponde aos filtros atuais."
          compact
        />
      )}

      <Dialog
        className="nix-mobile-overlay"
        open={Boolean(selectedTransaction)}
        onClose={() => setDetailId(null)}
        fullWidth
        maxWidth="xs"
        aria-labelledby={detailTitleId}
        slotProps={{ paper: { sx: {
          my: 0,
          ml: "max(12px, env(safe-area-inset-left, 0px))",
          mr: "max(12px, env(safe-area-inset-right, 0px))",
          width: "100%",
          maxHeight: "calc(100% - max(12px, env(safe-area-inset-top, 0px)) - max(12px, env(safe-area-inset-bottom, 0px)))",
        } } }}
      >
        {selectedTransaction && (
          <>
            <DialogTitle id={detailTitleId} sx={{ overflowWrap: "anywhere", px: 2, py: 1.5 }}>
              {selectedTransaction.description}
            </DialogTitle>
            <DialogContent dividers sx={{ px: 2, overscrollBehaviorY: "contain" }}>
              <Typography
                variant="h5"
                fontWeight={700}
                color={selectedTransaction.type === "income" ? "success.main" : "error.main"}
                sx={{ overflowWrap: "anywhere", fontVariantNumeric: "tabular-nums" }}
              >
                {mobileAmount(selectedTransaction)}
              </Typography>
              <Box
                component="dl"
                sx={{
                  my: 2,
                  display: "grid",
                  gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1.25fr)",
                  gap: 1.25,
                  "& dt": { color: "text.secondary", overflowWrap: "anywhere" },
                  "& dd": { m: 0, overflowWrap: "anywhere", whiteSpace: "pre-wrap" },
                }}
              >
                <dt>Tipo</dt><dd>{selectedTransaction.type === "income" ? "Receita" : "Despesa"}</dd>
                <dt>Categoria</dt><dd>{categoryLabel(selectedTransaction.category)}</dd>
                <dt>Método de pagamento</dt><dd>{paymentMethodLabel(selectedTransaction.paymentMethod)}</dd>
                <dt>Data</dt><dd>{formatDate(selectedTransaction.date)}</dd>
                {detailInvoiceDate && (selectedTransaction.invoiceDueDate || detailInvoiceDate !== selectedTransaction.date) && (
                  <><dt>Vencimento da fatura</dt><dd>{formatDate(detailInvoiceDate)}</dd></>
                )}
                {selectedTransaction.installments && selectedTransaction.installments > 1 && (
                  <><dt>Parcela</dt><dd>{selectedTransaction.currentInstallment ?? 1} / {selectedTransaction.installments}</dd></>
                )}
                {(selectedTransaction.isRecurring || selectedTransaction.isVirtual) && (
                  <><dt>Recorrência</dt><dd>{selectedTransaction.frequency === "yearly" ? "Anual" : selectedTransaction.frequency === "monthly" ? "Mensal" : "Recorrentes"}</dd></>
                )}
                {selectedTransaction.isShared && (
                  <><dt>Compartilhada</dt><dd>{selectedTransaction.sharedWith || "Sim"}</dd></>
                )}
                {selectedTransaction.notes && <><dt>Observações</dt><dd>{selectedTransaction.notes}</dd></>}
              </Box>
              <TransactionTags transaction={selectedTransaction} />
              <FormControlLabel
                label="Pago"
                control={<Checkbox
                  checked={selectedTransaction.isPaid === true}
                  disabled={isUpdatingPayment}
                  onChange={(event) => void handleDetailPaymentChange(selectedTransaction, event.target.checked)}
                />}
              />
            </DialogContent>
            <DialogActions sx={{ px: 2, pb: 2, flexWrap: "wrap", gap: 1 }}>
              <NixButton variant="ghost" color="gray" onClick={() => setDetailId(null)}>Fechar</NixButton>
              <NixButton variant="soft" color="red" onClick={() => {
                setDetailId(null);
                onDelete(selectedTransaction);
              }}>Excluir</NixButton>
              <NixButton onClick={() => {
                setDetailId(null);
                onEdit(selectedTransaction);
              }}>Editar</NixButton>
            </DialogActions>
          </>
        )}
      </Dialog>

    </Box>
  ) : (
    /* Desktop Table View */
    <Paper
      elevation={0}
      sx={{
        ...panelSx,
        overflow: "hidden",
      }}
    >
      <TableContainer ref={desktopTableParentRef} sx={{ maxHeight: isDesktopVirtualized ? 552 : undefined }}>
        <Table aria-label="Transações" size="small" stickyHeader={isDesktopVirtualized} sx={{ tableLayout: "fixed", minWidth: 720 }}>
          <TableHead>
            <TableRow>
              <TableCell sx={{ ...headerCellSx, width: onCyclePaymentFilter ? 76 : 48, textAlign: "center" }}>
                {onCyclePaymentFilter ? (
                  <Tooltip title={`Filtro de pagamento: ${paymentFilterLabels[paymentFilter]}`}>
                    <NixButton
                      size="sm"
                      variant={paymentFilter === "all" ? "ghost" : "soft"}
                      onClick={() => { setPage(0); onCyclePaymentFilter(); }}
                      aria-label={`Pago: ${paymentFilterLabels[paymentFilter]}`}
                    >
                      Pago {paymentFilter === "paid" ? <PaidFilterIcon sx={{ fontSize: 13 }} />
                        : paymentFilter === "pending" ? <PendingFilterIcon sx={{ fontSize: 13 }} />
                        : <FilterIcon sx={{ fontSize: 13 }} />}
                    </NixButton>
                  </Tooltip>
                ) : "Pago"}
              </TableCell>
              {renderSortableHeader("date", "Data", 96)}
              {renderSortableHeader("description", "Descrição")}
              {renderSortableHeader("category", "Categoria", 108)}
              {renderSortableHeader("paymentMethod", "Método", 100)}
              {renderSortableHeader("type", "Tipo", 64)}
              {renderSortableHeader("amount", "Valor", 110)}
              <TableCell sx={{ ...headerCellSx, width: 78, textAlign: "center" }}>Ações</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {isDesktopVirtualized ? (
              <>
                {desktopTopSpace > 0 && (
                  <TableRow aria-hidden><TableCell colSpan={8} sx={{ height: desktopTopSpace, p: 0, border: 0 }} /></TableRow>
                )}
                {desktopRows.map(({ index }) => renderDesktopRow(paginatedData[index], index))}
                {desktopBottomSpace > 0 && (
                  <TableRow aria-hidden><TableCell colSpan={8} sx={{ height: desktopBottomSpace, p: 0, border: 0 }} /></TableRow>
                )}
              </>
            ) : paginatedData.length ? (
              paginatedData.map(renderDesktopRow)
            ) : (
              <TableRow>
                <TableCell colSpan={8} sx={{ textAlign: "center", py: 6 }}>
                  <WalletIcon sx={{ fontSize: 48, color: "text.disabled", mb: 2, display: "block", mx: "auto" }} />
                  <Typography color="text.secondary" fontStyle="italic">
                    Nenhuma transação corresponde aos filtros atuais.
                  </Typography>
                </TableCell>
              </TableRow>
            )}
          </TableBody>
          {!isDesktopVirtualized && rows.length > 0 && (
            <TableFooter>
              <TableRow sx={{ bgcolor: isDarkMode ? alpha(theme.palette.background.default, 0.3) : alpha(theme.palette.grey[50], 0.5) }}>
                <TableCell colSpan={6} align="right" sx={{ fontWeight: 600 }}>Total filtrado:</TableCell>
                <TableCell align="right" sx={{ fontFamily: "monospace", fontWeight: 600, color: balance >= 0 ? "success.main" : "error.main" }}>
                  {formatPrivateValue(formatCurrency(balance))}
                </TableCell>
                <TableCell />
              </TableRow>
            </TableFooter>
          )}
        </Table>
      </TableContainer>

      {/* Paginação */}
      {rows.length > 0 && (
        <TablePagination
          component="div"
          count={rows.length}
          page={page}
          onPageChange={(_, newPage) => setPage(newPage)}
          rowsPerPage={rowsPerPage}
          onRowsPerPageChange={(e) => {
            setRowsPerPage(parseInt(e.target.value, 10));
            setPage(0);
          }}
          rowsPerPageOptions={[10, 25, 50, 100]}
          sx={{
            borderTop: `1px solid ${
              isDarkMode ? alpha("#FFFFFF", 0.06) : alpha("#000000", 0.06)
            }`,
          }}
        />
      )}
    </Paper>
  );
}
