
"use strict";

/* =========================================
   NEXORA GRAPH 2.0
   Advanced mathematical graph renderer
   ========================================= */

const canvas = document.getElementById("graphCanvas");
const ctx = canvas.getContext("2d");

const expressionList = document.getElementById("expressionList");
const expressionCount = document.getElementById("expressionCount");
const zoomLevel = document.getElementById("zoomLevel");
const coordinates = document.getElementById("coordinates");
const toastElement = document.getElementById("toast");

const COLORS = [
  "#60a5fa", "#c084fc", "#4ade80", "#fb923c",
  "#f472b6", "#22d3ee", "#facc15", "#a3e635"
];

const STORAGE_KEY = "nexora_graph_projects_v2";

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
   MATHEMATICAL PARSER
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
  sign: Math.sign,
  sinh: Math.sinh,
  cosh: Math.cosh,
  tanh: Math.tanh
};

const CONSTANTS = {
  pi: Math.PI,
  e: Math.E
};

function normalizeExpression(input) {
  return input
    .replace(/π/g, "pi")
    .replace(/×/g, "*")
    .replace(/÷/g, "/")
    .replace(/[−–]/g, "-")
    .replace(/≤/g, "<=")
    .replace(/≥/g, ">=")
    .replace(/≠/g, "!=")
    .replace(/√\s*\(/g, "sqrt(")
    .replace(/√\s*([a-zA-Z0-9.]+)/g, "sqrt($1)")
    .replace(/\*\*/g, "^")
    .replace(/\|([^|]+)\|/g, "abs($1)")
    .trim();
}

function tokenize(input) {
  const tokens = [];
  let i = 0;

  while (i < input.length) {
    const rest = input.slice(i);

    if (/^\s+/.test(rest)) {
      i += rest.match(/^\s+/)[0].length;
      continue;
    }

    const number = rest.match(
      /^(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/i
    );

    if (number) {
      tokens.push({
        type: "number",
        value: Number(number[0])
      });

      i += number[0].length;
      continue;
    }

    const identifier = rest.match(/^[a-zA-Z]+/);

    if (identifier) {
      tokens.push({
        type: "identifier",
        value: identifier[0].toLowerCase()
      });

      i += identifier[0].length;
      continue;
    }

    const two = input.slice(i, i + 2);

    if (["<=", ">=", "!=", "=="].includes(two)) {
      tokens.push({ type: "operator", value: two });
      i += 2;
      continue;
    }

    const char = input[i];

    if ("+-*/^()<>=".includes(char)) {
      tokens.push({ type: "operator", value: char });
      i++;
      continue;
    }

    throw new Error("Unsupported character: " + char);
  }

  // Insert multiplication for 2x, 3(x+1), (x+1)(x-1).
  const expanded = [];

  for (let j = 0; j < tokens.length; j++) {
    const current = tokens[j];
    const previous = expanded[expanded.length - 1];

    if (previous) {
      const previousEndsValue =
        previous.type === "number" ||
        previous.value === ")" ||
        (
          previous.type === "identifier" &&
          !Object.prototype.hasOwnProperty.call(
            FUNCTIONS,
            previous.value
          )
        );

      const currentStartsValue =
        current.type === "number" ||
        current.value === "(" ||
        (
          current.type === "identifier" &&
          !Object.prototype.hasOwnProperty.call(
            FUNCTIONS,
            current.value
          )
        );

      const isFunctionCall =
        previous.type === "identifier" &&
        Object.prototype.hasOwnProperty.call(
          FUNCTIONS,
          previous.value
        ) &&
        current.value === "(";

      if (
        previousEndsValue &&
        currentStartsValue &&
        !isFunctionCall
      ) {
        expanded.push({
          type: "operator",
          value: "*"
        });
      }
    }

    expanded.push(current);
  }

  expanded.push({ type: "eof", value: "" });

  return expanded;
}

function parseExpression(input) {
  const tokens = tokenize(normalizeExpression(input));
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

      const name = token.value;

      if (name === "x") return x => x;
      if (name === "y") return (x, y) => y;

      if (Object.prototype.hasOwnProperty.call(CONSTANTS, name)) {
        return () => CONSTANTS[name];
      }

      if (Object.prototype.hasOwnProperty.call(FUNCTIONS, name)) {
        consume("(");

        const argument = parseAddSubtract();
        consume(")");

        return (x, y) => FUNCTIONS[name](argument(x, y));
      }

      throw new Error("Unknown function or variable: " + name);
    }

    if (token.value === "(") {
      position++;

      const expression = parseAddSubtract();
      consume(")");

      return expression;
    }

    throw new Error("Invalid mathematical expression");
  }

  function parsePower() {
    let left = parsePrimary();

    if (current().value === "^") {
      position++;

      const right = parseUnary();

      const previous = left;

      left = (x, y) =>
        Math.pow(previous(x, y), right(x, y));
    }

    return left;
  }

  function parseUnary() {
    if (current().value === "+") {
      position++;
      return parseUnary();
    }

    if (current().value === "-") {
      position++;
      const value = parseUnary();
      return (x, y) => -value(x, y);
    }

    return parsePower();
  }

  function parseMultiplyDivide() {
    let left = parseUnary();

    while (["*", "/"].includes(current().value)) {
      const operator = current().value;
      position++;

      const right = parseUnary();
      const previous = left;

      left = operator === "*"
        ? (x, y) => previous(x, y) * right(x, y)
        : (x, y) => previous(x, y) / right(x, y);
    }

    return left;
  }

  function parseAddSubtract() {
    let left = parseMultiplyDivide();

    while (["+", "-"].includes(current().value)) {
      const operator = current().value;
      position++;

      const right = parseMultiplyDivide();
      const previous = left;

      left = operator === "+"
        ? (x, y) => previous(x, y) + right(x, y)
        : (x, y) => previous(x, y) - right(x, y);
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
   RELATION PARSING
   ========================================= */

function splitRelation(input) {
  const operators = ["<=", ">=", "!=", "==", "=", "<", ">"];

  let depth = 0;

  for (let i = 0; i < input.length; i++) {
    if (input[i] === "(") depth++;
    if (input[i] === ")") depth--;

    if (depth !== 0) continue;

    for (const operator of operators) {
      if (input.startsWith(operator, i)) {
        return {
          left: input.slice(0, i).trim(),
          operator,
          right: input.slice(i + operator.length).trim()
        };
      }
    }
  }

  return {
    left: input,
    operator: null,
    right: null
  };
}

function compileExpression(expression) {
  const source = normalizeExpression(expression.value);

  if (!source) {
    expression.compiled = null;
    expression.error = "";
    expression.kind = "empty";
    return;
  }

  try {
    const relation = splitRelation(source);

    const left = parseExpression(relation.left);
    const right = relation.right
      ? parseExpression(relation.right)
      : null;

    if (relation.operator && !relation.right) {
      throw new Error("Missing right side of equation");
    }

    expression.compiled = {
      left,
      right,

      evaluate(x, y) {
        const a = left(x, y);

        if (!right) return a;

        return a - right(x, y);
      },

      evaluateFunction(x) {
        return left(x, 0);
      }
    };

    expression.operator = relation.operator;

    if (!relation.operator) {
      expression.kind = "function";
    } else if (
      ["<", ">", "<=", ">="].includes(relation.operator)
    ) {
      expression.kind = "inequality";
    } else if (
      relation.left === "y" &&
      !/\by\b/.test(relation.right)
    ) {
      expression.kind = "function";
    } else {
      expression.kind = "implicit";
    }

    expression.error = "";
  } catch (error) {
    expression.compiled = null;
    expression.error = error.message;
    expression.kind = "invalid";
  }
}

/* =========================================
   CANVAS COORDINATES
   ========================================= */

function resizeCanvas() {
  const rect = canvas.getBoundingClientRect();

  if (!rect.width || !rect.height) return;

  pixelRatio = Math.min(window.devicePixelRatio || 1, 2);

  canvasWidth = rect.width;
  canvasHeight = rect.height;

  canvas.width = Math.round(canvasWidth * pixelRatio);
  canvas.height = Math.round(canvasHeight * pixelRatio);

  ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);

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

  if (Math.abs(value) >= 100000 || Math.abs(value) < 0.001) {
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
  ctx.strokeStyle = "rgba(132,157,202,0.10)";
  ctx.fillStyle = "rgba(169,190,225,0.65)";
  ctx.font = "10px DM Sans";
  ctx.textBaseline = "top";

  for (
    let x = Math.floor(left / step) * step;
    x <= right;
    x += step
  ) {
    const sx = worldToScreen(x, 0).x;

    ctx.beginPath();
    ctx.moveTo(sx, 0);
    ctx.lineTo(sx, canvasHeight);
    ctx.stroke();

    if (Math.abs(x) > step * 0.01 && sx > 5 && sx < canvasWidth - 30) {
      ctx.fillText(formatNumber(x), sx + 4, 8);
    }
  }

  for (
    let y = Math.floor(bottom / step) * step;
    y <= top;
    y += step
  ) {
    const sy = worldToScreen(0, y).y;

    ctx.beginPath();
    ctx.moveTo(0, sy);
    ctx.lineTo(canvasWidth, sy);
    ctx.stroke();

    if (
      Math.abs(y) > step * 0.01 &&
      sy > 5 &&
      sy < canvasHeight - 15
    ) {
      ctx.fillText(formatNumber(y), 7, sy + 4);
    }
  }

  ctx.restore();
}

function drawAxes() {
  if (!settings.showAxes) return;

  const origin = worldToScreen(0, 0);

  ctx.save();

  ctx.strokeStyle = "rgba(196,215,255,0.65)";
  ctx.fillStyle = "rgba(196,215,255,0.8)";
  ctx.lineWidth = 1.5;

  if (origin.x >= 0 && origin.x <= canvasWidth) {
    ctx.beginPath();
    ctx.moveTo(origin.x, 0);
    ctx.lineTo(origin.x, canvasHeight);
    ctx.stroke();

    ctx.fillText("y", origin.x + 8, 15);
  }

  if (origin.y >= 0 && origin.y <= canvasHeight) {
    ctx.beginPath();
    ctx.moveTo(0, origin.y);
    ctx.lineTo(canvasWidth, origin.y);
    ctx.stroke();

    ctx.fillText("x", canvasWidth - 15, origin.y - 9);
  }

  ctx.restore();
}

/* =========================================
   EXPLICIT FUNCTION RENDERER
   ========================================= */

function drawFunction(expression) {
  if (!expression.enabled || !expression.compiled) return;

  const fn = expression.compiled;
  const explicit = expression.kind === "function";

  ctx.save();

  ctx.beginPath();
  ctx.strokeStyle = expression.color;
  ctx.lineWidth = 2.5;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.shadowColor = expression.color;
  ctx.shadowBlur = 7;

  let drawing = false;
  let previousY = null;

  for (let sx = 0; sx <= canvasWidth; sx += 1) {
    const world = screenToWorld(sx, 0);
    const x = world.x;

    let y;

    try {
      if (explicit && expression.operator === "=") {
        y = fn.evaluate(x, 0);
      } else if (explicit) {
        y = fn.evaluateFunction(x);
      } else {
        y = fn.evaluate(x, 0);
      }
    } catch {
      drawing = false;
      previousY = null;
      continue;
    }

    if (!Number.isFinite(y)) {
      drawing = false;
      previousY = null;
      continue;
    }

    const sy = worldToScreen(x, y).y;

    if (!Number.isFinite(sy) || Math.abs(sy) > canvasHeight * 4) {
      drawing = false;
      previousY = null;
      continue;
    }

    if (previousY !== null && Math.abs(sy - previousY) > canvasHeight * 0.6) {
      drawing = false;
    }

    if (!drawing) {
      ctx.moveTo(sx, sy);
      drawing = true;
    } else {
      ctx.lineTo(sx, sy);
    }

    previousY = sy;
  }

  ctx.stroke();
  ctx.restore();
}

/* =========================================
   IMPLICIT EQUATION RENDERER
   ========================================= */

// Marching squares: finds approximate zero-contours
// of F(x,y) = 0.

function interpolatePoint(a, b, va, vb) {
  const denominator = va - vb;

  const t = Math.abs(denominator) < 1e-12
    ? 0.5
    : va / denominator;

  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t
  };
}

function drawImplicit(expression) {
  if (!expression.enabled || !expression.compiled) return;

  const fn = expression.compiled;
  const cellSize = 5;

  const columns = Math.ceil(canvasWidth / cellSize);
  const rows = Math.ceil(canvasHeight / cellSize);

  const left = screenToWorld(0, 0).x;
  const top = screenToWorld(0, 0).y;

  const dx = cellSize / view.scale;
  const dy = cellSize / view.scale;

  const values = new Float64Array((columns + 1) * (rows + 1));

  for (let row = 0; row <= rows; row++) {
    for (let col = 0; col <= columns; col++) {
      const x = left + col * dx;
      const y = top - row * dy;

      let value;

      try {
        value = fn.evaluate(x, y);
      } catch {
        value = NaN;
      }

      values[row * (columns + 1) + col] =
        Number.isFinite(value) ? value : NaN;
    }
  }

  ctx.save();

  ctx.strokeStyle = expression.color;
  ctx.lineWidth = 2.4;
  ctx.shadowColor = expression.color;
  ctx.shadowBlur = 6;

  ctx.beginPath();

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < columns; col++) {
      const index = row * (columns + 1) + col;

      const a = values[index];
      const b = values[index + 1];
      const c = values[index + columns + 2];
      const d = values[index + columns + 1];

      if (![a, b, c, d].every(Number.isFinite)) continue;

      const x = col * cellSize;
      const y = row * cellSize;

      const corners = [
        { x, y },
        { x: x + cellSize, y },
        { x: x + cellSize, y: y + cellSize },
        { x, y: y + cellSize }
      ];

      const vals = [a, b, c, d];
      const intersections = [];

      for (let edge = 0; edge < 4; edge++) {
        const next = (edge + 1) % 4;

        if (
          (vals[edge] < 0 && vals[next] >= 0) ||
          (vals[edge] >= 0 && vals[next] < 0)
        ) {
          intersections.push(
            interpolatePoint(
              corners[edge],
              corners[next],
              vals[edge],
              vals[next]
            )
          );
        }
      }

      if (intersections.length === 2) {
        ctx.moveTo(intersections[0].x, intersections[0].y);
        ctx.lineTo(intersections[1].x, intersections[1].y);
      } else if (intersections.length === 4) {
        ctx.moveTo(intersections[0].x, intersections[0].y);
        ctx.lineTo(intersections[1].x, intersections[1].y);

        ctx.moveTo(intersections[2].x, intersections[2].y);
        ctx.lineTo(intersections[3].x, intersections[3].y);
      }
    }
  }

  ctx.stroke();
  ctx.restore();
}

