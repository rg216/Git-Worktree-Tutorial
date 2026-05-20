import { describe, expect, test } from "bun:test";
import { runCommand } from "../src/git-sim/commands.ts";
import { createInitialState } from "../src/git-sim/state.ts";
import type { GitState } from "../src/git-sim/types.ts";
import { worktreeLessons } from "../src/lessons/worktreeBasics.ts";

function runAll(commands: string[], initial: GitState = createInitialState()): GitState {
  return commands.reduce((state, command) => runCommand(command, state).state, initial);
}

describe("git worktree simulator", () => {
  test("completes the guided setup", () => {
    const state = runAll(worktreeLessons[0].commands);

    expect(state.initialized).toBe(true);
    expect(state.branches.main.head).toBe("c0001");
    expect(Object.values(state.worktrees)[0].files["README.md"]).toContain("Git Worktree Demo");
  });

  test("creates a feature worktree from main", () => {
    const state = runAll([
      ...worktreeLessons[0].commands,
      "git worktree add ../git-worktree-demo-login -b feature/login"
    ]);

    expect(state.branches["feature/login"].head).toBe(state.branches.main.head);
    expect(Object.values(state.worktrees).some((tree) => tree.branch === "feature/login")).toBe(true);
  });

  test("rejects checking out the same branch twice", () => {
    const state = runAll([
      ...worktreeLessons[0].commands,
      "git worktree add ../git-worktree-demo-main main"
    ]);

    expect(state.lastResult?.ok).toBe(false);
    expect(state.lastResult?.code).toBe("branch-checked-out");
  });

  test("keeps all lesson validators complete after the full command sequence", () => {
    const allCommands = worktreeLessons.flatMap((step) => step.commands);
    const state = runAll(allCommands);
    const completed = worktreeLessons.filter((step) => step.validator(state));

    expect(completed.map((step) => step.id)).toEqual(worktreeLessons.map((step) => step.id));
    expect(state.lastResult?.code).toBe("branch-checked-out");
  });
});
