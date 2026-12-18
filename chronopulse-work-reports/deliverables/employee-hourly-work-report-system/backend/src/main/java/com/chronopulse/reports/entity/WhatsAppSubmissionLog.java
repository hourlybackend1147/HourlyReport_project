package com.chronopulse.reports.entity;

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
