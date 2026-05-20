import { basename, dirname, normalizePath, relativeToRoot, resolvePath, ROOT_PATH } from "./path.ts";
import { parseCommand } from "./parser.ts";
import {
  cloneState,
  createInitialState,
  currentWorktree,
  ensureDirectory,
  removeDirectory,
  worktreeByBranch,
  worktreeByPath
} from "./state.ts";
import type { Branch, CommandResult, Commit, GitState, Worktree } from "./types.ts";

type MutableResult = {
  output: string;
  ok: boolean;
  code?: string;
  clear?: boolean;
};

type WorktreeAddSpec =
  | {
      ok: true;
      branchName: string;
      createBranch: boolean;
      startPoint?: string;
    }
  | {
      ok: false;
      output: string;
      code: string;
    };

export function runCommand(input: string, state: GitState): CommandResult {
  const trimmed = input.trim();

  if (!trimmed) {
    return { state, output: "", ok: true };
  }

  const next = cloneState(state);
  next.commandHistory.push(trimmed);

  const parsed = parseCommand(trimmed);
  const [command, ...args] = parsed.tokens;
  const result = dispatchCommand(command, args, next, trimmed);
  next.lastResult = {
    command: trimmed,
    output: result.output,
    ok: result.ok,
    code: result.code
  };

  return {
    state: result.clear ? createInitialState() : next,
    output: result.output,
    ok: result.ok,
    code: result.code,
    clear: result.clear
  };
}

function dispatchCommand(
  command: string | undefined,
  args: string[],
  state: GitState,
  raw: string
): MutableResult {
  switch (command) {
    case "clear":
      return { output: "", ok: true, clear: true };
    case "reset":
      return { output: "已重置教程环境。", ok: true, clear: true };
    case "pwd":
      return ok(state.currentPath);
    case "ls":
      return listDirectory(state);
    case "mkdir":
      return makeDirectory(args, state);
    case "cd":
      return changeDirectory(args, state);
    case "echo":
      return writeEcho(args, state);
    case "git":
      return runGit(args, state);
    default:
      return fail(`command not supported: ${raw}`, "unsupported-command");
  }
}

function runGit(args: string[], state: GitState): MutableResult {
  const [subcommand, ...rest] = args;

  switch (subcommand) {
    case "init":
      return gitInit(state);
    case "switch":
      return gitSwitch(rest, state);
    case "status":
      return gitStatus(state);
    case "add":
      return gitAdd(rest, state);
    case "commit":
      return gitCommit(rest, state);
    case "worktree":
      return gitWorktree(rest, state);
    case "merge":
      return gitMerge(rest, state);
    case "branch":
      return gitBranch(rest, state);
    case "log":
      return gitLog(rest, state);
    default:
      return fail(`git: '${subcommand ?? ""}' is not supported in this tutorial`, "unsupported-git");
  }
}

function gitInit(state: GitState): MutableResult {
  if (state.initialized) {
    return ok(`Reinitialized existing Git repository in ${state.repositoryRoot}/.git/`);
  }

  const worktreeId = `worktree-${state.nextWorktreeIndex}`;
  state.nextWorktreeIndex += 1;
  state.initialized = true;
  state.repositoryRoot = state.currentPath;
  state.currentWorktreeId = worktreeId;
  state.branches.master = { name: "master", head: null };
  state.worktrees[worktreeId] = {
    id: worktreeId,
    path: state.currentPath,
    branch: "master",
    files: {},
    staged: [],
    dirty: [],
    locked: false
  };

  return ok(`Initialized empty Git repository in ${state.currentPath}/.git/`);
}

function gitSwitch(args: string[], state: GitState): MutableResult {
  const tree = requireWorktree(state);
  if (!tree.ok) {
    return tree;
  }

  if (args[0] === "-c") {
    const branchName = args[1];
    if (!branchName) {
      return fail("fatal: missing branch name", "missing-branch");
    }

    if (state.branches[branchName]) {
      return fail(`fatal: a branch named '${branchName}' already exists`, "branch-exists");
    }

    const currentBranch = state.branches[tree.value.branch];
    state.branches[branchName] = {
      name: branchName,
      head: currentBranch?.head ?? null
    };
    tree.value.branch = branchName;

    return ok(`Switched to a new branch '${branchName}'`);
  }

  const branchName = args[0];
  if (!branchName) {
    return fail("fatal: missing branch name", "missing-branch");
  }

  if (!state.branches[branchName]) {
    return fail(`fatal: invalid reference: ${branchName}`, "missing-branch");
  }

  const checkedOut = worktreeByBranch(state, branchName);
  if (checkedOut && checkedOut.id !== tree.value.id) {
    return fail(
      `fatal: '${branchName}' is already checked out at '${checkedOut.path}'`,
      "branch-checked-out"
    );
  }

  tree.value.branch = branchName;
  hydrateWorktreeFromBranch(tree.value, state);
  return ok(`Switched to branch '${branchName}'`);
}

