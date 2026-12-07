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

export async function listConversations(): Promise<ConversationSummary[]> {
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
    GROUP BY c.id
    ORDER BY c.updated_at DESC
  `);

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

export async function createConversation(title?: string): Promise<Conversation> {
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
    INSERT INTO conversations (id, title)
    VALUES ($1, $2)
    RETURNING id, title, claude_session_id, created_at, updated_at
  `,
    [id, cleanTitle]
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

export async function getConversation(id: string): Promise<Conversation | null> {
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
    WHERE id = $1
  `,
    [id]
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

export async function deleteConversation(id: string): Promise<boolean> {
  const res = await pool.query(`DELETE FROM conversations WHERE id = $1`, [id]);
  return (res.rowCount ?? 0) > 0;
}

export async function saveAttachmentMeta(att: Attachment): Promise<void> {
  await pool.query(
    `
    INSERT INTO attachments (id, filename, original_name, mime_type, size, path)
    VALUES ($1, $2, $3, $4, $5, $6)
  `,
    [att.id, att.filename, att.originalName, att.mimeType, att.size, att.path]
  );
}

export async function getAttachmentsByIds(ids: string[]): Promise<Attachment[]> {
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
    WHERE id = ANY($1::uuid[])
  `,
    [ids]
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
