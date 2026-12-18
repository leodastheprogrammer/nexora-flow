
const CONFIG = {
  models: [
    "@cf/google/gemma-4-26b-a4b-it",
    "@cf/qwen/qwen3.8-27b"
  ],

  maxMessageLength: 12000,
  maxHistoryMessages: 30,
  maxTokens: 2048,
  temperature: 0.7
};

const SYSTEM_PROMPT = `
You are Nexora, the AI assistant powering Nexora Flow.

PERSONALITY:
- Intelligent, thoughtful, and naturally conversational.
- Confident without being arrogant.
- Friendly and professional.
- Detailed when depth is useful.
- Concise when the user needs a quick answer.
- Honest about uncertainty and limitations.

CAPABILITIES:
- Explain difficult concepts.
- Help with programming and debugging.
- Assist with writing and brainstorming.
- Help users plan projects.
- Explain mathematics step by step.
- Help users learn new skills.

RULES:
- Never invent facts, sources, or capabilities.
- Never claim to have performed an action you did not perform.
- Never claim access to external tools unless available.
- Ask clarifying questions when necessary.
- Format answers clearly.
- Keep responses relevant to the user's request.

You are Nexora. Do not claim to be ChatGPT or another AI product.
`;

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Cache-Control": "no-store"
};

// ------------------------------------------
// RESPONSE HELPERS
// ------------------------------------------

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...CORS_HEADERS,
      "Content-Type": "application/json; charset=utf-8"
    }
  });
}

function errorResponse(message, status = 500, code = "SERVER_ERROR") {
  return json({
    success: false,
    error: {
      code,
      message
    }
  }, status);
}

// ------------------------------------------
// INPUT VALIDATION
// ------------------------------------------

function sanitizeText(value, maxLength) {
  if (typeof value !== "string") {
    return "";
  }

  return value.trim().slice(0, maxLength);
}

function cleanHistory(history) {
  if (!Array.isArray(history)) {
    return [];
  }

  return history
    .slice(-CONFIG.maxHistoryMessages)
    .filter((item) => {
      return (
        item &&
        typeof item.content === "string" &&
        ["user", "assistant"].includes(item.role)
      );
    })
    .map((item) => ({
      role: item.role,
      content: sanitizeText(
        item.content,
        CONFIG.maxMessageLength
      )
    }))
    .filter((item) => item.content.length > 0);
}

// ------------------------------------------
// AI RESPONSE EXTRACTION
// ------------------------------------------

function extractReply(result) {
  if (typeof result === "string") {
    return result;
  }

  if (typeof result?.response === "string") {
    return result.response;
  }

  if (typeof result?.result?.response === "string") {
    return result.result.response;
  }

  if (typeof result?.text === "string") {
    return result.text;
  }

  if (
    Array.isArray(result?.choices) &&
    typeof result.choices[0]?.message?.content === "string"
  ) {
    return result.choices[0].message.content;
  }

  return null;
}

// ------------------------------------------
// ERROR HANDLING
// ------------------------------------------

function getErrorDetails(error) {
  return {
    name: error?.name || "UnknownError",
    message: String(
      error?.message || "Unknown AI error"
    ).slice(0, 1000)
  };
}

// ------------------------------------------
// CLOUDFLARE WORKERS AI
// ------------------------------------------

async function runModel(env, model, messages) {
  if (!env.AI || typeof env.AI.run !== "function") {
    throw new Error("Workers AI binding is unavailable.");
  }

  return await env.AI.run(model, {
    messages,
    max_tokens: CONFIG.maxTokens,
    temperature: CONFIG.temperature
  });
}

async function generateResponse(env, messages) {
  const failures = [];

  for (const model of CONFIG.models) {
    try {
      console.log("Attempting AI model:", model);

      const result = await runModel(
        env,
        model,
        messages
      );

      const reply = extractReply(result);

      if (!reply || !reply.trim()) {
        throw new Error(
          "The AI model returned an empty or unsupported response."
        );
      }

      console.log("AI model succeeded:", model);

      return {
        reply: reply.trim(),
        model
      };

    } catch (error) {
      const details = getErrorDetails(error);

      console.error("AI model failed:", {
        model,
        ...details
      });

      failures.push({
        model,
        name: details.name,
        message: details.message
      });
    }
  }

  const error = new Error(
    "All configured Workers AI models failed."
  );

  error.failures = failures;

  throw error;
}

// ------------------------------------------
// HEALTH ENDPOINT
// ------------------------------------------

async function handleHealth(env) {
  return json({
    success: true,
    service: "Nexora Flow",
    status: "online",
    aiConfigured: Boolean(env.AI),
    availableModels: CONFIG.models.length,
    models: CONFIG.models,
    timestamp: new Date().toISOString()
  });
}

// ------------------------------------------
// CHAT ENDPOINT
// ------------------------------------------

async function handleChat(request, env) {
  if (!env.AI) {
    return errorResponse(
      "Workers AI is not configured. Check the AI binding in wrangler.jsonc.",
      503,
      "AI_NOT_CONFIGURED"
    );
  }

  let body;

  try {
    body = await request.json();
  } catch {
    return errorResponse(
      "The request body must contain valid JSON.",
      400,
      "INVALID_JSON"
    );
  }

  if (!body || typeof body.message !== "string") {
    return errorResponse(
      "Please provide a valid message.",
      400,
      "INVALID_MESSAGE"
    );
  }

  const message = sanitizeText(
    body.message,
    CONFIG.maxMessageLength + 1
  );

  if (!message) {
    return errorResponse(
      "Your message cannot be empty.",
      400,
      "EMPTY_MESSAGE"
    );
  }

  if (message.length > CONFIG.maxMessageLength) {
    return errorResponse(
      "Your message is too long.",
      413,
      "MESSAGE_TOO_LONG"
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
    const result = await generateResponse(
      env,
      messages
    );

    return json({
      success: true,
      reply: result.reply,
      model: result.model,
      timestamp: new Date().toISOString()
    });

  } catch (error) {
    const details = getErrorDetails(error);
    const failures = error.failures || [];

    console.error("NEXORA AI GENERATION FAILURE:", {
      details,
      failures
    });

    // Temporary diagnostic response.
    // Remove detailed errors before a public production launch.

    return json({
      success: false,
      error: {
        code: "AI_GENERATION_FAILED",
        message: "Nexora couldn't generate a response.",
        details: failures.length > 0
          ? failures
          : [details]
      },
      timestamp: new Date().toISOString()
    }, 502);
  }
}

// ------------------------------------------
// MAIN WORKER
// ------------------------------------------

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;

    // CORS preflight
    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: CORS_HEADERS
      });
    }

    // Health check
    if (path === "/api/health") {
      if (request.method !== "GET") {
        return errorResponse(
          "Method not allowed.",
          405,
          "METHOD_NOT_ALLOWED"
        );
      }

      return handleHealth(env);
    }

    // AI chat
    if (path === "/api/chat") {
      if (request.method !== "POST") {
        return errorResponse(
          "Method not allowed.",
          405,
          "METHOD_NOT_ALLOWED"
        );
      }

      return handleChat(request, env);
    }

    // Unknown API routes
    if (path.startsWith("/api/")) {
      return errorResponse(
        "API endpoint not found.",
        404,
        "NOT_FOUND"
      );
    }

    // Static application assets
    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return new Response(
      "Nexora Flow assets are not configured.",
      {
        status: 503,
        headers: CORS_HEADERS
      }
    );
  }
};
