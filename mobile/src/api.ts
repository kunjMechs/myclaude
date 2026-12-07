import type {
  Attachment,
  AuthUser,
  UserPreferences,
  Conversation,
  ConversationSummary,
  HealthResponse,
  LoginResponse,
  Message,
  ServerConfig,
} from "./types";

function baseUrl(config: ServerConfig): string {
  return config.serverUrl.replace(/\/+$/, "");
}

function authHeaders(config: ServerConfig): Record<string, string> {
  return {
    Authorization: `Bearer ${config.apiSecret}`,
  };
}

async function requestJson<T>(
  config: ServerConfig,
  path: string,
  init?: RequestInit
): Promise<T> {
  const res = await fetch(`${baseUrl(config)}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...authHeaders(config),
      ...(init?.headers ?? {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      typeof data?.error === "string" ? data.error : `HTTP ${res.status}`
    );
  }
  return data as T;
}

export async function checkHealth(config: ServerConfig): Promise<HealthResponse> {
  const res = await fetch(`${baseUrl(config)}/health`);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(`Health check failed (HTTP ${res.status})`);
  }
  return data as HealthResponse;
}

export async function checkAppVersion(
  serverUrl: string
): Promise<{ build: number; url: string }> {
  const cleanUrl = serverUrl.trim().replace(/\/+$/, "");
  const res = await fetch(`${cleanUrl}/app/version`);
  const data = await res.json().catch(() => ({}));
  if (!res.ok || typeof data?.build !== "number") {
    throw new Error("Failed to check app version");
  }
  return data as { build: number; url: string };
}

export async function loginWithEmail(
  serverUrl: string,
  email: string,
  password: string
): Promise<LoginResponse> {
  const cleanUrl = serverUrl.trim().replace(/\/+$/, "");
  const res = await fetch(`${cleanUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: email.trim(), password }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      typeof data?.error === "string" ? data.error : `Login failed (${res.status})`
    );
  }
  return data as LoginResponse;
}

export async function listConversations(
  config: ServerConfig
): Promise<ConversationSummary[]> {
  const data = await requestJson<{ conversations: ConversationSummary[] }>(
    config,
    "/api/conversations"
  );
  return data.conversations;
}

export async function createConversation(
  config: ServerConfig,
  title?: string
): Promise<Conversation> {
  const data = await requestJson<{ conversation: Conversation }>(
    config,
    "/api/conversations",
    {
      method: "POST",
      body: JSON.stringify({ title }),
    }
  );
  return data.conversation;
}

export async function getConversation(
  config: ServerConfig,
  id: string
): Promise<Conversation> {
  const data = await requestJson<{ conversation: Conversation }>(
    config,
    `/api/conversations/${id}`
  );
  return data.conversation;
}

export async function deleteConversation(
  config: ServerConfig,
  id: string
): Promise<void> {
  await requestJson<{ ok: boolean }>(config, `/api/conversations/${id}`, {
    method: "DELETE",
  });
}

export async function uploadAttachment(
  config: ServerConfig,
  file: { uri: string; name: string; mimeType: string }
): Promise<Attachment> {
  const form = new FormData();
  form.append("file", {
    uri: file.uri,
    name: file.name,
    type: file.mimeType,
  } as unknown as Blob);

  const res = await fetch(`${baseUrl(config)}/api/uploads`, {
    method: "POST",
    headers: {
      ...authHeaders(config),
    },
    body: form,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      typeof data?.error === "string" ? data.error : `Upload failed (${res.status})`
    );
  }
  return data.attachment as Attachment;
}

export interface StreamCallbacks {
  onDelta: (text: string) => void;
  onDone: (payload: {
    message: Message;
    claudeSessionId?: string;
    title?: string;
  }) => void;
  onError: (error: string) => void;
}

/**
 * Streams SSE events from the backend using XMLHttpRequest onprogress,
 * which works reliably across iOS and Android React Native runtimes.
 */
