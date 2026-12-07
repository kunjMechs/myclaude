import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import React, { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import {
  changePassword,
  deleteAccount,
  removeAvatar,
  updateProfile,
  uploadAvatar,
} from "../api";
import { errorHaptic, successHaptic } from "../haptics";
import { ClaudeTheme } from "../theme";
import type { AuthUser, ServerConfig } from "../types";
import { settingsStyles } from "./settingsStyles";
import { UserAvatar } from "./UserAvatar";

interface Props {
  user: AuthUser | null;
  config: ServerConfig;
  onBack: () => void;
  onUserUpdated: (user: AuthUser) => void;
  onAccountDeleted: () => void;
}

const C = ClaudeTheme.colors;
const USERNAME_RE = /^[a-z0-9_]{3,20}$/;

const errText = (err: unknown) => (err instanceof Error ? err.message : "Something went wrong");

export function AccountScreen({ user, config, onBack, onUserUpdated, onAccountDeleted }: Props) {
  const [displayName, setDisplayName] = useState(user?.displayName ?? "");
  const [username, setUsername] = useState(user?.username ?? "");
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);

  const [currentPw, setCurrentPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [savingPw, setSavingPw] = useState(false);
  const [pwMsg, setPwMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePw, setDeletePw] = useState("");
  const [deleting, setDeleting] = useState(false);

  const cleanUsername = username.trim().toLowerCase();
  const profileDirty =
    displayName.trim() !== (user?.displayName ?? "") || cleanUsername !== (user?.username ?? "");
  const usernameInvalid = cleanUsername !== "" && !USERNAME_RE.test(cleanUsername);

  const saveProfile = async () => {
    setSavingProfile(true);
    setProfileMsg(null);
    try {
      const updated = await updateProfile(config, {
        displayName: displayName.trim(),
        username: cleanUsername,
      });
      onUserUpdated(updated);
      setUsername(updated.username ?? "");
      setProfileMsg({ ok: true, text: "Profile saved" });
      successHaptic();
    } catch (err) {
      setProfileMsg({ ok: false, text: errText(err) });
      errorHaptic();
    } finally {
      setSavingProfile(false);
    }
  };

  const pickPhoto = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert("Photos access needed", "Allow photo access in system settings.");
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.7,
    });
    if (result.canceled || !result.assets[0]) return;
    const asset = result.assets[0];
    setPhotoBusy(true);
    try {
      onUserUpdated(
        await uploadAvatar(config, { uri: asset.uri, mimeType: asset.mimeType ?? "image/jpeg" })
      );
      successHaptic();
    } catch (err) {
      Alert.alert("Upload failed", errText(err));
    } finally {
      setPhotoBusy(false);
    }
  };

  const dropPhoto = async () => {
    setPhotoBusy(true);
    try {
      onUserUpdated(await removeAvatar(config));
    } catch (err) {
      Alert.alert("Couldn't remove photo", errText(err));
    } finally {
      setPhotoBusy(false);
    }
  };

  const savePassword = async () => {
    setPwMsg(null);
    if (newPw.length < 8) {
      setPwMsg({ ok: false, text: "New password must be at least 8 characters" });
      return;
    }
    if (newPw !== confirmPw) {
      setPwMsg({ ok: false, text: "New passwords don't match" });
      return;
    }
    setSavingPw(true);
    try {
      await changePassword(config, currentPw, newPw);
      setCurrentPw("");
      setNewPw("");
      setConfirmPw("");
      setPwMsg({ ok: true, text: "Password updated" });
      successHaptic();
    } catch (err) {
      setPwMsg({ ok: false, text: errText(err) });
      errorHaptic();
    } finally {
      setSavingPw(false);
    }
  };

  const confirmDelete = () => {
    Alert.alert(
      "Delete your account?",
      "Your profile and every conversation will be permanently deleted. This can't be undone.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete forever",
          style: "destructive",
          onPress: async () => {
            setDeleting(true);
            try {
              await deleteAccount(config, deletePw);
              onAccountDeleted();
            } catch (err) {
              Alert.alert("Couldn't delete account", errText(err));
              setDeleting(false);
            }
          },
        },
      ]
    );
  };

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <View style={settingsStyles.header}>
        <Pressable onPress={onBack} hitSlop={10} style={settingsStyles.headerBtn} accessibilityLabel="Back">
          <Ionicons name="chevron-back" size={20} color={C.textPrimary} />
        </Pressable>
        <Text style={settingsStyles.headerTitle}>Account</Text>
        <View style={settingsStyles.headerSide} />
      </View>

      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.photoBlock}>
          <View>
            <UserAvatar user={user} config={config} size={96} />
            {photoBusy && (
              <View style={styles.photoBusy}>
                <ActivityIndicator color={C.textPrimary} />
              </View>
            )}
          </View>
          <View style={styles.photoActions}>
            <Pressable onPress={pickPhoto} disabled={photoBusy} style={styles.chip}>
              <Text style={styles.chipText}>{user?.avatarUrl ? "Change photo" : "Add photo"}</Text>
            </Pressable>
            {user?.avatarUrl ? (
              <Pressable onPress={dropPhoto} disabled={photoBusy} style={styles.chip}>
                <Text style={[styles.chipText, { color: C.textMuted }]}>Remove</Text>
              </Pressable>
            ) : null}
          </View>
        </View>

        <Text style={settingsStyles.sectionLabel}>Profile</Text>
        <View style={settingsStyles.group}>
          <Field label="Display name">
            <TextInput
              style={styles.input}
              value={displayName}
              onChangeText={setDisplayName}
              placeholder="How Claude greets you"
              placeholderTextColor={C.textMuted}
              maxLength={40}
            />
          </Field>
          <View style={styles.fieldDivider} />
          <Field label="Username">
            <Text style={styles.at}>@</Text>
            <TextInput
              style={styles.input}
              value={username}
              onChangeText={(t) => setUsername(t.toLowerCase())}
              placeholder="username"
              placeholderTextColor={C.textMuted}
              autoCapitalize="none"
              autoCorrect={false}
              maxLength={20}
            />
          </Field>
          <View style={styles.fieldDivider} />
          <Field label="Email">
            <Text style={[styles.input, styles.readonly]} numberOfLines={1}>
              {user?.email}
            </Text>
          </Field>
        </View>
        {usernameInvalid ? (
          <Text style={styles.hintError}>3–20 characters: letters, numbers or _</Text>
        ) : profileMsg ? (
          <Text style={profileMsg.ok ? styles.hintOk : styles.hintError}>{profileMsg.text}</Text>
        ) : null}
        <PrimaryButton
          label="Save profile"
          busy={savingProfile}
          disabled={!profileDirty || usernameInvalid}
          onPress={saveProfile}
        />

        <Text style={settingsStyles.sectionLabel}>Password</Text>
        <View style={settingsStyles.group}>
          <PasswordField label="Current" value={currentPw} onChange={setCurrentPw} />
          <View style={styles.fieldDivider} />
          <PasswordField label="New" value={newPw} onChange={setNewPw} />
          <View style={styles.fieldDivider} />
          <PasswordField label="Confirm" value={confirmPw} onChange={setConfirmPw} />
        </View>
        {pwMsg && <Text style={pwMsg.ok ? styles.hintOk : styles.hintError}>{pwMsg.text}</Text>}
        <PrimaryButton
          label="Update password"
          busy={savingPw}
          disabled={!currentPw || !newPw || !confirmPw}
          onPress={savePassword}
        />

        <Text style={settingsStyles.sectionLabel}>Danger zone</Text>
        <View style={[settingsStyles.group, styles.dangerGroup]}>
          {deleteOpen ? (
            <View style={styles.dangerBody}>
              <Text style={styles.dangerText}>
                Enter your password to permanently delete your account and all conversations.
              </Text>
              <TextInput
                style={styles.dangerInput}
                value={deletePw}
                onChangeText={setDeletePw}
                placeholder="Password"
                placeholderTextColor={C.textMuted}
                secureTextEntry
                autoCapitalize="none"
              />
              <Pressable
                onPress={confirmDelete}
                disabled={!deletePw || deleting}
                style={[styles.deleteBtn, (!deletePw || deleting) && styles.disabled]}
              >
                {deleting ? (
                  <ActivityIndicator color={C.textPrimary} />
                ) : (
                  <Text style={styles.deleteBtnText}>Delete account</Text>
                )}
              </Pressable>
            </View>
          ) : (
            <Pressable onPress={() => setDeleteOpen(true)} style={settingsStyles.row}>
              <Ionicons name="warning-outline" size={19} color={C.danger} />
              <Text style={[settingsStyles.rowLabel, { color: C.danger }]}>Delete account</Text>
              <Ionicons name="chevron-forward" size={18} color={C.textMuted} />
            </Pressable>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <View style={styles.fieldInput}>{children}</View>
    </View>
  );
}

