import type { ReactNode } from "react";
import { Box, Stack, Typography } from "@mui/material";

interface PageHeaderProps {
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
}

export default function PageHeader({ title, description, actions }: PageHeaderProps) {
  return (
    <Stack direction="row" alignItems="center" justifyContent="space-between" flexWrap="wrap" gap={1.5}>
      <Box sx={{ minWidth: 0 }}>
        <Typography
          component="h1"
          sx={{
            fontSize: { xs: 22, md: 28 }, lineHeight: 1.2, fontWeight: 700,
            letterSpacing: "-0.03em", overflowWrap: "anywhere",
          }}
        >
          {title}
        </Typography>
        {description && <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>{description}</Typography>}
      </Box>
      {actions && <Stack direction="row" alignItems="center" flexWrap="wrap" gap={1}>{actions}</Stack>}
    </Stack>
  );
}
