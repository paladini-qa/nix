import { Refresh } from "@mui/icons-material";
import { CircularProgress, IconButton, type IconButtonProps } from "@mui/material";

interface RefreshDataButtonProps {
  onRefresh: () => void;
  refreshing: boolean;
  sx?: IconButtonProps["sx"];
}

export default function RefreshDataButton({ onRefresh, refreshing, sx }: RefreshDataButtonProps) {
  return (
    <IconButton
      type="button"
      aria-label="Recarregar dados"
      title="Recarregar dados"
      aria-busy={refreshing}
      disabled={refreshing}
      onClick={onRefresh}
      sx={sx}
    >
      {refreshing ? <CircularProgress size={17} color="inherit" /> : <Refresh sx={{ fontSize: 19 }} />}
    </IconButton>
  );
}
