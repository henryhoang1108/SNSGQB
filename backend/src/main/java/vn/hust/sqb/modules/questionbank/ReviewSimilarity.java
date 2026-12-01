package vn.hust.sqb.modules.questionbank;

import java.math.BigInteger;
import java.text.Normalizer;
import java.util.*;
import java.util.regex.Pattern;
import vn.hust.sqb.modules.questionbank.SubmissionModels.Option;

final class ReviewSimilarity {
    private ReviewSimilarity() {}
    private static final Pattern SPACE = Pattern.compile("\\s+", Pattern.UNICODE_CHARACTER_CLASS);
    record Fingerprint(long id, Long sessionId, long subjectId, String text, Set<String> trigrams,
                       List<String> images, List<String> choices, List<String> answers,
                       String pHash, double[] textEmbedding, double[] imageEmbedding) {}
    record Hit(String kind, String tier, Double score, Integer distance, String media) {}

    static Fingerprint fingerprint(long id, Long session, long subject, String content, List<String> images, List<Option> options,
                                   String correctAnswer, String hash, double[] textEmbedding, double[] imageEmbedding) {
        String text = normalize(content);
        var choices = new ArrayList<String>();
        var answers = new ArrayList<String>();
        for (var o : ReviewModels.withAnswerKeys(options, correctAnswer)) {
            String identity = normalize(o.text()) + "\u001f" + Objects.toString(o.mediaUrl(), Objects.toString(o.mediaId(),""));
            choices.add(identity);
            if (Boolean.TRUE.equals(o.isCorrect())) answers.add(identity);
        }
        Collections.sort(choices);
        Collections.sort(answers);
        var trigrams = new HashSet<String>();
        String padded = "  " + text + " ";
        for (int i = 0; i + 3 <= padded.length(); i++) trigrams.add(padded.substring(i,i+3));
        return new Fingerprint(id, session, subject, text, trigrams, images, choices, answers, hash, textEmbedding, imageEmbedding);
    }

    private static String normalize(String content) {
        return SPACE.matcher(Normalizer.normalize(Objects.toString(content,""), Normalizer.Form.NFKC)
                .strip().toLowerCase(Locale.ROOT)).replaceAll(" ");
    }

    static Hit compare(Fingerprint a, Fingerprint b) {
        if (!a.text().isEmpty() && a.text().equals(b.text()) && a.images().equals(b.images()) &&
                a.choices().equals(b.choices()) && !a.answers().isEmpty() && !b.answers().isEmpty()) {
            return new Hit(a.answers().equals(b.answers()) ? "EXACT" : "ANSWER_CONFLICT","RULE_BASED",null,null,null);
        }
        Integer distance = hamming(a.pHash(),b.pHash());
        if (distance != null && distance <= 5 && !a.images().isEmpty() && !b.images().isEmpty()) {
            return new Hit("SIMILAR","P_HASH",null,distance,b.images().getFirst());
        }
        long overlap = a.trigrams().stream().filter(b.trigrams()::contains).count();
        double score = (double) overlap / (a.trigrams().size() + b.trigrams().size() - overlap);
        if (!a.text().isEmpty() && !b.text().isEmpty() && score >= 0.75) return new Hit("SIMILAR","TRIGRAM",score,null,null);
        score = cosine(a.textEmbedding(),b.textEmbedding());
        if (score >= 0.90) return new Hit("SIMILAR","TEXT_EMBEDDING",score,null,null);
        score = cosine(a.imageEmbedding(),b.imageEmbedding());
        return score >= 0.90 ? new Hit("SIMILAR","IMAGE_EMBEDDING",score,null,null) : null;
    }

    private static Integer hamming(String a, String b) {
        if (a == null || b == null || a.length() != b.length() || a.isEmpty()) return null;
        int radix = a.length() == 64 && a.matches("[01]+") && b.matches("[01]+") ? 2 : 16;
        try { return new BigInteger(a,radix).xor(new BigInteger(b,radix)).bitCount(); }
        catch (NumberFormatException ignored) { return null; }
    }

    private static double cosine(double[] a, double[] b) {
        if (a == null || b == null || a.length != b.length) return 0;
        double dot = 0, left = 0, right = 0;
        for (int i = 0; i < a.length; i++) { dot += a[i]*b[i]; left += a[i]*a[i]; right += b[i]*b[i]; }
        return left == 0 || right == 0 ? 0 : Math.min(1, dot / Math.sqrt(left * right));
    }
}
