import { v4 as uuidv4 } from "uuid";
import { pool } from "./db.js";

export interface Attachment {
  id: string;
  filename: string;
  originalName: string;
  mimeType: string;
  size: number;
  path: string;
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

export interface UserRecord {
  id: string;
  email: string;
  passwordHash: string;
  role: string;
  isActive: boolean;
}

export async function findUserByEmail(email: string): Promise<UserRecord | null> {
  const { rows } = await pool.query<{
    id: string;
    email: string;
    password_hash: string;
    role: string;
    is_active: boolean;
  }>(
    `
    SELECT u.id, u.email, u.password_hash, r.name AS role, u.is_active
    FROM users u
    INNER JOIN user_roles r ON r.id = u.role_id
    WHERE LOWER(u.email) = LOWER($1)
    LIMIT 1
  `,
    [email.trim()]
  );

  if (rows.length === 0) return null;
  const u = rows[0];
  return {
    id: u.id,
    email: u.email,
    passwordHash: u.password_hash,
    role: u.role,
    isActive: u.is_active,
  };
}

export interface UserPreferences {
  haptics?: boolean;
}

export interface UserProfile {
  id: string;
  email: string;
  role: string;
  username: string | null;
  displayName: string | null;
  avatarUrl: string | null;
  preferences: UserPreferences;
  createdAt: string;
  lastLoginAt: string | null;
}

interface UserRow {
  id: string;
  email: string;
  role: string;
  username: string | null;
  display_name: string | null;
  avatar_path: string | null;
  preferences: UserPreferences | null;
  created_at: Date;
  last_login_at: Date | null;
}

const USER_SELECT = `
  SELECT u.id, u.email, r.name AS role, u.username, u.display_name, u.avatar_path,
         u.preferences, u.created_at, u.last_login_at
  FROM users u
  INNER JOIN user_roles r ON r.id = u.role_id
`;

function toProfile(u: UserRow): UserProfile {
  return {
    id: u.id,
    email: u.email,
    role: u.role,
    username: u.username,
    displayName: u.display_name,
    // Filename changes on every upload, so it doubles as a cache-buster.
    avatarUrl: u.avatar_path
      ? `/api/users/${u.id}/avatar?v=${encodeURIComponent(u.avatar_path.split("/").pop() ?? "")}`
      : null,
    preferences: u.preferences ?? {},
    createdAt: u.created_at.toISOString(),
    lastLoginAt: u.last_login_at ? u.last_login_at.toISOString() : null,
  };
}

export async function getUserProfile(userId: string): Promise<UserProfile | null> {
  const { rows } = await pool.query<UserRow>(
    `${USER_SELECT} WHERE u.id = $1 AND u.is_active = TRUE LIMIT 1`,
    [userId]
  );
  return rows[0] ? toProfile(rows[0]) : null;
}

export async function getPasswordHash(userId: string): Promise<string | null> {
  const { rows } = await pool.query<{ password_hash: string }>(
    `SELECT password_hash FROM users WHERE id = $1 AND is_active = TRUE`,
    [userId]
  );
  return rows[0]?.password_hash ?? null;
}

export async function isUsernameTaken(username: string, exceptUserId: string): Promise<boolean> {
  const { rows } = await pool.query(
    `SELECT 1 FROM users WHERE LOWER(username) = LOWER($1) AND id <> $2 LIMIT 1`,
    [username, exceptUserId]
  );
  return rows.length > 0;
}

export async function updateUserProfile(
  userId: string,
  patch: {
    username?: string | null;
    displayName?: string | null;
    preferences?: UserPreferences;
  }
): Promise<UserProfile | null> {
  const sets: string[] = [];
  const values: unknown[] = [userId];
  if (patch.username !== undefined) {
    values.push(patch.username);
    sets.push(`username = $${values.length}`);
  }
  if (patch.displayName !== undefined) {
    values.push(patch.displayName);
    sets.push(`display_name = $${values.length}`);
  }
  if (patch.preferences !== undefined) {
    values.push(JSON.stringify(patch.preferences));
    sets.push(`preferences = preferences || $${values.length}::jsonb`);
  }
  if (sets.length > 0) {
    await pool.query(
      `UPDATE users SET ${sets.join(", ")}, updated_at = NOW() WHERE id = $1`,
      values
    );
  }
  return getUserProfile(userId);
}

/** Sets (or clears) the avatar and returns the previous file path, for cleanup. */
export async function setUserAvatar(
  userId: string,
  avatarPath: string | null
): Promise<string | null> {
  const { rows } = await pool.query<{ old_path: string | null }>(
    `
    UPDATE users u SET avatar_path = $2, updated_at = NOW()
    FROM (SELECT avatar_path AS old_path FROM users WHERE id = $1) prev
    WHERE u.id = $1
    RETURNING prev.old_path
  `,
    [userId, avatarPath]
  );
  return rows[0]?.old_path ?? null;
}

export async function getAvatarPath(userId: string): Promise<string | null> {
  const { rows } = await pool.query<{ avatar_path: string | null }>(
    `SELECT avatar_path FROM users WHERE id = $1`,
    [userId]
  );
  return rows[0]?.avatar_path ?? null;
}

export async function setPasswordHash(userId: string, passwordHash: string): Promise<void> {
  await pool.query(
    `UPDATE users SET password_hash = $2, updated_at = NOW() WHERE id = $1`,
    [userId, passwordHash]
  );
}

export async function touchLastLogin(userId: string): Promise<void> {
  await pool.query(`UPDATE users SET last_login_at = NOW() WHERE id = $1`, [userId]);
}

export async function countActiveAdmins(): Promise<number> {
  const { rows } = await pool.query<{ n: string }>(`
    SELECT COUNT(*)::text AS n FROM users u
    INNER JOIN user_roles r ON r.id = u.role_id
    WHERE r.name = 'admin' AND u.is_active = TRUE
  `);
  return Number(rows[0]?.n ?? 0);
}

/**
 * Deletes the user (conversations, messages and attachment rows cascade) and
 * returns every file path the caller should unlink from disk.
 */
export async function deleteUser(userId: string): Promise<string[]> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const files = await client.query<{ path: string }>(
      `SELECT path FROM attachments WHERE user_id = $1
       UNION ALL
       SELECT avatar_path FROM users WHERE id = $1 AND avatar_path IS NOT NULL`,
      [userId]
    );
    await client.query(`DELETE FROM users WHERE id = $1`, [userId]);
    await client.query("COMMIT");
    return files.rows.map((r) => r.path);
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function listConversations(userId: string): Promise<ConversationSummary[]> {
  const { rows } = await pool.query<{
    id: string;
    title: string;
    claude_session_id: string | null;
    created_at: Date;
    updated_at: Date;
    message_count: string;
    last_message_preview: string | null;
  }>(`
    SELECT
      c.id,
      c.title,
      c.claude_session_id,
      c.created_at,
      c.updated_at,
      COUNT(m.id)::text AS message_count,
      (
        SELECT LEFT(m2.content, 100)
        FROM messages m2
        WHERE m2.conversation_id = c.id
        ORDER BY m2.created_at DESC
        LIMIT 1
      ) AS last_message_preview
    FROM conversations c
    LEFT JOIN messages m ON m.conversation_id = c.id
    WHERE c.user_id = $1
    GROUP BY c.id
    ORDER BY c.updated_at DESC
  `, [userId]);

  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    claudeSessionId: r.claude_session_id ?? undefined,
    createdAt: r.created_at.toISOString(),
    updatedAt: r.updated_at.toISOString(),
    messageCount: Number(r.message_count),
    lastMessagePreview: r.last_message_preview ?? undefined,
  }));
}

