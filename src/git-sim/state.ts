import { ROOT_PATH } from "./path.ts";
import type { GitState, Worktree } from "./types.ts";

export function createInitialState(): GitState {
  return {
    initialized: false,
    repositoryRoot: null,
    currentPath: ROOT_PATH,
    currentWorktreeId: null,
    directories: [ROOT_PATH],
    branches: {},
    commits: {},
    worktrees: {},
    nextCommitIndex: 1,
    nextWorktreeIndex: 1,
    commandHistory: [],
    lastResult: null
  };
}

export function cloneState(state: GitState): GitState {
  return JSON.parse(JSON.stringify(state)) as GitState;
}

export function currentWorktree(state: GitState): Worktree | null {
  if (!state.currentWorktreeId) {
    return null;
  }

  return state.worktrees[state.currentWorktreeId] ?? null;
}

export function worktreeByPath(state: GitState, path: string): Worktree | null {
  return Object.values(state.worktrees).find((tree) => tree.path === path) ?? null;
}

export function worktreeByBranch(state: GitState, branch: string): Worktree | null {
  return Object.values(state.worktrees).find((tree) => tree.branch === branch) ?? null;
}

export function ensureDirectory(state: GitState, path: string): void {
  if (!state.directories.includes(path)) {
    state.directories.push(path);
    state.directories.sort();
  }
}

export function removeDirectory(state: GitState, path: string): void {
  state.directories = state.directories.filter((directory) => directory !== path);
}
