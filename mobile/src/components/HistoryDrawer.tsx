import { Ionicons } from "@expo/vector-icons";
import React from "react";
import {
  FlatList,
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ClaudeTheme } from "../theme";
import type { AuthUser, ConversationSummary, ServerConfig } from "../types";
import { UserAvatar, userDisplayName } from "./UserAvatar";

interface Props {
  visible: boolean;
  conversations: ConversationSummary[];
  activeId?: string;
  user: AuthUser | null;
  config: ServerConfig;
  onClose: () => void;
  onSelect: (id: string) => void;
  onNewChat: () => void;
  onDelete: (id: string) => void;
  onOpenSettings: () => void;
}

export function HistoryDrawer({
  visible,
  conversations,
  activeId,
  user,
  config,
  onClose,
  onSelect,
  onNewChat,
  onDelete,
  onOpenSettings,
}: Props) {
  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <SafeAreaView style={styles.drawer}>
          <View style={styles.topRow}>
            <Text style={styles.title}>Conversations</Text>
            <TouchableOpacity onPress={onClose} hitSlop={10}>
              <Ionicons name="close" size={22} color={ClaudeTheme.colors.textPrimary} />
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            style={styles.newBtn}
            onPress={() => {
              onNewChat();
              onClose();
            }}
          >
            <Ionicons name="add" size={20} color={ClaudeTheme.colors.onButtonPrimary} />
            <Text style={styles.newBtnText}>New Chat</Text>
          </TouchableOpacity>

          <FlatList
            data={conversations}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.listContent}
            ListEmptyComponent={
              <Text style={styles.emptyText}>No conversations yet.</Text>
            }
            renderItem={({ item }) => {
              const isActive = item.id === activeId;
              return (
                <TouchableOpacity
                  style={[styles.item, isActive && styles.itemActive]}
                  onPress={() => {
                    onSelect(item.id);
                    onClose();
                  }}
                >
                  <View style={styles.itemBody}>
                    <Text style={styles.itemTitle} numberOfLines={1}>
                      {item.title}
                    </Text>
                    {item.lastMessagePreview ? (
                      <Text style={styles.itemPreview} numberOfLines={1}>
                        {item.lastMessagePreview}
                      </Text>
                    ) : null}
                  </View>
                  <TouchableOpacity
                    onPress={() => onDelete(item.id)}
                    hitSlop={10}
                    style={styles.deleteBtn}
                  >
                    <Ionicons name="trash-outline" size={17} color={ClaudeTheme.colors.textMuted} />
                  </TouchableOpacity>
                </TouchableOpacity>
              );
            }}
          />

          <TouchableOpacity
            style={styles.footer}
            onPress={() => {
              onClose();
              onOpenSettings();
            }}
            accessibilityLabel="Profile and settings"
          >
            <UserAvatar user={user} config={config} size={40} />
            <View style={styles.footerText}>
              <Text style={styles.footerName} numberOfLines={1}>
                {userDisplayName(user)}
              </Text>
              <Text style={styles.footerSub} numberOfLines={1}>
                {user?.username ? `@${user.username}` : user?.email}
              </Text>
            </View>
            <Ionicons name="settings-outline" size={19} color={ClaudeTheme.colors.textSecondary} />
          </TouchableOpacity>
        </SafeAreaView>
        <TouchableOpacity style={styles.outside} onPress={onClose} />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    flexDirection: "row",
    backgroundColor: "rgba(0,0,0,0.62)",
  },
  drawer: {
    width: "82%",
    maxWidth: 340,
    backgroundColor: ClaudeTheme.colors.bgElevated,
    borderTopRightRadius: ClaudeTheme.radii.lg,
    borderBottomRightRadius: ClaudeTheme.radii.lg,
    paddingHorizontal: 16,
  },
  outside: {
    flex: 1,
  },
  topRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 14,
  },
  title: {
    color: ClaudeTheme.colors.textPrimary,
    fontSize: 22,
    fontWeight: "500",
    letterSpacing: -0.3,
    fontFamily: ClaudeTheme.fonts.sans,
  },
  newBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: ClaudeTheme.colors.buttonPrimary,
    paddingVertical: 13,
    borderRadius: ClaudeTheme.radii.pill,
    marginBottom: 14,
  },
  newBtnText: {
    color: ClaudeTheme.colors.onButtonPrimary,
    fontSize: 15,
    fontWeight: "600",
  },
  listContent: {
    paddingBottom: 16,
  },
  emptyText: {
    color: ClaudeTheme.colors.textMuted,
    textAlign: "center",
    marginTop: 24,
  },
  item: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 13,
    paddingHorizontal: 14,
    borderRadius: ClaudeTheme.radii.md,
    marginBottom: 6,
    borderWidth: 1,
    borderColor: "transparent",
  },
  itemActive: {
    backgroundColor: ClaudeTheme.colors.bgSurface,
    borderColor: ClaudeTheme.colors.borderStrong,
  },
  itemBody: {
    flex: 1,
    marginRight: 8,
  },
  itemTitle: {
    color: ClaudeTheme.colors.textPrimary,
    fontSize: 14.5,
    fontWeight: "500",
  },
  itemPreview: {
    color: ClaudeTheme.colors.textMuted,
    fontSize: 12,
    marginTop: 2,
  },
  deleteBtn: {
    padding: 4,
  },
  footer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderTopWidth: 1,
    borderTopColor: ClaudeTheme.colors.borderSubtle,
    paddingTop: 14,
    paddingBottom: 10,
  },
  footerText: {
    flex: 1,
  },
  footerName: {
    color: ClaudeTheme.colors.textPrimary,
    fontSize: 15,
    fontWeight: "500",
  },
  footerSub: {
    color: ClaudeTheme.colors.textMuted,
    fontSize: 12.5,
    marginTop: 1,
  },
});
