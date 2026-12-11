import test from 'node:test';
import assert from 'node:assert/strict';
import { generateAdmissionNumber } from '../utils/generateAdmissionNumber.js';

test('admission numbers have a year prefix and are unique', () => {
  const first = generateAdmissionNumber();
  const second = generateAdmissionNumber();
  assert.match(first, /^CS-\d{4}-[A-F0-9]{8}$/);
  assert.notEqual(first, second);
});
