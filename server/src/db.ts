import { Pool } from "pg";
import { v4 as uuidv4 } from "uuid";
import { config } from "./config.js";

export const pool = new Pool({
  connectionString: config.databaseUrl,
});

export async function initDatabase(): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS user_roles (
      id UUID PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      description TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS users (
      id UUID PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role_id UUID NOT NULL REFERENCES user_roles(id) ON DELETE RESTRICT,
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS conversations (
      id UUID PRIMARY KEY,
      title TEXT NOT NULL,
      claude_session_id TEXT,
      user_id UUID REFERENCES users(id) ON DELETE CASCADE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    ALTER TABLE conversations
      ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES users(id) ON DELETE CASCADE;

    CREATE TABLE IF NOT EXISTS messages (
      id UUID PRIMARY KEY,
      conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
      role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
      content TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS idx_messages_conversation_created
      ON messages (conversation_id, created_at ASC);

    CREATE TABLE IF NOT EXISTS attachments (
      id UUID PRIMARY KEY,
      message_id UUID REFERENCES messages(id) ON DELETE SET NULL,
      filename TEXT NOT NULL,
      original_name TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      size INTEGER NOT NULL,
      path TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS idx_attachments_message_id
      ON attachments (message_id);

    -- Profile columns (additive; existing rows keep NULLs / defaults).
    ALTER TABLE users
      ADD COLUMN IF NOT EXISTS username TEXT,
      ADD COLUMN IF NOT EXISTS display_name TEXT,
      ADD COLUMN IF NOT EXISTS avatar_path TEXT,
      ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS preferences JSONB NOT NULL DEFAULT '{}'::jsonb;

    CREATE UNIQUE INDEX IF NOT EXISTS idx_users_username_lower
      ON users (LOWER(username));

    ALTER TABLE attachments
      ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES users(id) ON DELETE CASCADE;

    CREATE INDEX IF NOT EXISTS idx_conversations_user_updated
      ON conversations (user_id, updated_at DESC);
  `);

  await seedDefaultRoles();
  await backfillOwnership();
}

/**
 * Rows created before per-user scoping have no owner. Conversations go to the
 * oldest admin; attachments follow their conversation (or that admin when unattached).
 */
async function backfillOwnership(): Promise<void> {
  const adminRes = await pool.query<{ id: string }>(`
    SELECT u.id FROM users u
    INNER JOIN user_roles r ON r.id = u.role_id
    WHERE r.name = 'admin'
    ORDER BY u.created_at ASC
    LIMIT 1
  `);
  const adminId = adminRes.rows[0]?.id;
  if (!adminId) return;

  await pool.query(`UPDATE conversations SET user_id = $1 WHERE user_id IS NULL`, [adminId]);
  await pool.query(`
    UPDATE attachments a
    SET user_id = c.user_id
    FROM messages m
    INNER JOIN conversations c ON c.id = m.conversation_id
    WHERE a.message_id = m.id AND a.user_id IS NULL
  `);
  await pool.query(`UPDATE attachments SET user_id = $1 WHERE user_id IS NULL`, [adminId]);
}

async function seedDefaultRoles(): Promise<void> {
  await pool.query(
    `
    INSERT INTO user_roles (id, name, description)
    VALUES ($1, 'admin', 'Administrator with full access'),
           ($2, 'user', 'Standard application user')
    ON CONFLICT (name) DO NOTHING
  `,
    [uuidv4(), uuidv4()]
  );
}
