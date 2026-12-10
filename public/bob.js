
(() => {
  "use strict";

  /* =========================================
     BOB THE BRAIN 2.0
     Animated professor + fourth-wall tutorial
  ========================================= */

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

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

  const originalBob = $("#bobCharacter");
  const bobEyes = $("#bobEyes");
  const bobMouth = $("#bobMouth");

  const messages = $("#bobMessages");
  const form = $("#bobForm");
  const input = $("#bobInput");
  const sendButton = $("#bobSend");

  const INTRO_SCENES = [
    {
      text: "Well, well, well! A curious mind has entered my classroom! The name's Bob. Bob The Brain!",
      action: "welcome"
    },
    {
      text: "Now, I must say, mathematics has developed quite an unfair reputation. Complicated? Perhaps. Impossible? Absolutely not!",
      action: "explain"
    },
    {
      text: "Every problem has a solution. Sometimes it just needs patience, a clever approach, and a rather excellent professor!",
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

  let currentScene = 0;
  let typingTimer = null;
  let typing = false;
  let activeDialogue = "";
  let currentTab = "tutor";
  let waitingForAnswer = false;
  let practiceActive = false;
  let practiceSolved = false;
  let blinkTimer = null;
  let guide = null;
  let guideBubble = null;
  let tutorialIndex = 0;
  let tutorialActive = false;
  let tutorialCompleted = false;
  let currentGuideAction = "idle";

  let stats = loadStats();

  /* =========================================
     STORAGE
  ========================================= */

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

  /* =========================================
     CHARACTER ACTIONS
  ========================================= */

  function characterAction(action) {
    if (!originalBob) return;

    const actions = [
      "welcome",
      "explain",
      "proud",
      "teach",
      "excited",
      "thinking",
      "surprised",
      "point",
      "wave",
      "talking"
    ];

    originalBob.classList.remove(
      ...actions.map(name => `bob-${name}`)
    );

    void originalBob.getBoundingClientRect();

    originalBob.classList.add(`bob-${action}`);
    originalBob.dataset.action = action;
  }

  function guideAction(action) {
    if (!guide) return;

    currentGuideAction = action;

    const actions = [
      "idle",
      "walking",
      "talking",
      "pointing",
      "thinking",
      "surprised",
      "proud",
      "waving",
      "sneaking"
    ];

    guide.classList.remove(
      ...actions.map(name => `guide-${name}`)
    );

    void guide.offsetWidth;
    guide.classList.add(`guide-${action}`);
  }

  function blinkOriginal() {
    if (!bobEyes || !cutscene || cutscene.hidden) return;

    bobEyes.classList.add("blink");

    setTimeout(() => {
      bobEyes.classList.remove("blink");
    }, 150);
  }

  function startBlinking() {
    stopBlinking();

    blinkTimer = setInterval(() => {
      blinkOriginal();

      if (guide && !guide.classList.contains("guide-hidden")) {
        guide.classList.add("guide-blink");

        setTimeout(() => {
          guide?.classList.remove("guide-blink");
        }, 150);
      }
    }, 2800 + Math.random() * 2200);
  }

  function stopBlinking() {
    if (blinkTimer) {
      clearInterval(blinkTimer);
      blinkTimer = null;
    }
  }

  /* =========================================
     TYPEWRITER
  ========================================= */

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

  function completeTyping(element) {
    if (!typing || !element) return;

    stopTyping();
    element.textContent = activeDialogue;
  }

  /* =========================================
     ORIGINAL INTRO CUTSCENE
  ========================================= */

  function updateIntroProgress() {
    if (progress) {
      progress.textContent =
        `INTRODUCTION · ${currentScene + 1} / ${INTRO_SCENES.length}`;
    }
  }

  function showIntroScene(index) {
    if (index < 0 || index >= INTRO_SCENES.length) return;

    currentScene = index;

    const scene = INTRO_SCENES[index];

    updateIntroProgress();
    characterAction(scene.action);
    typeText(dialogue, scene.text);

    if (nextButton) {
      nextButton.textContent =
        index === INTRO_SCENES.length - 1
          ? "Enter classroom →"
          : "Continue →";
    }
  }

  function nextIntroScene() {
    if (typing) {
      completeTyping(dialogue);
      return;
    }

    if (currentScene < INTRO_SCENES.length - 1) {
      showIntroScene(currentScene + 1);
    } else {
      finishIntro();
    }
  }

  function finishIntro() {
    stopTyping();

    safeSet(INTRO_KEY, "true");

    if (cutscene) {
      cutscene.classList.add("leaving");
    }

    setTimeout(() => {
      if (cutscene) cutscene.hidden = true;
      if (workspace) workspace.hidden = false;

      switchTab("tutor");

      if (!hasSeenTutorial()) {
        startTutorial();
      } else {
        showGuide();
        guideAction("waving");
        sayAsBob("Ah! You're back! Ready to make some mathematical mischief?");
      }
    }, 500);
  }

  function skipIntro() {
    stopTyping();
    finishIntro();
  }

  function replayIntro() {
    stopTyping();
    stopBlinking();
    endTutorial(false);
    hideGuide();

    if (workspace) workspace.hidden = true;
    if (cutscene) {
      cutscene.hidden = false;
      cutscene.classList.remove("leaving", "entering");
      void cutscene.offsetWidth;
      cutscene.classList.add("entering");
    }

    currentScene = 0;
    showIntroScene(0);
    startBlinking();

    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  nextButton?.addEventListener("click", nextIntroScene);
  skipButton?.addEventListener("click", skipIntro);
  replayButton?.addEventListener("click", replayIntro);

  dialogue?.addEventListener("click", () => {
    completeTyping(dialogue);
  });

  /* =========================================
     BOB'S WALKING CHARACTER
     A separate animated copy of the SVG
  ========================================= */

  function removeDuplicateIds(element) {
    if (element.removeAttribute) {
      element.removeAttribute("id");
    }

    element.querySelectorAll("[id]").forEach(child => {
      child.removeAttribute("id");
    });
  }

  function createGuide() {
    if (guide || !originalBob) return;

    guide = document.createElement("div");
    guide.id = "bobGuide";
    guide.className = "bob-guide guide-hidden";

    const characterHolder = document.createElement("div");
    characterHolder.className = "bob-guide-character";

    const clone = originalBob.cloneNode(true);
    clone.removeAttribute("id");
    removeDuplicateIds(clone);
    clone.classList.add("bob-guide-svg");

    characterHolder.appendChild(clone);
    guide.appendChild(characterHolder);
    document.body.appendChild(guide);

    guideBubble = document.createElement("section");
    guideBubble.id = "bobGuideBubble";
    guideBubble.className = "bob-guide-bubble";
    guideBubble.setAttribute("aria-live", "polite");

    const bubbleName = document.createElement("strong");
    bubbleName.className = "guide-bubble-name";
    bubbleName.textContent = "PROFESSOR BOB";

    const bubbleText = document.createElement("p");
    bubbleText.className = "guide-bubble-text";

    const controls = document.createElement("div");
    controls.className = "guide-bubble-controls";

    const skip = document.createElement("button");
    skip.type = "button";
    skip.className = "guide-skip";
    skip.textContent = "Skip tutorial";

    const next = document.createElement("button");
    next.type = "button";
    next.className = "guide-next";
    next.textContent = "Continue →";

    controls.append(skip, next);
    guideBubble.append(bubbleName, bubbleText, controls);
    document.body.appendChild(guideBubble);

    skip.addEventListener("click", () => {
      completeTutorial();
    });

    next.addEventListener("click", () => {
      nextTutorialStep();
    });

    guide.addEventListener("click", () => {
      if (!tutorialActive) {
        fourthWallMoment();
      }
    });
  }

  function showGuide() {
    createGuide();

    if (!guide) return;

    guide.classList.remove("guide-hidden");
    guide.classList.add("guide-visible");
  }

  function hideGuide() {
    guide?.classList.add("guide-hidden");
    guideBubble?.classList.remove("bubble-visible");
  }

  function sayAsBob(text, options = {}) {
    createGuide();
    showGuide();

    const bubbleText = $(".guide-bubble-text", guideBubble);
    const next = $(".guide-next", guideBubble);
    const skip = $(".guide-skip", guideBubble);

    if (!bubbleText) return;

    guideBubble.classList.add("bubble-visible");
    guideBubble.classList.toggle("bubble-tutorial", Boolean(options.tutorial));

    typeText(bubbleText, text, options.speed || 22);

    if (next) next.hidden = !options.tutorial;
    if (skip) skip.hidden = !options.tutorial;

    guideAction(options.action || "talking");
    positionBubble();
  }

  function positionBubble() {
    if (!guide || !guideBubble) return;

    const characterRect = guide.getBoundingClientRect();

    const bubbleWidth = Math.min(360, window.innerWidth - 32);
    const left = Math.max(
      16,
      Math.min(
        window.innerWidth - bubbleWidth - 16,
        characterRect.left + characterRect.width / 2 - bubbleWidth / 2
      )
    );

    guideBubble.style.width = `${bubbleWidth}px`;
    guideBubble.style.left = `${left}px`;

    const top = Math.max(
      12,
      characterRect.top - guideBubble.offsetHeight - 16
    );

    guideBubble.style.top = `${top}px`;
  }

  function walkTo(target, options = {}) {
    return new Promise(resolve => {
      showGuide();

      const duration = options.duration || 1100;
      let destination = options.side === "left"
        ? 24
        : window.innerWidth - 190;

      if (target) {
        const rect = typeof target === "string"
          ? $(target)?.getBoundingClientRect()
          : target.getBoundingClientRect();

        if (rect) {
          destination = rect.left + rect.width / 2 - 75;

          if (options.side === "left") {
            destination = rect.left - 145;
          }

          if (options.side === "right") {
            destination = rect.right + 10;
          }
        }
      }

      destination = Math.max(
        8,
        Math.min(window.innerWidth - 155, destination)
      );

      guideAction("walking");
      guide.style.transition =
        `left ${duration}ms cubic-bezier(.2,.75,.2,1), bottom 500ms ease`;

      guide.style.left = `${destination}px`;

      setTimeout(() => {
        guideAction(options.action || "idle");
        positionBubble();
        resolve();
      }, duration);
    });
  }

  function pointAt(target) {
    if (!target || !guide) return;

    guideAction("pointing");

    const element = typeof target === "string" ? $(target) : target;

    if (element) {
      element.classList.add("bob-guide-highlight");

      setTimeout(() => {
        element.classList.remove("bob-guide-highlight");
      }, 2600);
    }
  }

  /* =========================================
     FOURTH-WALL MOMENTS
  ========================================= */

  const fourthWallLines = [
    "Psst. Yes, you. Behind the screen. I can see your cursor moving about.",
    "Do you realise how strange it is teaching mathematics to someone through a rectangle? Remarkable technology.",
    "I was going to use a chalkboard, but apparently we're using pixels today. Progress!",
    "A little secret: I rehearse these explanations when nobody is watching. Don't tell the students.",
    "You're still there, aren't you? Excellent. I was beginning to think I was talking to the wallpaper."
  ];

  let fourthWallIndex = 0;

  function fourthWallMoment() {
    const line = fourthWallLines[fourthWallIndex % fourthWallLines.length];
    fourthWallIndex++;

    guideAction("surprised");
    sayAsBob(line, { action: "talking" });
  }

  let lastMouseMove = 0;

  document.addEventListener("mousemove", event => {
    const now = Date.now();

    if (!guide || tutorialActive || now - lastMouseMove < 120) return;

    lastMouseMove = now;

    const rect = guide.getBoundingClientRect();
    const center = rect.left + rect.width / 2;

    guide.classList.toggle("guide-looking-left", event.clientX < center);
    guide.classList.toggle("guide-looking-right", event.clientX >= center);
  });

  /* =========================================
     INTERACTIVE TUTORIAL
  ========================================= */

  const tutorialSteps = [
    {
      text: "Right! Before we begin, allow me to show you around. And please, do keep up. I walk rather quickly.",
      target: null,
      action: "welcome",
      side: "left"
    },
    {
      text: "This is our classroom. You can ask me questions here. Anything mathematical that's confusing you, type it into that box!",
      target: "#bobInput",
      action: "point",
      side: "right",
      tab: "tutor"
    },
    {
      text: "Splendid! You can also explore lessons. Algebra, geometry, fractions and even calculus. A whole universe of numbers!",
      target: ".lesson-card",
      action: "teach",
      side: "left",
      tab: "lessons"
    },
    {
      text: "And here is the practice area. This is where you test your knowledge. Don't worry about mistakes. I make them too. Occasionally.",
      target: "#startPractice",
      action: "thinking",
      side: "right",
      tab: "practice"
    },
    {
      text: "One more thing! Our graphing laboratory is just a click away. You can explore equations and see mathematics come to life.",
      target: 'a[href="/graph.html"]',
      action: "proud",
      side: "left",
      tab: "tutor"
    },
    {
      text: "And that concludes my grand tour! The classroom is yours. Ask questions, explore lessons, practise, and remember: I am always around. Yes, even when you think I'm not watching.",
      target: null,
      action: "excited",
      side: "right",
      final: true
    }
  ];

  async function startTutorial() {
    if (tutorialActive) return;

    createGuide();
    showGuide();

    tutorialActive = true;
    tutorialCompleted = false;
    tutorialIndex = 0;

    document.body.classList.add("bob-tutorial-active");

    const bubbleText = $(".guide-bubble-text", guideBubble);
    if (bubbleText) bubbleText.textContent = "";

    await walkTo(null, { side: "left", duration: 700 });
    showTutorialStep(0);
  }

  async function showTutorialStep(index) {
    if (!tutorialActive) return;

    if (index >= tutorialSteps.length) {
      completeTutorial();
      return;
    }

    tutorialIndex = index;

    const step = tutorialSteps[index];

    if (step.tab) {
      switchTab(step.tab);
    }

    const target = step.target ? $(step.target) : null;

    if (target) {
      target.scrollIntoView({
        behavior: "smooth",
        block: "center",
        inline: "nearest"
      });
    }

    await walkTo(target, {
      side: step.side,
      action: step.action,
      duration: 900
    });

    if (!tutorialActive) return;

    if (target) pointAt(target);

    sayAsBob(step.text, {
      tutorial: true,
      action: step.action
    });

    const next = $(".guide-next", guideBubble);

    if (next) {
      next.textContent = step.final ? "Enter classroom →" : "Continue →";
    }
  }

  function nextTutorialStep() {
    if (!tutorialActive) return;

    const bubbleText = $(".guide-bubble-text", guideBubble);

    if (typing) {
      completeTyping(bubbleText);
      return;
    }

    showTutorialStep(tutorialIndex + 1);
  }

  function completeTutorial() {
    if (!tutorialActive) return;

    tutorialActive = false;
    tutorialCompleted = true;

    safeSet(TUTORIAL_KEY, "true");

    document.body.classList.remove("bob-tutorial-active");

    const highlighted = $$(".bob-guide-highlight");
    highlighted.forEach(element => {
      element.classList.remove("bob-guide-highlight");
    });

    sayAsBob(
      "Excellent! Now, go on. Explore! I shall be right here. Probably judging your algebra. Only joking!",
      { action: "proud" }
    );

    const next = $(".guide-next", guideBubble);
    const skip = $(".guide-skip", guideBubble);

    if (next) {
      next.hidden = false;
      next.textContent = "Let's go!";
      next.onclick = () => {
        guideBubble.classList.remove("bubble-visible");
        guideAction("waving");
      };
    }

    if (skip) skip.hidden = true;
  }

  function endTutorial(markComplete = false) {
    tutorialActive = false;

    document.body.classList.remove("bob-tutorial-active");

    $$(".bob-guide-highlight").forEach(element => {
      element.classList.remove("bob-guide-highlight");
    });

    if (markComplete) {
      safeSet(TUTORIAL_KEY, "true");
    }
  }

  function addReplayTutorialButton() {
    const topbar = $(".bob-topbar");

    if (!topbar || $("#replayBobTutorial")) return;

    const button = document.createElement("button");
    button.id = "replayBobTutorial";
    button.type = "button";
    button.className = "bob-replay-tutorial";
    button.textContent = "Replay tutorial";

    button.addEventListener("click", () => {
      endTutorial(false);
      startTutorial();
    });

    topbar.appendChild(button);
  }

  /* =========================================
     INTRO INITIALIZATION
  ========================================= */

  function initializeIntro() {
    createGuide();
    addReplayTutorialButton();

    if (hasSeenIntro()) {
      if (cutscene) cutscene.hidden = true;
      if (workspace) workspace.hidden = false;

      switchTab("tutor");

      if (!hasSeenTutorial()) {
        startTutorial();
      } else {
        showGuide();
        sayAsBob(
          "Ah! A familiar face. Welcome back to my classroom!"
        );
      }
    } else {
      if (cutscene) {
        cutscene.hidden = false;
        cutscene.classList.add("entering");
      }

      if (workspace) workspace.hidden = true;

      setTimeout(() => {
        showIntroScene(0);
        startBlinking();
      }, 450);
    }
  }

  /* =========================================
     TAB NAVIGATION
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
      const tab = button.dataset.tab;

      switchTab(tab);

      if (!tutorialActive && Math.random() < 0.25) {
        const comments = [
          "Ah, exploring the classroom! Excellent choice.",
          "A new destination! I do enjoy a curious student.",
          "Very good. Onwards with our mathematical adventure!"
        ];

        sayAsBob(comments[Math.floor(Math.random() * comments.length)]);
      }
    });
  });

  /* =========================================
     CHAT MESSAGE RENDERING
  ========================================= */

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
    name.textContent = role === "user" ? "You" : "Professor Bob";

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
    const article = addMessage("assistant", "Professor Bob is thinking...");

    if (article) {
      article.classList.add("typing-message");
    }

    return article;
  }

  /* =========================================
     PROGRESS
  ========================================= */

  function loadStats() {
    const defaults = {
      lessonsCompleted: 0,
      questionsAnswered: 0
    };

    try {
      const saved = JSON.parse(safeGet(STATS_KEY));

      if (!saved || typeof saved !== "object") return defaults;

      return {
        lessonsCompleted: Math.max(0, Number(saved.lessonsCompleted) || 0),
        questionsAnswered: Math.max(0, Number(saved.questionsAnswered) || 0)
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

    if (lessons) lessons.textContent = stats.lessonsCompleted;
    if (questions) questions.textContent = stats.questionsAnswered;
  }

  function updateStats(type) {
    if (type === "question") stats.questionsAnswered++;
    if (type === "lesson") stats.lessonsCompleted++;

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
          "You are Professor Bob, a friendly, clever, slightly theatrical mathematics teacher. " +
          "Explain mathematical questions step by step, show the reasoning, and use clear examples. " +
          "Be patient and encouraging. Never shame the student for mistakes. " +
          "Use readable mathematical notation and explain what each step means. " +
          "The student's question is: " + question
      })
    });

    let data;

    try {
      data = await response.json();
    } catch {
      throw new Error("The classroom returned an unreadable response.");
    }

    if (!response.ok) {
      throw new Error(data.error || "Bob could not connect to the classroom.");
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

    guideAction("thinking");

    try {
      const answer = await askBob(question);

      typingMessage?.remove();
      addMessage("assistant", answer);

      updateStats("question");

      guideAction("proud");

      if (!tutorialActive) {
        sayAsBob("A question! My favourite kind of interruption. Keep them coming!");
      }
    } catch (error) {
      typingMessage?.remove();

      addMessage(
        "assistant",
        "Oh dear! I've lost my connection to the knowledge library. Please try again in a moment. " +
        error.message
      );

      guideAction("surprised");
    } finally {
      waitingForAnswer = false;

      if (sendButton) sendButton.disabled = false;
      input?.focus();
    }
  }

  form?.addEventListener("submit", event => {
    event.preventDefault();

    const question = input?.value.trim();

    if (question) submitQuestion(question);
  });

  input?.addEventListener("keydown", event => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      form?.requestSubmit();
    }
  });

  input?.addEventListener("input", () => {
    input.style.height = "auto";
    input.style.height = Math.min(input.scrollHeight, 130) + "px";
  });

  /* =========================================
     LESSONS
  ========================================= */

  const topicIntroductions = {
    Algebra:
      "Ah, algebra! The wonderful world where letters and numbers become friends. A variable represents a number we don't know yet. Let's explore how to find it!",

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

      addMessage(
        "assistant",
        topicIntroductions[topic] ||
        "A new topic! Excellent. Tell me what you'd like to learn."
      );

      updateStats("lesson");

      guideAction("excited");
      sayAsBob(
        `Splendid choice! ${topic || "This topic"} is a fine subject. Let's get learning!`
      );
    });
  });

  /* =========================================
     PRACTICE CHALLENGE
  ========================================= */

  const practiceButton = $("#startPractice");

  function handlePracticeAnswer(event) {
    if (event.key !== "Enter" || event.shiftKey || !practiceActive) return;

    const answer = input?.value.trim().toLowerCase();
    if (!answer) return;

    event.preventDefault();

    const normalized = answer.replace(/\s/g, "");
    const correct = ["4", "x=4", "x=4."].includes(normalized);

    addMessage("user", answer);
    input.value = "";

    if (correct) {
      practiceActive = false;
      practiceSolved = true;

      addMessage(
        "assistant",
        "Splendid! Correct! First subtract 4 from both sides, giving 2x = 8. Then divide both sides by 2, so x = 4. A fine piece of mathematics!"
      );

      updateStats("question");
      updateStats("lesson");

      guideAction("proud");
      sayAsBob("BRAVO! A correct answer! I knew you had it in you!");
    } else {
      addMessage(
        "assistant",
        "Not quite! No need to panic. First subtract 4 from both sides. That gives 2x = 8. Now divide both sides by 2. What do you get?"
      );

      guideAction("thinking");
      sayAsBob("Not quite! But we're getting somewhere. Think it through!");
    }
  }

  input?.addEventListener("keydown", handlePracticeAnswer);

  practiceButton?.addEventListener("click", () => {
    switchTab("tutor");

    practiceActive = true;
    practiceSolved = false;

    addMessage(
      "assistant",
      "Excellent! Your challenge is this: solve 2x + 4 = 12. What is x? Type your answer below. I'll check it!"
    );

    guideAction("excited");
    sayAsBob("A challenge! Finally, some excitement around here!");

    input?.focus();
  });

  /* =========================================
     SMALL CHARACTER REACTIONS
  ========================================= */

  document.addEventListener("click", event => {
    if (tutorialActive || !guide) return;

    const clickedButton = event.target.closest("button");

    if (!clickedButton) return;

    if (
      clickedButton.id === "replayBobTutorial" ||
      clickedButton.id === "replayIntro"
    ) return;

    if (Math.random() < 0.12) {
      guideAction("surprised");

      sayAsBob(
        "Ah! A decisive click. I do appreciate a student who takes action."
      );
    }
  });

  window.addEventListener("resize", positionBubble);
  window.addEventListener("scroll", positionBubble, true);

  /* =========================================
     START BOB
  ========================================= */

  renderStats();
  initializeIntro();

})();
