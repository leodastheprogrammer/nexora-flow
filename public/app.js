
/* ============================================================
   NEXORA FLOW 2.1
   Complete application controller
   ============================================================ */

"use strict";

/* ============================================================
   01. CONFIGURATION
   ============================================================ */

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

/* ============================================================
   02. DOM UTILITIES
   ============================================================ */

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

  if (className) {
    element.className = className;
  }

  if (text !== undefined) {
    element.textContent = text;
  }

  return element;
}

function safeText(value) {
  return String(value ?? "");
}

function makeId() {
  if (window.crypto?.randomUUID) {
    return window.crypto.randomUUID();
  }

  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

/* ============================================================
   03. APPLICATION STATE
   ============================================================ */

const state = {
  conversations: [],
  activeConversationId: null,

  isGenerating: false,
  currentPage: "chat",
  theme: "dark",

  requestController: null,
  messageCount: 0,

  serverOnline: false,
  aiConfigured: false
};

const elements = {
  sidebar: getElement("#sidebar", ".sidebar"),
  menuButton: getElement("#menuButton", ".menu-button"),
  mobileBackdrop: getElement(
    "#mobileBackdrop",
    ".mobile-backdrop"
  ),

  newChatButton: getElement(
    "#newChatButton",
    ".new-chat-button"
  ),

  chatForm: getElement("#chatForm", ".composer"),
  promptBox: getElement(
    "#promptBox",
    ".composer textarea"
  ),

  welcome: getElement("#welcome", ".welcome-screen"),
  chatArea: getElement("#chatArea", ".chat-area"),

  messagesContainer: getElement(
    "#messagesContainer",
    ".messages-container"
  ),

  historyList: getElement(
    "#historyList",
    ".conversation-list"
  ),

  historyButton: getElement("#historyButton"),

  settingsButton: getElement("#settingsButton"),

  settingsModal: getElement(
    "#settingsModal",
    ".modal-backdrop"
  ),

  toastContainer: getElement(
    "#toastContainer",
    ".toast-container"
  ),

  sendButton: getElement(
    "#sendButton",
    ".send-button"
  ),

  themeToggle: getElement("#themeToggle")
};

/* ============================================================
   04. LOCAL STORAGE
   ============================================================ */

function loadSavedData() {
  try {
    const saved = localStorage.getItem(
      NEXORA_CONFIG.storageKey
    );

    if (!saved) return;

    const parsed = JSON.parse(saved);

    if (Array.isArray(parsed.conversations)) {
      state.conversations = parsed.conversations
        .filter(conversation => {
          return (
            conversation &&
            typeof conversation.id === "string" &&
            Array.isArray(conversation.messages)
          );
        })
        .map(conversation => ({
          ...conversation,

          messages: conversation.messages
            .filter(message => {
              return (
                message &&
                ["user", "assistant"].includes(message.role) &&
                typeof message.content === "string"
              );
            })
        }))
        .slice(0, NEXORA_CONFIG.maxHistory);
    }

    if (
      typeof parsed.activeConversationId === "string"
    ) {
      state.activeConversationId =
        parsed.activeConversationId;
    }

    if (
      !state.conversations.some(
        conversation =>
          conversation.id === state.activeConversationId
      )
    ) {
      state.activeConversationId = null;
    }

  } catch (error) {
    console.warn(
      "Nexora: Could not load saved conversations.",
      error
    );

    state.conversations = [];
    state.activeConversationId = null;
  }
}

function saveData() {
  try {
    const data = {
      conversations: state.conversations.slice(
        0,
        NEXORA_CONFIG.maxHistory
      ),

      activeConversationId:
        state.activeConversationId
    };

    localStorage.setItem(
      NEXORA_CONFIG.storageKey,
      JSON.stringify(data)
    );

  } catch (error) {
    console.warn(
      "Nexora: Could not save conversation history.",
      error
    );

    showToast(
      "Unable to save history in this browser."
    );
  }
}

/* ============================================================
   05. CONVERSATION MANAGEMENT
   ============================================================ */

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
  if (
    !conversation ||
    !Array.isArray(conversation.messages)
  ) {
    return;
  }

  const firstUserMessage = conversation.messages.find(
    message => message.role === "user"
  );

  if (!firstUserMessage) return;

  const title = firstUserMessage.content
    .replace(/\s+/g, " ")
    .trim();

  conversation.title =
    title.length > 35
      ? title.slice(0, 35).trim() + "..."
      : title;
}

