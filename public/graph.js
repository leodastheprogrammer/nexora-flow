
"use strict";

/* =========================================
   NEXORA GRAPH — GRAPHING ENGINE
   ========================================= */

const canvas = document.getElementById("graphCanvas");
const ctx = canvas.getContext("2d");

const expressionList = document.getElementById("expressionList");
const expressionCount = document.getElementById("expressionCount");
const zoomLevel = document.getElementById("zoomLevel");
const coordinates = document.getElementById("coordinates");
const toastElement = document.getElementById("toast");

const COLORS = [
  "#60a5fa",
  "#c084fc",
  "#4ade80",
  "#fb923c",
  "#f472b6",
  "#22d3ee",
  "#facc15",
  "#a3e635"
];

const STORAGE_KEY = "nexora_graph_projects_v1";

let expressions = [];
let nextExpressionId = 1;

let view = {
  centerX: 0,
  centerY: 0,
  scale: 60,
  minScale: 12,
  maxScale: 400
};

let settings = {
  showGrid: true,
  showAxes: true
};

let canvasWidth = 0;
let canvasHeight = 0;
let pixelRatio = 1;

let dragging = false;
let lastPointer = { x: 0, y: 0 };

let toastTimer = null;

/* =========================================
   SAFE MATHEMATICAL EXPRESSION PARSER
   ========================================= */

const FUNCTIONS = {
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  asin: Math.asin,
  acos: Math.acos,
  atan: Math.atan,
  sqrt: Math.sqrt,
  abs: Math.abs,
  log: Math.log10,
  ln: Math.log,
  exp: Math.exp,
  floor: Math.floor,
  ceil: Math.ceil,
  round: Math.round,
  sign: Math.sign
};

