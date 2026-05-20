import type { LessonStep } from "./types.ts";

export const worktreeLessons: LessonStep[] = [
  {
    id: "init",
    title: "初始化练习仓库",
    goal: "创建一个仓库，切到 main，并提交第一版 README。",
    hint: "按顺序执行示例命令。这个模拟器从 /workspace 开始，先 mkdir 再 cd。",
    commands: [
      "mkdir git-worktree-demo",
      "cd git-worktree-demo",
      "git init",
      "git switch -c main",
      "echo \"# Git Worktree Demo\" > README.md",
      "git add README.md",
      "git commit -m \"Initial commit\""
    ],
    validator: (state) => {
      const main = state.branches.main;
      const tree = Object.values(state.worktrees).find((worktree) => worktree.branch === "main");
      return Boolean(state.initialized && main?.head && tree?.files["README.md"]);
    }
  },
  {
    id: "list",
    title: "查看 worktree",
    goal: "运行 git worktree list，观察当前只有一个主工作区。",
    hint: "worktree list 会显示路径、当前提交和检出的分支。",
    commands: ["git worktree list"],
    validator: (state) => state.commandHistory.includes("git worktree list")
  },
  {
    id: "feature-worktree",
    title: "创建功能分支工作区",
    goal: "基于当前提交创建 feature/login 分支和新的 worktree。",
    hint: "-b 会创建新分支；路径放在当前仓库目录的同级更清晰。",
    commands: ["git worktree add ../git-worktree-demo-login -b feature/login"],
    validator: (state) =>
      Object.values(state.worktrees).some((worktree) => worktree.branch === "feature/login")
  },
  {
    id: "feature-commit",
    title: "在功能工作区提交",
    goal: "进入 feature/login 工作区，添加 login.txt 并提交。",
    hint: "每个 worktree 有自己的工作区和暂存区，提交会推进它检出的分支。",
    commands: [
      "cd ../git-worktree-demo-login",
      "echo \"Login feature\" > login.txt",
      "git add login.txt",
      "git commit -m \"Add login feature note\""
    ],
    validator: (state) => {
      const feature = state.branches["feature/login"];
      const main = state.branches.main;
      const tree = Object.values(state.worktrees).find((worktree) => worktree.branch === "feature/login");
      return Boolean(feature?.head && feature.head !== main?.head && tree?.files["login.txt"]);
    }
  },
  {
    id: "hotfix-worktree",
    title: "创建热修复工作区",
    goal: "回到主工作区，从 main 创建 hotfix/readme 并提交 README 修复。",
    hint: "命令末尾的 main 是起点，表示 hotfix 分支从 main 当前提交开始。",
    commands: [
      "cd ../git-worktree-demo",
      "git worktree add ../git-worktree-demo-hotfix -b hotfix/readme main",
      "cd ../git-worktree-demo-hotfix",
      "echo \"Hotfix note\" >> README.md",
      "git add README.md",
      "git commit -m \"Fix README note\""
    ],
    validator: (state) => {
      return state.commandHistory.includes('git commit -m "Fix README note"');
    }
  },
  {
    id: "merge-hotfix",
    title: "合并热修复",
    goal: "回到 main 工作区，把 hotfix/readme 合并回 main。",
    hint: "worktree 只是目录；真正参与合并的是分支。",
    commands: ["cd ../git-worktree-demo", "git merge hotfix/readme"],
    validator: (state) => state.commandHistory.includes("git merge hotfix/readme")
  },
  {
    id: "remove-hotfix",
    title: "删除热修复工作区",
    goal: "删除 hotfix worktree，再删除已经合并的 hotfix 分支。",
    hint: "如果 worktree 里还有未提交改动，git worktree remove 会拒绝删除。",
    commands: [
      "git worktree remove ../git-worktree-demo-hotfix",
      "git branch -d hotfix/readme"
    ],
    validator: (state) =>
      state.commandHistory.includes("git worktree remove ../git-worktree-demo-hotfix") &&
      state.commandHistory.includes("git branch -d hotfix/readme") &&
      !state.branches["hotfix/readme"] &&
      !Object.values(state.worktrees).some((worktree) => worktree.branch === "hotfix/readme")
  },
  {
    id: "checked-out-error",
    title: "观察已检出分支错误",
    goal: "尝试再次把 main 检出到另一个 worktree，观察 Git 为什么拒绝。",
    hint: "同一个本地分支默认不能同时被两个 worktree 检出。要创建新目录，请使用不同分支名。",
    commands: ["git worktree add ../git-worktree-demo-main main"],
    validator: (state) => state.commandHistory.includes("git worktree add ../git-worktree-demo-main main")
  }
];