function addMessage(
  role,
  content,
  conversation = getActiveConversation()
) {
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
  const conversation = state.conversations.find(
    item => item.id === id
  );

  if (!conversation) return;

  state.conversations = state.conversations.filter(
    item => item.id !== id
  );

  if (state.activeConversationId === id) {
    state.activeConversationId =
      state.conversations[0]?.id || null;
  }

  saveData();

  renderHistory();
  renderConversation();

  showToast("Conversation deleted.");
}

function openConversation(id) {
  const conversation = state.conversations.find(
    item => item.id === id
  );

  if (!conversation) return;

  if (state.isGenerating) {
    showToast(
      "Wait for the current response to finish."
    );

    return;
  }

  state.activeConversationId = id;

  saveData();

  renderHistory();
  renderConversation();

  closeSidebar();
}

/* ============================================================
   06. HISTORY RENDERING
   ============================================================ */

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
    const item = createElement(
      "div",
      "history-entry"
    );

    const openButton = createElement(
      "button",
      "history-item"
    );

    openButton.type = "button";

    if (
      conversation.id === state.activeConversationId
    ) {
      openButton.classList.add("selected");
    }

    const icon = createElement(
      "span",
      "history-icon",
      "◷"
    );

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

    item.append(openButton, deleteButton);

    container.appendChild(item);
  }
}

