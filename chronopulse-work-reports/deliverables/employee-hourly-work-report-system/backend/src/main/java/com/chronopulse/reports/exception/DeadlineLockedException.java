package com.chronopulse.reports.exception;

public class DeadlineLockedException extends RuntimeException {
    public DeadlineLockedException(String message) {
        super(message);
    }
}
