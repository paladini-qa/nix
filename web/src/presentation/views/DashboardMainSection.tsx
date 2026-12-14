import React, { Suspense, lazy, useState, useCallback, useId, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import {
  Box,
  Typography,
  useTheme,
  useMediaQuery,
  Skeleton,
  Stack,
  Dialog, DialogTitle, DialogContent, IconButton,
} from "@mui/material";
import { Close } from "@mui/icons-material";
import type { Transaction, TransactionType } from "@/domain/entities";
import TransactionGrid, { sortTransactions, useTransactionGridSort } from "@/presentation/components/ui/TransactionGrid";
import { categoryLabel, paymentMethodLabel } from "@/shared/i18n/labels";
import CategoryBreakdown from "@/presentation/widgets/CategoryBreakdown";
import SummaryCards from "@/presentation/widgets/SummaryCards";
import { AdvancedFiltersButton } from "@/presentation/panels/AdvancedFilters";
import DashboardSkeleton from "@/presentation/components/skeletons/DashboardSkeleton";
import RecentTransactionsWidget from "@/presentation/widgets/RecentTransactionsWidget";
import { useAppStore } from "@/presentation/hooks/useAppStore";
import { useTransactionsQuery } from "@/presentation/hooks/useTransactionsQuery";
import { useFilteredTransactions } from "@/presentation/hooks/useFilteredTransactions";
import { usePrivacy, useSettings } from "@/presentation/contexts";
import MobileDashboardOverview, { MobileDashboardShortcuts } from "@/presentation/widgets/MobileDashboardOverview";
import { VIEW_ROUTES } from "@/presentation/routes";

const AdvancedFilters = lazy(() => import("@/presentation/panels/AdvancedFilters"));
const AnalyticsView = lazy(() => import("./AnalyticsView"));

interface DashboardMainSectionProps {
  userId: string;
  onEdit: (transaction: Transaction) => void;
  onDelete: (transaction: Transaction) => void;
  onTogglePaid: (id: string, isPaid: boolean) => Promise<void>;
}

type ExpenseSelection = { field: "category" | "paymentMethod"; name: string; type: TransactionType };

const DashboardMainSection: React.FC<DashboardMainSectionProps> = ({ userId, onEdit, onDelete, onTogglePaid }) => {
  const theme = useTheme();
  const { t } = useTranslation();
  const isMobile = useMediaQuery(theme.breakpoints.down("md"));
  const { isPrivacyMode } = usePrivacy();
  const { displayName, paymentMethodConfigs } = useSettings();
  const navigate = useNavigate();

  const { 
    filters, 
    showAdvancedFilters,
    setShowAdvancedFilters,
    advancedFilters,
    setFiltersState,
  } = useAppStore();
  const { data, isPending } = useTransactionsQuery(userId);
  const transactions = data ?? [];
  const { filteredTransactions, summary } = useFilteredTransactions(transactions, paymentMethodConfigs);

  const hasAdvancedFiltersActive =
    advancedFilters.startDate !== null ||
    advancedFilters.endDate !== null ||
    advancedFilters.type !== "all" ||
    advancedFilters.categories.length > 0 ||
    advancedFilters.paymentMethods.length > 0;

  const activeFiltersCount =
    (advancedFilters.startDate || advancedFilters.endDate ? 1 : 0) +
    (advancedFilters.type !== "all" ? 1 : 0) +
    advancedFilters.categories.length +
    advancedFilters.paymentMethods.length;

  const handleToggleFilters = useCallback(() => setShowAdvancedFilters(!showAdvancedFilters), [showAdvancedFilters, setShowAdvancedFilters]);
  const [selection, setSelection] = useState<ExpenseSelection | null>(null);
  const detailTitleId = useId();
  const { sortConfig, handleSort } = useTransactionGridSort();
  const detailRows = useMemo(() => selection
    ? sortTransactions(filteredTransactions.filter((tx) => tx.type === selection.type && tx[selection.field] === selection.name), sortConfig)
    : [], [filteredTransactions, selection, sortConfig]);
  const detailBalance = detailRows.reduce((sum, row) => sum + Math.round(row.amount * 100) * (row.type === "income" ? 1 : -1), 0) / 100;
  const openCategory = (name: string, type: TransactionType) => setSelection({ field: "category", name, type });
  const closeDetails = () => setSelection(null);

  const firstName = displayName ? displayName.split(" ")[0] : t("dashboard.title");
  const showAnalysis = !isMobile || !isPrivacyMode;

  return (
    <Box sx={{ maxWidth: { xs: 640, md: "none" }, mx: "auto", px: { xs: 0, md: "28px" }, pt: { xs: 0, md: "24px" }, pb: { xs: 0, md: "60px" } }}>
      {isMobile && (data ? (
        <MobileDashboardOverview
          transactions={transactions}
          summary={summary}
          paymentMethodConfigs={paymentMethodConfigs}
          selectedMonth={filters.month}
          selectedYear={filters.year}
          hasDateRange={!!(advancedFilters.startDate || advancedFilters.endDate)}
          isPrivate={isPrivacyMode}
          onOpenTransactions={() => navigate(VIEW_ROUTES.transactions)}
        />
      ) : (
        <Stack spacing={1.5} aria-busy={isPending}>
          {isPending && <Skeleton variant="rounded" height={144} sx={{ borderRadius: "20px" }} />}
          <MobileDashboardShortcuts />
          {isPending && <Skeleton variant="rounded" height={96} sx={{ borderRadius: "20px" }} />}
        </Stack>
      ))}

      {/* Page head — desktop only */}
      {!isMobile && (
        <Box sx={{ mb: "22px" }}>
          <Typography sx={{ fontSize: 26, fontWeight: 700, letterSpacing: "-0.02em", lineHeight: 1.2 }}>
            {t("dashboard.welcomeWithName", { name: firstName })}
          </Typography>
          <Typography sx={{ color: "text.secondary", fontSize: 13.5, mt: "4px" }}>
            {t("dashboard.subtitle")}
          </Typography>
        </Box>
      )}

      {/* Advanced filters button row — mobile only */}
      {isMobile && (
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            gap: "10px",
            mb: "22px",
            flexWrap: "wrap",
            justifyContent: "flex-start",
            width: "100%",
          }}
        >
          <AdvancedFiltersButton
            hasActiveFilters={hasAdvancedFiltersActive}
            activeFiltersCount={activeFiltersCount}
            showFilters={showAdvancedFilters}
            onToggleFilters={handleToggleFilters}
            fullWidth={true}
          />
        </Box>
      )}

      {/* Summary cards — desktop only */}
      {!isMobile && (
        <Box sx={{ mb: "22px" }}>
          <SummaryCards
            summary={summary}
            transactions={transactions}
            selectedMonth={filters.month}
            selectedYear={filters.year}
          />
        </Box>
      )}

      {/* Advanced filters selection drawer — mobile only */}
      {isMobile && (
        <Suspense fallback={null}>
          <AdvancedFilters
            transactions={transactions}
            filters={advancedFilters}
            onFiltersChange={setFiltersState}
            showFilters={showAdvancedFilters}
            onToggleFilters={handleToggleFilters}
          />
        </Suspense>
      )}

      {showAnalysis && <>
        {/* Dash grid: recent transactions (left) + expenses by category (right) */}
        <Box
          sx={{
            mt: "24px",
            display: "grid",
            gridTemplateColumns: { xs: "minmax(0, 1fr)", lg: "minmax(0, 1.4fr) minmax(0, 1fr)" },
            gap: "18px",
            alignItems: "start",
          }}
        >
          <RecentTransactionsWidget transactions={filteredTransactions} />
          <Stack spacing={2}>
            <CategoryBreakdown transactions={filteredTransactions} groupBy="paymentMethod"
              onSelect={(name) => setSelection({ field: "paymentMethod", name, type: "expense" })} />
            <CategoryBreakdown transactions={filteredTransactions} groupBy="category"
              onSelect={(name) => openCategory(name, "expense")} />
          </Stack>
        </Box>

        {/* Analytics section */}
        <Box sx={{ mt: "24px" }}>
          <Suspense fallback={<DashboardSkeleton />}>
            <AnalyticsView
              transactions={filteredTransactions}
              allTransactions={transactions}
              paymentMethodConfigs={paymentMethodConfigs}
              advancedFilters={advancedFilters}
              onCategoryClick={openCategory}
            />
          </Suspense>
        </Box>
      </>}
      <Dialog open={selection !== null} onClose={closeDetails} fullWidth fullScreen={isMobile} maxWidth="lg" aria-labelledby={detailTitleId}>
        {selection && <>
          <DialogTitle id={detailTitleId} sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 1 }}>
            {selection.field === "category" ? categoryLabel(selection.name) : paymentMethodLabel(selection.name)}
            <IconButton aria-label="Fechar transações" onClick={closeDetails}><Close /></IconButton>
          </DialogTitle>
          <DialogContent dividers sx={{ px: { xs: 1, md: 3 } }}>
            <TransactionGrid rows={detailRows} periodTransactions={detailRows} balance={detailBalance}
              paymentMethodConfigs={paymentMethodConfigs} sortConfig={sortConfig} onSort={handleSort}
              onTogglePaid={onTogglePaid}
              onEdit={(tx) => { closeDetails(); onEdit(tx); }}
              onDelete={(tx) => { closeDetails(); onDelete(tx); }}
            />
          </DialogContent>
        </>}
      </Dialog>
    </Box>
  );
};

export default DashboardMainSection;
