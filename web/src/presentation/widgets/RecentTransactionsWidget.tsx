import { paymentMethodLabel } from "@/shared/i18n/labels";
import React from "react";
import {
  Box,
  Typography,
  useTheme,
  useMediaQuery,
  alpha,
  Button,
} from "@mui/material";
import { ArrowForward as ArrowForwardIcon } from "@mui/icons-material";
import { Transaction } from "@/domain/entities";
import { usePrivacyMode } from "@/presentation/hooks";
import { useSettings } from "@/presentation/contexts";
import { panelSx, sectionTitleSx } from "@/shared/theme/surfaces";
import PaymentMethodIcon from "@/presentation/components/ui/PaymentMethodIcon";

interface RecentTransactionsWidgetProps {
  transactions: Transaction[];
  onViewAll?: () => void;
}

const formatCurrency = (value: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value);

const formatDate = (dateStr: string) => {
  const [, month, day] = dateStr.split("-");
  return `${day}/${month}`;
};

const RecentTransactionsWidget: React.FC<RecentTransactionsWidgetProps> = ({
  transactions,
  onViewAll,
}) => {
  const theme = useTheme();
  const isSideBySide = useMediaQuery(theme.breakpoints.up("lg"));
  const isDark = theme.palette.mode === "dark";
  const { privacyStyles } = usePrivacyMode();
  const { getPaymentMethodConfig, getPaymentMethodColor, getCategoryColor } = useSettings();

  const recentTransactions = [...transactions]
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, isSideBySide ? 12 : 6);

  if (recentTransactions.length === 0) return null;

  return (
    <Box component="section" aria-label="Lançamentos recentes" sx={{ ...panelSx, display: "flex", flexDirection: "column", overflow: "hidden" }}>
      <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", px: 2, py: 1.5, borderBottom: 1, borderColor: "divider" }}>
        <Typography component="h2" sx={sectionTitleSx}>Lançamentos recentes</Typography>
        {onViewAll && (
          <Button size="small" endIcon={<ArrowForwardIcon sx={{ fontSize: 13 }} />} onClick={onViewAll}>
            Ver todos
          </Button>
        )}
      </Box>

      <Box sx={{ flex: 1, contain: { lg: "size" }, overflowY: { lg: "auto" } }}>
        <Box component="table" sx={{ width: "100%", borderCollapse: "collapse", fontSize: "13.5px" }}>
          <Box component="tbody">
            {recentTransactions.map((tx, index) => {
              const isIncome = tx.type === "income";
              const methodConfig = getPaymentMethodConfig(tx.paymentMethod);
              const methodColors = getPaymentMethodColor(tx.paymentMethod);
              const catColors = getCategoryColor(tx.type, tx.category);

              return (
                <Box
                  component="tr"
                  key={tx.id}
                  sx={{
                    borderBottom: index < recentTransactions.length - 1 ? 1 : 0,
                    borderColor: "divider",
                    "&:hover": { background: isDark ? alpha("#ffffff", 0.03) : alpha("#000000", 0.02) },
                    transition: "background 0.12s",
                    cursor: "default",
                  }}
                >
                  {/* Ícone da categoria / meio de pagamento */}
                  <Box component="td" sx={{ width: 40, pl: "14px", py: "12px", verticalAlign: "middle" }}>
                    <Box
                      sx={{
                        width: 36,
                        height: 36,
                        borderRadius: "12px",
                        background: alpha(catColors.primary, isDark ? 0.18 : 0.12),
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        flexShrink: 0,
                      }}
                    >
                      <PaymentMethodIcon
                        imageUrl={methodConfig?.imageUrl}
                        colors={methodColors}
                        type={methodConfig?.type}
                        size={24}
                        borderRadius="8px"
                        iconSize={14}
                      />
                    </Box>
                  </Box>

                  {/* Descrição e meta */}
                  <Box component="td" sx={{ py: "12px", px: "14px", verticalAlign: "middle" }}>
                    <Typography
                      sx={{
                        fontSize: "13.5px",
                        fontWeight: 600,
                        color: "text.primary",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                        maxWidth: "220px",
                      }}
                    >
                      {tx.description}
                    </Typography>
                    <Typography
                      sx={{ fontSize: 12, color: "text.secondary", mt: "1px" }}
                    >
                      {formatDate(tx.date)} · {paymentMethodLabel(tx.paymentMethod)}
                    </Typography>
                  </Box>

                  {/* Valor */}
                  <Box component="td" sx={{ pr: "18px", py: "12px", textAlign: "right", verticalAlign: "middle", whiteSpace: "nowrap" }}>
                    <Typography
                      sx={{
                        fontSize: "13.5px",
                        fontWeight: 700,
                        fontVariantNumeric: "tabular-nums",
                        color: isIncome ? (isDark ? "success.main" : "success.dark") : "text.primary",
                        ...privacyStyles,
                      }}
                    >
                      {isIncome ? "+" : "−"}{formatCurrency(tx.amount)}
                    </Typography>
                  </Box>
                </Box>
              );
            })}
          </Box>
        </Box>
      </Box>
    </Box>
  );
};

export default RecentTransactionsWidget;
