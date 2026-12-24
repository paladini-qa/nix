import { Avatar, Box, IconButton, Typography, alpha } from "@mui/material";
import { Eye, EyeOff, Search } from "lucide-react";
import NixLogo from "@/presentation/components/ui/NixLogo";
import DateFilter from "@/presentation/components/ui/DateFilter";
import RefreshDataButton from "@/presentation/components/ui/RefreshDataButton";
import { usePrivacy, useSettings } from "@/presentation/contexts";
import { useAppStore } from "@/presentation/hooks/useAppStore";

interface MobileHeaderProps {
  isDashboard: boolean;
  onOpenProfile: () => void;
  onOpenSearch: () => void;
  onRefresh: () => void;
  refreshing: boolean;
}

export default function MobileHeader({ isDashboard, onOpenProfile, onOpenSearch, onRefresh, refreshing }: MobileHeaderProps) {
  const { displayName } = useSettings();
  const { isPrivacyMode, togglePrivacyMode } = usePrivacy();
  const { filters, setFilters } = useAppStore();
  const firstName = displayName?.trim().split(/\s+/)[0];
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Bom dia" : hour < 18 ? "Boa tarde" : "Boa noite";
  const privacyLabel = isPrivacyMode ? "Mostrar valores" : "Ocultar valores";

  return (
    <Box
      component="header"
      sx={(theme) => ({
        flexShrink: 0,
        minWidth: 0,
        zIndex: 1,
        bgcolor: alpha(theme.palette.background.default, 0.96),
        backdropFilter: "blur(12px)",
        borderBottom: "1px solid",
        borderColor: alpha(theme.palette.text.primary, 0.06),
        paddingTop: "env(safe-area-inset-top, 0px)",
      })}
    >
      <Box className="nix-mobile-content" sx={{
        minHeight: 64, py: 0.5, display: "grid", alignItems: "center", gap: 0.5,
        gridTemplateAreas: '"identity period actions"',
        gridTemplateColumns: "minmax(0, 1fr) auto auto",
        "@media (max-width: 26rem)": {
          gridTemplateAreas: '"identity actions" "period period"',
          gridTemplateColumns: "minmax(0, 1fr) auto",
          pb: 1,
        },
      }}>
        {isDashboard ? (
          <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, minWidth: 0, gridArea: "identity" }}>
            <IconButton onClick={onOpenProfile} aria-label="Abrir perfil" sx={{ width: 44, height: 44, flexShrink: 0 }}>
              <Avatar sx={(theme) => ({
                width: 34, height: 34, bgcolor: alpha(theme.palette.primary.main, 0.15),
                color: "primary.main", fontSize: 15, fontWeight: 700,
              })}>
                {firstName ? firstName[0].toLocaleUpperCase("pt-BR") : <NixLogo size={28} />}
              </Avatar>
            </IconButton>
            <Typography component="h1" fontWeight={700} sx={{ fontSize: "0.9375rem", lineHeight: 1.25, overflowWrap: "anywhere" }}>
              {greeting}{firstName ? `, ${firstName}` : ""}
            </Typography>
          </Box>
        ) : <Box sx={{ gridArea: "identity" }}><NixLogo size={36} /></Box>}

        <Box sx={{
          gridArea: "period", minWidth: 0,
          "@media (max-width: 26rem)": {
            "& > div, & button": { width: "100%" },
            "& button": { border: "1px solid", borderColor: "divider" },
          },
        }}>
          <DateFilter
            month={filters.month}
            year={filters.year}
            onDateChange={(month, year) => setFilters({ month, year })}
            pickerOnly
            headerStyle
          />
        </Box>

        <Box sx={{ display: "flex", gridArea: "actions" }}>
          <RefreshDataButton onRefresh={onRefresh} refreshing={refreshing} sx={{ width: 44, height: 44 }} />
          <IconButton color={isPrivacyMode ? "primary" : "default"} onClick={togglePrivacyMode} aria-label={privacyLabel} sx={{ width: 44, height: 44 }}>
            {isPrivacyMode ? <EyeOff size={19} /> : <Eye size={19} />}
          </IconButton>
          <IconButton onClick={onOpenSearch} aria-label="Busca global" sx={{ width: 44, height: 44 }}>
            <Search size={19} />
          </IconButton>
        </Box>
      </Box>
    </Box>
  );
}
