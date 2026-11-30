/**
 * Filesystem-backed suggestions for Xessa `@use` strings.
 *
 * These suggestions mirror the compiler's supported import sources: relative
 * files are handled by the pure intelligence layer, while this module adds
 * locally installed CSSX packages and targets from the nearest TypeScript path
 * mappings. It never evaluates package code or follows targets outside the
 * workspace.
 */

import { existsSync, readFileSync, readdirSync, realpathSync, statSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import type { CompletionSuggestion } from "./intelligence.js";
import { normalizePath } from "./paths.js";

interface TsconfigPaths {
  readonly baseUrl: string;
  readonly baseUrlFallback: boolean;
  readonly paths: Readonly<Record<string, readonly string[]>>;
}

interface PackageCandidate {
  readonly name: string;
  readonly root: string;
}

const MAX_SCAN_DEPTH = 16;
const MAX_SCANNED_FILES = 4000;

/** Existing installed packages and tsconfig aliases that match `typed`. */
export function useImportPathSuggestions(
  importer: string,
  typed: string,
  workspaceRoot: string,
): readonly CompletionSuggestion[] {
  const root = canonicalPath(workspaceRoot);
  if (root === undefined) return [];

  const suggestions = [
    ...tsconfigPathSuggestions(importer, typed, root),
    ...packagePathSuggestions(importer, typed, root),
  ];
  const unique = new Map<string, CompletionSuggestion>();
  for (const suggestion of suggestions) {
    if (!startsWith(suggestion.label, typed)) continue;
    if (!unique.has(suggestion.label)) unique.set(suggestion.label, suggestion);
  }
  return [...unique.values()].sort((left, right) => left.label.localeCompare(right.label));
}

function tsconfigPathSuggestions(
  importer: string,
  typed: string,
  workspaceRoot: string,
): CompletionSuggestion[] {
  const config = findTsconfigPaths(importer, workspaceRoot);
  if (config === undefined) return [];
  const currentFile = canonicalPath(importer);

  const suggestions: CompletionSuggestion[] = [];
  for (const [pattern, targets] of Object.entries(config.paths)) {
    const star = pattern.indexOf("*");
    if (star < 0) {
      if (!startsWith(pattern, typed)) continue;
      for (const target of targets) {
        const absolute = resolve(config.baseUrl, target);
        const cssx = absolute.endsWith(".cssx") ? absolute : `${absolute}.cssx`;
        if (!isWorkspaceFile(cssx, workspaceRoot)) continue;
        if (canonicalPath(cssx) === currentFile) continue;
        suggestions.push({
          label: pattern,
          kind: "import-path",
          detail: "tsconfig path alias",
          insertText: pattern,
        });
      }
      continue;
    }
    if (pattern.indexOf("*", star + 1) >= 0) continue;

    const aliasPrefix = pattern.slice(0, star);
    const aliasSuffix = pattern.slice(star + 1);
    if (!startsWith(typed, aliasPrefix)) continue;

    for (const target of targets) {
      const targetStar = target.indexOf("*");
      if (targetStar < 0 || target.indexOf("*", targetStar + 1) >= 0) continue;
      const targetPrefix = resolve(config.baseUrl, target.slice(0, targetStar));
      const targetSuffix = toPosix(target.slice(targetStar + 1));
      for (const file of listCssxFiles(targetPrefix, workspaceRoot)) {
        if (file === currentFile) continue;
        const targetRelative = toPosix(relative(targetPrefix, file));
        if (!targetRelative.endsWith(targetSuffix)) continue;
        const capture = targetSuffix
          ? targetRelative.slice(0, targetRelative.length - targetSuffix.length)
          : targetRelative;
        if (capture === "" || capture.startsWith("../")) continue;
        const alias = `${aliasPrefix}${capture}${aliasSuffix}`;
        if (!startsWith(alias, typed)) continue;
        suggestions.push({
          label: alias,
          kind: "import-path",
          detail: "tsconfig path alias",
          insertText: alias,
        });
      }
    }
  }

  if (config.baseUrlFallback) {
    for (const file of listCssxFiles(config.baseUrl, workspaceRoot)) {
      if (file === currentFile) continue;
      const specifier = toPosix(relative(config.baseUrl, file));
      if (specifier.startsWith("../") || !startsWith(specifier, typed)) continue;
      suggestions.push({
        label: specifier,
        kind: "import-path",
        detail: "tsconfig baseUrl file",
        insertText: specifier,
      });
    }
  }
  return suggestions;
}

function findTsconfigPaths(importer: string, workspaceRoot: string): TsconfigPaths | undefined {
  let directory = dirname(importer);
  while (isWithin(directory, workspaceRoot)) {
    const configPath = join(directory, "tsconfig.json");
    if (existsSync(configPath)) {
      const config = canonicalPath(configPath);
      if (config === undefined || !isWithin(config, workspaceRoot)) return undefined;
      return readTsconfigPaths(config, workspaceRoot, new Set());
    }
    if (directory === workspaceRoot) break;
    const parent = dirname(directory);
    if (parent === directory) break;
    directory = parent;
  }
  return undefined;
}

function readTsconfigPaths(
  file: string,
  workspaceRoot: string,
  active: Set<string>,
): TsconfigPaths | undefined {
  const canonical = canonicalPath(file);
  if (canonical === undefined || !isWithin(canonical, workspaceRoot) || active.has(canonical))
    return undefined;
  active.add(canonical);
  try {
    let object: Record<string, unknown>;
    try {
      const parsed: unknown = JSON.parse(stripJsonComments(readFileSync(canonical, "utf8")));
      if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) return undefined;
      object = parsed as Record<string, unknown>;
    } catch {
      return undefined;
    }

    const rawOptions = object.compilerOptions;
    const options =
      rawOptions !== null && typeof rawOptions === "object" && !Array.isArray(rawOptions)
        ? (rawOptions as Record<string, unknown>)
        : {};

    let inherited: TsconfigPaths | undefined;
    if (typeof object.extends === "string" && object.extends.startsWith(".")) {
      const parentBase = resolve(dirname(canonical), object.extends);
      let parent = parentBase;
      if (!parent.endsWith(".json")) {
        const fileCandidate = `${parentBase}.json`;
        const directoryCandidate = join(parentBase, "tsconfig.json");
        parent = existsSync(fileCandidate) ? fileCandidate : directoryCandidate;
      }
      inherited = readTsconfigPaths(parent, workspaceRoot, active);
    }

    const ownPaths: Record<string, readonly string[]> = {};
    if (
      options.paths !== null &&
      typeof options.paths === "object" &&
      !Array.isArray(options.paths)
    ) {
      for (const [key, value] of Object.entries(options.paths as Record<string, unknown>)) {
        if (Array.isArray(value)) {
          ownPaths[key] = value.filter((entry): entry is string => typeof entry === "string");
        }
      }
    }

    const paths = { ...(inherited?.paths ?? {}), ...ownPaths };
    let baseUrl = inherited?.baseUrl ?? dirname(canonical);
    let baseUrlFallback = inherited?.baseUrlFallback ?? false;
    if (typeof options.baseUrl === "string") {
      baseUrl = resolve(dirname(canonical), options.baseUrl);
      baseUrlFallback = true;
    } else if (Object.keys(ownPaths).length > 0 && inherited === undefined) {
      baseUrl = dirname(canonical);
    }

    return Object.keys(paths).length === 0 && !baseUrlFallback
      ? undefined
      : { baseUrl, baseUrlFallback, paths };
  } finally {
    active.delete(canonical);
  }
}

