import { Ionicons } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import * as Haptics from "expo-haptics";
import React, { useMemo, useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import Animated, { FadeIn, useReducedMotion } from "react-native-reanimated";
import { ClaudeTheme } from "../theme";
import type { Message } from "../types";
import { AssistantOrb } from "./AssistantOrb";

interface Props {
  message: Message;
  isStreaming?: boolean;
}

interface Segment {
  type: "text" | "code";
  lang?: string;
  content: string;
}

function splitCodeBlocks(text: string): Segment[] {
  const segments: Segment[] = [];
  const regex = /```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      segments.push({
        type: "text",
        content: text.slice(lastIndex, match.index),
      });
    }
    segments.push({
      type: "code",
      lang: match[1] || "code",
      content: match[2].replace(/\n$/, ""),
    });
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < text.length) {
    segments.push({
      type: "text",
      content: text.slice(lastIndex),
    });
  }

  return segments.length > 0 ? segments : [{ type: "text", content: text }];
}

export function MessageBubble({ message, isStreaming }: Props) {
  const isUser = message.role === "user";
  const reducedMotion = useReducedMotion();
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const segments = useMemo(
    () => splitCodeBlocks(message.content),
    [message.content]
  );

  const copyText = async (text: string, key: string) => {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    await Clipboard.setStringAsync(text);
    setCopiedId(key);
    setTimeout(() => setCopiedId((prev) => (prev === key ? null : prev)), 1500);
  };

  if (isUser) {
    return (
      <Animated.View
        entering={reducedMotion ? undefined : FadeIn.duration(160)}
        style={styles.userRow}
      >
        <View style={styles.userBubble}>
          {message.attachments && message.attachments.length > 0 && (
            <View style={styles.attachmentsWrap}>
              {message.attachments.map((att) => (
                <View key={att.id} style={styles.attChip}>
                  <Ionicons
                    name={
                      att.mimeType.startsWith("image/")
                        ? "image-outline"
                        : att.mimeType.startsWith("audio/")
                        ? "mic-outline"
                        : "document-outline"
                    }
                    size={13}
                    color={ClaudeTheme.colors.accent}
                  />
                  <Text style={styles.attText} numberOfLines={1}>
                    {att.originalName}
                  </Text>
                </View>
              ))}
            </View>
          )}
          <Text style={styles.userText} selectable>
            {message.content}
          </Text>
        </View>
      </Animated.View>
    );
  }

  return (
    <Animated.View
      entering={reducedMotion ? undefined : FadeIn.duration(180)}
      style={styles.assistantRow}
    >
      <View style={styles.assistantHeader}>
        <View style={styles.assistantBrand}>
          <AssistantOrb size={20} streaming={Boolean(isStreaming)} />
          <Text style={styles.assistantLabel}>Claude</Text>
          {isStreaming && (
            <Text style={styles.statusText}>
              {message.content.length === 0 ? "Thinking…" : "Writing…"}
            </Text>
          )}
        </View>
        {!isStreaming && message.content.length > 0 && (
          <TouchableOpacity
            onPress={() => copyText(message.content, "full")}
            hitSlop={10}
            style={styles.copyIconBtn}
          >
            <Ionicons
              name={copiedId === "full" ? "checkmark" : "copy-outline"}
              size={15}
              color={
                copiedId === "full"
                  ? ClaudeTheme.colors.accent
                  : ClaudeTheme.colors.textMuted
              }
            />
          </TouchableOpacity>
        )}
      </View>

      <View style={styles.assistantBody}>
        {message.content.length > 0 && segments.map((seg, idx) =>
          seg.type === "code" ? (
            <View key={idx} style={styles.codeBlock}>
              <View style={styles.codeHeader}>
                <Text style={styles.codeLang}>{seg.lang}</Text>
                <TouchableOpacity
                  onPress={() => copyText(seg.content, `code-${idx}`)}
                  style={styles.codeCopyBtn}
                  hitSlop={6}
                >
                  <Ionicons
                    name={
                      copiedId === `code-${idx}` ? "checkmark" : "copy-outline"
                    }
                    size={13}
                    color={
                      copiedId === `code-${idx}`
                        ? ClaudeTheme.colors.accent
                        : ClaudeTheme.colors.textSecondary
                    }
                  />
                  <Text style={styles.codeCopyText}>
                    {copiedId === `code-${idx}` ? "Copied" : "Copy"}
                  </Text>
                </TouchableOpacity>
              </View>
              <Text style={styles.codeText} selectable>
                {seg.content}
              </Text>
            </View>
          ) : (
            <Text key={idx} style={styles.assistantText} selectable>
              {seg.content}
            </Text>
          )
        )}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  userRow: {
    marginVertical: 8,
    paddingHorizontal: 16,
    flexDirection: "row",
    justifyContent: "flex-end",
  },
  userBubble: {
    maxWidth: "84%",
    backgroundColor: ClaudeTheme.colors.bgUserBubble,
    borderRadius: 22,
    borderBottomRightRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 11,
  },
  userText: {
    color: ClaudeTheme.colors.textPrimary,
    fontSize: 15.5,
    lineHeight: 22,
  },
  assistantRow: {
    marginVertical: 10,
    paddingHorizontal: 18,
  },
  assistantHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 6,
  },
  assistantBrand: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  assistantLabel: {
    color: ClaudeTheme.colors.textSecondary,
    fontSize: 13,
    fontWeight: "500",
    letterSpacing: 0.1,
  },
  copyIconBtn: {
    padding: 2,
  },
  // Live status beside the name; the header orb is the only activity indicator.
  statusText: {
    color: ClaudeTheme.colors.textMuted,
    fontSize: 13,
  },
  assistantBody: {
    paddingLeft: 2,
  },
  assistantText: {
    color: ClaudeTheme.colors.textPrimary,
    fontSize: 16,
    lineHeight: 24,
  },
  attachmentsWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginBottom: 8,
  },
  attChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: ClaudeTheme.colors.bgSurface,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: ClaudeTheme.radii.pill,
    maxWidth: 210,
  },
  attText: {
    color: ClaudeTheme.colors.textSecondary,
    fontSize: 12,
  },
  codeBlock: {
    marginVertical: 8,
    backgroundColor: ClaudeTheme.colors.bgCode,
    borderRadius: ClaudeTheme.radii.md,
    borderWidth: 1,
    borderColor: ClaudeTheme.colors.borderSubtle,
    overflow: "hidden",
  },
  codeHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 7,
    backgroundColor: ClaudeTheme.colors.bgCodeHeader,
    borderBottomWidth: 1,
    borderBottomColor: ClaudeTheme.colors.borderSubtle,
  },
  codeLang: {
    color: ClaudeTheme.colors.textMuted,
    fontSize: 11.5,
    fontWeight: "600",
    textTransform: "lowercase",
  },
  codeCopyBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  codeCopyText: {
    color: ClaudeTheme.colors.textSecondary,
    fontSize: 11.5,
  },
  codeText: {
    color: ClaudeTheme.colors.textPrimary,
    fontSize: 13,
    lineHeight: 19,
    padding: 12,
    fontFamily: ClaudeTheme.fonts.mono,
  },
});