/* =========================================
   INEQUALITY SHADING
   ========================================= */

function drawInequality(expression) {
  if (!expression.enabled || !expression.compiled) return;

  const fn = expression.compiled;
  const operator = expression.operator;

  const step = 6;
  const columns = Math.ceil(canvasWidth / step);
  const rows = Math.ceil(canvasHeight / step);

  const data = ctx.createImageData(canvasWidth, canvasHeight);

  const rgba = {
    r: parseInt(expression.color.slice(1, 3), 16),
    g: parseInt(expression.color.slice(3, 5), 16),
    b: parseInt(expression.color.slice(5, 7), 16)
  };

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < columns; col++) {
      const sx = col * step + step / 2;
      const sy = row * step + step / 2;

      const point = screenToWorld(sx, sy);

      let value;

      try {
        value = fn.evaluate(point.x, point.y);
      } catch {
        continue;
      }

      if (!Number.isFinite(value)) continue;

      const inside =
        operator === "<" ? value < 0 :
        operator === "<=" ? value <= 0 :
        operator === ">" ? value > 0 :
        operator === ">=" ? value >= 0 :
        false;

      if (!inside) continue;

      for (let py = row * step; py < Math.min((row + 1) * step, canvasHeight); py++) {
        for (let px = col * step; px < Math.min((col + 1) * step, canvasWidth); px++) {
          const index = (py * canvasWidth + px) * 4;

          data.data[index] = rgba.r;
          data.data[index + 1] = rgba.g;
          data.data[index + 2] = rgba.b;
          data.data[index + 3] = 45;
        }
      }
    }
  }

  ctx.putImageData(data, 0, 0);

  // Draw the boundary of the inequality.
  drawImplicit(expression);
}

