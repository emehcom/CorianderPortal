export function getQualificationStatus(score, cutOffMark) {
  return score >= cutOffMark ? 'qualified' : 'not_qualified';
}
