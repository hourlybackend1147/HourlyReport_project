package com.chronopulse.reports.scheduler;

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
