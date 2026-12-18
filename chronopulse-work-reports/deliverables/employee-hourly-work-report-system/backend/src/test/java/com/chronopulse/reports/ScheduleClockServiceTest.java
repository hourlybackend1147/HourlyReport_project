package com.chronopulse.reports;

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
