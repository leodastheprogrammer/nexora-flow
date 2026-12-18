
"use strict";

/* ============================================================
   NEXORA FLOW 2.1
   Complete Application Controller
   ============================================================ */

/* 01. CONFIGURATION */

const NEXORA_CONFIG = {
  apiEndpoint: "/api/chat",
  healthEndpoint: "/api/health",

  storageKey: "nexora-flow-data-v2",
  themeKey: "nexora-flow-theme",

  maxMessageLength: 12000,
  maxHistory: 50,
  maxHistoryMessages: 30,

  requestTimeout: 90000
};

/* 02. DOM UTILITIES */

const $ = (selector, parent = document) =>
  parent.querySelector(selector);

const $$ = (selector, parent = document) =>
  Array.from(parent.querySelectorAll(selector));

function getElement(...selectors) {
  for (const selector of selectors) {
    const element = $(selector);
    if (element) return element;
  }
  return null;
}

function createElement(tag, className, text) {
  const element = document.createElement(tag);

  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;

  return element;
}

function safeText(value) {
  return String(value ?? "");
}

function makeId() {
  return window.crypto?.randomUUID
    ? window.crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

/* 03. APPLICATION STATE */

const state = {
  conversations: [],
  activeConversationId: null,

  isGenerating: false,
  currentPage: "chat",
  theme: "dark",

  requestController: null,

  serverOnline: false,
  aiConfigured: false
};

/* 04. DOM REFERENCES */

const elements = {
  sidebar: getElement("#sidebar", ".sidebar"),
  menuButton: getElement("#menuButton"),
  mobileBackdrop: getElement("#mobileBackdrop"),

  newChatButton: getElement("#newChatButton"),

  chatForm: getElement("#chatForm"),
  promptBox: getElement("#promptBox"),
  sendButton: getElement("#sendButton"),

  welcome: getElement("#welcome"),
  chatArea: getElement("#chatArea"),
  messagesContainer: getElement("#messagesContainer"),

  historyList: getElement("#historyList"),

  settingsButton: getElement("#settingsButton"),
  settingsModal: getElement("#settingsModal"),
  closeSettingsButton: getElement("#closeSettingsButton"),

  toastContainer: getElement("#toastContainer"),

  themeToggle: getElement("#themeToggle"),

  connectionStatus: getElement("#connectionStatus"),

  workspaceTitle: getElement("#workspaceTitle"),
  conversationTitle: getElement("#conversationTitle"),

  characterCounter: getElement("#characterCounter")
};

/* 05. LOCAL STORAGE */

function loadSavedData() {
  try {
    const saved = localStorage.getItem(
      NEXORA_CONFIG.storageKey
    );

    if (!saved) return;

    const parsed = JSON.parse(saved);

    if (!Array.isArray(parsed.conversations)) return;

    state.conversations = parsed.conversations
      .filter(conversation =>
        conversation &&
        typeof conversation.id === "string" &&
        Array.isArray(conversation.messages)
      )
      .map(conversation => ({
        ...conversation,

        messages: conversation.messages
          .filter(message =>
            message &&
            ["user", "assistant"].includes(message.role) &&
            typeof message.content === "string"
          )
      }))
      .slice(0, NEXORA_CONFIG.maxHistory);

    if (typeof parsed.activeConversationId === "string") {
      state.activeConversationId = parsed.activeConversationId;
    }

    if (!getActiveConversation()) {
      state.activeConversationId = null;
    }

  } catch (error) {
    console.warn("Nexora: Failed to load saved data.", error);

    state.conversations = [];
    state.activeConversationId = null;
  }
}

function saveData() {
  try {
    localStorage.setItem(
      NEXORA_CONFIG.storageKey,
      JSON.stringify({
        conversations: state.conversations.slice(
          0,
          NEXORA_CONFIG.maxHistory
        ),
        activeConversationId: state.activeConversationId
      })
    );
  } catch (error) {
    console.warn("Nexora: Could not save data.", error);
    showToast("Unable to save conversation history.");
  }
}

/* 06. CONVERSATION MANAGEMENT */

function getActiveConversation() {
  return state.conversations.find(
    conversation =>
      conversation.id === state.activeConversationId
  ) || null;
}

function createConversation() {
  const conversation = {
    id: makeId(),
    title: "New conversation",
    createdAt: Date.now(),
    updatedAt: Date.now(),
    messages: []
  };

  state.conversations.unshift(conversation);

  state.activeConversationId = conversation.id;

  state.conversations = state.conversations.slice(
    0,
    NEXORA_CONFIG.maxHistory
  );

  saveData();
  renderHistory();
  renderConversation();

  return conversation;
}

function updateConversationTitle(conversation) {
  const firstMessage = conversation.messages.find(
    message => message.role === "user"
  );

  if (!firstMessage) return;

  const title = firstMessage.content
    .replace(/\s+/g, " ")
    .trim();

  conversation.title =
    title.length > 35
      ? title.slice(0, 35).trim() + "..."
      : title;
}

function addMessage(role, content, conversation) {
  if (!conversation) return null;

  const message = {
    id: makeId(),
    role,
    content: safeText(content),
    timestamp: Date.now()
  };

  conversation.messages.push(message);
  conversation.updatedAt = Date.now();

  updateConversationTitle(conversation);

  saveData();

  return message;
}

function deleteConversation(id) {
  state.conversations = state.conversations.filter(
    conversation => conversation.id !== id
  );

  if (state.activeConversationId === id) {
    state.activeConversationId =
      state.conversations[0]?.id || null;
  }

  saveData();
  renderHistory();
  renderConversation();
  updateActivityCounters();

  showToast("Conversation deleted.");
}

function openConversation(id) {
  if (state.isGenerating) {
    showToast("Wait for the current response to finish.");
    return;
  }

  const conversation = state.conversations.find(
    item => item.id === id
  );

  if (!conversation) return;

  state.activeConversationId = id;

  saveData();
  renderHistory();
  renderConversation();

  navigateTo("chat");
  closeSidebar();
}

/* 07. CONVERSATION HISTORY */

function renderHistory() {
  const container = elements.historyList;

  if (!container) return;

  container.replaceChildren();

  if (state.conversations.length === 0) {
    container.appendChild(
      createElement(
        "div",
        "empty-history",
        "Your conversations will appear here."
      )
    );

    return;
  }

  for (const conversation of state.conversations) {
    const entry = createElement("div", "history-entry");

    const openButton = createElement("button", "history-item");
    openButton.type = "button";

    if (conversation.id === state.activeConversationId) {
      openButton.classList.add("selected");
    }

    const icon = createElement("span", "history-icon", "◷");

    const title = createElement(
      "span",
      "history-title",
      conversation.title || "New conversation"
    );

    openButton.append(icon, title);

    openButton.addEventListener("click", () => {
      openConversation(conversation.id);
    });

    const deleteButton = createElement(
      "button",
      "history-delete",
      "×"
    );

    deleteButton.type = "button";
    deleteButton.title = "Delete conversation";
    deleteButton.setAttribute(
      "aria-label",
      "Delete conversation"
    );

    deleteButton.addEventListener("click", event => {
      event.stopPropagation();
      deleteConversation(conversation.id);
    });

    entry.append(openButton, deleteButton);
    container.appendChild(entry);
  }
}

/* 08. SAFE MESSAGE FORMATTING */

function escapeHTML(value) {
  return safeText(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function formatMessage(content) {
  let output = escapeHTML(content);
  const codeBlocks = [];

  output = output.replace(
    /```([\w-]*)\n?([\s\S]*?)```/g,
    (_, language, code) => {
      const index = codeBlocks.length;

      const label = language
        ? `<span class="code-language">${escapeHTML(language)}</span>`
        : "";

      codeBlocks.push(`
        <div class="message-code">
          ${label}
          <pre><code>${code.trim()}</code></pre>
        </div>
      `);

      return `NEXORA_CODE_BLOCK_${index}_END`;
    }
  );

  output = output.replace(
    /`([^`\n]+)`/g,
    "<code>$1</code>"
  );

  output = output.replace(
    /\*\*(.*?)\*\*/g,
    "<strong>$1</strong>"
  );

  output = output.replace(
    /(^|[^*])\*([^*\n]+)\*/g,
    "$1<em>$2</em>"
  );

  output = output.replace(
    /^### (.+)$/gm,
    "<h4>$1</h4>"
  );

  output = output.replace(
    /^## (.+)$/gm,
    "<h3>$1</h3>"
  );

  output = output.replace(
    /^# (.+)$/gm,
    "<h2>$1</h2>"
  );

  output = output.replace(
    /^(?:[-*]) (.+)$/gm,
    "<li>$1</li>"
  );

  output = output.replace(
    /((?:<li>[\s\S]*?<\/li>\s*)+)/g,
    "<ul>$1</ul>"
  );

  output = output
    .split(/\n{2,}/)
    .map(part => {
      const trimmed = part.trim();

      if (!trimmed) return "";

      if (/^<(h[2-4]|ul|pre|div)/.test(trimmed)) {
        return trimmed;
      }

      return `<p>${trimmed.replace(/\n/g, "<br>")}</p>`;
    })
    .join("");

  output = output.replace(
    /NEXORA_CODE_BLOCK_(\d+)_END/g,
    (_, index) => codeBlocks[Number(index)] || ""
  );

  return output;
}

/* 09. MESSAGE RENDERING */

function formatTime(timestamp) {
  return new Intl.DateTimeFormat(undefined, {
    hour: "2-digit",
    minute: "2-digit"
  }).format(new Date(timestamp));
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(safeText(text));
    showToast("Copied to clipboard.");
  } catch {
    const temporary = createElement("textarea");

    temporary.value = safeText(text);
    temporary.style.position = "fixed";
    temporary.style.opacity = "0";

    document.body.appendChild(temporary);
    temporary.select();

    const successful = document.execCommand("copy");

    temporary.remove();

    showToast(
      successful ? "Copied to clipboard." : "Could not copy text."
    );
  }
}

function renderMessage(message) {
  const isUser = message.role === "user";

  const wrapper = createElement(
    "article",
    `message ${isUser ? "user" : "assistant"}`
  );

  wrapper.dataset.messageId = message.id;

  const avatar = createElement(
    "div",
    "message-avatar",
    isUser ? "Y" : "N"
  );

  const content = createElement("div", "message-content");

  const bubble = createElement("div", "message-bubble");
  bubble.innerHTML = formatMessage(message.content);

  const meta = createElement("div", "message-meta");

  const sender = createElement(
    "span",
    "message-sender",
    isUser ? "You" : "Nexora"
  );

  const time = createElement(
    "span",
    "message-time",
    formatTime(message.timestamp)
  );

  meta.append(sender, time);
  content.append(bubble, meta);

  if (!isUser) {
    const actions = createElement("div", "message-actions");

    const copyButton = createElement(
      "button",
      "message-action",
      "Copy"
    );

    copyButton.type = "button";

    copyButton.addEventListener("click", () => {
      copyText(message.content);
    });

    actions.appendChild(copyButton);
    content.appendChild(actions);
  }

  wrapper.append(avatar, content);

  return wrapper;
}

function showConversationArea() {
  if (elements.welcome) {
    elements.welcome.style.display = "none";
  }

  if (elements.chatArea) {
    // Critical fix: remove the HTML hidden attribute.
    elements.chatArea.hidden = false;
    elements.chatArea.removeAttribute("hidden");
    elements.chatArea.classList.add("visible");
  }
}

function showWelcomeArea() {
  if (elements.welcome) {
    elements.welcome.style.display = "";
  }

  if (elements.chatArea) {
    elements.chatArea.classList.remove("visible");
    elements.chatArea.hidden = true;
  }
}

function renderConversation() {
  const conversation = getActiveConversation();
  const messages = elements.messagesContainer;

  if (!conversation || conversation.messages.length === 0) {
    if (messages) messages.replaceChildren();

    if (elements.conversationTitle) {
      elements.conversationTitle.textContent = "New conversation";
    }

    showWelcomeArea();
    return;
  }

  showConversationArea();

  if (elements.conversationTitle) {
    elements.conversationTitle.textContent =
      conversation.title || "New conversation";
  }

  if (!messages) {
    console.error("Nexora: #messagesContainer was not found.");
    return;
  }

  messages.replaceChildren();

  for (const message of conversation.messages) {
    messages.appendChild(renderMessage(message));
  }

  scrollMessagesToBottom();
}

function appendMessageToScreen(message) {
  if (!message) return;

  const messages = elements.messagesContainer;

  if (!messages) {
    console.error("Nexora: Cannot render message. #messagesContainer is missing.");
    return;
  }

  showConversationArea();

  messages.appendChild(renderMessage(message));

  const conversation = getActiveConversation();

  if (elements.conversationTitle && conversation) {
    elements.conversationTitle.textContent =
      conversation.title || "New conversation";
  }

  scrollMessagesToBottom();
}

function scrollMessagesToBottom() {
  const messages = elements.messagesContainer;

  if (!messages) return;

  requestAnimationFrame(() => {
    messages.scrollTo({
      top: messages.scrollHeight,
      behavior: "smooth"
    });
  });
}

/* 10. TYPING INDICATOR */

function showTypingIndicator() {
  const messages = elements.messagesContainer;

  if (!messages) return;

  removeTypingIndicator();

  const wrapper = createElement(
    "article",
    "message assistant typing-message"
  );

  wrapper.id = "nexoraTyping";

  const avatar = createElement(
    "div",
    "message-avatar",
    "N"
  );

  const content = createElement("div", "message-content");
  const bubble = createElement("div", "message-bubble");
  const indicator = createElement("div", "typing-indicator");

  for (let i = 0; i < 3; i++) {
    indicator.appendChild(createElement("span", ""));
  }

  bubble.appendChild(indicator);
  content.appendChild(bubble);
  wrapper.append(avatar, content);

  messages.appendChild(wrapper);

  scrollMessagesToBottom();
}

function removeTypingIndicator() {
  $("#nexoraTyping")?.remove();
}

/* 11. AI API */

async function requestNexora(message, conversation) {
  const controller = new AbortController();

  state.requestController = controller;

  const timeout = setTimeout(
    () => controller.abort(),
    NEXORA_CONFIG.requestTimeout
  );

  try {
    const previousMessages = (
      conversation?.messages || []
    ).slice(0, -1);

    const history = previousMessages
      .slice(-NEXORA_CONFIG.maxHistoryMessages)
      .filter(item =>
        item &&
        ["user", "assistant"].includes(item.role) &&
        typeof item.content === "string"
      )
      .map(item => ({
        role: item.role,
        content: item.content
      }));

    const response = await fetch(
      NEXORA_CONFIG.apiEndpoint,
      {
        method: "POST",

        headers: {
          "Content-Type": "application/json"
        },

        body: JSON.stringify({
          message,
          history
        }),

        signal: controller.signal,
        cache: "no-store"
      }
    );

    let data;

    try {
      data = await response.json();
    } catch {
      throw new Error(
        `The server returned an invalid response (HTTP ${response.status}).`
      );
    }

    if (!response.ok) {
      const error = data.error;

      let message = "Unknown server error.";

      if (typeof error === "string") {
        message = error;
      } else if (error && typeof error.message === "string") {
        message = error.message;
      }

      const details = Array.isArray(error?.details)
        ? error.details
        : [];

      if (details.length) {
        console.error("Nexora AI diagnostic details:", details);
      }

      throw new Error(`${message} (HTTP ${response.status})`);
    }

    if (
      data.success === false ||
      typeof data.reply !== "string" ||
      !data.reply.trim()
    ) {
      const message =
        typeof data.error === "string"
          ? data.error
          : data.error?.message ||
            "Nexora returned an empty response.";

      throw new Error(message);
    }

    return data.reply.trim();

  } catch (error) {
    if (error.name === "AbortError") {
      throw new Error(
        "The request timed out. Please try again."
      );
    }

    throw error;

  } finally {
    clearTimeout(timeout);
    state.requestController = null;
  }
}

/* 12. CHAT SUBMISSION */

async function sendMessage(rawMessage) {
  const message = safeText(rawMessage).trim();

  if (!message || state.isGenerating) return;

  if (message.length > NEXORA_CONFIG.maxMessageLength) {
    showToast("That message is too long.");
    return;
  }

  // Always navigate to Chat before rendering a message.
  navigateTo("chat");

  let conversation = getActiveConversation();

  if (!conversation) {
    conversation = createConversation();
  }

  state.isGenerating = true;

  setComposerLoading(true);

  const userMessage = addMessage(
    "user",
    message,
    conversation
  );

  // Display the user's message immediately.
  appendMessageToScreen(userMessage);

  renderHistory();
  updateActivityCounters();

  if (elements.promptBox) {
    elements.promptBox.value = "";
    resizeComposer();
    updateCharacterCounter();
  }

  showTypingIndicator();

  try {
    const reply = await requestNexora(
      message,
      conversation
    );

    removeTypingIndicator();

    const assistantMessage = addMessage(
      "assistant",
      reply,
      conversation
    );

    appendMessageToScreen(assistantMessage);

    saveData();
    renderHistory();
    updateActivityCounters();

  } catch (error) {
    removeTypingIndicator();

    console.error("Nexora chat error:", error);

    const errorMessage =
      error.message || "Something went wrong.";

    const failedMessage = addMessage(
      "assistant",
      `I couldn't complete that request.\n\n${errorMessage}`,
      conversation
    );

    appendMessageToScreen(failedMessage);

    showToast(errorMessage);

    saveData();
    renderHistory();
    updateActivityCounters();

  } finally {
    state.isGenerating = false;

    setComposerLoading(false);

    if (elements.promptBox) {
      elements.promptBox.focus();
    }
  }
}