function packagePathSuggestions(
  importer: string,
  typed: string,
  workspaceRoot: string,
): CompletionSuggestion[] {
  const suggestions: CompletionSuggestion[] = [];
  for (const candidate of installedPackages(importer, workspaceRoot)) {
    for (const specifier of packageSpecifiers(candidate, workspaceRoot)) {
      if (!startsWith(specifier, typed)) continue;
      suggestions.push({
        label: specifier,
        kind: "import-path",
        detail: specifier === candidate.name ? "installed CSSX package" : "CSSX package subpath",
        insertText: specifier,
      });
    }
  }
  return suggestions;
}

function installedPackages(importer: string, workspaceRoot: string): PackageCandidate[] {
  const packages: PackageCandidate[] = [];
  const seen = new Set<string>();
  let directory = dirname(importer);
  while (isWithin(directory, workspaceRoot)) {
    const nodeModules = join(directory, "node_modules");
    for (const entry of listDirectories(nodeModules)) {
      if (entry.startsWith(".")) continue;
      if (entry.startsWith("@")) {
        for (const child of listDirectories(join(nodeModules, entry))) {
          const name = `${entry}/${child}`;
          if (seen.has(name)) continue;
          seen.add(name);
          const root = safePackageRoot(join(nodeModules, entry, child), workspaceRoot);
          if (root !== undefined) packages.push({ name, root });
        }
      } else {
        if (seen.has(entry)) continue;
        seen.add(entry);
        const root = safePackageRoot(join(nodeModules, entry), workspaceRoot);
        if (root !== undefined) packages.push({ name: entry, root });
      }
    }
    if (directory === workspaceRoot) break;
    const parent = dirname(directory);
    if (parent === directory) break;
    directory = parent;
  }
  return packages;
}

