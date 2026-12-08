import { labsByLesson } from "../content/labs";
import { learningPath } from "../content/registry";
import type { PracticeCatalog } from "./practice";

/** The real content as a practice catalog, in trail order. */
export const practiceCatalog: PracticeCatalog = learningPath.map((module) => ({
  slug: module.lesson.slug,
  hasQuiz: Boolean(module.quiz),
  hasChallenge: Boolean(module.challenge),
  hasLab: Boolean(labsByLesson[module.lesson.slug]),
}));
