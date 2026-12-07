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
import { checkHealth, listConversations } from "../api";
import type { ServerConfig } from "../types";

interface Props {
  visible: boolean;
  config: ServerConfig;
  onClose: () => void;
  onSave: (config: ServerConfig) => Promise<void>;
}

export function SettingsModal({ visible, config, onClose, onSave }: Props) {
  const [serverUrl, setServerUrl] = useState(config.serverUrl);
  const [apiSecret, setApiSecret] = useState(config.apiSecret);
  const [testing, setTesting] = useState(false);
  const [status, setStatus] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  useEffect(() => {
    if (visible) {
      setServerUrl(config.serverUrl);
      setApiSecret(config.apiSecret);
      setStatus(null);
    }
  }, [visible, config]);

  const handleTest = async () => {
    setTesting(true);
    setStatus(null);
    try {
      const candidate: ServerConfig = {
        serverUrl: serverUrl.trim().replace(/\/+$/, ""),
        apiSecret: apiSecret.trim(),
      };
      const health = await checkHealth(candidate);
      await listConversations(candidate);
      setStatus({
        ok: true,
        message: health.hasOAuthToken
          ? "Connected! Server & Claude OAuth token are ready."
          : "Connected! Note: CLAUDE_CODE_OAUTH_TOKEN is not set in server .env yet.",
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
      apiSecret: apiSecret.trim(),
    });
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.title}>Server Settings</Text>
          <TouchableOpacity onPress={onClose} hitSlop={10}>
            <Ionicons name="close" size={24} color="#e5e7eb" />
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
            placeholderTextColor="#6b7280"
          />

          <Text style={styles.label}>API Secret (Bearer Token)</Text>
          <TextInput
            style={styles.input}
            value={apiSecret}
            onChangeText={setApiSecret}
            autoCapitalize="none"
            autoCorrect={false}
            secureTextEntry
            placeholder="Paste API_SECRET from server .env"
            placeholderTextColor="#6b7280"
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
              <ActivityIndicator color="#e5e7eb" />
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
    backgroundColor: "#0f1117",
    paddingHorizontal: 18,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 16,
  },
  title: {
    color: "#f9fafb",
    fontSize: 20,
    fontWeight: "700",
  },
  form: {
    marginTop: 12,
    gap: 12,
  },
  label: {
    color: "#d1d5db",
    fontSize: 13,
    fontWeight: "600",
  },
  input: {
    backgroundColor: "#1b1f2a",
    color: "#f9fafb",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#2d3340",
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
  },
  statusBox: {
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
  },
  statusOk: {
    backgroundColor: "rgba(16, 185, 129, 0.12)",
    borderColor: "#10b981",
  },
  statusErr: {
    backgroundColor: "rgba(239, 68, 68, 0.12)",
    borderColor: "#ef4444",
  },
  statusText: {
    color: "#f3f4f6",
    fontSize: 13,
  },
  testBtn: {
    backgroundColor: "#1f2937",
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#374151",
    marginTop: 6,
  },
  testBtnText: {
    color: "#e5e7eb",
    fontSize: 15,
    fontWeight: "600",
  },
  saveBtn: {
    backgroundColor: "#2563eb",
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: "center",
  },
  saveBtnText: {
    color: "#ffffff",
    fontSize: 15,
    fontWeight: "600",
  },
});