/* 13. COMPOSER */

function setComposerLoading(loading) {
  const form = elements.chatForm;
  const send = elements.sendButton;
  const prompt = elements.promptBox;

  if (form) {
    form.classList.toggle("is-loading", loading);
  }

  if (send) {
    send.disabled = loading;

    send.setAttribute(
      "aria-label",
      loading ? "Generating response" : "Send message"
    );
  }

  if (prompt) {
    prompt.disabled = loading;
  }
}

function resizeComposer() {
  const textarea = elements.promptBox;

  if (!textarea) return;

  textarea.style.height = "auto";

  textarea.style.height =
    Math.min(textarea.scrollHeight, 180) + "px";
}

function updateCharacterCounter() {
  const counter = elements.characterCounter;
  const prompt = elements.promptBox;

  if (!counter || !prompt) return;

  counter.textContent =
    `${prompt.value.length.toLocaleString()} / ${NEXORA_CONFIG.maxMessageLength.toLocaleString()}`;
}

function setupComposer() {
  const form = elements.chatForm;
  const textarea = elements.promptBox;

  form?.addEventListener("submit", event => {
    event.preventDefault();

    if (!textarea || state.isGenerating) return;

    sendMessage(textarea.value);
  });

  textarea?.addEventListener("input", () => {
    resizeComposer();
    updateCharacterCounter();
  });

  textarea?.addEventListener("keydown", event => {
    if (
      event.key === "Enter" &&
      !event.shiftKey &&
      !event.isComposing
    ) {
      event.preventDefault();

      if (!state.isGenerating) {
        sendMessage(textarea.value);
      }
    }
  });

  updateCharacterCounter();
}

