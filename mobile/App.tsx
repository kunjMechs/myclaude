import { Ionicons } from "@expo/vector-icons";
import * as Application from "expo-application";
import {
  AudioModule,
  RecordingPresets,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from "expo-audio";
import * as DocumentPicker from "expo-document-picker";
import * as Haptics from "expo-haptics";
import * as ImagePicker from "expo-image-picker";
import { StatusBar } from "expo-status-bar";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  AppState,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import {
  checkAppVersion,
  createConversation,
  deleteConversation,
  getConversation,
  listConversations,
  streamMessage,
  uploadAttachment,
} from "./src/api";
import { AssistantOrb } from "./src/components/AssistantOrb";
import { AttachSheet, type AttachKind } from "./src/components/AttachSheet";
import { HistoryDrawer } from "./src/components/HistoryDrawer";
import { LoginScreen } from "./src/components/LoginScreen";
import { MessageBubble } from "./src/components/MessageBubble";
import { SettingsModal } from "./src/components/SettingsModal";
import { UpdateModal } from "./src/components/UpdateModal";
import {
  clearAuthSession,
  DEFAULT_SERVER_URL,
  loadSession,
  saveAuthSession,
  saveServerUrl,
} from "./src/storage";
import { ClaudeTheme } from "./src/theme";
import type {
  AuthUser,
  ConversationSummary,
  Message,
  PendingAttachment,
  ServerConfig,
} from "./src/types";

// Starter chips on the empty state; tapping one prefills the composer.
const STARTERS = [
  { label: "Write code", prompt: "Write code that " },
  { label: "Explain", prompt: "Explain " },
  { label: "Debug", prompt: "Help me debug " },
];

function ChatScreen() {
  const [config, setConfig] = useState<ServerConfig>({
    serverUrl: DEFAULT_SERVER_URL,
    apiSecret: "",
  });
  const [user, setUser] = useState<AuthUser | null>(null);
  const [configLoaded, setConfigLoaded] = useState(false);
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | undefined>();
  const [activeTitle, setActiveTitle] = useState("myClaude");
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputText, setInputText] = useState("");
  const [pendingAttachments, setPendingAttachments] = useState<
    PendingAttachment[]
  >([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamingMsgId, setStreamingMsgId] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [attachOpen, setAttachOpen] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [updateInfo, setUpdateInfo] = useState<{
    currentBuild: number;
    remoteBuild: number;
    apkUrl: string;
  } | null>(null);
  const dismissedBuildRef = useRef<number | null>(null);

  const abortRef = useRef<(() => void) | null>(null);
  const flatListRef = useRef<FlatList<Message>>(null);

  const audioRecorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recorderState = useAudioRecorderState(audioRecorder);

  const refreshConversations = useCallback(async (cfg: ServerConfig) => {
    if (!cfg.apiSecret) return;
    try {
      const list = await listConversations(cfg);
      setConversations(list);
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : "Failed to load conversations"
      );
    }
  }, []);

  const checkForAppUpdate = useCallback(async (serverUrl: string) => {
    if (Platform.OS !== "android") return;
    try {
      const currentBuild = Number.parseInt(
        Application.nativeBuildVersion ?? "1",
        10
      );
      const remote = await checkAppVersion(serverUrl);
      if (
        remote.build > currentBuild &&
        dismissedBuildRef.current !== remote.build
      ) {
        const cleanBase = serverUrl.trim().replace(/\/+$/, "");
        const fullUrl = remote.url.startsWith("http")
          ? remote.url
          : `${cleanBase}${remote.url}`;
        setUpdateInfo({
          currentBuild,
          remoteBuild: remote.build,
          apkUrl: fullUrl,
        });
      }
    } catch {
      // Non-fatal: ignore update check errors when offline
    }
  }, []);

  useEffect(() => {
    loadSession().then((session) => {
      const cfg = { serverUrl: session.serverUrl, apiSecret: session.token };
      setConfig(cfg);
      setUser(session.user);
      setConfigLoaded(true);
      checkForAppUpdate(session.serverUrl);
      if (session.token) {
        refreshConversations(cfg);
      }
    });
  }, [refreshConversations, checkForAppUpdate]);

  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active" && configLoaded) {
        checkForAppUpdate(config.serverUrl);
      }
    });
    return () => sub.remove();
  }, [config.serverUrl, configLoaded, checkForAppUpdate]);

  const handleLoginSuccess = async (token: string, loggedInUser: AuthUser) => {
    await saveAuthSession(config.serverUrl, token, loggedInUser);
    const nextCfg = { serverUrl: config.serverUrl, apiSecret: token };
    setConfig(nextCfg);
    setUser(loggedInUser);
    setErrorBanner(null);
    await refreshConversations(nextCfg);
  };

  const handleLogout = async () => {
    abortRef.current?.();
    await clearAuthSession();
    setIsStreaming(false);
    setStreamingMsgId(null);
    setActiveConvId(undefined);
    setActiveTitle("myClaude");
    setMessages([]);
    setConversations([]);
    setPendingAttachments([]);
    setErrorBanner(null);
    setUser(null);
    setConfig((prev) => ({ ...prev, apiSecret: "" }));
  };

  const handleSaveConfig = async (newCfg: ServerConfig) => {
    await saveServerUrl(newCfg.serverUrl);
    setConfig(newCfg);
    setErrorBanner(null);
    if (newCfg.apiSecret) {
      await refreshConversations(newCfg);
    }
  };

  const handleSelectConversation = async (id: string) => {
    try {
      setErrorBanner(null);
      const conv = await getConversation(config, id);
      setActiveConvId(conv.id);
      setActiveTitle(conv.title);
      setMessages(conv.messages);
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : "Failed to load conversation"
      );
    }
  };

  const handleNewChat = () => {
    abortRef.current?.();
    setIsStreaming(false);
    setStreamingMsgId(null);
    setActiveConvId(undefined);
    setActiveTitle("New Chat");
    setMessages([]);
    setPendingAttachments([]);
    setErrorBanner(null);
  };

  const handleDeleteConversation = async (id: string) => {
    try {
      await deleteConversation(config, id);
      setConversations((prev) => prev.filter((c) => c.id !== id));
      if (activeConvId === id) {
        handleNewChat();
      }
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : "Failed to delete conversation"
      );
    }
  };

  const queueAndUploadFile = async (file: {
    uri: string;
    name: string;
    mimeType: string;
  }) => {
    setPendingAttachments((prev) => [
      ...prev,
      {
        localUri: file.uri,
        name: file.name,
        mimeType: file.mimeType,
        uploading: true,
      },
    ]);

    try {
      const uploaded = await uploadAttachment(config, file);
      setPendingAttachments((prev) =>
        prev.map((item) =>
          item.localUri === file.uri
            ? { ...item, uploading: false, uploaded }
            : item
        )
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Upload failed";
      setPendingAttachments((prev) =>
        prev.map((item) =>
          item.localUri === file.uri
            ? { ...item, uploading: false, error: msg }
            : item
        )
      );
    }
  };

  const pickImage = async (fromCamera: boolean) => {
    const perm = fromCamera
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (!perm.granted) {
      Alert.alert(
        "Permission needed",
        "Please grant camera/photo access in system settings."
      );
      return;
    }

    const result = fromCamera
      ? await ImagePicker.launchCameraAsync({ quality: 0.85 })
      : await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ["images"],
          quality: 0.85,
        });

    if (result.canceled || !result.assets[0]) return;
    const asset = result.assets[0];
    await queueAndUploadFile({
      uri: asset.uri,
      name: asset.fileName ?? `photo-${Date.now()}.jpg`,
      mimeType: asset.mimeType ?? "image/jpeg",
    });
  };

  const pickDocument = async () => {
    const result = await DocumentPicker.getDocumentAsync({
      copyToCacheDirectory: true,
    });
    if (result.canceled || !result.assets[0]) return;
    const asset = result.assets[0];
    await queueAndUploadFile({
      uri: asset.uri,
      name: asset.name,
      mimeType: asset.mimeType ?? "application/octet-stream",
    });
  };

  const showAttachMenu = () => {
    if (!config.apiSecret) {
      setSettingsOpen(true);
      return;
    }
    setAttachOpen(true);
  };

  const handleAttachPick = (kind: AttachKind) => {
    setAttachOpen(false);
    // shortcut: fixed delay lets the sheet's Modal close before the system picker opens (iOS refuses stacked presentations); switch to Modal onDismiss if pickers ever fail to open.
    setTimeout(() => {
      if (kind === "file") pickDocument();
      else pickImage(kind === "camera");
    }, 300);
  };

  const toggleVoiceRecording = async () => {
    if (!config.apiSecret) {
      setSettingsOpen(true);
      return;
    }

    if (recorderState.isRecording) {
      await audioRecorder.stop();
      const uri = audioRecorder.uri;
      if (uri) {
        await queueAndUploadFile({
          uri,
          name: `voice-${Date.now()}.m4a`,
          mimeType: "audio/mp4",
        });
      }
      return;
    }

    const perm = await AudioModule.requestRecordingPermissionsAsync();
    if (!perm.granted) {
      Alert.alert(
        "Microphone permission",
        "Please allow microphone access to record voice notes."
      );
      return;
    }

    await setAudioModeAsync({
      allowsRecording: true,
      playsInSilentMode: true,
    });
    await audioRecorder.prepareToRecordAsync();
    audioRecorder.record();
  };

  const handleSend = async () => {
    if (!config.apiSecret) {
      setSettingsOpen(true);
      return;
    }

    const trimmed = inputText.trim();
    const readyAttachments = pendingAttachments
      .map((a) => a.uploaded)
      .filter((a): a is NonNullable<typeof a> => Boolean(a));

    if (pendingAttachments.some((a) => a.uploading)) {
      Alert.alert("Uploading", "Please wait for attachments to finish uploading.");
      return;
    }

    if (!trimmed && readyAttachments.length === 0) return;

    setErrorBanner(null);
    setInputText("");
    setPendingAttachments([]);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    let convId = activeConvId;
    try {
      if (!convId) {
        const created = await createConversation(config);
        convId = created.id;
        setActiveConvId(created.id);
      }
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : "Failed to start conversation"
      );
      return;
    }

    const userMsg: Message = {
      id: `local-user-${Date.now()}`,
      role: "user",
      content: trimmed || "(Attachment)",
      attachments: readyAttachments.length > 0 ? readyAttachments : undefined,
      createdAt: new Date().toISOString(),
    };

    const assistantMsgId = `local-assistant-${Date.now()}`;
    const placeholderAssistant: Message = {
      id: assistantMsgId,
      role: "assistant",
      content: "",
      createdAt: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, userMsg, placeholderAssistant]);
    setIsStreaming(true);
    setStreamingMsgId(assistantMsgId);

    abortRef.current = streamMessage(
      config,
      convId,
      {
        text: trimmed,
        attachmentIds: readyAttachments.map((a) => a.id),
      },
      {
        onDelta: (delta) => {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantMsgId
                ? { ...m, content: m.content + delta }
                : m
            )
          );
        },
        onDone: (payload) => {
          setIsStreaming(false);
          setStreamingMsgId(null);
          if (payload.title) {
            setActiveTitle(payload.title);
          }
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantMsgId ? payload.message : m
            )
          );
          refreshConversations(config);
        },
        onError: (errMsg) => {
          setIsStreaming(false);
          setStreamingMsgId(null);
          setErrorBanner(errMsg);
        },
      }
    );
  };

  if (!configLoaded) {
    return (
      <SafeAreaView style={styles.loadingWrap}>
        <AssistantOrb size={72} streaming />
      </SafeAreaView>
    );
  }

  if (!config.apiSecret) {
    return (
      <>
        <StatusBar style="light" />
        <LoginScreen
          serverUrl={config.serverUrl}
          onSuccess={handleLoginSuccess}
          onOpenSettings={() => setSettingsOpen(true)}
        />
        <SettingsModal
          visible={settingsOpen}
          config={config}
          onClose={() => setSettingsOpen(false)}
          onSave={handleSaveConfig}
        />
        {updateInfo && (
          <UpdateModal
            visible
            currentBuild={updateInfo.currentBuild}
            remoteBuild={updateInfo.remoteBuild}
            apkUrl={updateInfo.apkUrl}
            onDismiss={() => {
              dismissedBuildRef.current = updateInfo.remoteBuild;
              setUpdateInfo(null);
            }}
          />
        )}
      </>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={["top", "bottom"]}>
      <StatusBar style="light" />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => setDrawerOpen(true)}
          hitSlop={8}
          style={styles.iconBtn}
          accessibilityLabel="Open conversations"
        >
          <Ionicons name="menu" size={20} color={ClaudeTheme.colors.textPrimary} />
        </TouchableOpacity>

        <View style={styles.titlePill}>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {activeTitle}
          </Text>
        </View>

        <View style={styles.headerRight}>
          <TouchableOpacity
            onPress={handleNewChat}
            hitSlop={8}
            style={styles.iconBtn}
            accessibilityLabel="New chat"
          >
            <Ionicons name="create-outline" size={19} color={ClaudeTheme.colors.textPrimary} />
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setSettingsOpen(true)}
            hitSlop={8}
            style={styles.avatar}
            accessibilityLabel="Server settings"
          >
            <Text style={styles.avatarText}>
              {(user?.email?.[0] ?? "?").toUpperCase()}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {errorBanner && (
        <View style={styles.errorBanner}>
          <Text style={styles.errorText} numberOfLines={2}>
            {errorBanner}
          </Text>
          <TouchableOpacity onPress={() => setErrorBanner(null)}>
            <Ionicons name="close" size={18} color={ClaudeTheme.colors.danger} />
          </TouchableOpacity>
        </View>
      )}

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={Platform.OS === "ios" ? 0 : 0}
      >
        <FlatList
          ref={flatListRef}
          data={messages}
          keyExtractor={(item) => item.id}
          contentContainerStyle={
            messages.length === 0 ? styles.emptyList : styles.listContent
          }
          onContentSizeChange={() =>
            flatListRef.current?.scrollToEnd({ animated: true })
          }
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <AssistantOrb size={132} />
              <Text style={styles.emptyTitle}>
                {user ? `${displayName(user.email)},\n` : ""}What do you want to build?
              </Text>
              <Text style={styles.emptySubtitle}>
                Claude Code on your Oracle workspace
              </Text>
              <View style={styles.starterRow}>
                {STARTERS.map((s) => (
                  <TouchableOpacity
                    key={s.label}
                    style={styles.starterChip}
                    onPress={() => setInputText(s.prompt)}
                  >
                    <Text style={styles.starterText}>{s.label}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          }
          renderItem={({ item }) => (
            <MessageBubble
              message={item}
              isStreaming={isStreaming && item.id === streamingMsgId}
            />
          )}
        />

        {/* Pending attachments bar */}
        {pendingAttachments.length > 0 && (
          <View style={styles.pendingBar}>
            {pendingAttachments.map((att) => (
              <View key={att.localUri} style={styles.pendingChip}>
                {att.uploading ? (
                  <ActivityIndicator size="small" color={ClaudeTheme.colors.accent} />
                ) : (
                  <Ionicons
                    name={att.error ? "alert-circle" : "attach"}
                    size={14}
                    color={att.error ? ClaudeTheme.colors.danger : ClaudeTheme.colors.accent}
                  />
                )}
                <Text style={styles.pendingName} numberOfLines={1}>
                  {att.name}
                </Text>
                <TouchableOpacity
                  onPress={() =>
                    setPendingAttachments((prev) =>
                      prev.filter((p) => p.localUri !== att.localUri)
                    )
                  }
                >
                  <Ionicons name="close-circle" size={16} color={ClaudeTheme.colors.textMuted} />
                </TouchableOpacity>
              </View>
            ))}
          </View>
        )}

        {/* Composer: input card with actions row underneath */}
        <View style={styles.composer}>
          <TextInput
            style={styles.input}
            value={inputText}
            onChangeText={setInputText}
            placeholder={
              recorderState.isRecording
                ? "Recording voice note..."
                : "Ask Claude anything..."
            }
            placeholderTextColor={ClaudeTheme.colors.textMuted}
            multiline
            maxLength={12000}
            editable={!isStreaming}
          />

          <View style={styles.composerActions}>
            <TouchableOpacity
              onPress={showAttachMenu}
              style={styles.composerIconBtn}
              disabled={isStreaming}
              accessibilityLabel="Attach"
            >
              <Ionicons name="add" size={22} color={ClaudeTheme.colors.textSecondary} />
            </TouchableOpacity>

            <TouchableOpacity
              onPress={toggleVoiceRecording}
              style={[
                styles.composerIconBtn,
                recorderState.isRecording && styles.recordingBtn,
              ]}
              disabled={isStreaming}
              accessibilityLabel={recorderState.isRecording ? "Stop recording" : "Record voice note"}
            >
              <Ionicons
                name={recorderState.isRecording ? "stop" : "mic-outline"}
                size={19}
                color={
                  recorderState.isRecording
                    ? ClaudeTheme.colors.textPrimary
                    : ClaudeTheme.colors.textSecondary
                }
              />
            </TouchableOpacity>

            <View style={styles.flex} />

            {isStreaming ? (
              <TouchableOpacity
                onPress={() => {
                  abortRef.current?.();
                  setIsStreaming(false);
                  setStreamingMsgId(null);
                }}
                style={[styles.sendBtn, styles.stopBtn]}
                accessibilityLabel="Stop"
              >
                <Ionicons name="stop" size={16} color={ClaudeTheme.colors.textPrimary} />
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                onPress={handleSend}
                style={styles.sendBtn}
                accessibilityLabel="Send"
              >
                <Ionicons name="arrow-up" size={20} color={ClaudeTheme.colors.onButtonPrimary} />
              </TouchableOpacity>
            )}
          </View>
        </View>
      </KeyboardAvoidingView>

      <HistoryDrawer
        visible={drawerOpen}
        conversations={conversations}
        activeId={activeConvId}
        user={user}
        onClose={() => setDrawerOpen(false)}
        onSelect={handleSelectConversation}
        onNewChat={handleNewChat}
        onDelete={handleDeleteConversation}
        onOpenSettings={() => setSettingsOpen(true)}
        onLogout={handleLogout}
      />

      <SettingsModal
        visible={settingsOpen}
        config={config}
        onClose={() => setSettingsOpen(false)}
        onSave={handleSaveConfig}
      />

      <AttachSheet
        visible={attachOpen}
        onClose={() => setAttachOpen(false)}
        onPick={handleAttachPick}
      />

      {updateInfo && (
        <UpdateModal
          visible
          currentBuild={updateInfo.currentBuild}
          remoteBuild={updateInfo.remoteBuild}
          apkUrl={updateInfo.apkUrl}
          onDismiss={() => {
            dismissedBuildRef.current = updateInfo.remoteBuild;
            setUpdateInfo(null);
          }}
        />
      )}
    </SafeAreaView>
  );
}

