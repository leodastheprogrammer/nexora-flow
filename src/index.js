
export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // Health check
    if (url.pathname === "/api/health" && request.method === "GET") {
      return Response.json({
        ok: true,
        service: "Nexora Flow",
        ai: Boolean(env.AI)
      });
    }

    // AI chat endpoint
    if (url.pathname === "/api/chat" && request.method === "POST") {
      if (!env.AI) {
        return Response.json(
          { error: "AI service is not configured." },
          { status: 503 }
        );
      }

      try {
        const body = await request.json();
        const message = body?.message;

        if (
          typeof message !== "string" ||
          !message.trim() ||
          message.length > 12000
        ) {
          return Response.json(
            { error: "Enter a message under 12,000 characters." },
            { status: 400 }
          );
        }

        const result = await env.AI.run(
          "@cf/meta/llama-3.1-8b-instruct",
          {
            messages: [
              {
                role: "system",
                content:
                  "You are Nexora, the AI assistant powering Nexora Flow. Be intelligent, helpful, clear, thoughtful, and conversational. Give useful explanations and structured answers when appropriate. Never claim to have capabilities or information you do not have."
              },
              {
                role: "user",
                content: message.trim()
              }
            ]
          }
        );

        const reply = result?.response;

        if (typeof reply !== "string" || !reply.trim()) {
          throw new Error("The AI returned an empty response.");
        }

        return Response.json({ reply });

      } catch (error) {
        console.error("Nexora chat error:", error);

        return Response.json(
          { error: "Nexora couldn't generate a response. Please try again." },
          { status: 500 }
        );
      }
    }

    if (url.pathname.startsWith("/api/")) {
      return Response.json(
        { error: "API endpoint not found." },
        { status: 404 }
      );
    }

    return env.ASSETS.fetch(request);
  }
};
