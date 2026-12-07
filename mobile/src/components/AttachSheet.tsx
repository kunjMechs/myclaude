import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { SlideInDown, useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ClaudeTheme } from "../theme";

export type AttachKind = "library" | "camera" | "file";

interface Props {
  visible: boolean;
  onClose: () => void;
  onPick: (kind: AttachKind) => void;
}

const { colors: C, orb, radii } = ClaudeTheme;

const OPTIONS: {
  kind: AttachKind;
  label: string;
  hint: string;
  icon: keyof typeof Ionicons.glyphMap;
  tint: string;
}[] = [
  { kind: "library", label: "Photos", hint: "From library", icon: "images-outline", tint: orb.cyan },
  { kind: "camera", label: "Camera", hint: "Take a photo", icon: "camera-outline", tint: orb.violet },
  { kind: "file", label: "Files", hint: "Docs & code", icon: "document-text-outline", tint: orb.pink },
];

/** Bottom sheet replacing the native "Attach to message" alert. */
export function AttachSheet({ visible, onClose, onPick }: Props) {
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close" />
      <Animated.View
        entering={reducedMotion ? undefined : SlideInDown.duration(260)}
        style={[styles.sheet, { paddingBottom: insets.bottom + 16 }]}
      >
        <View style={styles.grabber} />
        <Text style={styles.title}>Add to message</Text>

        <View style={styles.row}>
          {OPTIONS.map((o) => (
            <Pressable
              key={o.kind}
              onPress={() => onPick(o.kind)}
              style={({ pressed }) => [styles.tile, pressed && styles.tilePressed]}
              accessibilityRole="button"
              accessibilityLabel={o.label}
            >
              <View style={[styles.iconWrap, { backgroundColor: `${o.tint}26` }]}>
                <Ionicons name={o.icon} size={22} color={o.tint} />
              </View>
              <Text style={styles.label}>{o.label}</Text>
              <Text style={styles.hint}>{o.hint}</Text>
            </Pressable>
          ))}
        </View>

        <Pressable
          onPress={onClose}
          style={({ pressed }) => [styles.cancel, pressed && styles.tilePressed]}
          accessibilityRole="button"
        >
          <Text style={styles.cancelText}>Cancel</Text>
        </Pressable>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(0, 0, 0, 0.6)",
  },
  sheet: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: C.bgElevated,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: C.borderSubtle,
    paddingHorizontal: 16,
    paddingTop: 10,
  },
  grabber: {
    alignSelf: "center",
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: C.borderStrong,
    marginBottom: 16,
  },
  title: {
    color: C.textPrimary,
    fontSize: 17,
    fontWeight: "500",
    textAlign: "center",
    marginBottom: 18,
  },
  row: {
    flexDirection: "row",
    gap: 10,
  },
  tile: {
    flex: 1,
    alignItems: "center",
    backgroundColor: C.bgSurface,
    borderRadius: 20,
    paddingVertical: 18,
    paddingHorizontal: 8,
    gap: 4,
  },
  tilePressed: {
    opacity: 0.7,
  },
  iconWrap: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 8,
  },
  label: {
    color: C.textPrimary,
    fontSize: 15,
    fontWeight: "500",
  },
  hint: {
    color: C.textMuted,
    fontSize: 12,
  },
  cancel: {
    marginTop: 14,
    paddingVertical: 15,
    borderRadius: radii.pill,
    backgroundColor: C.bgSurface,
    alignItems: "center",
  },
  cancelText: {
    color: C.textPrimary,
    fontSize: 15.5,
    fontWeight: "500",
  },
});
