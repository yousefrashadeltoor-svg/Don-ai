import type { ChatMessage } from "./types";

export interface TokenSaverResult {
  messages: ChatMessage[];
  system: string;
  originalChars: number;
  optimizedChars: number;
  savedTokensEst: number;
  compactedCount: number;
}

/**
 * Rough token estimation that works reasonably across Arabic, English, Chinese, and code.
 * Arabic/CJK use fewer chars per token than Latin prose.
 */
export function estimateTokens(text: string): number {
  if (!text) return 0;
  let nonAscii = 0;
  for (let i = 0; i < text.length; i += 1) {
    if (text.charCodeAt(i) > 127) nonAscii += 1;
  }
  const ascii = text.length - nonAscii;
  return Math.ceil(ascii / 4 + nonAscii / 2.2);
}

/** Strip redundant blank lines and excessive trailing spaces without altering code meaning. */
export function compactWhitespace(text: string): string {
  return text
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Summarize an oversized older tool result while keeping its critical head & tail. */
export function compactToolOutput(output: string, maxChars = 1600): string {
  if (!output || output.length <= maxChars) return output;
  const headSize = Math.floor(maxChars * 0.58);
  const tailSize = Math.floor(maxChars * 0.3);
  const omitted = output.length - headSize - tailSize;
  return `${output.slice(0, headSize)}\n\n[… تم ضغط ${omitted} حرفًا لتوفير التوكنز …]\n\n${output.slice(output.length - tailSize)}`;
}

/**
 * Real, lossless-leaning Token Saver:
 *  - Keeps the system prompt intact (just whitespace-trimmed).
 *  - Keeps the most recent 6 messages (and all latest tool results) verbatim.
 *  - Compacts older oversized tool dumps beyond 1,200 chars into crisp head+tail extracts.
 *  - If total context still exceeds budget (~24k tokens default when enabled), summarizes
 *    the oldest middle turns while keeping the original user goal and recent turns verbatim.
 */
export function optimizeContext(
  system: string,
  messages: ChatMessage[],
  options: { enabled: boolean; maxTokens?: number } = { enabled: true },
): TokenSaverResult {
  const cleanSystem = options.enabled ? compactWhitespace(system) : system;
  const originalChars =
    system.length +
    messages.reduce((sum, m) => sum + (m.content?.length ?? 0), 0);

  if (!options.enabled || messages.length <= 2) {
    return {
      messages,
      system: cleanSystem,
      originalChars,
      optimizedChars: cleanSystem.length + messages.reduce((sum, m) => sum + (m.content?.length ?? 0), 0),
      savedTokensEst: 0,
      compactedCount: 0,
    };
  }

  const maxTokens = options.maxTokens ?? 24000;
  const keepRecent = 6;
  let compactedCount = 0;

  // Step 1: Compact older large tool outputs (never touching the latest 4 messages).
  const step1 = messages.map((m, idx) => {
    const isOld = idx < messages.length - 4;
    if (m.role === "tool" && isOld && m.content.length > 1200) {
      compactedCount += 1;
      return { ...m, content: compactToolOutput(m.content, 1100) };
    }
    if (isOld && m.role === "assistant" && m.content.length > 4500) {
      compactedCount += 1;
      return { ...m, content: compactToolOutput(m.content, 3000) };
    }
    return { ...m, content: compactWhitespace(m.content) };
  });

  // Step 2: Estimate tokens; if above budget, compact the middle band cleanly.
  const totalEst =
    estimateTokens(cleanSystem) +
    step1.reduce((sum, m) => sum + estimateTokens(m.content), 0);

  let finalMessages = step1;
  if (totalEst > maxTokens && step1.length > keepRecent + 2) {
    const head = step1.slice(0, 1); // preserve the original goal
    const middle = step1.slice(1, step1.length - keepRecent);
    const tail = step1.slice(step1.length - keepRecent);

    const summaryLines = middle
      .filter((m) => m.role === "user" || m.role === "assistant")
      .map((m) => {
        const prefix = m.role === "user" ? "User" : "Assistant";
        const snippet = m.content.replace(/\s+/g, " ").trim().slice(0, 180);
        return snippet ? `- ${prefix}: ${snippet}${m.content.length > 180 ? "…" : ""}` : "";
      })
      .filter(Boolean);

    compactedCount += middle.length;
    const summaryMsg: ChatMessage = {
      role: "assistant",
      content: `[ملخص مضغوط للمحادثة السابقة لتوفير الرصيد مع حفظ السياق الأساسي]\n${summaryLines.slice(0, 16).join("\n")}`,
    };
    finalMessages = [...head, summaryMsg, ...tail];
  }

  const optimizedChars =
    cleanSystem.length +
    finalMessages.reduce((sum, m) => sum + (m.content?.length ?? 0), 0);
  const savedChars = Math.max(0, originalChars - optimizedChars);
  const savedTokensEst = estimateTokens("x".repeat(savedChars));

  return {
    messages: finalMessages,
    system: cleanSystem,
    originalChars,
    optimizedChars,
    savedTokensEst,
    compactedCount,
  };
}
