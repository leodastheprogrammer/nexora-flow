export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // AI chat endpoint
    if (url.pathname === "/api/chat" && request.method === "POST") {
      try {
        const body = await request.json();

        if (!body.message || typeof body.message !== "string") {
          return Response.json(
            { error: "Please enter a message." },
            { status: 400 }
          );
        }

        const result = await env.AI.run(
          "@cf/meta/llama-3.1-8b-instruct",
          {
            messages: [
              {
                role: "system",
                content: "You are Nexora, the AI assistant powering Nexora Flow. Be helpful, clear, thoughtful, and concise."
              },
              {
                role: "user",
                content: body.message
              }
            ]
          }
        );

        return Response.json({
          reply: result.response
        });

      } catch (error) {
        return Response.json(
          { error: "Nexora AI could not process your request." },
          { status: 500 }
        );
      }
    }

    // Serve the website normally
    return env.ASSETS.fetch(request);
  }
};
