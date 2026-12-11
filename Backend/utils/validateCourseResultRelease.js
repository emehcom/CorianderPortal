import { ApiError } from './ApiError.js';

export function validateCourseResultRelease({ examCompletedAt, resultsReleasedAt, registrations }) {
  if (!examCompletedAt) throw new ApiError(409, 'Mark the course exam completed before releasing results');
  if (resultsReleasedAt) throw new ApiError(409, 'Course results have already been released');
  if (!registrations.length) throw new ApiError(409, 'There are no registered students for this course');
  if (registrations.some((registration) => typeof registration.score !== 'number')) {
    throw new ApiError(409, 'Enter a result for every registered student before releasing results');
  }
  return registrations.length;
}
