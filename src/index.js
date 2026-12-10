const MODEL = "@cf/meta/llama-3.1-8b-instruct";
const MAX_MESSAGES = 24;
const MAX_MESSAGE_LENGTH = 12000;

const SYSTEM_PROMPT = [
  "You are Nexora, the AI assistant inside Nexora Flow.",
  "Be helpful, accurate, thoughtful, and clear.",
  "Use readable Markdown when it improves the answer.",
  "If you are uncertain, say so instead of inventing facts.",
  "Do not claim to have performed actions outside this chat.",
  "Keep the response focused on the user's request."
].join(" ");

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff"
    }
  });
}

function corsHeaders(request) {
  const origin = request.headers.get("Origin");
  const allowed = origin && new URL(request.url).origin === origin ? origin : null;
  return {
    ...(allowed ? { "access-control-allow-origin": allowed } : {}),
    "access-control-allow-methods": "POST, OPTIONS",
    "access-control-allow-headers": "Content-Type",
    "vary": "Origin"
  };
}

function cleanMessages(body) {
  if (Array.isArray(body.messages)) {
    return body.messages
      .filter(item => item && ["user", "assistant"].includes(item.role))
      .slice(-MAX_MESSAGES)
      .map(item => ({
        role: item.role,
        content: String(item.content ?? "").slice(0, MAX_MESSAGE_LENGTH)
      }))
      .filter(item => item.content.trim());
  }

  if (typeof body.message === "string" && body.message.trim()) {
    return [{ role: "user", content: body.message.trim().slice(0, MAX_MESSAGE_LENGTH) }];
  }

  return null;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/health") {
      return new Response(JSON.stringify({ status: "ok", service: "Nexora Flow" }), {
        headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
      });
    }

    if (url.pathname === "/api/chat") {
      if (request.method === "OPTIONS") {
        return new Response(null, { status: 204, headers: corsHeaders(request) });
      }

      if (request.method !== "POST") {
        return json({ error: "Method not allowed." }, 405);
      }

      if (!env.AI) {
        return json({ error: "The AI binding is missing. Add a Workers AI binding named AI." }, 503);
      }

      let body;
      try {
        body = await request.json();
      } catch {
        return json({ error: "The request body must be valid JSON." }, 400);
      }

      const messages = cleanMessages(body);
      if (!messages || messages.length === 0) {
        return json({ error: "Enter a message before sending." }, 400);
      }

      try {
        const result = await env.AI.run(MODEL, {
          messages: [
            { role: "system", content: SYSTEM_PROMPT },
            ...messages
          ],
          max_tokens: 1200,
          temperature: 0.65
        });

        const reply = result?.response;
        if (typeof reply !== "string" || !reply.trim()) {
          return json({ error: "The AI service returned an empty response. Please try again." }, 502);
        }

        return json({ reply: reply.trim() });
      } catch (error) {
        console.error("Workers AI request failed:", error);
        return json({
          error: "Nexora could not reach its AI model. Please try again in a moment."
        }, 502);
      }
    }

    return env.ASSETS.fetch(request);
  }
};
