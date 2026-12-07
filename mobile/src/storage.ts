import * as SecureStore from "expo-secure-store";
import type { ServerConfig } from "./types";

const KEY_SERVER_URL = "myclaude_server_url";
const KEY_API_SECRET = "myclaude_api_secret";

export const DEFAULT_SERVER_URL =
  process.env.EXPO_PUBLIC_SERVER_URL ?? "https://137-23-38-12.sslip.io:6060/myclaude";
export const DEFAULT_API_SECRET = process.env.EXPO_PUBLIC_API_SECRET ?? "";

export async function loadServerConfig(): Promise<ServerConfig> {
  const [serverUrl, apiSecret] = await Promise.all([
    SecureStore.getItemAsync(KEY_SERVER_URL),
    SecureStore.getItemAsync(KEY_API_SECRET),
  ]);
  return {
    serverUrl: (serverUrl ?? DEFAULT_SERVER_URL).replace(/\/+$/, ""),
    apiSecret: apiSecret || DEFAULT_API_SECRET,
  };
}

export async function saveServerConfig(config: ServerConfig): Promise<void> {
  const cleanUrl = config.serverUrl.trim().replace(/\/+$/, "");
  await Promise.all([
    SecureStore.setItemAsync(KEY_SERVER_URL, cleanUrl),
    SecureStore.setItemAsync(KEY_API_SECRET, config.apiSecret.trim()),
  ]);
}
