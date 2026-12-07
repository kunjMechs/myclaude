import cors from "cors";
import express, { type NextFunction, type Request, type Response } from "express";
import multer from "multer";
import fs from "node:fs";
import path from "node:path";
import { v4 as uuidv4, validate as isUuid } from "uuid";
import { hashPassword, signAuthToken, verifyAuthToken, verifyPassword } from "./auth.js";
import { runClaude } from "./claudeRunner.js";
import { config, ensureDirectories } from "./config.js";
import { initDatabase } from "./db.js";
import {
  type Attachment,
  type UserPreferences,
  addMessage,
  clearConversations,
  countActiveAdmins,
  createConversation,
  deleteConversation,
  deleteUser,
  findUserByEmail,
  getAttachmentsByIds,
  getAvatarPath,
  getConversation,
  getPasswordHash,
  getUserProfile,
  isUsernameTaken,
  listConversations,
  saveAttachmentMeta,
  setPasswordHash,
  setUserAvatar,
  touchLastLogin,
  updateConversationSession,
  updateUserProfile,
} from "./store.js";

ensureDirectories();

const app = express();
app.use(cors());
app.use(express.json({ limit: "10mb" }));

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, path.join(config.dataDir, "uploads"));
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname) || "";
    cb(null, `${uuidv4()}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 25 * 1024 * 1024 },
});

const AVATAR_TYPES: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
};

const avatarUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, path.join(config.dataDir, "avatars")),
    filename: (_req, file, cb) => cb(null, `${uuidv4()}${AVATAR_TYPES[file.mimetype]}`),
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => cb(null, file.mimetype in AVATAR_TYPES),
});

const USERNAME_RE = /^[a-z0-9_]{3,20}$/;
const MIN_PASSWORD = 8;

function unlinkQuietly(filePath: string | null | undefined): void {
  if (!filePath) return;
  fs.promises.unlink(filePath).catch(() => {});
}

interface AuthedRequest extends Request {
  user?: { id: string; email: string; role: string };
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!config.apiSecret) {
    res.status(500).json({ error: "Server API_SECRET is not configured" });
    return;
  }
  const authHeader = req.headers.authorization ?? "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!token) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  if (token === config.apiSecret) {
    next();
    return;
  }

  const payload = verifyAuthToken(token);
  if (!payload) {
    res.status(401).json({ error: "Invalid or expired session token" });
    return;
  }

  // Tokens outlive account changes; reject deleted or deactivated users.
  getUserProfile(payload.sub)
    .then((profile) => {
      if (!profile) {
        res.status(401).json({ error: "Account no longer active" });
        return;
      }
      req.user = { id: profile.id, email: profile.email, role: profile.role };
      next();
    })
    .catch((err) => {
      res.status(500).json({ error: err instanceof Error ? err.message : "Auth check failed" });
    });
}

/** User-scoped routes need a signed-in account; the bare API secret has no owner. */
function userId(req: AuthedRequest, res: Response): string | null {
  if (!req.user) {
    res.status(403).json({ error: "Sign in with your account" });
    return null;
  }
  return req.user.id;
}

app.get("/health", (_req, res) => {
  res.json({
    ok: true,
    hasOAuthToken: Boolean(config.claudeOAuthToken),
    timestamp: new Date().toISOString(),
  });
});

app.get("/app/version", (_req, res) => {
  const buildFile = path.join(config.dataDir, "build.txt");
  let build = 1;
  if (fs.existsSync(buildFile)) {
    const parsed = Number.parseInt(fs.readFileSync(buildFile, "utf8").trim(), 10);
    if (Number.isFinite(parsed) && parsed > 0) {
      build = parsed;
    }
  }
  res.json({ build, url: "/app/myclaude.apk" });
});

app.get("/app/myclaude.apk", (_req, res) => {
  const apkPath = path.join(config.dataDir, "myclaude.apk");
  if (!fs.existsSync(apkPath)) {
    res.status(404).json({ error: "APK not uploaded yet" });
    return;
  }
  res.setHeader("Content-Type", "application/vnd.android.package-archive");
  res.setHeader("Content-Disposition", 'attachment; filename="myclaude.apk"');
  res.sendFile(apkPath);
});

app.post("/api/auth/login", async (req, res) => {
  const email = typeof req.body?.email === "string" ? req.body.email.trim() : "";
  const password = typeof req.body?.password === "string" ? req.body.password : "";

  if (!email || !password) {
    res.status(400).json({ error: "Email and password are required" });
    return;
  }

  try {
    const user = await findUserByEmail(email);
    if (!user || !user.isActive || !verifyPassword(password, user.passwordHash)) {
      res.status(401).json({ error: "Invalid email or password" });
      return;
    }

    const token = signAuthToken({
      id: user.id,
      email: user.email,
      role: user.role,
    });
    await touchLastLogin(user.id);

    res.json({ token, user: await getUserProfile(user.id) });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Login failed" });
  }
});

app.use("/api", requireAuth);

app.get("/api/auth/me", async (req: AuthedRequest, res) => {
  res.json({ user: req.user ? await getUserProfile(req.user.id) : null });
});

app.patch("/api/me", async (req: AuthedRequest, res) => {
  const uid = userId(req, res);
  if (!uid) return;
  const body = req.body ?? {};
  const patch: { username?: string | null; displayName?: string | null; preferences?: UserPreferences } = {};

  if (body.username !== undefined) {
    const username = typeof body.username === "string" ? body.username.trim().toLowerCase() : "";
    if (username && !USERNAME_RE.test(username)) {
      res.status(400).json({ error: "Username must be 3–20 characters: a–z, 0–9 or _" });
      return;
    }
    if (username && (await isUsernameTaken(username, uid))) {
      res.status(409).json({ error: "That username is taken" });
      return;
    }
    patch.username = username || null;
  }

  if (body.displayName !== undefined) {
    const displayName = typeof body.displayName === "string" ? body.displayName.trim() : "";
    if (displayName.length > 40) {
      res.status(400).json({ error: "Display name must be 40 characters or fewer" });
      return;
    }
    patch.displayName = displayName || null;
  }

  if (body.preferences !== undefined) {
    const prefs = body.preferences;
    if (typeof prefs !== "object" || prefs === null) {
      res.status(400).json({ error: "Invalid preferences" });
      return;
    }
    patch.preferences = {};
    if (typeof prefs.haptics === "boolean") patch.preferences.haptics = prefs.haptics;
  }

  try {
    res.json({ user: await updateUserProfile(uid, patch) });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Profile update failed" });
  }
});

app.post("/api/me/avatar", avatarUpload.single("avatar"), async (req: AuthedRequest, res) => {
  const uid = userId(req, res);
  if (!uid) {
    unlinkQuietly(req.file?.path);
    return;
  }
  if (!req.file) {
    res.status(400).json({ error: "Upload a JPEG, PNG or WebP image under 5 MB" });
    return;
  }
  try {
    unlinkQuietly(await setUserAvatar(uid, req.file.path));
    res.json({ user: await getUserProfile(uid) });
  } catch (err) {
    unlinkQuietly(req.file.path);
    res.status(500).json({ error: err instanceof Error ? err.message : "Avatar save failed" });
  }
});

app.delete("/api/me/avatar", async (req: AuthedRequest, res) => {
  const uid = userId(req, res);
  if (!uid) return;
  try {
    unlinkQuietly(await setUserAvatar(uid, null));
    res.json({ user: await getUserProfile(uid) });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Avatar removal failed" });
  }
});

app.get("/api/users/:id/avatar", async (req, res) => {
  if (!isUuid(req.params.id)) {
    res.status(400).json({ error: "Invalid user ID" });
    return;
  }
  const avatarPath = await getAvatarPath(req.params.id);
  if (!avatarPath || !fs.existsSync(avatarPath)) {
    res.status(404).json({ error: "No avatar" });
    return;
  }
  res.setHeader("Cache-Control", "private, max-age=86400");
  res.sendFile(avatarPath);
});

app.post("/api/me/password", async (req: AuthedRequest, res) => {
  const uid = userId(req, res);
  if (!uid) return;
  const current = typeof req.body?.currentPassword === "string" ? req.body.currentPassword : "";
  const next = typeof req.body?.newPassword === "string" ? req.body.newPassword : "";
  if (next.length < MIN_PASSWORD) {
    res.status(400).json({ error: `New password must be at least ${MIN_PASSWORD} characters` });
    return;
  }
  const hash = await getPasswordHash(uid);
  if (!hash || !verifyPassword(current, hash)) {
    res.status(401).json({ error: "Current password is incorrect" });
    return;
  }
  await setPasswordHash(uid, hashPassword(next));
  res.json({ ok: true });
});

app.delete("/api/me", async (req: AuthedRequest, res) => {
  const uid = userId(req, res);
  if (!uid) return;
  const password = typeof req.body?.password === "string" ? req.body.password : "";
  const hash = await getPasswordHash(uid);
  if (!hash || !verifyPassword(password, hash)) {
    res.status(401).json({ error: "Password is incorrect" });
    return;
  }
  if (req.user?.role === "admin" && (await countActiveAdmins()) <= 1) {
    res.status(409).json({ error: "You are the only admin; this account can't be deleted" });
    return;
  }
  try {
    for (const file of await deleteUser(uid)) unlinkQuietly(file);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Account deletion failed" });
  }
});

app.delete("/api/conversations", async (req: AuthedRequest, res) => {
  const uid = userId(req, res);
  if (!uid) return;
  try {
    res.json({ deleted: await clearConversations(uid) });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Database error" });
  }
});

app.get("/api/conversations", async (req: AuthedRequest, res) => {
  const uid = userId(req, res);
  if (!uid) return;
  try {
    const conversations = await listConversations(uid);
    res.json({ conversations });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Database error" });
  }
});

app.post("/api/conversations", async (req: AuthedRequest, res) => {
  const uid = userId(req, res);
  if (!uid) return;
  try {
    const title = typeof req.body?.title === "string" ? req.body.title : undefined;
    const conv = await createConversation(uid, title);
    res.status(201).json({ conversation: conv });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Database error" });
  }
});

app.get("/api/conversations/:id", async (req: AuthedRequest, res) => {
  const uid = userId(req, res);
  if (!uid) return;
  if (!isUuid(req.params.id)) {
    res.status(400).json({ error: "Invalid conversation ID" });
    return;
  }
  try {
    const conv = await getConversation(req.params.id as string, uid);
    if (!conv) {
      res.status(404).json({ error: "Conversation not found" });
      return;
    }
    res.json({ conversation: conv });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Database error" });
  }
});

app.delete("/api/conversations/:id", async (req: AuthedRequest, res) => {
  const uid = userId(req, res);
  if (!uid) return;
  if (!isUuid(req.params.id)) {
    res.status(400).json({ error: "Invalid conversation ID" });
    return;
  }
  try {
    const deleted = await deleteConversation(req.params.id as string, uid);
    if (!deleted) {
      res.status(404).json({ error: "Conversation not found" });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Database error" });
  }
});

app.post("/api/uploads", upload.single("file"), async (req: AuthedRequest, res) => {
  const uid = userId(req, res);
  if (!uid) {
    unlinkQuietly(req.file?.path);
    return;
  }
  if (!req.file) {
    res.status(400).json({ error: "No file uploaded" });
    return;
  }

  try {
    const attachment: Attachment = {
      id: uuidv4(),
      filename: req.file.filename,
      originalName: req.file.originalname,
      mimeType: req.file.mimetype,
      size: req.file.size,
      path: req.file.path,
    };
    await saveAttachmentMeta(attachment, uid);
    res.status(201).json({ attachment });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Upload save failed" });
  }
});

app.post("/api/conversations/:id/messages", async (req: AuthedRequest, res) => {
  const uid = userId(req, res);
  if (!uid) return;
  if (!isUuid(req.params.id)) {
    res.status(400).json({ error: "Invalid conversation ID" });
    return;
  }

  const conv = await getConversation(req.params.id as string, uid);
  if (!conv) {
    res.status(404).json({ error: "Conversation not found" });
    return;
  }

  const text = typeof req.body?.text === "string" ? req.body.text.trim() : "";
  const attachmentIds = Array.isArray(req.body?.attachmentIds)
    ? req.body.attachmentIds.filter(
        (id: unknown): id is string => typeof id === "string" && isUuid(id)
      )
    : [];

  if (!text && attachmentIds.length === 0) {
    res.status(400).json({ error: "Message text or attachment is required" });
    return;
  }

  const attachments = await getAttachmentsByIds(attachmentIds, uid);
  const newTitle =
    conv.messages.length === 0 && conv.title === "New Chat" && text
      ? text.slice(0, 48) + (text.length > 48 ? "..." : "")
      : undefined;

  await addMessage({
    conversationId: conv.id,
    role: "user",
    content: text || "(Attachment)",
    attachmentIds: attachments.map((a) => a.id),
    newTitle,
  });

  // Set up SSE headers
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders?.();

  const sendEvent = (event: string, data: unknown) => {
    if (!res.writableEnded) {
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    }
  };

  const abortController = new AbortController();
  req.on("close", () => {
    if (!res.writableEnded) {
      abortController.abort();
    }
  });

  try {
    const result = await runClaude({
      prompt: text || "Please inspect the attached file(s).",
      attachments,
      claudeSessionId: conv.claudeSessionId,
      signal: abortController.signal,
      onSessionId: (sessionId) => {
        conv.claudeSessionId = sessionId;
      },
      onDelta: (delta) => {
        sendEvent("delta", { text: delta });
      },
    });

    if (result.claudeSessionId) {
      conv.claudeSessionId = result.claudeSessionId;
      await updateConversationSession(conv.id, result.claudeSessionId);
    }

    const assistantMessage = await addMessage({
      conversationId: conv.id,
      role: "assistant",
      content: result.fullText,
      claudeSessionId: conv.claudeSessionId,
    });

    sendEvent("done", {
      message: assistantMessage,
      claudeSessionId: conv.claudeSessionId,
      title: newTitle ?? conv.title,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    sendEvent("error", { error: message });
  } finally {
    if (!res.writableEnded) {
      res.end();
    }
  }
});

async function start() {
  await initDatabase();
  app.listen(config.port, "127.0.0.1", () => {
    console.log(`myClaude server listening on http://127.0.0.1:${config.port}`);
  });
}

start().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
