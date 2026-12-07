export interface Attachment {
  id: string;
  filename: string;
  originalName: string;
  mimeType: string;
  size: number;
  path: string;
}

export interface PendingAttachment {
  localUri: string;
  name: string;
  mimeType: string;
  uploaded?: Attachment;
  uploading?: boolean;
  error?: string;
}

export interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  attachments?: Attachment[];
  createdAt: string;
}

export interface Conversation {
  id: string;
  title: string;
  claudeSessionId?: string;
  createdAt: string;
  updatedAt: string;
  messages: Message[];
}

export interface ConversationSummary {
  id: string;
  title: string;
  claudeSessionId?: string;
  createdAt: string;
  updatedAt: string;
  messageCount: number;
  lastMessagePreview?: string;
}

export interface UserPreferences {
  haptics?: boolean;
}

export interface AuthUser {
  id: string;
  email: string;
  role: string;
  username?: string | null;
  displayName?: string | null;
  /** Server-relative path; needs the bearer token to load. */
  avatarUrl?: string | null;
  preferences?: UserPreferences;
  createdAt?: string;
  lastLoginAt?: string | null;
}

export interface LoginResponse {
  token: string;
  user: AuthUser;
}

export interface ServerConfig {
  serverUrl: string;
  apiSecret: string;
}

export interface HealthResponse {
  ok: boolean;
  hasOAuthToken: boolean;
  timestamp: string;
}
