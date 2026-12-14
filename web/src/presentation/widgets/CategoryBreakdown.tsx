import { useId, useMemo } from "react";
import { Box, ButtonBase, Paper, Stack, Typography } from "@mui/material";
import { ChevronRight } from "@mui/icons-material";
import type { Transaction } from "@/domain/entities";
import { usePrivacy, useSettings } from "@/presentation/contexts";
import { categoryLabel, paymentMethodLabel } from "@/shared/i18n/labels";
import PaymentMethodIcon from "@/presentation/components/ui/PaymentMethodIcon";
import { panelSx, sectionTitleSx } from "@/shared/theme/surfaces";
import { formatCurrency } from "@/shared/utils/formatters";

interface CategoryBreakdownProps {
  transactions: Transaction[];
  groupBy: "category" | "paymentMethod";
  onSelect: (value: string) => void;
}

export default function CategoryBreakdown({ transactions, groupBy, onSelect }: CategoryBreakdownProps) {
  const headingId = useId();
  const byCategory = groupBy === "category";
  const { getCategoryColor, getCategoryImage, getPaymentMethodColor, getPaymentMethodConfig } = useSettings();
  const { isPrivacyMode } = usePrivacy();
  const rows = useMemo(() => {
    const amounts = new Map<string, number>();
    for (const tx of transactions) {
      if (tx.type !== "expense") continue;
      const key = tx[groupBy];
      amounts.set(key, (amounts.get(key) ?? 0) + Math.round(tx.amount * 100));
    }
    return [...amounts].sort((a, b) => b[1] - a[1]);
  }, [transactions, groupBy]);
  const total = rows.reduce((sum, [, amount]) => sum + amount, 0);

  return (
    <Paper component="section" aria-labelledby={headingId} elevation={0} sx={{ ...panelSx, overflow: "hidden" }}>
      <Typography id={headingId} component="h2" sx={{ ...sectionTitleSx, px: 2, py: 1.5 }}>
        {byCategory ? "Despesas por categoria" : "Despesas por método de pagamento"}
      </Typography>
      {rows.length === 0 ? (
        <Typography variant="body2" color="text.secondary" sx={{ px: 2, pb: 2 }}>Sem despesas no período.</Typography>
      ) : (
        <>
          <Box component="ul" sx={{ listStyle: "none", m: 0, p: 0, maxHeight: 320, overflowY: "auto" }}>
            {rows.map(([name, amount]) => {
              const label = byCategory ? categoryLabel(name) : paymentMethodLabel(name);
              const colors = byCategory ? getCategoryColor("expense", name) : getPaymentMethodColor(name);
              const method = byCategory ? undefined : getPaymentMethodConfig(name);
              const imageUrl = byCategory ? getCategoryImage("expense", name) : method?.imageUrl;
              return (
                <Box component="li" key={name} sx={{ borderTop: 1, borderColor: "divider" }}>
                  <ButtonBase
                    onClick={() => onSelect(name)}
                    aria-label={`Ver despesas de ${label}`}
                    sx={{
                      display: "grid", width: "100%", minHeight: 44, px: 2, py: 0.75, gap: 1,
                      gridTemplateColumns: "36px minmax(0, 1fr) auto auto",
                      textAlign: "left", "&:hover": { bgcolor: "action.hover" },
                      "&.Mui-focusVisible": { outline: "2px solid", outlineOffset: -2, outlineColor: "primary.main" },
                    }}
                  >
                    <PaymentMethodIcon imageUrl={imageUrl} colors={colors} type={method?.type}
                      size={34} iconSize={16} borderRadius="var(--radius-input)" />
                    <Typography variant="body2" fontWeight={600} sx={{ overflowWrap: "anywhere" }}>{label}</Typography>
                    <Typography variant="body2" fontWeight={700} sx={{ fontVariantNumeric: "tabular-nums" }}>
                      {isPrivacyMode ? "Valor oculto" : formatCurrency(amount / 100)}
                    </Typography>
                    <ChevronRight fontSize="small" color="action" />
                  </ButtonBase>
                </Box>
              );
            })}
          </Box>
          <Stack direction="row" justifyContent="space-between" gap={1} sx={{ px: 2, py: 1.5, borderTop: 1, borderColor: "divider" }}>
            <Typography variant="body2" color="text.secondary">Total de despesas</Typography>
            <Typography variant="body2" fontWeight={700} color="error.main">{isPrivacyMode ? "Valor oculto" : formatCurrency(total / 100)}</Typography>
          </Stack>
        </>
      )}
    </Paper>
  );
}
