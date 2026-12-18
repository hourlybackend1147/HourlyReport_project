package com.chronopulse.reports.entity;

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
