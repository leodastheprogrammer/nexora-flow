
(() => {
  "use strict";

  /* =========================================
     BOB THE BRAIN
     Character, cutscene and tutoring system
  ========================================= */

  const $ = (selector, root = document) =>
    root.querySelector(selector);

  const $$ = (selector, root = document) =>
    [...root.querySelectorAll(selector)];

  const INTRO_KEY = "nexora_bob_intro_seen";
  const STATS_KEY = "nexora_bob_stats";

  const cutscene = $("#cutscene");
  const workspace = $("#bobWorkspace");
  const dialogue = $("#bobDialogue");
  const progress = $("#cutsceneProgress");
  const nextButton = $("#nextDialogue");
  const skipButton = $("#skipCutscene");
  const replayButton = $("#replayIntro");

  const bobCharacter = $("#bobCharacter");
  const bobHead = $("#bobHead");
  const bobArms = $("#bobArms");
  const bobEyes = $("#bobEyes");
  const bobMouth = $("#bobMouth");

  let currentScene = 0;
  let typingTimer = null;
  let typing = false;
  let activeDialogue = "";
  let finishedIntro = false;
  let currentTab = "tutor";

  let stats = loadStats();

  /* =========================================
     INTRODUCTION SCRIPT
  ========================================= */

  const scenes = [
    {
      text: "Well, well, well! A curious mind has entered my classroom! The name's Bob. Bob The Brain!",
      action: "welcome"
    },
    {
      text: "Now, I must say, mathematics has developed quite an unfair reputation. Complicated? Perhaps. Impossible? Absolutely not!",
      action: "explain"
    },
    {
      text: "You see, every problem has a solution. Sometimes it just needs a little patience, a clever approach, and a rather excellent professor!",
      action: "proud"
    },
    {
      text: "I'll guide you through lessons, explain difficult questions, give you challenges, and help you understand every step.",
      action: "teach"
    },
    {
      text: "So! Shall we begin? Take your seat, open that curious mind of yours, and let's make those numbers behave!",
      action: "excited"
    }
  ];

  /* =========================================
     TYPEWRITER DIALOGUE
  ========================================= */

  function stopTyping() {
    if (typingTimer) {
      clearInterval(typingTimer);
      typingTimer = null;
    }

    typing = false;
  }

  function typeText(text, speed = 25) {
    stopTyping();

    activeDialogue = text;
    dialogue.textContent = "";
    typing = true;

    let index = 0;

    typingTimer = setInterval(() => {
      index++;
      dialogue.textContent = text.slice(0, index);

      if (index >= text.length) {
        stopTyping();
      }
    }, speed);
  }

  function showCompleteDialogue() {
    stopTyping();
    dialogue.textContent = activeDialogue;
  }

  /* =========================================
     CHARACTER ANIMATIONS
  ========================================= */

  function characterAction(action) {
    if (!bobCharacter) return;

    bobCharacter.dataset.action = action;

    bobCharacter.classList.remove(
      "bob-welcome",
      "bob-explain",
      "bob-proud",
      "bob-teach",
      "bob-excited"
    );

    void bobCharacter.getBoundingClientRect();

    bobCharacter.classList.add(`bob-${action}`);

    if (bobMouth) {
      bobMouth.classList.add("talking");
      setTimeout(() => {
        bobMouth.classList.remove("talking");
      }, 1600);
    }
  }

  function blink() {
    if (!bobEyes || !cutscene || cutscene.hidden) return;

    bobEyes.classList.add("blink");

    setTimeout(() => {
      bobEyes.classList.remove("blink");
    }, 140);
  }

  let blinkInterval = null;

  function startBlinking() {
    if (blinkInterval) clearInterval(blinkInterval);

    blinkInterval = setInterval(() => {
      blink();
    }, 3200 + Math.random() * 2400);
  }

  function stopBlinking() {
    if (blinkInterval) {
      clearInterval(blinkInterval);
      blinkInterval = null;
    }
  }

  /* =========================================
     CUTSCENE FLOW
  ========================================= */

  function updateProgress() {
    progress.textContent =
      `INTRODUCTION · ${currentScene + 1} / ${scenes.length}`;
  }

  function showScene(index) {
    if (index < 0 || index >= scenes.length) return;

    currentScene = index;

    const scene = scenes[index];

    updateProgress();
    characterAction(scene.action);
    typeText(scene.text);

    nextButton.textContent =
      index === scenes.length - 1 ? "Enter classroom →" : "Continue →";
  }

  function nextScene() {
    if (typing) {
      showCompleteDialogue();
      return;
    }

    if (currentScene < scenes.length - 1) {
      showScene(currentScene + 1);
    } else {
      finishCutscene();
    }
  }

  function finishCutscene() {
    stopTyping();
    stopBlinking();

    finishedIntro = true;

    try {
      localStorage.setItem(INTRO_KEY, "true");
    } catch (error) {
      console.warn("Bob introduction preference could not be saved.");
    }

    cutscene.classList.add("leaving");

    setTimeout(() => {
      cutscene.hidden = true;
      workspace.hidden = false;

      window.scrollTo({
        top: 0,
        behavior: "smooth"
      });

      switchTab("tutor");
    }, 500);
  }

  function skipCutscene() {
    finishCutscene();
  }

  function replayIntro() {
    stopTyping();
    stopBlinking();

    finishedIntro = false;
    currentScene = 0;

    workspace.hidden = true;
    cutscene.hidden = false;

    cutscene.classList.remove("leaving");
    cutscene.classList.add("entering");

    const heading = $(".cutscene-heading");
    if (heading) {
      heading.style.animation = "none";
      void heading.offsetWidth;
      heading.style.animation = "";
    }

    showScene(0);
    startBlinking();

    window.scrollTo({
      top: 0,
      behavior: "smooth"
    });
  }

  nextButton?.addEventListener("click", nextScene);
  skipButton?.addEventListener("click", skipCutscene);
  replayButton?.addEventListener("click", replayIntro);

  dialogue?.addEventListener("click", () => {
    if (typing) showCompleteDialogue();
  });

  /* =========================================
     FIRST VISIT
  ========================================= */

  function hasSeenIntro() {
    try {
      return localStorage.getItem(INTRO_KEY) === "true";
    } catch {
      return false;
    }
  }

  function initializeIntro() {
    if (hasSeenIntro()) {
      finishedIntro = true;
      cutscene.hidden = true;
      workspace.hidden = false;
      startBlinking();
    } else {
      cutscene.hidden = false;
      workspace.hidden = true;

      cutscene.classList.add("entering");

      setTimeout(() => {
        showScene(0);
        startBlinking();
      }, 500);
    }
  }

  /* =========================================
     TUTOR NAVIGATION
  ========================================= */

  function switchTab(tabName) {
    currentTab = tabName;

    $$(".lesson-nav").forEach(button => {
      button.classList.toggle(
        "active",
        button.dataset.tab === tabName
      );
    });

    $$("[data-panel]").forEach(panel => {
      panel.hidden = panel.dataset.panel !== tabName;
    });
  }

  $$(".lesson-nav").forEach(button => {
    button.addEventListener("click", () => {
      switchTab(button.dataset.tab);
    });
  });

  /* =========================================
     CHAT MESSAGE RENDERING
  ========================================= */

  const messages = $("#bobMessages");
  const form = $("#bobForm");
  const input = $("#bobInput");
  const sendButton = $("#bobSend");

  function addMessage(role, text) {
    if (!messages) return;

    const article = document.createElement("article");
    article.className =
      role === "user"
        ? "bob-message user-message"
        : "bob-message";

    const avatar = document.createElement("div");
    avatar.className = "message-avatar";
    avatar.textContent = role === "user" ? "🙂" : "🎩";

    const bubble = document.createElement("div");
    bubble.className = "message-bubble";

    const name = document.createElement("strong");
    name.textContent =
      role === "user" ? "You" : "Professor Bob";

    const paragraph = document.createElement("p");
    paragraph.textContent = text;

    bubble.append(name, paragraph);

    if (role === "user") {
      article.append(bubble, avatar);
    } else {
      article.append(avatar, bubble);
    }

    messages.appendChild(article);
    messages.scrollTop = messages.scrollHeight;

    return article;
  }

  function showTypingIndicator() {
    const article = addMessage("assistant", "Hmm... let me think!");

    if (article) {
      article.classList.add("typing-message");
      const paragraph = $("p", article);

      if (paragraph) {
        paragraph.textContent = "Professor Bob is thinking...";
      }
    }

    return article;
  }

  function updateStats(type) {
    if (type === "question") {
      stats.questionsAnswered++;
    }

    if (type === "lesson") {
      stats.lessonsCompleted++;
    }

    saveStats();
    renderStats();
  }

  /* =========================================
     AI CONNECTION
  ========================================= */

  async function askBob(question) {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        message:
          "Please respond as Bob The Brain, a friendly, clever, slightly theatrical maths professor and game tutorial guide. Be patient and encouraging. Explain mathematical questions step by step, show the reasoning, and use clear examples. Do not simply give answers without explanation. The student's question is: " +
          question
      })
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(
        data.error || "Bob could not connect to the classroom."
      );
    }

    if (!data.reply) {
      throw new Error("Bob did not return a response.");
    }

    return data.reply;
  }

  let waitingForAnswer = false;

  async function submitQuestion(question) {
    if (!question || waitingForAnswer) return;

    waitingForAnswer = true;

    addMessage("user", question);

    if (input) input.value = "";
    if (sendButton) sendButton.disabled = true;

    const typingMessage = showTypingIndicator();

    try {
      const answer = await askBob(question);

      typingMessage?.remove();
      addMessage("assistant", answer);

      updateStats("question");
    } catch (error) {
      typingMessage?.remove();

      addMessage(
        "assistant",
        "Oh dear! It seems I've lost my connection to the knowledge library. Please try again in a moment. (" +
          error.message +
          ")"
      );
    } finally {
      waitingForAnswer = false;
      if (sendButton) sendButton.disabled = false;
      input?.focus();
    }
  }

  form?.addEventListener("submit", event => {
    event.preventDefault();

    const question = input.value.trim();

    if (question) {
      submitQuestion(question);
    }
  });

  input?.addEventListener("keydown", event => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      form?.requestSubmit();
    }
  });

  input?.addEventListener("input", () => {
    input.style.height = "auto";
    input.style.height =
      Math.min(input.scrollHeight, 130) + "px";
  });

  /* =========================================
     LESSON STARTER
  ========================================= */

  const topicIntroductions = {
    Algebra:
      "Ah, algebra! The wonderful world where letters and numbers become friends. Let's start by discovering what a variable really is. A variable is a symbol that represents a number we don't know yet.",

    Geometry:
      "Geometry! Shapes, angles, lines and dimensions. We'll explore how shapes work and how to calculate their properties.",

    Fractions:
      "Fractions! Imagine dividing a delicious pie into equal pieces. That's the basic idea. Let's learn how numerators and denominators work.",

    Calculus:
      "Calculus is the mathematics of change. We'll begin with the idea of a function and gradually explore rates of change and areas."
  };

  $$(".lesson-card").forEach(card => {
    card.addEventListener("click", () => {
      const topic = card.dataset.topic;

      switchTab("tutor");

      addMessage("assistant", topicIntroductions[topic]);

      updateStats("lesson");
    });
  });

  /* =========================================
     PRACTICE CHALLENGE
  ========================================= */

  const practiceButton = $("#startPractice");

  practiceButton?.addEventListener("click", () => {
    switchTab("tutor");

    addMessage(
      "assistant",
      "Excellent! Let's try a little challenge. Solve this equation: 2x + 4 = 12. What is x? Type your answer below, and I'll check your reasoning!"
    );

    const practiceHandler = event => {
      if (event.key !== "Enter" || event.shiftKey) return;

      const answer = input.value.trim().toLowerCase();

      if (!answer) return;

      const normalized = answer.replace(/\s/g, "");

      if (
        normalized === "4" ||
        normalized === "x=4" ||
        normalized === "x=4."
      ) {
        addMessage(
          "assistant",
          "Splendid! Correct! First subtract 4 from both sides, giving 2x = 8. Then divide by 2, so x = 4. A fine piece of mathematics!"
        );
        updateStats("question");
        updateStats("lesson");
      } else {
        addMessage(
          "assistant",
          "Not quite! Don't worry. Start by subtracting 4 from both sides. That leaves 2x = 8. Now, what should we divide by to find x?"
        );
      }
    };

    input?.addEventListener("keydown", practiceHandler, { once: true });
    input?.focus();
  });

  /* =========================================
     PROGRESS STORAGE
  ========================================= */

  function loadStats() {
    const defaults = {
      lessonsCompleted: 0,
      questionsAnswered: 0
    };

    try {
      const saved = JSON.parse(localStorage.getItem(STATS_KEY));

      if (!saved || typeof saved !== "object") return defaults;

      return {
        lessonsCompleted: Number(saved.lessonsCompleted) || 0,
        questionsAnswered: Number(saved.questionsAnswered) || 0
      };
    } catch {
      return defaults;
    }
  }

  function saveStats() {
    try {
      localStorage.setItem(STATS_KEY, JSON.stringify(stats));
    } catch (error) {
      console.warn("Bob's progress could not be saved.");
    }
  }

  function renderStats() {
    const lessons = $("#lessonsCompleted");
    const questions = $("#questionsAnswered");

    if (lessons) {
      lessons.textContent = stats.lessonsCompleted;
    }

    if (questions) {
      questions.textContent = stats.questionsAnswered;
    }
  }

  /* =========================================
     START BOB
  ========================================= */

  renderStats();
  initializeIntro();

})();
