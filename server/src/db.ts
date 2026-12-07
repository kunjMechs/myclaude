import { Pool } from "pg";
import { v4 as uuidv4 } from "uuid";
import { hashPassword } from "./auth.js";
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
  `);

  await seedDefaultRolesAndUser();
}

async function seedDefaultRolesAndUser(): Promise<void> {
  const adminRoleId = uuidv4();
  const userRoleId = uuidv4();

  await pool.query(
    `
    INSERT INTO user_roles (id, name, description)
    VALUES ($1, 'admin', 'Administrator with full access'),
           ($2, 'user', 'Standard application user')
    ON CONFLICT (name) DO NOTHING
  `,
    [adminRoleId, userRoleId]
  );

  const roleRes = await pool.query<{ id: string }>(
    `SELECT id FROM user_roles WHERE name = 'admin' LIMIT 1`
  );
  const resolvedAdminRoleId = roleRes.rows[0]?.id;
  if (!resolvedAdminRoleId) return;

  const defaultEmail = "kunjprajapati38@gmail.com";
  const existing = await pool.query<{ id: string }>(
    `SELECT id FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1`,
    [defaultEmail]
  );

  if (existing.rows.length === 0) {
    const passwordHash = hashPassword("Kunj@1234");
    await pool.query(
      `
      INSERT INTO users (id, email, password_hash, role_id)
      VALUES ($1, $2, $3, $4)
    `,
      [uuidv4(), defaultEmail, passwordHash, resolvedAdminRoleId]
    );
  }
}
