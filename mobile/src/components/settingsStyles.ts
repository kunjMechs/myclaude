import { StyleSheet } from "react-native";
import { ClaudeTheme } from "../theme";

const C = ClaudeTheme.colors;

/** Grouped-list styles shared by the Settings and Account pages. */
export const settingsStyles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  headerSide: { width: 40 },
  headerTitle: {
    flex: 1,
    textAlign: "center",
    color: C.textPrimary,
    fontSize: 17,
    fontWeight: "500",
  },
  headerBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: C.bgSurface,
    alignItems: "center",
    justifyContent: "center",
  },
  sectionLabel: {
    color: C.textMuted,
    fontSize: 12.5,
    fontWeight: "500",
    letterSpacing: 0.4,
    textTransform: "uppercase",
    marginTop: 26,
    marginBottom: 8,
    marginLeft: 6,
  },
  group: {
    backgroundColor: C.bgElevated,
    borderRadius: ClaudeTheme.radii.lg,
    borderWidth: 1,
    borderColor: C.borderSubtle,
    overflow: "hidden",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    minHeight: 54,
  },
  rowLabel: {
    flex: 1,
    color: C.textPrimary,
    fontSize: 15.5,
  },
  rowValue: {
    color: C.textMuted,
    fontSize: 14,
    maxWidth: "55%",
  },
  divider: {
    height: 1,
    backgroundColor: C.borderSubtle,
    marginLeft: 47,
  },
  pressed: { opacity: 0.7 },
});
