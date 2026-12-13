
/* =========================================================
   NEXORA LEARNING LAB
   BOB THE BRAIN — INTERACTION ENGINE 2.0
   ========================================================= */

(() => {
  "use strict";

  /* -------------------------------------------------------
     CONFIGURATION
  ------------------------------------------------------- */

  const API_URL = "/api/chat";

  const STORAGE = {
    intro: "nexora_bob_intro_seen",
    tutorial: "nexora_bob_tutorial_seen",
    stats: "nexora_bob_stats"
  };

  const DEFAULT_STATS = {
    lessonsCompleted: 0,
    questionsAnswered: 0,
    correctAnswers: 0
  };

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

  const elements = {
    cutscene: $("#cutscene"),
    workspace: $("#bobWorkspace"),
    bobCharacter: $("#bobCharacter"),
    bobDialogue: $("#bobDialogue"),
    cutsceneTitle: $("#cutsceneTitle"),
    cutsceneProgress: $("#cutsceneProgress"),
    nextDialogue: $("#nextDialogue"),
    skipCutscene: $("#skipCutscene"),
    replayIntro: $("#replayIntro"),
    replayTutorial: $("#replayTutorial"),

    form: $("#bobForm"),
    input: $("#bobInput"),
    send: $("#bobSend"),
    messages: $("#bobMessages"),

    toast: $("#bobToast"),

    lessonsCompleted: $("#lessonsCompleted"),
    questionsAnswered: $("#questionsAnswered"),
    progressLessons: $("#progressLessons"),
    progressQuestions: $("#progressQuestions"),

    startPractice: $("#startPractice"),
    practiceArea: $("#practiceArea"),
    practiceQuestion: $("#practiceQuestion"),
    practiceQuestionNumber: $("#practiceQuestionNumber"),
    practiceOptions: $("#practiceOptions"),
    practiceFeedback: $("#practiceFeedback"),
    nextPracticeQuestion: $("#nextPracticeQuestion")
  };

  let stats = loadStats();
  let activeTab = "tutor";
  let isGenerating = false;
  let introIndex = 0;
  let introFinished = false;
  let tutorialActive = false;
  let tutorialIndex = 0;
  let guide = null;
  let guideBubble = null;
  let highlightedElement = null;
  let currentPracticeIndex = 0;
  let practiceActive = false;
  let toastTimeout = null;

  /* -------------------------------------------------------
     STORAGE
  ------------------------------------------------------- */

  function loadStats() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE.stats));

      return {
        ...DEFAULT_STATS,
        ...(saved && typeof saved === "object" ? saved : {})
      };
    } catch {
      return { ...DEFAULT_STATS };
    }
  }

  function saveStats() {
    try {
      localStorage.setItem(STORAGE.stats, JSON.stringify(stats));
    } catch (error) {
      console.warn("Bob could not save progress:", error);
    }

    updateStats();
  }

  function updateStats() {
    if (elements.lessonsCompleted) {
      elements.lessonsCompleted.textContent = stats.lessonsCompleted;
    }

    if (elements.questionsAnswered) {
      elements.questionsAnswered.textContent = stats.questionsAnswered;
    }

    if (elements.progressLessons) {
      elements.progressLessons.textContent = stats.lessonsCompleted;
    }

    if (elements.progressQuestions) {
      elements.progressQuestions.textContent = stats.questionsAnswered;
    }
  }

  /* -------------------------------------------------------
     TOAST NOTIFICATIONS
  ------------------------------------------------------- */

  function showToast(message) {
    if (!elements.toast) return;

    elements.toast.textContent = message;
    elements.toast.classList.add("visible");

    clearTimeout(toastTimeout);

    toastTimeout = setTimeout(() => {
      elements.toast.classList.remove("visible");
    }, 2800);
  }

  /* -------------------------------------------------------
     INTRODUCTION
  ------------------------------------------------------- */

  const introScenes = [
    {
      title: "Every great mind<br><span>starts with a question.</span>",
      dialogue: "Well, well! Someone new has entered my classroom.",
      action: "welcome"
    },
    {
      title: "Knowledge is an adventure.",
      dialogue: "I am Professor Bob. Mathematician, educator, and occasional genius.",
      action: "explain"
    },
    {
      title: "Let's make mathematics<br><span>make sense.</span>",
      dialogue: "Algebra? Geometry? Calculus? Delightful! We shall tackle them together.",
      action: "proud"
    },
    {
      title: "Your classroom<br><span>is officially open.</span>",
      dialogue: "Right then! Enough introductions. Let's get those magnificent neurons working!",
      action: "excited"
    }
  ];

  function showIntroScene(index) {
    const scene = introScenes[index];

    if (!scene) return;

    introIndex = index;

    if (elements.cutsceneTitle) {
      elements.cutsceneTitle.innerHTML = scene.title;
    }

    if (elements.bobDialogue) {
      elements.bobDialogue.textContent = scene.dialogue;
    }

    if (elements.cutsceneProgress) {
      elements.cutsceneProgress.style.width =
        `${((index + 1) / introScenes.length) * 100}%`;
    }

    if (elements.bobCharacter) {
      elements.bobCharacter.dataset.expression = scene.action;
      elements.bobCharacter.classList.remove("bob-welcome", "bob-explain", "bob-proud");
      elements.bobCharacter.classList.add(`bob-${scene.action}`);
    }

    if (elements.nextDialogue) {
      elements.nextDialogue.innerHTML =
        index === introScenes.length - 1
          ? "Enter classroom <span>→</span>"
          : "Continue <span>→</span>";
    }
  }

  function openIntroduction() {
    introFinished = false;
    tutorialActive = false;

    clearGuide();

    if (elements.workspace) {
      elements.workspace.hidden = true;
    }

    if (elements.cutscene) {
      elements.cutscene.hidden = false;
    }

    showIntroScene(0);
  }

  async function finishIntroduction() {
    if (introFinished) return;

    introFinished = true;

    try {
      localStorage.setItem(STORAGE.intro, "true");
    } catch {}

    if (elements.cutscene) {
      elements.cutscene.classList.add("cutscene-exiting");
      await sleep(450);
      elements.cutscene.hidden = true;
      elements.cutscene.classList.remove("cutscene-exiting");
    }

    if (elements.workspace) {
      elements.workspace.hidden = false;
    }

    switchTab("tutor");

    createGuide();

    const tutorialSeen = localStorage.getItem(STORAGE.tutorial);

    if (!tutorialSeen) {
      await sleep(700);
      startTutorial();
    } else {
      bobComment(
        "Ah, welcome back! I trust your magnificent brain is ready for another workout?",
        "waving"
      );
    }
  }

  function nextIntro() {
    if (introIndex < introScenes.length - 1) {
      showIntroScene(introIndex + 1);
    } else {
      finishIntroduction();
    }
  }

  /* -------------------------------------------------------
     CHARACTER GUIDE
  ------------------------------------------------------- */

  function createGuide() {
    if (guide) return;

    if (!elements.bobCharacter) return;

    guide = document.createElement("div");
    guide.id = "bobGuide";
    guide.className = "bob-guide guide-hidden";

    const characterWrapper = document.createElement("div");
    characterWrapper.className = "bob-guide-character";

    const characterClone = elements.bobCharacter.cloneNode(true);

    characterClone.removeAttribute("id");
    characterClone.classList.remove("bob-character");

    // Avoid duplicate SVG IDs while preserving the illustration.
    $$("[id]", characterClone).forEach(node => {
      node.removeAttribute("id");
    });

    characterClone.classList.add("bob-guide-svg");

    characterWrapper.appendChild(characterClone);
    guide.appendChild(characterWrapper);

    guideBubble = document.createElement("div");
    guideBubble.id = "bobGuideBubble";
    guideBubble.className = "bob-guide-bubble";
    guideBubble.hidden = true;

    guideBubble.innerHTML = `
      <span class="guide-label">PROFESSOR BOB</span>
      <p class="guide-text"></p>
      <div class="guide-actions">
        <button type="button" class="guide-skip">Dismiss</button>
        <button type="button" class="guide-next">Continue →</button>
      </div>
    `;

    document.body.append(guide, guideBubble);

    guide.addEventListener("click", () => {
      bobComment(
        "Yes, yes, I am aware of my magnificent appearance. The hat is particularly impressive.",
        "proud"
      );
    });

    guideBubble.querySelector(".guide-skip").addEventListener("click", () => {
      hideGuideBubble();
      if (tutorialActive) completeTutorial();
    });

    guideBubble.querySelector(".guide-next").addEventListener("click", () => {
      if (tutorialActive) {
        nextTutorialStep();
      } else {
        hideGuideBubble();
      }
    });

    guide.classList.remove("guide-hidden");
    guide.style.left = "20px";
  }

  function guideAction(action = "idle") {
    if (!guide) return;

    guide.classList.remove(
      "guide-idle",
      "guide-walking",
      "guide-talking",
      "guide-pointing",
      "guide-thinking",
      "guide-proud",
      "guide-surprised",
      "guide-waving",
      "guide-sneaking"
    );

    guide.classList.add(`guide-${action}`);
  }

  function showGuideBubble(message, buttonText = "Continue →") {
    if (!guide || !guideBubble) createGuide();
    if (!guideBubble) return;

    guideBubble.hidden = false;
    guideBubble.querySelector(".guide-text").textContent = message;
    guideBubble.querySelector(".guide-next").textContent = buttonText;

    positionBubble();
  }

  function positionBubble() {
    if (!guide || !guideBubble || guideBubble.hidden) return;

    const rect = guide.getBoundingClientRect();
    const bubbleRect = guideBubble.getBoundingClientRect();

    let left = rect.left + rect.width / 2 - bubbleRect.width / 2;
    let top = rect.top - bubbleRect.height - 15;

    left = Math.max(
      12,
      Math.min(left, window.innerWidth - bubbleRect.width - 12)
    );

    if (top < 12) {
      top = Math.min(window.innerHeight - bubbleRect.height - 12, rect.bottom + 12);
    }

    guideBubble.style.left = `${left}px`;
    guideBubble.style.top = `${top}px`;
  }

  function hideGuideBubble() {
    if (guideBubble) guideBubble.hidden = true;
  }

  function clearHighlight() {
    if (highlightedElement) {
      highlightedElement.classList.remove("bob-guide-highlight");
      highlightedElement = null;
    }
  }

  function highlightElement(element) {
    clearHighlight();

    if (!element) return;

    highlightedElement = element;
    element.classList.add("bob-guide-highlight");
  }

  async function walkTo(target, action = "pointing") {
    if (!guide) createGuide();
    if (!guide) return;

    guideAction("walking");

    let targetElement =
      typeof target === "string" ? $(target) : target;

    let destination = 20;

    if (targetElement) {
      const rect = targetElement.getBoundingClientRect();

      destination =
        rect.left + rect.width / 2 - 70;

      destination = Math.max(
        8,
        Math.min(destination, window.innerWidth - 155)
      );
    }

    guide.style.left = `${destination}px`;

    await sleep(900);

    guideAction(action);
    positionBubble();
  }

  function bobComment(message, action = "talking") {
    if (!guide) createGuide();
    if (!guide) return;

    guide.classList.remove("guide-hidden");
    guideAction(action);
    showGuideBubble(message, "Got it!");
  }

  function clearGuide() {
    if (guide) guide.remove();
    if (guideBubble) guideBubble.remove();

    guide = null;
    guideBubble = null;

    clearHighlight();
  }

  /* -------------------------------------------------------
     INTERACTIVE TUTORIAL
  ------------------------------------------------------- */

  const tutorialSteps = [
    {
      tab: "tutor",
      target: "#bobInput",
      action: "pointing",
      message: "Welcome to my classroom! This is where you can ask me absolutely anything about mathematics. Go on, give that magnificent brain of yours a workout."
    },
    {
      tab: "lessons",
      target: ".lesson-card",
      action: "proud",
      message: "Here we have our lesson library! Algebra, geometry, fractions and calculus. Each topic is a new adventure. No dusty textbooks required!"
    },
    {
      tab: "practice",
      target: "#startPractice",
      action: "thinking",
      message: "Aha! Practice time. I'll give you questions, check your answers and explain the reasoning. And don't worry — mistakes are part of learning."
    },
    {
      tab: "tutor",
      target: ".graph-shortcut",
      action: "waving",
      message: "One more thing! Nexora Graph lets you explore equations visually. Mathematics is rather beautiful when you can actually see it."
    }
  ];

  async function startTutorial() {
    if (tutorialActive) return;

    tutorialActive = true;
    tutorialIndex = 0;

    document.body.classList.add("bob-tutorial-active");

    await runTutorialStep();
  }

  async function runTutorialStep() {
    const step = tutorialSteps[tutorialIndex];

    if (!step) {
      completeTutorial();
      return;
    }

    switchTab(step.tab);

    await sleep(350);

    const target = $(step.target);

    if (target) {
      target.scrollIntoView({
        behavior: "smooth",
        block: "center"
      });
    }

    await walkTo(target, step.action);

    highlightElement(target);

    showGuideBubble(
      step.message,
      tutorialIndex === tutorialSteps.length - 1
        ? "Finish tutorial ✓"
        : "Next lesson →"
    );
  }

  function nextTutorialStep() {
    if (!tutorialActive) return;

    tutorialIndex++;

    if (tutorialIndex >= tutorialSteps.length) {
      completeTutorial();
    } else {
      runTutorialStep();
    }
  }

  function completeTutorial() {
    tutorialActive = false;

    document.body.classList.remove("bob-tutorial-active");

    clearHighlight();

    try {
      localStorage.setItem(STORAGE.tutorial, "true");
    } catch {}

    switchTab("tutor");

    bobComment(
      "And there we are! Your classroom is ready. Remember: never be afraid to ask questions. Even the most brilliant minds started somewhere.",
      "proud"
    );

    showToast("Tutorial completed. Welcome to the classroom!");
  }

  /* -------------------------------------------------------
     NAVIGATION
  ------------------------------------------------------- */

  function switchTab(tabName) {
    const validTabs = ["tutor", "lessons", "practice", "progress"];

    if (!validTabs.includes(tabName)) return;

    activeTab = tabName;

    $$("[data-tab]").forEach(button => {
      const active = button.dataset.tab === tabName;

      button.classList.toggle("active", active);
      button.setAttribute("aria-current", active ? "page" : "false");
    });

    $$("[data-panel]").forEach(panel => {
      const active = panel.dataset.panel === tabName;

      panel.hidden = !active;
      panel.classList.toggle("active", active);
    });

    if (tabName === "progress") {
      updateStats();
    }
  }

  /* -------------------------------------------------------
     CHAT MESSAGE RENDERING
  ------------------------------------------------------- */

  function addMessage(role, content) {
    if (!elements.messages) return null;

    const row = document.createElement("div");
    row.className = `message-row ${role === "user" ? "user-message" : "bob-message"}`;

    const avatar = document.createElement("div");
    avatar.className = "message-avatar";
    avatar.textContent = role === "user" ? "YOU" : "🎩";

    const messageContent = document.createElement("div");
    messageContent.className = "message-content";

    const author = document.createElement("span");
    author.className = "message-author";
    author.textContent = role === "user" ? "YOU" : "PROFESSOR BOB";

    const bubble = document.createElement("div");
    bubble.className = "message-bubble";

    // Use textContent rather than injecting AI output as HTML.
    bubble.textContent = content;

    messageContent.append(author, bubble);
    row.append(avatar, messageContent);

    elements.messages.appendChild(row);
    elements.messages.scrollTop = elements.messages.scrollHeight;

    return row;
  }

  function addTypingIndicator() {
    const row = addMessage("assistant", "Professor Bob is thinking...");

    if (row) {
      row.classList.add("typing-indicator");
    }

    return row;
  }

  /* -------------------------------------------------------
     AI CHAT
  ------------------------------------------------------- */

  async function askBob(question) {
    if (isGenerating) return;

    const message = question.trim();

    if (!message) return;

    if (message.length > 12000) {
      showToast("That question is a little too long. Please shorten it.");
      return;
    }

    isGenerating = true;

    if (elements.send) {
      elements.send.disabled = true;
      elements.send.innerHTML = "Thinking...";
    }

    addMessage("user", message);

    if (elements.input) {
      elements.input.value = "";
      resizeInput();
    }

    const typing = addTypingIndicator();

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 90000);

      let response;

      try {
        response = await fetch(API_URL, {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            message
          }),
          signal: controller.signal
        });
      } finally {
        clearTimeout(timeout);
      }

      if (!response.ok) {
        throw new Error(`The learning service returned ${response.status}.`);
      }

      const data = await response.json();

      if (typing) typing.remove();

      const reply =
        typeof data.reply === "string" && data.reply.trim()
          ? data.reply.trim()
          : "Curious! I couldn't put together an answer just now. Would you try asking that another way?";

      addMessage("assistant", reply);

      stats.questionsAnswered++;
      saveStats();

    } catch (error) {
      if (typing) typing.remove();

      console.error("Bob chat error:", error);

      const messageText =
        error.name === "AbortError"
          ? "That took longer than expected. Please try again."
          : "I couldn't reach the learning service. Please check your connection and try again.";

      addMessage("assistant", messageText);
      showToast("Professor Bob couldn't connect.");
    } finally {
      isGenerating = false;

      if (elements.send) {
        elements.send.disabled = false;
        elements.send.innerHTML = "Ask Bob <span>↑</span>";
      }

      if (elements.input) {
        elements.input.focus();
      }
    }
  }

  function resizeInput() {
    if (!elements.input) return;

    elements.input.style.height = "auto";
    elements.input.style.height =
      `${Math.min(elements.input.scrollHeight, 160)}px`;
  }

  /* -------------------------------------------------------
     LESSONS
  ------------------------------------------------------- */

  function openLesson(topic) {
    switchTab("tutor");

    const prompt =
      `Professor Bob, please teach me ${topic} step by step. Start with the fundamentals, give me clear examples, and check that I understand each stage.`;

    if (elements.input) {
      elements.input.value = prompt;
      resizeInput();
      elements.input.focus();
    }

    showToast(`${topic} lesson selected.`);
  }

  /* -------------------------------------------------------
     PRACTICE ENGINE
  ------------------------------------------------------- */

  const practiceQuestions = [
    {
      question: "What is 5 + 7?",
      options: ["10", "11", "12", "13"],
      answer: "12",
      explanation: "5 + 7 = 12. You can think of it as starting at 5 and counting seven more."
    },
    {
      question: "Solve for x: x + 4 = 10",
      options: ["4", "5", "6", "7"],
      answer: "6",
      explanation: "Subtract 4 from both sides: x = 10 − 4, so x = 6."
    },
    {
      question: "What is the area of a rectangle with length 6 and width 3?",
      options: ["9", "12", "18", "21"],
      answer: "18",
      explanation: "Area = length × width. Therefore, 6 × 3 = 18 square units."
    },
    {
      question: "What is one half written as a decimal?",
      options: ["0.2", "0.25", "0.5", "0.75"],
      answer: "0.5",
      explanation: "One half is 1 ÷ 2, which equals 0.5."
    },
    {
      question: "What is 3²?",
      options: ["6", "9", "12", "18"],
      answer: "9",
      explanation: "3² means 3 multiplied by itself: 3 × 3 = 9."
    }
  ];

  function startPractice() {
    currentPracticeIndex = 0;
    practiceActive = true;

    if (elements.practiceArea) {
      elements.practiceArea.hidden = false;
    }

    if (elements.startPractice) {
      elements.startPractice.closest(".practice-card").hidden = true;
    }

    showPracticeQuestion();
  }

  function showPracticeQuestion() {
    const question = practiceQuestions[currentPracticeIndex];

    if (!question) {
      finishPractice();
      return;
    }

    if (elements.practiceQuestionNumber) {
      elements.practiceQuestionNumber.textContent =
        `QUESTION ${currentPracticeIndex + 1} OF ${practiceQuestions.length}`;
    }

    if (elements.practiceQuestion) {
      elements.practiceQuestion.textContent = question.question;
    }

    if (elements.practiceFeedback) {
      elements.practiceFeedback.textContent = "";
    }

    if (elements.nextPracticeQuestion) {
      elements.nextPracticeQuestion.hidden = true;
    }

    if (elements.practiceOptions) {
      elements.practiceOptions.replaceChildren();

      question.options.forEach(option => {
        const button = document.createElement("button");

        button.type = "button";
        button.className = "practice-option";
        button.textContent = option;

        button.addEventListener("click", () => checkPracticeAnswer(option, button));

        elements.practiceOptions.appendChild(button);
      });
    }
  }

  function checkPracticeAnswer(selected, selectedButton) {
    if (!practiceActive) return;

    const question = practiceQuestions[currentPracticeIndex];
    if (!question) return;

    const buttons = $$(".practice-option", elements.practiceOptions);

    buttons.forEach(button => {
      button.disabled = true;

      if (button.textContent === question.answer) {
        button.classList.add("correct");
      }
    });

    const correct = selected === question.answer;

    if (!correct && selectedButton) {
      selectedButton.classList.add("incorrect");
    }

    stats.questionsAnswered++;

    if (correct) {
      stats.correctAnswers++;
    }

    saveStats();

    if (elements.practiceFeedback) {
      elements.practiceFeedback.textContent = correct
        ? `Excellent work! ${question.explanation}`
        : `Not quite, but that's how we learn. ${question.explanation}`;
    }

    if (elements.nextPracticeQuestion) {
      elements.nextPracticeQuestion.hidden = false;

      elements.nextPracticeQuestion.textContent =
        currentPracticeIndex === practiceQuestions.length - 1
          ? "Finish challenge ✓"
          : "Next question →";
    }

    guideAction(correct ? "proud" : "thinking");
  }

  function nextPracticeQuestion() {
    if (!practiceActive) return;

    currentPracticeIndex++;

    if (currentPracticeIndex >= practiceQuestions.length) {
      finishPractice();
    } else {
      showPracticeQuestion();
    }
  }

  function finishPractice() {
    practiceActive = false;

    const score = stats.correctAnswers;

    if (elements.practiceArea) {
      elements.practiceArea.hidden = true;
    }

    if (elements.startPractice) {
      elements.startPractice.closest(".practice-card").hidden = false;
    }

    if (elements.startPractice) {
      elements.startPractice.textContent = "Try again →";
    }

    showToast("Practice challenge completed!");

    bobComment(
      `Splendid effort! You've answered the challenge. Keep practising and you'll continue improving. Your current total correct answers: ${score}.`,
      "proud"
    );
  }

  /* -------------------------------------------------------
     FOURTH-WALL COMMENTS
  ------------------------------------------------------- */

  const randomComments = [
    "Psst! Yes, you. Don't pretend you weren't looking at me.",
    "I do hope you're taking notes. I certainly put a great deal of effort into this.",
    "A mathematician walks into a classroom... oh, never mind. I'll save that joke.",
    "The hat stays on. It's a matter of academic importance.",
    "You know, I could really use a cup of tea. Mathematics is exhausting.",
    "Still here? Excellent. Curiosity is a wonderful quality."
  ];

  let lastRandomComment = -1;

  function randomBobComment() {
    if (tutorialActive || isGenerating) return;

    let index;

    do {
      index = Math.floor(Math.random() * randomComments.length);
    } while (index === lastRandomComment);

    lastRandomComment = index;

    bobComment(randomComments[index], "talking");
  }

  /* -------------------------------------------------------
     EVENT LISTENERS
  ------------------------------------------------------- */

  if (elements.nextDialogue) {
    elements.nextDialogue.addEventListener("click", nextIntro);
  }

  if (elements.skipCutscene) {
    elements.skipCutscene.addEventListener("click", finishIntroduction);
  }

  if (elements.replayIntro) {
    elements.replayIntro.addEventListener("click", () => {
      openIntroduction();
    });
  }

  if (elements.replayTutorial) {
    elements.replayTutorial.addEventListener("click", () => {
      if (elements.cutscene && !elements.cutscene.hidden) return;

      clearGuide();
      createGuide();

      switchTab("tutor");
      startTutorial();
    });
  }

  $$("[data-tab]").forEach(button => {
    button.addEventListener("click", () => {
      const tab = button.dataset.tab;

      if (tutorialActive) {
        showToast("Finish Professor Bob's tutorial first!");
        return;
      }

      switchTab(tab);
    });
  });

  if (elements.form) {
    elements.form.addEventListener("submit", event => {
      event.preventDefault();

      if (elements.input) {
        askBob(elements.input.value);
      }
    });
  }

  if (elements.input) {
    elements.input.addEventListener("input", resizeInput);

    elements.input.addEventListener("keydown", event => {
      if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();

        if (elements.form && elements.form.requestSubmit) {
          elements.form.requestSubmit();
        }
      }
    });
  }

  $$("[data-prompt]").forEach(button => {
    button.addEventListener("click", () => {
      if (tutorialActive) return;

      switchTab("tutor");
      askBob(button.dataset.prompt);
    });
  });

  $$(".lesson-card").forEach(card => {
    card.addEventListener("click", () => {
      if (tutorialActive) return;

      const topic = card.dataset.topic;
      if (!topic) return;

      stats.lessonsCompleted++;
      saveStats();

      openLesson(topic);
    });
  });

  if (elements.startPractice) {
    elements.startPractice.addEventListener("click", () => {
      if (tutorialActive) return;
      startPractice();
    });
  }

  if (elements.nextPracticeQuestion) {
    elements.nextPracticeQuestion.addEventListener("click", nextPracticeQuestion);
  }

  /* -------------------------------------------------------
     INITIALIZATION
  ------------------------------------------------------- */

  function initialize() {
    updateStats();

    const introSeen = localStorage.getItem(STORAGE.intro);

    if (!introSeen) {
      openIntroduction();
      return;
    }

    if (elements.cutscene) {
      elements.cutscene.hidden = true;
    }

    if (elements.workspace) {
      elements.workspace.hidden = false;
    }

    switchTab("tutor");

    createGuide();

    const tutorialSeen = localStorage.getItem(STORAGE.tutorial);

    if (!tutorialSeen) {
      setTimeout(startTutorial, 650);
    } else {
      guideAction("idle");
    }
  }

  window.addEventListener("resize", positionBubble);

  window.addEventListener("scroll", positionBubble, true);

  initialize();

})();
