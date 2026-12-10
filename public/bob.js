
(() => {
  "use strict";

  /* =====================================================
     BOB THE BRAIN — ANIMATED PROFESSOR ENGINE
     Walking • Fourth-wall dialogue • Interactive tutorial
     Tutoring • Lessons • Practice • Persistent progress
  ===================================================== */

  const $ = (selector, root = document) =>
    root.querySelector(selector);

  const $$ = (selector, root = document) =>
    [...root.querySelectorAll(selector)];

  const INTRO_KEY = "nexora_bob_intro_seen";
  const TUTORIAL_KEY = "nexora_bob_tutorial_seen";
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

  const messages = $("#bobMessages");
  const form = $("#bobForm");
  const input = $("#bobInput");
  const sendButton = $("#bobSend");

  let currentScene = 0;
  let typingTimer = null;
  let typing = false;
  let activeDialogue = "";
  let currentTab = "tutor";
  let waitingForAnswer = false;
  let practiceActive = false;
  let practiceAttempts = 0;
  let tutorialIndex = 0;
  let tutorialActive = false;
  let blinkInterval = null;
  let idleTimer = null;
  let reactionTimer = null;
  let bobIsMoving = false;

  let stats = loadStats();

  /* =====================================================
     STORAGE
  ===================================================== */

  function safeGet(key) {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  function safeSet(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch {
      console.warn("Bob could not save this preference.");
    }
  }

  function hasSeenIntro() {
    return safeGet(INTRO_KEY) === "true";
  }

  function hasSeenTutorial() {
    return safeGet(TUTORIAL_KEY) === "true";
  }

  /* =====================================================
     CHARACTER ACTIONS
  ===================================================== */

  const characterClasses = [
    "bob-welcome",
    "bob-explain",
    "bob-proud",
    "bob-teach",
    "bob-excited",
    "bob-thinking",
    "bob-surprised",
    "bob-disappointed",
    "bob-walking",
    "bob-pointing",
    "bob-sneaking",
    "bob-talking",
    "bob-wave",
    "bob-celebrate"
  ];

  function characterAction(action) {
    if (!bobCharacter) return;

    characterClasses.forEach(className => {
      bobCharacter.classList.remove(className);
    });

    void bobCharacter.getBoundingClientRect();

    bobCharacter.classList.add(`bob-${action}`);

    bobCharacter.dataset.action = action;

    if (bobMouth) {
      bobMouth.classList.add("talking");

      clearTimeout(reactionTimer);

      reactionTimer = setTimeout(() => {
        bobMouth.classList.remove("talking");
      }, 2200);
    }
  }

  function blink() {
    if (!bobEyes) return;

    bobEyes.classList.add("blink");

    setTimeout(() => {
      bobEyes.classList.remove("blink");
    }, 140);
  }

  function startBlinking() {
    stopBlinking();

    blinkInterval = setInterval(() => {
      blink();
    }, 2500 + Math.random() * 3000);
  }

  function stopBlinking() {
    if (blinkInterval) {
      clearInterval(blinkInterval);
      blinkInterval = null;
    }
  }

  /* =====================================================
     TYPEWRITER
  ===================================================== */

  function stopTyping() {
    if (typingTimer) {
      clearInterval(typingTimer);
      typingTimer = null;
    }

    typing = false;
  }

  function typeText(element, text, speed = 24) {
    if (!element) return;

    stopTyping();

    activeDialogue = text;
    element.textContent = "";
    typing = true;

    let index = 0;

    typingTimer = setInterval(() => {
      index++;
      element.textContent = text.slice(0, index);

      if (index >= text.length) {
        stopTyping();
      }
    }, speed);
  }

  function finishTyping(element) {
    if (!typing) return;

    stopTyping();

    if (element) {
      element.textContent = activeDialogue;
    }
  }

  /* =====================================================
     ORIGINAL INTRODUCTION CUTSCENE
  ===================================================== */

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
      text: "Every problem has a solution. Sometimes it just needs a little patience, a clever approach, and a rather excellent professor!",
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

  function updateIntroProgress() {
    if (progress) {
      progress.textContent =
        `INTRODUCTION · ${currentScene + 1} / ${scenes.length}`;
    }
  }

  function showIntroScene(index) {
    if (index < 0 || index >= scenes.length) return;

    currentScene = index;

    const scene = scenes[index];

    updateIntroProgress();
    characterAction(scene.action);
    typeText(dialogue, scene.text);

    if (nextButton) {
      nextButton.textContent =
        index === scenes.length - 1
          ? "Enter classroom →"
          : "Continue →";
    }
  }

  function nextIntroScene() {
    if (typing) {
      finishTyping(dialogue);
      return;
    }

    if (currentScene < scenes.length - 1) {
      showIntroScene(currentScene + 1);
    } else {
      finishCutscene();
    }
  }

  /* =====================================================
     BOB'S ROAMING CHARACTER LAYER

     The original SVG is moved, not cloned.
     This preserves its original appearance and IDs.
  ===================================================== */

  let characterPlaceholder = null;
  let roamingLayer = null;
  let roamingBubble = null;
  let roamingBubbleText = null;
  let tutorialPanel = null;

  function createRoamingLayer() {
    if (roamingLayer) return;

    if (bobCharacter && bobCharacter.parentNode) {
      characterPlaceholder = document.createComment(
        "Bob character original position"
      );

      bobCharacter.parentNode.insertBefore(
        characterPlaceholder,
        bobCharacter
      );
    }

    roamingLayer = document.createElement("div");
    roamingLayer.className = "bob-roamer-layer";
    roamingLayer.id = "bobRoamerLayer";

    roamingBubble = document.createElement("div");
    roamingBubble.className = "bob-roamer-bubble";
    roamingBubble.id = "bobRoamerBubble";

    roamingBubbleText = document.createElement("p");
    roamingBubbleText.className = "bob-roamer-text";

    roamingBubble.appendChild(roamingBubbleText);

    roamingLayer.appendChild(roamingBubble);

    if (bobCharacter) {
      bobCharacter.classList.add("bob-roaming-character");
      bobCharacter.style.position = "absolute";
      bobCharacter.style.width = "210px";
      bobCharacter.style.height = "auto";
      bobCharacter.style.maxWidth = "none";
      bobCharacter.style.pointerEvents = "none";

      roamingLayer.appendChild(bobCharacter);
    }

    document.body.appendChild(roamingLayer);

    roamingLayer.hidden = true;
  }

  function showRoamingLayer() {
    createRoamingLayer();

    if (roamingLayer) {
      roamingLayer.hidden = false;
    }

    startBlinking();
  }

  function hideRoamingLayer() {
    if (roamingLayer) {
      roamingLayer.hidden = true;
    }
  }

  function restoreCharacterToCutscene() {
    if (
      bobCharacter &&
      characterPlaceholder &&
      characterPlaceholder.parentNode
    ) {
      characterPlaceholder.parentNode.insertBefore(
        bobCharacter,
        characterPlaceholder
      );

      characterPlaceholder.remove();
      characterPlaceholder = null;
    }

    if (roamingLayer) {
      roamingLayer.remove();
      roamingLayer = null;
      roamingBubble = null;
      roamingBubbleText = null;
    }

    if (bobCharacter) {
      bobCharacter.classList.remove("bob-roaming-character");
      bobCharacter.removeAttribute("style");
    }
  }

  /* =====================================================
     WALKING AND SCREEN MOVEMENT
  ===================================================== */

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function setBobPosition(x, y) {
    if (!bobCharacter || !roamingLayer) return;

    const maxX = Math.max(
      10,
      window.innerWidth - 225
    );

    const maxY = Math.max(
      20,
      window.innerHeight - 340
    );

    bobCharacter.style.left =
      `${clamp(x, 10, maxX)}px`;

    bobCharacter.style.top =
      `${clamp(y, 20, maxY)}px`;
  }

  function walkBobTo(x, y, action = "walking") {
    if (!bobCharacter || !roamingLayer) {
      return Promise.resolve();
    }

    const currentX =
      parseFloat(bobCharacter.style.left) || 20;

    const currentY =
      parseFloat(bobCharacter.style.top) || 20;

    const distance = Math.hypot(
      x - currentX,
      y - currentY
    );

    const duration = clamp(
      distance * 3,
      550,
      1900
    );

    const facingLeft = x < currentX;

    bobCharacter.style.transition =
      `left ${duration}ms cubic-bezier(.2,.75,.25,1), top ${duration}ms cubic-bezier(.2,.75,.25,1), transform .3s ease`;

    bobCharacter.style.transform =
      facingLeft ? "scaleX(-1)" : "scaleX(1)";

    bobIsMoving = true;
    characterAction(action);

    setBobPosition(x, y);

    return new Promise(resolve => {
      setTimeout(() => {
        bobIsMoving = false;
        resolve();
      }, duration);
    });
  }

  function positionBobNear(target) {
    if (!target) {
      return walkBobTo(
        window.innerWidth - 235,
        window.innerHeight - 350,
        "walking"
      );
    }

    const rect = target.getBoundingClientRect();

    const bobWidth = 210;
    const bobHeight = 320;

    let x = rect.left + rect.width / 2 - bobWidth / 2;
    let y = rect.bottom + 15;

    if (y + bobHeight > window.innerHeight - 15) {
      y = rect.top - bobHeight - 10;
    }

    if (y < 10) {
      y = window.innerHeight - bobHeight - 15;
    }

    if (x + bobWidth > window.innerWidth - 10) {
      x = window.innerWidth - bobWidth - 10;
    }

    if (x < 10) {
      x = 10;
    }

    return walkBobTo(x, y);
  }

  function bobEntrance() {
    if (!bobCharacter) return;

    setBobPosition(
      -220,
      window.innerHeight - 350
    );

    bobCharacter.style.transition = "none";
    bobCharacter.style.transform = "scaleX(1)";

    void bobCharacter.offsetWidth;

    walkBobTo(
      35,
      window.innerHeight - 350,
      "welcome"
    );
  }

  /* =====================================================
     FOURTH-WALL DIALOGUE
  ===================================================== */

  function bobSpeaks(text, action = "explain", speed = 23) {
    if (!roamingBubble || !roamingBubbleText) return;

    roamingBubble.hidden = false;

    characterAction(action);

    typeText(roamingBubbleText, text, speed);
  }

  function bobStopsSpeaking() {
    if (roamingBubble) {
      roamingBubble.hidden = true;
    }

    stopTyping();
  }

  function bobReact(text, action = "surprised") {
    if (tutorialActive) return;

    bobSpeaks(text, action);

    setTimeout(() => {
      if (!tutorialActive) {
        bobStopsSpeaking();
        characterAction("welcome");
      }
    }, 4000);
  }

  function addReplayTutorialButton() {
    if ($("#replayBobTutorial")) return;

    const topbar = $(".bob-topbar");
    if (!topbar) return;

    const button = document.createElement("button");

    button.type = "button";
    button.id = "replayBobTutorial";
    button.className = "topbar-button";
    button.textContent = "Replay Tutorial";

    button.addEventListener("click", startTutorial);

    const replayIntroButton = $("#replayIntro");

    if (replayIntroButton) {
      replayIntroButton.insertAdjacentElement(
        "beforebegin",
        button
      );
    } else {
      topbar.appendChild(button);
    }
  }

  /* =====================================================
     INTERACTIVE TUTORIAL UI
  ===================================================== */

  const tutorialSteps = [
    {
      title: "WELCOME TO MY CLASSROOM!",
      text: "Right! Here we are. Your very own mathematics classroom. And yes, I decorated it myself. Well... most of it.",
      target: ".workspace-welcome",
      tab: "tutor",
      action: "welcome"
    },
    {
      title: "ASK YOUR PROFESSOR",
      text: "This is where you ask me absolutely anything about mathematics. Go on, type a question! I promise not to judge. Much.",
      target: "#bobForm",
      tab: "tutor",
      action: "pointing"
    },
    {
      title: "YOUR PERSONAL LESSONS",
      text: "Algebra, geometry, fractions and more! Pick a subject and I'll guide you through it. No mysterious mathematical nonsense left unexplained.",
      target: ".lesson-card",
      tab: "lessons",
      action: "teach"
    },
    {
      title: "A LITTLE CHALLENGE!",
      text: "A professor must occasionally test his students. That's me. I'm the professor. You're the student. Let's try some practice questions!",
      target: "#startPractice",
      tab: "practice",
      action: "excited"
    },
    {
      title: "THE WORLD OF GRAPHS",
      text: "And finally, Nexora Graph! A place to explore equations visually. Curves, coordinates, functions... oh, this is going to be splendid!",
      target: 'a[href="/graph.html"]',
      tab: "tutor",
      action: "proud"
    },
    {
      title: "THAT'S THE TOUR!",
      text: "And that's your classroom! You know where everything is. I'll be wandering around, keeping an eye on things. Not in a creepy way. Probably.",
      target: ".workspace-welcome",
      tab: "tutor",
      action: "celebrate"
    }
  ];

  function createTutorialPanel() {
    if (tutorialPanel) return;

    tutorialPanel = document.createElement("section");
    tutorialPanel.className = "bob-tutorial-panel";
    tutorialPanel.id = "bobTutorialPanel";

    tutorialPanel.innerHTML = `
      <div class="bob-tutorial-topline">
        <span class="bob-tutorial-label">PROFESSOR BOB · CLASSROOM TOUR</span>
        <span class="bob-tutorial-counter" id="bobTutorialCounter">1 / 6</span>
      </div>
      <h2 id="bobTutorialTitle">WELCOME!</h2>
      <p id="bobTutorialText"></p>
      <div class="bob-tutorial-progress">
        <span id="bobTutorialProgress"></span>
      </div>
      <div class="bob-tutorial-actions">
        <button type="button" class="bob-tour-skip" id="bobTourSkip">
          Skip tutorial
        </button>
        <button type="button" class="bob-tour-next" id="bobTourNext">
          Continue →
        </button>
      </div>
    `;

    document.body.appendChild(tutorialPanel);

    $("#bobTourNext", tutorialPanel)
      .addEventListener("click", nextTutorialStep);

    $("#bobTourSkip", tutorialPanel)
      .addEventListener("click", finishTutorial);
  }

  function clearTutorialHighlights() {
    $$(".bob-tour-highlight").forEach(element => {
      element.classList.remove("bob-tour-highlight");
    });

    $$(".bob-tour-focus").forEach(element => {
      element.classList.remove("bob-tour-focus");
    });
  }

  function getTutorialTarget(selector) {
    if (!selector) return null;

    return $(selector);
  }

  async function showTutorialStep(index) {
    if (!tutorialPanel) createTutorialPanel();

    if (index < 0 || index >= tutorialSteps.length) {
      finishTutorial();
      return;
    }

    tutorialIndex = index;

    const step = tutorialSteps[index];

    clearTutorialHighlights();

    switchTab(step.tab);

    const target = getTutorialTarget(step.target);

    const title = $("#bobTutorialTitle");
    const text = $("#bobTutorialText");
    const counter = $("#bobTutorialCounter");
    const progressBar = $("#bobTutorialProgress");
    const next = $("#bobTourNext");

    if (title) title.textContent = step.title;
    if (text) text.textContent = step.text;

    if (counter) {
      counter.textContent =
        `${index + 1} / ${tutorialSteps.length}`;
    }

    if (progressBar) {
      progressBar.style.width =
        `${((index + 1) / tutorialSteps.length) * 100}%`;
    }

    if (next) {
      next.textContent =
        index === tutorialSteps.length - 1
          ? "Finish tour ✓"
          : "Continue →";
    }

    tutorialPanel.hidden = false;

    if (target) {
      target.classList.add("bob-tour-highlight");

      target.scrollIntoView({
        behavior: "smooth",
        block: "center"
      });

      await new Promise(resolve => setTimeout(resolve, 350));

      await positionBobNear(target);
    } else {
      await positionBobNear(null);
    }

    characterAction(step.action);

    bobSpeaks(step.text, step.action);
  }

  function startTutorial() {
    if (!workspace) return;

    clearTimeout(idleTimer);

    tutorialActive = true;
    tutorialIndex = 0;

    workspace.hidden = false;

    showRoamingLayer();
    createTutorialPanel();

    tutorialPanel.hidden = false;

    bobEntrance();

    setTimeout(() => {
      showTutorialStep(0);
    }, 850);
  }

  function nextTutorialStep() {
    if (typing) {
      finishTyping(roamingBubbleText);
      return;
    }

    if (tutorialIndex < tutorialSteps.length - 1) {
      showTutorialStep(tutorialIndex + 1);
    } else {
      finishTutorial();
    }
  }

  function finishTutorial() {
    tutorialActive = false;

    clearTutorialHighlights();
    bobStopsSpeaking();

    if (tutorialPanel) {
      tutorialPanel.hidden = true;
    }

    safeSet(TUTORIAL_KEY, "true");

    switchTab("tutor");

    bobSpeaks(
      "Splendid! You're officially ready. Now, what shall we learn today?",
      "celebrate"
    );

    scheduleIdleMovement();
  }

  /* =====================================================
     IDLE CHARACTER BEHAVIOUR
  ===================================================== */

  const idleLines = [
    "Psst. Yes, you. Have you tried solving something today?",
    "I wonder if anyone has discovered the secret beauty of algebra yet.",
    "A good mathematician always asks questions. A great one asks me.",
    "I say, that graph over there looks rather interesting.",
    "Don't mind me. Just supervising the mathematics.",
    "You know, I once solved an equation so difficult that even I was impressed.",
    "Remember: mistakes are simply discoveries wearing disguises."
  ];

  function scheduleIdleMovement() {
    clearTimeout(idleTimer);

    if (tutorialActive || document.hidden) return;

    idleTimer = setTimeout(async () => {
      if (tutorialActive || document.hidden || bobIsMoving) {
        scheduleIdleMovement();
        return;
      }

      const x = Math.random() *
        Math.max(20, window.innerWidth - 240);

      const y = window.innerHeight - 345;

      await walkBobTo(x, y, "walking");

      if (Math.random() > 0.45) {
        const line =
          idleLines[Math.floor(Math.random() * idleLines.length)];

        bobSpeaks(line, "explain");

        setTimeout(() => {
          if (!tutorialActive) bobStopsSpeaking();
        }, 4300);
      }

      scheduleIdleMovement();
    }, 18000 + Math.random() * 18000);
  }

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      clearTimeout(idleTimer);
    } else if (!tutorialActive) {
      scheduleIdleMovement();
    }
  });

  window.addEventListener("resize", () => {
    if (!bobCharacter || !roamingLayer || roamingLayer.hidden) return;

    const x = parseFloat(bobCharacter.style.left) || 20;
    const y = parseFloat(bobCharacter.style.top) || 20;

    setBobPosition(x, y);
  });

  /* =====================================================
     REACTIONS TO THE STUDENT
  ===================================================== */

  document.addEventListener("click", event => {
    if (tutorialActive || !roamingLayer || roamingLayer.hidden) {
      return;
    }

    const button = event.target.closest("button");

    if (!button || button.disabled) return;

    if (button.id === "bobSend") {
      bobReact("Excellent! A question. My favourite kind of interruption.", "excited");
      return;
    }

    if (button.classList.contains("lesson-card")) {
      bobReact("Ah! A student with academic ambition. Wonderful!", "proud");
      return;
    }

    if (button.id === "startPractice") {
      bobReact("Oho! Feeling brave, are we? Let's see what you've got.", "excited");
      return;
    }

    if (button.id === "replayBobTutorial") {
      return;
    }
  });

  /* =====================================================
     CUTSCENE COMPLETION AND REPLAY
  ===================================================== */

  function finishCutscene() {
    stopTyping();
    stopBlinking();

    safeSet(INTRO_KEY, "true");

    if (cutscene) {
      cutscene.classList.add("leaving");
    }

    setTimeout(() => {
      if (cutscene) cutscene.hidden = true;
      if (workspace) workspace.hidden = false;

      window.scrollTo({
        top: 0,
        behavior: "smooth"
      });

      showRoamingLayer();
      addReplayTutorialButton();

      if (!hasSeenTutorial()) {
        startTutorial();
      } else {
        bobEntrance();
        switchTab("tutor");
        scheduleIdleMovement();
      }
    }, 500);
  }

  function replayIntro() {
    stopTyping();
    stopBlinking();

    clearTimeout(idleTimer);

    tutorialActive = false;

    if (tutorialPanel) {
      tutorialPanel.hidden = true;
    }

    clearTutorialHighlights();
    restoreCharacterToCutscene();

    if (workspace) workspace.hidden = true;
    if (cutscene) cutscene.hidden = false;

    cutscene?.classList.remove("leaving");
    cutscene?.classList.add("entering");

    const heading = $(".cutscene-heading");

    if (heading) {
      heading.style.animation = "none";
      void heading.offsetWidth;
      heading.style.animation = "";
    }

    currentScene = 0;

    showIntroScene(0);
    startBlinking();

    window.scrollTo({
      top: 0,
      behavior: "smooth"
    });
  }

  nextButton?.addEventListener("click", nextIntroScene);

  skipButton?.addEventListener("click", finishCutscene);

  replayButton?.addEventListener("click", replayIntro);

  dialogue?.addEventListener("click", () => {
    finishTyping(dialogue);
  });

  /* =====================================================
     FIRST VISIT INITIALIZATION
  ===================================================== */

  function initializeIntro() {
    if (hasSeenIntro()) {
      if (cutscene) cutscene.hidden = true;
      if (workspace) workspace.hidden = false;

      showRoamingLayer();
      addReplayTutorialButton();

      if (!hasSeenTutorial()) {
        setTimeout(startTutorial, 400);
      } else {
        setBobPosition(
          window.innerWidth - 235,
          window.innerHeight - 350
        );

        characterAction("welcome");
        scheduleIdleMovement();
      }
    } else {
      if (cutscene) cutscene.hidden = false;
      if (workspace) workspace.hidden = true;

      cutscene?.classList.add("entering");

      setTimeout(() => {
        showIntroScene(0);
        startBlinking();
      }, 500);
    }
  }

  /* =====================================================
     TUTOR NAVIGATION
  ===================================================== */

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

  /* =====================================================
     MESSAGE RENDERING
  ===================================================== */

  function addMessage(role, text) {
    if (!messages) return null;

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
    const article = addMessage(
      "assistant",
      "Professor Bob is thinking..."
    );

    article?.classList.add("typing-message");

    return article;
  }

  /* =====================================================
     PROGRESS
  ===================================================== */

  function loadStats() {
    const defaults = {
      lessonsCompleted: 0,
      questionsAnswered: 0
    };

    try {
      const saved = JSON.parse(safeGet(STATS_KEY));

      if (!saved || typeof saved !== "object") {
        return defaults;
      }

      return {
        lessonsCompleted: Number(saved.lessonsCompleted) || 0,
        questionsAnswered: Number(saved.questionsAnswered) || 0
      };
    } catch {
      return defaults;
    }
  }

  function saveStats() {
    safeSet(STATS_KEY, JSON.stringify(stats));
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

  /* =====================================================
     AI TUTOR CONNECTION
  ===================================================== */

  async function askBob(question) {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        message:
          "You are Professor Bob The Brain, a friendly, clever, slightly theatrical mathematics professor. " +
          "You are patient, humorous, encouraging, and explain things like a video-game tutorial guide. " +
          "Teach the student step by step. Explain the reasoning behind each mathematical step. " +
          "Use clear examples and readable mathematical notation. " +
          "Do not simply give an answer without explaining it. " +
          "If the question is not mathematical, respond helpfully but keep your professor personality. " +
          "The student's question is: " + question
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

  async function submitQuestion(question) {
    if (!question || waitingForAnswer) return;

    waitingForAnswer = true;

    addMessage("user", question);

    if (input) input.value = "";
    if (sendButton) sendButton.disabled = true;

    const typingMessage = showTypingIndicator();

    characterAction("thinking");

    bobSpeaks(
      "Hmm. Now that is an interesting question. Let me consult the great mathematical universe!",
      "thinking"
    );

    try {
      const answer = await askBob(question);

      typingMessage?.remove();

      addMessage("assistant", answer);

      updateStats("question");

      bobSpeaks(
        "There we are! Another mathematical mystery solved. Well, explained, at least!",
        "proud"
      );
    } catch (error) {
      typingMessage?.remove();

      addMessage(
        "assistant",
        "Oh dear! It seems I've lost my connection to the knowledge library. Please try again in a moment. (" +
          error.message +
          ")"
      );

      bobSpeaks(
        "Oh bother. The knowledge library appears to be having a little holiday.",
        "disappointed"
      );
    } finally {
      waitingForAnswer = false;

      if (sendButton) sendButton.disabled = false;

      input?.focus();
    }
  }

  form?.addEventListener("submit", event => {
    event.preventDefault();

    const question = input?.value.trim();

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

  /* =====================================================
     LESSONS
  ===================================================== */

  const topicIntroductions = {
    Algebra:
      "Ah, algebra! The wonderful world where letters and numbers become friends. A variable represents a number we don't know yet. Let's explore how to find it.",

    Geometry:
      "Geometry! Shapes, angles, lines and dimensions. We'll explore how shapes work and how to calculate their properties.",

    Fractions:
      "Fractions! Imagine dividing a delicious pie into equal pieces. That's the basic idea. Let's learn how numerators and denominators work.",

    Calculus:
      "Calculus is the mathematics of change. We'll begin with functions and gradually explore rates of change and areas."
  };

  $$(".lesson-card").forEach(card => {
    card.addEventListener("click", () => {
      const topic = card.dataset.topic;

      switchTab("tutor");

      const introduction =
        topicIntroductions[topic] ||
        "Excellent choice! Let's explore this topic together.";

      addMessage("assistant", introduction);

      updateStats("lesson");

      bobReact(
        `Ah! ${topic || "A new subject"}! An excellent choice!`,
        "proud"
      );
    });
  });

  /* =====================================================
     PRACTICE MODE
  ===================================================== */

  const practiceButton = $("#startPractice");

  practiceButton?.addEventListener("click", () => {
    switchTab("tutor");

    practiceActive = true;
    practiceAttempts = 0;

    addMessage(
      "assistant",
      "Excellent! Let's try a little challenge. Solve this equation: 2x + 4 = 12. What is x? Type your answer below, and I'll check it!"
    );

    bobSpeaks(
      "A challenge! Finally, some excitement around here.",
      "excited"
    );

    input?.focus();
  });

  function checkPracticeAnswer(answer) {
    if (!practiceActive || !answer) return false;

    const normalized = answer
      .toLowerCase()
      .replace(/\s/g, "")
      .replace(/[.]/g, "");

    practiceAttempts++;

    const correct =
      normalized === "4" ||
      normalized === "x=4";

    if (correct) {
      practiceActive = false;

      addMessage(
        "assistant",
        "SPLENDID! Correct! First subtract 4 from both sides, giving 2x = 8. Then divide both sides by 2, so x = 4. A fine piece of mathematics!"
      );

      updateStats("question");
      updateStats("lesson");

      bobSpeaks(
        "HA! I knew you could do it! Magnificent work!",
        "celebrate"
      );
    } else {
      addMessage(
        "assistant",
        practiceAttempts === 1
          ? "Not quite! Don't worry. First subtract 4 from both sides. That leaves 2x = 8. Now, what should we divide by to find x?"
          : "Still not quite! Remember, 2x = 8. Divide both sides by 2. That gives x = 4. Try that!",
      );

      bobSpeaks(
        "Don't panic! Every great mathematician makes mistakes. Let's try that again.",
        "explain"
      );
    }

    return true;
  }

  /* =====================================================
     PRACTICE ANSWER INTERCEPTION
  ===================================================== */

  form?.addEventListener("submit", event => {
    if (!practiceActive || !input) return;

    const answer = input.value.trim();

    if (!answer) return;

    event.preventDefault();

    input.value = "";

    checkPracticeAnswer(answer);
  }, true);

  /* =====================================================
     KEYBOARD SHORTCUTS
  ===================================================== */

  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && tutorialActive) {
      finishTutorial();
    }

    if (
      event.key === "Enter" &&
      tutorialActive &&
      tutorialPanel &&
      !typing &&
      document.activeElement?.tagName !== "TEXTAREA"
    ) {
      nextTutorialStep();
    }
  });

  /* =====================================================
     START BOB
  ===================================================== */

  renderStats();
  initializeIntro();

})();
