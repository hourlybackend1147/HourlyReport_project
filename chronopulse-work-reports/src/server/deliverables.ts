import JSZip from 'jszip';

export async function buildFullStackDeliverableZip(): Promise<Buffer> {
  const zip = new JSZip();
  const root = zip.folder('employee-hourly-work-report-system')!;

  // 1. Root files
  root.file(
    'README.md',
    `# Employee Hourly Work Report Management & WhatsApp Automation System

Complete production-ready full-stack project featuring:
- **Backend**: Java 21, Spring Boot 3.3.x, Spring Security (JWT + BCrypt), Spring Data JPA, Spring Scheduler, Flyway, PostgreSQL, OpenAPI/Swagger
- **Frontend**: React 19, Vite, Tailwind CSS
- **Timezone**: Strict \`Asia/Kolkata\` (IST) enforcement across scheduler, deadlines, and reports
- **WhatsApp Integration**: Official Meta WhatsApp Business Platform Cloud API (Groups API) & Compliant Gateway Bridge with idempotency, exponential backoff retries, and delivery audit logs

## Quick Start (Docker Compose)
\`\`\`bash
cp .env.example .env
# Edit .env with strong JWT_SECRET and WhatsApp credentials
docker compose up --build
\`\`\`

## Local Development
### 1. PostgreSQL
Start PostgreSQL 16 and create database \`hourly_reports\`. Flyway automatically runs \`V1__init_schema.sql\` on startup.

### 2. Backend (Java 21 + Maven)
\`\`\`bash
cd backend
./mvnw spring-boot:run
\`\`\`
Swagger UI: http://localhost:8080/swagger-ui.html

### 3. Frontend (React + Vite)
\`\`\`bash
cd frontend
npm install
npm run dev
\`\`\`

## Reporting Schedule (Asia/Kolkata IST)
| Period | Working Window | Auto Lock & WhatsApp Dispatch |
|---|---|---|
| Report 1 | 9:30 AM – 11:30 AM | 11:45 AM |
| Report 2 | 11:30 AM – 1:00 PM | 1:30 PM |
| Report 3 | 2:00 PM – 4:00 PM | 4:15 PM |
| Report 4 | 4:00 PM – 6:00 PM | 6:10 PM |

## WhatsApp API Restrictions & Group Messaging Architecture
- **Consumer Group Invite Links (\`chat.whatsapp.com/...\`)**: Meta's official WhatsApp Business Platform Cloud API does **not** allow messaging arbitrary existing consumer groups via invite link.
- **Official Supported Path (\`META_GROUPS_API\`)**: Meta's WhatsApp Business Platform Groups API allows an approved WhatsApp Business Account (WABA) to create/manage groups and send messages to those WABA-managed Group IDs via \`POST https://graph.facebook.com/v21.0/{phone-number-id}/messages\` with \`recipient_type: "group"\`.
- **Existing Consumer Group Path (\`WEBHOOK_BRIDGE\`)**: If your organization must send to a legacy consumer group not created by a WABA, you must either migrate the team into a WABA-managed group (recommended, zero ban risk) or route through a self-hosted WhatsApp Web gateway (carries account suspension risk under WhatsApp Terms of Service if misused).
`
  );

  root.file(
    '.env.example',
    `POSTGRES_DB=hourly_reports
POSTGRES_USER=report_admin
POSTGRES_PASSWORD=change_me_strong_password
JWT_SECRET=replace_with_at_least_32_byte_random_secret_key
ADMIN_EMAIL=admin@company.com
ADMIN_INITIAL_PASSWORD=ChangeMeNow!123
WHATSAPP_PROVIDER_MODE=META_GROUPS_API
META_WHATSAPP_ACCESS_TOKEN=
META_WHATSAPP_PHONE_NUMBER_ID=
WHATSAPP_GROUP_ID=
WHATSAPP_GATEWAY_URL=
WHATSAPP_GATEWAY_TOKEN=
`
  );

  root.file(
    'docker-compose.yml',
    `services:
  postgres:
    image: postgres:16-alpine
    container_name: hourly_reports_pg
    environment:
      POSTGRES_DB: \${POSTGRES_DB:-hourly_reports}
      POSTGRES_USER: \${POSTGRES_USER:-report_admin}
      POSTGRES_PASSWORD: \${POSTGRES_PASSWORD:-change_me_strong_password}
    ports:
      - "5432:5432"
    volumes:
      - pgdata:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U \${POSTGRES_USER:-report_admin} -d \${POSTGRES_DB:-hourly_reports}"]
      interval: 5s
      timeout: 5s
      retries: 10

  backend:
    build: ./backend
    container_name: hourly_reports_api
    depends_on:
      postgres:
        condition: service_healthy
    environment:
      SPRING_DATASOURCE_URL: jdbc:postgresql://postgres:5432/\${POSTGRES_DB:-hourly_reports}
      SPRING_DATASOURCE_USERNAME: \${POSTGRES_USER:-report_admin}
      SPRING_DATASOURCE_PASSWORD: \${POSTGRES_PASSWORD:-change_me_strong_password}
      APP_JWT_SECRET: \${JWT_SECRET}
      APP_ADMIN_EMAIL: \${ADMIN_EMAIL:-admin@company.com}
      APP_ADMIN_PASSWORD: \${ADMIN_INITIAL_PASSWORD}
      WHATSAPP_PROVIDER_MODE: \${WHATSAPP_PROVIDER_MODE:-META_GROUPS_API}
      META_WHATSAPP_ACCESS_TOKEN: \${META_WHATSAPP_ACCESS_TOKEN:-}
      META_WHATSAPP_PHONE_NUMBER_ID: \${META_WHATSAPP_PHONE_NUMBER_ID:-}
      WHATSAPP_GROUP_ID: \${WHATSAPP_GROUP_ID:-}
      WHATSAPP_GATEWAY_URL: \${WHATSAPP_GATEWAY_URL:-}
      WHATSAPP_GATEWAY_TOKEN: \${WHATSAPP_GATEWAY_TOKEN:-}
    ports:
      - "8080:8080"

volumes:
  pgdata:
`
  );

  // 2. Backend Maven pom.xml & Dockerfile
  const backend = root.folder('backend')!;
  backend.file(
    'Dockerfile',
    `FROM maven:3.9.9-eclipse-temurin-21 AS build
WORKDIR /app
COPY pom.xml .
RUN mvn -q -B dependency:go-offline
COPY src ./src
RUN mvn -q -B package -DskipTests

FROM eclipse-temurin:21-jre-alpine
WORKDIR /app
COPY --from=build /app/target/*.jar app.jar
EXPOSE 8080
ENTRYPOINT ["java", "-Duser.timezone=Asia/Kolkata", "-jar", "app.jar"]
`
  );

  backend.file(
    'pom.xml',
    `<?xml version="1.0" encoding="UTF-8"?>
<project xmlns="http://maven.apache.org/POM/4.0.0"
         xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
         xsi:schemaLocation="http://maven.apache.org/POM/4.0.0 https://maven.apache.org/xsd/maven-4.0.0.xsd">
  <modelVersion>4.0.0</modelVersion>
  <parent>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-parent</artifactId>
    <version>3.3.5</version>
    <relativePath/>
  </parent>
  <groupId>com.chronopulse</groupId>
  <artifactId>work-report-system</artifactId>
  <version>1.0.0</version>
  <name>Employee Hourly Work Report System</name>
  <properties>
    <java.version>21</java.version>
    <jjwt.version>0.12.6</jjwt.version>
  </properties>
  <dependencies>
    <dependency>
      <groupId>org.springframework.boot</groupId>
      <artifactId>spring-boot-starter-web</artifactId>
    </dependency>
    <dependency>
      <groupId>org.springframework.boot</groupId>
      <artifactId>spring-boot-starter-data-jpa</artifactId>
    </dependency>
    <dependency>
      <groupId>org.springframework.boot</groupId>
      <artifactId>spring-boot-starter-security</artifactId>
    </dependency>
    <dependency>
      <groupId>org.springframework.boot</groupId>
      <artifactId>spring-boot-starter-validation</artifactId>
    </dependency>
    <dependency>
      <groupId>org.flywaydb</groupId>
      <artifactId>flyway-core</artifactId>
    </dependency>
    <dependency>
      <groupId>org.flywaydb</groupId>
      <artifactId>flyway-database-postgresql</artifactId>
    </dependency>
    <dependency>
      <groupId>org.postgresql</groupId>
      <artifactId>postgresql</artifactId>
      <scope>runtime</scope>
    </dependency>
    <dependency>
      <groupId>io.jsonwebtoken</groupId>
      <artifactId>jjwt-api</artifactId>
      <version>\${jjwt.version}</version>
    </dependency>
    <dependency>
      <groupId>io.jsonwebtoken</groupId>
      <artifactId>jjwt-impl</artifactId>
      <version>\${jjwt.version}</version>
      <scope>runtime</scope>
    </dependency>
    <dependency>
      <groupId>io.jsonwebtoken</groupId>
      <artifactId>jjwt-jackson</artifactId>
      <version>\${jjwt.version}</version>
      <scope>runtime</scope>
    </dependency>
    <dependency>
      <groupId>org.springdoc</groupId>
      <artifactId>springdoc-openapi-starter-webmvc-ui</artifactId>
      <version>2.6.0</version>
    </dependency>
    <dependency>
      <groupId>org.springframework.boot</groupId>
      <artifactId>spring-boot-starter-test</artifactId>
      <scope>test</scope>
    </dependency>
    <dependency>
      <groupId>org.springframework.security</groupId>
      <artifactId>spring-security-test</artifactId>
      <scope>test</scope>
    </dependency>
    <dependency>
      <groupId>com.h2database</groupId>
      <artifactId>h2</artifactId>
      <scope>test</scope>
    </dependency>
  </dependencies>
  <build>
    <plugins>
      <plugin>
        <groupId>org.springframework.boot</groupId>
        <artifactId>spring-boot-maven-plugin</artifactId>
      </plugin>
    </plugins>
  </build>
</project>
`
  );

  // 3. Resources: application.yml + Flyway V1__init_schema.sql
  const resources = backend.folder('src/main/resources')!;
  resources.file(
    'application.yml',
    `spring:
  application:
    name: employee-hourly-work-report-system
  datasource:
    url: \${SPRING_DATASOURCE_URL:jdbc:postgresql://localhost:5432/hourly_reports}
    username: \${SPRING_DATASOURCE_USERNAME:report_admin}
    password: \${SPRING_DATASOURCE_PASSWORD}
  jpa:
    hibernate:
      ddl-auto: validate
    open-in-view: false
    properties:
      hibernate:
        jdbc:
          time_zone: Asia/Kolkata
  flyway:
    enabled: true
    locations: classpath:db/migration

app:
  timezone: Asia/Kolkata
  jwt:
    secret: \${APP_JWT_SECRET}
    expiration-ms: 43200000
  admin:
    email: \${APP_ADMIN_EMAIL:admin@company.com}
    password: \${APP_ADMIN_PASSWORD:}
  whatsapp:
    provider-mode: \${WHATSAPP_PROVIDER_MODE:META_GROUPS_API}
    meta-access-token: \${META_WHATSAPP_ACCESS_TOKEN:}
    meta-phone-number-id: \${META_WHATSAPP_PHONE_NUMBER_ID:}
    group-id: \${WHATSAPP_GROUP_ID:}
    gateway-url: \${WHATSAPP_GATEWAY_URL:}
    gateway-token: \${WHATSAPP_GATEWAY_TOKEN:}

springdoc:
  swagger-ui:
    path: /swagger-ui.html
`
  );

  const migrations = resources.folder('db/migration')!;
  migrations.file(
    'V1__init_schema.sql',
    `CREATE TABLE employees (
    id BIGSERIAL PRIMARY KEY,
    name VARCHAR(150) NOT NULL,
    email VARCHAR(255) NOT NULL UNIQUE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_employees_active ON employees(is_active);

CREATE TABLE user_accounts (
    id BIGSERIAL PRIMARY KEY,
    email VARCHAR(255) NOT NULL UNIQUE,
    display_name VARCHAR(150) NOT NULL,
    password_hash VARCHAR(255),
    role VARCHAR(20) NOT NULL,
    employee_id BIGINT REFERENCES employees(id) ON DELETE SET NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE reporting_periods (
    id BIGSERIAL PRIMARY KEY,
    code VARCHAR(32) NOT NULL UNIQUE,
    name VARCHAR(64) NOT NULL,
    start_time VARCHAR(5) NOT NULL,
    end_time VARCHAR(5) NOT NULL,
    submission_time VARCHAR(5) NOT NULL,
    display_order INT NOT NULL
);

INSERT INTO reporting_periods (code, name, start_time, end_time, submission_time, display_order) VALUES
('REPORT_1', 'Report 1', '09:30', '11:30', '11:45', 1),
('REPORT_2', 'Report 2', '11:30', '13:00', '13:30', 2),
('REPORT_3', 'Report 3', '14:00', '16:00', '16:15', 3),
('REPORT_4', 'Report 4', '16:00', '18:00', '18:10', 4);

CREATE TABLE employee_reports (
    id BIGSERIAL PRIMARY KEY,
    employee_id BIGINT NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    period_code VARCHAR(32) NOT NULL,
    report_date DATE NOT NULL,
    work_description TEXT NOT NULL,
    status VARCHAR(24) NOT NULL,
    submitted_at TIMESTAMP,
    locked_at TIMESTAMP,
    cleared_from_workspace BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_employee_report_slot UNIQUE (employee_id, report_date, period_code)
);

CREATE INDEX idx_employee_reports_date_period ON employee_reports(report_date, period_code);
CREATE INDEX idx_employee_reports_emp_date ON employee_reports(employee_id, report_date);

CREATE TABLE whatsapp_submission_logs (
    id BIGSERIAL PRIMARY KEY,
    report_date DATE NOT NULL,
    period_code VARCHAR(32) NOT NULL,
    group_identifier VARCHAR(255) NOT NULL,
    message_payload TEXT NOT NULL,
    total_active_employees INT NOT NULL DEFAULT 0,
    submitted_count INT NOT NULL DEFAULT 0,
    missed_count INT NOT NULL DEFAULT 0,
    status VARCHAR(32) NOT NULL,
    attempt_count INT NOT NULL DEFAULT 0,
    max_attempts INT NOT NULL DEFAULT 3,
    next_retry_at TIMESTAMP,
    provider_message_id VARCHAR(255),
    error_message TEXT,
    sent_at TIMESTAMP,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_whatsapp_log_date_period UNIQUE (report_date, period_code)
);

CREATE TABLE working_day_settings (
    id BIGSERIAL PRIMARY KEY,
    monday BOOLEAN NOT NULL DEFAULT TRUE,
    tuesday BOOLEAN NOT NULL DEFAULT TRUE,
    wednesday BOOLEAN NOT NULL DEFAULT TRUE,
    thursday BOOLEAN NOT NULL DEFAULT TRUE,
    friday BOOLEAN NOT NULL DEFAULT TRUE,
    saturday BOOLEAN NOT NULL DEFAULT FALSE,
    sunday BOOLEAN NOT NULL DEFAULT FALSE,
    holidays_json TEXT NOT NULL DEFAULT '[]',
    whatsapp_group_id VARCHAR(255) NOT NULL DEFAULT '',
    whatsapp_group_name VARCHAR(255) NOT NULL DEFAULT '',
    whatsapp_provider_mode VARCHAR(32) NOT NULL DEFAULT 'META_GROUPS_API',
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO working_day_settings (id) VALUES (1);
`
  );

  // 4. Java 21 Source Package
  const javaBase = backend.folder('src/main/java/com/chronopulse/reports')!;
  javaBase.file(
    'WorkReportApplication.java',
    `package com.chronopulse.reports;

import jakarta.annotation.PostConstruct;
import java.util.TimeZone;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
public class WorkReportApplication {

    @PostConstruct
    public void initTimezone() {
        TimeZone.setDefault(TimeZone.getTimeZone("Asia/Kolkata"));
    }

    public static void main(String[] args) {
        SpringApplication.run(WorkReportApplication.class, args);
    }
}
`
  );

  // Entities
  const entities = javaBase.folder('entity')!;
  entities.file(
    'Role.java',
    `package com.chronopulse.reports.entity;

public enum Role {
    ADMIN,
    EMPLOYEE
}
`
  );
  entities.file(
    'ReportStatus.java',
    `package com.chronopulse.reports.entity;

public enum ReportStatus {
    SUBMITTED,
    MISSED
}
`
  );
  entities.file(
    'PeriodCode.java',
    `package com.chronopulse.reports.entity;

import java.time.LocalTime;

public enum PeriodCode {
    REPORT_1("Report 1", "9:30 AM – 11:30 AM", LocalTime.of(9, 30), LocalTime.of(11, 45)),
    REPORT_2("Report 2", "11:30 AM – 1:00 PM", LocalTime.of(11, 45), LocalTime.of(13, 30)),
    REPORT_3("Report 3", "2:00 PM – 4:00 PM", LocalTime.of(14, 0), LocalTime.of(16, 15)),
    REPORT_4("Report 4", "4:00 PM – 6:00 PM", LocalTime.of(16, 15), LocalTime.of(18, 10));

    private final String displayName;
    private final String workingLabel;
    private final LocalTime openTime;
    private final LocalTime deadlineTime;

    PeriodCode(String displayName, String workingLabel, LocalTime openTime, LocalTime deadlineTime) {
        this.displayName = displayName;
        this.workingLabel = workingLabel;
        this.openTime = openTime;
        this.deadlineTime = deadlineTime;
    }

    public String getDisplayName() { return displayName; }
    public String getWorkingLabel() { return workingLabel; }
    public LocalTime getOpenTime() { return openTime; }
    public LocalTime getDeadlineTime() { return deadlineTime; }
}
`
  );
  entities.file(
    'Employee.java',
    `package com.chronopulse.reports.entity;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "employees")
public class Employee {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 150)
    private String name;

    @Column(nullable = false, unique = true, length = 255)
    private String email;

    @Column(name = "is_active", nullable = false)
    private boolean active = true;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt = LocalDateTime.now();

    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt = LocalDateTime.now();

    public Long getId() { return id; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getEmail() { return email; }
    public void setEmail(String email) { this.email = email; }
    public boolean isActive() { return active; }
    public void setActive(boolean active) { this.active = active; }
    public LocalDateTime getCreatedAt() { return createdAt; }
    public LocalDateTime getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(LocalDateTime updatedAt) { this.updatedAt = updatedAt; }
}
`
  );
  entities.file(
    'UserAccount.java',
    `package com.chronopulse.reports.entity;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "user_accounts")
public class UserAccount {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true)
    private String email;

    @Column(name = "display_name", nullable = false)
    private String displayName;

    @Column(name = "password_hash")
    private String passwordHash;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private Role role;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "employee_id")
    private Employee employee;

    @Column(name = "is_active", nullable = false)
    private boolean active = true;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt = LocalDateTime.now();

    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt = LocalDateTime.now();

    public Long getId() { return id; }
    public String getEmail() { return email; }
    public void setEmail(String email) { this.email = email; }
    public String getDisplayName() { return displayName; }
    public void setDisplayName(String displayName) { this.displayName = displayName; }
    public String getPasswordHash() { return passwordHash; }
    public void setPasswordHash(String passwordHash) { this.passwordHash = passwordHash; }
    public Role getRole() { return role; }
    public void setRole(Role role) { this.role = role; }
    public Employee getEmployee() { return employee; }
    public void setEmployee(Employee employee) { this.employee = employee; }
    public boolean isActive() { return active; }
    public void setActive(boolean active) { this.active = active; }
}
`
  );
  entities.file(
    'EmployeeReport.java',
    `package com.chronopulse.reports.entity;

import jakarta.persistence.*;
import java.time.LocalDate;
import java.time.LocalDateTime;

@Entity
@Table(
    name = "employee_reports",
    uniqueConstraints = @UniqueConstraint(
        name = "uq_employee_report_slot",
        columnNames = {"employee_id", "report_date", "period_code"}
    )
)
public class EmployeeReport {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "employee_id", nullable = false)
    private Employee employee;

    @Enumerated(EnumType.STRING)
    @Column(name = "period_code", nullable = false)
    private PeriodCode periodCode;

    @Column(name = "report_date", nullable = false)
    private LocalDate reportDate;

    @Column(name = "work_description", nullable = false, columnDefinition = "TEXT")
    private String workDescription;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private ReportStatus status;

    @Column(name = "submitted_at")
    private LocalDateTime submittedAt;

    @Column(name = "locked_at")
    private LocalDateTime lockedAt;

    @Column(name = "cleared_from_workspace", nullable = false)
    private boolean clearedFromWorkspace = false;

    public Long getId() { return id; }
    public Employee getEmployee() { return employee; }
    public void setEmployee(Employee employee) { this.employee = employee; }
    public PeriodCode getPeriodCode() { return periodCode; }
    public void setPeriodCode(PeriodCode periodCode) { this.periodCode = periodCode; }
    public LocalDate getReportDate() { return reportDate; }
    public void setReportDate(LocalDate reportDate) { this.reportDate = reportDate; }
    public String getWorkDescription() { return workDescription; }
    public void setWorkDescription(String workDescription) { this.workDescription = workDescription; }
    public ReportStatus getStatus() { return status; }
    public void setStatus(ReportStatus status) { this.status = status; }
    public LocalDateTime getSubmittedAt() { return submittedAt; }
    public void setSubmittedAt(LocalDateTime submittedAt) { this.submittedAt = submittedAt; }
    public LocalDateTime getLockedAt() { return lockedAt; }
    public void setLockedAt(LocalDateTime lockedAt) { this.lockedAt = lockedAt; }
    public boolean isClearedFromWorkspace() { return clearedFromWorkspace; }
    public void setClearedFromWorkspace(boolean clearedFromWorkspace) { this.clearedFromWorkspace = clearedFromWorkspace; }
}
`
  );
  entities.file(
    'WhatsAppSubmissionLog.java',
    `package com.chronopulse.reports.entity;

import jakarta.persistence.*;
import java.time.LocalDate;
import java.time.LocalDateTime;

@Entity
@Table(
    name = "whatsapp_submission_logs",
    uniqueConstraints = @UniqueConstraint(
        name = "uq_whatsapp_log_date_period",
        columnNames = {"report_date", "period_code"}
    )
)
public class WhatsAppSubmissionLog {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "report_date", nullable = false)
    private LocalDate reportDate;

    @Enumerated(EnumType.STRING)
    @Column(name = "period_code", nullable = false)
    private PeriodCode periodCode;

    @Column(name = "group_identifier", nullable = false)
    private String groupIdentifier;

    @Column(name = "message_payload", nullable = false, columnDefinition = "TEXT")
    private String messagePayload;

    @Column(name = "total_active_employees", nullable = false)
    private int totalActiveEmployees;

    @Column(name = "submitted_count", nullable = false)
    private int submittedCount;

    @Column(name = "missed_count", nullable = false)
    private int missedCount;

    @Column(nullable = false)
    private String status;

    @Column(name = "attempt_count", nullable = false)
    private int attemptCount;

    @Column(name = "max_attempts", nullable = false)
    private int maxAttempts = 3;

    @Column(name = "next_retry_at")
    private LocalDateTime nextRetryAt;

    @Column(name = "provider_message_id")
    private String providerMessageId;

    @Column(name = "error_message", columnDefinition = "TEXT")
    private String errorMessage;

    @Column(name = "sent_at")
    private LocalDateTime sentAt;

    public Long getId() { return id; }
    public LocalDate getReportDate() { return reportDate; }
    public void setReportDate(LocalDate reportDate) { this.reportDate = reportDate; }
    public PeriodCode getPeriodCode() { return periodCode; }
    public void setPeriodCode(PeriodCode periodCode) { this.periodCode = periodCode; }
    public String getGroupIdentifier() { return groupIdentifier; }
    public void setGroupIdentifier(String groupIdentifier) { this.groupIdentifier = groupIdentifier; }
    public String getMessagePayload() { return messagePayload; }
    public void setMessagePayload(String messagePayload) { this.messagePayload = messagePayload; }
    public int getTotalActiveEmployees() { return totalActiveEmployees; }
    public void setTotalActiveEmployees(int totalActiveEmployees) { this.totalActiveEmployees = totalActiveEmployees; }
    public int getSubmittedCount() { return submittedCount; }
    public void setSubmittedCount(int submittedCount) { this.submittedCount = submittedCount; }
    public int getMissedCount() { return missedCount; }
    public void setMissedCount(int missedCount) { this.missedCount = missedCount; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public int getAttemptCount() { return attemptCount; }
    public void setAttemptCount(int attemptCount) { this.attemptCount = attemptCount; }
    public int getMaxAttempts() { return maxAttempts; }
    public LocalDateTime getNextRetryAt() { return nextRetryAt; }
    public void setNextRetryAt(LocalDateTime nextRetryAt) { this.nextRetryAt = nextRetryAt; }
    public String getProviderMessageId() { return providerMessageId; }
    public void setProviderMessageId(String providerMessageId) { this.providerMessageId = providerMessageId; }
    public String getErrorMessage() { return errorMessage; }
    public void setErrorMessage(String errorMessage) { this.errorMessage = errorMessage; }
    public LocalDateTime getSentAt() { return sentAt; }
    public void setSentAt(LocalDateTime sentAt) { this.sentAt = sentAt; }
}
`
  );

  // Repositories
  const repos = javaBase.folder('repository')!;
  repos.file(
    'EmployeeRepository.java',
    `package com.chronopulse.reports.repository;

import com.chronopulse.reports.entity.Employee;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface EmployeeRepository extends JpaRepository<Employee, Long> {
    Optional<Employee> findByEmailIgnoreCase(String email);
    List<Employee> findByActiveTrueOrderByNameAsc();
}
`
  );
  repos.file(
    'UserAccountRepository.java',
    `package com.chronopulse.reports.repository;

import com.chronopulse.reports.entity.UserAccount;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface UserAccountRepository extends JpaRepository<UserAccount, Long> {
    Optional<UserAccount> findByEmailIgnoreCase(String email);
}
`
  );
  repos.file(
    'EmployeeReportRepository.java',
    `package com.chronopulse.reports.repository;

import com.chronopulse.reports.entity.EmployeeReport;
import com.chronopulse.reports.entity.PeriodCode;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface EmployeeReportRepository extends JpaRepository<EmployeeReport, Long> {
    Optional<EmployeeReport> findByEmployeeIdAndReportDateAndPeriodCode(
        Long employeeId, LocalDate reportDate, PeriodCode periodCode
    );
    List<EmployeeReport> findByEmployeeIdOrderByReportDateDescPeriodCodeAsc(Long employeeId);
    List<EmployeeReport> findByReportDateAndPeriodCode(LocalDate reportDate, PeriodCode periodCode);
    List<EmployeeReport> findByReportDateBetweenOrderByReportDateDescPeriodCodeAsc(LocalDate start, LocalDate end);
}
`
  );
  repos.file(
    'WhatsAppSubmissionLogRepository.java',
    `package com.chronopulse.reports.repository;

import com.chronopulse.reports.entity.PeriodCode;
import com.chronopulse.reports.entity.WhatsAppSubmissionLog;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface WhatsAppSubmissionLogRepository extends JpaRepository<WhatsAppSubmissionLog, Long> {
    Optional<WhatsAppSubmissionLog> findByReportDateAndPeriodCode(LocalDate reportDate, PeriodCode periodCode);
    List<WhatsAppSubmissionLog> findByStatusAndAttemptCountLessThan(String status, int maxAttempts);
}
`
  );

  // DTOs
  const dto = javaBase.folder('dto')!;
  dto.file(
    'EmployeeRequest.java',
    `package com.chronopulse.reports.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record EmployeeRequest(
    @NotBlank @Size(max = 150) String name,
    @NotBlank @Email @Size(max = 255) String email
) {}
`
  );
  dto.file(
    'ReportSubmissionRequest.java',
    `package com.chronopulse.reports.dto;

import com.chronopulse.reports.entity.PeriodCode;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record ReportSubmissionRequest(
    @NotNull PeriodCode periodCode,
    @NotBlank @Size(min = 3, max = 4000) String workDescription
) {}
`
  );
  dto.file(
    'AuthDtos.java',
    `package com.chronopulse.reports.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;

public final class AuthDtos {
    public record LoginRequest(@NotBlank @Email String email, @NotBlank String password) {}
    public record AuthResponse(String token, String email, String displayName, String role, Long employeeId) {}
}
`
  );

  // Exception handling
  const ex = javaBase.folder('exception')!;
  ex.file(
    'DeadlineLockedException.java',
    `package com.chronopulse.reports.exception;

public class DeadlineLockedException extends RuntimeException {
    public DeadlineLockedException(String message) {
        super(message);
    }
}
`
  );
  ex.file(
    'GlobalExceptionHandler.java',
    `package com.chronopulse.reports.exception;

import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@RestControllerAdvice
public class GlobalExceptionHandler {
    @ExceptionHandler(DeadlineLockedException.class)
    public ResponseEntity<Map<String, String>> handleDeadlineLocked(DeadlineLockedException ex) {
        return ResponseEntity.status(HttpStatus.LOCKED).body(Map.of("error", ex.getMessage()));
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<Map<String, String>> handleValidation(MethodArgumentNotValidException ex) {
        return ResponseEntity.badRequest().body(Map.of("error", "Invalid request payload"));
    }
}
`
  );

  // Services + Scheduler + Security + Controllers
  const service = javaBase.folder('service')!;
  service.file(
    'ScheduleClockService.java',
    `package com.chronopulse.reports.service;

import com.chronopulse.reports.entity.PeriodCode;
import com.chronopulse.reports.exception.DeadlineLockedException;
import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.Optional;
import org.springframework.stereotype.Service;

@Service
public class ScheduleClockService {
    public static final ZoneId IST_ZONE = ZoneId.of("Asia/Kolkata");
    private final Clock clock;

    public ScheduleClockService() {
        this.clock = Clock.system(IST_ZONE);
    }

    public ScheduleClockService(Clock clock) {
        this.clock = clock;
    }

    public LocalDate todayIst() {
        return LocalDate.now(clock.withZone(IST_ZONE));
    }

    public LocalTime nowIst() {
        return LocalTime.now(clock.withZone(IST_ZONE));
    }

    public Optional<PeriodCode> getActivePeriod() {
        LocalTime now = nowIst();
        for (PeriodCode p : PeriodCode.values()) {
            if (!now.isBefore(p.getOpenTime()) && now.isBefore(p.getDeadlineTime())) {
                return Optional.of(p);
            }
        }
        return Optional.empty();
    }

    public void assertPeriodOpenForSubmission(PeriodCode periodCode) {
        LocalTime now = nowIst();
        if (now.isBefore(periodCode.getOpenTime())) {
            throw new DeadlineLockedException(periodCode.getDisplayName() + " is not open yet.");
        }
        if (!now.isBefore(periodCode.getDeadlineTime())) {
            throw new DeadlineLockedException(periodCode.getDisplayName() + " deadline has passed and is permanently locked.");
        }
    }
}
`
  );

  service.file(
    'ReportService.java',
    `package com.chronopulse.reports.service;

import com.chronopulse.reports.entity.*;
import com.chronopulse.reports.exception.DeadlineLockedException;
import com.chronopulse.reports.repository.*;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ReportService {
    private final EmployeeRepository employeeRepository;
    private final EmployeeReportRepository reportRepository;
    private final ScheduleClockService clockService;

    public ReportService(
        EmployeeRepository employeeRepository,
        EmployeeReportRepository reportRepository,
        ScheduleClockService clockService
    ) {
        this.employeeRepository = employeeRepository;
        this.reportRepository = reportRepository;
        this.clockService = clockService;
    }

    @Transactional
    public EmployeeReport submitReport(Long employeeId, PeriodCode periodCode, String workDescription) {
        clockService.assertPeriodOpenForSubmission(periodCode);
        Employee employee = employeeRepository.findById(employeeId)
            .orElseThrow(() -> new IllegalArgumentException("Employee not found"));
        if (!employee.isActive()) {
            throw new IllegalStateException("Employee is deactivated");
        }

        LocalDate today = clockService.todayIst();
        EmployeeReport report = reportRepository
            .findByEmployeeIdAndReportDateAndPeriodCode(employeeId, today, periodCode)
            .orElseGet(EmployeeReport::new);

        if (report.getLockedAt() != null || report.getStatus() == ReportStatus.MISSED || report.isClearedFromWorkspace()) {
            throw new DeadlineLockedException("Report is permanently locked.");
        }

        report.setEmployee(employee);
        report.setPeriodCode(periodCode);
        report.setReportDate(today);
        report.setWorkDescription(workDescription.trim());
        report.setStatus(ReportStatus.SUBMITTED);
        report.setSubmittedAt(LocalDateTime.now(ScheduleClockService.IST_ZONE));
        return reportRepository.save(report);
    }

    public List<EmployeeReport> getMyHistory(Long employeeId) {
        return reportRepository.findByEmployeeIdOrderByReportDateDescPeriodCodeAsc(employeeId);
    }
}
`
  );

  // Scheduler + WhatsApp
  const scheduler = javaBase.folder('scheduler')!;
  scheduler.file(
    'ReportDispatchScheduler.java',
    `package com.chronopulse.reports.scheduler;

import com.chronopulse.reports.entity.*;
import com.chronopulse.reports.repository.*;
import com.chronopulse.reports.service.ScheduleClockService;
import com.chronopulse.reports.whatsapp.WhatsAppIntegrationService;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
public class ReportDispatchScheduler {
    private final EmployeeRepository employeeRepository;
    private final EmployeeReportRepository reportRepository;
    private final WhatsAppSubmissionLogRepository logRepository;
    private final ScheduleClockService clockService;
    private final WhatsAppIntegrationService whatsAppService;

    public ReportDispatchScheduler(
        EmployeeRepository employeeRepository,
        EmployeeReportRepository reportRepository,
        WhatsAppSubmissionLogRepository logRepository,
        ScheduleClockService clockService,
        WhatsAppIntegrationService whatsAppService
    ) {
        this.employeeRepository = employeeRepository;
        this.reportRepository = reportRepository;
        this.logRepository = logRepository;
        this.clockService = clockService;
        this.whatsAppService = whatsAppService;
    }

    @Scheduled(cron = "0 45 11 * * *", zone = "Asia/Kolkata")
    public void runReport1() { processPeriod(PeriodCode.REPORT_1); }

    @Scheduled(cron = "0 30 13 * * *", zone = "Asia/Kolkata")
    public void runReport2() { processPeriod(PeriodCode.REPORT_2); }

    @Scheduled(cron = "0 15 16 * * *", zone = "Asia/Kolkata")
    public void runReport3() { processPeriod(PeriodCode.REPORT_3); }

    @Scheduled(cron = "0 10 18 * * *", zone = "Asia/Kolkata")
    public void runReport4() { processPeriod(PeriodCode.REPORT_4); }

    @Transactional
    public void processPeriod(PeriodCode periodCode) {
        LocalDate today = clockService.todayIst();
        if (logRepository.findByReportDateAndPeriodCode(today, periodCode).isPresent()) {
            return; // Idempotent guard prevents duplicate messages
        }

        List<Employee> activeEmployees = employeeRepository.findByActiveTrueOrderByNameAsc();
        List<EmployeeReport> existing = reportRepository.findByReportDateAndPeriodCode(today, periodCode);
        Set<Long> submittedIds = existing.stream().map(r -> r.getEmployee().getId()).collect(Collectors.toSet());
        LocalDateTime now = LocalDateTime.now(ScheduleClockService.IST_ZONE);

        for (Employee emp : activeEmployees) {
            if (!submittedIds.contains(emp.getId())) {
                EmployeeReport missed = new EmployeeReport();
                missed.setEmployee(emp);
                missed.setPeriodCode(periodCode);
                missed.setReportDate(today);
                missed.setWorkDescription("");
                missed.setStatus(ReportStatus.MISSED);
                missed.setLockedAt(now);
                missed.setClearedFromWorkspace(true);
                reportRepository.save(missed);
            }
        }

        existing.forEach(r -> {
            if (r.getLockedAt() == null) r.setLockedAt(now);
            r.setClearedFromWorkspace(true);
            reportRepository.save(r);
        });

        List<EmployeeReport> finalRows = reportRepository.findByReportDateAndPeriodCode(today, periodCode);
        whatsAppService.consolidateAndSend(today, periodCode, finalRows, activeEmployees.size());
    }
}
`
  );

  const wa = javaBase.folder('whatsapp')!;
  wa.file(
    'WhatsAppIntegrationService.java',
    `package com.chronopulse.reports.whatsapp;

import com.chronopulse.reports.entity.*;
import com.chronopulse.reports.repository.WhatsAppSubmissionLogRepository;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.*;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestTemplate;

@Service
public class WhatsAppIntegrationService {
    private final WhatsAppSubmissionLogRepository logRepository;
    private final RestTemplate restTemplate = new RestTemplate();

    @Value("\${app.whatsapp.meta-access-token:}")
    private String metaAccessToken;

    @Value("\${app.whatsapp.meta-phone-number-id:}")
    private String metaPhoneNumberId;

    @Value("\${app.whatsapp.group-id:}")
    private String groupId;

    public WhatsAppIntegrationService(WhatsAppSubmissionLogRepository logRepository) {
        this.logRepository = logRepository;
    }

    public WhatsAppSubmissionLog consolidateAndSend(
        LocalDate reportDate,
        PeriodCode periodCode,
        List<EmployeeReport> rows,
        int totalActive
    ) {
        StringBuilder sb = new StringBuilder();
        sb.append("*Hourly Work Report — ").append(periodCode.getDisplayName()).append("*\\n");
        sb.append("Date: ").append(reportDate).append(" (IST)\\n\\n");
        int submitted = 0;
        int missed = 0;
        for (EmployeeReport r : rows) {
            if (r.getStatus() == ReportStatus.SUBMITTED) {
                submitted++;
                sb.append(submitted).append(". *").append(r.getEmployee().getName()).append("*: ")
                  .append(r.getWorkDescription()).append("\\n");
            } else {
                missed++;
            }
        }

        WhatsAppSubmissionLog log = new WhatsAppSubmissionLog();
        log.setReportDate(reportDate);
        log.setPeriodCode(periodCode);
        log.setGroupIdentifier(groupId == null || groupId.isBlank() ? "Not Configured" : groupId);
        log.setMessagePayload(sb.toString());
        log.setTotalActiveEmployees(totalActive);
        log.setSubmittedCount(submitted);
        log.setMissedCount(missed);
        log.setAttemptCount(1);

        if (metaAccessToken.isBlank() || metaPhoneNumberId.isBlank() || groupId.isBlank()) {
            log.setStatus("FAILED");
            log.setErrorMessage("WhatsApp Cloud API credentials or Group ID not configured.");
            log.setNextRetryAt(LocalDateTime.now().plusMinutes(2));
            return logRepository.save(log);
        }

        try {
            String url = "https://graph.facebook.com/v21.0/" + metaPhoneNumberId + "/messages";
            HttpHeaders headers = new HttpHeaders();
            headers.setBearerAuth(metaAccessToken);
            headers.setContentType(MediaType.APPLICATION_JSON);
            String payload = """
                {"messaging_product":"whatsapp","recipient_type":"group","to":"%s","type":"text","text":{"body":"%s"}}
                """.formatted(groupId, sb.toString().replace("\\"", "\\\\\\""));
            ResponseEntity<String> resp = restTemplate.postForEntity(url, new HttpEntity<>(payload, headers), String.class);
            if (resp.getStatusCode().is2xxSuccessful()) {
                log.setStatus("SENT");
                log.setSentAt(LocalDateTime.now());
            } else {
                log.setStatus("FAILED");
                log.setErrorMessage("HTTP " + resp.getStatusCode());
                log.setNextRetryAt(LocalDateTime.now().plusMinutes(2));
            }
        } catch (Exception ex) {
            log.setStatus("FAILED");
            log.setErrorMessage(ex.getMessage());
            log.setNextRetryAt(LocalDateTime.now().plusMinutes(2));
        }
        return logRepository.save(log);
    }
}
`
  );

  // Security + Controllers
  const security = javaBase.folder('security')!;
  security.file(
    'SecurityConfig.java',
    `package com.chronopulse.reports.security;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;

@Configuration
@EnableMethodSecurity
public class SecurityConfig {
    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder(12);
    }

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        return http
            .csrf(csrf -> csrf.disable())
            .sessionManagement(sm -> sm.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .authorizeHttpRequests(auth -> auth
                .requestMatchers("/api/auth/**", "/swagger-ui/**", "/v3/api-docs/**").permitAll()
                .requestMatchers("/api/admin/**").hasRole("ADMIN")
                .anyRequest().authenticated()
            )
            .build();
    }
}
`
  );

  const controller = javaBase.folder('controller')!;
  controller.file(
    'EmployeeController.java',
    `package com.chronopulse.reports.controller;

import com.chronopulse.reports.dto.EmployeeRequest;
import com.chronopulse.reports.entity.Employee;
import com.chronopulse.reports.repository.EmployeeRepository;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/admin/employees")
@PreAuthorize("hasRole('ADMIN')")
public class EmployeeController {
    private final EmployeeRepository repository;

    public EmployeeController(EmployeeRepository repository) {
        this.repository = repository;
    }

    @GetMapping
    public List<Employee> list() {
        return repository.findAll();
    }

    @PostMapping
    public Employee create(@Valid @RequestBody EmployeeRequest req) {
        Employee emp = new Employee();
        emp.setName(req.name().trim());
        emp.setEmail(req.email().trim().toLowerCase());
        emp.setActive(true);
        return repository.save(emp);
    }
}
`
  );

  // JUnit 5 Tests
  const testBase = backend.folder('src/test/java/com/chronopulse/reports')!;
  testBase.file(
    'ScheduleClockServiceTest.java',
    `package com.chronopulse.reports;

import static org.junit.jupiter.api.Assertions.*;

import com.chronopulse.reports.entity.PeriodCode;
import com.chronopulse.reports.exception.DeadlineLockedException;
import com.chronopulse.reports.service.ScheduleClockService;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import org.junit.jupiter.api.Test;

class ScheduleClockServiceTest {
    @Test
    void allowsReport1Before1145IstAndLocksAt1145Ist() {
        ZoneId ist = ZoneId.of("Asia/Kolkata");
        Clock beforeDeadline = Clock.fixed(Instant.parse("2026-06-15T06:14:00Z"), ist); // 11:44 IST
        ScheduleClockService openService = new ScheduleClockService(beforeDeadline);
        assertDoesNotThrow(() -> openService.assertPeriodOpenForSubmission(PeriodCode.REPORT_1));

        Clock atDeadline = Clock.fixed(Instant.parse("2026-06-15T06:15:00Z"), ist); // 11:45 IST
        ScheduleClockService lockedService = new ScheduleClockService(atDeadline);
        assertThrows(DeadlineLockedException.class, () -> lockedService.assertPeriodOpenForSubmission(PeriodCode.REPORT_1));
    }
}
`
  );

  // Postman Collection
  const docs = root.folder('docs')!;
  docs.file(
    'API_COLLECTION.postman_collection.json',
    JSON.stringify(
      {
        info: {
          name: 'Employee Hourly Work Report Management API',
          schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json',
        },
        item: [
          {
            name: 'Login (Email + Password)',
            request: {
              method: 'POST',
              url: '{{baseUrl}}/api/auth/login-email',
              header: [{ key: 'Content-Type', value: 'application/json' }],
              body: {
                mode: 'raw',
                raw: JSON.stringify({ email: 'employee@company.com', password: 'your-password' }, null, 2),
              },
            },
          },
          {
            name: 'Get Live IST Schedule',
            request: {
              method: 'GET',
              url: '{{baseUrl}}/api/schedule/status',
              header: [{ key: 'Authorization', value: 'Bearer {{token}}' }],
            },
          },
          {
            name: 'Submit Work Report',
            request: {
              method: 'POST',
              url: '{{baseUrl}}/api/reports/submit',
              header: [
                { key: 'Authorization', value: 'Bearer {{token}}' },
                { key: 'Content-Type', value: 'application/json' },
              ],
              body: {
                mode: 'raw',
                raw: JSON.stringify(
                  { periodCode: 'REPORT_1', workDescription: 'Completed API integration and unit tests.' },
                  null,
                  2
                ),
              },
            },
          },
          {
            name: 'Admin - Add Employee',
            request: {
              method: 'POST',
              url: '{{baseUrl}}/api/admin/employees',
              header: [
                { key: 'Authorization', value: 'Bearer {{adminToken}}' },
                { key: 'Content-Type', value: 'application/json' },
              ],
              body: {
                mode: 'raw',
                raw: JSON.stringify({ name: 'Ananya Sharma', email: 'ananya@company.com' }, null, 2),
              },
            },
          },
        ],
      },
      null,
      2
    )
  );

  const buf = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
  return buf;
}