function PasswordField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <Field label={label}>
      <TextInput
        style={styles.input}
        value={value}
        onChangeText={onChange}
        placeholder="••••••••"
        placeholderTextColor={C.textMuted}
        secureTextEntry
        autoCapitalize="none"
        autoCorrect={false}
      />
    </Field>
  );
}

function PrimaryButton({
  label,
  busy,
  disabled,
  onPress,
}: {
  label: string;
  busy: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  const off = disabled || busy;
  return (
    <Pressable onPress={onPress} disabled={off} style={[styles.primary, off && styles.disabled]}>
      {busy ? (
        <ActivityIndicator color={C.onButtonPrimary} />
      ) : (
        <Text style={styles.primaryText}>{label}</Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scroll: { paddingHorizontal: 16, paddingBottom: 40 },
  photoBlock: { alignItems: "center", marginTop: 12, gap: 14 },
  photoBusy: {
    ...StyleSheet.absoluteFill,
    borderRadius: 48,
    backgroundColor: "rgba(0,0,0,0.5)",
    alignItems: "center",
    justifyContent: "center",
  },
  photoActions: { flexDirection: "row", gap: 8 },
  chip: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: ClaudeTheme.radii.pill,
    backgroundColor: C.bgSurface,
  },
  chipText: { color: C.textPrimary, fontSize: 14 },
  field: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    minHeight: 54,
  },
  fieldLabel: { width: 112, color: C.textSecondary, fontSize: 15 },
  fieldInput: { flex: 1, flexDirection: "row", alignItems: "center" },
  at: { color: C.textMuted, fontSize: 15.5, marginRight: 2 },
  input: { flex: 1, color: C.textPrimary, fontSize: 15.5, paddingVertical: 14 },
  readonly: { color: C.textMuted },
  hintOk: { color: C.success, fontSize: 13, marginTop: 8, marginLeft: 6 },
  hintError: { color: C.danger, fontSize: 13, marginTop: 8, marginLeft: 6 },
  primary: {
    marginTop: 12,
    paddingVertical: 14,
    borderRadius: ClaudeTheme.radii.pill,
    backgroundColor: C.buttonPrimary,
    alignItems: "center",
  },
  primaryText: { color: C.onButtonPrimary, fontSize: 15.5, fontWeight: "600" },
  disabled: { opacity: 0.4 },
  fieldDivider: { height: 1, backgroundColor: C.borderSubtle, marginLeft: 16 },
  dangerGroup: { borderColor: C.dangerBg },
  dangerBody: { padding: 16, gap: 12 },
  dangerText: { color: C.textSecondary, fontSize: 14, lineHeight: 20 },
  dangerInput: {
    color: C.textPrimary,
    fontSize: 15.5,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: ClaudeTheme.radii.md,
    backgroundColor: C.bgSurface,
  },
  deleteBtn: {
    paddingVertical: 14,
    borderRadius: ClaudeTheme.radii.pill,
    backgroundColor: C.danger,
    alignItems: "center",
  },
  deleteBtnText: { color: C.textPrimary, fontSize: 15.5, fontWeight: "600" },
});
