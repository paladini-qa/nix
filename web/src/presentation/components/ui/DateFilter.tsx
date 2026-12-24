import React, { useMemo, useState } from "react";
import {
  Box,
  IconButton,
  useMediaQuery,
  useTheme,
  Tooltip,
  SwipeableDrawer,
  Typography,
  Chip,
  alpha,
  Divider,
} from "@mui/material";
import { DatePicker } from "@mui/x-date-pickers/DatePicker";
import { LocalizationProvider } from "@mui/x-date-pickers/LocalizationProvider";
import { AdapterDayjs } from "@mui/x-date-pickers/AdapterDayjs";
import dayjs, { Dayjs } from "dayjs";
import "dayjs/locale/pt-br";
import {
  ExpandMore as ExpandMoreIcon,
  ChevronLeft as ChevronLeftIcon,
  ChevronRight as ChevronRightIcon,
  CalendarMonth as CalendarIcon,
} from "@mui/icons-material";

interface DateFilterProps {
  month: number;
  year: number;
  onDateChange: (month: number, year: number) => void;
  compact?: boolean;
  showIcon?: boolean;
  pickerOnly?: boolean;
  headerStyle?: boolean;
  disabled?: boolean;
  disabledMessage?: string;
}

const MONTH_LABELS = [
  "Jan", "Fev", "Mar", "Abr", "Maio", "Jun",
  "Jul", "Ago", "Set", "Out", "Nov", "Dez",
];