function gitStatus(state: GitState): MutableResult {
  const required = requireWorktree(state);
  if (!required.ok) {
    return required;
  }

  const tree = required.value;
  const lines = [`On branch ${tree.branch}`];

  if (tree.staged.length === 0 && tree.dirty.length === 0) {
    lines.push("nothing to commit, working tree clean");
    return ok(lines.join("\n"));
  }

  if (tree.staged.length > 0) {
    lines.push("Changes to be committed:");
    for (const file of tree.staged) {
      lines.push(`  modified: ${file}`);
    }
  }

  const unstaged = tree.dirty.filter((file) => !tree.staged.includes(file));
  if (unstaged.length > 0) {
    lines.push("Changes not staged for commit:");
    for (const file of unstaged) {
      lines.push(`  modified: ${file}`);
    }
  }

  return ok(lines.join("\n"));
}

function gitAdd(args: string[], state: GitState): MutableResult {
  const required = requireWorktree(state);
  if (!required.ok) {
    return required;
  }

  const tree = required.value;
  const targets = args.length > 0 ? args : ["."];
  const filesToStage = new Set<string>();

  for (const target of targets) {
    if (target === ".") {
      for (const file of tree.dirty) {
        filesToStage.add(file);
      }
      continue;
    }

    if (!(target in tree.files)) {
      return fail(`fatal: pathspec '${target}' did not match any files`, "missing-file");
    }

    filesToStage.add(target);
  }

  tree.staged = unique([...tree.staged, ...filesToStage]);
  return ok("");
}

function gitCommit(args: string[], state: GitState): MutableResult {
  const required = requireWorktree(state);
  if (!required.ok) {
    return required;
  }

  const tree = required.value;
  const message = readMessage(args);
  if (!message) {
    return fail("fatal: commit message is required in this tutorial", "missing-message");
  }

  if (tree.staged.length === 0) {
    return fail("nothing to commit, working tree clean", "nothing-to-commit");
  }

  const branch = state.branches[tree.branch];
  const commitId = `c${String(state.nextCommitIndex).padStart(4, "0")}`;
  state.nextCommitIndex += 1;

  const commit: Commit = {
    id: commitId,
    message,
    parent: branch?.head ?? null,
    branch: tree.branch,
    files: { ...tree.files }
  };

  state.commits[commitId] = commit;
  state.branches[tree.branch] = {
    name: tree.branch,
    head: commitId
  };
  tree.staged = [];
  tree.dirty = [];

  return ok(`[${tree.branch} ${commitId}] ${message}`);
}

function gitWorktree(args: string[], state: GitState): MutableResult {
  const [subcommand, ...rest] = args;

  switch (subcommand) {
    case "list":
      return gitWorktreeList(state);
    case "add":
      return gitWorktreeAdd(rest, state);
    case "remove":
      return gitWorktreeRemove(rest, state);
    case "prune":
      return ok("Pruned worktree metadata.");
    case "lock":
      return gitWorktreeLock(rest, state, true);
    case "unlock":
      return gitWorktreeLock(rest, state, false);
    default:
      return fail(`git worktree: '${subcommand ?? ""}' is not supported`, "unsupported-worktree");
  }
}

function gitWorktreeList(state: GitState): MutableResult {
  if (!state.initialized) {
    return fail("fatal: not a git repository", "not-a-repository");
  }

  const lines = Object.values(state.worktrees)
    .sort((left, right) => left.path.localeCompare(right.path))
    .map((tree) => {
      const branch = state.branches[tree.branch];
      const head = branch?.head ?? "0000000";
      const locked = tree.locked ? " locked" : "";
      return `${tree.path}  ${head} [${tree.branch}]${locked}`;
    });

  return ok(lines.join("\n"));
}