/* =========================================
   EXPRESSION RENDER DISPATCH
   ========================================= */

function renderExpression(expression) {
  if (!expression.enabled || !expression.compiled) return;

  if (expression.kind === "inequality") {
    drawInequality(expression);
  } else if (expression.kind === "implicit") {
    drawImplicit(expression);
  } else {
    drawFunction(expression);
  }
}

function renderGraph() {
  if (!canvasWidth || !canvasHeight) return;

  ctx.clearRect(0, 0, canvasWidth, canvasHeight);

  drawGrid();
  drawAxes();

  // Shade first so equations and curves stay visible.
  expressions
    .filter(item => item.kind === "inequality")
    .forEach(drawInequality);

  expressions
    .filter(item => item.kind !== "inequality")
    .forEach(renderExpression);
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
    error: "",
    kind: "empty",
    operator: null
  };

  expressions.push(expression);

  compileExpression(expression);
  renderExpressionList();
  renderGraph();

  return expression;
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
    input.placeholder = "e.g. x^2 + y^2 = 25";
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
    toggle.title = "Toggle visibility";
    toggle.style.color = expression.color;

    toggle.addEventListener("click", () => {
      expression.enabled = !expression.enabled;
      toggle.textContent = expression.enabled ? "●" : "○";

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
   VIEW CONTROLS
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

  const sx = event.clientX - rect.left;
  const sy = event.clientY - rect.top;

  const point = screenToWorld(sx, sy);

  coordinates.textContent =
    "x: " + point.x.toFixed(2) +
    "   y: " + point.y.toFixed(2);

  if (!dragging) return;

  const dx = event.clientX - lastPointer.x;
  const dy = event.clientY - lastPointer.y;

  view.centerX -= dx / view.scale;
  view.centerY += dy / view.scale;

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

  zoomAt(
    event.deltaY < 0 ? 1.12 : 0.89,
    event.clientX - rect.left,
    event.clientY - rect.top
  );
}, { passive: false });

