# Employee Hourly Work Report Management & WhatsApp Automation System

Complete production-ready full-stack project featuring:
- **Backend**: Java 21, Spring Boot 3.3.x, Spring Security (JWT + BCrypt), Spring Data JPA, Spring Scheduler, Flyway, PostgreSQL, OpenAPI/Swagger
- **Frontend**: React 19, Vite, Tailwind CSS
- **Timezone**: Strict `Asia/Kolkata` (IST) enforcement across scheduler, deadlines, and reports
- **WhatsApp Integration**: Official Meta WhatsApp Business Platform Cloud API (Groups API) & Compliant Gateway Bridge with idempotency, exponential backoff retries, and delivery audit logs

## Quick Start (Docker Compose)
```bash
cp .env.example .env
# Edit .env with strong JWT_SECRET and WhatsApp credentials
docker compose up --build
```

## Local Development
### 1. PostgreSQL
Start PostgreSQL 16 and create database `hourly_reports`. Flyway automatically runs `V1__init_schema.sql` on startup.

### 2. Backend (Java 21 + Maven)
```bash
cd backend
./mvnw spring-boot:run
```
Swagger UI: http://localhost:8080/swagger-ui.html

### 3. Frontend (React + Vite)
```bash
cd frontend
npm install
npm run dev
```

## Reporting Schedule (Asia/Kolkata IST)
| Period | Working Window | Auto Lock & WhatsApp Dispatch |
|---|---|---|
| Report 1 | 9:30 AM – 11:30 AM | 11:45 AM |
| Report 2 | 11:30 AM – 1:00 PM | 1:30 PM |
| Report 3 | 2:00 PM – 4:00 PM | 4:15 PM |
| Report 4 | 4:00 PM – 6:00 PM | 6:10 PM |

## WhatsApp API Restrictions & Group Messaging Architecture
- **Consumer Group Invite Links (`chat.whatsapp.com/...`)**: Meta's official WhatsApp Business Platform Cloud API does **not** allow messaging arbitrary existing consumer groups via invite link.
- **Official Supported Path (`META_GROUPS_API`)**: Meta's WhatsApp Business Platform Groups API allows an approved WhatsApp Business Account (WABA) to create/manage groups and send messages to those WABA-managed Group IDs via `POST https://graph.facebook.com/v21.0/{phone-number-id}/messages` with `recipient_type: "group"`.
- **Existing Consumer Group Path (`WEBHOOK_BRIDGE`)**: If your organization must send to a legacy consumer group not created by a WABA, you must either migrate the team into a WABA-managed group (recommended, zero ban risk) or route through a self-hosted WhatsApp Web gateway (carries account suspension risk under WhatsApp Terms of Service if misused).
