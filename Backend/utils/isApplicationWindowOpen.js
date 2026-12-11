export function isApplicationWindowOpen(admissionSession, now = new Date()) {
  return admissionSession.status === 'application_open'
    && admissionSession.applicationsClosedAt == null
    && admissionSession.applicationStartsAt instanceof Date
    && admissionSession.applicationEndsAt instanceof Date
    && now >= admissionSession.applicationStartsAt
    && now < admissionSession.applicationEndsAt;
}