export async function createConversation(
  userId: string,
  title?: string
): Promise<Conversation> {
  const id = uuidv4();
  const cleanTitle = title?.trim() || "New Chat";
  const { rows } = await pool.query<{
    id: string;
    title: string;
    claude_session_id: string | null;
    created_at: Date;
    updated_at: Date;
  }>(
    `
    INSERT INTO conversations (id, title, user_id)
    VALUES ($1, $2, $3)
    RETURNING id, title, claude_session_id, created_at, updated_at
  `,
    [id, cleanTitle, userId]
  );

  const row = rows[0];
  return {
    id: row.id,
    title: row.title,
    claudeSessionId: row.claude_session_id ?? undefined,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
    messages: [],
  };
}

export async function getConversation(
  id: string,
  userId: string
): Promise<Conversation | null> {
  const convRes = await pool.query<{
    id: string;
    title: string;
    claude_session_id: string | null;
    created_at: Date;
    updated_at: Date;
  }>(
    `
    SELECT id, title, claude_session_id, created_at, updated_at
    FROM conversations
    WHERE id = $1 AND user_id = $2
  `,
    [id, userId]
  );

  if (convRes.rows.length === 0) return null;
  const conv = convRes.rows[0];

  const msgRes = await pool.query<{
    id: string;
    role: "user" | "assistant";
    content: string;
    created_at: Date;
  }>(
    `
    SELECT id, role, content, created_at
    FROM messages
    WHERE conversation_id = $1
    ORDER BY created_at ASC
  `,
    [id]
  );

  const attRes = await pool.query<{
    id: string;
    message_id: string;
    filename: string;
    original_name: string;
    mime_type: string;
    size: number;
    path: string;
  }>(
    `
    SELECT a.id, a.message_id, a.filename, a.original_name, a.mime_type, a.size, a.path
    FROM attachments a
    INNER JOIN messages m ON m.id = a.message_id
    WHERE m.conversation_id = $1
  `,
    [id]
  );

  const attachmentsByMsg = new Map<string, Attachment[]>();
  for (const a of attRes.rows) {
    const list = attachmentsByMsg.get(a.message_id) ?? [];
    list.push({
      id: a.id,
      filename: a.filename,
      originalName: a.original_name,
      mimeType: a.mime_type,
      size: a.size,
      path: a.path,
    });
    attachmentsByMsg.set(a.message_id, list);
  }

  return {
    id: conv.id,
    title: conv.title,
    claudeSessionId: conv.claude_session_id ?? undefined,
    createdAt: conv.created_at.toISOString(),
    updatedAt: conv.updated_at.toISOString(),
    messages: msgRes.rows.map((m) => ({
      id: m.id,
      role: m.role,
      content: m.content,
      attachments: attachmentsByMsg.get(m.id),
      createdAt: m.created_at.toISOString(),
    })),
  };
}

