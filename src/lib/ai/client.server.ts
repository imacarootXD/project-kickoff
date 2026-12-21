import { GatewayError, streamMessage } from "@lovable.dev/ai-gateway";
import type { EVALUATOR_MODEL, STUDENT_MODEL } from "@/lib/study/config";

/** Part of a message: text, or a picture (used only for the whiteboard). */
export type AiBlock =
  | { type: "text"; text: string }
  | { type: "image"; source: { type: "base64"; media_type: "image/png"; data: string } };

export interface AiMessage {
  role: "user" | "assistant";
  content: string | AiBlock[];
}

export interface AiTextRequest {
  model: typeof STUDENT_MODEL | typeof EVALUATOR_MODEL;
  system: string;
  messages: AiMessage[];
  maxTokens: number;
  /** Called with each new piece of text as it arrives. */
  onDelta?: (text: string) => void;
}

export interface AiTextResult {
  text: string;
  inputTokens: number;
  outputTokens: number;
}

/** One call to the AI. Always streamed and read to the end; max_tokens is always set. */
export async function runAiText(req: AiTextRequest): Promise<AiTextResult> {
  const stream = await streamMessage({
    model: req.model,
    max_tokens: req.maxTokens,
    system: req.system,
    messages: req.messages,
  });
  let text = "";
  let inputTokens = 0;
  let outputTokens = 0;
  for await (const event of stream) {
    if (event.type === "message_start") {
      inputTokens = event.message.usage.input_tokens;
    } else if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
      text += event.delta.text;
      req.onDelta?.(event.delta.text);
    } else if (event.type === "message_delta") {
      outputTokens = event.usage.output_tokens;
    }
  }
  return { text, inputTokens, outputTokens };
}

/** A plain-language message for the user. Details stay on the server. */
export function describeAiError(error: unknown): string {
  if (error instanceof GatewayError) {
    if (error.httpStatus === 402) {
      return "The AI allowance for this app has run out. Please ask the app's owner to top it up, then try again.";
    }
    if (error.httpStatus === 429) {
      return "The AI is busy just now. Please wait a moment and try again.";
    }
    return "The AI could not be reached. Your message is saved. Please try again.";
  }
  return "Something went wrong. Your message is saved. Please try again.";
}
