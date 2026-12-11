import { randomUUID } from 'node:crypto';

export function generateAdmissionNumber() {
  return `CS-${new Date().getFullYear()}-${randomUUID().slice(0, 8).toUpperCase()}`;
}
