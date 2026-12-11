import mongoose from 'mongoose';
import AttendanceRecord from '../models/AttendanceRecord.js';
import AuditLog from '../models/AuditLog.js';
import Student from '../models/Student.js';
import { ApiError } from '../utils/ApiError.js';
import { findNewlyAbsentStudentIds, summarizeAttendanceAbsences } from '../utils/attendanceSummary.js';
import { getAssignedCourse } from './staffService.js';

function classFilter({ schoolId, course, attendanceDate }) {
  return {
    schoolId,
    academicYear: course.academicYear,
    attendanceDate,
    division: course.division,
    className: course.className,
  };
}

function requireAssignedClass(course) {
  if (!course.className.trim()) throw new ApiError(409, 'The assigned course has no class configured for attendance');
}

export async function getStaffAttendanceRegister({ schoolId, userId, courseId, attendanceDate }) {
  const course = await getAssignedCourse({ schoolId, userId, courseId });
  requireAssignedClass(course);
  const students = await Student.find({
    schoolId,
    division: course.division,
    className: course.className,
    status: 'active',
  }).select('admissionNumber firstName middleName lastName').sort({ admissionNumber: 1 });
  const records = await AttendanceRecord.find({
    ...classFilter({ schoolId, course, attendanceDate }),
    studentId: { $in: students.map((student) => student._id) },
  }).select('studentId status');
  const recordsByStudent = new Map(records.map((record) => [String(record.studentId), record.status]));

  return {
    courseId: course.id,
    academicYear: course.academicYear,
    term: course.term,
    division: course.division,
    className: course.className,
    attendanceDate,
    students: students.map((student) => ({
      studentId: student.id,
      admissionNumber: student.admissionNumber,
      fullName: [student.firstName, student.middleName, student.lastName].filter(Boolean).join(' '),
      status: recordsByStudent.get(String(student._id)) || null,
    })),
  };
}

export async function getAdminAttendanceReport({ schoolId, startDate, endDate, division, className }) {
  const filter = {
    schoolId,
    attendanceDate: { $gte: startDate, $lte: endDate },
    division: 'secondary',
  };
  if (division && division !== 'secondary') throw new ApiError(400, 'Only secondary-school attendance is supported');
  if (className) filter.className = className;

  const schoolObjectId = new mongoose.Types.ObjectId(String(schoolId));
  const [records, classGroups] = await Promise.all([
    AttendanceRecord.find(filter)
      .populate({ path: 'studentId', match: { schoolId }, select: 'admissionNumber firstName middleName lastName' })
      .sort({ attendanceDate: -1, division: 1, className: 1 })
      .lean(),
    AttendanceRecord.aggregate([
      { $match: { schoolId: schoolObjectId, division: 'secondary' } },
      { $group: { _id: { division: '$division', className: '$className' } } },
      { $sort: { '_id.division': 1, '_id.className': 1 } },
    ]),
  ]);
  const { absenceCounts, repeatedStudentIds } = summarizeAttendanceAbsences(records);
  const summary = { totalRecords: records.length, present: 0, absent: 0, late: 0, excused: 0 };

  for (const record of records) {
    summary[record.status] += 1;
  }

  const reportRecords = records.map((record) => {
    const student = record.studentId;
    const absenceCount = student ? absenceCounts.get(String(student._id)) || 0 : 0;
    return {
      attendanceDate: record.attendanceDate,
      academicYear: record.academicYear,
      division: record.division,
      className: record.className,
      studentId: student?._id?.toString() || null,
      admissionNumber: student?.admissionNumber || 'Unknown',
      studentName: student
        ? [student.firstName, student.middleName, student.lastName].filter(Boolean).join(' ')
        : 'Student record unavailable',
      status: record.status,
      absenceCount,
      repeatedAbsence: absenceCount >= 3,
    };
  });
  const repeatedAbsenceStudents = new Map();
  for (const record of reportRecords) {
    if (!record.studentId || !repeatedStudentIds.has(record.studentId) || record.status !== 'absent') continue;
    if (!repeatedAbsenceStudents.has(record.studentId)) {
      repeatedAbsenceStudents.set(record.studentId, {
        studentId: record.studentId,
        admissionNumber: record.admissionNumber,
        studentName: record.studentName,
        division: record.division,
        className: record.className,
        absenceCount: record.absenceCount,
      });
    }
  }

  return {
    filters: { startDate, endDate, division: division || null, className: className || null },
    repeatAbsenceThreshold: 3,
    summary: { ...summary, repeatedAbsenceStudents: repeatedAbsenceStudents.size },
    repeatedAbsenceStudents: [...repeatedAbsenceStudents.values()],
    classes: classGroups.map(({ _id }) => ({ division: _id.division, className: _id.className })),
    records: reportRecords,
  };
}

export async function saveStaffAttendance({ schoolId, userId, courseId, attendanceDate, records }) {
  const session = await mongoose.startSession();
  let savedCount = 0;
  let newlyAbsentStudentIds = [];
  try {
    await session.withTransaction(async () => {
      const course = await getAssignedCourse({ schoolId, userId, courseId }, session);
      requireAssignedClass(course);
      const students = await Student.find({
        schoolId,
        division: course.division,
        className: course.className,
        status: 'active',
      }).select('_id').session(session);
      const studentIds = new Set(students.map((student) => String(student._id)));
      if (records.length !== students.length || records.some((record) => !studentIds.has(record.studentId))) {
        throw new ApiError(400, 'Attendance must include every active student in the assigned class');
      }

      const existingRecords = await AttendanceRecord.find({
        ...classFilter({ schoolId, course, attendanceDate }),
        studentId: { $in: records.map(({ studentId }) => studentId) },
      }).select('studentId status').session(session);
      const existingStatuses = new Map(existingRecords.map((record) => [String(record.studentId), record.status]));
      newlyAbsentStudentIds = findNewlyAbsentStudentIds(records, existingStatuses);

      await AttendanceRecord.bulkWrite(records.map(({ studentId, status }) => ({
        updateOne: {
          filter: {
            ...classFilter({ schoolId, course, attendanceDate }),
            studentId,
          },
          update: {
            $set: { status, markedBy: userId, courseOfferingId: course._id },
            $setOnInsert: {
              schoolId,
              academicYear: course.academicYear,
              attendanceDate,
              division: course.division,
              className: course.className,
              studentId,
            },
          },
          upsert: true,
        },
      })), { session });

      const statusCounts = records.reduce((counts, { status }) => ({
        ...counts,
        [status]: counts[status] + 1,
      }), { present: 0, absent: 0, late: 0, excused: 0 });
      await AuditLog.create([{
        schoolId,
        actorUserId: userId,
        action: 'attendance.register_saved',
        resourceType: 'CourseOffering',
        resourceId: course._id,
        details: {
          attendanceDate,
          academicYear: course.academicYear,
          division: course.division,
          className: course.className,
          recordCount: records.length,
          statusCounts,
        },
      }], { session });
      savedCount = records.length;
    });
  } finally {
    await session.endSession();
  }
  return { savedCount, newlyAbsentStudentIds };
}