/* ============================================================
   07. SAFE MESSAGE FORMATTING
   ============================================================ */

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

  // Protect code blocks before formatting.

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

  // Inline code.

  output = output.replace(
    /`([^`\n]+)`/g,
    "<code>$1</code>"
  );

  // Bold.

  output = output.replace(
    /\*\*(.*?)\*\*/g,
    "<strong>$1</strong>"
  );

  // Italic.

  output = output.replace(
    /(^|[^*])\*([^*\n]+)\*/g,
    "$1<em>$2</em>"
  );

  // Headings.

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

  // Unordered lists.

  output = output.replace(
    /^(?:[-*]) (.+)$/gm,
    "<li>$1</li>"
  );

  output = output.replace(
    /((?:<li>[\s\S]*?<\/li>\s*)+)/g,
    "<ul>$1</ul>"
  );

  // Paragraphs.

  output = output
    .split(/\n{2,}/)
    .map(part => {
      const trimmed = part.trim();

      if (!trimmed) return "";

      if (
        /^<(h[2-4]|ul|pre|div)/.test(trimmed)
      ) {
        return trimmed;
      }

      return `<p>${trimmed.replace(/\n/g, "<br>")}</p>`;
    })
    .join("");

  // Restore protected code blocks.

  output = output.replace(
    /NEXORA_CODE_BLOCK_(\d+)_END/g,
    (_, index) => codeBlocks[Number(index)] || ""
  );

  return output;
}

/* ============================================================
   08. MESSAGE RENDERING
   ============================================================ */

function formatTime(timestamp) {
  return new Intl.DateTimeFormat(undefined, {
    hour: "2-digit",
    minute: "2-digit"
  }).format(new Date(timestamp));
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

  const content = createElement(
    "div",
    "message-content"
  );

  const bubble = createElement(
    "div",
    "message-bubble"
  );

  bubble.innerHTML = formatMessage(message.content);

  const meta = createElement(
    "div",
    "message-meta"
  );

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
    const actions = createElement(
      "div",
      "message-actions"
    );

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

function renderConversation() {
  const conversation = getActiveConversation();

  const welcome = elements.welcome;
  const chatArea = elements.chatArea;
  const messages = elements.messagesContainer;

  if (
    !conversation ||
    conversation.messages.length === 0
  ) {
    if (welcome) {
      welcome.style.display = "";
    }

    if (chatArea) {
      chatArea.classList.remove("visible");
    }

    if (messages) {
      messages.replaceChildren();
    }

    return;
  }

  if (welcome) {
    welcome.style.display = "none";
  }

  if (chatArea) {
    chatArea.classList.add("visible");
  }

  if (!messages) return;

  messages.replaceChildren();

  for (const message of conversation.messages) {
    messages.appendChild(renderMessage(message));
  }

  scrollMessagesToBottom();
}

function appendMessageToScreen(message) {
  const messages = elements.messagesContainer;

  if (!messages || !message) return;

  if (elements.welcome) {
    elements.welcome.style.display = "none";
  }

  if (elements.chatArea) {
    elements.chatArea.classList.add("visible");
  }

  messages.appendChild(renderMessage(message));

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

/* ============================================================
   09. TYPING INDICATOR
   ============================================================ */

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

  const content = createElement(
    "div",
    "message-content"
  );

  const bubble = createElement(
    "div",
    "message-bubble"
  );

  const indicator = createElement(
    "div",
    "typing-indicator"
  );

  for (let i = 0; i < 3; i++) {
    indicator.appendChild(
      createElement("span", "")
    );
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

/* ============================================================
   10. CHAT API
   ============================================================ */

async function requestNexora(message, conversation) {
  const controller = new AbortController();

  state.requestController = controller;

  const timeout = setTimeout(() => {
    controller.abort();
  }, NEXORA_CONFIG.requestTimeout);

  try {
    // Send previous messages as conversation context.
    // The current message is sent separately.

    const previousMessages = (
      conversation?.messages || []
    ).slice(0, -1);

    const history = previousMessages
      .slice(-NEXORA_CONFIG.maxHistoryMessages)
      .filter(item => {
        return (
          item &&
          ["user", "assistant"].includes(item.role) &&
          typeof item.content === "string"
        );
      })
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
        "Nexora received an invalid server response."
      );
    }

    // Support both the old and new backend error formats.

    if (!response.ok) {
      let serverMessage = "Unknown server error.";

      if (typeof data.error === "string") {
        serverMessage = data.error;
      } else if (
        data.error &&
        typeof data.error.message === "string"
      ) {
        serverMessage = data.error.message;
      } else if (typeof data.message === "string") {
        serverMessage = data.message;
      }

      throw new Error(
        `${serverMessage} (HTTP ${response.status})`
      );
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
        "The request took too long. Please try again."
      );
    }

    throw error;

  } finally {
    clearTimeout(timeout);

    state.requestController = null;
  }
}

/* ============================================================
   11. CHAT SUBMISSION
   ============================================================ */

async function sendMessage(rawMessage) {
  const message = safeText(rawMessage).trim();

  if (!message || state.isGenerating) return;

  if (
    message.length > NEXORA_CONFIG.maxMessageLength
  ) {
    showToast("That message is too long.");
    return;
  }

  let conversation = getActiveConversation();

  if (!conversation) {
    conversation = createConversation();
  }

  state.isGenerating = true;

  setComposerLoading(true);

  // Store and display the user's message.

  const userMessage = addMessage(
    "user",
    message,
    conversation
  );

  appendMessageToScreen(userMessage);

  renderHistory();

  if (elements.promptBox) {
    elements.promptBox.value = "";

    resizeComposer();
    updateCharacterCounter();
  }

  showTypingIndicator();

  try {
    // The conversation already contains the new user message.
    // requestNexora excludes that last message from history.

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

    state.messageCount++;

    updateActivityCounters();

    saveData();
    renderHistory();

  } catch (error) {
    removeTypingIndicator();

    const errorMessage =
      error.message || "Something went wrong.";

    console.error(
      "Nexora chat request failed:",
      error
    );

    const failedMessage = addMessage(
      "assistant",
      `I couldn't complete that request.\n\n${errorMessage}`,
      conversation
    );

    appendMessageToScreen(failedMessage);

    showToast(errorMessage);

  } finally {
    state.isGenerating = false;

    setComposerLoading(false);

    if (elements.promptBox) {
      elements.promptBox.focus();
    }
  }
}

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
      loading
        ? "Generating response"
        : "Send message"
    );

    send.innerHTML = loading
      ? `<span class="send-loading">···</span>`
      : `
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 19V5"></path>
          <path d="m5 12 7-7 7 7"></path>
        </svg>
      `;
  }

  if (prompt) {
    prompt.disabled = loading;
  }
}

/* ============================================================
   12. COMPOSER BEHAVIOUR
   ============================================================ */

function resizeComposer() {
  const textarea = elements.promptBox;

  if (!textarea) return;

  textarea.style.height = "auto";

  textarea.style.height =
    Math.min(textarea.scrollHeight, 180) + "px";
}

function updateCharacterCounter() {
  const counter = getElement(
    "#characterCounter",
    ".character-counter"
  );

  if (!counter || !elements.promptBox) return;

  counter.textContent =
    elements.promptBox.value.length.toLocaleString();
}

