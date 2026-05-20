import type { ParsedCommand } from "./types";

export function parseCommand(raw: string): ParsedCommand {
  return {
    raw,
    tokens: tokenize(raw.trim())
  };
}

export function tokenize(input: string): string[] {
  const tokens: string[] = [];
  let current = "";
  let quote: "'" | '"' | null = null;

  for (let index = 0; index < input.length; index += 1) {
    const char = input[index];
    const next = input[index + 1];

    if (char === "\\" && quote !== "'") {
      if (next) {
        current += next;
        index += 1;
      }
      continue;
    }

    if ((char === "'" || char === '"') && !quote) {
      quote = char;
      continue;
    }

    if (char === quote) {
      quote = null;
      continue;
    }

    if (!quote && /\s/.test(char)) {
      if (current) {
        tokens.push(current);
        current = "";
      }
      continue;
    }

    if (!quote && char === ">" && next === ">") {
      if (current) {
        tokens.push(current);
        current = "";
      }
      tokens.push(">>");
      index += 1;
      continue;
    }

    if (!quote && char === ">") {
      if (current) {
        tokens.push(current);
        current = "";
      }
      tokens.push(">");
      continue;
    }

    current += char;
  }

  if (current) {
    tokens.push(current);
  }

  return tokens;
}
