import "server-only";

// AI client — OpenAI-compatible chat completions, provider-swappable via env.
// Coarena free Model API by default; any OpenAI-compatible provider works by
// changing AI_API_URL / AI_API_KEY / AI_MODEL. Every call has a hard timeout,
// and callers MUST fall back to the rule-based text when this throws — the
// AI is an enhancement, never a dependency.

const DEFAULT_URL = "https://coarena.ai/api/v1";
const DEFAULT_MODEL = "deepseek-v4-1-flash-1017";

export interface AiConfig {
  url: string;
  key: string;
  model: string;
}

export function aiConfig(): AiConfig | null {
  const key = process.env.AI_API_KEY || "";
  if (!key) return null; // AI not configured → callers use rule-based text
  return {
    url: (process.env.AI_API_URL || DEFAULT_URL).replace(/\/$/, ""),
    key,
    model: process.env.AI_MODEL || DEFAULT_MODEL,
  };
}

/**
 * One chat completion. Returns the assistant message content, or null on any
 * failure (timeout, 4xx/5xx, rate limit, bad JSON envelope) — null means
 * "fall back", never an exception escaping to the caller.
 */
export async function aiComplete(
  messages: { role: "system" | "user"; content: string }[],
  opts: { maxTokens?: number; timeoutMs?: number } = {}
): Promise<{ text: string; model: string } | null> {
  const cfg = aiConfig();
  if (!cfg) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? 120_000);
  try {
    const res = await fetch(`${cfg.url}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${cfg.key}`,
      },
      body: JSON.stringify({
        model: cfg.model,
        messages,
        max_tokens: opts.maxTokens ?? 700,
        temperature: 0.4,
      }),
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const data = (await res.json().catch(() => null)) as {
      choices?: { message?: { content?: string } }[];
    } | null;
    const text = data?.choices?.[0]?.message?.content ?? "";
    return text.trim() ? { text: text.trim(), model: cfg.model } : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Extract the first JSON object from a model reply (handles ```json fences). */
export function extractJson<T>(text: string): T | null {
  const cleaned = text.replace(/```(?:json)?/g, "").trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(cleaned.slice(start, end + 1)) as T;
  } catch {
    return null;
  }
}