function setupComposer() {
  const form = elements.chatForm;
  const textarea = elements.promptBox;

  if (form) {
    form.addEventListener("submit", event => {
      event.preventDefault();

      if (!textarea) return;

      sendMessage(textarea.value);
    });
  }

  if (textarea) {
    textarea.addEventListener("input", () => {
      resizeComposer();
      updateCharacterCounter();
    });

    textarea.addEventListener("keydown", event => {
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
  }
}

/* ============================================================
   13. NEW CHAT
   ============================================================ */

function startNewChat() {
  if (state.isGenerating) {
    showToast(
      "Wait for the current response to finish."
    );

    return;
  }

  state.activeConversationId = null;

  if (elements.messagesContainer) {
    elements.messagesContainer.replaceChildren();
  }

  if (elements.chatArea) {
    elements.chatArea.classList.remove("visible");
  }

  if (elements.welcome) {
    elements.welcome.style.display = "";
  }

  if (elements.promptBox) {
    elements.promptBox.value = "";

    resizeComposer();
    updateCharacterCounter();

    elements.promptBox.focus();
  }

  renderHistory();

  saveData();

  closeSidebar();
}

/* ============================================================
   14. SUGGESTION BUTTONS
   ============================================================ */

function setupSuggestions() {
  $$("[data-prompt]").forEach(button => {
    button.addEventListener("click", () => {
      const prompt = button.dataset.prompt;

      if (!prompt) return;

      if (elements.promptBox) {
        elements.promptBox.value = prompt;

        resizeComposer();
        updateCharacterCounter();

        elements.promptBox.focus();
      }

      sendMessage(prompt);
    });
  });
}

/* ============================================================
   15. NAVIGATION
   ============================================================ */

function navigateTo(pageName) {
  const page = safeText(pageName).toLowerCase();

  const validPages = [
    "chat",
    "explore",
    "library",
    "activity"
  ];

  if (!validPages.includes(page)) return;

  state.currentPage = page;

  $$(".page").forEach(element => {
    element.classList.remove("active-page");
  });

  const target = getElement(
    `#${page}Page`,
    `[data-page-content="${page}"]`
  );

  if (target) {
    target.classList.add("active-page");
  }

  $$("[data-page]").forEach(button => {
    button.classList.toggle(
      "active",
      button.dataset.page === page
    );
  });

  const breadcrumb = getElement(
    "#currentPageName",
    ".breadcrumb strong"
  );

  if (breadcrumb) {
    const names = {
      chat: "AI Chat",
      explore: "Explore",
      library: "Library",
      activity: "Activity"
    };

    breadcrumb.textContent = names[page];
  }

  closeSidebar();
}

function setupNavigation() {
  $$("[data-page]").forEach(button => {
    button.addEventListener("click", () => {
      navigateTo(button.dataset.page);
    });
  });
}

/* ============================================================
   16. THEME SYSTEM
   ============================================================ */

function applyTheme(theme, persist = true) {
  state.theme =
    theme === "light" ? "light" : "dark";

  document.body.classList.toggle(
    "light",
    state.theme === "light"
  );

  document.documentElement.style.colorScheme =
    state.theme;

  if (persist) {
    try {
      localStorage.setItem(
        NEXORA_CONFIG.themeKey,
        state.theme
      );
    } catch (error) {
      console.warn(
        "Nexora: Theme preference could not be saved."
      );
    }
  }

  $$("[data-theme]").forEach(button => {
    button.classList.toggle(
      "active",
      button.dataset.theme === state.theme
    );

    button.setAttribute(
      "aria-pressed",
      String(button.dataset.theme === state.theme)
    );
  });

  const toggle = elements.themeToggle;

  if (toggle) {
    toggle.setAttribute(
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
      localStorage.getItem(NEXORA_CONFIG.themeKey) ||
      "dark";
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

  if (elements.themeToggle) {
    elements.themeToggle.addEventListener("click", () => {
      applyTheme(
        state.theme === "dark" ? "light" : "dark"
      );
    });
  }
}

/* ============================================================
   17. SETTINGS MODAL
   ============================================================ */

function openSettings() {
  const modal = elements.settingsModal;

  if (!modal) {
    showToast("Settings are not available.");
    return;
  }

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

  const closeButton = getElement(
    "#closeSettings",
    "[data-close-settings]"
  );

  closeButton?.addEventListener(
    "click",
    closeSettings
  );

  if (elements.settingsModal) {
    elements.settingsModal.addEventListener(
      "click",
      event => {
        if (event.target === elements.settingsModal) {
          closeSettings();
        }
      }
    );
  }
}

/* ============================================================
   18. MOBILE SIDEBAR
   ============================================================ */

function openSidebar() {
  elements.sidebar?.classList.add("open");

  elements.mobileBackdrop?.classList.add("visible");
}

function closeSidebar() {
  elements.sidebar?.classList.remove("open");

  elements.mobileBackdrop?.classList.remove("visible");
}

function setupMobileSidebar() {
  elements.menuButton?.addEventListener(
    "click",
    openSidebar
  );

  elements.mobileBackdrop?.addEventListener(
    "click",
    closeSidebar
  );

  const closeButton = getElement(
    "#closeSidebar",
    ".sidebar-close"
  );

  closeButton?.addEventListener(
    "click",
    closeSidebar
  );
}

/* ============================================================
   19. TOAST NOTIFICATIONS
   ============================================================ */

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

    setTimeout(() => {
      toast.remove();
    }, 300);

  }, 3500);
}

/* ============================================================
   20. CLIPBOARD
   ============================================================ */

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(
      safeText(text)
    );

    showToast("Copied to clipboard.");

  } catch {
    const temporary = createElement("textarea");

    temporary.value = safeText(text);

    temporary.style.position = "fixed";
    temporary.style.opacity = "0";

    document.body.appendChild(temporary);

    temporary.select();

    const successful =
      document.execCommand("copy");

    temporary.remove();

    showToast(
      successful
        ? "Copied to clipboard."
        : "Could not copy text."
    );
  }
}

