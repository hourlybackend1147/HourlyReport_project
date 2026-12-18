package com.chronopulse.reports.repository;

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
