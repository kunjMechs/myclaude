import { Ionicons } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import React, { useMemo, useState } from "react";
import {
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import type { Message } from "../types";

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
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const segments = useMemo(
    () => splitCodeBlocks(message.content),
    [message.content]
  );

  const copyText = async (text: string, key: string) => {
    await Clipboard.setStringAsync(text);
    setCopiedId(key);
    setTimeout(() => setCopiedId((prev) => (prev === key ? null : prev)), 1500);
  };

  return (
    <View style={[styles.row, isUser ? styles.rowUser : styles.rowAssistant]}>
      <View
        style={[
          styles.bubble,
          isUser ? styles.bubbleUser : styles.bubbleAssistant,
        ]}
      >
        <View style={styles.headerRow}>
          <Text style={styles.roleLabel}>{isUser ? "You" : "Claude"}</Text>
          {!isStreaming && message.content.length > 0 && (
            <TouchableOpacity
              onPress={() => copyText(message.content, "full")}
              hitSlop={8}
            >
              <Ionicons
                name={copiedId === "full" ? "checkmark" : "copy-outline"}
                size={14}
                color="#9ca3af"
              />
            </TouchableOpacity>
          )}
        </View>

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
                  color="#93c5fd"
                />
                <Text style={styles.attText} numberOfLines={1}>
                  {att.originalName}
                </Text>
              </View>
            ))}
          </View>
        )}

        {segments.map((seg, idx) =>
          seg.type === "code" ? (
            <View key={idx} style={styles.codeBlock}>
              <View style={styles.codeHeader}>
                <Text style={styles.codeLang}>{seg.lang}</Text>
                <TouchableOpacity
                  onPress={() => copyText(seg.content, `code-${idx}`)}
                  style={styles.codeCopyBtn}
                >
                  <Ionicons
                    name={
                      copiedId === `code-${idx}` ? "checkmark" : "copy-outline"
                    }
                    size={13}
                    color="#d1d5db"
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
            <Text
              key={idx}
              style={[styles.bodyText, isUser && styles.bodyTextUser]}
              selectable
            >
              {seg.content}
              {isStreaming && idx === segments.length - 1 ? " ▍" : ""}
            </Text>
          )
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    marginVertical: 6,
    paddingHorizontal: 12,
    flexDirection: "row",
  },
  rowUser: {
    justifyContent: "flex-end",
  },
  rowAssistant: {
    justifyContent: "flex-start",
  },
  bubble: {
    maxWidth: "88%",
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  bubbleUser: {
    backgroundColor: "#2563eb",
    borderBottomRightRadius: 4,
  },
  bubbleAssistant: {
    backgroundColor: "#1e222b",
    borderBottomLeftRadius: 4,
    borderWidth: 1,
    borderColor: "#2d3340",
  },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 4,
    gap: 12,
  },
  roleLabel: {
    fontSize: 11,
    fontWeight: "600",
    color: "#9ca3af",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  bodyText: {
    color: "#f3f4f6",
    fontSize: 15,
    lineHeight: 22,
  },
  bodyTextUser: {
    color: "#ffffff",
  },
  attachmentsWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginBottom: 6,
  },
  attChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "rgba(15, 23, 42, 0.55)",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    maxWidth: 200,
  },
  attText: {
    color: "#e5e7eb",
    fontSize: 12,
  },
  codeBlock: {
    marginVertical: 6,
    backgroundColor: "#0d1117",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#30363d",
    overflow: "hidden",
  },
  codeHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: "#161b22",
    borderBottomWidth: 1,
    borderBottomColor: "#30363d",
  },
  codeLang: {
    color: "#8b949e",
    fontSize: 11,
    fontWeight: "600",
    textTransform: "lowercase",
  },
  codeCopyBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  codeCopyText: {
    color: "#d1d5db",
    fontSize: 11,
  },
  codeText: {
    color: "#e6edf3",
    fontSize: 13,
    lineHeight: 19,
    padding: 10,
    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
  },
});