const DateFilter: React.FC<DateFilterProps> = ({
  month,
  year,
  onDateChange,
  compact = false,
  pickerOnly = false,
  headerStyle = false,
  disabled = false,
  disabledMessage = "Filtros avançados ativos",
}) => {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("sm"));
  const useCompactStyle = isMobile || compact;
  const isDarkMode = theme.palette.mode === "dark";

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [pickerYear, setPickerYear] = useState(year);

  const selectedDate = useMemo(
    () => dayjs().year(year).month(month).date(1),
    [month, year]
  );

  const handleDateChange = (newValue: Dayjs | null) => {
    if (newValue && newValue.isValid()) {
      const newMonth = newValue.month();
      const newYear = newValue.year();
      if (newMonth !== month || newYear !== year) {
        onDateChange(newMonth, newYear);
      }
    }
  };

  const handlePreviousMonth = () => {
    const newDate = selectedDate.subtract(1, "month");
    if (newDate.year() < 2026) return;
    onDateChange(newDate.month(), newDate.year());
  };

  const handleNextMonth = () => {
    const newDate = selectedDate.add(1, "month");
    onDateChange(newDate.month(), newDate.year());
  };

  const handleMonthSelect = (m: number) => {
    onDateChange(m, pickerYear);
    setDrawerOpen(false);
  };

  const handleOpenDrawer = () => {
    if (disabled) return;
    setPickerYear(year);
    setDrawerOpen(true);
  };

  const btnSize = useCompactStyle ? 32 : 40;
  const iconSize = useCompactStyle ? 16 : 22;

  /* ── Botão central customizado no mobile ── */
  const mobileDateButton = (
    <Box
      component="button"
      type="button"
      disabled={disabled}
      aria-label={`Selecionar mês, ${MONTH_LABELS[month]} ${year}`}
      onClick={handleOpenDrawer}
      sx={{
        display: "flex",
        alignItems: "center",
        gap: 0.75,
        height: 44,
        bgcolor: "transparent",
        px: headerStyle ? 0.75 : 1.25,
        borderRadius: "10px",
        border: headerStyle ? 0 : "1px solid",
        borderColor: "divider",
        cursor: disabled ? "default" : "pointer",
        userSelect: "none",
        transition: "all 0.15s ease",
        minWidth: headerStyle ? 62 : 100,
        justifyContent: "center",
        "&:active": disabled
          ? undefined
          : { bgcolor: alpha(theme.palette.primary.main, 0.08) },
      }}
    >
      {!headerStyle && <CalendarIcon sx={{ fontSize: 13, color: "text.secondary", flexShrink: 0 }} />}
      <Typography
        fontWeight={700}
        sx={{ fontSize: 12, lineHeight: 1, color: "text.primary", letterSpacing: 0.1 }}
      >
        {MONTH_LABELS[month]}{(!headerStyle || year !== new Date().getFullYear()) && `/${headerStyle ? String(year).slice(-2) : year}`}
      </Typography>
      {headerStyle && <ExpandMoreIcon sx={{ fontSize: 16, color: "text.secondary" }} />}
    </Box>
  );

  /* ── DatePicker desktop padrão ── */
  const desktopDatePicker = (
    <DatePicker
      views={["year", "month"]}
      openTo="month"
      value={selectedDate}
      onChange={handleDateChange}
      disabled={disabled}
      minDate={dayjs("2026-01-01")}
      format="MMMM [de] YYYY"
      slotProps={{
        textField: {
          size: "small",
          sx: {
            minWidth: 200,
            "& .MuiOutlinedInput-root": { borderRadius: "20px", height: btnSize },
            "& .MuiOutlinedInput-input": { fontSize: 15, textAlign: "center", py: 0, px: 1 },
            "& .MuiInputAdornment-root": { marginLeft: 0 },
            "& .MuiInputAdornment-root .MuiIconButton-root": { padding: "8px" },
            "& .MuiInputAdornment-root .MuiIconButton-root svg": { fontSize: 20 },
          },
        },
      }}
    />
  );

  const filterContent = (
    <Box
      sx={{
        opacity: disabled ? 0.5 : 1,
        transition: "opacity 0.2s ease-in-out",
        minWidth: 0,
      }}
    >
      {pickerOnly ? mobileDateButton : isMobile ? (
        /* ── Mobile: pílula única com setas + data ── */
        <Box
          sx={{
            display: "inline-flex",
            alignItems: "stretch",
            height: 32,
            border: "1px solid",
            borderColor: "divider",
            borderRadius: "10px",
            overflow: "hidden",
          }}
        >
          {/* Seta esquerda */}
          <Box
            onClick={disabled ? undefined : handlePreviousMonth}
            sx={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              width: 32,
              flexShrink: 0,
              cursor: disabled ? "default" : "pointer",
              borderRight: "1px solid",
              borderColor: "divider",
              transition: "background 0.15s",
              "&:active": disabled ? undefined : { bgcolor: alpha(theme.palette.primary.main, 0.1) },
            }}
          >
            <ChevronLeftIcon sx={{ fontSize: 16, color: "text.secondary" }} />
          </Box>

          {/* Data clicável */}
          <Box
            onClick={handleOpenDrawer}
            sx={{
              display: "flex",
              alignItems: "center",
              gap: 0.5,
              px: 1.25,
              cursor: disabled ? "default" : "pointer",
              transition: "background 0.15s",
              "&:active": disabled ? undefined : { bgcolor: alpha(theme.palette.primary.main, 0.08) },
            }}
          >
            <CalendarIcon sx={{ fontSize: 12, color: "text.secondary", flexShrink: 0 }} />
            <Typography
              fontWeight={700}
              sx={{ fontSize: 12, lineHeight: 1, color: "text.primary", whiteSpace: "nowrap" }}
            >
              {MONTH_LABELS[month]}/{String(year).slice(-2)}
            </Typography>
          </Box>

          {/* Seta direita */}
          <Box
            onClick={disabled ? undefined : handleNextMonth}
            sx={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              width: 32,
              flexShrink: 0,
              cursor: disabled ? "default" : "pointer",
              borderLeft: "1px solid",
              borderColor: "divider",
              transition: "background 0.15s",
              "&:active": disabled ? undefined : { bgcolor: alpha(theme.palette.primary.main, 0.1) },
            }}
          >
            <ChevronRightIcon sx={{ fontSize: 16, color: "text.secondary" }} />
          </Box>
        </Box>
      ) : (
        /* ── Desktop: botões separados ── */
        <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
          <IconButton
            onClick={handlePreviousMonth}
            size="small"
            disabled={disabled}
            sx={{
              width: btnSize,
              height: btnSize,
              minWidth: btnSize,
              flexShrink: 0,
              border: 1,
              borderColor: "divider",
              borderRadius: "20px",
              "&:hover": {
                bgcolor: disabled ? undefined : "primary.main",
                color: disabled ? undefined : "primary.contrastText",
                borderColor: disabled ? undefined : "primary.main",
              },
            }}
          >
            <ChevronLeftIcon sx={{ fontSize: iconSize }} />
          </IconButton>

          {desktopDatePicker}

          <IconButton
            onClick={handleNextMonth}
            size="small"
            disabled={disabled}
            sx={{
              width: btnSize,
              height: btnSize,
              minWidth: btnSize,
              flexShrink: 0,
              border: 1,
              borderColor: "divider",
              borderRadius: "20px",
              "&:hover": {
                bgcolor: disabled ? undefined : "primary.main",
                color: disabled ? undefined : "primary.contrastText",
                borderColor: disabled ? undefined : "primary.main",
              },
            }}
          >
            <ChevronRightIcon sx={{ fontSize: iconSize }} />
          </IconButton>
        </Box>
      )}
    </Box>
  );

  return (
    <LocalizationProvider dateAdapter={AdapterDayjs} adapterLocale="pt-br">
      {disabled ? (
        <Tooltip title={disabledMessage} arrow>
          <span>{filterContent}</span>
        </Tooltip>
      ) : (
        filterContent
      )}

      {/* ── Bottom sheet de seleção mês/ano (mobile) ── */}
      <SwipeableDrawer
        className="nix-mobile-overlay"
        anchor="bottom"
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        onOpen={() => setDrawerOpen(true)}
        disableSwipeToOpen
        PaperProps={{
          role: "dialog",
          "aria-modal": true,
          "aria-label": "Selecionar mês",
          sx: {
            borderRadius: "20px 20px 0 0",
            maxHeight: "calc(var(--nix-mobile-viewport-height, 100dvh) - max(12px, env(safe-area-inset-top, 0px)))",
            overscrollBehaviorY: "contain",
            paddingLeft: "env(safe-area-inset-left, 0px)",
            paddingRight: "env(safe-area-inset-right, 0px)",
            background: isDarkMode
              ? `linear-gradient(160deg, ${alpha("#1e293b", 0.98)} 0%, ${alpha("#0f172a", 1)} 100%)`
              : "linear-gradient(160deg, #ffffff 0%, #f8fafc 100%)",
            pb: "calc(16px + env(safe-area-inset-bottom, 0px))",
          },
        }}
      >
        {/* Alça */}
        <Box sx={{ display: "flex", justifyContent: "center", pt: 1.5, pb: 0.5 }}>
          <Box
            sx={{
              width: 36,
              height: 4,
              borderRadius: 2,
              bgcolor: alpha(theme.palette.text.primary, 0.15),
            }}
          />
        </Box>

        {/* Seletor de ano */}
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            px: 2,
            py: 1.5,
          }}
        >
          <IconButton
            size="small"
            onClick={() => setPickerYear((y) => Math.max(2026, y - 1))}
            disabled={pickerYear <= 2026}
            sx={{ border: 1, borderColor: "divider", borderRadius: "10px", width: 36, height: 36 }}
          >
            <ChevronLeftIcon fontSize="small" />
          </IconButton>

          <Typography variant="h6" fontWeight={700} sx={{ letterSpacing: -0.5 }}>
            {pickerYear}
          </Typography>

          <IconButton
            size="small"
            onClick={() => setPickerYear((y) => y + 1)}
            sx={{ border: 1, borderColor: "divider", borderRadius: "10px", width: 36, height: 36 }}
          >
            <ChevronRightIcon fontSize="small" />
          </IconButton>
        </Box>

        <Divider />

        {/* Grid de meses */}
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: "repeat(4, 1fr)",
            gap: 1,
            p: 2,
            pb: 3,
          }}
        >
          {MONTH_LABELS.map((label, idx) => {
            const isSelected = idx === month && pickerYear === year;
            const isCurrentMonth =
              idx === dayjs().month() && pickerYear === dayjs().year();

            return (
              <Chip
                key={label}
                label={label}
                onClick={() => handleMonthSelect(idx)}
                variant={isSelected ? "filled" : "outlined"}
                sx={{
                  borderRadius: "12px",
                  height: 44,
                  fontSize: 13,
                  fontWeight: isSelected ? 700 : 400,
                  cursor: "pointer",
                  transition: "all 0.15s ease",
                  ...(isSelected && {
                    background: `linear-gradient(135deg, ${alpha("#6366f1", 0.9)} 0%, ${alpha("#8b5cf6", 0.9)} 100%)`,
                    color: "#fff",
                    border: "none",
                    boxShadow: `0 4px 12px ${alpha("#6366f1", 0.35)}`,
                  }),
                  ...(!isSelected &&
                    isCurrentMonth && {
                      borderColor: "primary.main",
                      color: "primary.main",
                      fontWeight: 600,
                    }),
                  "&:active": { transform: "scale(0.95)" },
                }}
              />
            );
          })}
        </Box>
      </SwipeableDrawer>
    </LocalizationProvider>
  );
};

export default DateFilter;