/* =========================================
   BUTTONS AND EXAMPLES
   ========================================= */

function bindButton(id, callback) {
  const element = document.getElementById(id);

  if (element) {
    element.addEventListener("click", callback);
  }
}

bindButton("addExpression", () => {
  const expression = createExpression();

  const inputs = expressionList.querySelectorAll(
    ".expression-input"
  );

  inputs[inputs.length - 1]?.focus();
});

bindButton("zoomIn", () => {
  zoomAt(1.25, canvasWidth / 2, canvasHeight / 2);
});

bindButton("zoomOut", () => {
  zoomAt(0.8, canvasWidth / 2, canvasHeight / 2);
});

bindButton("resetGraph", resetView);
bindButton("centerGraph", resetView);

bindButton("toggleGrid", event => {
  settings.showGrid = !settings.showGrid;

  event.currentTarget.classList.toggle(
    "active",
    settings.showGrid
  );

  renderGraph();
});

bindButton("toggleAxes", event => {
  settings.showAxes = !settings.showAxes;

  event.currentTarget.classList.toggle(
    "active",
    settings.showAxes
  );

  renderGraph();
});

document.querySelectorAll(".example-button").forEach(button => {
  button.addEventListener("click", () => {
    createExpression(button.dataset.equation);
    showToast("Expression added to your graph.");
  });
});

bindButton("clearExpressions", () => {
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

    view: { ...view },
    settings: { ...settings },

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
    showToast("Could not save graph.");
  }
}

function loadGraph() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);

    if (!stored) return false;

    const project = JSON.parse(stored);

    if (!Array.isArray(project.expressions)) return false;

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
      const expression = {
        id: nextExpressionId++,
        value: String(item.value || ""),
        color: item.color || COLORS[0],
        enabled: item.enabled !== false,
        compiled: null,
        error: "",
        kind: "empty",
        operator: null
      };

      compileExpression(expression);
      expressions.push(expression);
    });

    renderExpressionList();

    document.getElementById("toggleGrid")
      ?.classList.toggle("active", settings.showGrid);

    document.getElementById("toggleAxes")
      ?.classList.toggle("active", settings.showAxes);

    updateZoomLabel();
    renderGraph();

    return true;
  } catch {
    return false;
  }
}

bindButton("saveGraph", saveGraph);

/* =========================================
   NOTIFICATIONS
   ========================================= */

function showToast(message) {
  if (!toastElement) return;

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

console.log("Nexora Graph 2.0 initialized.");
