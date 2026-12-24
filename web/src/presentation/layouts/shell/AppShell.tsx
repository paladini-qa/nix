import React, { Suspense, lazy, useCallback, useLayoutEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useLocation, useNavigate } from "react-router-dom";
import { Alert, Box, useMediaQuery, useTheme } from "@mui/material";
import { calculateInvoiceDueDate, getInstallmentAmounts } from "@/domain/usecases/transactionUtils";
import type { Transaction } from "@/domain/entities";
import { useAppStore } from "@/presentation/hooks/useAppStore";
import { useTransactionsQuery } from "@/presentation/hooks/useTransactionsQuery";
import { pluggyKey } from "@/presentation/hooks/usePluggyImports";
import { useWalletSync } from "@/presentation/hooks/useWalletSync";
import { useSettings, useNotification } from "@/presentation/contexts";
import { ROUTE_VIEWS, VIEW_ROUTES } from "@/presentation/routes";
import { AppCurrentView } from "@/shared/types/appView";
import Sidebar from "@/presentation/layouts/shell/Sidebar";
import Topbar from "@/presentation/layouts/shell/Topbar";
import AppViewSwitcher from "@/presentation/layouts/shell/AppViewSwitcher";
import ProfileModal from "@/presentation/layouts/shell/ProfileModal";
import GlobalSearch from "@/presentation/panels/GlobalSearch";
import { MobileHeader, MobileNavigation } from "@/presentation/layouts/mobile";
import { useMobileVisualViewport } from "@/presentation/layouts/mobile/useMobileVisualViewport";
import TransactionForm from "@/presentation/forms/TransactionForm";
import TransactionOptionsPanel from "@/presentation/panels/TransactionOptionsPanel";
import SharedOptionsDialog from "@/presentation/components/ui/SharedOptionsDialog";
import RecurringEditForm from "@/presentation/forms/RecurringEditForm";
import PullToRefreshIndicator from "@/presentation/components/banners/PullToRefreshIndicator";
import OfflineBanner from "@/presentation/components/banners/OfflineBanner";
import WalletDraftBanner from "@/presentation/components/banners/WalletDraftBanner";
import { usePullToRefresh } from "@/presentation/hooks";
import { useNetworkStatus } from "@/presentation/hooks/useNetworkStatus";
import { WalletTransaction } from "@/presentation/hooks/useWalletSync";
import dayjs from "dayjs";
import { motion } from "framer-motion";
import NixButton from "@/presentation/components/radix/Button";

import { Session } from "@supabase/supabase-js";
import { supabase } from "@/infrastructure/database/supabaseClient";

const AdvancedFilters = lazy(() => import("@/presentation/panels/AdvancedFilters"));

interface AppShellProps {
  session: Session;
}