/* 14. NEW CHAT */

function startNewChat() {
  if (state.isGenerating) {
    showToast("Wait for the current response to finish.");
    return;
  }

  state.activeConversationId = null;

  if (elements.messagesContainer) {
    elements.messagesContainer.replaceChildren();
  }

  showWelcomeArea();

  if (elements.conversationTitle) {
    elements.conversationTitle.textContent = "New conversation";
  }

  if (elements.promptBox) {
    elements.promptBox.value = "";
    resizeComposer();
    updateCharacterCounter();
    elements.promptBox.focus();
  }

  saveData();
  renderHistory();
  updateActivityCounters();

  navigateTo("chat");
}

/* 15. SUGGESTIONS */

function setupSuggestions() {
  $$("[data-prompt]").forEach(button => {
    button.addEventListener("click", () => {
      const prompt = button.dataset.prompt;

      if (!prompt || state.isGenerating) return;

      navigateTo("chat");

      if (elements.promptBox) {
        elements.promptBox.value = prompt;
        resizeComposer();
        updateCharacterCounter();
      }

      sendMessage(prompt);
    });
  });
}

/* 16. NAVIGATION */

function navigateTo(pageName) {
  const page = safeText(pageName).toLowerCase();

  const names = {
    chat: "AI Chat",
    explore: "Explore",
    library: "Library",
    activity: "Activity"
  };

  if (!names[page]) return;

  state.currentPage = page;

  // Toggle both CSS state and the real HTML hidden attribute.
  $$("[data-page-content]").forEach(element => {
    const isActive = element.dataset.pageContent === page;

    element.hidden = !isActive;
    element.classList.toggle("active-page", isActive);
  });

  // Keep compatibility with page containers using .page.
  $$(".page").forEach(element => {
    const isActive =
      element.dataset.pageContent === page ||
      element.id === `${page}Page`;

    element.classList.toggle("active-page", isActive);
  });

  $$("[data-page]").forEach(button => {
    const isActive = button.dataset.page === page;

    button.classList.toggle("active", isActive);
    button.setAttribute("aria-current", isActive ? "page" : "false");
  });

  if (elements.workspaceTitle) {
    elements.workspaceTitle.textContent = names[page];
  }

  closeSidebar();
}

