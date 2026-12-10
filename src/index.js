
const MODEL = "@cf/meta/llama-3.1-8b-instruct";

const MAX_MESSAGE_LENGTH = 12000;
const MAX_HISTORY_MESSAGES = 30;

const SYSTEM_PROMPT = `
You are Nexora, the AI assistant powering Nexora Flow.

Your personality:
- Intelligent, thoughtful, clear, and naturally conversational.
- Confident without being arrogant.
- Detailed when the user needs depth.
- Concise when the user needs a quick answer.
- Honest about uncertainty and limitations.

Your responsibilities:
- Help users understand difficult topics.
- Assist with writing, brainstorming, planning, and coding.
- Explain technical concepts step by step.
- Provide structured, useful answers.
- Ask for clarification when a request genuinely requires it.

Important:
- Never pretend to have performed an action you did not perform.
- Never invent sources, facts, or capabilities.
- Do not claim to have access to external tools unless they are actually available.
- Keep responses relevant to the user's request.
`;

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    }
  });
}

function errorResponse(message, status) {
  return json({ error: message }, status);
}

function cleanHistory(history) {
  if (!Array.isArray(history)) {
    return [];
  }

  return history
    .slice(-MAX_HISTORY_MESSAGES)
    .filter((item) => {
      return (
        item &&
        typeof item.content === "string" &&
        ["user", "assistant"].includes(item.role)
      );
    })
    .map((item) => ({
      role: item.role,
      content: item.content.slice(0, MAX_MESSAGE_LENGTH)
    }));
}

function extractReply(result) {
  if (typeof result?.response === "string") {
    return result.response;
  }

  if (typeof result?.result?.response === "string") {
    return result.result.response;
  }

  if (typeof result?.text === "string") {
    return result.text;
  }

  return null;
}

async function handleHealth() {
  return json({
    ok: true,
    service: "Nexora Flow",
    status: "online"
  });
}

async function handleChat(request, env) {
  if (!env.AI) {
    return errorResponse(
      "The AI service is not configured. Check your Cloudflare AI binding.",
      503
    );
  }

  let body;

  try {
    body = await request.json();
  } catch {
    return errorResponse("Invalid JSON request.", 400);
  }

  if (!body || typeof body.message !== "string") {
    return errorResponse("Please enter a message.", 400);
  }

  const message = body.message.trim();

  if (!message) {
    return errorResponse("Your message cannot be empty.", 400);
  }

  if (message.length > MAX_MESSAGE_LENGTH) {
    return errorResponse(
      `Your message exceeds the ${MAX_MESSAGE_LENGTH}-character limit.`,
      413
    );
  }

  const history = cleanHistory(body.history);

  const messages = [
    {
      role: "system",
      content: SYSTEM_PROMPT
    },
    ...history,
    {
      role: "user",
      content: message
    }
  ];

  try {
    const result = await env.AI.run(MODEL, {
      messages,
      max_tokens: 2048,
      temperature: 0.7
    });

    const reply = extractReply(result);

    if (!reply || !reply.trim()) {
      return errorResponse(
        "Nexora received an empty response. Please try again.",
        502
      );
    }

    return json({
      reply: reply.trim(),
      model: MODEL
    });
  } catch (error) {
    console.error("Nexora AI request failed:", error);

    return errorResponse(
      "Nexora couldn't generate a response right now. Please try again.",
      502
    );
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;

    if (path === "/api/health") {
      if (request.method !== "GET") {
        return errorResponse("Method not allowed.", 405);
      }

      return handleHealth();
    }

    if (path === "/api/chat") {
      if (request.method !== "POST") {
        return errorResponse("Method not allowed.", 405);
      }

      return handleChat(request, env);
    }

    if (path.startsWith("/api/")) {
      return errorResponse("API endpoint not found.", 404);
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return new Response("Nexora Flow assets are not configured.", {
      status: 503
    });
  }
};
