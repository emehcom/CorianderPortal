export type Role = 'admin' | 'parent' | 'teacher' | 'principal' | 'applicant' | 'student';

export interface User {
  id: string;
  fullName: string;
  email: string;
  registrationNumber?: string;
  profilePicture?: string | null;
  role: Role;
  schoolSlug: string;
}

export interface Announcement {
  id: string;
  message: string;
  expiresAt: string;
  createdAt: string;
}

export interface AdminAnnouncement extends Announcement {
  recipientIds: string[];
  durationHours: number;
}

export interface AnnouncementRecipient {
  id: string;
  fullName: string;
  email: string;
  role: Role;
}

export interface PushDispatchSummary {
  configured: boolean;
  attempted: number;
  sent: number;
  failed: number;
  error?: string;
}

export interface AdmissionSession {
  _id: string;
  year: string;
  cutOffMark: number;
  cutOffMarkConfigured?: boolean;
  maxScore: number;
  applicationStartsAt?: string | null;
  applicationEndsAt?: string | null;
  applicationsClosedAt?: string | null;
  applicationsOpen?: boolean;
  examDateTime?: string | null;
  examDurationMinutes: number;
  examLocation?: string;
  admissionReleasedAt?: string | null;
  status: 'draft' | 'application_open' | 'exam_completed' | 'closed';
  applicantCount?: number;
  scoredApplicantCount?: number;
}

export interface ApplicantAdmission {
  id: string;
  examNumber: string;
  registrationNumber?: string;
  applicant: {
    firstName: string;
    middleName: string;
    lastName: string;
  };
  requestedDivision: 'secondary';
  requestedClass: string;
  status: string;
  examScore?: number;
  scoreRecordedAt?: string;
  qualificationStatus: 'pending' | 'qualified' | 'not_qualified';
  admissionReleased: boolean;
  canProceed: boolean;
  session: Pick<AdmissionSession, 'year' | 'applicationStartsAt' | 'applicationEndsAt' | 'examDateTime' | 'examDurationMinutes' | 'examLocation' | 'status' | 'admissionReleasedAt'>;
  message: string;
}

export type AcademicTerm = 'term1' | 'term2' | 'term3';

export interface StudentDashboardData {
  student: {
    admissionNumber: string;
    firstName: string;
    middleName: string;
    lastName: string;
    dateOfBirth?: string;
    gender: 'female' | 'male';
    division: 'secondary';
    className: string;
    admissionDate: string;
  };
  admissions: {
    examNumber: string;
    registrationNumber?: string;
    examScore?: number;
    scoreRecordedAt?: string;
    qualificationStatus: 'pending' | 'qualified' | 'not_qualified';
    year: string;
    maxScore: number;
    examDateTime?: string;
    admissionReleasedAt?: string;
  }[];
  availableCourses: {
    id: string;
    academicYear: string;
    term: AcademicTerm;
    code: string;
    name: string;
  }[];
  courseRegistrations: {
    id: string;
    resultsReleased: boolean;
    course: {
      academicYear: string;
      term: AcademicTerm;
      code: string;
      name: string;
    };
    score?: number;
    scoreRecordedAt?: string;
  }[];
  academicPerformance: {
    averageScore: number | null;
    scoredCourseCount: number;
    registeredCourseCount: number;
  };
}

export interface AdminCourseOffering {
  id: string;
  academicYear: string;
  term: AcademicTerm;
  code: string;
  name: string;
  division: 'secondary';
  className: string;
  registrationOpen: boolean;
  examCompletedAt?: string | null;
  resultsReleasedAt?: string | null;
  registrations: {
    id: string;
    student: {
      registrationNumber: string;
      fullName: string;
    };
    score?: number;
  }[];
}

export interface StudentParentRelationship {
  id: string;
  parentName: string;
  parentEmail: string;
  status: 'pending' | 'accepted' | 'rejected';
  requestedAt: string;
}

export interface ParentStudentSummary {
  id: string;
  registrationNumber: string;
  fullName: string;
  division: 'secondary';
  className: string;
}

export interface ParentDashboardData {
  students: ParentStudentSummary[];
  requests: (ParentStudentSummary & { requestedAt: string })[];
}

export type FeePaymentStatus = 'pending' | 'paid' | 'failed';

export interface ParentFeePayment {
  reference: string;
  amountKobo: number;
  status: FeePaymentStatus;
  createdAt: string;
  paidAt?: string;
  authorizationUrl: string;
}

export interface ParentFeeSchedule {
  id: string;
  academicYear: string;
  term: AcademicTerm;
  name: string;
  description: string;
  amountKobo: number;
  paidKobo: number;
  pendingKobo: number;
  balanceKobo: number;
  payableKobo: number;
  active: boolean;
  payments: ParentFeePayment[];
}

export interface ParentStudentDetails {
  student: {
    admissionNumber: string;
    firstName: string;
    middleName: string;
    lastName: string;
    dateOfBirth?: string;
    gender: 'female' | 'male';
    division: 'secondary';
    className: string;
    admissionDate: string;
  };
  academicPerformance: {
    averageScore: number | null;
    scoredCourseCount: number;
    registeredCourseCount: number;
    terms: {
      academicYear: string;
      term: AcademicTerm;
      registeredCourseCount: number;
      scoredCourseCount: number;
      averageScore: number | null;
    }[];
  };
  courseRegistrations: StudentDashboardData['courseRegistrations'];
  admissions: StudentDashboardData['admissions'];
  fees: ParentFeeSchedule[];
  paymentsEnabled: boolean;
}

export interface AdminFeeSchedule {
  _id: string;
  academicYear: string;
  term: AcademicTerm;
  name: string;
  description: string;
  division: 'secondary';
  className: string;
  amountKobo: number;
  currency: 'NGN';
  active: boolean;
}

