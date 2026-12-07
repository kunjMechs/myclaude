import * as SecureStore from "expo-secure-store";
import type { AuthUser, ServerConfig } from "./types";

const KEY_SERVER_URL = "myclaude_server_url";
const KEY_AUTH_TOKEN = "myclaude_auth_token";
const KEY_AUTH_USER = "myclaude_auth_user";

export const DEFAULT_SERVER_URL =
  process.env.EXPO_PUBLIC_SERVER_URL ?? "https://137-23-38-12.sslip.io:6060/myclaude";

export interface StoredSession {
  serverUrl: string;
  token: string;
  user: AuthUser | null;
}

export async function loadSession(): Promise<StoredSession> {
  const [serverUrl, token, userJson] = await Promise.all([
    SecureStore.getItemAsync(KEY_SERVER_URL),
    SecureStore.getItemAsync(KEY_AUTH_TOKEN),
    SecureStore.getItemAsync(KEY_AUTH_USER),
  ]);

  let user: AuthUser | null = null;
  if (userJson) {
    try {
      user = JSON.parse(userJson) as AuthUser;
    } catch {
      user = null;
    }
  }

  return {
    serverUrl: (serverUrl ?? DEFAULT_SERVER_URL).replace(/\/+$/, ""),
    token: token ?? "",
    user,
  };
}

export async function saveServerUrl(serverUrl: string): Promise<void> {
  const cleanUrl = serverUrl.trim().replace(/\/+$/, "");
  await SecureStore.setItemAsync(KEY_SERVER_URL, cleanUrl);
}

export async function saveAuthSession(
  serverUrl: string,
  token: string,
  user: AuthUser
): Promise<void> {
  const cleanUrl = serverUrl.trim().replace(/\/+$/, "");
  await Promise.all([
    SecureStore.setItemAsync(KEY_SERVER_URL, cleanUrl),
    SecureStore.setItemAsync(KEY_AUTH_TOKEN, token),
    SecureStore.setItemAsync(KEY_AUTH_USER, JSON.stringify(user)),
  ]);
}

export async function clearAuthSession(): Promise<void> {
  await Promise.all([
    SecureStore.deleteItemAsync(KEY_AUTH_TOKEN),
    SecureStore.deleteItemAsync(KEY_AUTH_USER),
  ]);
}

export async function saveServerConfig(config: ServerConfig): Promise<void> {
  await saveServerUrl(config.serverUrl);
}