function packageSpecifiers(candidate: PackageCandidate, workspaceRoot: string): readonly string[] {
  let manifest: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(readFileSync(join(candidate.root, "package.json"), "utf8"));
    if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) return [];
    manifest = parsed as Record<string, unknown>;
  } catch {
    return [];
  }

  if (!Object.hasOwn(manifest, "exports")) {
    return listCssxFiles(candidate.root, workspaceRoot).map((file) => {
      const subpath = toPosix(relative(candidate.root, file));
      return `${candidate.name}/${subpath}`;
    });
  }

  const exports = manifest.exports;
  if (typeof exports === "string") {
    return isCssxExportTarget(candidate.root, exports, workspaceRoot) ? [candidate.name] : [];
  }
  if (exports === null || typeof exports !== "object" || Array.isArray(exports)) return [];

  const entries = exports as Record<string, unknown>;
  const subpathMap = Object.keys(entries).some((key) => key.startsWith("."));
  const specifiers: string[] = [];
  if (!subpathMap) {
    if (isCssxExportTarget(candidate.root, selectExportTarget(exports), workspaceRoot)) {
      specifiers.push(candidate.name);
    }
    return specifiers;
  }

  for (const [key, value] of Object.entries(entries)) {
    if (key !== "." && !key.startsWith("./")) continue;
    if (key.includes("*")) continue;
    if (!isCssxExportTarget(candidate.root, selectExportTarget(value), workspaceRoot)) continue;
    specifiers.push(key === "." ? candidate.name : `${candidate.name}/${key.slice(2)}`);
  }
  return specifiers;
}

function selectExportTarget(value: unknown): unknown {
  if (typeof value === "string") return value;
  if (value === null || typeof value !== "object" || Array.isArray(value)) return undefined;
  const conditions = value as Record<string, unknown>;
  return conditions.xessa ?? conditions.default;
}

function isCssxExportTarget(packageRoot: string, target: unknown, workspaceRoot: string): boolean {
  if (typeof target !== "string" || !target.startsWith("./") || !target.endsWith(".cssx"))
    return false;
  if (
    target.includes("\\") ||
    target
      .slice(2)
      .split("/")
      .some((part) => part === "" || part === "." || part === "..")
  )
    return false;
  return isWorkspaceFile(resolve(packageRoot, target.slice(2)), workspaceRoot, packageRoot);
}

function safePackageRoot(path: string, workspaceRoot: string): string | undefined {
  const canonical = canonicalPath(path);
  if (
    canonical === undefined ||
    !isWithin(canonical, workspaceRoot) ||
    !existsSync(join(canonical, "package.json"))
  )
    return undefined;
  return canonical;
}

