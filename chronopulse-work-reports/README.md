# ChronoPulse — Employee Hourly Work Report Management & WhatsApp Automation System

A production-ready full-stack web application for employee hourly work reporting across four strict `Asia/Kolkata` (IST) reporting windows, with automated consolidated WhatsApp group submission, permanent PostgreSQL date-wise audit history, strict employee privacy, and a downloadable Java 21 / Spring Boot 3.x + Flyway + Docker Compose project archive.

## Reporting Schedule (`Asia/Kolkata`)

| Reporting Period | Working Period | Strict Lock & WhatsApp Dispatch |
|---|---|---|
| Report 1 | 9:30 AM – 11:30 AM | 11:45 AM IST |
| Report 2 | 11:30 AM – 1:00 PM | 1:30 PM IST |
| Report 3 | 2:00 PM – 4:00 PM | 4:15 PM IST |
| Report 4 | 4:00 PM – 6:00 PM | 6:10 PM IST |

## Key Implemented Capabilities

- **Strict Deadline Enforcement**: Server-side IST clock checks prevent submissions before a period opens or after its deadline (`423 Locked`). Missed reports are marked `MISSED` automatically and cannot be edited or reopened.
- **Employee Privacy & RBAC**: Employees can submit and view only their own reports. All `/api/admin/*` endpoints and employee-scoped history queries enforce role and ownership checks on the backend.
- **Employee Management**: Supports Add, Edit, Delete, List, and Activate/Deactivate using strictly **Employee Name** and **Employee Email ID**.
- **Automatic Report Clearing**: After each period processes, active workspace items are cleared (`cleared_from_workspace = true`) while permanently preserving all records in PostgreSQL history.
- **Idempotent IST Scheduler & Retry**: Recovers gracefully on server restarts, prevents duplicate WhatsApp dispatches via unique `(report_date, period_code)` database constraints, respects configurable working days and holidays, and retries failed deliveries with exponential backoff.
- **WhatsApp API Compliance**:
  - **Official Meta WhatsApp Business Platform (Groups API)**: Sends to WABA-managed Group IDs via `POST https://graph.facebook.com/v21.0/{phone-number-id}/messages` (`recipient_type: "group"`). Consumer invite links (`chat.whatsapp.com/...`) do not grant API access and are explicitly rejected with clear guidance.
  - **Gateway Bridge Mode**: Supports an SSRF-validated `WHATSAPP_GATEWAY_URL` webhook for organizations routing through a compliant messaging bridge.
  - Never marks a message `SENT` unless the integration returns HTTP 2xx confirmation.
- **Downloadable Java 21 / Spring Boot Deliverables**: Admins can download the complete Spring Boot 3.x + Flyway + PostgreSQL + JUnit 5 + Docker Compose + Postman collection ZIP directly from the Admin Dashboard.

## Verification

Run the automated test suite and TypeScript / build checks:
```bash
npm test
npm run lint
npm run build
```
