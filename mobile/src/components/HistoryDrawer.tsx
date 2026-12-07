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
import type { AuthUser, ConversationSummary } from "../types";

interface Props {
  visible: boolean;
  conversations: ConversationSummary[];
  activeId?: string;
  user: AuthUser | null;
  onClose: () => void;
  onSelect: (id: string) => void;
  onNewChat: () => void;
  onDelete: (id: string) => void;
  onOpenSettings: () => void;
  onLogout: () => void;
}

export function HistoryDrawer({
  visible,
  conversations,
  activeId,
  user,
  onClose,
  onSelect,
  onNewChat,
  onDelete,
  onOpenSettings,
  onLogout,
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
              <Ionicons name="close" size={24} color="#e5e7eb" />
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            style={styles.newBtn}
            onPress={() => {
              onNewChat();
              onClose();
            }}
          >
            <Ionicons name="add-circle-outline" size={20} color="#fff" />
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
                    <Ionicons name="trash-outline" size={18} color="#9ca3af" />
                  </TouchableOpacity>
                </TouchableOpacity>
              );
            }}
          />

          <View style={styles.footer}>
            {user && (
              <Text style={styles.userEmail} numberOfLines={1}>
                {user.email} ({user.role})
              </Text>
            )}
            <TouchableOpacity
              style={styles.settingsBtn}
              onPress={() => {
                onClose();
                onOpenSettings();
              }}
            >
              <Ionicons name="settings-outline" size={20} color="#d1d5db" />
              <Text style={styles.settingsText}>Server Settings</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.logoutBtn}
              onPress={() => {
                onClose();
                onLogout();
              }}
            >
              <Ionicons name="log-out-outline" size={20} color="#fca5a5" />
              <Text style={styles.logoutText}>Sign Out</Text>
            </TouchableOpacity>
          </View>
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
    borderRightWidth: 1,
    borderRightColor: ClaudeTheme.colors.borderSubtle,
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
    fontSize: 21,
    fontWeight: "600",
    fontFamily: ClaudeTheme.fonts.serif,
  },
  newBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: ClaudeTheme.colors.accentTerracotta,
    paddingVertical: 12,
    borderRadius: 14,
    marginBottom: 14,
  },
  newBtnText: {
    color: "#ffffff",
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
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 12,
    marginBottom: 6,
    backgroundColor: ClaudeTheme.colors.bgSurface,
  },
  itemActive: {
    borderWidth: 1,
    borderColor: ClaudeTheme.colors.accentTerracotta,
    backgroundColor: "#2B2623",
  },
  itemBody: {
    flex: 1,
    marginRight: 8,
  },
  itemTitle: {
    color: ClaudeTheme.colors.textPrimary,
    fontSize: 14,
    fontWeight: "600",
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
    borderTopWidth: 1,
    borderTopColor: ClaudeTheme.colors.borderSubtle,
    paddingTop: 10,
    paddingBottom: 6,
  },
  userEmail: {
    color: ClaudeTheme.colors.textMuted,
    fontSize: 12,
    marginBottom: 6,
  },
  settingsBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 10,
  },
  settingsText: {
    color: ClaudeTheme.colors.textSecondary,
    fontSize: 15,
    fontWeight: "500",
  },
  logoutBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 10,
  },
  logoutText: {
    color: "#fca5a5",
    fontSize: 15,
    fontWeight: "500",
  },
});
