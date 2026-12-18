package com.chronopulse.reports.service;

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
