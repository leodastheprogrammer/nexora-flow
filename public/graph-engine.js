
"use strict";

/*
  NEXORA GRAPH 2.0
  Mathematical expression engine.

  Supports:
  - Explicit functions y = f(x)
  - Implicit equations F(x,y) = G(x,y)
  - Inequalities
  - Arithmetic and mathematical functions

  No eval() or Function() is used.
*/

const NexoraMath = (() => {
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

  const CONSTANTS = {
    pi: Math.PI,
    e: Math.E
  };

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

      const twoCharacter = input.slice(i, i + 2);

      if (["<=", ">=", "==", "!="].includes(twoCharacter)) {
        tokens.push({
          type: "operator",
          value: twoCharacter
        });

        i += 2;
        continue;
      }

      const character = input[i];

      if ("+-*/^()<>=".includes(character)) {
        tokens.push({
          type: "operator",
          value: character
        });

        i++;
        continue;
      }

      throw new Error("Unsupported character: " + character);
    }

    tokens.push({ type: "eof", value: "" });

    return tokens;
  }

  function parse(input) {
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

        const name = token.value;

        if (name === "x") return (x) => x;
        if (name === "y") return (x, y) => y;

        if (Object.prototype.hasOwnProperty.call(CONSTANTS, name)) {
          return () => CONSTANTS[name];
        }

        if (Object.prototype.hasOwnProperty.call(FUNCTIONS, name)) {
          const fn = FUNCTIONS[name];

          consume("(");
          const argument = parseAddSubtract();
          consume(")");

          return (x, y) => fn(argument(x, y));
        }

        throw new Error("Unknown variable or function: " + name);
      }

      if (token.value === "(") {
        position++;

        const expression = parseAddSubtract();

        consume(")");

        return expression;
      }

      throw new Error("Invalid mathematical expression");
    }

    function parseUnary() {
      if (current().value === "+") {
        position++;
        return parseUnary();
      }

      if (current().value === "-") {
        position++;
        const expression = parseUnary();

        return (x, y) => -expression(x, y);
      }

      return parsePrimary();
    }

    function parsePower() {
      const left = parseUnary();

      if (current().value === "^") {
        position++;

        const right = parsePower();

        return (x, y) => Math.pow(
          left(x, y),
          right(x, y)
        );
      }

      return left;
    }

    function parseMultiplyDivide() {
      let left = parsePower();

      while (["*", "/"].includes(current().value)) {
        const operator = current().value;
        position++;

        const right = parsePower();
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

  function normalize(input) {
    return input
      .replace(/π/g, "pi")
      .replace(/√\s*\(/g, "sqrt(")
      .replace(/√\s*([a-zA-Z0-9.]+)/g, "sqrt($1)")
      .replace(/×/g, "*")
      .replace(/÷/g, "/")
      .replace(/−/g, "-")
      .replace(/\*\*/g, "^")
      .replace(/\|([^|]+)\|/g, "abs($1)")
      .replace(/\s+/g, " ")
      .trim();
  }

  function splitRelation(input) {
    const operators = ["<=", ">=", "!=", "==", "=", "<", ">"];

    for (const operator of operators) {
      const index = input.indexOf(operator);

      if (index !== -1) {
        return {
          left: input.slice(0, index).trim(),
          operator,
          right: input.slice(index + operator.length).trim()
        };
      }
    }

    return {
      left: input,
      operator: null,
      right: null
    };
  }

  function compile(input) {
    const normalized = normalize(input);
    const relation = splitRelation(normalized);

    const left = parse(relation.left);
    const right = relation.right
      ? parse(relation.right)
      : null;

    return {
      source: input,
      normalized,
      relation: relation.operator,

      evaluate(x, y = 0) {
        const a = left(x, y);

        if (!right) return a;

        return a - right(x, y);
      },

      evaluateFunction(x) {
        return left(x, 0);
      }
    };
  }

  function classify(input) {
    const relation = splitRelation(normalize(input));

    if (!relation.operator) {
      return "function";
    }

    if (relation.operator === "<" ||
        relation.operator === ">" ||
        relation.operator === "<=" ||
        relation.operator === ">=") {
      return "inequality";
    }

    if (
      relation.left === "y" &&
      !relation.right.includes("y")
    ) {
      return "function";
    }

    return "implicit";
  }

  return {
    tokenize,
    parse,
    compile,
    normalize,
    classify,
    functions: FUNCTIONS
  };
})();

window.NexoraMath = NexoraMath;
