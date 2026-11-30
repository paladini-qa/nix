import { categoryLabel, paymentMethodLabel } from "@/shared/i18n/labels";
import React, { useMemo, useState } from "react";
import {
  Box, Button, FormControl, Grid, IconButton, InputLabel, MenuItem, Paper,
  Select, Typography, alpha, useTheme,
} from "@mui/material";
import {
  ArrowBack as ArrowBackIcon, CheckCircle as CheckCircleIcon, Warning as WarningIcon,
} from "@mui/icons-material";
import type { PaymentMethodConfig, Transaction } from "@/domain/entities";
import { getEffectiveReportDate } from "@/domain/usecases/transactionUtils";
import { generateRecurringTransactions } from "@/domain/usecases/recurringUtils";
import { MONTHS } from "@/shared/constants";
import { formatCurrency } from "@/shared/utils/formatters";
import { useSettings } from "@/presentation/contexts";
import SearchBar from "@/presentation/components/ui/SearchBar";
import PaymentMethodIcon from "@/presentation/components/ui/PaymentMethodIcon";
import TransactionGrid, { sortTransactions, useTransactionGridSort } from "@/presentation/components/ui/TransactionGrid";

interface PaymentMethodDetailViewProps {
  paymentMethod: string;
  transactions: Transaction[];
  paymentMethodConfigs: PaymentMethodConfig[];
  selectedMonth: number;
  selectedYear: number;
  onBack: () => void;
  onPayAll: (ids: string[]) => Promise<void>;
  onTogglePaid: (id: string, isPaid: boolean) => void | Promise<void>;
  onEdit: (transaction: Transaction) => void;
  onDelete: (transaction: Transaction) => void;
}