function gitWorktreeAdd(args: string[], state: GitState): MutableResult {
  const current = requireWorktree(state);
  if (!current.ok) {
    return current;
  }

  const targetPathArg = args[0];
  if (!targetPathArg) {
    return fail("fatal: missing path for new worktree", "missing-path");
  }

  const targetPath = resolvePath(state.currentPath, targetPathArg);
  if (worktreeByPath(state, targetPath)) {
    return fail(`fatal: '${targetPath}' is already a worktree`, "path-exists");
  }

  if (state.directories.includes(targetPath)) {
    return fail(`fatal: '${targetPath}' already exists`, "path-exists");
  }

  const spec = parseWorktreeAddSpec(args);
  if (!spec.ok) {
    return spec;
  }

  const { branchName, createBranch, startPoint } = spec;
  const currentBranch = state.branches[current.value.branch];
  let startBranch: Branch | null = null;

  if (startPoint) {
    startBranch = state.branches[startPoint] ?? null;
    if (!startBranch) {
      return fail(`fatal: invalid reference: ${startPoint}`, "invalid-start-point");
    }
  }

  if (createBranch) {
    if (state.branches[branchName]) {
      return fail(`fatal: a branch named '${branchName}' already exists`, "branch-exists");
    }

    state.branches[branchName] = {
      name: branchName,
      head: startBranch?.head ?? currentBranch?.head ?? null
    };
  } else if (!state.branches[branchName]) {
    return fail(`fatal: invalid reference: ${branchName}`, "missing-branch");
  }

  const checkedOut = worktreeByBranch(state, branchName);
  if (checkedOut) {
    return fail(
      `fatal: '${branchName}' is already checked out at '${checkedOut.path}'`,
      "branch-checked-out"
    );
  }

  const newTree: Worktree = {
    id: `worktree-${state.nextWorktreeIndex}`,
    path: targetPath,
    branch: branchName,
    files: {},
    staged: [],
    dirty: [],
    locked: false
  };
  state.nextWorktreeIndex += 1;
  hydrateWorktreeFromBranch(newTree, state);
  state.worktrees[newTree.id] = newTree;
  ensureDirectory(state, targetPath);

  const head = state.branches[branchName]?.head;
  const message = head ? state.commits[head]?.message ?? "" : "unborn branch";
  return ok(`Preparing worktree (new branch '${branchName}')\nHEAD is now at ${head ?? "0000000"} ${message}`);
}

function gitWorktreeRemove(args: string[], state: GitState): MutableResult {
  const target = args[0];
  if (!target) {
    return fail("fatal: missing worktree path", "missing-path");
  }

  const path = resolvePath(state.currentPath, target);
  const tree = worktreeByPath(state, path);
  if (!tree) {
    return fail(`fatal: '${path}' is not a working tree`, "missing-worktree");
  }

  if (tree.id === state.currentWorktreeId) {
    return fail("fatal: cannot remove the current working tree", "remove-current-worktree");
  }

  if (tree.staged.length > 0 || tree.dirty.length > 0) {
    return fail(`fatal: '${path}' contains modified or untracked files`, "dirty-worktree");
  }

  delete state.worktrees[tree.id];
  removeDirectory(state, path);
  return ok(`Removed worktree '${path}'`);
}

function gitWorktreeLock(args: string[], state: GitState, locked: boolean): MutableResult {
  const target = args[0];
  if (!target) {
    return fail("fatal: missing worktree path", "missing-path");
  }

  const path = resolvePath(state.currentPath, target);
  const tree = worktreeByPath(state, path);
  if (!tree) {
    return fail(`fatal: '${path}' is not a working tree`, "missing-worktree");
  }

  tree.locked = locked;
  return ok(locked ? `Locked worktree '${path}'` : `Unlocked worktree '${path}'`);
}

function gitMerge(args: string[], state: GitState): MutableResult {
  const required = requireWorktree(state);
  if (!required.ok) {
    return required;
  }

  const branchName = args[0];
  if (!branchName) {
    return fail("fatal: missing branch to merge", "missing-branch");
  }

  const source = state.branches[branchName];
  if (!source) {
    return fail(`merge: ${branchName} - not something we can merge`, "missing-branch");
  }

  const tree = required.value;
  const target = state.branches[tree.branch];
  if (source.head === target?.head) {
    return ok("Already up to date.");
  }

  state.branches[tree.branch] = {
    name: tree.branch,
    head: source.head
  };
  hydrateWorktreeFromBranch(tree, state);
  tree.staged = [];
  tree.dirty = [];

  return ok(`Fast-forward\nMerged '${branchName}' into '${tree.branch}'.`);
}

function gitBranch(args: string[], state: GitState): MutableResult {
  const deleteFlag = args[0];
  if (deleteFlag === "-d" || deleteFlag === "-D") {
    const branchName = args[1];
    if (!branchName) {
      return fail("fatal: branch name required", "missing-branch");
    }

    if (!state.branches[branchName]) {
      return fail(`error: branch '${branchName}' not found`, "missing-branch");
    }

    const checkedOut = worktreeByBranch(state, branchName);
    if (checkedOut) {
      return fail(
        `error: Cannot delete branch '${branchName}' checked out at '${checkedOut.path}'`,
        "branch-checked-out"
      );
    }

    delete state.branches[branchName];
    return ok(`Deleted branch ${branchName}.`);
  }

  const current = currentWorktree(state);
  const lines = Object.keys(state.branches)
    .sort()
    .map((branch) => `${current?.branch === branch ? "*" : " "} ${branch}`);
  return ok(lines.join("\n"));
}

