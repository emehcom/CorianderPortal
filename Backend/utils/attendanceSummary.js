function getStudentId(value) {
  const studentId = value && typeof value === 'object' && '_id' in value ? value._id : value;
  return studentId ? String(studentId) : null;
}

export function summarizeAttendanceAbsences(records, threshold = 3) {
  const absenceCounts = new Map();
  for (const record of records) {
    const studentId = getStudentId(record.studentId);
    if (studentId && record.status === 'absent') {
      absenceCounts.set(studentId, (absenceCounts.get(studentId) || 0) + 1);
    }
  }
  return {
    absenceCounts,
    repeatedStudentIds: new Set([...absenceCounts]
      .filter(([, count]) => count >= threshold)
      .map(([studentId]) => studentId)),
  };
}

export function findNewlyAbsentStudentIds(records, existingStatuses) {
  return records
    .filter(({ studentId, status }) => status === 'absent' && existingStatuses.get(String(studentId)) !== 'absent')
    .map(({ studentId }) => String(studentId));
}