function setupNavigation() {
  $$("[data-page]").forEach(button => {
    button.addEventListener("click", () => {
      navigateTo(button.dataset.page);
    });
  });

  getElement("#exploreStartButton")?.addEventListener(
    "click",
    () => navigateTo("chat")
  );
}

/* 17. THEME SYSTEM */

function applyTheme(theme, persist = true) {
  state.theme = theme === "light" ? "light" : "dark";

  document.body.classList.toggle(
    "light",
    state.theme === "light"
  );

  document.documentElement.style.colorScheme = state.theme;

  if (persist) {
    try {
      localStorage.setItem(
        NEXORA_CONFIG.themeKey,
        state.theme
      );
    } catch (error) {
      console.warn("Nexora: Could not save theme.", error);
    }
  }

  $$("[data-theme]").forEach(button => {
    const active = button.dataset.theme === state.theme;

    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", String(active));
  });

  if (elements.themeToggle) {
    elements.themeToggle.setAttribute(
      "aria-label",
      state.theme === "dark"
        ? "Switch to light theme"
        : "Switch to dark theme"
    );
  }
}

function loadTheme() {
  let savedTheme = "dark";

  try {
    savedTheme =
      localStorage.getItem(NEXORA_CONFIG.themeKey) || "dark";
  } catch {
    savedTheme = "dark";
  }

  applyTheme(savedTheme, false);
}

