import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import React, { useState } from "react";
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { loginWithEmail } from "../api";
import { ClaudeTheme } from "../theme";
import type { AuthUser } from "../types";

interface Props {
  serverUrl: string;
  onSuccess: (token: string, user: AuthUser) => Promise<void>;
  onOpenSettings: () => void;
}

export function LoginScreen({ serverUrl, onSuccess, onOpenSettings }: Props) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async () => {
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError("Please enter both email and password.");
      return;
    }

    setLoading(true);
    setError(null);
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    try {
      const res = await loginWithEmail(serverUrl, trimmedEmail, password);
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      await onSuccess(res.token, res.user);
    } catch (err) {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setError(err instanceof Error ? err.message : "Sign in failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={["top", "bottom"]}>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={onOpenSettings} hitSlop={10} style={styles.gearBtn}>
          <Ionicons name="settings-outline" size={22} color="#9ca3af" />
        </TouchableOpacity>
      </View>

      <KeyboardAvoidingView
        style={styles.body}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <View style={styles.brand}>
          <Image
            source={require("../../assets/icon.png")}
            style={styles.logo}
          />
          <Text style={styles.title}>myClaude</Text>
          <Text style={styles.subtitle}>Sign in to your Oracle AI workspace</Text>
        </View>

        <View style={styles.card}>
          {error && (
            <View style={styles.errorBox}>
              <Ionicons name="alert-circle-outline" size={16} color="#fca5a5" />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          )}

          <Text style={styles.label}>Email</Text>
          <TextInput
            style={styles.input}
            value={email}
            onChangeText={setEmail}
            placeholder="you@example.com"
            placeholderTextColor="#6b7280"
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            textContentType="emailAddress"
            editable={!loading}
          />

          <Text style={styles.label}>Password</Text>
          <View style={styles.passwordWrap}>
            <TextInput
              style={styles.passwordInput}
              value={password}
              onChangeText={setPassword}
              placeholder="Enter password"
              placeholderTextColor="#6b7280"
              secureTextEntry={!showPassword}
              autoCapitalize="none"
              autoCorrect={false}
              textContentType="password"
              editable={!loading}
              onSubmitEditing={handleLogin}
            />
            <TouchableOpacity
              onPress={() => setShowPassword((v) => !v)}
              style={styles.eyeBtn}
              hitSlop={8}
            >
              <Ionicons
                name={showPassword ? "eye-off-outline" : "eye-outline"}
                size={20}
                color="#9ca3af"
              />
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            style={[styles.loginBtn, loading && styles.loginBtnDisabled]}
            onPress={handleLogin}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color="#ffffff" />
            ) : (
              <Text style={styles.loginBtnText}>Sign In</Text>
            )}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: ClaudeTheme.colors.bgCanvas,
  },
  topBar: {
    flexDirection: "row",
    justifyContent: "flex-end",
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  gearBtn: {
    padding: 8,
  },
  body: {
    flex: 1,
    justifyContent: "center",
    paddingHorizontal: 24,
    paddingBottom: 32,
  },
  brand: {
    alignItems: "center",
    marginBottom: 28,
  },
  logo: {
    width: 84,
    height: 84,
    borderRadius: 22,
    marginBottom: 14,
  },
  title: {
    color: ClaudeTheme.colors.textPrimary,
    fontSize: 30,
    fontWeight: "600",
    fontFamily: ClaudeTheme.fonts.serif,
    letterSpacing: -0.3,
  },
  subtitle: {
    color: ClaudeTheme.colors.textMuted,
    fontSize: 14,
    marginTop: 6,
  },
  card: {
    backgroundColor: ClaudeTheme.colors.bgElevated,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: ClaudeTheme.colors.borderSubtle,
    padding: 20,
    gap: 10,
  },
  errorBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: ClaudeTheme.colors.dangerBg,
    borderColor: ClaudeTheme.colors.danger,
    borderWidth: 1,
    borderRadius: 12,
    padding: 10,
    marginBottom: 4,
  },
  errorText: {
    flex: 1,
    color: "#fecaca",
    fontSize: 13,
  },
  label: {
    color: ClaudeTheme.colors.textSecondary,
    fontSize: 13,
    fontWeight: "600",
    marginTop: 4,
  },
  input: {
    backgroundColor: ClaudeTheme.colors.bgSurface,
    color: ClaudeTheme.colors.textPrimary,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: ClaudeTheme.colors.borderStrong,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
  },
  passwordWrap: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: ClaudeTheme.colors.bgSurface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: ClaudeTheme.colors.borderStrong,
  },
  passwordInput: {
    flex: 1,
    color: ClaudeTheme.colors.textPrimary,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
  },
  eyeBtn: {
    paddingHorizontal: 12,
  },
  loginBtn: {
    backgroundColor: ClaudeTheme.colors.accentTerracotta,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: "center",
    marginTop: 10,
  },
  loginBtnDisabled: {
    opacity: 0.7,
  },
  loginBtnText: {
    color: "#ffffff",
    fontSize: 16,
    fontWeight: "600",
  },
});
