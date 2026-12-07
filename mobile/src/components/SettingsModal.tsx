import { Ionicons } from "@expo/vector-icons";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { checkHealth } from "../api";
import { ClaudeTheme } from "../theme";
import type { ServerConfig } from "../types";

interface Props {
  visible: boolean;
  config: ServerConfig;
  onClose: () => void;
  onSave: (config: ServerConfig) => Promise<void>;
}

export function SettingsModal({ visible, config, onClose, onSave }: Props) {
  const [serverUrl, setServerUrl] = useState(config.serverUrl);
  const [testing, setTesting] = useState(false);
  const [status, setStatus] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  useEffect(() => {
    if (visible) {
      setServerUrl(config.serverUrl);
      setStatus(null);
    }
  }, [visible, config]);

  const handleTest = async () => {
    setTesting(true);
    setStatus(null);
    try {
      const candidate: ServerConfig = {
        serverUrl: serverUrl.trim().replace(/\/+$/, ""),
        apiSecret: config.apiSecret,
      };
      const health = await checkHealth(candidate);
      setStatus({
        ok: true,
        message: health.hasOAuthToken
          ? "Server reachable! Claude OAuth token is configured."
          : "Server reachable! Note: CLAUDE_CODE_OAUTH_TOKEN is not set in server .env.",
      });
    } catch (err) {
      setStatus({
        ok: false,
        message: err instanceof Error ? err.message : "Connection failed",
      });
    } finally {
      setTesting(false);
    }
  };

  const handleSave = async () => {
    await onSave({
      serverUrl: serverUrl.trim().replace(/\/+$/, ""),
      apiSecret: config.apiSecret,
    });
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.title}>Server Settings</Text>
          <TouchableOpacity onPress={onClose} hitSlop={10}>
            <Ionicons name="close" size={22} color={ClaudeTheme.colors.textPrimary} />
          </TouchableOpacity>
        </View>

        <View style={styles.form}>
          <Text style={styles.label}>Oracle Server URL</Text>
          <TextInput
            style={styles.input}
            value={serverUrl}
            onChangeText={setServerUrl}
            autoCapitalize="none"
            autoCorrect={false}
            placeholder="https://137-23-38-12.sslip.io:6060/myclaude"
            placeholderTextColor={ClaudeTheme.colors.textMuted}
          />

          {status && (
            <View
              style={[
                styles.statusBox,
                status.ok ? styles.statusOk : styles.statusErr,
              ]}
            >
              <Text style={styles.statusText}>{status.message}</Text>
            </View>
          )}

          <TouchableOpacity
            style={styles.testBtn}
            onPress={handleTest}
            disabled={testing}
          >
            {testing ? (
              <ActivityIndicator color={ClaudeTheme.colors.textPrimary} />
            ) : (
              <Text style={styles.testBtnText}>Test Connection</Text>
            )}
          </TouchableOpacity>

          <TouchableOpacity style={styles.saveBtn} onPress={handleSave}>
            <Text style={styles.saveBtnText}>Save Settings</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: ClaudeTheme.colors.bgCanvas,
    paddingHorizontal: 18,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 16,
  },
  title: {
    color: ClaudeTheme.colors.textPrimary,
    fontSize: 21,
    fontWeight: "600",
    fontFamily: ClaudeTheme.fonts.sans,
  },
  form: {
    marginTop: 12,
    gap: 12,
  },
  label: {
    color: ClaudeTheme.colors.textSecondary,
    fontSize: 13,
    fontWeight: "600",
  },
  input: {
    backgroundColor: ClaudeTheme.colors.bgElevated,
    color: ClaudeTheme.colors.textPrimary,
    borderRadius: ClaudeTheme.radii.md,
    borderWidth: 1,
    borderColor: ClaudeTheme.colors.borderSubtle,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 14,
  },
  statusBox: {
    padding: 12,
    borderRadius: ClaudeTheme.radii.md,
    borderWidth: 1,
  },
  statusOk: {
    backgroundColor: ClaudeTheme.colors.successBg,
    borderColor: ClaudeTheme.colors.success,
  },
  statusErr: {
    backgroundColor: ClaudeTheme.colors.dangerBg,
    borderColor: ClaudeTheme.colors.danger,
  },
  statusText: {
    color: ClaudeTheme.colors.textPrimary,
    fontSize: 13,
  },
  testBtn: {
    backgroundColor: ClaudeTheme.colors.bgSurface,
    paddingVertical: 14,
    borderRadius: ClaudeTheme.radii.pill,
    alignItems: "center",
    borderWidth: 1,
    borderColor: ClaudeTheme.colors.borderStrong,
    marginTop: 6,
  },
  testBtnText: {
    color: ClaudeTheme.colors.textPrimary,
    fontSize: 15,
    fontWeight: "600",
  },
  saveBtn: {
    backgroundColor: ClaudeTheme.colors.buttonPrimary,
    paddingVertical: 15,
    borderRadius: ClaudeTheme.radii.pill,
    alignItems: "center",
  },
  saveBtnText: {
    color: ClaudeTheme.colors.onButtonPrimary,
    fontSize: 15,
    fontWeight: "600",
  },
});
