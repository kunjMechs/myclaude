import { Ionicons } from "@expo/vector-icons";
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
  createConversation,
  deleteConversation,
  getConversation,
  listConversations,
  streamMessage,
  uploadAttachment,
} from "./src/api";
import { ClaudeSpark } from "./src/components/ClaudeSpark";
import { HistoryDrawer } from "./src/components/HistoryDrawer";
import { LoginScreen } from "./src/components/LoginScreen";
import { MessageBubble } from "./src/components/MessageBubble";
import { SettingsModal } from "./src/components/SettingsModal";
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
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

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

  useEffect(() => {
    loadSession().then((session) => {
      const cfg = { serverUrl: session.serverUrl, apiSecret: session.token };
      setConfig(cfg);
      setUser(session.user);
      setConfigLoaded(true);
      if (session.token) {
        refreshConversations(cfg);
      }
    });
  }, [refreshConversations]);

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
    Alert.alert("Attach to message", undefined, [
      { text: "Photo Library", onPress: () => pickImage(false) },
      { text: "Take Photo", onPress: () => pickImage(true) },
      { text: "Document / File", onPress: pickDocument },
      { text: "Cancel", style: "cancel" },
    ]);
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
        <ActivityIndicator size="large" color="#3b82f6" />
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
          hitSlop={10}
          style={styles.iconBtn}
        >
          <Ionicons name="menu" size={24} color="#f3f4f6" />
        </TouchableOpacity>

        <Text style={styles.headerTitle} numberOfLines={1}>
          {activeTitle}
        </Text>

        <View style={styles.headerRight}>
          <TouchableOpacity
            onPress={handleNewChat}
            hitSlop={10}
            style={styles.iconBtn}
          >
            <Ionicons name="create-outline" size={22} color="#f3f4f6" />
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setSettingsOpen(true)}
            hitSlop={10}
            style={styles.iconBtn}
          >
            <Ionicons name="settings-outline" size={22} color="#f3f4f6" />
          </TouchableOpacity>
        </View>
      </View>

      {errorBanner && (
        <View style={styles.errorBanner}>
          <Text style={styles.errorText} numberOfLines={2}>
            {errorBanner}
          </Text>
          <TouchableOpacity onPress={() => setErrorBanner(null)}>
            <Ionicons name="close" size={18} color="#fecaca" />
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
              <ClaudeSpark size={42} />
              <Text style={styles.emptyTitle}>How can I help you today?</Text>
              <Text style={styles.emptySubtitle}>
                Connected to Claude Code on your Oracle workspace.
              </Text>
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
                  <ActivityIndicator size="small" color="#93c5fd" />
                ) : (
                  <Ionicons
                    name={att.error ? "alert-circle" : "attach"}
                    size={14}
                    color={att.error ? "#f87171" : "#93c5fd"}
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
                  <Ionicons name="close-circle" size={16} color="#9ca3af" />
                </TouchableOpacity>
              </View>
            ))}
          </View>
        )}

        {/* Composer */}
        <View style={styles.composer}>
          <TouchableOpacity
            onPress={showAttachMenu}
            style={styles.composerIconBtn}
            disabled={isStreaming}
          >
            <Ionicons name="add" size={24} color="#d1d5db" />
          </TouchableOpacity>

          <TouchableOpacity
            onPress={toggleVoiceRecording}
            style={[
              styles.composerIconBtn,
              recorderState.isRecording && styles.recordingBtn,
            ]}
            disabled={isStreaming}
          >
            <Ionicons
              name={recorderState.isRecording ? "stop" : "mic-outline"}
              size={20}
              color={recorderState.isRecording ? "#ffffff" : "#d1d5db"}
            />
          </TouchableOpacity>

          <TextInput
            style={styles.input}
            value={inputText}
            onChangeText={setInputText}
            placeholder={
              recorderState.isRecording
                ? "Recording voice note..."
                : "Ask Claude anything..."
            }
            placeholderTextColor="#6b7280"
            multiline
            maxLength={12000}
            editable={!isStreaming}
          />

          {isStreaming ? (
            <TouchableOpacity
              onPress={() => {
                abortRef.current?.();
                setIsStreaming(false);
                setStreamingMsgId(null);
              }}
              style={[styles.sendBtn, styles.stopBtn]}
            >
              <Ionicons name="stop" size={18} color="#ffffff" />
            </TouchableOpacity>
          ) : (
            <TouchableOpacity onPress={handleSend} style={styles.sendBtn}>
              <Ionicons name="arrow-up" size={20} color="#ffffff" />
            </TouchableOpacity>
          )}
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
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <ChatScreen />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  loadingWrap: {
    flex: 1,
    backgroundColor: ClaudeTheme.colors.bgCanvas,
    justifyContent: "center",
    alignItems: "center",
  },
  container: {
    flex: 1,
    backgroundColor: ClaudeTheme.colors.bgCanvas,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: ClaudeTheme.colors.borderSubtle,
  },
  headerTitle: {
    flex: 1,
    color: ClaudeTheme.colors.textPrimary,
    fontSize: 16,
    fontWeight: "600",
    marginHorizontal: 10,
  },
  headerRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  iconBtn: {
    padding: 6,
  },
  errorBanner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: ClaudeTheme.colors.dangerBg,
    borderBottomWidth: 1,
    borderBottomColor: ClaudeTheme.colors.danger,
    paddingHorizontal: 14,
    paddingVertical: 8,
    gap: 10,
  },
  errorText: {
    flex: 1,
    color: "#fecaca",
    fontSize: 13,
  },
  listContent: {
    paddingVertical: 12,
  },
  emptyList: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 32,
  },
  emptyState: {
    alignItems: "center",
    gap: 12,
  },
  emptyTitle: {
    color: ClaudeTheme.colors.textPrimary,
    fontSize: 25,
    fontWeight: "500",
    fontFamily: ClaudeTheme.fonts.serif,
    textAlign: "center",
  },
  emptySubtitle: {
    color: ClaudeTheme.colors.textMuted,
    fontSize: 14,
    textAlign: "center",
    lineHeight: 20,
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
    backgroundColor: ClaudeTheme.colors.bgSurface,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: ClaudeTheme.colors.borderSubtle,
    maxWidth: 200,
  },
  pendingName: {
    color: ClaudeTheme.colors.textSecondary,
    fontSize: 12,
    maxWidth: 130,
  },
  composer: {
    flexDirection: "row",
    alignItems: "flex-end",
    marginHorizontal: 12,
    marginBottom: 8,
    marginTop: 4,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 26,
    borderWidth: 1,
    borderColor: ClaudeTheme.colors.borderStrong,
    backgroundColor: ClaudeTheme.colors.bgElevated,
    gap: 6,
  },
  composerIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: ClaudeTheme.colors.bgSurface,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 1,
  },
  recordingBtn: {
    backgroundColor: ClaudeTheme.colors.danger,
  },
  input: {
    flex: 1,
    minHeight: 38,
    maxHeight: 120,
    color: ClaudeTheme.colors.textPrimary,
    paddingHorizontal: 8,
    paddingVertical: 8,
    fontSize: 15.5,
  },
  sendBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: ClaudeTheme.colors.accentTerracotta,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 1,
  },
  stopBtn: {
    backgroundColor: ClaudeTheme.colors.danger,
  },
});
