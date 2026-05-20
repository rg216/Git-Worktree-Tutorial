export type Branch = {
  name: string;
  head: string | null;
};

export type Commit = {
  id: string;
  message: string;
  parent: string | null;
  branch: string;
  files: Record<string, string>;
};

export type Worktree = {
  id: string;
  path: string;
  branch: string;
  files: Record<string, string>;
  staged: string[];
  dirty: string[];
  locked: boolean;
};

export type LastResult = {
  command: string;
  output: string;
  ok: boolean;
  code?: string;
};

export type GitState = {
  initialized: boolean;
  repositoryRoot: string | null;
  currentPath: string;
  currentWorktreeId: string | null;
  directories: string[];
  branches: Record<string, Branch>;
  commits: Record<string, Commit>;
  worktrees: Record<string, Worktree>;
  nextCommitIndex: number;
  nextWorktreeIndex: number;
  commandHistory: string[];
  lastResult: LastResult | null;
};

export type CommandResult = {
  state: GitState;
  output: string;
  ok: boolean;
  code?: string;
  clear?: boolean;
};

export type ParsedCommand = {
  raw: string;
  tokens: string[];
};
