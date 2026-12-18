package com.chronopulse.reports.repository;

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
