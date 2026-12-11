export function getReleasedCourseScore(registration) {
  if (!registration.courseOfferingId.resultsReleasedAt || typeof registration.score !== 'number') return undefined;
  return registration.score;
}
