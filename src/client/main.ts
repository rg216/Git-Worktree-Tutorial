import { describeCurrentLocation, runCommand } from "../git-sim/commands.ts";
import { createInitialState } from "../git-sim/state.ts";
import type { GitState } from "../git-sim/types.ts";
import { worktreeLessons } from "../lessons/worktreeBasics.ts";

type TerminalLine = {
  kind: "command" | "output" | "error" | "system";
  text: string;
};

let state: GitState = createInitialState();
let activeStepIndex = 0;
let showHint = false;
let inputDraft = "";
let historyCursor = 0;
let transcript: TerminalLine[] = [
  {
    kind: "system",
    text: "Git Worktree 交互式教程已启动。输入命令，或点击当前步骤里的命令填入终端。"
  }
];

const appElement = document.querySelector<HTMLDivElement>("#app");

if (!appElement) {
  throw new Error("Missing #app root");
}

const app = appElement;

function render(): void {
  const completed = completedCount();
  const activeStep = worktreeLessons[activeStepIndex];
  const activeDone = activeStep.validator(state);
  const progress = Math.round((completed / worktreeLessons.length) * 100);

  app.innerHTML = `
    <div class="app-shell">
      <header class="topbar">
        <div class="brand">
          <h1 class="brand-title">Git Worktree 交互式教程</h1>
          <span class="brand-subtitle">TypeScript 模拟器 · Bun 运行项目</span>
        </div>
        <div class="topbar-actions">
          <button class="icon-button" id="hintToggle" title="显示或隐藏当前步骤提示">?</button>
          <button class="icon-button" id="resetButton" title="重置教程环境">R</button>
          <button class="primary-button" id="nextButton" ${activeDone ? "" : "disabled"}>
            下一步
          </button>
        </div>
      </header>
      <main class="layout">
        <aside class="panel lesson-panel">
          <div class="panel-header">
            <h2 class="panel-title">课程步骤</h2>
            <span class="progress-count">${completed}/${worktreeLessons.length}</span>
          </div>
          <div class="progress-track"><div class="progress-fill" style="width: ${progress}%"></div></div>
          <div class="lesson-list">${renderLessonList()}</div>
        </aside>

        <section class="workspace">
          <article class="panel current-lesson">
            <h2 class="current-title">${escapeHtml(activeStep.title)}</h2>
            <p class="current-goal">${escapeHtml(activeStep.goal)}</p>
            <div class="${activeDone ? "status-ok" : "status-pending"}">
              ${activeDone ? "当前步骤已完成" : "等待完成当前步骤"}
            </div>
            ${showHint ? `<div class="hint-box">${escapeHtml(activeStep.hint)}</div>` : ""}
            <div class="command-list">${renderCommandChips(activeStep.commands)}</div>
          </article>

          <section class="panel terminal-panel">
            <div class="terminal-output" id="terminalOutput">${renderTranscript()}</div>
            <form class="terminal-form" id="terminalForm">
              <span class="terminal-prompt">${escapeHtml(describeCurrentLocation(state))} $</span>
              <input
                class="terminal-input"
                id="terminalInput"
                autocomplete="off"
                spellcheck="false"
                value="${escapeAttribute(inputDraft)}"
                aria-label="终端命令"
              />
              <button class="run-button" type="submit">运行</button>
            </form>
          </section>
        </section>

        <aside class="panel state-panel">
          <div class="panel-header">
            <h2 class="panel-title">Git 状态</h2>
            <span class="progress-count">${escapeHtml(describeCurrentLocation(state))}</span>
          </div>
          <div class="state-body">${renderStatePanel()}</div>
        </aside>
      </main>
    </div>
  `;

  bindEvents();
  restoreInputFocus();
  scrollTerminalToBottom();
}

function renderLessonList(): string {
  return worktreeLessons
    .map((step, index) => {
      const done = step.validator(state);
      const classes = ["step-button"];
      if (index === activeStepIndex) {
        classes.push("current");
      }
      if (done) {
        classes.push("done");
      }

      return `
        <button class="${classes.join(" ")}" data-step-index="${index}">
          <span class="step-index">${done ? "✓" : index + 1}</span>
          <span>
            <span class="step-name">${escapeHtml(step.title)}</span>
            <span class="step-goal">${escapeHtml(step.goal)}</span>
          </span>
        </button>
      `;
    })
    .join("");
}

