export function generateRegistrationNumber(year, sequence) {
  return `REG/${year}/${String(sequence).padStart(4, '0')}`;
}
