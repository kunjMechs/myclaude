import { Platform } from "react-native";

/**
 * "Iridescent Orb" dark theme, reverse-engineered from the Halal Lab
 * "AI Assistant – Dark Mobile App" Dribbble shot: stacked charcoal surfaces,
 * monochrome primary actions, and a single iridescent accent family.
 * The canvas stays true-AMOLED #000000.
 */
export const ClaudeTheme = {
  colors: {
    bgCanvas: "#000000",
    bgElevated: "#141416",
    bgSurface: "#1E1E21",
    bgUserBubble: "#26262A",
    bgCode: "#0A0A0B",
    bgCodeHeader: "#151517",
    borderSubtle: "#232326",
    borderStrong: "#34343A",
    textPrimary: "#F5F5F7",
    textSecondary: "#A1A1A8",
    textMuted: "#6C6C74",
    accent: "#B9A2FF",
    accentPressed: "#9D84F0",
    // Monochrome primary button (white pill, near-black label).
    buttonPrimary: "#F5F5F7",
    onButtonPrimary: "#0A0A0B",
    danger: "#F26D6D",
    dangerBg: "rgba(242, 109, 109, 0.14)",
    success: "#34D399",
    successBg: "rgba(52, 211, 153, 0.12)",
  },
  // Iridescent rim of the assistant orb, in sweep order.
  orb: {
    cyan: "#5EE7FF",
    violet: "#8B5CF6",
    pink: "#F472B6",
    amber: "#FBBF77",
    core: "#18161F",
    halo: "rgba(139, 92, 246, 0.30)",
  },
  fonts: {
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
    sm: 10,
    md: 16,
    lg: 24,
    pill: 999,
  },
} as const;