const PaymentMethodDetailView: React.FC<PaymentMethodDetailViewProps> = ({
  paymentMethod,
  transactions,
  paymentMethodConfigs,
  selectedMonth,
  selectedYear,
  onBack,
  onPayAll,
  onTogglePaid,
  onEdit,
  onDelete,
}) => {
  const theme = useTheme();
  const isDarkMode = theme.palette.mode === "dark";
  const { getPaymentMethodColor } = useSettings();
  const colors = getPaymentMethodColor(paymentMethod);
  const methodConfig = paymentMethodConfigs.find((config) => config.name === paymentMethod);

  const [searchTerm, setSearchTerm] = useState("");
  const [filterCategory, setFilterCategory] = useState("all");
  const [filterPaid, setFilterPaid] = useState<"all" | "paid" | "unpaid">("all");
  const { sortConfig, handleSort } = useTransactionGridSort();

  const methodExpenses = useMemo(
    () => transactions.filter((transaction) => transaction.paymentMethod === paymentMethod && transaction.type === "expense"),
    [transactions, paymentMethod],
  );
  const availableCategories = useMemo(
    () => [...new Set(methodExpenses.map((transaction) => transaction.category))].sort(),
    [methodExpenses],
  );
  const periodTransactions = useMemo(() => {
    const recorded = methodExpenses.filter((transaction) => {
      const [year, month] = getEffectiveReportDate(transaction, paymentMethodConfigs).split("-");
      if (Number(year) !== selectedYear || Number(month) !== selectedMonth + 1) return false;
      return !(transaction.isRecurring && !transaction.isVirtual && transaction.excludedDates?.includes(transaction.date));
    });
    const projected = generateRecurringTransactions(
      transactions,
      { month: selectedMonth, year: selectedYear },
      paymentMethodConfigs,
    ).filter((transaction) => transaction.paymentMethod === paymentMethod && transaction.type === "expense");
    return [...recorded, ...projected];
  }, [methodExpenses, transactions, paymentMethodConfigs, selectedYear, selectedMonth, paymentMethod]);

  const filteredTransactions = useMemo(() => {
    const query = searchTerm.toLowerCase();
    const matches = periodTransactions.filter((transaction) => {
      const matchesSearch =
        transaction.description.toLowerCase().includes(query) || transaction.category.toLowerCase().includes(query);
      const matchesCategory = filterCategory === "all" || transaction.category === filterCategory;
      const matchesPaid = filterPaid === "all" || (filterPaid === "paid" ? transaction.isPaid : !transaction.isPaid);
      return matchesSearch && matchesCategory && matchesPaid;
    });
    return sortTransactions(matches, sortConfig);
  }, [periodTransactions, searchTerm, filterCategory, filterPaid, sortConfig]);

  const invoiceTotal = periodTransactions.reduce((sum, transaction) => sum + (transaction.amount || 0), 0);
  const unpaidTransactions = filteredTransactions.filter((transaction) => !transaction.isPaid);
  const unpaidCount = unpaidTransactions.length;
  const unpaidExpenseAmount = unpaidTransactions.reduce((sum, transaction) => sum + (transaction.amount || 0), 0);
  const totalExpense = filteredTransactions.reduce((sum, transaction) => sum + (transaction.amount || 0), 0);
  const balance = -totalExpense;

  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 3, px: { xs: 0, md: "28px" }, pt: { xs: 0, md: "24px" }, pb: { xs: 0, md: "60px" } }}>
      {/* Header */}
      <Box sx={{ display: "flex", alignItems: "center", gap: 2 }}>
          <IconButton aria-label="Voltar aos métodos de pagamento" onClick={onBack} sx={{ bgcolor: "action.hover" }}>
            <ArrowBackIcon />
          </IconButton>
          <Box>
            <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
              <PaymentMethodIcon
                imageUrl={methodConfig?.imageUrl}
                colors={colors}
                type={methodConfig?.type}
                size={44}
                borderRadius="14px"
                iconSize={22}
              />
              <Typography variant="h5" fontWeight="bold">
                {paymentMethodLabel(paymentMethod)}
              </Typography>
            </Box>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
              Transações de {MONTHS[selectedMonth]} {selectedYear}
            </Typography>
          </Box>
      </Box>

      {/* Pay All Banner */}
      {unpaidCount > 0 && (
        <Paper
          sx={{
            p: 2,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: 2,
            background: isDarkMode
              ? `linear-gradient(135deg, ${alpha("#f59e0b", 0.15)} 0%, ${alpha(
                  "#f59e0b",
                  0.05
                )} 100%)`
              : `linear-gradient(135deg, ${alpha("#f59e0b", 0.1)} 0%, ${alpha(
                  "#f59e0b",
                  0.02
                )} 100%)`,
            border: `1px solid ${alpha("#f59e0b", 0.3)}`,
          }}
        >
          <Box sx={{ display: "flex", alignItems: "center", gap: 2 }}>
            <Box
              sx={{
                p: 1,
                borderRadius: "20px",
                bgcolor: alpha("#f59e0b", 0.15),
              }}
            >
              <WarningIcon sx={{ color: "#f59e0b" }} />
            </Box>
            <Box>
              <Typography variant="subtitle1" fontWeight={600}>
                Fatura: {formatCurrency(invoiceTotal)}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                {unpaidCount === 1
                  ? "1 transação pendente"
                  : `${unpaidCount} transações pendentes`}{" "}
                ·{" "}
                <strong style={{ color: "#f59e0b" }}>
                  {formatCurrency(unpaidExpenseAmount)}
                </strong>{" "}
                a pagar
              </Typography>
            </Box>
          </Box>
          <Button
            variant="contained"
            startIcon={<CheckCircleIcon />}
            onClick={() => void onPayAll(unpaidTransactions.map((transaction) => transaction.id))}
            sx={{
              textTransform: "none",
              borderRadius: "20px",
              px: 3,
              background: `linear-gradient(135deg, ${colors.primary}, ${colors.secondary})`,
              "&:hover": {
                background: `linear-gradient(135deg, ${colors.secondary}, ${colors.primary})`,
              },
            }}
          >
            Pagar fatura completa
          </Button>
        </Paper>
      )}

      {/* All Paid Banner */}
      {unpaidCount === 0 && invoiceTotal > 0 && (
        <Paper
          sx={{
            p: 2,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: 2,
            background: isDarkMode
              ? `linear-gradient(135deg, ${alpha("#10b981", 0.15)} 0%, ${alpha(
                  "#10b981",
                  0.05
                )} 100%)`
              : `linear-gradient(135deg, ${alpha("#10b981", 0.1)} 0%, ${alpha(
                  "#10b981",
                  0.02
                )} 100%)`,
            border: `1px solid ${alpha("#10b981", 0.3)}`,
          }}
        >
          <Box sx={{ display: "flex", alignItems: "center", gap: 2 }}>
            <Box
              sx={{
                p: 1,
                borderRadius: "20px",
                bgcolor: alpha("#10b981", 0.15),
              }}
            >
              <CheckCircleIcon sx={{ color: "#10b981" }} />
            </Box>
            <Box>
              <Typography variant="subtitle1" fontWeight={600} color="#10b981">
                Fatura paga · {formatCurrency(invoiceTotal)}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Todas as transações deste mês estão pagas!
              </Typography>
            </Box>
          </Box>
        </Paper>
      )}

      {/* Summary Cards */}
      <Grid container spacing={2}>
        <Grid size={{ xs: 12, sm: 4 }}>
          <Paper
            sx={{
              p: 2,
              bgcolor:
                balance >= 0 ? alpha("#10b981", 0.08) : alpha("#ef4444", 0.08),
              border: `1px solid ${
                balance >= 0 ? alpha("#10b981", 0.2) : alpha("#ef4444", 0.2)
              }`,
            }}
          >
            <Typography
              variant="overline"
              color={balance >= 0 ? "#10b981" : "#ef4444"}
            >
              Saldo atual
            </Typography>
            <Typography
              variant="h5"
              fontWeight="bold"
              color={balance >= 0 ? "#10b981" : "#ef4444"}
            >
              {formatCurrency(balance)}
            </Typography>
          </Paper>
        </Grid>
        <Grid size={{ xs: 12, sm: 4 }}>
          <Paper
            sx={{
              p: 2,
              bgcolor: alpha("#ef4444", 0.08),
              border: `1px solid ${alpha("#ef4444", 0.2)}`,
            }}
          >
            <Typography variant="overline" color="#ef4444">
              Despesas
            </Typography>
            <Typography variant="h5" fontWeight="bold" color="#ef4444">
              {formatCurrency(totalExpense)}
            </Typography>
          </Paper>
        </Grid>
      </Grid>

      {/* Filters */}
      <Paper
        sx={{
          p: 2,
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          gap: 2,
        }}
      >
        <SearchBar
          value={searchTerm}
          onChange={setSearchTerm}
          placeholder="Buscar..."
          minWidth={150}
        />

        <FormControl size="small" sx={{ minWidth: 120 }}>
          <InputLabel>Categoria</InputLabel>
          <Select
            value={filterCategory}
            label="Categoria"
            onChange={(e) =>
              setFilterCategory(e.target.value)
            }
          >
            <MenuItem value="all">Todos</MenuItem>
            {availableCategories.map((cat) => (
              <MenuItem key={cat} value={cat}>
                {categoryLabel(cat)}
              </MenuItem>
            ))}
          </Select>
        </FormControl>

        <FormControl size="small" sx={{ minWidth: 100 }}>
          <InputLabel>Status</InputLabel>
          <Select
            value={filterPaid}
            label="Status"
            onChange={(e) =>
              setFilterPaid(e.target.value as "all" | "paid" | "unpaid")
            }
          >
            <MenuItem value="all">Todos</MenuItem>
            <MenuItem value="paid">Pago</MenuItem>
            <MenuItem value="unpaid">Não pago</MenuItem>
          </Select>
        </FormControl>
      </Paper>

      <TransactionGrid
        rows={filteredTransactions}
        periodTransactions={periodTransactions}
        paymentMethodConfigs={paymentMethodConfigs}
        balance={balance}
        sortConfig={sortConfig}
        onSort={handleSort}
        onEdit={onEdit}
        onDelete={onDelete}
        onTogglePaid={onTogglePaid}
      />
    </Box>
  );
};

export default PaymentMethodDetailView;
