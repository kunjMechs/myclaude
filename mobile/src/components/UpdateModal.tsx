import { Ionicons } from "@expo/vector-icons";
import * as FileSystem from "expo-file-system/legacy";
import * as Haptics from "expo-haptics";
import * as IntentLauncher from "expo-intent-launcher";
import React, { useState } from "react";
import {
  ActivityIndicator,
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { ClaudeTheme } from "../theme";

interface Props {
  visible: boolean;
  currentBuild: number;
  remoteBuild: number;
  apkUrl: string;
  onDismiss: () => void;
}

export function UpdateModal({
  visible,
  currentBuild,
  remoteBuild,
  apkUrl,
  onDismiss,
}: Props) {
  const [downloading, setDownloading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const handleDownloadAndInstall = async () => {
    setDownloading(true);
    setProgress(0);
    setError(null);
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    try {
      const destUri = `${FileSystem.cacheDirectory}myclaude-v${remoteBuild}.apk`;
      const downloadResumable = FileSystem.createDownloadResumable(
        apkUrl,
        destUri,
        {},
        (dp) => {
          if (dp.totalBytesExpectedToWrite > 0) {
            setProgress(
              Math.round(
                (dp.totalBytesWritten / dp.totalBytesExpectedToWrite) * 100
              )
            );
          }
        }
      );

      const result = await downloadResumable.downloadAsync();
      if (!result?.uri) {
        throw new Error("Download did not complete");
      }

      const contentUri = await FileSystem.getContentUriAsync(result.uri);
      await IntentLauncher.startActivityAsync(
        "android.intent.action.VIEW",
        {
          data: contentUri,
          flags: 1, // FLAG_GRANT_READ_URI_PERMISSION
          type: "application/vnd.android.package-archive",
        }
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Update failed");
    } finally {
      setDownloading(false);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={downloading ? undefined : onDismiss}
    >
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.iconBadge}>
            <Ionicons
              name="arrow-down-circle"
              size={34}
              color={ClaudeTheme.colors.accent}
            />
          </View>

          <Text style={styles.title}>Update Available</Text>
          <Text style={styles.subtitle}>
            Build {remoteBuild} is ready (you are on build {currentBuild}).
          </Text>

          {error && (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{error}</Text>
            </View>
          )}

          {downloading ? (
            <View style={styles.progressWrap}>
              <View style={styles.progressTrack}>
                <View style={[styles.progressFill, { width: `${progress}%` }]} />
              </View>
              <View style={styles.progressRow}>
                <ActivityIndicator
                  size="small"
                  color={ClaudeTheme.colors.accent}
                />
                <Text style={styles.progressText}>
                  Downloading APK... {progress}%
                </Text>
              </View>
            </View>
          ) : (
            <View style={styles.actions}>
              <TouchableOpacity
                style={styles.laterBtn}
                onPress={onDismiss}
                hitSlop={6}
              >
                <Text style={styles.laterText}>Later</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.installBtn}
                onPress={handleDownloadAndInstall}
              >
                <Text style={styles.installText}>Download & Install</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.78)",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 24,
  },
  card: {
    width: "100%",
    maxWidth: 360,
    backgroundColor: ClaudeTheme.colors.bgElevated,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: ClaudeTheme.colors.borderStrong,
    padding: 22,
    alignItems: "center",
  },
  iconBadge: {
    marginBottom: 12,
  },
  title: {
    color: ClaudeTheme.colors.textPrimary,
    fontSize: 21,
    fontWeight: "600",
    fontFamily: ClaudeTheme.fonts.sans,
    marginBottom: 6,
  },
  subtitle: {
    color: ClaudeTheme.colors.textSecondary,
    fontSize: 14,
    textAlign: "center",
    lineHeight: 20,
    marginBottom: 18,
  },
  errorBox: {
    width: "100%",
    backgroundColor: ClaudeTheme.colors.dangerBg,
    borderColor: ClaudeTheme.colors.danger,
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
    marginBottom: 14,
  },
  errorText: {
    color: "#fecaca",
    fontSize: 13,
    textAlign: "center",
  },
  progressWrap: {
    width: "100%",
    gap: 10,
  },
  progressTrack: {
    width: "100%",
    height: 6,
    borderRadius: 3,
    backgroundColor: ClaudeTheme.colors.bgSurface,
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    backgroundColor: ClaudeTheme.colors.accent,
  },
  progressRow: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
  },
  progressText: {
    color: ClaudeTheme.colors.textSecondary,
    fontSize: 13,
  },
  actions: {
    flexDirection: "row",
    width: "100%",
    gap: 10,
  },
  laterBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: ClaudeTheme.colors.bgSurface,
    borderWidth: 1,
    borderColor: ClaudeTheme.colors.borderStrong,
    alignItems: "center",
  },
  laterText: {
    color: ClaudeTheme.colors.textSecondary,
    fontSize: 14,
    fontWeight: "600",
  },
  installBtn: {
    flex: 2,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: ClaudeTheme.colors.buttonPrimary,
    alignItems: "center",
  },
  installText: {
    color: ClaudeTheme.colors.onButtonPrimary,
    fontSize: 14,
    fontWeight: "600",
  },
});