function setupThemeControls() {
  $$("[data-theme]").forEach(button => {
    button.addEventListener("click", () => {
      applyTheme(button.dataset.theme);

      showToast(
        `${state.theme === "dark" ? "Dark" : "Light"} theme activated.`
      );
    });
  });

  elements.themeToggle?.addEventListener("click", () => {
    applyTheme(
      state.theme === "dark" ? "light" : "dark"
    );
  });
}

/* 18. SETTINGS */

function openSettings() {
  const modal = elements.settingsModal;

  if (!modal) return;

  modal.classList.add("open");
  modal.setAttribute("aria-hidden", "false");

  document.body.style.overflow = "hidden";
}

function closeSettings() {
  const modal = elements.settingsModal;

  if (!modal) return;

  modal.classList.remove("open");
  modal.setAttribute("aria-hidden", "true");

  document.body.style.overflow = "";
}

function setupSettings() {
  elements.settingsButton?.addEventListener(
    "click",
    openSettings
  );

  // Match the actual HTML ID.
  elements.closeSettingsButton?.addEventListener(
    "click",
    closeSettings
  );

  $$("[data-open-settings]").forEach(button => {
    button.addEventListener("click", openSettings);
  });

  elements.settingsModal?.addEventListener("click", event => {
    if (event.target === elements.settingsModal) {
      closeSettings();
    }
  });
}

