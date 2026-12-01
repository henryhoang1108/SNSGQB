package vn.hust.sqb.modules.exam;

import java.util.*;
import vn.hust.sqb.common.exception.BusinessException;
import vn.hust.sqb.common.response.ApiCode;
import vn.hust.sqb.modules.exam.ExamModels.Candidate;
import vn.hust.sqb.modules.exam.ExamModels.Generate;
import vn.hust.sqb.modules.questionbank.SubmissionModels.Difficulty;

final class ExamSelection {
    private ExamSelection() {}
    static final List<Difficulty> LEVELS = List.of(Difficulty.EASY, Difficulty.MEDIUM, Difficulty.HARD, Difficulty.UNCLASSIFIED);
    record Draw(List<Candidate> questions, Map<String, Integer> topicCounts) {}
    private record Cell(Difficulty level, String topic) {}

    static Draw draw(List<Candidate> stock, Generate request, Set<String> activeTopics) {
        int count = request.questionCount() == null ? Math.min(10, stock.size()) : Math.toIntExact(request.questionCount());
        if (count <= 0 || count > stock.size()) throw shortage();
        var levels = new LinkedHashMap<Difficulty, Double>();
        if (request.difficultyDistribution() != null) {
            for (var level : LEVELS) levels.put(level, request.difficultyDistribution().weight(level));
        }
        var difficulty = request.difficultyDistribution() == null ? null : quotas(levels, count);
        var weights = request.topicWeights();
        if (weights != null && !activeTopics.containsAll(weights.keySet())) {
            throw new BusinessException(ApiCode.INVALID_PARAMETER_VALUE, "Chủ đề phải đang hoạt động trong môn đã chọn.");
        }
        var topics = weights == null ? null : quotas(new TreeMap<>(weights), count);
        var shuffled = new ArrayList<>(stock);
        Collections.shuffle(shuffled);
        List<Candidate> selected = new ArrayList<>();
        if (difficulty != null && topics != null) {
            selected = intersect(shuffled, difficulty, topics, count);
        } else {
            var remainingLevels = difficulty == null ? null : new HashMap<>(difficulty);
            var remainingTopics = topics == null ? null : new HashMap<>(topics);
            for (var q : shuffled) {
                if (remainingLevels != null && remainingLevels.get(q.difficulty()) <= 0) continue;
                if (remainingTopics != null && remainingTopics.getOrDefault(q.topicKey(),0) <= 0) continue;
                selected.add(q);
                if (remainingLevels != null) remainingLevels.merge(q.difficulty(), -1, Integer::sum);
                if (remainingTopics != null) remainingTopics.merge(q.topicKey(), -1, Integer::sum);
                if (selected.size() == count) break;
            }
        }
        if (selected.size() != count) throw shortage();
        Collections.shuffle(selected);
        return new Draw(selected, topics);
    }

    private static BusinessException shortage() {
        return new BusinessException(ApiCode.CONSTRAINTS_UNSATISFIED, "Ngân hàng thiếu câu đáp ứng số lượng và ma trận đã chọn.");
    }

    // Largest remainders keep the integer quotas summing to the exam size.
    private static <K> Map<K,Integer> quotas(Map<K,Double> weights, int count) {
        double sum = 0;
        for (Double value : weights.values()) {
            if (value == null || !Double.isFinite(value) || value < 0 || value > 1) {
                throw new BusinessException(ApiCode.INVALID_PARAMETER_VALUE, "Mỗi tỷ lệ phải nằm trong khoảng từ 0 đến 1.");
            }
            sum += value;
        }
        if (Math.abs(sum - 1) > 1e-6) throw new BusinessException(ApiCode.INVALID_PARAMETER_VALUE, "Tổng tỷ lệ phải bằng 1.");
        var result = new LinkedHashMap<K,Integer>();
        var fractions = new LinkedHashMap<K,Double>();
        int remaining = count;
        for (var entry : weights.entrySet()) {
            double exact = count * entry.getValue() / sum;
            int base = (int)Math.floor(exact);
            result.put(entry.getKey(), base);
            fractions.put(entry.getKey(), exact - base);
            remaining -= base;
        }
        fractions.entrySet().stream().sorted(Map.Entry.<K,Double>comparingByValue().reversed()).limit(remaining)
                .forEach(e -> result.merge(e.getKey(),1,Integer::sum));
        return result;
    }

    // A residual path can reassign an earlier choice when a scarce topic needs that difficulty.
    private static List<Candidate> intersect(List<Candidate> stock, Map<Difficulty,Integer> levels, Map<String,Integer> topics, int count) {
        var groups = new LinkedHashMap<Cell,List<Candidate>>();
        for (var q : stock) {
            if (levels.get(q.difficulty()) > 0 && topics.getOrDefault(q.topicKey(),0) > 0)
                groups.computeIfAbsent(new Cell(q.difficulty(), q.topicKey()), k -> new ArrayList<>()).add(q);
        }
        var source = new Node();
        var sink = new Node();
        var levelNodes = new EnumMap<Difficulty,Node>(Difficulty.class);
        var topicNodes = new HashMap<String,Node>();
        var cells = new LinkedHashMap<Cell,Edge>();
        for (var entry : groups.entrySet()) {
            var cell = entry.getKey();
            var level = levelNodes.computeIfAbsent(cell.level(), k -> { var n = new Node(); source.connect(n, levels.get(k)); return n; });
            var topic = topicNodes.computeIfAbsent(cell.topic(), k -> { var n = new Node(); n.connect(sink, topics.get(k)); return n; });
            cells.put(cell, level.connect(topic, entry.getValue().size()));
        }
        int flow = 0;
        while (flow < count) {
            int increment = augment(source,sink);
            if (increment == 0) throw shortage();
            flow += increment;
        }
        var selected = new ArrayList<Candidate>(count);
        cells.forEach((cell,edge) -> selected.addAll(groups.get(cell).subList(0,edge.reverse.capacity)));
        return selected;
    }

    private static final class Node {
        final List<Edge> edges = new ArrayList<>();
        Edge connect(Node to, int capacity) {
            var out = new Edge(to,capacity);
            var back = new Edge(this,0);
            out.reverse = back; back.reverse = out;
            edges.add(out); to.edges.add(back);
            return out;
        }
    }
    private static final class Edge {
        final Node to;
        int capacity;
        Edge reverse;
        Edge(Node to, int capacity) { this.to = to; this.capacity = capacity; }
    }
    private static int augment(Node source, Node sink) {
        var via = new HashMap<Node,Edge>();
        var queue = new ArrayDeque<Node>();
        via.put(source,null);
        queue.add(source);
        while (!queue.isEmpty() && !via.containsKey(sink)) {
            for (var edge : queue.remove().edges) {
                if (edge.capacity > 0 && !via.containsKey(edge.to)) {
                    via.put(edge.to,edge);
                    queue.add(edge.to);
                }
            }
        }
        if (!via.containsKey(sink)) return 0;
        int delta = Integer.MAX_VALUE;
        for (var node = sink; node != source; node = via.get(node).reverse.to) delta = Math.min(delta,via.get(node).capacity);
        for (var node = sink; node != source; node = via.get(node).reverse.to) {
            var edge = via.get(node);
            edge.capacity -= delta; edge.reverse.capacity += delta;
        }
        return delta;
    }
}
