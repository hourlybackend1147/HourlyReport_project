package com.chronopulse.reports.service;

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