function renderCommandChips(commands: string[]): string {
  return commands
    .map(
      (command) => `
        <button class="command-chip" data-command="${escapeAttribute(command)}">
          ${escapeHtml(command)}
        </button>
      `
    )
    .join("");
}

function renderTranscript(): string {
  return transcript
    .map((line) => `<pre class="terminal-line ${line.kind}">${escapeHtml(line.text)}</pre>`)
    .join("");
}

function renderStatePanel(): string {
  return `
    <section class="state-section">
      <h3 class="state-heading">Worktrees</h3>
      ${renderWorktrees()}
    </section>
    <section class="state-section">
      <h3 class="state-heading">Branches</h3>
      ${renderBranches()}
    </section>
    <section class="state-section">
      <h3 class="state-heading">Current Files</h3>
      ${renderFiles()}
    </section>
    <section class="state-section">
      <h3 class="state-heading">Commits</h3>
      ${renderCommits()}
    </section>
  `;
}

function renderWorktrees(): string {
  const worktrees = Object.values(state.worktrees).sort((left, right) => left.path.localeCompare(right.path));

  if (worktrees.length === 0) {
    return `<div class="empty-state">还没有 Git worktree。先执行 git init。</div>`;
  }

  return worktrees
    .map((worktree) => {
      const branch = state.branches[worktree.branch];
      const isActive = worktree.id === state.currentWorktreeId;
      const dirtyCount = worktree.dirty.length + worktree.staged.length;
      return `
        <div class="worktree-item ${isActive ? "active" : ""}">
          <div class="item-main">
            <span class="item-title">${escapeHtml(worktree.path)}</span>
            <span class="badge ${isActive ? "good" : ""}">${isActive ? "当前" : "可用"}</span>
          </div>
          <div class="meta">branch: ${escapeHtml(worktree.branch)}</div>
          <div class="meta">head: ${escapeHtml(branch?.head ?? "0000000")}</div>
          <div class="meta">changes: ${dirtyCount}</div>
        </div>
      `;
    })
    .join("");
}

function renderBranches(): string {
  const branches = Object.values(state.branches).sort((left, right) => left.name.localeCompare(right.name));

  if (branches.length === 0) {
    return `<div class="empty-state">还没有分支。</div>`;
  }

  return branches
    .map((branch) => {
      const checkedOut = Object.values(state.worktrees).find((worktree) => worktree.branch === branch.name);
      return `
        <div class="branch-item">
          <div class="item-main">
            <span class="item-title">${escapeHtml(branch.name)}</span>
            <span class="badge ${checkedOut ? "good" : ""}">${checkedOut ? "已检出" : "未检出"}</span>
          </div>
          <div class="meta">head: ${escapeHtml(branch.head ?? "0000000")}</div>
          ${checkedOut ? `<div class="meta">path: ${escapeHtml(checkedOut.path)}</div>` : ""}
        </div>
      `;
    })
    .join("");
}

function renderFiles(): string {
  const tree = state.currentWorktreeId ? state.worktrees[state.currentWorktreeId] : null;

  if (!tree) {
    return `<div class="empty-state">当前目录不是 worktree。</div>`;
  }

  const files = Object.keys(tree.files).sort();
  if (files.length === 0) {
    return `<div class="empty-state">当前 worktree 暂无文件。</div>`;
  }

  return files
    .map((file) => {
      const staged = tree.staged.includes(file);
      const dirty = tree.dirty.includes(file);
      return `
        <div class="file-item">
          <div class="item-main">
            <span class="item-title">${escapeHtml(file)}</span>
            <span class="badge ${staged || dirty ? "warn" : "good"}">
              ${staged ? "staged" : dirty ? "modified" : "clean"}
            </span>
          </div>
          <div class="meta">${escapeHtml(firstLine(tree.files[file]))}</div>
        </div>
      `;
    })
    .join("");
}