/* ============================================================
   21. ACTIVITY COUNTERS
   ============================================================ */

function updateActivityCounters() {
  const totalConversations =
    state.conversations.length;

  const totalMessages = state.conversations.reduce(
    (total, conversation) => {
      return total + conversation.messages.length;
    },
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

/* ============================================================
   22. KEYBOARD SHORTCUTS
   ============================================================ */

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

/* ============================================================
   23. BUTTON CONNECTIONS
   ============================================================ */

function setupButtons() {
  elements.newChatButton?.addEventListener(
    "click",
    startNewChat
  );

  $$("[data-open-settings]").forEach(button => {
    button.addEventListener("click", openSettings);
  });

  const upgradeButton = getElement(
    "#upgradeButton",
    ".upgrade-button"
  );

  upgradeButton?.addEventListener("click", () => {
    showToast(
      "Nexora plans are not available yet."
    );
  });

  $$("[data-coming-soon]").forEach(button => {
    button.addEventListener("click", () => {
      showToast(
        "This feature is still in development."
      );
    });
  });
}

/* ============================================================
   24. CONNECTION STATUS
   ============================================================ */

async function checkServerConnection() {
  const indicator = getElement(
    "#statusIndicator",
    ".status-indicator"
  );

  const label = getElement(
    "#statusText",
    ".system-status span:last-child"
  );

  try {
    const response = await fetch(
      NEXORA_CONFIG.healthEndpoint,
      {
        method: "GET",
        cache: "no-store"
      }
    );

    if (!response.ok) {
      throw new Error("Server unavailable.");
    }

    const data = await response.json();

    state.serverOnline = data.status === "online";

    state.aiConfigured =
      data.aiConfigured === true;

    indicator?.classList.toggle(
      "error",
      !state.serverOnline || !state.aiConfigured
    );

    if (label) {
      if (!state.serverOnline) {
        label.textContent = "Server unavailable";
      } else if (!state.aiConfigured) {
        label.textContent = "AI binding missing";
      } else {
        label.textContent = "AI service connected";
      }
    }

    console.log(
      "Nexora connection status:",
      data
    );

  } catch (error) {
    state.serverOnline = false;

    if (label) {
      label.textContent = "Connection unavailable";
    }

    indicator?.classList.add("error");

    console.warn(
      "Nexora health check failed:",
      error
    );
  }
}

/* ============================================================
   25. INITIALIZATION
   ============================================================ */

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

  renderHistory();
  renderConversation();

  updateActivityCounters();

  checkServerConnection();

  console.log("Nexora Flow initialized.");
}

if (document.readyState === "loading") {
  document.addEventListener(
    "DOMContentLoaded",
    initializeNexora
  );
} else {
  initializeNexora();
}
