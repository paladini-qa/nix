export const orbitColors = {
  primary: "#7548F8",
  lavender: "#A78BFA",
  midnight: "#171324",
  cloud: "#F5F3FF",
} as const;

export const colors = {
  bg: {
    app:      orbitColors.midnight,
    card:     '#201a2d',
    elevated: '#282138',
    input:    '#231d31',
  },
  border: {
    default: '#393148',
    subtle:  '#2c2538',
  },
  primary: orbitColors.primary,
  income:  '#22c55e',
  expense: '#f87171',
  warning: '#fcd34d',
  text: {
    primary:  orbitColors.cloud,
    secondary:'#bdb5cf',
    muted:    '#9d93af',
    disabled: '#817592',
  },
} as const;

export type Colors = typeof colors;
