# Coriander School Portal

Coriander School Portal is a multi-tenant school management application. The entrance-admission workflow lets applicants apply publicly, receive an exam number, and use an automatically created applicant account to view their exam schedule and result.

## Requirements

- Node.js 20 or newer
- MongoDB connection URL supplied by the operator

## Configure and run

1. Copy `Backend/.env.example` to `Backend/.env`.
2. Set `MONGODB_URI` to your MongoDB URL and set `JWT_SECRET` to a random secret of at least 32 characters. For fee payments, set `PAYSTACK_SECRET_KEY` to your Paystack test or live secret key. Keep all secrets in `Backend/.env`; never commit them.
3. From `Backend`, run `npm install`, then `npm run seed:school`.
4. Add `ADMIN_NAME`, `ADMIN_EMAIL`, and a strong `ADMIN_PASSWORD` to the environment, then run `npm run seed:admin`. The seed script will not overwrite an existing account.
5. Start the API with `npm run dev`.
6. In a second terminal, run `npm install` in `frontend` and `npm run dev`. Set `VITE_API_URL` if the API is not at `http://localhost:5000/api`.
7. Open the Vite URL and sign in as the seeded administrator.
8. In the admin dashboard **Exam** menu, create a session, save the application start/end times, and separately save the exam date/time, duration, and location. Applicants can apply only within the configured window.
9. In **Admission overview**, an administrator may end applications early or mark the exam complete. Marking the exam complete enables score entry in the **Exam** menu.
10. Enter and save all applicant scores in **Exam**. In **Admission overview**, save the cut-off mark and release admission. Applicants can see their scores as they are recorded, but only see a qualified or “No admission” decision after release; score changes are then locked.
11. In the admin overview, publish fee schedules by academic year, term, division, and class. Parents can make full or partial payments through Paystack; configure the Paystack webhook to `https://<your-api-host>/api/payments/paystack/webhook`.
12. A student can use the **Parent** button to create a parent account or request access for an existing parent account. New accounts are linked immediately; existing parents must accept the request before the student appears in their dashboard.
13. In any account's **Announcement** menu, users can view announcements addressed to them and opt in to browser push notifications. For push delivery, generate VAPID keys with `cd Backend && npx web-push generate-vapid-keys` and set `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, and `VAPID_SUBJECT` in the API environment. Keep the private key secret. Push requires HTTPS (localhost is supported for development), a supported browser, and the user's permission; previous visitors are not subscribed automatically.
14. Assigned teachers and principals can use **Attendance** to mark present, absent, late, or excused for each active student in a class linked to one of their assigned course offerings. Administrators can review date/class reports, flag students with three or more absences in the selected range, and export CSV. Parents can view attendance history for linked students.
15. When a saved register newly marks a student absent, linked parents receive a push alert if they have opted in and the school's VAPID push configuration is enabled. Re-saving an unchanged absent status does not send another alert.

## Tests and production build

- Backend unit tests: `cd Backend && npm test`
- Frontend production build: `cd frontend && npm run build`
- API health check: `GET http://localhost:5000/api/health`
- API documentation: `Backend/openapi.yaml` (OpenAPI 3.1)

Applicant account creation, student activation, parent linking, and attendance register saves use MongoDB transactions; configure MongoDB as a replica set (including a single-node replica set for local development) to use these workflows.

## Current scope and external configuration

Implemented: tenant-aware School/User/Parent/Student/ParentStudent/Admission/AdmissionSession/course/attendance/fee/payment/AuditLog models; parent and applicant accounts; date-windowed public applications; exam schedule, scoring, and admission release; student account activation and academic course registration; staff attendance registers authorized by assigned course/class; admin attendance reports with repeated-absence follow-up and CSV export; parent attendance history; opt-in parent push alerts for newly marked absences; student-created parent accounts and parent-approved student links; parent academic performance and fee dashboards; class/year/term fee schedules; Paystack checkout, verified payment records, and signed webhooks; scoped school announcements with expiry, editing, recipient delivery, and optional Web Push notifications; login/logout/current-user/password change; HTTP-only JWT cookie; role checks; live admin counts; responsive public, applicant, student, parent, staff, and admin screens; OpenAPI documentation.

Still required for a complete school product: configure MongoDB, initial admin credentials, Paystack credentials/webhook for live payment processing, and VAPID keys for push notifications. File storage, email delivery/password reset, receipts, teacher management workflows, and broader API/integration coverage are not implemented yet. Admission document uploads are not enabled. The public website intentionally uses only neutral placeholder copy until school-specific facts and branding assets are supplied.


## School configuration

This portal is configured for **secondary school only**. Admission, course, fee, and attendance validation accepts only the `secondary` school division. Applicant gender is required and limited to `female` or `male`. Existing historical database records are not automatically deleted by this code update.
