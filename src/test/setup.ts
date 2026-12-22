import "@testing-library/jest-dom/vitest";

import * as lessonManual from "../components/lessons/lesson-manual";
import { primeLessonManual } from "../components/lessons/use-lesson-manual";
import { primeModuleBodies } from "../content/bodies";
import { learningPath } from "../content/registry";

// In the app, module content and the Field Manual's code load on demand
// (#405). Tests render pages with both already loaded; bodies.test.ts and
// the page tests that check loading and error states clear this.
primeModuleBodies(learningPath);
primeLessonManual(lessonManual);