function renderCommits(): string {
  const commits = Object.values(state.commits).sort((left, right) => right.id.localeCompare(left.id));

  if (commits.length === 0) {
    return `<div class="empty-state">还没有提交。</div>`;
  }

  return commits
    .slice(0, 8)
    .map(
      (commit) => `
        <div class="commit-item">
          <div class="item-main">
            <span class="item-title">${escapeHtml(commit.id)}</span>
            <span class="badge">${escapeHtml(commit.branch)}</span>
          </div>
          <div class="meta">${escapeHtml(commit.message)}</div>
        </div>
      `
    )
    .join("");
}

function bindEvents(): void {
  document.querySelector("#hintToggle")?.addEventListener("click", () => {
    showHint = !showHint;
    render();
  });

  document.querySelector("#resetButton")?.addEventListener("click", () => {
    resetTutorial();
  });

  document.querySelector("#nextButton")?.addEventListener("click", () => {
    if (activeStepIndex < worktreeLessons.length - 1) {
      activeStepIndex += 1;
      showHint = false;
      render();
    }
  });

  for (const button of document.querySelectorAll<HTMLButtonElement>("[data-step-index]")) {
    button.addEventListener("click", () => {
      const rawIndex = button.dataset.stepIndex;
      if (!rawIndex) {
        return;
      }

      activeStepIndex = Number(rawIndex);
      showHint = false;
      render();
    });
  }

  for (const button of document.querySelectorAll<HTMLButtonElement>("[data-command]")) {
    button.addEventListener("click", () => {
      inputDraft = button.dataset.command ?? "";
      render();
    });
  }

  const form = document.querySelector<HTMLFormElement>("#terminalForm");
  const input = document.querySelector<HTMLInputElement>("#terminalInput");

  form?.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!input) {
      return;
    }

    executeCommand(input.value);
  });

  input?.addEventListener("input", () => {
    inputDraft = input.value;
  });

  input?.addEventListener("keydown", (event) => {
    if (event.key === "ArrowUp") {
      event.preventDefault();
      recallHistory(-1);
    }

    if (event.key === "ArrowDown") {
      event.preventDefault();
      recallHistory(1);
    }
  });
}

function executeCommand(command: string): void {
  const trimmed = command.trim();
  if (!trimmed) {
    return;
  }

  const prompt = `${describeCurrentLocation(state)} $ ${trimmed}`;
  const result = runCommand(trimmed, state);
  state = result.state;
  inputDraft = "";
  historyCursor = state.commandHistory.length;

  if (result.clear) {
    transcript = [{ kind: "system", text: result.output || "终端已清空。" }];
  } else {
    transcript.push({ kind: "command", text: prompt });
    if (result.output) {
      transcript.push({ kind: result.ok ? "output" : "error", text: result.output });
    }
  }

  advanceWhenComplete();
  render();
}

function recallHistory(direction: -1 | 1): void {
  const history = state.commandHistory;
  if (history.length === 0) {
    return;
  }

  historyCursor = Math.min(Math.max(historyCursor + direction, 0), history.length);
  inputDraft = history[historyCursor] ?? "";
  render();
}

function advanceWhenComplete(): void {
  const active = worktreeLessons[activeStepIndex];
  if (!active.validator(state)) {
    return;
  }

  if (activeStepIndex < worktreeLessons.length - 1) {
    transcript.push({
      kind: "system",
      text: `步骤完成：${active.title}`
    });
    activeStepIndex += 1;
    showHint = false;
  }
}

function resetTutorial(): void {
  state = createInitialState();
  activeStepIndex = 0;
  showHint = false;
  inputDraft = "";
  historyCursor = 0;
  transcript = [
    {
      kind: "system",
      text: "教程环境已重置。"
    }
  ];
  render();
}

function completedCount(): number {
  return worktreeLessons.filter((step) => step.validator(state)).length;
}

function restoreInputFocus(): void {
  const input = document.querySelector<HTMLInputElement>("#terminalInput");
  if (!input) {
    return;
  }

  input.focus();
  input.setSelectionRange(input.value.length, input.value.length);
}

function scrollTerminalToBottom(): void {
  const output = document.querySelector<HTMLDivElement>("#terminalOutput");
  if (output) {
    output.scrollTop = output.scrollHeight;
  }
}

function firstLine(value: string): string {
  return value.split("\n")[0] ?? "";
}

function escapeHtml(value: string | number): string {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function escapeAttribute(value: string): string {
  return escapeHtml(value);
}

render();
