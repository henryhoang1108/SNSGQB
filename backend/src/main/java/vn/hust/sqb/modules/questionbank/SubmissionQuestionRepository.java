package vn.hust.sqb.modules.questionbank;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

interface SubmissionQuestionRepository extends JpaRepository<SubmissionQuestion, Long> {
    List<SubmissionQuestion> findBySessionIdOrderByPositionAscIdAsc(long sessionId);
}
