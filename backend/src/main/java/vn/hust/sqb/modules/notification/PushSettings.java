package vn.hust.sqb.modules.notification;

import java.util.EnumMap;
import java.util.Map;
import java.util.Objects;
import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import com.fasterxml.jackson.databind.annotation.JsonNaming;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;

@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
public record PushSettings(Boolean pushEnabled, Map<Category, @NotNull @Valid CategorySetting> categories,
                           @Valid QuietHours quietHours, Boolean soundEnabled, Boolean vibrationEnabled) {
    public enum Category { SOCIAL, ACADEMIC, GAMIFICATION, SYSTEM }
    public record CategorySetting(Boolean enabled, String description) {}
    private static final String TIME = "(?:[01][0-9]|2[0-3]):[0-5][0-9]";

    @JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
    public record QuietHours(Boolean enabled, @Pattern(regexp = TIME) String startTime,
                             @Pattern(regexp = TIME) String endTime) {}

    static final PushSettings DEFAULTS = new PushSettings(true, Map.of(
            Category.SOCIAL, new CategorySetting(true, "Tương tác xã hội"),
            Category.ACADEMIC, new CategorySetting(true, "Hoạt động học tập"),
            Category.GAMIFICATION, new CategorySetting(true, "Trò chơi và thành tích"),
            Category.SYSTEM, new CategorySetting(true, "Thông báo hệ thống")),
            new QuietHours(false, "22:00", "07:00"), true, true);

    PushSettings withUpdates(PushSettings updates) {
        var merged = new EnumMap<>(categories);
        if (updates.categories != null) {
            updates.categories.forEach((key, value) -> {
                CategorySetting old = categories.get(key);
                merged.put(key, new CategorySetting(Objects.requireNonNullElse(value.enabled, old.enabled),
                        Objects.requireNonNullElse(value.description, old.description)));
            });
        }
        QuietHours hours = updates.quietHours;
        return new PushSettings(Objects.requireNonNullElse(updates.pushEnabled, pushEnabled), Map.copyOf(merged),
                hours == null ? quietHours : new QuietHours(Objects.requireNonNullElse(hours.enabled, quietHours.enabled),
                        Objects.requireNonNullElse(hours.startTime, quietHours.startTime),
                        Objects.requireNonNullElse(hours.endTime, quietHours.endTime)),
                Objects.requireNonNullElse(updates.soundEnabled, soundEnabled),
                Objects.requireNonNullElse(updates.vibrationEnabled, vibrationEnabled));
    }
}