// "jane.doe38@x.com" -> "Jane"
function displayName(email: string): string {
  const first = email.split("@")[0].replace(/\d+/g, "").split(/[._-]/)[0] ?? "";
  return first ? first[0].toUpperCase() + first.slice(1) : "Hi";
}

export default function App() {
  return (
    <SafeAreaProvider>
      <ChatScreen />
    </SafeAreaProvider>
  );
}

const C = ClaudeTheme.colors;

const styles = StyleSheet.create({
  flex: { flex: 1 },
  loadingWrap: {
    flex: 1,
    backgroundColor: C.bgCanvas,
    justifyContent: "center",
    alignItems: "center",
  },
  container: {
    flex: 1,
    backgroundColor: C.bgCanvas,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 10,
  },
  titlePill: {
    flex: 1,
    alignItems: "center",
  },
  headerTitle: {
    maxWidth: "100%",
    color: C.textPrimary,
    fontSize: 15,
    fontWeight: "500",
    backgroundColor: C.bgSurface,
    borderWidth: 1,
    borderColor: C.borderSubtle,
    borderRadius: ClaudeTheme.radii.pill,
    overflow: "hidden",
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  headerRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: C.bgSurface,
    justifyContent: "center",
    alignItems: "center",
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: "center",
    alignItems: "center",
    backgroundImage: `linear-gradient(135deg, ${ClaudeTheme.orb.cyan}, ${ClaudeTheme.orb.violet} 50%, ${ClaudeTheme.orb.pink})`,
  },
  avatarText: {
    color: C.onButtonPrimary,
    fontSize: 16,
    fontWeight: "700",
  },
  errorBanner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: C.dangerBg,
    borderRadius: ClaudeTheme.radii.md,
    marginHorizontal: 14,
    marginBottom: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 10,
  },
  errorText: {
    flex: 1,
    color: C.danger,
    fontSize: 13,
  },
  listContent: {
    paddingVertical: 12,
  },
  emptyList: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 28,
  },
  emptyState: {
    alignItems: "center",
    gap: 14,
  },
  emptyTitle: {
    marginTop: 40,
    color: C.textPrimary,
    fontSize: 26,
    lineHeight: 34,
    fontWeight: "400",
    letterSpacing: -0.3,
    textAlign: "center",
  },
  emptySubtitle: {
    color: C.textMuted,
    fontSize: 14,
    textAlign: "center",
  },
  starterRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 8,
    marginTop: 8,
  },
  starterChip: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: ClaudeTheme.radii.pill,
    backgroundColor: C.bgSurface,
    borderWidth: 1,
    borderColor: C.bgSurface,
  },
  starterText: {
    color: C.textPrimary,
    fontSize: 14.5,
  },
  pendingBar: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  pendingChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: C.bgSurface,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: ClaudeTheme.radii.pill,
    maxWidth: 200,
  },
  pendingName: {
    color: C.textSecondary,
    fontSize: 12,
    maxWidth: 130,
  },
  composer: {
    marginHorizontal: 12,
    marginBottom: 8,
    marginTop: 4,
    padding: 8,
    borderRadius: ClaudeTheme.radii.lg,
    borderWidth: 1,
    borderColor: C.borderSubtle,
    backgroundColor: C.bgSurface,
  },
  input: {
    minHeight: 40,
    maxHeight: 140,
    color: C.textPrimary,
    paddingHorizontal: 10,
    paddingTop: 8,
    paddingBottom: 6,
    fontSize: 16,
  },
  composerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  composerIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: C.bgUserBubble,
    justifyContent: "center",
    alignItems: "center",
  },
  recordingBtn: {
    backgroundColor: C.danger,
  },
  sendBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: C.buttonPrimary,
    justifyContent: "center",
    alignItems: "center",
  },
  stopBtn: {
    backgroundColor: C.danger,
  },
});
