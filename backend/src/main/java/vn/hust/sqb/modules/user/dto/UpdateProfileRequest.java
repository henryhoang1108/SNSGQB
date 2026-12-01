package vn.hust.sqb.modules.user.dto;

import java.time.LocalDate;

import jakarta.validation.constraints.PastOrPresent;
import jakarta.validation.constraints.Size;
import org.hibernate.validator.constraints.URL;
import vn.hust.sqb.modules.user.Gender;

public record UpdateProfileRequest(
        @Size(max = 100) String fullName,
        @URL(regexp = "https?://.+") String avatarUrl,
        @URL(regexp = "https?://.+") String coverUrl,
        @Size(max = 500) String bio,
        String timezone,
        Gender gender,
        @PastOrPresent LocalDate dateOfBirth) {
}