/* 19. MOBILE SIDEBAR */

function openSidebar() {
  elements.sidebar?.classList.add("open");
  elements.mobileBackdrop?.classList.add("visible");
}

function closeSidebar() {
  elements.sidebar?.classList.remove("open");
  elements.mobileBackdrop?.classList.remove("visible");
}

function setupMobileSidebar() {
  elements.menuButton?.addEventListener("click", openSidebar);

  elements.mobileBackdrop?.addEventListener(
    "click",
    closeSidebar
  );

  getElement("#closeSidebar", ".sidebar-close")
    ?.addEventListener("click", closeSidebar);
}

/* 20. TOAST NOTIFICATIONS */

function showToast(message) {
  const container = elements.toastContainer;

  if (!container) {
    console.info("Nexora:", message);
    return;
  }

  const toast = createElement("div", "toast");

  const icon = createElement(
    "span",
    "toast-icon",
    "✦"
  );

  const text = createElement(
    "span",
    "toast-message",
    message
  );

  toast.append(icon, text);
  container.appendChild(toast);

  setTimeout(() => {
    toast.classList.add("removing");

    setTimeout(() => toast.remove(), 300);
  }, 3500);
}

/* 21. ACTIVITY COUNTERS */

function updateActivityCounters() {
  const totalConversations = state.conversations.length;

  const totalMessages = state.conversations.reduce(
    (total, conversation) =>
      total + conversation.messages.length,
    0
  );

  const conversationCounter = getElement(
    "#conversationCount",
    "[data-stat='conversations']"
  );

  const messageCounter = getElement(
    "#messageCount",
    "[data-stat='messages']"
  );

  if (conversationCounter) {
    conversationCounter.textContent =
      totalConversations.toLocaleString();
  }

  if (messageCounter) {
    messageCounter.textContent =
      totalMessages.toLocaleString();
  }
}

