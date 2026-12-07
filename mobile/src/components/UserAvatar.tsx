import React, { useState } from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import { ClaudeTheme } from "../theme";
import type { AuthUser, ServerConfig } from "../types";

interface Props {
  user: AuthUser | null;
  config: ServerConfig;
  size?: number;
}

const { orb, colors } = ClaudeTheme;
const GRADIENT = `linear-gradient(135deg, ${orb.cyan}, ${orb.violet} 50%, ${orb.pink})`;

export function userDisplayName(user: AuthUser | null): string {
  if (!user) return "";
  if (user.displayName) return user.displayName;
  // "jane.doe38@x.com" -> "Jane"
  const first = user.email.split("@")[0].replace(/\d+/g, "").split(/[._-]/)[0] ?? "";
  return first ? first[0].toUpperCase() + first.slice(1) : user.email;
}

/** Profile photo when set (auth-protected URL), else gradient circle with the initial. */
export function UserAvatar({ user, config, size = 40 }: Props) {
  // Remember the URL that failed, so a new upload retries automatically.
  const [failedUri, setFailedUri] = useState<string | null>(null);
  const round = { width: size, height: size, borderRadius: size / 2 };
  const uri = user?.avatarUrl ? `${config.serverUrl.replace(/\/+$/, "")}${user.avatarUrl}` : null;

  if (uri && uri !== failedUri) {
    return (
      <Image
        source={{ uri, headers: { Authorization: `Bearer ${config.apiSecret}` } }}
        style={[round, styles.image]}
        onError={() => setFailedUri(uri)}
        accessibilityIgnoresInvertColors
      />
    );
  }

  const initial = (userDisplayName(user)[0] ?? "?").toUpperCase();
  return (
    <View style={[round, styles.center, { backgroundImage: GRADIENT }]}>
      <Text style={[styles.initial, { fontSize: size * 0.4 }]}>{initial}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  image: { backgroundColor: colors.bgSurface },
  center: { alignItems: "center", justifyContent: "center" },
  initial: { color: colors.onButtonPrimary, fontWeight: "700" },
});
