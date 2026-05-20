import type { GitState } from "../git-sim/types.ts";

export type LessonStep = {
  id: string;
  title: string;
  goal: string;
  hint: string;
  commands: string[];
  validator: (state: GitState) => boolean;
};