/* 22. KEYBOARD SHORTCUTS */

function setupKeyboardShortcuts() {
  document.addEventListener("keydown", event => {
    const isMac = navigator.platform
      .toUpperCase()
      .includes("MAC");

    const modifier = isMac
      ? event.metaKey
      : event.ctrlKey;

    if (
      modifier &&
      event.key.toLowerCase() === "k"
    ) {
      event.preventDefault();
      startNewChat();
    }

    if (event.key === "Escape") {
      closeSettings();
      closeSidebar();
    }

    if (
      modifier &&
      event.key.toLowerCase() === "b"
    ) {
      event.preventDefault();

      if (elements.sidebar?.classList.contains("open")) {
        closeSidebar();
      } else {
        openSidebar();
      }
    }
  });
}

/* 23. OTHER BUTTONS */

function setupButtons() {
  elements.newChatButton?.addEventListener(
    "click",
    startNewChat
  );

  getElement("#upgradeButton", ".upgrade-button")
    ?.addEventListener("click", () => {
      showToast("Nexora plans are not available yet.");
    });

  $$("[data-coming-soon]").forEach(button => {
    button.addEventListener("click", () => {
      showToast("This feature is still in development.");
    });
  });

  getElement("#shareConversationButton")
    ?.addEventListener("click", async () => {
      const conversation = getActiveConversation();

      if (!conversation || !conversation.messages.length) {
        showToast("There is no conversation to share.");
        return;
      }

      const transcript = conversation.messages
        .map(message =>
          `${message.role === "user" ? "You" : "Nexora"}:\n${message.content}`
        )
        .join("\n\n");

      await copyText(transcript);
    });

  getElement("#conversationMenuButton")
    ?.addEventListener("click", () => {
      showToast("Conversation options are coming soon.");
    });

  getElement("#attachButton")
    ?.addEventListener("click", () => {
      showToast("File attachments are coming soon.");
    });

  getElement("#toolsButton")
    ?.addEventListener("click", () => {
      showToast("More Nexora tools are coming soon.");
    });
}

