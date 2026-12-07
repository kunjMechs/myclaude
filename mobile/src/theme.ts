import { Platform } from "react-native";

/**
 * Warm obsidian & terracotta design tokens inspired by Anthropic's Claude mobile design system (CDS).
 */
export const ClaudeTheme = {
  colors: {
    bgCanvas: "#141413",
    bgElevated: "#1F1E1D",
    bgSurface: "#262523",
    bgUserBubble: "#2B2A27",
    bgCode: "#0F0F0E",
    bgCodeHeader: "#1A1918",
    borderSubtle: "#2F2E2B",
    borderStrong: "#3F3D39",
    textPrimary: "#F4F3EE",
    textSecondary: "#B0ADA5",
    textMuted: "#7E7B73",
    accentTerracotta: "#D97757",
    accentTerracottaPressed: "#C46344",
    accentIvory: "#F4F3EE",
    danger: "#E05252",
    dangerBg: "rgba(224, 82, 82, 0.14)",
    success: "#34D399",
    successBg: "rgba(52, 211, 153, 0.12)",
  },
  fonts: {
    serif: Platform.select({
      ios: "Georgia",
      android: "serif",
      default: "serif",
    }),
    sans: Platform.select({
      ios: "System",
      android: "sans-serif",
      default: "sans-serif",
    }),
    mono: Platform.select({
      ios: "Menlo",
      android: "monospace",
      default: "monospace",
    }),
  },
  radii: {
    sm: 8,
    md: 14,
    lg: 20,
    pill: 26,
  },
} as const;
