/* ==========================================================================
   NEXORA FLOW — APPLICATION
   Local conversation management + Cloudflare Workers AI chat integration.
   ========================================================================== */

(() => {
  "use strict";

  const CONFIG = Object.freeze({
    apiEndpoint: "/api/chat",
    storageKey: "nexora-flow.conversations.v2",
    themeKey: "nexora-flow.theme",
    maxHistory: 80,
    maxMessagesPerRequest: 20,
    maxInputLength: 12000
  });

  const state = {
    conversations: [],
    currentId: null,
    currentView: "chat",
    isSending: false,
    searchTerm: "",
    lastRequestMessages: [],
    activeMenuId: null
  };

  const elements = {};

  function byId(id) {
    return document.getElementById(id);
  }

  function cacheElements() {
    [
      "appShell", "sidebar", "closeSidebar", "menuButton", "sidebarScrim",
      "newChatButton", "historyList", "emptyHistory", "historySearchButton",
      "historySearchWrap", "historySearch", "libraryCount", "themeButton",
      "topbarSettings", "settingsButton", "chatView", "libraryView",
      "activityView", "topbarContext", "welcomeScreen", "chatScrollArea",
      "chatThread", "composerDock", "chatForm", "promptBox", "sendButton",
      "characterCount", "suggestionGrid", "navChat", "navLibrary",
      "navActivity", "librarySearch", "libraryGrid", "libraryResultCount",
      "activityPanel", "modalBackdrop", "closeSettings", "doneSettings",
      "clearChatsButton", "confirmBackdrop", "cancelClear", "confirmClear",
      "toastRegion", "messageMenu", "promptToolsButton"
    ].forEach(id => {
      elements[id] = byId(id);
    });
  }

  function createId() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") {
      return window.crypto.randomUUID();
    }
    return `chat-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  }

  function now() {
    return new Date().toISOString();
  }

  function formatDate(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "Recently";
    const today = new Date();
    const sameDay = date.toDateString() === today.toDateString();
    if (sameDay) {
      return date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    }
    return date.toLocaleDateString([], { month: "short", day: "numeric" });
  }

  function formatLongDate(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "Unknown date";
    return date.toLocaleString([], {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit"
    });
  }

  function escapeHtml(value) {
    return String(value)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");
  }

  function safeText(value) {
    return String(value ?? "").replace(/\u0000/g, "");
  }

  function loadConversations() {
    try {
      const raw = localStorage.getItem(CONFIG.storageKey);
      const parsed = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(parsed)) return [];
      return parsed
        .filter(item => item && typeof item.id === "string" && Array.isArray(item.messages))
        .slice(0, CONFIG.maxHistory)
        .map(item => ({
          id: item.id,
          title: safeText(item.title || "New conversation").slice(0, 100),
          createdAt: item.createdAt || now(),
          updatedAt: item.updatedAt || item.createdAt || now(),
          messages: item.messages
            .filter(message => message && ["user", "assistant"].includes(message.role))
            .map(message => ({
              role: message.role,
              content: safeText(message.content).slice(0, CONFIG.maxInputLength),
              createdAt: message.createdAt || now()
            }))
        }));
    } catch (error) {
      console.warn("Could not load Nexora conversations:", error);
      return [];
    }
  }

  function saveConversations() {
    try {
      localStorage.setItem(
        CONFIG.storageKey,
        JSON.stringify(state.conversations.slice(0, CONFIG.maxHistory))
      );
    } catch (error) {
      showToast("Browser storage is full. Export or remove older chats.");
      console.warn("Could not save Nexora conversations:", error);
    }
    updateCounts();
  }

  function getCurrentConversation() {
    return state.conversations.find(item => item.id === state.currentId) || null;
  }

  function createConversation(firstMessage = "") {
    const conversation = {
      id: createId(),
      title: makeTitle(firstMessage || "New conversation"),
      createdAt: now(),
      updatedAt: now(),
      messages: []
    };
    state.conversations.unshift(conversation);
    state.currentId = conversation.id;
    saveConversations();
    renderHistory();
    return conversation;
  }

  function makeTitle(value) {
    const clean = safeText(value).replace(/\s+/g, " ").trim();
    if (!clean) return "New conversation";
    return clean.length > 46 ? `${clean.slice(0, 43).trimEnd()}…` : clean;
  }

  function updateConversationTitle(conversation) {
    const firstUser = conversation.messages.find(message => message.role === "user");
    if (firstUser) conversation.title = makeTitle(firstUser.content);
  }

  function updateCounts() {
    if (elements.libraryCount) {
      elements.libraryCount.textContent = String(state.conversations.length);
    }
  }

  function renderHistory() {
    const list = elements.historyList;
    if (!list) return;
    list.replaceChildren();

    const filtered = state.conversations.filter(conversation => {
      return conversation.title.toLowerCase().includes(state.searchTerm.toLowerCase());
    });

    if (filtered.length === 0) {
      const empty = document.createElement("div");
      empty.className = "empty-history";
      empty.innerHTML = `<span class="empty-history-icon">✳</span><span>${state.searchTerm ? "No matching conversations." : "Your conversations will appear here."}</span>`;
      list.appendChild(empty);
      updateCounts();
      return;
    }

    filtered.forEach(conversation => {
      const item = document.createElement("div");
      item.className = `history-item${conversation.id === state.currentId ? " active" : ""}`;
      item.dataset.id = conversation.id;

      const title = document.createElement("span");
      title.className = "history-item-title";
      title.textContent = conversation.title;

      const more = document.createElement("button");
      more.className = "history-item-more";
      more.type = "button";
      more.setAttribute("aria-label", `Options for ${conversation.title}`);
      more.title = "Conversation options";
      more.innerHTML = `<svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/></svg>`;
      more.addEventListener("click", event => {
        event.stopPropagation();
        openConversationMenu(conversation.id, more);
      });

      item.append(title, more);
      item.addEventListener("click", event => {
        if (event.target.closest(".history-item-more")) return;
        openConversation(conversation.id);
      });
      list.appendChild(item);
    });

    updateCounts();
  }

  function renderMessages() {
    const conversation = getCurrentConversation();
    elements.chatThread.replaceChildren();

    if (!conversation || conversation.messages.length === 0) {
      elements.chatScrollArea.classList.remove("visible");
      elements.welcomeScreen.classList.remove("hidden");
      return;
    }

    elements.welcomeScreen.classList.add("hidden");
    elements.chatScrollArea.classList.add("visible");

    conversation.messages.forEach(message => {
      renderMessage(message);
    });

    scrollToBottom(false);
  }

  function renderMessage(message, options = {}) {
    const wrapper = document.createElement("article");
    wrapper.className = `chat-message${options.error ? " message-error" : ""}`;
    wrapper.dataset.messageId = message.id || "";

    const avatar = document.createElement("div");
    avatar.className = `message-avatar${message.role === "user" ? " user-avatar" : ""}`;
    avatar.textContent = message.role === "user" ? "Y" : "N";

    const main = document.createElement("div");
    main.className = "message-main";

    const meta = document.createElement("div");
    meta.className = "message-meta";

    const author = document.createElement("span");
    author.className = "message-author";
    author.textContent = message.role === "user" ? "You" : "Nexora";

    const time = document.createElement("span");
    time.className = "message-time";
    time.textContent = formatDate(message.createdAt || now());

    meta.append(author, time);

    const content = document.createElement("div");
    content.className = "message-content";
    content.innerHTML = renderMarkdown(message.content || "");

    main.append(meta, content);

    if (message.role === "assistant" && !options.typing) {
      const actions = document.createElement("div");
      actions.className = "message-actions";

      const copy = createMessageAction("Copy", "copy", message.content);
      actions.appendChild(copy);

      const regenerate = createMessageAction("Regenerate", "regenerate", message.id);
      actions.appendChild(regenerate);

      main.appendChild(actions);
    }

    wrapper.append(avatar, main);
    elements.chatThread.appendChild(wrapper);
    return wrapper;
  }

  function createMessageAction(label, action, value) {
    const button = document.createElement("button");
    button.className = "message-action";
    button.type = "button";
    button.dataset.action = action;
    button.dataset.value = value || "";
    button.innerHTML = action === "copy"
      ? `<svg viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/></svg><span>${label}</span>`
      : `<svg viewBox="0 0 24 24"><path d="M20 7v5h-5M4 17v-5h5"/><path d="M5.5 9A7 7 0 0 1 18 6l2 2M4 16l2 2a7 7 0 0 0 12.5-3"/></svg><span>${label}</span>`;
    button.addEventListener("click", () => handleMessageAction(action, value));
    return button;
  }

  function renderMarkdown(input) {
    // A small safe Markdown renderer: raw HTML is escaped before formatting.
    const escaped = escapeHtml(input);
    const codeBlocks = [];
    let output = escaped.replace(/```([\w-]*)\n?([\s\S]*?)```/g, (_, language, code) => {
      const token = `@@CODEBLOCK${codeBlocks.length}@@`;
      codeBlocks.push(`<pre><code>${code.trimEnd()}</code></pre>`);
      return token;
    });

    output = output.replace(/`([^`\n]+)`/g, "<code>$1</code>");
    output = output.replace(/^### (.+)$/gm, "<h3>$1</h3>");
    output = output.replace(/^## (.+)$/gm, "<h2>$1</h2>");
    output = output.replace(/^# (.+)$/gm, "<h1>$1</h1>");
    output = output.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
    output = output.replace(/\*(.+?)\*/g, "<em>$1</em>");
    output = output.replace(/^&gt; (.+)$/gm, "<blockquote>$1</blockquote>");

    output = output.replace(/(?:^|\n)(- .+(?:\n- .+)*)/g, block => {
      const items = block.trim().split("\n").map(line => `<li>${line.replace(/^- /, "")}</li>`).join("");
      return `\n<ul>${items}</ul>`;
    });

    output = output.replace(/(?:^|\n)(\d+\. .+(?:\n\d+\. .+)*)/g, block => {
      const items = block.trim().split("\n").map(line => `<li>${line.replace(/^\d+\. /, "")}</li>`).join("");
      return `\n<ol>${items}</ol>`;
    });

    output = output
      .split(/\n{2,}/)
      .map(block => {
        const trimmed = block.trim();
        if (!trimmed) return "";
        if (/^@@CODEBLOCK\d+@@$/.test(trimmed)) return trimmed;
        if (/^<(h[1-3]|ul|ol|blockquote|pre)/.test(trimmed)) return trimmed;
        return `<p>${trimmed.replace(/\n/g, "<br>")}</p>`;
      })
      .join("");

    codeBlocks.forEach((html, index) => {
      output = output.replace(`@@CODEBLOCK${index}@@`, html);
    });
    return output;
  }

  function showTyping() {
    const wrapper = document.createElement("article");
    wrapper.className = "chat-message";
    wrapper.id = "typingMessage";
    wrapper.innerHTML = `
      <div class="message-avatar">N</div>
      <div class="message-main">
        <div class="message-meta"><span class="message-author">Nexora</span><span class="message-time">Thinking</span></div>
        <div class="typing-indicator" aria-label="Nexora is thinking"><span></span><span></span><span></span></div>
      </div>`;
    elements.chatThread.appendChild(wrapper);
    scrollToBottom();
  }

  function hideTyping() {
    byId("typingMessage")?.remove();
  }

  function scrollToBottom(smooth = true) {
    requestAnimationFrame(() => {
      elements.chatScrollArea.scrollTo({
        top: elements.chatScrollArea.scrollHeight,
        behavior: smooth ? "smooth" : "auto"
      });
    });
  }

  async function sendMessage(rawText) {
    const content = safeText(rawText).trim();
    if (!content || state.isSending) return;

    if (content.length > CONFIG.maxInputLength) {
      showToast("That message is too long.");
      return;
    }

    let conversation = getCurrentConversation();
    if (!conversation) conversation = createConversation(content);

    const userMessage = {
      id: createId(),
      role: "user",
      content,
      createdAt: now()
    };

    conversation.messages.push(userMessage);
    conversation.updatedAt = now();
    updateConversationTitle(conversation);
    saveConversations();

    elements.welcomeScreen.classList.add("hidden");
    elements.chatScrollArea.classList.add("visible");
    renderMessage(userMessage);
    elements.promptBox.value = "";
    updateComposer();
    state.isSending = true;
    setComposerBusy(true);
    showTyping();

    const recentMessages = conversation.messages
      .slice(-CONFIG.maxMessagesPerRequest)
      .map(message => ({
        role: message.role,
        content: message.content
      }));

    state.lastRequestMessages = recentMessages;

    try {
      const response = await fetch(CONFIG.apiEndpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: recentMessages })
      });

      let payload;
      try {
        payload = await response.json();
      } catch {
        throw new Error("The server returned an unreadable response.");
      }

      if (!response.ok) {
        throw new Error(payload?.error || `Request failed (${response.status}).`);
      }

      if (typeof payload.reply !== "string" || !payload.reply.trim()) {
        throw new Error("Nexora received an empty response. Please try again.");
      }

      const assistantMessage = {
        id: createId(),
        role: "assistant",
        content: payload.reply.trim(),
        createdAt: now()
      };

      conversation.messages.push(assistantMessage);
      conversation.updatedAt = now();
      saveConversations();
      hideTyping();
      renderMessage(assistantMessage);
      renderHistory();
      scrollToBottom();
    } catch (error) {
      hideTyping();
      const errorMessage = {
        id: createId(),
        role: "assistant",
        content: `**I couldn't complete that request.**\n\n${error.message || "Please check your connection and try again."}`,
        createdAt: now()
      };
      renderMessage(errorMessage, { error: true });
      showToast("AI request failed. Your message is still saved.");
      console.error("Nexora chat error:", error);
    } finally {
      state.isSending = false;
      setComposerBusy(false);
      elements.promptBox.focus();
    }
  }

  function setComposerBusy(busy) {
    elements.sendButton.disabled = busy;
    elements.promptBox.disabled = busy;
    elements.sendButton.innerHTML = busy
      ? `<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>`
      : `<svg viewBox="0 0 24 24"><path d="M12 19V5m-7 7 7-7 7 7"/></svg>`;
    elements.sendButton.setAttribute("aria-label", busy ? "Sending message" : "Send message");
  }

  function updateComposer() {
    const length = elements.promptBox.value.length;
    elements.characterCount.textContent = `${length.toLocaleString()} / 12,000`;
    elements.promptBox.style.height = "auto";
    elements.promptBox.style.height = `${Math.min(elements.promptBox.scrollHeight, 180)}px`;
    elements.sendButton.disabled = state.isSending || !elements.promptBox.value.trim();
  }

  function openConversation(id) {
    if (state.isSending) {
      showToast("Wait for Nexora to finish the current response.");
      return;
    }
    state.currentId = id;
    state.currentView = "chat";
    switchView("chat");
    renderHistory();
    renderMessages();
    closeSidebar();
  }

  function startNewConversation() {
    if (state.isSending) {
      showToast("Wait for the current response to finish.");
      return;
    }
    state.currentId = null;
    state.currentView = "chat";
    switchView("chat");
    elements.chatThread.replaceChildren();
    elements.chatScrollArea.classList.remove("visible");
    elements.welcomeScreen.classList.remove("hidden");
    elements.promptBox.value = "";
    updateComposer();
    renderHistory();
    closeSidebar();
    elements.promptBox.focus();
  }

  function switchView(view) {
    state.currentView = view;
    const views = {
      chat: elements.chatView,
      library: elements.libraryView,
      activity: elements.activityView
    };
    Object.entries(views).forEach(([name, element]) => {
      element.classList.toggle("active", name === view);
    });

    [elements.navChat, elements.navLibrary, elements.navActivity].forEach(button => {
      button.classList.toggle("active", button.dataset.view === view);
    });

    elements.topbarContext.textContent = {
      chat: "Workspace",
      library: "Library",
      activity: "Activity"
    }[view] || "Workspace";

    if (view === "library") renderLibrary();
    if (view === "activity") renderActivity();
    closeSidebar();
  }

  function renderLibrary() {
    const grid = elements.libraryGrid;
    const term = (elements.librarySearch.value || "").trim().toLowerCase();
    const matches = state.conversations.filter(conversation => {
      const content = conversation.messages.map(message => message.content).join(" ").toLowerCase();
      return conversation.title.toLowerCase().includes(term) || content.includes(term);
    });

    elements.libraryResultCount.textContent = `${matches.length} conversation${matches.length === 1 ? "" : "s"}`;
    grid.replaceChildren();

    if (matches.length === 0) {
      const empty = document.createElement("div");
      empty.className = "empty-state";
      empty.innerHTML = `<div><strong>${term ? "No results found" : "Your library is waiting"}</strong><span>${term ? "Try another search term." : "Start a conversation and it will appear here."}</span></div>`;
      grid.appendChild(empty);
      return;
    }

    matches.forEach(conversation => {
      const card = document.createElement("button");
      card.className = "library-card";
      card.type = "button";
      const first = conversation.messages.find(message => message.role === "user");
      const preview = first ? first.content : "No messages yet";
      card.innerHTML = `
        <div class="library-card-top"><span class="library-card-icon">✳</span><span>${escapeHtml(formatLongDate(conversation.updatedAt))}</span></div>
        <strong>${escapeHtml(conversation.title)}</strong>
        <p>${escapeHtml(preview)}</p>`;
      card.addEventListener("click", () => openConversation(conversation.id));
      grid.appendChild(card);
    });
  }

  function renderActivity() {
    const panel = elements.activityPanel;
    panel.replaceChildren();

    const events = state.conversations
      .flatMap(conversation => conversation.messages.map(message => ({
        conversation,
        message
      })))
      .sort((a, b) => new Date(b.message.createdAt) - new Date(a.message.createdAt))
      .slice(0, 35);

    if (events.length === 0) {
      panel.innerHTML = `<div class="empty-state"><div><strong>No activity yet</strong><span>Your recent work will show up here.</span></div></div>`;
      return;
    }

    events.forEach(event => {
      const item = document.createElement("div");
      item.className = "activity-item";
      const marker = document.createElement("div");
      marker.className = "activity-marker";
      marker.textContent = event.message.role === "user" ? "↗" : "✳";

      const copy = document.createElement("div");
      copy.className = "activity-copy";
      const strong = document.createElement("strong");
      strong.textContent = event.message.role === "user"
        ? `You asked: ${event.conversation.title}`
        : `Nexora replied in ${event.conversation.title}`;
      const detail = document.createElement("span");
      detail.textContent = `${formatLongDate(event.message.createdAt)} · ${event.message.content.slice(0, 125)}`;
      copy.append(strong, detail);
      item.append(marker, copy);
      item.addEventListener("click", () => openConversation(event.conversation.id));
      item.style.cursor = "pointer";
      panel.appendChild(item);
    });
  }

  function applyTheme(theme) {
    const selected = theme === "light" ? "light" : "dark";
    document.documentElement.dataset.theme = selected;
    document.querySelector('meta[name="theme-color"]')?.setAttribute(
      "content",
      selected === "dark" ? "#080a12" : "#f4f6fb"
    );
    try {
      localStorage.setItem(CONFIG.themeKey, selected);
    } catch {
      // Theme still works for this session when storage is unavailable.
    }

    document.querySelectorAll("[data-theme-choice]").forEach(button => {
      button.classList.toggle("selected", button.dataset.themeChoice === selected);
    });
  }

  function loadTheme() {
    let saved = "dark";
    try {
      saved = localStorage.getItem(CONFIG.themeKey) || "dark";
    } catch {
      saved = "dark";
    }
    applyTheme(saved);
  }

  function openSettings() {
    elements.modalBackdrop.classList.remove("hidden");
    elements.closeSettings.focus();
  }

  function closeSettings() {
    elements.modalBackdrop.classList.add("hidden");
  }

  function openConfirm() {
    elements.confirmBackdrop.classList.remove("hidden");
    elements.cancelClear.focus();
  }

  function closeConfirm() {
    elements.confirmBackdrop.classList.add("hidden");
  }

  function clearAllConversations() {
    state.conversations = [];
    state.currentId = null;
    saveConversations();
    renderHistory();
    renderMessages();
    renderLibrary();
    renderActivity();
    closeConfirm();
    closeSettings();
    showToast("Conversation history cleared.");
  }

  function showToast(message) {
    const toast = document.createElement("div");
    toast.className = "toast";
    toast.innerHTML = `<span class="toast-icon">✓</span><span>${escapeHtml(message)}</span>`;
    elements.toastRegion.appendChild(toast);
    window.setTimeout(() => {
      toast.style.opacity = "0";
      toast.style.transform = "translateY(6px)";
      window.setTimeout(() => toast.remove(), 220);
    }, 2800);
  }

  function openConversationMenu(id, anchor) {
    const menu = elements.messageMenu;
    state.activeMenuId = id;
    menu.innerHTML = `
      <button type="button" data-menu-action="rename">✎ <span>Rename</span></button>
      <button type="button" data-menu-action="export">⇩ <span>Export as text</span></button>
      <button type="button" class="danger" data-menu-action="delete">⌫ <span>Delete</span></button>`;
    menu.classList.remove("hidden");

    const rect = anchor.getBoundingClientRect();
    const menuWidth = 165;
    const left = Math.min(window.innerWidth - menuWidth - 10, Math.max(10, rect.right - menuWidth));
    const top = Math.min(window.innerHeight - 145, rect.bottom + 5);
    menu.style.left = `${left}px`;
    menu.style.top = `${top}px`;
  }

  function closeConversationMenu() {
    elements.messageMenu.classList.add("hidden");
    state.activeMenuId = null;
  }

  function handleMenuAction(action) {
    const conversation = state.conversations.find(item => item.id === state.activeMenuId);
    closeConversationMenu();
    if (!conversation) return;

    if (action === "rename") {
      const title = window.prompt("Enter a new conversation title:", conversation.title);
      if (title && title.trim()) {
        conversation.title = makeTitle(title);
        conversation.updatedAt = now();
        saveConversations();
        renderHistory();
        renderLibrary();
        showToast("Conversation renamed.");
      }
    }

    if (action === "export") {
      exportConversation(conversation);
    }

    if (action === "delete") {
      const confirmed = window.confirm(`Delete "${conversation.title}"?`);
      if (!confirmed) return;
      state.conversations = state.conversations.filter(item => item.id !== conversation.id);
      if (state.currentId === conversation.id) {
        state.currentId = null;
        elements.chatThread.replaceChildren();
        elements.chatScrollArea.classList.remove("visible");
        elements.welcomeScreen.classList.remove("hidden");
      }
      saveConversations();
      renderHistory();
      renderLibrary();
      renderActivity();
      showToast("Conversation deleted.");
    }
  }

  function exportConversation(conversation) {
    const lines = [
      `Nexora Flow — ${conversation.title}`,
      `Created: ${formatLongDate(conversation.createdAt)}`,
      "",
      ...conversation.messages.flatMap(message => [
        `${message.role === "user" ? "You" : "Nexora"} — ${formatLongDate(message.createdAt)}`,
        message.content,
        ""
      ])
    ];

    const blob = new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${conversation.title.replace(/[^a-z0-9-_ ]/gi, "").trim().replace(/\s+/g, "-") || "nexora-conversation"}.txt`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    showToast("Conversation exported.");
  }

  async function handleMessageAction(action, value) {
    if (action === "copy") {
      try {
        await navigator.clipboard.writeText(value);
        showToast("Response copied.");
      } catch {
        showToast("Clipboard access is unavailable in this browser.");
      }
      return;
    }

    if (action === "regenerate") {
      const conversation = getCurrentConversation();
      if (!conversation || state.isSending) return;
      const index = conversation.messages.findIndex(message => message.id === value);
      if (index < 0) return;
      const previousUser = conversation.messages.slice(0, index).reverse().find(message => message.role === "user");
      if (!previousUser) return;

      conversation.messages = conversation.messages.slice(0, Math.max(0, index - 1));
      saveConversations();
      renderMessages();
      await sendMessage(previousUser.content);
    }
  }

  function openSidebar() {
    elements.sidebar.classList.add("open");
    elements.sidebarScrim.classList.add("visible");
  }

  function closeSidebar() {
    elements.sidebar.classList.remove("open");
    elements.sidebarScrim.classList.remove("visible");
  }

  function toggleHistorySearch() {
    elements.historySearchWrap.classList.toggle("hidden");
    if (!elements.historySearchWrap.classList.contains("hidden")) {
      elements.historySearch.focus();
    } else {
      elements.historySearch.value = "";
      state.searchTerm = "";
      renderHistory();
    }
  }

  function handleGlobalClick(event) {
    if (!event.target.closest("#messageMenu") && !event.target.closest(".history-item-more")) {
      closeConversationMenu();
    }
  }

  function bindEvents() {
    elements.chatForm.addEventListener("submit", event => {
      event.preventDefault();
      sendMessage(elements.promptBox.value);
    });

    elements.promptBox.addEventListener("input", updateComposer);
    elements.promptBox.addEventListener("keydown", event => {
      if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        elements.chatForm.requestSubmit();
      }
    });

    document.querySelectorAll(".suggestion-card").forEach(button => {
      button.addEventListener("click", () => sendMessage(button.dataset.prompt || ""));
    });

    elements.newChatButton.addEventListener("click", startNewConversation);
    elements.navChat.addEventListener("click", () => switchView("chat"));
    elements.navLibrary.addEventListener("click", () => switchView("library"));
    elements.navActivity.addEventListener("click", () => switchView("activity"));

    elements.menuButton.addEventListener("click", openSidebar);
    elements.closeSidebar.addEventListener("click", closeSidebar);
    elements.sidebarScrim.addEventListener("click", closeSidebar);

    elements.themeButton.addEventListener("click", () => {
      const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
      applyTheme(next);
    });

    elements.topbarSettings.addEventListener("click", openSettings);
    elements.settingsButton.addEventListener("click", openSettings);
    elements.closeSettings.addEventListener("click", closeSettings);
    elements.doneSettings.addEventListener("click", closeSettings);
    elements.modalBackdrop.addEventListener("click", event => {
      if (event.target === elements.modalBackdrop) closeSettings();
    });

    document.querySelectorAll("[data-theme-choice]").forEach(button => {
      button.addEventListener("click", () => applyTheme(button.dataset.themeChoice));
    });

    elements.clearChatsButton.addEventListener("click", openConfirm);
    elements.cancelClear.addEventListener("click", closeConfirm);
    elements.confirmClear.addEventListener("click", clearAllConversations);
    elements.confirmBackdrop.addEventListener("click", event => {
      if (event.target === elements.confirmBackdrop) closeConfirm();
    });

    elements.historySearchButton.addEventListener("click", toggleHistorySearch);
    elements.historySearch.addEventListener("input", event => {
      state.searchTerm = event.target.value.trim();
      renderHistory();
    });

    elements.librarySearch.addEventListener("input", renderLibrary);

    elements.messageMenu.addEventListener("click", event => {
      const button = event.target.closest("[data-menu-action]");
      if (button) handleMenuAction(button.dataset.menuAction);
    });

    document.addEventListener("click", handleGlobalClick);

    elements.promptToolsButton.addEventListener("click", () => {
      showToast("More workspace tools are planned for a future release.");
    });

    document.addEventListener("keydown", event => {
      const key = event.key.toLowerCase();
      const modifier = event.metaKey || event.ctrlKey;

      if (modifier && key === "k") {
        event.preventDefault();
        startNewConversation();
      }

      if (key === "escape") {
        closeSettings();
        closeConfirm();
        closeConversationMenu();
        closeSidebar();
      }

      if (modifier && key === "l") {
        event.preventDefault();
        elements.promptBox.focus();
      }
    });

    window.addEventListener("resize", () => {
      if (window.innerWidth > 760) closeSidebar();
    });
  }

  function initialise() {
    cacheElements();
    state.conversations = loadConversations();
    loadTheme();
    bindEvents();
    renderHistory();
    updateComposer();

    if (state.conversations.length > 0) {
      const mostRecent = state.conversations[0];
      state.currentId = mostRecent.id;
      renderMessages();
    }

    updateCounts();
  }

  document.addEventListener("DOMContentLoaded", initialise);
})();
