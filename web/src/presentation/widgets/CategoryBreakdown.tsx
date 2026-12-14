import { useId, useMemo } from "react";
import { Box, ButtonBase, Paper, Stack, Typography, alpha } from "@mui/material";
import { ChevronRight } from "@mui/icons-material";
import type { Transaction } from "@/domain/entities";
import { usePrivacy, useSettings } from "@/presentation/contexts";
import { categoryLabel, paymentMethodLabel } from "@/shared/i18n/labels";
import { formatCurrency } from "@/shared/utils/formatters";

interface CategoryBreakdownProps {
  transactions: Transaction[];
  groupBy: "category" | "paymentMethod";
  onSelect: (value: string) => void;
}

export default function CategoryBreakdown({ transactions, groupBy, onSelect }: CategoryBreakdownProps) {
  const headingId = useId();
  const byCategory = groupBy === "category";
  const { getCategoryColor, getPaymentMethodColor } = useSettings();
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
    <Paper component="section" aria-labelledby={headingId} variant="outlined" sx={{ borderRadius: "14px", overflow: "hidden" }}>
      <Typography id={headingId} component="h2" sx={{ px: 2, py: 1.5, fontSize: 16, fontWeight: 700 }}>
        {byCategory ? "Despesas por categoria" : "Despesas por método de pagamento"}
      </Typography>
      {rows.length === 0 ? (
        <Typography variant="body2" color="text.secondary" sx={{ px: 2, pb: 2 }}>Sem despesas no período.</Typography>
      ) : (
        <>
          <Box component="ul" sx={{ listStyle: "none", m: 0, p: 0, maxHeight: 320, overflowY: "auto" }}>
            {rows.map(([name, amount]) => {
              const label = byCategory ? categoryLabel(name) : paymentMethodLabel(name);
              const color = byCategory ? getCategoryColor("expense", name).primary : getPaymentMethodColor(name).primary;
              return (
                <Box component="li" key={name} sx={{ borderTop: 1, borderColor: "divider" }}>
                  <ButtonBase
                    onClick={() => onSelect(name)}
                    aria-label={`Ver despesas de ${label}`}
                    sx={{
                      display: "grid", width: "100%", minHeight: 44, px: 2, py: 0.75, gap: 1,
                      gridTemplateColumns: "minmax(0, 1fr) auto auto",
                      textAlign: "left", "&:hover": { bgcolor: "action.hover" },
                      "&.Mui-focusVisible": { outline: "2px solid", outlineOffset: -2, outlineColor: "primary.main" },
                    }}
                  >
                    <Box sx={{ minWidth: 0 }}>
                      <Typography variant="body2" fontWeight={600} sx={{ overflowWrap: "anywhere" }}>{label}</Typography>
                      {!isPrivacyMode && (
                        <Box aria-hidden sx={{ mt: 0.5, height: 4, borderRadius: 9, bgcolor: alpha(color, 0.16) }}>
                          <Box sx={{ width: `${total > 0 ? amount / total * 100 : 0}%`, height: "100%", borderRadius: 9, bgcolor: color }} />
                        </Box>
                      )}
                    </Box>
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
