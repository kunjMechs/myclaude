import { Platform } from "react-native";

/**
 * True-AMOLED DarkTheme (#000000 canvas) with warm terracotta & ivory accents.
 */
export const ClaudeTheme = {
  colors: {
    bgCanvas: "#000000",
    bgElevated: "#0C0C0B",
    bgSurface: "#141413",
    bgUserBubble: "#181715",
    bgCode: "#050505",
    bgCodeHeader: "#111110",
    borderSubtle: "#1F1E1C",
    borderStrong: "#2E2C28",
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