export function streamMessage(
  config: ServerConfig,
  conversationId: string,
  body: { text: string; attachmentIds: string[] },
  callbacks: StreamCallbacks
): () => void {
  const xhr = new XMLHttpRequest();
  let processedIndex = 0;
  let buffer = "";
  let finished = false;

  const parseBuffer = () => {
    const blocks = buffer.split("\n\n");
    buffer = blocks.pop() ?? "";

    for (const block of blocks) {
      const lines = block.split("\n");
      let eventName = "message";
      const dataLines: string[] = [];

      for (const line of lines) {
        if (line.startsWith("event:")) {
          eventName = line.slice(6).trim();
        } else if (line.startsWith("data:")) {
          dataLines.push(line.slice(5).trim());
        }
      }

      if (dataLines.length === 0) continue;
      const rawData = dataLines.join("\n");
      let parsed: Record<string, unknown>;
      try {
        parsed = JSON.parse(rawData) as Record<string, unknown>;
      } catch {
        continue;
      }

      if (eventName === "delta" && typeof parsed.text === "string") {
        callbacks.onDelta(parsed.text);
      } else if (eventName === "done") {
        finished = true;
        callbacks.onDone({
          message: parsed.message as Message,
          claudeSessionId:
            typeof parsed.claudeSessionId === "string"
              ? parsed.claudeSessionId
              : undefined,
          title: typeof parsed.title === "string" ? parsed.title : undefined,
        });
      } else if (eventName === "error") {
        finished = true;
        callbacks.onError(
          typeof parsed.error === "string" ? parsed.error : "Stream error"
        );
      }
    }
  };

  xhr.open("POST", `${baseUrl(config)}/api/conversations/${conversationId}/messages`);
  xhr.setRequestHeader("Content-Type", "application/json");
  xhr.setRequestHeader("Authorization", `Bearer ${config.apiSecret}`);
  xhr.setRequestHeader("Accept", "text/event-stream");

  xhr.onprogress = () => {
    const chunk = xhr.responseText.slice(processedIndex);
    processedIndex = xhr.responseText.length;
    if (chunk) {
      buffer += chunk;
      parseBuffer();
    }
  };

  xhr.onload = () => {
    const chunk = xhr.responseText.slice(processedIndex);
    processedIndex = xhr.responseText.length;
    if (chunk) {
      buffer += chunk;
    }
    if (buffer.trim()) {
      buffer += "\n\n";
    }
    parseBuffer();

    if (!finished && xhr.status >= 400) {
      try {
        const errObj = JSON.parse(xhr.responseText);
        callbacks.onError(errObj.error ?? `HTTP ${xhr.status}`);
      } catch {
        callbacks.onError(`HTTP ${xhr.status}`);
      }
    }
  };

  xhr.onerror = () => {
    if (!finished) {
      finished = true;
      callbacks.onError("Network error while streaming response");
    }
  };

  xhr.send(JSON.stringify(body));

  return () => {
    if (!finished) {
      finished = true;
      xhr.abort();
    }
  };
}

export async function getMe(config: ServerConfig): Promise<AuthUser | null> {
  const data = await requestJson<{ user: AuthUser | null }>(config, "/api/auth/me");
  return data.user;
}

export async function updateProfile(
  config: ServerConfig,
  patch: { username?: string; displayName?: string; preferences?: UserPreferences }
): Promise<AuthUser> {
  const data = await requestJson<{ user: AuthUser }>(config, "/api/me", {
    method: "PATCH",
    body: JSON.stringify(patch),
  });
  return data.user;
}

export async function uploadAvatar(
  config: ServerConfig,
  file: { uri: string; mimeType: string }
): Promise<AuthUser> {
  const form = new FormData();
  form.append("avatar", {
    uri: file.uri,
    name: `avatar.${file.mimeType.split("/")[1] ?? "jpg"}`,
    type: file.mimeType,
  } as unknown as Blob);
  const res = await fetch(`${baseUrl(config)}/api/me/avatar`, {
    method: "POST",
    headers: authHeaders(config),
    body: form,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      typeof data?.error === "string" ? data.error : `Upload failed (${res.status})`
    );
  }
  return data.user as AuthUser;
}

export async function removeAvatar(config: ServerConfig): Promise<AuthUser> {
  const data = await requestJson<{ user: AuthUser }>(config, "/api/me/avatar", {
    method: "DELETE",
  });
  return data.user;
}

export async function changePassword(
  config: ServerConfig,
  currentPassword: string,
  newPassword: string
): Promise<void> {
  await requestJson(config, "/api/me/password", {
    method: "POST",
    body: JSON.stringify({ currentPassword, newPassword }),
  });
}

export async function deleteAccount(config: ServerConfig, password: string): Promise<void> {
  await requestJson(config, "/api/me", {
    method: "DELETE",
    body: JSON.stringify({ password }),
  });
}

export async function clearAllConversations(config: ServerConfig): Promise<number> {
  const data = await requestJson<{ deleted: number }>(config, "/api/conversations", {
    method: "DELETE",
  });
  return data.deleted;
}
