export const pageLayoutSx = {
  display: "flex",
  flexDirection: "column",
  minWidth: 0,
  gap: { xs: 2, md: 3 },
  px: { xs: 0, md: 3 },
  pt: { xs: 0, md: 3 },
  pb: { xs: 2, md: 5 },
} as const;

export const panelSx = {
  bgcolor: "background.paper",
  border: "1px solid",
  borderColor: "divider",
  borderRadius: "var(--radius-card)",
  minWidth: 0,
} as const;

export const sectionTitleSx = {
  fontSize: { xs: 16, md: 17 },
  lineHeight: 1.3,
  fontWeight: 700,
  letterSpacing: "-0.02em",
  overflowWrap: "anywhere",
} as const;

export const metricLabelSx = {
  display: "block",
  color: "text.secondary",
  fontSize: 11,
  lineHeight: 1.35,
  fontWeight: 600,
} as const;

export const metricValueSx = {
  fontSize: { xs: 19, sm: 22, md: 25 },
  fontWeight: 700,
  lineHeight: 1.2,
  letterSpacing: "-0.025em",
  fontVariantNumeric: "tabular-nums",
  overflowWrap: "anywhere",
} as const;
