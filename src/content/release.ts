/**
 * Temporary: how many lessons, from the start of the trail, are ready for
 * learners. Only their cards on the home page link to them; the rest are
 * shaded and marked "Not ready yet" until their content refactors land.
 * Raise this as lessons are released, and delete it once all are.
 */
export const READY_LESSON_COUNT = 39;

/** Whether the lesson at this trail position (from 1) is ready for learners. */
export function isLessonReady(trailNumber: number): boolean {
  return trailNumber <= READY_LESSON_COUNT;
}