function listCssxFiles(directory: string, workspaceRoot: string): string[] {
  const found: string[] = [];
  const visited = new Set<string>();
  let scanned = 0;
  const visit = (candidate: string, depth: number): void => {
    if (depth > MAX_SCAN_DEPTH || scanned >= MAX_SCANNED_FILES) return;
    const canonical = canonicalPath(candidate);
    if (canonical === undefined || !isWithin(canonical, workspaceRoot) || visited.has(canonical))
      return;
    visited.add(canonical);
    for (const entry of listEntries(canonical)) {
      scanned += 1;
      const child = join(canonical, entry.name);
      if (entry.directory) visit(child, depth + 1);
      else if (entry.name.endsWith(".cssx")) {
        const file = canonicalPath(child);
        if (file !== undefined && isWithin(file, workspaceRoot)) found.push(file);
      }
      if (scanned >= MAX_SCANNED_FILES) break;
    }
  };
  visit(directory, 0);
  return found.sort((left, right) => left.localeCompare(right));
}

function listDirectories(directory: string): string[] {
  return listEntries(directory)
    .filter((entry) => entry.directory)
    .map((entry) => entry.name)
    .sort((left, right) => left.localeCompare(right));
}

function listEntries(
  directory: string,
): Array<{ readonly name: string; readonly directory: boolean }> {
  try {
    return readdirSync(directory, { withFileTypes: true }).map((entry) => ({
      name: entry.name,
      directory:
        entry.isDirectory() || (entry.isSymbolicLink() && isDirectory(join(directory, entry.name))),
    }));
  } catch {
    return [];
  }
}

function isDirectory(path: string): boolean {
  try {
    return realpathSync(path) !== "" && readdirSync(path).length >= 0;
  } catch {
    return false;
  }
}

function isWorkspaceFile(path: string, workspaceRoot: string, packageRoot?: string): boolean {
  let isFile = false;
  try {
    isFile = statSync(path).isFile();
  } catch {
    return false;
  }
  const canonical = canonicalPath(path);
  return (
    canonical !== undefined &&
    isWithin(canonical, workspaceRoot) &&
    (packageRoot === undefined || isWithin(canonical, packageRoot)) &&
    isFile
  );
}

function canonicalPath(path: string): string | undefined {
  try {
    return normalizePath(realpathSync(path));
  } catch {
    return undefined;
  }
}

function isWithin(path: string, root: string): boolean {
  const candidate = normalizePath(path);
  const base = normalizePath(root).replace(/\/+$/, "");
  return candidate === base || candidate.startsWith(`${base}/`);
}

function startsWith(value: string, prefix: string): boolean {
  return value.toLowerCase().startsWith(prefix.toLowerCase());
}

function toPosix(path: string): string {
  return path.split(sep).join("/");
}

/** Strip JSONC comments and trailing commas without touching quoted strings. */
function stripJsonComments(source: string): string {
  let output = "";
  let quoted = false;
  let escaped = false;
  for (let index = 0; index < source.length; index += 1) {
    const character = source[index] ?? "";
    const next = source[index + 1] ?? "";
    if (quoted) {
      output += character;
      if (escaped) escaped = false;
      else if (character === "\\") escaped = true;
      else if (character === '"') quoted = false;
    } else if (character === '"') {
      quoted = true;
      output += character;
    } else if (character === "/" && next === "/") {
      while (index < source.length && source[index] !== "\n") index += 1;
      output += "\n";
    } else if (character === "/" && next === "*") {
      index += 2;
      while (index < source.length && !(source[index] === "*" && source[index + 1] === "/"))
        index += 1;
      index += 1;
    } else output += character;
  }

  let clean = "";
  quoted = false;
  escaped = false;
  for (let index = 0; index < output.length; index += 1) {
    const character = output[index] ?? "";
    if (quoted) {
      clean += character;
      if (escaped) escaped = false;
      else if (character === "\\") escaped = true;
      else if (character === '"') quoted = false;
    } else if (character === '"') {
      quoted = true;
      clean += character;
    } else if (character === ",") {
      let next = index + 1;
      while (/\s/.test(output[next] ?? "")) next += 1;
      if (output[next] !== "}" && output[next] !== "]") clean += character;
    } else clean += character;
  }
  return clean;
}
