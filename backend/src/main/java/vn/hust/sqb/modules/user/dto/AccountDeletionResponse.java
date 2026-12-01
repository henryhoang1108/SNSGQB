package vn.hust.sqb.modules.user.dto;

import java.time.Instant;

public record AccountDeletionResponse(Instant scheduledFor, boolean canCancel) {
    public static AccountDeletionResponse forSchedule(Instant deadline) {
        return new AccountDeletionResponse(deadline, deadline != null && deadline.isAfter(Instant.now()));
    }
}