export async function addMessage(params: {
  conversationId: string;
  role: "user" | "assistant";
  content: string;
  attachmentIds?: string[];
  newTitle?: string;
  claudeSessionId?: string;
}): Promise<Message> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const msgId = uuidv4();
    const { rows } = await client.query<{
      id: string;
      role: "user" | "assistant";
      content: string;
      created_at: Date;
    }>(
      `
      INSERT INTO messages (id, conversation_id, role, content)
      VALUES ($1, $2, $3, $4)
      RETURNING id, role, content, created_at
    `,
      [msgId, params.conversationId, params.role, params.content]
    );

    if (params.attachmentIds && params.attachmentIds.length > 0) {
      await client.query(
        `
        UPDATE attachments
        SET message_id = $1
        WHERE id = ANY($2::uuid[])
      `,
        [msgId, params.attachmentIds]
      );
    }

    await client.query(
      `
      UPDATE conversations
      SET
        updated_at = NOW(),
        title = COALESCE($2, title),
        claude_session_id = COALESCE($3, claude_session_id)
      WHERE id = $1
    `,
      [
        params.conversationId,
        params.newTitle ?? null,
        params.claudeSessionId ?? null,
      ]
    );

    await client.query("COMMIT");
    const row = rows[0];
    return {
      id: row.id,
      role: row.role,
      content: row.content,
      createdAt: row.created_at.toISOString(),
    };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function updateConversationSession(
  id: string,
  claudeSessionId: string
): Promise<void> {
  await pool.query(
    `UPDATE conversations SET claude_session_id = $2, updated_at = NOW() WHERE id = $1`,
    [id, claudeSessionId]
  );
}

export async function deleteConversation(id: string, userId: string): Promise<boolean> {
  const res = await pool.query(
    `DELETE FROM conversations WHERE id = $1 AND user_id = $2`,
    [id, userId]
  );
  return (res.rowCount ?? 0) > 0;
}

export async function clearConversations(userId: string): Promise<number> {
  const res = await pool.query(`DELETE FROM conversations WHERE user_id = $1`, [userId]);
  return res.rowCount ?? 0;
}

export async function saveAttachmentMeta(att: Attachment, userId: string): Promise<void> {
  await pool.query(
    `
    INSERT INTO attachments (id, filename, original_name, mime_type, size, path, user_id)
    VALUES ($1, $2, $3, $4, $5, $6, $7)
  `,
    [att.id, att.filename, att.originalName, att.mimeType, att.size, att.path, userId]
  );
}

/** Only returns attachments the user uploaded; foreign IDs are silently dropped. */
export async function getAttachmentsByIds(ids: string[], userId: string): Promise<Attachment[]> {
  if (ids.length === 0) return [];
  const { rows } = await pool.query<{
    id: string;
    filename: string;
    original_name: string;
    mime_type: string;
    size: number;
    path: string;
  }>(
    `
    SELECT id, filename, original_name, mime_type, size, path
    FROM attachments
    WHERE id = ANY($1::uuid[]) AND user_id = $2
  `,
    [ids, userId]
  );

  return rows.map((a) => ({
    id: a.id,
    filename: a.filename,
    originalName: a.original_name,
    mimeType: a.mime_type,
    size: a.size,
    path: a.path,
  }));
}
