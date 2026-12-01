package vn.hust.sqb.modules.questionbank;

import java.util.List;
import vn.hust.sqb.modules.questionbank.ReviewModels.Item;
import vn.hust.sqb.modules.questionbank.SubmissionModels.Option;

final class ReviewQuality {
    private ReviewQuality() {}

    static String question(List<Option> options) {
        int correct = 0, longestOther = 0, correctCount = 0;
        for (var option : options) {
            if (option.text() == null || option.text().isBlank()) return null;
            int length = option.text().strip().length();
            if (Boolean.TRUE.equals(option.isCorrect())) { correct = length; correctCount++; }
            else longestOther = Math.max(longestOther, length);
        }
        return correctCount == 1 && longestOther > 0 && correct >= longestOther * 2 && correct - longestOther >= 16
                ? "Đáp án đúng dài nổi bật so với các lựa chọn còn lại." : null;
    }

    static String session(List<Item> items) {
        int total = 0;
        int[] counts = new int[4];
        for (var item : items) {
            var options = item.options();
            if (options.size() != 4 || options.stream().filter(o -> Boolean.TRUE.equals(o.isCorrect())).count() != 1) continue;
            total++;
            for (int i = 0; i < 4; i++) if (Boolean.TRUE.equals(options.get(i).isCorrect())) counts[i]++;
        }
        for (int i = 0; total >= 3 && i < 4; i++) {
            if (counts[i] >= 0.7 * total) return "Vị trí %d là đáp án đúng ở %d/%d câu có bốn lựa chọn.".formatted(i + 1,counts[i],total);
        }
        return null;
    }
}
