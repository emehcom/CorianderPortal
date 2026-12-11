export function generateStaffNumber(year, sequence) {
  return `STAFF/${year}/${String(sequence).padStart(4, '0')}`;
}
