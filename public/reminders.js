
(() => {
  "use strict";

  const STORAGE_KEY = "nexora_reminders_v1";
  const THEME_KEY = "nexora_reminders_theme";

  const $ = (selector) => document.querySelector(selector);

  const elements = {
    newButton: $("#newReminderButton"),
    emptyButton: $("#emptyCreateButton"),
    overlay: $("#editorOverlay"),
    closeButton: $("#closeEditor"),
    cancelButton: $("#cancelEditor"),
    form: $("#reminderForm"),
    heading: $("#editorHeading"),
    title: $("#reminderTitle"),
    description: $("#reminderDescription"),
    date: $("#reminderDate"),
    time: $("#reminderTime"),
    priority: $("#reminderPriority"),
    list: $("#reminderList"),
    empty: $("#emptyState"),
    listTitle: $("#listTitle"),
    listDescription: $("#listDescription"),
    sort: $("#sortReminders"),
    themeButton: $("#themeButton"),
    allCount: $("#allCount"),
    totalStat: $("#totalStat"),
    todayStat: $("#todayStat"),
    completedStat: $("#completedStat"),
    upcomingStat: $("#upcomingStat"),
    toastContainer: $("#toastContainer")
  };

  let reminders = loadReminders();
  let activeFilter = "all";
  let editingId = null;

  function loadReminders() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
      return Array.isArray(saved)
        ? saved.filter(item =>
            item &&
            typeof item.id === "string" &&
            typeof item.title === "string"
          )
        : [];
    } catch {
      return [];
    }
  }

  function saveReminders() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(reminders));
    } catch {
      showToast("Unable to save reminders in this browser.");
    }
  }

  function makeId() {
    if (window.crypto?.randomUUID) {
      return window.crypto.randomUUID();
    }

    return Date.now().toString(36) +
      Math.random().toString(36).slice(2);
  }

  function localDate(date = new Date()) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, character => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    })[character]);
  }

  function showToast(message) {
    const toast = document.createElement("div");
    toast.className = "toast";
    toast.textContent = message;
    elements.toastContainer.appendChild(toast);

    window.setTimeout(() => toast.remove(), 2800);
  }

  function formatDate(dateString) {
    if (!dateString) return "No date";

    const date = new Date(`${dateString}T00:00:00`);

    if (Number.isNaN(date.getTime())) return "Invalid date";

    const today = localDate();
    const tomorrowDate = new Date();
    tomorrowDate.setDate(tomorrowDate.getDate() + 1);
    const tomorrow = localDate(tomorrowDate);

    if (dateString === today) return "Today";
    if (dateString === tomorrow) return "Tomorrow";

    return date.toLocaleDateString(undefined, {
      day: "numeric",
      month: "short",
      year: "numeric"
    });
  }

  function formatTime(timeString) {
    if (!timeString) return "";

    const [hours, minutes] = timeString.split(":").map(Number);
    const date = new Date();
    date.setHours(hours, minutes, 0, 0);

    return date.toLocaleTimeString(undefined, {
      hour: "numeric",
      minute: "2-digit"
    });
  }

  function getFilteredReminders() {
    const today = localDate();

    let result = reminders.filter(reminder => {
      if (activeFilter === "completed") {
        return reminder.completed;
      }

      if (reminder.completed) return false;

      if (activeFilter === "today") {
        return reminder.date === today;
      }

      if (activeFilter === "upcoming") {
        return reminder.date > today;
      }

      return true;
    });

    const sortMode = elements.sort.value;

    if (sortMode === "priority") {
      const priorityOrder = {
        high: 0,
        normal: 1,
        low: 2
      };

      result.sort((a, b) =>
        (priorityOrder[a.priority] ?? 1) -
        (priorityOrder[b.priority] ?? 1)
      );
    } else if (sortMode === "created") {
      result.sort((a, b) => b.createdAt - a.createdAt);
    } else {
      result.sort((a, b) => {
        const dateComparison = (a.date || "").localeCompare(b.date || "");

        if (dateComparison !== 0) return dateComparison;

        return (a.time || "").localeCompare(b.time || "");
      });
    }

    return result;
  }

  function updateStatistics() {
    const today = localDate();

    const active = reminders.filter(item => !item.completed);
    const todayItems = active.filter(item => item.date === today);
    const upcoming = active.filter(item => item.date > today);
    const completed = reminders.filter(item => item.completed);

    elements.allCount.textContent = active.length;
    elements.totalStat.textContent = reminders.length;
    elements.todayStat.textContent = todayItems.length;
    elements.completedStat.textContent = completed.length;
    elements.upcomingStat.textContent = upcoming.length;
  }

  function updateHeading() {
    const headings = {
      all: ["All reminders", "Everything you need to remember."],
      today: ["Today", "Your reminders scheduled for today."],
      upcoming: ["Upcoming", "Tasks scheduled for future dates."],
      completed: ["Completed", "Everything you've marked as finished."]
    };

    const [title, description] = headings[activeFilter];

    elements.listTitle.textContent = title;
    elements.listDescription.textContent = description;
  }

  function render() {
    updateStatistics();
    updateHeading();

    const visible = getFilteredReminders();

    elements.list.innerHTML = visible.map(reminder => {
      const priority = ["low", "normal", "high"].includes(reminder.priority)
        ? reminder.priority
        : "normal";

      const description = reminder.description
        ? `<div class="reminder-description">${escapeHTML(reminder.description)}</div>`
        : "";

      const time = reminder.time
        ? ` · ${escapeHTML(formatTime(reminder.time))}`
        : "";

      return `
        <article class="reminder-card ${reminder.completed ? "completed" : ""}"
          data-id="${escapeHTML(reminder.id)}">

          <button class="complete-button" data-action="complete"
            aria-label="${reminder.completed ? "Mark incomplete" : "Complete reminder"}">
            ${reminder.completed ? "✓" : ""}
          </button>

          <div class="reminder-info">
            <div class="reminder-title">${escapeHTML(reminder.title)}</div>
            ${description}

            <div class="reminder-meta">
              <span class="meta-tag">◷ ${escapeHTML(formatDate(reminder.date))}${time}</span>
              <span class="priority ${priority}">${priority.toUpperCase()}</span>
            </div>
          </div>

          <div class="reminder-actions">
            <button class="action-button" data-action="edit"
              aria-label="Edit reminder" title="Edit">✎</button>
            <button class="action-button delete" data-action="delete"
              aria-label="Delete reminder" title="Delete">⌫</button>
          </div>
        </article>
      `;
    }).join("");

    elements.empty.hidden = visible.length !== 0;
    elements.list.hidden = visible.length === 0;

    document.querySelectorAll("[data-filter]").forEach(button => {
      button.classList.toggle(
        "active",
        button.dataset.filter === activeFilter
      );
    });
  }

  function openEditor(reminder = null) {
    editingId = reminder ? reminder.id : null;

    elements.form.reset();

    elements.heading.textContent = reminder
      ? "Edit reminder"
      : "New reminder";

    elements.title.value = reminder?.title || "";
    elements.description.value = reminder?.description || "";
    elements.date.value = reminder?.date || localDate();
    elements.time.value = reminder?.time || "";
    elements.priority.value = reminder?.priority || "normal";

    elements.overlay.hidden = false;

    window.setTimeout(() => elements.title.focus(), 50);
  }

  function closeEditor() {
    elements.overlay.hidden = true;
    editingId = null;
    elements.form.reset();
  }

  function saveReminder(event) {
    event.preventDefault();

    const title = elements.title.value.trim();
    const description = elements.description.value.trim();
    const date = elements.date.value;
    const time = elements.time.value;
    const priority = elements.priority.value;

    if (!title || !date) {
      showToast("Please enter a title and due date.");
      return;
    }

    const validDate = new Date(`${date}T00:00:00`);

    if (Number.isNaN(validDate.getTime())) {
      showToast("Please enter a valid date.");
      return;
    }

    if (!["low", "normal", "high"].includes(priority)) {
      showToast("Please choose a valid priority.");
      return;
    }

    if (editingId) {
      const existing = reminders.find(item => item.id === editingId);

      if (!existing) {
        showToast("That reminder could not be found.");
        closeEditor();
        return;
      }

      existing.title = title;
      existing.description = description;
      existing.date = date;
      existing.time = time;
      existing.priority = priority;
      existing.updatedAt = Date.now();

      showToast("Reminder updated.");
    } else {
      reminders.push({
        id: makeId(),
        title,
        description,
        date,
        time,
        priority,
        completed: false,
        createdAt: Date.now(),
        updatedAt: Date.now()
      });

      showToast("Reminder created.");
    }

    saveReminders();
    closeEditor();
    render();
  }

  function handleReminderAction(event) {
    const button = event.target.closest("[data-action]");
    if (!button) return;

    const card = button.closest(".reminder-card");
    if (!card) return;

    const reminder = reminders.find(item => item.id === card.dataset.id);
    if (!reminder) return;

    const action = button.dataset.action;

    if (action === "complete") {
      reminder.completed = !reminder.completed;
      reminder.updatedAt = Date.now();

      saveReminders();
      render();

      showToast(
        reminder.completed
          ? "Reminder completed."
          : "Reminder marked incomplete."
      );
    }

    if (action === "edit") {
      openEditor(reminder);
    }

    if (action === "delete") {
      const confirmed = window.confirm(
        `Delete "${reminder.title}"?`
      );

      if (!confirmed) return;

      reminders = reminders.filter(item => item.id !== reminder.id);

      saveReminders();
      render();
      showToast("Reminder deleted.");
    }
  }

  function setTheme(theme) {
    document.body.classList.toggle("light-theme", theme === "light");
    localStorage.setItem(THEME_KEY, theme);
  }

  function initializeTheme() {
    const savedTheme = localStorage.getItem(THEME_KEY);
    setTheme(savedTheme === "light" ? "light" : "dark");
  }

  function bindEvents() {
    elements.newButton.addEventListener("click", () => openEditor());
    elements.emptyButton.addEventListener("click", () => openEditor());

    elements.closeButton.addEventListener("click", closeEditor);
    elements.cancelButton.addEventListener("click", closeEditor);

    elements.form.addEventListener("submit", saveReminder);
    elements.list.addEventListener("click", handleReminderAction);

    elements.sort.addEventListener("change", render);

    elements.themeButton.addEventListener("click", () => {
      const isLight = document.body.classList.contains("light-theme");
      setTheme(isLight ? "dark" : "light");
    });

    document.querySelectorAll("[data-filter]").forEach(button => {
      button.addEventListener("click", () => {
        activeFilter = button.dataset.filter;
        render();
      });
    });

    elements.overlay.addEventListener("click", event => {
      if (event.target === elements.overlay) {
        closeEditor();
      }
    });

    document.addEventListener("keydown", event => {
      if (event.key === "Escape" && !elements.overlay.hidden) {
        closeEditor();
      }

      if (
        (event.ctrlKey || event.metaKey) &&
        event.key.toLowerCase() === "n" &&
        elements.overlay.hidden
      ) {
        event.preventDefault();
        openEditor();
      }
    });
  }

  function initialize() {
    initializeTheme();
    bindEvents();
    render();

    console.log("Nexora Reminders initialized.");
  }

  initialize();
})();
