import cors from "cors";
import express, { type NextFunction, type Request, type Response } from "express";
import multer from "multer";
import fs from "node:fs";
import path from "node:path";
import { v4 as uuidv4, validate as isUuid } from "uuid";
import { signAuthToken, verifyAuthToken, verifyPassword } from "./auth.js";
import { runClaude } from "./claudeRunner.js";
import { config, ensureDirectories } from "./config.js";
import { initDatabase } from "./db.js";
import {
  type Attachment,
  addMessage,
  createConversation,
  deleteConversation,
  findUserByEmail,
  getAttachmentsByIds,
  getConversation,
  listConversations,
  saveAttachmentMeta,
  updateConversationSession,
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

  req.user = { id: payload.sub, email: payload.email, role: payload.role };
  next();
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

    res.json({
      token,
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
      },
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Login failed" });
  }
});

app.use("/api", requireAuth);

app.get("/api/auth/me", (req: AuthedRequest, res) => {
  res.json({ user: req.user ?? null });
});

app.get("/api/conversations", async (_req, res) => {
  try {
    const conversations = await listConversations();
    res.json({ conversations });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Database error" });
  }
});

app.post("/api/conversations", async (req, res) => {
  try {
    const title = typeof req.body?.title === "string" ? req.body.title : undefined;
    const conv = await createConversation(title);
    res.status(201).json({ conversation: conv });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Database error" });
  }
});

app.get("/api/conversations/:id", async (req, res) => {
  if (!isUuid(req.params.id)) {
    res.status(400).json({ error: "Invalid conversation ID" });
    return;
  }
  try {
    const conv = await getConversation(req.params.id);
    if (!conv) {
      res.status(404).json({ error: "Conversation not found" });
      return;
    }
    res.json({ conversation: conv });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Database error" });
  }
});

app.delete("/api/conversations/:id", async (req, res) => {
  if (!isUuid(req.params.id)) {
    res.status(400).json({ error: "Invalid conversation ID" });
    return;
  }
  try {
    const deleted = await deleteConversation(req.params.id);
    if (!deleted) {
      res.status(404).json({ error: "Conversation not found" });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Database error" });
  }
});

app.post("/api/uploads", upload.single("file"), async (req, res) => {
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
    await saveAttachmentMeta(attachment);
    res.status(201).json({ attachment });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Upload save failed" });
  }
});

app.post("/api/conversations/:id/messages", async (req, res) => {
  if (!isUuid(req.params.id)) {
    res.status(400).json({ error: "Invalid conversation ID" });
    return;
  }

  const conv = await getConversation(req.params.id);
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

  const attachments = await getAttachmentsByIds(attachmentIds);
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