function tokenize(input) {
  const tokens = [];
  let position = 0;

  while (position < input.length) {
    const remaining = input.slice(position);

    if (/^\s+/.test(remaining)) {
      position += remaining.match(/^\s+/)[0].length;
      continue;
    }

    const number = remaining.match(/^(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/i);

    if (number) {
      tokens.push({
        type: "number",
        value: Number(number[0])
      });

      position += number[0].length;
      continue;
    }

    const identifier = remaining.match(/^[a-zA-Z]+/);

    if (identifier) {
      tokens.push({
        type: "identifier",
        value: identifier[0].toLowerCase()
      });

      position += identifier[0].length;
      continue;
    }

    const character = input[position];

    if ("+-*/^()".includes(character)) {
      tokens.push({
        type: "operator",
        value: character
      });

      position++;
      continue;
    }

    throw new Error("Unexpected character: " + character);
  }

  tokens.push({
    type: "eof",
    value: ""
  });

  return tokens;
}

function parseExpression(input) {
  const tokens = tokenize(input);
  let position = 0;

  function current() {
    return tokens[position];
  }

  function consume(value) {
    if (current().value !== value) {
      throw new Error("Expected " + value);
    }

    position++;
  }

  function parsePrimary() {
    const token = current();

    if (token.type === "number") {
      position++;
      return () => token.value;
    }

    if (token.type === "identifier") {
      position++;

      if (token.value === "x") {
        return x => x;
      }

      if (token.value === "pi") {
        return () => Math.PI;
      }

      if (token.value === "e") {
        return () => Math.E;
      }

      if (Object.prototype.hasOwnProperty.call(FUNCTIONS, token.value)) {
        const fn = FUNCTIONS[token.value];

        consume("(");

        const argument = parseAddSubtract();

        consume(")");

        return x => fn(argument(x));
      }

      throw new Error("Unknown function or variable: " + token.value);
    }

    if (token.value === "(") {
      position++;

      const inside = parseAddSubtract();

      consume(")");

      return inside;
    }

    throw new Error("Invalid expression");
  }

  function parseUnary() {
    if (current().value === "+") {
      position++;
      return parseUnary();
    }

    if (current().value === "-") {
      position++;
      const value = parseUnary();
      return x => -value(x);
    }

    return parsePrimary();
  }

  function parsePower() {
    const left = parseUnary();

    if (current().value === "^") {
      position++;

      const right = parsePower();

      return x => Math.pow(left(x), right(x));
    }

    return left;
  }

  function parseMultiplyDivide() {
    let left = parsePower();

    while (
      current().value === "*" ||
      current().value === "/"
    ) {
      const operator = current().value;
      position++;

      const right = parsePower();
      const previous = left;

      if (operator === "*") {
        left = x => previous(x) * right(x);
      } else {
        left = x => previous(x) / right(x);
      }
    }

    return left;
  }

  function parseAddSubtract() {
    let left = parseMultiplyDivide();

    while (
      current().value === "+" ||
      current().value === "-"
    ) {
      const operator = current().value;
      position++;

      const right = parseMultiplyDivide();
      const previous = left;

      if (operator === "+") {
        left = x => previous(x) + right(x);
      } else {
        left = x => previous(x) - right(x);
      }
    }

    return left;
  }

  const result = parseAddSubtract();

  if (current().type !== "eof") {
    throw new Error("Unexpected expression ending");
  }

  return result;
}

/* =========================================
   CANVAS SIZE AND COORDINATES
   ========================================= */

function resizeCanvas() {
  const rect = canvas.getBoundingClientRect();

  if (!rect.width || !rect.height) return;

  pixelRatio = Math.min(window.devicePixelRatio || 1, 2);

  canvasWidth = rect.width;
  canvasHeight = rect.height;

  canvas.width = Math.round(canvasWidth * pixelRatio);
  canvas.height = Math.round(canvasHeight * pixelRatio);

  ctx.setTransform(
    pixelRatio,
    0,
    0,
    pixelRatio,
    0,
    0
  );

  renderGraph();
}

function worldToScreen(x, y) {
  return {
    x: canvasWidth / 2 + (x - view.centerX) * view.scale,
    y: canvasHeight / 2 - (y - view.centerY) * view.scale
  };
}

function screenToWorld(x, y) {
  return {
    x: (x - canvasWidth / 2) / view.scale + view.centerX,
    y: (canvasHeight / 2 - y) / view.scale + view.centerY
  };
}

/* =========================================
   GRID AND AXES
   ========================================= */

function getGridStep() {
  const target = 75 / view.scale;

  const power = Math.pow(10, Math.floor(Math.log10(target)));
  const fraction = target / power;

  if (fraction < 1.5) return power;
  if (fraction < 3.5) return 2 * power;
  if (fraction < 7.5) return 5 * power;

  return 10 * power;
}

function formatNumber(value) {
  if (Math.abs(value) < 0.000001) return "0";

  if (
    Math.abs(value) >= 100000 ||
    Math.abs(value) < 0.001
  ) {
    return value.toExponential(1);
  }

  return Number(value.toPrecision(4)).toString();
}

function drawGrid() {
  if (!settings.showGrid) return;

  const step = getGridStep();

  const left = screenToWorld(0, 0).x;
  const right = screenToWorld(canvasWidth, 0).x;
  const top = screenToWorld(0, 0).y;
  const bottom = screenToWorld(0, canvasHeight).y;

  ctx.save();

  ctx.lineWidth = 1;
  ctx.strokeStyle = "rgba(132, 157, 202, 0.10)";
  ctx.fillStyle = "rgba(169, 190, 225, 0.65)";

  ctx.font = "10px DM Sans";
  ctx.textBaseline = "top";

  const startX = Math.floor(left / step) * step;
  const endX = Math.ceil(right / step) * step;

  const startY = Math.floor(bottom / step) * step;
  const endY = Math.ceil(top / step) * step;

  for (let x = startX; x <= endX; x += step) {
    const screen = worldToScreen(x, 0).x;

    ctx.beginPath();
    ctx.moveTo(screen, 0);
    ctx.lineTo(screen, canvasHeight);
    ctx.stroke();

    if (
      settings.showAxes &&
      Math.abs(x) < step * 0.01
    ) continue;

    if (screen > 5 && screen < canvasWidth - 30) {
      ctx.fillText(formatNumber(x), screen + 4, 8);
    }
  }

  for (let y = startY; y <= endY; y += step) {
    const screen = worldToScreen(0, y).y;

    ctx.beginPath();
    ctx.moveTo(0, screen);
    ctx.lineTo(canvasWidth, screen);
    ctx.stroke();

    if (
      settings.showAxes &&
      Math.abs(y) < step * 0.01
    ) continue;

    if (screen > 5 && screen < canvasHeight - 15) {
      ctx.fillText(formatNumber(y), 7, screen + 4);
    }
  }

  ctx.restore();
}

function drawAxes() {
  if (!settings.showAxes) return;

  const origin = worldToScreen(0, 0);

  ctx.save();

  ctx.strokeStyle = "rgba(196, 215, 255, 0.65)";
  ctx.fillStyle = "rgba(196, 215, 255, 0.8)";
  ctx.lineWidth = 1.5;

  if (origin.x >= 0 && origin.x <= canvasWidth) {
    ctx.beginPath();
    ctx.moveTo(origin.x, 0);
    ctx.lineTo(origin.x, canvasHeight);
    ctx.stroke();
  }

  if (origin.y >= 0 && origin.y <= canvasHeight) {
    ctx.beginPath();
    ctx.moveTo(0, origin.y);
    ctx.lineTo(canvasWidth, origin.y);
    ctx.stroke();
  }

  ctx.font = "bold 11px DM Sans";

  if (origin.x >= 0 && origin.x <= canvasWidth) {
    ctx.fillText("y", origin.x + 8, 15);
  }

  if (origin.y >= 0 && origin.y <= canvasHeight) {
    ctx.fillText("x", canvasWidth - 15, origin.y - 9);
  }

  ctx.restore();
}

/* =========================================
   FUNCTION PLOTTING
   ========================================= */

function drawFunction(expression) {
  if (!expression.enabled || !expression.compiled) return;

  const fn = expression.compiled;

  ctx.save();

  ctx.beginPath();
  ctx.strokeStyle = expression.color;
  ctx.lineWidth = 2.5;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  ctx.shadowColor = expression.color;
  ctx.shadowBlur = 9;

  let previousY = null;
  let drawing = false;

  for (let screenX = 0; screenX <= canvasWidth; screenX += 1.5) {
    const worldX = screenToWorld(screenX, 0).x;

    let worldY;

    try {
      worldY = fn(worldX);
    } catch {
      previousY = null;
      drawing = false;
      continue;
    }

    if (!Number.isFinite(worldY)) {
      previousY = null;
      drawing = false;
      continue;
    }

    const screenY = worldToScreen(worldX, worldY).y;

    if (!Number.isFinite(screenY)) {
      previousY = null;
      drawing = false;
      continue;
    }

    if (Math.abs(screenY) > canvasHeight * 4) {
      previousY = null;
      drawing = false;
      continue;
    }

    if (
      previousY !== null &&
      Math.abs(screenY - previousY) > canvasHeight * 0.65
    ) {
      drawing = false;
    }

    if (!drawing) {
      ctx.moveTo(screenX, screenY);
      drawing = true;
    } else {
      ctx.lineTo(screenX, screenY);
    }

    previousY = screenY;
  }

  ctx.stroke();
  ctx.restore();
}

/* =========================================
   RENDER LOOP
   ========================================= */

function renderGraph() {
  if (!canvasWidth || !canvasHeight) return;

  ctx.clearRect(0, 0, canvasWidth, canvasHeight);

  drawGrid();
  drawAxes();

  expressions.forEach(drawFunction);
}

/* =========================================
   EXPRESSION MANAGEMENT
   ========================================= */

function createExpression(value = "", colorIndex = null) {
  const id = nextExpressionId++;

  const color = COLORS[
    colorIndex === null
      ? (id - 1) % COLORS.length
      : colorIndex % COLORS.length
  ];

  const expression = {
    id,
    value,
    color,
    enabled: true,
    compiled: null,
    error: ""
  };

  expressions.push(expression);

  if (value.trim()) {
    compileExpression(expression);
  }

  renderExpressionList();
  renderGraph();

  return expression;
}

function compileExpression(expression) {
  if (!expression.value.trim()) {
    expression.compiled = null;
    expression.error = "";
    return;
  }

  try {
    expression.compiled = parseExpression(expression.value);
    expression.error = "";
  } catch (error) {
    expression.compiled = null;
    expression.error = error.message;
  }
}

function renderExpressionList() {
  expressionList.innerHTML = "";

  expressionCount.textContent = expressions.length;

  expressions.forEach(expression => {
    const card = document.createElement("div");

    card.className =
      "expression-card" +
      (expression.error ? " invalid" : "");

    const top = document.createElement("div");
    top.className = "expression-card-top";

    const color = document.createElement("span");
    color.className = "expression-color";
    color.style.background = expression.color;
    color.style.color = expression.color;

    const input = document.createElement("input");
    input.className = "expression-input";
    input.type = "text";
    input.value = expression.value;
    input.placeholder = "Enter a function of x...";
    input.setAttribute("aria-label", "Mathematical expression");

    input.addEventListener("input", () => {
      expression.value = input.value;
      compileExpression(expression);

      card.classList.toggle(
        "invalid",
        Boolean(expression.error)
      );

      error.textContent = expression.error;

      renderGraph();
    });

    const toggle = document.createElement("button");
    toggle.className = "expression-delete";
    toggle.type = "button";
    toggle.textContent = expression.enabled ? "●" : "○";
    toggle.title = "Toggle expression visibility";
    toggle.style.color = expression.enabled
      ? expression.color
      : "#71809a";

    toggle.addEventListener("click", () => {
      expression.enabled = !expression.enabled;
      toggle.textContent = expression.enabled ? "●" : "○";
      toggle.style.color = expression.enabled
        ? expression.color
        : "#71809a";

      renderGraph();
    });

    const remove = document.createElement("button");
    remove.className = "expression-delete";
    remove.type = "button";
    remove.textContent = "×";
    remove.title = "Delete expression";

    remove.addEventListener("click", () => {
      expressions = expressions.filter(
        item => item.id !== expression.id
      );

      renderExpressionList();
      renderGraph();
    });

    top.append(color, input, toggle, remove);

    const error = document.createElement("p");
    error.className = "expression-error";
    error.textContent = expression.error;

    card.append(top, error);
    expressionList.appendChild(card);
  });
}

/* =========================================
   ZOOM AND VIEW CONTROLS
   ========================================= */

function updateZoomLabel() {
  zoomLevel.textContent =
    Math.round((view.scale / 60) * 100) + "%";
}

function zoomAt(factor, pointerX, pointerY) {
  const before = screenToWorld(pointerX, pointerY);

  view.scale = Math.max(
    view.minScale,
    Math.min(view.maxScale, view.scale * factor)
  );

  const after = screenToWorld(pointerX, pointerY);

  view.centerX += before.x - after.x;
  view.centerY += before.y - after.y;

  updateZoomLabel();
  renderGraph();
}

function resetView() {
  view.centerX = 0;
  view.centerY = 0;
  view.scale = 60;

  updateZoomLabel();
  renderGraph();
}

/* =========================================
   POINTER INTERACTIONS
   ========================================= */

canvas.addEventListener("pointerdown", event => {
  dragging = true;

  lastPointer = {
    x: event.clientX,
    y: event.clientY
  };

  canvas.setPointerCapture(event.pointerId);
  canvas.style.cursor = "grabbing";
});

canvas.addEventListener("pointermove", event => {
  const rect = canvas.getBoundingClientRect();

  const screenX = event.clientX - rect.left;
  const screenY = event.clientY - rect.top;

  const point = screenToWorld(screenX, screenY);

  coordinates.textContent =
    "x: " + point.x.toFixed(2) +
    "   y: " + point.y.toFixed(2);

  if (!dragging) return;

  const deltaX = event.clientX - lastPointer.x;
  const deltaY = event.clientY - lastPointer.y;

  view.centerX -= deltaX / view.scale;
  view.centerY += deltaY / view.scale;

  lastPointer = {
    x: event.clientX,
    y: event.clientY
  };

  renderGraph();
});

function stopDragging() {
  dragging = false;
  canvas.style.cursor = "crosshair";
}

canvas.addEventListener("pointerup", stopDragging);
canvas.addEventListener("pointercancel", stopDragging);
canvas.addEventListener("lostpointercapture", stopDragging);

canvas.addEventListener("wheel", event => {
  event.preventDefault();

  const rect = canvas.getBoundingClientRect();

  const x = event.clientX - rect.left;
  const y = event.clientY - rect.top;

  zoomAt(
    event.deltaY < 0 ? 1.12 : 0.89,
    x,
    y
  );
}, { passive: false });

/* =========================================
   BUTTONS AND EXAMPLES
   ========================================= */

document.getElementById("addExpression")
  .addEventListener("click", () => {
    const expression = createExpression();

    const inputs = expressionList.querySelectorAll(
      ".expression-input"
    );

    const lastInput = inputs[inputs.length - 1];

    if (lastInput) lastInput.focus();
  });

document.getElementById("zoomIn")
  .addEventListener("click", () => {
    zoomAt(1.25, canvasWidth / 2, canvasHeight / 2);
  });

document.getElementById("zoomOut")
  .addEventListener("click", () => {
    zoomAt(0.8, canvasWidth / 2, canvasHeight / 2);
  });

document.getElementById("resetGraph")
  .addEventListener("click", resetView);

document.getElementById("centerGraph")
  .addEventListener("click", resetView);

document.getElementById("toggleGrid")
  .addEventListener("click", event => {
    settings.showGrid = !settings.showGrid;

    event.currentTarget.classList.toggle(
      "active",
      settings.showGrid
    );

    renderGraph();
  });

document.getElementById("toggleAxes")
  .addEventListener("click", event => {
    settings.showAxes = !settings.showAxes;

    event.currentTarget.classList.toggle(
      "active",
      settings.showAxes
    );

    renderGraph();
  });

document.querySelectorAll(".example-button")
  .forEach(button => {
    button.addEventListener("click", () => {
      createExpression(button.dataset.equation);
      showToast("Expression added to your graph.");
    });
  });

document.getElementById("clearExpressions")
  .addEventListener("click", () => {
    expressions = [];
    renderExpressionList();
    renderGraph();
    showToast("All expressions cleared.");
  });

/* =========================================
   SAVE AND RESTORE
   ========================================= */

function saveGraph() {
  const project = {
    name: "Untitled graph",
    savedAt: new Date().toISOString(),

    view: {
      centerX: view.centerX,
      centerY: view.centerY,
      scale: view.scale
    },

    settings: {
      ...settings
    },

    expressions: expressions.map(expression => ({
      value: expression.value,
      color: expression.color,
      enabled: expression.enabled
    }))
  };

  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(project)
    );

    showToast("Graph saved in this browser.");
  } catch {
    showToast("Could not save graph. Browser storage may be full.");
  }
}

