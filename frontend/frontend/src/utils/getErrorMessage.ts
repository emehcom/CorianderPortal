import axios from 'axios';

export function getErrorMessage(error: unknown) {
  if (axios.isAxiosError<{ message?: string }>(error)) {
    return error.response?.data?.message || 'Could not complete the request. Check your connection and try again.';
  }
  return 'Could not complete the request. Check your connection and try again.';
}
