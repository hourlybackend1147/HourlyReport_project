package com.chronopulse.reports.dto;

import com.chronopulse.reports.entity.PeriodCode;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record ReportSubmissionRequest(
    @NotNull PeriodCode periodCode,
    @NotBlank @Size(min = 3, max = 4000) String workDescription
) {}
