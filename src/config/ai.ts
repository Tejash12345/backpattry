import { Request } from "express";

type AiRequest = {
  system: string;
  messages: { role: "user" | "assistant"; content: string }[];
  maxTokens: number;
};

// The address of the apps-ai function (Supabase), which holds the AI keys. Without it the
// AI features stay hidden.
const aiUrl = () => (process.env.APPS_AI_URL || "").trim();

export const isAiEnabled = () => Boolean(aiUrl());

// Vercel gives every request a short-lived signed token. That is all the function needs,
// so there is no key to store here.
export const askAIForJson = async (
  req: Request,
  { system, messages, maxTokens }: AiRequest
): Promise<unknown> => {
  const response = await fetch(aiUrl(), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${req.headers["x-vercel-oidc-token"]}`,
    },
    body: JSON.stringify({ system, messages, json: true, fast: true, maxTokens }),
    signal: AbortSignal.timeout(45_000),
  });

  if (!response.ok) {
    throw new Error(`AI service answered ${response.status}`);
  }

  const { text } = (await response.json()) as { text: string };
  return JSON.parse(text);
};