function loadGraph() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);

    if (!stored) return false;

    const project = JSON.parse(stored);

    if (!project || !Array.isArray(project.expressions)) {
      return false;
    }

    view = {
      ...view,
      ...(project.view || {})
    };

    settings = {
      ...settings,
      ...(project.settings || {})
    };

    expressions = [];
    nextExpressionId = 1;

    project.expressions.forEach(item => {
      const expression = createExpression(
        String(item.value || "")
      );

      expression.color = item.color || expression.color;
      expression.enabled = item.enabled !== false;

      compileExpression(expression);
    });

    renderExpressionList();

    document.getElementById("toggleGrid")
      .classList.toggle("active", settings.showGrid);

    document.getElementById("toggleAxes")
      .classList.toggle("active", settings.showAxes);

    updateZoomLabel();
    renderGraph();

    return true;
  } catch {
    return false;
  }
}

document.getElementById("saveGraph")
  .addEventListener("click", saveGraph);

/* =========================================
   NOTIFICATIONS
   ========================================= */

function showToast(message) {
  toastElement.textContent = message;
  toastElement.classList.add("show");

  clearTimeout(toastTimer);

  toastTimer = setTimeout(() => {
    toastElement.classList.remove("show");
  }, 2400);
}

/* =========================================
   INITIALIZATION
   ========================================= */

function initializeGraph() {
  resizeCanvas();

  const restored = loadGraph();

  if (!restored) {
    createExpression("x^2");
    createExpression("2*x+1");
  }

  updateZoomLabel();
  renderGraph();
}

if ("ResizeObserver" in window) {
  const observer = new ResizeObserver(resizeCanvas);
  observer.observe(canvas.parentElement);
} else {
  window.addEventListener("resize", resizeCanvas);
}

initializeGraph();

console.log("Nexora Graph engine initialized.");