function gitLog(args: string[], state: GitState): MutableResult {
  const required = requireWorktree(state);
  if (!required.ok) {
    return required;
  }

  const limitIndex = args.indexOf("-5");
  const limit = limitIndex >= 0 ? 5 : 20;
  const tree = required.value;
  let cursor = state.branches[tree.branch]?.head ?? null;
  const lines: string[] = [];

  while (cursor && lines.length < limit) {
    const commit = state.commits[cursor];
    if (!commit) {
      break;
    }
    lines.push(`${commit.id} ${commit.message}`);
    cursor = commit.parent;
  }

  return ok(lines.length > 0 ? lines.join("\n") : "fatal: your current branch does not have any commits yet");
}

function makeDirectory(args: string[], state: GitState): MutableResult {
  if (args.length === 0) {
    return fail("mkdir: missing operand", "missing-path");
  }

  for (const target of args) {
    ensureDirectory(state, resolvePath(state.currentPath, target));
  }

  return ok("");
}

function changeDirectory(args: string[], state: GitState): MutableResult {
  const target = args[0] ?? ROOT_PATH;
  const path = resolvePath(state.currentPath, target);
  if (!state.directories.includes(path)) {
    return fail(`cd: no such file or directory: ${target}`, "missing-directory");
  }

  state.currentPath = path;
  const tree = worktreeByPath(state, path);
  state.currentWorktreeId = tree?.id ?? null;
  return ok("");
}

function listDirectory(state: GitState): MutableResult {
  const childDirs = state.directories
    .filter((directory) => dirname(directory) === state.currentPath && directory !== state.currentPath)
    .map((directory) => basename(directory));
  const tree = currentWorktree(state);
  const files = tree ? Object.keys(tree.files).sort() : [];
  const entries = [...childDirs, ...files].sort();
  return ok(entries.join("\n"));
}

function writeEcho(args: string[], state: GitState): MutableResult {
  const operatorIndex = args.findIndex((arg) => arg === ">" || arg === ">>");
  if (operatorIndex < 0) {
    return ok(args.join(" "));
  }

  const operator = args[operatorIndex];
  const targetFile = args[operatorIndex + 1];
  if (!targetFile) {
    return fail("echo: missing file target", "missing-file");
  }

  const required = requireWorktree(state);
  if (!required.ok) {
    return required;
  }

  const tree = required.value;
  const text = args.slice(0, operatorIndex).join(" ");
  const existing = tree.files[targetFile] ?? "";
  tree.files[targetFile] = operator === ">>" && existing ? `${existing}${text}\n` : `${text}\n`;
  tree.dirty = unique([...tree.dirty, targetFile]);
  return ok("");
}

function parseWorktreeAddSpec(args: string[]): WorktreeAddSpec {
  const branchFlagIndex = args.indexOf("-b");
  if (branchFlagIndex >= 0) {
    const branchName = args[branchFlagIndex + 1];
    if (!branchName) {
      return {
        ok: false,
        output: "fatal: missing branch name after -b",
        code: "missing-branch"
      };
    }

    return {
      ok: true,
      branchName,
      createBranch: true,
      startPoint: args[branchFlagIndex + 2]
    };
  }

  const branchName = args[1];
  if (!branchName) {
    return {
      ok: false,
      output: "fatal: missing branch name in this tutorial",
      code: "missing-branch"
    };
  }

  return {
    ok: true,
    branchName,
    createBranch: false
  };
}

function hydrateWorktreeFromBranch(tree: Worktree, state: GitState): void {
  const head = state.branches[tree.branch]?.head;
  if (!head) {
    tree.files = {};
    return;
  }

  tree.files = { ...(state.commits[head]?.files ?? {}) };
}

function readMessage(args: string[]): string | null {
  const messageIndex = args.indexOf("-m");
  if (messageIndex < 0) {
    return null;
  }

  return args[messageIndex + 1] ?? null;
}

function requireWorktree(
  state: GitState
): { ok: true; value: Worktree } | { ok: false; output: string; code: string } {
  if (!state.initialized || !state.repositoryRoot) {
    return { ok: false, output: "fatal: not a git repository", code: "not-a-repository" };
  }

  const tree = currentWorktree(state);
  if (!tree) {
    return {
      ok: false,
      output: "fatal: this command must be run inside a worktree",
      code: "outside-worktree"
    };
  }

  return { ok: true, value: tree };
}

function ok(output: string): MutableResult {
  return { output, ok: true };
}

function fail(output: string, code: string): MutableResult {
  return { output, ok: false, code };
}

function unique(items: string[]): string[] {
  return Array.from(new Set(items)).sort();
}

export function describeCurrentLocation(state: GitState): string {
  return relativeToRoot(normalizePath(state.currentPath));
}
