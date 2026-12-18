package com.chronopulse.reports.entity;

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
