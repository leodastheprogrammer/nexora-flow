
(() => {
  "use strict";

  const STORAGE_KEY = "nexora_notes_v1";
  const THEME_KEY = "nexora_notes_theme";
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

  const elements = {
    sidebar: $("#sidebar"),
    newNote: $("#newNoteButton"),
    headingNewNote: $("#headingNewNote"),
    emptyCreate: $("#emptyCreateButton"),
    search: $("#searchNotes"),
    sort: $("#sortNotes"),
    grid: $("#notesGrid"),
    empty: $("#emptyState"),
    editorOverlay: $("#editorOverlay"),
    title: $("#noteTitle"),
    editor: $("#noteEditor"),
    tags: $("#noteTags"),
    folder: $("#noteFolder"),
    folderList: $("#folderList"),
    folderModal: $("#folderModal"),
    folderInput: $("#folderNameInput"),
    save: $("#saveNoteButton"),
    close: $("#closeEditor"),
    pin: $("#pinNoteButton"),
    archive: $("#archiveNoteButton"),
    saveIndicator: $("#saveIndicator"),
    editorSaveStatus: $("#editorSaveStatus"),
    editorMode: $("#editorMode"),
    noteCreatedDate: $("#noteCreatedDate"),
    wordCount: $("#noteWordCount"),
    pageTitle: $("#pageTitle"),
    listHeading: $("#listHeading"),
    visibleCount: $("#visibleNoteCount"),
    allCount: $("#allNotesCount"),
    pinnedCount: $("#pinnedNotesCount"),
    totalNotes: $("#totalNotes"),
    totalPinned: $("#totalPinned"),
    lastUpdated: $("#lastUpdated"),
    activeFilters: $("#activeFilters"),
    toastContainer: $("#toastContainer"),
    themeButton: $("#themeButton"),
    gridView: $("#gridView"),
    listView: $("#listView"),
    mobileMenu: $("#mobileMenu")
  };

  const state = {
    notes: [],
    folders: [],
    activeNoteId: null,
    filter: "all",
    folderFilter: null,
    search: "",
    sort: "updated",
    view: "grid",
    saveTimer: null,
    isNew: false,
    editing: false
  };

  const uid = () =>
    window.crypto?.randomUUID?.() ||
    `${Date.now()}-${Math.random().toString(36).slice(2)}`;

  const now = () => new Date().toISOString();

  function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    })[char]);
  }

  function cleanHTML(html) {
    const template = document.createElement("template");
    template.innerHTML = String(html || "");

    const allowed = new Set([
      "B", "STRONG", "I", "EM", "U", "S",
      "P", "BR", "DIV", "H2", "H3",
      "UL", "OL", "LI", "BLOCKQUOTE", "A"
    ]);

    function cleanNode(parent) {
      [...parent.childNodes].forEach(node => {
        if (node.nodeType === Node.COMMENT_NODE) {
          node.remove();
          return;
        }

        if (node.nodeType !== Node.ELEMENT_NODE) return;

        if (!allowed.has(node.tagName)) {
          const fragment = document.createDocumentFragment();
          while (node.firstChild) fragment.appendChild(node.firstChild);
          node.replaceWith(fragment);
          cleanNode(parent);
          return;
        }

        [...node.attributes].forEach(attribute => {
          if (node.tagName !== "A" || attribute.name !== "href") {
            node.removeAttribute(attribute.name);
          }
        });

        if (node.tagName === "A") {
          const href = node.getAttribute("href") || "";
          if (!/^(https?:|mailto:)/i.test(href)) {
            node.removeAttribute("href");
          } else {
            node.setAttribute("target", "_blank");
            node.setAttribute("rel", "noopener noreferrer");
          }
        }

        cleanNode(node);
      });
    }

    cleanNode(template.content);
    return template.innerHTML;
  }

  function textFromHTML(html) {
    const node = document.createElement("div");
    node.innerHTML = cleanHTML(html);
    return node.textContent || "";
  }

  function loadData() {
    try {
      const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");

      state.notes = Array.isArray(stored.notes)
        ? stored.notes.map(note => ({
            id: String(note.id || uid()),
            title: String(note.title || ""),
            content: cleanHTML(note.content || ""),
            tags: Array.isArray(note.tags)
              ? note.tags.map(String).slice(0, 20)
              : [],
            folderId: String(note.folderId || ""),
            pinned: Boolean(note.pinned),
            archived: Boolean(note.archived),
            createdAt: note.createdAt || now(),
            updatedAt: note.updatedAt || now()
          }))
        : [];

      state.folders = Array.isArray(stored.folders)
        ? stored.folders.map(folder => ({
            id: String(folder.id || uid()),
            name: String(folder.name || "Untitled folder")
          }))
        : [];
    } catch (error) {
      console.error("Could not load Nexora Notes:", error);
      state.notes = [];
      state.folders = [];
      showToast("Your saved notes could not be loaded.", "error");
    }
  }

  function persist() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        notes: state.notes,
        folders: state.folders
      }));

      setSaveStatus("saved");
      return true;
    } catch (error) {
      console.error("Could not save Nexora Notes:", error);
      setSaveStatus("error");
      showToast("Unable to save. Browser storage may be full.", "error");
      return false;
    }
  }

  function setSaveStatus(status) {
    if (elements.saveIndicator) {
      const messages = {
        saved: "All changes saved",
        saving: "Saving changes...",
        error: "Save failed"
      };

      elements.saveIndicator.lastChild.textContent =
        " " + (messages[status] || messages.saved);

      const dot = $(".status-dot", elements.saveIndicator);
      if (dot) {
        dot.style.background =
          status === "error" ? "var(--danger)" :
          status === "saving" ? "var(--blue)" :
          "var(--green)";
      }
    }

    if (elements.editorSaveStatus) {
      elements.editorSaveStatus.textContent =
        status === "saved" ? "Saved" :
        status === "saving" ? "Saving..." :
        "Save failed";
    }
  }

  function scheduleSave() {
    setSaveStatus("saving");
    clearTimeout(state.saveTimer);
    state.saveTimer = setTimeout(() => {
      saveCurrentNote(false);
    }, 450);
  }

  function showToast(message, type = "success") {
    if (!elements.toastContainer) return;

    const toast = document.createElement("div");
    toast.className = `toast ${type}`;
    toast.textContent = message;
    elements.toastContainer.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = "0";
      toast.style.transform = "translateY(7px)";
      setTimeout(() => toast.remove(), 250);
    }, 2600);
  }

  function formatDate(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "Recently";

    const today = new Date();
    const sameDay = date.toDateString() === today.toDateString();

    if (sameDay) {
      return date.toLocaleTimeString([], {
        hour: "numeric",
        minute: "2-digit"
      });
    }

    return date.toLocaleDateString([], {
      month: "short",
      day: "numeric"
    });
  }

  function getFolderName(id) {
    return state.folders.find(folder => folder.id === id)?.name || "";
  }

  function updateStatistics() {
    const active = state.notes.filter(note => !note.archived);
    const pinned = active.filter(note => note.pinned);

    if (elements.allCount) elements.allCount.textContent = active.length;
    if (elements.pinnedCount) elements.pinnedCount.textContent = pinned.length;
    if (elements.totalNotes) elements.totalNotes.textContent = active.length;
    if (elements.totalPinned) elements.totalPinned.textContent = pinned.length;

    const latest = [...state.notes].sort(
      (a, b) => new Date(b.updatedAt) - new Date(a.updatedAt)
    )[0];

    if (elements.lastUpdated) {
      elements.lastUpdated.textContent = latest
        ? formatDate(latest.updatedAt)
        : "—";
    }
  }

  function renderFolders() {
    if (elements.folderList) {
      elements.folderList.replaceChildren();

      if (!state.folders.length) {
        const empty = document.createElement("div");
        empty.className = "empty-folders";
        empty.textContent = "Your folders will appear here.";
        elements.folderList.appendChild(empty);
      }

      state.folders.forEach(folder => {
        const button = document.createElement("button");
        button.className = "folder-item";
        if (state.folderFilter === folder.id) button.classList.add("active");

        const icon = document.createElement("span");
        icon.textContent = "▰";

        const name = document.createElement("span");
        name.textContent = folder.name;

        const count = document.createElement("span");
        count.className = "folder-count";
        count.textContent = state.notes.filter(
          note => note.folderId === folder.id && !note.archived
        ).length;

        button.append(icon, name, count);
        button.addEventListener("click", () => {
          state.filter = "all";
          state.folderFilter = folder.id;
          render();
        });

        elements.folderList.appendChild(button);
      });
    }

    if (elements.folder) {
      const current = state.folderFilter || "";
      elements.folder.replaceChildren();

      const defaultOption = document.createElement("option");
      defaultOption.value = "";
      defaultOption.textContent = "No folder";
      elements.folder.appendChild(defaultOption);

      state.folders.forEach(folder => {
        const option = document.createElement("option");
        option.value = folder.id;
        option.textContent = folder.name;
        elements.folder.appendChild(option);
      });

      if (state.activeNoteId) {
        const note = state.notes.find(item => item.id === state.activeNoteId);
        elements.folder.value = note?.folderId || "";
      } else {
        elements.folder.value = current;
      }
    }
  }

  function getFilteredNotes() {
    let notes = [...state.notes];

    if (state.folderFilter) {
      notes = notes.filter(note => note.folderId === state.folderFilter);
    } else {
      switch (state.filter) {
        case "pinned":
          notes = notes.filter(note => note.pinned && !note.archived);
          break;
        case "recent":
          notes = notes.filter(note => !note.archived);
          break;
        case "archived":
          notes = notes.filter(note => note.archived);
          break;
        default:
          notes = notes.filter(note => !note.archived);
      }
    }

    if (state.search) {
      const query = state.search.toLowerCase();

      notes = notes.filter(note => {
        const searchable = [
          note.title,
          textFromHTML(note.content),
          note.tags.join(" "),
          getFolderName(note.folderId)
        ].join(" ").toLowerCase();

        return searchable.includes(query);
      });
    }

    notes.sort((a, b) => {
      if (state.sort === "title") {
        return (a.title || "Untitled").localeCompare(b.title || "Untitled");
      }

      if (state.sort === "created") {
        return new Date(b.createdAt) - new Date(a.createdAt);
      }

      return new Date(b.updatedAt) - new Date(a.updatedAt);
    });

    if (state.filter !== "archived" && !state.folderFilter) {
      notes.sort((a, b) => Number(b.pinned) - Number(a.pinned));
    }

    return notes;
  }

  function createCard(note, index) {
    const card = document.createElement("article");
    card.className = `note-card${note.pinned ? " pinned" : ""}`;
    card.style.animationDelay = `${Math.min(index * 35, 250)}ms`;
    card.tabIndex = 0;
    card.setAttribute("role", "button");
    card.setAttribute("aria-label", `Edit ${note.title || "Untitled note"}`);

    const top = document.createElement("div");
    top.className = "note-card-top";

    const type = document.createElement("div");
    type.className = "note-card-type";

    const typeIcon = document.createElement("span");
    typeIcon.textContent = note.pinned ? "☆" : "▤";
    type.append(typeIcon, document.createTextNode(note.pinned ? "Pinned note" : "Note"));

    const menu = document.createElement("div");
    menu.className = "note-card-menu";

    const pinButton = document.createElement("button");
    pinButton.type = "button";
    pinButton.title = note.pinned ? "Unpin note" : "Pin note";
    pinButton.textContent = note.pinned ? "★" : "☆";
    pinButton.addEventListener("click", event => {
      event.stopPropagation();
      note.pinned = !note.pinned;
      note.updatedAt = now();
      persist();
      render();
      showToast(note.pinned ? "Note pinned." : "Note unpinned.");
    });

    const moreButton = document.createElement("button");
    moreButton.type = "button";
    moreButton.title = note.archived ? "Restore note" : "Archive note";
    moreButton.textContent = note.archived ? "↶" : "▣";
    moreButton.addEventListener("click", event => {
      event.stopPropagation();

      if (note.archived) {
        note.archived = false;
        showToast("Note restored.");
      } else {
        note.archived = true;
        showToast("Note archived.");
      }

      note.updatedAt = now();
      persist();
      render();
    });

    const deleteButton = document.createElement("button");
    deleteButton.type = "button";
    deleteButton.title = "Delete note";
    deleteButton.textContent = "×";
    deleteButton.addEventListener("click", event => {
      event.stopPropagation();

      if (!confirm("Permanently delete this note?")) return;

      state.notes = state.notes.filter(item => item.id !== note.id);
      persist();
      render();
      showToast("Note deleted.");
    });

    menu.append(pinButton, moreButton, deleteButton);
    top.append(type, menu);

    const title = document.createElement("h3");
    title.textContent = note.title.trim() || "Untitled note";

    const preview = document.createElement("p");
    preview.className = "note-card-preview";
    preview.textContent = textFromHTML(note.content) || "No content yet.";

    const tags = document.createElement("div");
    tags.className = "note-card-tags";

    note.tags.slice(0, 4).forEach(tag => {
      const chip = document.createElement("span");
      chip.className = "note-tag";
      chip.textContent = tag;
      tags.appendChild(chip);
    });

    const footer = document.createElement("div");
    footer.className = "note-card-footer";

    const folder = document.createElement("span");
    folder.className = "note-card-folder";
    folder.textContent = note.folderId
      ? `▰ ${getFolderName(note.folderId) || "Folder"}`
      : "Personal note";

    const date = document.createElement("span");
    date.textContent = formatDate(note.updatedAt);

    footer.append(folder, date);
    card.append(top, title, preview, tags, footer);

    card.addEventListener("click", () => openEditor(note.id));
    card.addEventListener("keydown", event => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        openEditor(note.id);
      }
    });

    return card;
  }

  function render() {
    updateStatistics();
    renderFolders();

    const notes = getFilteredNotes();

    if (elements.grid) {
      elements.grid.querySelectorAll(".note-card").forEach(card => card.remove());

      if (elements.empty) {
        elements.empty.hidden = notes.length > 0;
      }

      notes.forEach((note, index) => {
        elements.grid.appendChild(createCard(note, index));
      });

      elements.grid.classList.toggle("list-view", state.view === "list");
    }

    if (elements.visibleCount) {
      elements.visibleCount.textContent =
        `${notes.length} ${notes.length === 1 ? "note" : "notes"}`;
    }

    const names = {
      all: "All notes",
      pinned: "Pinned notes",
      recent: "Recently edited",
      archived: "Archived notes"
    };

    const heading = state.folderFilter
      ? getFolderName(state.folderFilter)
      : names[state.filter] || "All notes";

    if (elements.pageTitle) {
      elements.pageTitle.textContent = heading;
    }

    if (elements.listHeading) {
      elements.listHeading.textContent = heading;
    }

    $$(".nav-item").forEach(button => {
      button.classList.toggle(
        "active",
        !state.folderFilter && button.dataset.filter === state.filter
      );
    });

    if (elements.activeFilters) {
      elements.activeFilters.replaceChildren();

      if (state.search) {
        const chip = document.createElement("span");
        chip.className = "filter-chip";
        chip.textContent = `Search: ${state.search}`;

        const clear = document.createElement("button");
        clear.textContent = "×";
        clear.setAttribute("aria-label", "Clear search");
        clear.addEventListener("click", () => {
          state.search = "";
          elements.search.value = "";
          render();
        });

        chip.appendChild(clear);
        elements.activeFilters.appendChild(chip);
      }

      if (state.folderFilter) {
        const chip = document.createElement("span");
        chip.className = "filter-chip";
        chip.textContent = `Folder: ${getFolderName(state.folderFilter)}`;

        const clear = document.createElement("button");
        clear.textContent = "×";
        clear.setAttribute("aria-label", "Clear folder filter");
        clear.addEventListener("click", () => {
          state.folderFilter = null;
          render();
        });

        chip.appendChild(clear);
        elements.activeFilters.appendChild(chip);
      }
    }

    if (elements.gridView) {
      elements.gridView.classList.toggle("active", state.view === "grid");
    }

    if (elements.listView) {
      elements.listView.classList.toggle("active", state.view === "list");
    }
  }

  function updateWordCount() {
    if (!elements.wordCount || !elements.editor) return;

    const text = elements.editor.innerText.trim();
    const count = text ? text.split(/\s+/).length : 0;
    elements.wordCount.textContent = `${count} ${count === 1 ? "word" : "words"}`;
  }

  function openEditor(id = null) {
    clearTimeout(state.saveTimer);

    state.activeNoteId = id;
    state.isNew = !id;
    state.editing = true;

    const note = id
      ? state.notes.find(item => item.id === id)
      : null;

    if (id && !note) return;

    elements.title.value = note?.title || "";
    elements.editor.innerHTML = cleanHTML(note?.content || "");
    elements.tags.value = note?.tags.join(", ") || "";
    elements.folder.value = note?.folderId || "";

    if (elements.editorMode) {
      elements.editorMode.textContent = note ? "EDIT NOTE" : "NEW NOTE";
    }

    if (elements.noteCreatedDate) {
      elements.noteCreatedDate.textContent = note
        ? `Created ${formatDate(note.createdAt)}`
        : "Created just now";
    }

    if (elements.pin) {
      elements.pin.textContent = note?.pinned ? "★" : "☆";
      elements.pin.title = note?.pinned ? "Unpin note" : "Pin note";
    }

    if (elements.archive) {
      elements.archive.hidden = !note;
    }

    if (elements.save) {
      elements.save.textContent = note ? "Save changes" : "Save note";
    }

    updateWordCount();
    setSaveStatus(note ? "saved" : "saving");

    elements.editorOverlay.hidden = false;
    document.body.style.overflow = "hidden";

    setTimeout(() => elements.title.focus(), 80);
  }

  function saveCurrentNote(showMessage = true) {
    if (!state.editing) return false;

    const title = elements.title.value.trim();
    const content = cleanHTML(elements.editor.innerHTML);
    const tags = [...new Set(
      elements.tags.value
        .split(",")
        .map(tag => tag.trim())
        .filter(Boolean)
        .slice(0, 20)
    )];

    let note = state.notes.find(item => item.id === state.activeNoteId);

    if (!note && !title && !textFromHTML(content).trim()) {
      setSaveStatus("saved");
      return true;
    }

    if (!note) {
      note = {
        id: uid(),
        title: "",
        content: "",
        tags: [],
        folderId: "",
        pinned: false,
        archived: false,
        createdAt: now(),
        updatedAt: now()
      };

      state.notes.unshift(note);
      state.activeNoteId = note.id;
      state.isNew = false;
    }

    note.title = title;
    note.content = content;
    note.tags = tags;
    note.folderId = elements.folder.value || "";
    note.updatedAt = now();

    const success = persist();

    if (success) {
      if (elements.editorMode) elements.editorMode.textContent = "EDIT NOTE";
      if (elements.save) elements.save.textContent = "Save changes";
      if (elements.archive) elements.archive.hidden = false;
      if (elements.pin) {
        elements.pin.textContent = note.pinned ? "★" : "☆";
      }

      render();

      if (showMessage) showToast("Your note has been saved.");
    }

    return success;
  }

  function closeEditor() {
    clearTimeout(state.saveTimer);

    if (state.editing) {
      saveCurrentNote(false);
    }

    state.editing = false;
    state.activeNoteId = null;
    elements.editorOverlay.hidden = true;
    document.body.style.overflow = "";
    render();
  }

  function createFolder() {
    const name = elements.folderInput.value.trim();

    if (!name) {
      elements.folderInput.focus();
      return;
    }

    if (state.folders.some(folder =>
      folder.name.toLowerCase() === name.toLowerCase()
    )) {
      showToast("That folder already exists.", "error");
      return;
    }

    state.folders.push({
      id: uid(),
      name
    });

    persist();
    elements.folderModal.hidden = true;
    elements.folderInput.value = "";

    renderFolders();

    if (elements.folder) {
      elements.folder.value = state.folders[state.folders.length - 1].id;
    }

    if (state.editing) scheduleSave();

    render();
    showToast("Folder created.");
  }

  function applyFormat(command) {
    elements.editor.focus();

    switch (command) {
      case "h2":
        document.execCommand("formatBlock", false, "h2");
        break;
      case "ul":
        document.execCommand("insertUnorderedList");
        break;
      case "ol":
        document.execCommand("insertOrderedList");
        break;
      case "quote":
        document.execCommand("formatBlock", false, "blockquote");
        break;
      case "link": {
        const url = prompt("Enter a website URL:");
        if (!url) return;

        try {
          const parsed = new URL(url);
          if (!["http:", "https:", "mailto:"].includes(parsed.protocol)) {
            throw new Error("Unsupported link");
          }
          document.execCommand("createLink", false, parsed.href);
        } catch {
          showToast("Please enter a valid website URL.", "error");
        }
        break;
      }
      case "clear":
        document.execCommand("removeFormat");
        break;
      default:
        if (["bold", "italic", "underline"].includes(command)) {
          document.execCommand(command);
        }
    }

    elements.editor.innerHTML = cleanHTML(elements.editor.innerHTML);
    scheduleSave();
  }

  function setFilter(filter) {
    state.filter = filter;
    state.folderFilter = null;
    render();
  }

  function setTheme(theme) {
    document.body.classList.toggle("light-theme", theme === "light");

    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch (error) {
      console.warn("Theme preference could not be saved.", error);
    }
  }

  function toggleTheme() {
    const next = document.body.classList.contains("light-theme")
      ? "dark"
      : "light";

    setTheme(next);
  }

  function bindEvents() {
    [elements.newNote, elements.headingNewNote, elements.emptyCreate]
      .filter(Boolean)
      .forEach(button => button.addEventListener("click", () => openEditor()));

    elements.close?.addEventListener("click", closeEditor);
    elements.save?.addEventListener("click", () => saveCurrentNote(true));

    elements.editorOverlay?.addEventListener("click", event => {
      if (event.target === elements.editorOverlay) closeEditor();
    });

    [elements.title, elements.editor, elements.tags, elements.folder]
      .filter(Boolean)
      .forEach(element => {
        element.addEventListener("input", () => {
          updateWordCount();
          scheduleSave();
        });

        element.addEventListener("change", scheduleSave);
      });

    elements.pin?.addEventListener("click", () => {
      const note = state.notes.find(item => item.id === state.activeNoteId);

      if (!note) {
        showToast("Save your note before pinning it.", "error");
        return;
      }

      note.pinned = !note.pinned;
      note.updatedAt = now();
      persist();
      elements.pin.textContent = note.pinned ? "★" : "☆";
      elements.pin.title = note.pinned ? "Unpin note" : "Pin note";
      render();
      showToast(note.pinned ? "Note pinned." : "Note unpinned.");
    });

    elements.archive?.addEventListener("click", () => {
      const note = state.notes.find(item => item.id === state.activeNoteId);
      if (!note) return;

      note.archived = !note.archived;
      note.updatedAt = now();
      persist();
      showToast(note.archived ? "Note archived." : "Note restored.");
      closeEditor();
    });

    $$(".format-toolbar button").forEach(button => {
      button.addEventListener("click", () => {
        applyFormat(button.dataset.format);
      });
    });

    $$(".nav-item").forEach(button => {
      button.addEventListener("click", () => {
        setFilter(button.dataset.filter);
      });
    });

    elements.search?.addEventListener("input", event => {
      state.search = event.target.value.trim();
      render();
    });

    elements.sort?.addEventListener("change", event => {
      state.sort = event.target.value;
      render();
    });

    elements.gridView?.addEventListener("click", () => {
      state.view = "grid";
      render();
    });

    elements.listView?.addEventListener("click", () => {
      state.view = "list";
      render();
    });

    $("#addFolderButton")?.addEventListener("click", () => {
      elements.folderModal.hidden = false;
      elements.folderInput.focus();
    });

    $("#closeFolderModal")?.addEventListener("click", () => {
      elements.folderModal.hidden = true;
    });

    $("#cancelFolder")?.addEventListener("click", () => {
      elements.folderModal.hidden = true;
    });

    $("#createFolderButton")?.addEventListener("click", createFolder);

    elements.folderModal?.addEventListener("click", event => {
      if (event.target === elements.folderModal) {
        elements.folderModal.hidden = true;
      }
    });

    elements.folderInput?.addEventListener("keydown", event => {
      if (event.key === "Enter") createFolder();
    });

    elements.themeButton?.addEventListener("click", toggleTheme);

    elements.mobileMenu?.addEventListener("click", () => {
      document.body.classList.toggle("sidebar-open");
    });

    document.addEventListener("click", event => {
      if (
        window.innerWidth <= 760 &&
        document.body.classList.contains("sidebar-open") &&
        !elements.sidebar?.contains(event.target) &&
        !elements.mobileMenu?.contains(event.target)
      ) {
        document.body.classList.remove("sidebar-open");
      }
    });

    document.addEventListener("keydown", event => {
      const key = event.key.toLowerCase();
      const modifier = event.ctrlKey || event.metaKey;

      if (modifier && key === "n") {
        event.preventDefault();
        openEditor();
      }

      if (modifier && key === "k") {
        event.preventDefault();
        elements.search?.focus();
      }

      if (event.key === "Escape") {
        if (!elements.folderModal.hidden) {
          elements.folderModal.hidden = true;
        } else if (!elements.editorOverlay.hidden) {
          closeEditor();
        }
      }
    });

    window.addEventListener("beforeunload", () => {
      if (state.editing) {
        clearTimeout(state.saveTimer);
        saveCurrentNote(false);
      }
    });
  }

  function initialize() {
    loadData();

    try {
      const theme = localStorage.getItem(THEME_KEY);
      if (theme === "light") setTheme("light");
    } catch (error) {
      console.warn("Theme preference unavailable.", error);
    }

    bindEvents();
    render();
    setSaveStatus("saved");

    console.log("Nexora Notes initialized.");
  }

  initialize();
})();