const AppShell: React.FC<AppShellProps> = ({ session }) => {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("md"));
  const mobileMainRef = useRef<HTMLElement>(null);
  useMobileVisualViewport(isMobile);
  const { showSuccess, showError, showWarning } = useNotification();
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const {
    isFormOpen,
    setIsFormOpen,
    isSearchOpen,
    setIsSearchOpen,
    editingTransaction,
    setEditingTransaction,
    isProfileModalOpen,
    setIsProfileModalOpen,
    showAdvancedFilters,
    setShowAdvancedFilters,
    advancedFilters,
    setFiltersState,
  } = useAppStore();

  // Rascunho capturado do Google Wallet — exibido no WalletDraftBanner
  const [walletDraft, setWalletDraft] = React.useState<WalletTransaction | null>(null);
  // initialContext que pré-preenche o TransactionForm quando aberto via wallet
  const [walletInitialContext, setWalletInitialContext] = React.useState<{
    description?: string;
    amount?: string;
    type?: "expense";
  } | null>(null);

  const {
    categories,
    paymentMethods,
    getPaymentMethodPaymentDay,
    getPaymentMethodConfig,
    displayName,
  } = useSettings();

  const handleNavigate = useCallback((view: AppCurrentView) => {
    navigate(VIEW_ROUTES[view] || VIEW_ROUTES.transactions);
  }, [navigate]);

  const handleOpenNewTransaction = () => {
    setEditingTransaction(null);
    setIsFormOpen(true);
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
  };

  const {
    data: transactions = [],
    isError,
    isFetching,
    refetch,
    addTransaction,
    bulkAddTransactions,
    updateTransaction
  } = useTransactionsQuery(session.user.id);

  const handleSave = async (txData: Omit<Transaction, "id" | "createdAt">, editId?: string) => {
    if (editId) {
      await updateTransaction({ id: editId, ...txData });
      showSuccess("Transação atualizada com sucesso!");
    } else if (txData.installments && txData.installments > 1) {
      const totalInstallments = txData.installments;
      const amounts = getInstallmentAmounts(txData.amount, totalInstallments);
      const installmentGroupId = crypto.randomUUID();

      const pmConfig = getPaymentMethodConfig(txData.paymentMethod);
      const isCardMethod =
        pmConfig?.type === "card" && !!pmConfig.closingDay && !!pmConfig.paymentDay;
      const baseDate = isCardMethod
        ? txData.date
        : (txData.invoiceDueDate ?? txData.date);

      const installmentPayloads: Partial<Transaction>[] = [];
      for (let i = 0; i < totalInstallments; i++) {
        const amount = amounts[i];
        const installmentDate = dayjs(baseDate).add(i, "month").format("YYYY-MM-DD");

        let invoiceDueDate: string | undefined;
        if (isCardMethod && pmConfig) {
          invoiceDueDate = calculateInvoiceDueDate(installmentDate, pmConfig) ?? undefined;
        } else if (txData.invoiceDueDate) {
          invoiceDueDate = dayjs(baseDate).add(i, "month").format("YYYY-MM-DD");
        }

        installmentPayloads.push({
          description: txData.description,
          amount,
          type: txData.type,
          category: txData.category,
          paymentMethod: txData.paymentMethod,
          date: installmentDate,
          invoiceDueDate,
          isRecurring: false,
          installments: totalInstallments,
          currentInstallment: i + 1,
          isPaid: false,
          isShared: txData.isShared,
          sharedWith: txData.sharedWith,
          iOwe: txData.iOwe,
          notes: txData.notes,
          installmentGroupId,
        });
      }

      const createdInstallments = await bulkAddTransactions(installmentPayloads);

      // Create income reimbursement transactions for split expenses (iOwe=false)
      if (
        txData.isShared &&
        txData.sharedWith &&
        txData.type === "expense" &&
        !txData.iOwe
      ) {
        const incomePayloads: Partial<Transaction>[] = createdInstallments.map((inst) => ({
          description: `${inst.description} - ${txData.sharedWith}`,
          amount: Math.round((inst.amount / 2) * 100) / 100,
          type: "income" as const,
          category: "Other",
          paymentMethod: inst.paymentMethod,
          date: inst.date,
          isRecurring: false,
          isPaid: false,
          installments: totalInstallments,
          currentInstallment: inst.currentInstallment,
          relatedTransactionId: inst.id,
        }));
        await bulkAddTransactions(incomePayloads);
      }

      showSuccess("Transação criada com sucesso!");
    } else {
      await addTransaction(txData);
      showSuccess("Transação salva com sucesso!");
    }
  };

  const normalizedPath = location.pathname.replace(/\/$/, "") || "/";
  const currentView: AppCurrentView = (ROUTE_VIEWS[normalizedPath] as AppCurrentView) ?? "dashboard";

  useLayoutEffect(() => {
    if (mobileMainRef.current) mobileMainRef.current.scrollTop = 0;
  }, [normalizedPath]);

  React.useEffect(() => {
    if (!Object.hasOwn(ROUTE_VIEWS, normalizedPath)) {
      navigate(VIEW_ROUTES.dashboard, { replace: true });
    }
  }, [normalizedPath, navigate]);

  // Google Wallet Sync — mostra o WalletDraftBanner em vez de abrir o form diretamente
  const handleWalletTransaction = useCallback((data: WalletTransaction) => {
    setWalletDraft(data);
  }, []);

  const handleWalletConfirm = useCallback((draft: WalletTransaction) => {
    setWalletDraft(null);
    setWalletInitialContext({
      description: draft.merchant,
      amount: draft.amount.toString(),
      type: "expense",
    });
    setEditingTransaction(null);
    setIsFormOpen(true);
  }, [setEditingTransaction, setIsFormOpen]);

  const handleWalletDismiss = useCallback(() => {
    setWalletDraft(null);
    setWalletInitialContext(null);
  }, []);

  useWalletSync(handleWalletTransaction);

  const { isOnline, pendingCount } = useNetworkStatus(session.user.id);
  const [isReloadingData, setIsReloadingData] = React.useState(false);

  const { isRefreshing, isPulling, y, onPanStart, onPan, onPanEnd, indicatorOpacity, indicatorScale, indicatorRotation } = usePullToRefresh({
    enabled: !isFormOpen && !isReloadingData,
    onRefresh: async () => {
      if (currentView === "pendingTransactions") {
        await queryClient.invalidateQueries({ queryKey: pluggyKey(session.user.id) });
      } else {
        await refetch();
      }
    },
  });

  const handleRefreshData = async () => {
    if (isReloadingData || isRefreshing) return;
    if (!isOnline) {
      showWarning("Conecte-se à internet para recarregar os dados.");
      return;
    }

    setIsReloadingData(true);
    try {
      const options = { cancelRefetch: false, throwOnError: true };
      const results = await Promise.allSettled([
        refetch(options),
        queryClient.invalidateQueries({
          queryKey: [...pluggyKey(session.user.id), "imports"],
        }, options),
      ]);

      if (results.some((result) => result.status === "rejected")) {
        showError("Não foi possível recarregar todos os dados. Tente novamente.");
      } else {
        showSuccess("Dados atualizados.");
      }
    } finally {
      setIsReloadingData(false);
    }
  };

  const transactionLoadError = isError && (
    <Alert severity="error" sx={{ mx: { xs: 0, md: 3.5 }, mt: 2 }}
      action={<NixButton size="sm" variant="soft" loading={isFetching} onClick={() => void refetch()}>Tentar novamente</NixButton>}
    >
      Falha ao carregar as transações. Os valores exibidos podem estar incompletos ou desatualizados.
    </Alert>
  );

  return (
    <Box sx={{ display: "flex", minHeight: isMobile ? 0 : "100vh", bgcolor: "background.default" }}>
      {!isMobile && (
        <Sidebar
          currentView={currentView}
          onNavigate={handleNavigate}
          onLogout={handleLogout}
          displayName={displayName}
          userEmail={session.user.email || ""}
          onOpenProfile={() => setIsProfileModalOpen(true)}
        />
      )}

      {/* Desktop: flex-col wrapper so Topbar sits above content */}
      {!isMobile && (
        <Box sx={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0, overflow: "hidden" }}>
          <Topbar
            currentView={currentView}
            onOpenSearch={() => setIsSearchOpen(true)}
            onOpenNewTransaction={handleOpenNewTransaction}
            onRefresh={() => void handleRefreshData()}
            refreshing={isReloadingData}
          />
          <Box
            component="main"
            sx={{
              flexGrow: 1,
              overflowX: "hidden",
              overflowY: isFormOpen || currentView === "nixai" ? "hidden" : "auto",
              display: currentView === "nixai" ? "flex" : "block",
              flexDirection: "column",
              height: currentView === "nixai" ? "calc(100vh - 60px)" : "auto",
            }}
          >
            {!isMobile && (
              <Box sx={{ px: "28px", pt: "24px" }}>
                <Suspense fallback={null}>
                  <AdvancedFilters
                    transactions={transactions}
                    filters={advancedFilters}
                    onFiltersChange={setFiltersState}
                    showFilters={showAdvancedFilters}
                    onToggleFilters={() => setShowAdvancedFilters(!showAdvancedFilters)}
                  />
                </Suspense>
              </Box>
            )}
            {transactionLoadError}
            <Suspense fallback={null}>
              <AppViewSwitcher currentView={currentView} session={session} />
            </Suspense>
          </Box>
        </Box>
      )}

      {isMobile && (
        <Box className="nix-mobile-shell" sx={{
          display: "flex", flexDirection: "column", width: "100%", minWidth: 0,
          height: "var(--nix-mobile-viewport-height, 100vh)",
          "@supports (height: 100dvh)": { height: "var(--nix-mobile-viewport-height, 100dvh)" },
        }}>
          <MobileHeader
            isDashboard={currentView === "dashboard"}
            onOpenProfile={() => setIsProfileModalOpen(true)}
            onOpenSearch={() => setIsSearchOpen(true)}
            onRefresh={() => void handleRefreshData()}
            refreshing={isReloadingData || isRefreshing}
          />
          <OfflineBanner isOnline={isOnline} pendingCount={pendingCount} />
          <Box
            component="main"
            ref={mobileMainRef}
            data-pull-to-refresh-container
            sx={{
              flex: "1 1 0", minHeight: 0, minWidth: 0, width: "100%",
              overflowX: "hidden",
              overflowY: isFormOpen || currentView === "nixai" ? "hidden" : "auto",
              overscrollBehaviorY: "contain",
              scrollPaddingBlock: "12px",
              pb: currentView === "nixai" ? 0 : 2,
              pt: currentView === "nixai" ? 0 : 1.5,
            }}
          >
            <Box className="nix-mobile-content" sx={{ height: currentView === "nixai" ? "100%" : undefined }}>
              <motion.div onPanStart={onPanStart} onPan={onPan} onPanEnd={onPanEnd} style={{ touchAction: "pan-y pinch-zoom" }}>
                <PullToRefreshIndicator
                  isRefreshing={isRefreshing}
                  isPulling={isPulling}
                  y={y}
                  opacity={indicatorOpacity}
                  scale={indicatorScale}
                  rotation={indicatorRotation}
                />
                {transactionLoadError}
                <Suspense fallback={null}>
                  <AppViewSwitcher currentView={currentView} session={session} />
                </Suspense>
              </motion.div>
            </Box>
          </Box>
          <Box className="nix-mobile-dock">
            <WalletDraftBanner
              draft={walletDraft}
              onConfirm={handleWalletConfirm}
              onDismiss={handleWalletDismiss}
            />
            <MobileNavigation
              currentView={currentView}
              onNavigate={handleNavigate}
              onOpenProfile={() => setIsProfileModalOpen(true)}
              onOpenNewTransaction={handleOpenNewTransaction}
            />
          </Box>
        </Box>
      )}

      {/* Modals & Dialogs */}
      <TransactionForm
        isOpen={isFormOpen}
        onClose={() => {
          setIsFormOpen(false);
          setEditingTransaction(null);
          setWalletInitialContext(null);
        }}
        onSave={handleSave}
        categories={categories}
        paymentMethods={paymentMethods}
        editTransaction={editingTransaction}
        initialContext={walletInitialContext}
        transactions={transactions}
        getPaymentMethodPaymentDay={getPaymentMethodPaymentDay}
        getPaymentMethodConfig={getPaymentMethodConfig}
      />
      
      <ProfileModal 
        open={isProfileModalOpen} 
        onClose={() => setIsProfileModalOpen(false)}
        onLogout={isMobile ? handleLogout : undefined}
      />

      {isSearchOpen && (
        <GlobalSearch
          open={isSearchOpen}
          onClose={() => setIsSearchOpen(false)}
          transactions={transactions}
          onNavigate={handleNavigate}
          onSelectTransaction={(tx) => {
            setEditingTransaction(tx);
            setIsFormOpen(true);
            setIsSearchOpen(false);
          }}
        />
      )}
    </Box>
  );
};

export default AppShell;
