export const ROOT_PATH = "/workspace";

export function normalizePath(path: string): string {
  const absolute = path.startsWith("/") ? path : `/${path}`;
  const parts: string[] = [];

  for (const part of absolute.split("/")) {
    if (!part || part === ".") {
      continue;
    }

    if (part === "..") {
      parts.pop();
      continue;
    }

    parts.push(part);
  }

  return `/${parts.join("/")}`;
}

export function resolvePath(currentPath: string, targetPath: string): string {
  if (!targetPath || targetPath === ".") {
    return normalizePath(currentPath);
  }

  if (targetPath.startsWith("/")) {
    return normalizePath(targetPath);
  }

  return normalizePath(`${currentPath}/${targetPath}`);
}

export function basename(path: string): string {
  const normalized = normalizePath(path);
  const parts = normalized.split("/").filter(Boolean);
  return parts[parts.length - 1] ?? "/";
}

export function dirname(path: string): string {
  const normalized = normalizePath(path);
  const parts = normalized.split("/").filter(Boolean);
  parts.pop();
  return parts.length === 0 ? "/" : `/${parts.join("/")}`;
}

export function relativeToRoot(path: string): string {
  const normalized = normalizePath(path);
  if (normalized === ROOT_PATH) {
    return "~";
  }

  if (normalized.startsWith(`${ROOT_PATH}/`)) {
    return `~/${normalized.slice(ROOT_PATH.length + 1)}`;
  }

  return normalized;
}
