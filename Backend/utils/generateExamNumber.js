export function generateExamNumber(year, sequence) {
  return `${year}/${String(sequence).padStart(3, '0')}`;
}
