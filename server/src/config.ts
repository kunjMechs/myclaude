import dotenv from "dotenv";
import fs from "node:fs";
import path from "node:path";

dotenv.config();

export const config = {
  port: Number(process.env.PORT ?? 3001),
  apiSecret: process.env.API_SECRET ?? "",
  claudeOAuthToken: process.env.CLAUDE_CODE_OAUTH_TOKEN ?? "",
  claudeBin: process.env.CLAUDE_BIN ?? "claude",
  databaseUrl:
    process.env.DATABASE_URL ?? "postgresql://postgres:postgres@localhost:5432/myClaude",
  dataDir: path.resolve(process.env.DATA_DIR ?? "./data"),
  workspaceDir: path.resolve(process.env.CLAUDE_WORKSPACE_DIR ?? "./workspace"),
};

export function ensureDirectories(): void {
  fs.mkdirSync(config.dataDir, { recursive: true });
  fs.mkdirSync(path.join(config.dataDir, "uploads"), { recursive: true });
  fs.mkdirSync(path.join(config.dataDir, "avatars"), { recursive: true });
  fs.mkdirSync(config.workspaceDir, { recursive: true });
}
