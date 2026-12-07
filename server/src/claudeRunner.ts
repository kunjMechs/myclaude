import { spawn } from "node:child_process";
import readline from "node:readline";
import { config } from "./config.js";
import type { Attachment } from "./store.js";

export interface RunClaudeOptions {
  prompt: string;
  attachments?: Attachment[];
  claudeSessionId?: string;
  signal?: AbortSignal;
  onDelta: (text: string) => void;
  onSessionId: (sessionId: string) => void;
}

export interface RunClaudeResult {
  fullText: string;
  claudeSessionId?: string;
}

function buildPromptWithAttachments(prompt: string, attachments?: Attachment[]): string {
  if (!attachments || attachments.length === 0) {
    return prompt;
  }
  const lines = attachments.map(
    (att) => `- ${att.originalName} (${att.mimeType}, ${att.size} bytes): ${att.path}`
  );
  return `${prompt}\n\n[Attached files saved on server — inspect if relevant:\n${lines.join("\n")}\n]`;
}

export function runClaude(options: RunClaudeOptions): Promise<RunClaudeResult> {
  return new Promise((resolve, reject) => {
    const finalPrompt = buildPromptWithAttachments(options.prompt, options.attachments);

    const args = [
      "-p",
      finalPrompt,
      "--output-format",
      "stream-json",
      "--verbose",
      "--include-partial-messages",
    ];

    if (options.claudeSessionId) {
      args.push("--resume", options.claudeSessionId);
    }

    const env: NodeJS.ProcessEnv = { ...process.env };
    if (config.claudeOAuthToken) {
      env.CLAUDE_CODE_OAUTH_TOKEN = config.claudeOAuthToken;
    }

    const child = spawn(config.claudeBin, args, {
      cwd: config.workspaceDir,
      env,
      stdio: ["ignore", "pipe", "pipe"],
    });

    let fullText = "";
    let emittedLength = 0;
    let capturedSessionId = options.claudeSessionId;
    let stderrOutput = "";
    let settled = false;

    const onAbort = () => {
      if (!settled) {
        child.kill("SIGTERM");
      }
    };
    options.signal?.addEventListener("abort", onAbort, { once: true });

    const emitText = (chunk: string) => {
      if (!chunk) return;
      fullText += chunk;
      emittedLength = fullText.length;
      options.onDelta(chunk);
    };

    const rl = readline.createInterface({ input: child.stdout });
    rl.on("line", (line) => {
      const trimmed = line.trim();
      if (!trimmed) return;

      let event: Record<string, unknown>;
      try {
        event = JSON.parse(trimmed) as Record<string, unknown>;
      } catch {
        return;
      }

      if (typeof event.session_id === "string" && event.session_id) {
        capturedSessionId = event.session_id;
        options.onSessionId(event.session_id);
      }

      // Partial streaming delta from Claude CLI (--include-partial-messages)
      if (event.type === "stream_event" && typeof event.event === "object" && event.event !== null) {
        const inner = event.event as Record<string, unknown>;
        if (
          inner.type === "content_block_delta" &&
          typeof inner.delta === "object" &&
          inner.delta !== null
        ) {
          const delta = inner.delta as Record<string, unknown>;
          if (delta.type === "text_delta" && typeof delta.text === "string") {
            emitText(delta.text);
          }
        }
        return;
      }

      // Fallback: full assistant message event
      if (event.type === "assistant" && typeof event.message === "object" && event.message !== null) {
        const msg = event.message as Record<string, unknown>;
        if (Array.isArray(msg.content)) {
          const combined = msg.content
            .filter(
              (b): b is { type: string; text: string } =>
                typeof b === "object" &&
                b !== null &&
                (b as { type?: string }).type === "text" &&
                typeof (b as { text?: string }).text === "string"
            )
            .map((b) => b.text)
            .join("");
          if (combined.length > emittedLength) {
            emitText(combined.slice(emittedLength));
          }
        }
        return;
      }

      // Final result event
      if (event.type === "result" && typeof event.result === "string") {
        if (event.result.length > emittedLength) {
          emitText(event.result.slice(emittedLength));
        }
      }
    });

    child.stderr.on("data", (chunk: Buffer) => {
      stderrOutput += chunk.toString("utf8");
    });

    child.on("error", (err) => {
      if (settled) return;
      settled = true;
      options.signal?.removeEventListener("abort", onAbort);
      reject(new Error(`Failed to spawn Claude CLI (${config.claudeBin}): ${err.message}`));
    });

    child.on("close", (code) => {
      if (settled) return;
      settled = true;
      options.signal?.removeEventListener("abort", onAbort);
      if (options.signal?.aborted) {
        resolve({ fullText, claudeSessionId: capturedSessionId });
        return;
      }
      if (code !== 0 && !fullText) {
        reject(
          new Error(
            stderrOutput.trim() || `Claude CLI exited with code ${code ?? "unknown"}`
          )
        );
        return;
      }
      resolve({ fullText, claudeSessionId: capturedSessionId });
    });
  });
}