/* 24. CONNECTION STATUS */

function updateConnectionStatus(status, message) {
  const container = elements.connectionStatus;

  if (!container) return;

  const dot = $(".connection-dot", container);
  const label = $(".connection-label", container);

  container.classList.remove(
    "connected",
    "error",
    "checking"
  );

  container.classList.add(status);

  if (label) {
    label.textContent = message;
  }

  if (dot) {
    dot.setAttribute("aria-hidden", "true");
  }
}

async function checkServerConnection() {
  updateConnectionStatus("checking", "Checking AI...");

  try {
    const response = await fetch(
      NEXORA_CONFIG.healthEndpoint,
      {
        method: "GET",
        cache: "no-store"
      }
    );

    if (!response.ok) {
      throw new Error(`Health check failed: HTTP ${response.status}`);
    }

    const data = await response.json();

    state.serverOnline = data.status === "online";
    state.aiConfigured = data.aiConfigured === true;

    if (!state.serverOnline) {
      updateConnectionStatus("error", "Server unavailable");
    } else if (!state.aiConfigured) {
      updateConnectionStatus("error", "AI binding missing");
    } else {
      updateConnectionStatus("connected", "AI service connected");
    }

    console.log("Nexora health check:", data);

  } catch (error) {
    state.serverOnline = false;
    state.aiConfigured = false;

    updateConnectionStatus("error", "Connection unavailable");

    console.warn("Nexora health check failed:", error);
  }
}

/* 25. INITIALIZATION */

function initializeNexora() {
  console.log(
    "%cNEXORA FLOW",
    "font-size:20px;font-weight:800;color:#9c8aff;"
  );

  console.log(
    "%cThink beyond. Flow beyond.",
    "font-size:11px;color:#8f95ad;"
  );

  loadSavedData();
  loadTheme();

  setupComposer();
  setupSuggestions();
  setupNavigation();
  setupThemeControls();
  setupSettings();
  setupMobileSidebar();
  setupKeyboardShortcuts();
  setupButtons();

  // Ensure the initial page state matches the HTML.
  navigateTo("chat");

  renderHistory();
  renderConversation();

  updateActivityCounters();

  checkServerConnection();

  console.log("Nexora Flow initialized successfully.");
}

if (document.readyState === "loading") {
  document.addEventListener(
    "DOMContentLoaded",
    initializeNexora,
    { once: true }
  );
} else {
  initializeNexora();
}
