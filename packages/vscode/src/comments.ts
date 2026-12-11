import * as vscode from "vscode";

interface Braces {
  readonly opens: readonly number[];
  readonly closes: readonly number[];
  readonly unmatchedCloses: readonly number[];
}

function skipString(text: string, start: number): number {
  const quote = text[start];
  let index = start + 1;
  while (index < text.length) {
    if (text[index] === "\\") {
      index += 2;
      continue;
    }
    if (text[index] === quote) return index + 1;
    index += 1;
  }
  return text.length;
}

/** Structural braces outside strings and comments in one source line. */
function bracesInLine(text: string): Braces {
  const opens: number[] = [];
  const closes: number[] = [];
  const openStack: number[] = [];
  const unmatchedCloses: number[] = [];
  let index = 0;
  while (index < text.length) {
    const char = text[index];
    if (char === '"' || char === "'") {
      index = skipString(text, index);
      continue;
    }
    if (char === "/" && text[index + 1] === "*") {
      const close = text.indexOf("*/", index + 2);
      index = close < 0 ? text.length : close + 2;
      continue;
    }
    if (
      char === "/" &&
      text[index + 1] === "/" &&
      (index === 0 || /\s/.test(text[index - 1] ?? ""))
    ) {
      break;
    }
    if (char === "{") {
      opens.push(index);
      openStack.push(index);
    } else if (char === "}") {
      closes.push(index);
      if (openStack.pop() === undefined) unmatchedCloses.push(index);
    }
    index += 1;
  }
  return { opens, closes, unmatchedCloses };
}

function trailingClosingBraces(line: string): number | undefined {
  const braces = bracesInLine(line);
  const firstUnmatched = braces.unmatchedCloses[0];
  const lastUnmatched = braces.unmatchedCloses.at(-1);
  if (firstUnmatched === undefined || lastUnmatched === undefined) return undefined;
  if (!/^\s*(?:\/\*.*?\*\/\s*)?(?:\/\/.*)?$/.test(line.slice(lastUnmatched + 1))) {
    return undefined;
  }
  return firstUnmatched;
}

function lineIsCommented(line: string): boolean {
  const content = line.trimStart();
  return content.startsWith("//");
}

function uncommentLine(line: string): string {
  const indentLength = line.length - line.trimStart().length;
  const indent = line.slice(0, indentLength);
  const content = line.slice(indentLength + 2);
  return `${indent}${content.startsWith(" ") ? content.slice(1) : content}`;
}

function commentLine(line: string, eol: string, splitClosingBrace: boolean): string {
  const indentLength = line.length - line.trimStart().length;
  const indent = line.slice(0, indentLength);
  const closingBrace = splitClosingBrace ? trailingClosingBraces(line) : undefined;

  if (closingBrace !== undefined) {
    const declaration = line.slice(indentLength, closingBrace).trimEnd();
    const closers = line.slice(closingBrace);
    if (declaration.length === 0) return `${indent}//${eol}${line}`;
    return `${indent}// ${declaration}${eol}${indent}${closers}`;
  }

  const content = line.slice(indentLength);
  return `${indent}//${content.length === 0 ? "" : ` ${content}`}`;
}

/**
 * Toggle Xessa line comments. When a commented declaration shares a line with
 * a closing block brace, move the brace to its own line so `//` does not hide
 * the group or selector's closing delimiter from the compiler.
 */
export function toggleXessaComment(editor: vscode.TextEditor, edit: vscode.TextEditorEdit): void {
  const document = editor.document;
  if (document.languageId !== "xessa") return;
  const selection = editor.selection;
  const firstLine = selection.start.line;
  let lastLine = selection.end.line;
  if (!selection.isEmpty && selection.end.character === 0 && lastLine > firstLine) {
    lastLine -= 1;
  }

  const lines = Array.from(
    { length: lastLine - firstLine + 1 },
    (_, index) => document.lineAt(firstLine + index).text,
  );
  const uncomment = lines.length > 0 && lines.every(lineIsCommented);
  const selectedBraceCounts = lines.reduce(
    (counts, line) => {
      const braces = bracesInLine(line);
      counts.opens += braces.opens.length;
      counts.closes += braces.closes.length;
      return counts;
    },
    { opens: 0, closes: 0 },
  );
  const balancedSelection = selectedBraceCounts.opens === selectedBraceCounts.closes;
  const eol = document.eol === vscode.EndOfLine.CRLF ? "\r\n" : "\n";

  lines.forEach((line, index) => {
    const lineNumber = firstLine + index;
    const range = document.lineAt(lineNumber).range;
    const updated = uncomment
      ? uncommentLine(line)
      : lineIsCommented(line)
        ? line
        : commentLine(line, eol, !balancedSelection);
    if (updated !== line) edit.replace(range, updated);
  });
}
