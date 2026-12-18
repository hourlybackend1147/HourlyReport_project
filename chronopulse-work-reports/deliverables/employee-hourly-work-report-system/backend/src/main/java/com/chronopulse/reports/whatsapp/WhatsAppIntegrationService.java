package com.chronopulse.reports.whatsapp;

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

    @Value("${app.whatsapp.meta-access-token:}")
    private String metaAccessToken;

    @Value("${app.whatsapp.meta-phone-number-id:}")
    private String metaPhoneNumberId;

    @Value("${app.whatsapp.group-id:}")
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
        sb.append("*Hourly Work Report — ").append(periodCode.getDisplayName()).append("*\n");
        sb.append("Date: ").append(reportDate).append(" (IST)\n\n");
        int submitted = 0;
        int missed = 0;
        for (EmployeeReport r : rows) {
            if (r.getStatus() == ReportStatus.SUBMITTED) {
                submitted++;
                sb.append(submitted).append(". *").append(r.getEmployee().getName()).append("*: ")
                  .append(r.getWorkDescription()).append("\n");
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
                """.formatted(groupId, sb.toString().replace("\"", "\\\""));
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
