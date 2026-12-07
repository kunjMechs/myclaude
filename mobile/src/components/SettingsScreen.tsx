import { Ionicons } from "@expo/vector-icons";
import * as Application from "expo-application";
import React, { useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { clearAllConversations, updateProfile } from "../api";
import { setHapticsEnabled, tapHaptic } from "../haptics";
import { ClaudeTheme } from "../theme";
import type { AuthUser, ServerConfig } from "../types";
import { AccountScreen } from "./AccountScreen";
import { settingsStyles } from "./settingsStyles";
import { UserAvatar, userDisplayName } from "./UserAvatar";

interface Props {
  visible: boolean;
  user: AuthUser | null;
  config: ServerConfig;
  onClose: () => void;
  onUserUpdated: (user: AuthUser) => void;
  onChatsCleared: () => void;
  onOpenServerSettings: () => void;
  onSignOut: () => void;
  onAccountDeleted: () => void;
}

const C = ClaudeTheme.colors;
const SECRET_TAPS = 5;

export function SettingsScreen({
  visible,
  user,
  config,
  onClose,
  onUserUpdated,
  onChatsCleared,
  onOpenServerSettings,
  onSignOut,
  onAccountDeleted,
}: Props) {
  const [page, setPage] = useState<"settings" | "account">("settings");
  const [clearing, setClearing] = useState(false);
  const versionTaps = useRef(0);
  const hapticsOn = user?.preferences?.haptics !== false;

  const close = () => {
    setPage("settings");
    onClose();
  };

  const toggleHaptics = async (value: boolean) => {
    if (!user) return;
    setHapticsEnabled(value);
    // Optimistic: flip locally, roll back if the server refuses.
    onUserUpdated({ ...user, preferences: { ...user.preferences, haptics: value } });
    try {
      onUserUpdated(await updateProfile(config, { preferences: { haptics: value } }));
      if (value) tapHaptic();
    } catch (err) {
      setHapticsEnabled(!value);
      onUserUpdated(user);
      Alert.alert("Couldn't save", err instanceof Error ? err.message : "Try again.");
    }
  };

  const confirmClear = () => {
    Alert.alert(
      "Clear all conversations?",
      "This permanently deletes every chat in your history.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Clear all",
          style: "destructive",
          onPress: async () => {
            setClearing(true);
            try {
              await clearAllConversations(config);
              onChatsCleared();
            } catch (err) {
              Alert.alert("Couldn't clear", err instanceof Error ? err.message : "Try again.");
            } finally {
              setClearing(false);
            }
          },
        },
      ]
    );
  };

  const confirmSignOut = () => {
    Alert.alert("Sign out?", undefined, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Sign out",
        style: "destructive",
        onPress: () => {
          close();
          onSignOut();
        },
      },
    ]);
  };

  // Server settings are a maintenance tool: tap the version row 5 times to open.
  const onVersionTap = () => {
    versionTaps.current += 1;
    if (versionTaps.current >= SECRET_TAPS) {
      versionTaps.current = 0;
      close();
      onOpenServerSettings();
    }
  };

  const version = `${Application.nativeApplicationVersion ?? "1.0.0"} (${
    Application.nativeBuildVersion ?? "1"
  })`;

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={() =>
      page === "account" ? setPage("settings") : close()
    }>
      <SafeAreaView style={styles.container} edges={["top", "bottom"]}>
        {page === "account" ? (
          <AccountScreen
            user={user}
            config={config}
            onBack={() => setPage("settings")}
            onUserUpdated={onUserUpdated}
            onAccountDeleted={() => {
              close();
              onAccountDeleted();
            }}
          />
        ) : (
          <>
            <View style={styles.header}>
              <View style={styles.headerSide} />
              <Text style={styles.headerTitle}>Settings</Text>
              <Pressable onPress={close} hitSlop={10} style={styles.headerBtn} accessibilityLabel="Close">
                <Ionicons name="close" size={20} color={C.textPrimary} />
              </Pressable>
            </View>

            <ScrollView contentContainerStyle={styles.scroll}>
              <Pressable
                onPress={() => setPage("account")}
                style={({ pressed }) => [styles.profileCard, pressed && styles.pressed]}
                accessibilityRole="button"
                accessibilityLabel="Edit profile"
              >
                <UserAvatar user={user} config={config} size={56} />
                <View style={styles.profileText}>
                  <Text style={styles.profileName} numberOfLines={1}>
                    {userDisplayName(user)}
                  </Text>
                  <Text style={styles.profileSub} numberOfLines={1}>
                    {user?.username ? `@${user.username}` : user?.email}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={C.textMuted} />
              </Pressable>

              <Text style={styles.sectionLabel}>Preferences</Text>
              <View style={styles.group}>
                <View style={styles.row}>
                  <Ionicons name="phone-portrait-outline" size={19} color={C.textSecondary} />
                  <Text style={styles.rowLabel}>Haptic feedback</Text>
                  <Switch
                    value={hapticsOn}
                    onValueChange={toggleHaptics}
                    trackColor={{ false: C.borderStrong, true: C.accent }}
                    thumbColor={C.textPrimary}
                  />
                </View>
              </View>

              <Text style={styles.sectionLabel}>Data</Text>
              <View style={styles.group}>
                <Pressable
                  onPress={confirmClear}
                  disabled={clearing}
                  style={({ pressed }) => [styles.row, pressed && styles.pressed]}
                >
                  <Ionicons name="trash-outline" size={19} color={C.danger} />
                  <Text style={[styles.rowLabel, { color: C.danger }]}>Clear all conversations</Text>
                  {clearing && <ActivityIndicator color={C.textMuted} />}
                </Pressable>
              </View>

              <Text style={styles.sectionLabel}>About</Text>
              <View style={styles.group}>
                <Pressable onPress={onVersionTap} style={styles.row}>
                  <Ionicons name="information-circle-outline" size={19} color={C.textSecondary} />
                  <Text style={styles.rowLabel}>Version</Text>
                  <Text style={styles.rowValue}>{version}</Text>
                </Pressable>
                <View style={styles.divider} />
                <View style={styles.row}>
                  <Ionicons name="mail-outline" size={19} color={C.textSecondary} />
                  <Text style={styles.rowLabel}>Signed in as</Text>
                  <Text style={styles.rowValue} numberOfLines={1}>
                    {user?.email}
                  </Text>
                </View>
              </View>

              <Pressable
                onPress={confirmSignOut}
                style={({ pressed }) => [styles.signOut, pressed && styles.pressed]}
                accessibilityRole="button"
              >
                <Ionicons name="log-out-outline" size={19} color={C.danger} />
                <Text style={styles.signOutText}>Sign out</Text>
              </Pressable>
            </ScrollView>
          </>
        )}
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  ...settingsStyles,
  container: { flex: 1, backgroundColor: C.bgCanvas },
  scroll: { paddingHorizontal: 16, paddingBottom: 32 },
  profileCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    padding: 16,
    marginTop: 8,
    backgroundColor: C.bgElevated,
    borderRadius: ClaudeTheme.radii.lg,
    borderWidth: 1,
    borderColor: C.borderSubtle,
  },
  profileText: { flex: 1 },
  profileName: { color: C.textPrimary, fontSize: 17, fontWeight: "500" },
  profileSub: { color: C.textMuted, fontSize: 13.5, marginTop: 2 },
  signOut: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginTop: 28,
    paddingVertical: 15,
    borderRadius: ClaudeTheme.radii.pill,
    backgroundColor: C.dangerBg,
  },
  signOutText: { color: C.danger, fontSize: 15.5, fontWeight: "500" },
});
