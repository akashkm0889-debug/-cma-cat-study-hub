
import { useEffect, useMemo, useState } from "react";
import { supabase } from "../lib/supabase";

type Question = {
  id: number;
  chapter_id: string;
  question: string;
  option_a: string;
  option_b: string;
  option_c: string;
  option_d: string;
  correct_answer: string;
  explanation: string | null;
};

type RevisionItem = {
  question: Question;
  selectedAnswer: string;
  answeredAt: string;
  subjectId: string | null;
  chapterId: string | null;
};

type Subject = {
  id: string;
  name: string;
};

type Chapter = {
  id: string;
  subject_id: string;
  name: string;
};

const optionLabels: Record<string, string> = {
  A: "option_a",
  B: "option_b",
  C: "option_c",
  D: "option_d",
};

export default function IncorrectRevision() {
  const [items, setItems] = useState<RevisionItem[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [selectedSubject, setSelectedSubject] = useState("all");
  const [selectedChapter, setSelectedChapter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [expanded, setExpanded] = useState<number[]>([]);

  useEffect(() => {
    loadRevisionData();
  }, []);

  async function loadRevisionData() {
    setLoading(true);
    setError("");

    try {
      const { data: authData, error: authError } =
        await supabase.auth.getUser();

      if (authError) throw authError;

      const user = authData.user;

      if (!user) {
        setError("Please log in to view your incorrect questions.");
        setLoading(false);
        return;
      }

      const [subjectResult, chapterResult, answerResult] =
        await Promise.all([
          supabase.from("mcq_subjects").select("id, name"),
          supabase.from("mcq_chapters").select("id, subject_id, name"),
          supabase
            .from("mcq_student_answers")
            .select(
              "id, session_id, question_id, selected_answer, answered_at"
            )
            .eq("user_id", user.id)
            .eq("is_correct", false)
            .order("answered_at", { ascending: false }),
        ]);

      if (subjectResult.error) throw subjectResult.error;
      if (chapterResult.error) throw chapterResult.error;
      if (answerResult.error) throw answerResult.error;

      const subjectList = (subjectResult.data || []) as Subject[];
      const chapterList = (chapterResult.data || []) as Chapter[];
      const wrongAnswers = answerResult.data || [];

      setSubjects(subjectList);
      setChapters(chapterList);

      if (wrongAnswers.length === 0) {
        setItems([]);
        setLoading(false);
        return;
      }

      // Keep the latest incorrect attempt for each question.
      const latestWrong = new Map<number, (typeof wrongAnswers)[number]>();

      wrongAnswers.forEach((answer) => {
        if (!latestWrong.has(answer.question_id)) {
          latestWrong.set(answer.question_id, answer);
        }
      });

      const uniqueAnswers = Array.from(latestWrong.values());
      const questionIds = uniqueAnswers.map((answer) => answer.question_id);
      const sessionIds = [
        ...new Set(uniqueAnswers.map((answer) => answer.session_id)),
      ];

      const [questionResult, sessionResult] = await Promise.all([
        supabase
          .from("mcq_questions")
          .select(
            "id, chapter_id, question, option_a, option_b, option_c, option_d, correct_answer, explanation"
          )
          .in("id", questionIds),
        supabase
          .from("mcq_practice_sessions")
          .select("id, subject_id, chapter_id")
          .in("id", sessionIds),
      ]);

      if (questionResult.error) throw questionResult.error;
      if (sessionResult.error) throw sessionResult.error;

      const questionMap = new Map<number, Question>(
        ((questionResult.data || []) as Question[]).map((q) => [q.id, q])
      );

      const sessionMap = new Map(
        (sessionResult.data || []).map((session) => [
          session.id,
          session,
        ])
      );

      const revisionItems: RevisionItem[] = uniqueAnswers
        .map((answer) => {
          const question = questionMap.get(answer.question_id);
          const session = sessionMap.get(answer.session_id);

          if (!question) return null;

          return {
            question,
            selectedAnswer: answer.selected_answer,
            answeredAt: answer.answered_at,
            subjectId: session?.subject_id || null,
            chapterId: question.chapter_id || session?.chapter_id || null,
          };
        })
        .filter((item): item is RevisionItem => item !== null);

      setItems(revisionItems);
    } catch (err) {
      console.error("Revision loading error:", err);
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load incorrect questions. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }

  const availableChapters = useMemo(() => {
    return chapters.filter(
      (chapter) =>
        selectedSubject === "all" ||
        chapter.subject_id === selectedSubject
    );
  }, [chapters, selectedSubject]);

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      const subjectMatch =
        selectedSubject === "all" ||
        item.subjectId === selectedSubject;

      const chapterMatch =
        selectedChapter === "all" ||
        item.chapterId === selectedChapter;

      return subjectMatch && chapterMatch;
    });
  }, [items, selectedSubject, selectedChapter]);

  function toggleAnswer(questionId: number) {
    setExpanded((current) =>
      current.includes(questionId)
        ? current.filter((id) => id !== questionId)
        : [...current, questionId]
    );
  }

  function getOptionText(question: Question, answer: string) {
    const key = optionLabels[answer] as keyof Question | undefined;
    return key ? question[key] : "Not available";
  }

  function getSubjectName(subjectId: string | null) {
    return subjects.find((subject) => subject.id === subjectId)?.name ||
      "Subject not available";
  }

  function getChapterName(chapterId: string | null) {
    return chapters.find((chapter) => chapter.id === chapterId)?.name ||
      "Chapter not available";
  }

  if (loading) {
    return (
      <div className="revision-status">
        <div className="revision-spinner" />
        <p>Loading your incorrect questions...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="revision-status revision-error">
        <h2>Unable to load revision questions</h2>
        <p>{error}</p>
        <button onClick={loadRevisionData}>Try Again</button>
      </div>
    );
  }

  return (
    <div className="revision-container">
      <div className="revision-header">
        <div>
          <span className="revision-eyebrow">LEARN FROM YOUR MISTAKES</span>
          <h1>Incorrect Questions Revision</h1>
          <p>Review your mistakes and strengthen your preparation.</p>
        </div>

        <div className="revision-count">
          <strong>{items.length}</strong>
          <span>Questions to revise</span>
        </div>
      </div>

      <div className="revision-filters">
        <label>
          Subject
          <select
            value={selectedSubject}
            onChange={(e) => {
              setSelectedSubject(e.target.value);
              setSelectedChapter("all");
            }}
          >
            <option value="all">All Subjects</option>
            {subjects.map((subject) => (
              <option key={subject.id} value={subject.id}>
                {subject.name}
              </option>
            ))}
          </select>
        </label>

        <label>
          Chapter
          <select
            value={selectedChapter}
            onChange={(e) => setSelectedChapter(e.target.value)}
          >
            <option value="all">All Chapters</option>
            {availableChapters.map((chapter) => (
              <option key={chapter.id} value={chapter.id}>
                {chapter.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="revision-results">
        <div className="revision-results-heading">
          <h2>Your revision list</h2>
          <span>{filteredItems.length} questions</span>
        </div>

        {filteredItems.length === 0 ? (
          <div className="revision-empty">
            <div className="empty-icon">🎉</div>
            <h3>No incorrect questions found</h3>
            <p>
              {items.length === 0
                ? "Great work! You have no incorrect answers recorded yet. Complete some practice sessions to build your revision list."
                : "There are no incorrect questions for this subject or chapter."}
            </p>
          </div>
        ) : (
          filteredItems.map((item, index) => {
            const question = item.question;
            const isExpanded = expanded.includes(question.id);

            return (
              <article className="revision-question" key={question.id}>
                <div className="revision-question-top">
                  <span className="revision-number">
                    Question {index + 1}
                  </span>
                  <span className="wrong-badge">Incorrect</span>
                </div>

                <div className="revision-meta">
                  {getSubjectName(item.subjectId)} ·{" "}
                  {getChapterName(item.chapterId)}
                </div>

                <h3>{question.question}</h3>

                <div className="revision-options">
                  {(["A", "B", "C", "D"] as const).map((letter) => {
                    const optionKey = optionLabels[letter] as keyof Question;
                    const isCorrect = question.correct_answer === letter;
                    const isSelected = item.selectedAnswer === letter;

                    return (
                      <div
                        key={letter}
                        className={`revision-option ${
                          isCorrect ? "correct-option" : ""
                        } ${isSelected ? "selected-option" : ""}`}
                      >
                        <strong>{letter}.</strong>
                        <span>{question[optionKey]}</span>
                        {isCorrect && (
                          <span className="option-tag">Correct answer</span>
                        )}
                        {isSelected && (
                          <span className="option-tag wrong-tag">
                            Your answer
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>

                <button
                  className="show-answer-button"
                  onClick={() => toggleAnswer(question.id)}
                >
                  {isExpanded
                    ? "Hide answer and explanation"
                    : "Show correct answer and explanation"}
                  <span>{isExpanded ? "−" : "+"}</span>
                </button>

                {isExpanded && (
                  <div className="revision-explanation">
                    <div className="answer-summary">
                      <p>
                        <strong>Your answer:</strong>{" "}
                        {item.selectedAnswer} —{" "}
                        {getOptionText(question, item.selectedAnswer)}
                      </p>
                      <p>
                        <strong>Correct answer:</strong>{" "}
                        {question.correct_answer} —{" "}
                        {getOptionText(question, question.correct_answer)}
                      </p>
                    </div>

                    <div className="explanation-box">
                      <strong>Explanation</strong>
                      <p>
                        {question.explanation ||
                          "No explanation is available for this question."}
                      </p>
                    </div>
                  </div>
                )}
              </article>
            );
          })
        )}
      </div>

      <button className="revision-refresh" onClick={loadRevisionData}>
        ↻ Refresh revision list
      </button>

      <style>{`
        .revision-container {
          max-width: 1050px;
          margin: 0 auto;
          padding: 28px 18px 50px;
          color: #172033;
        }

        .revision-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 20px;
          flex-wrap: wrap;
          margin-bottom: 28px;
        }

        .revision-eyebrow {
          color: #5268d8;
          font-size: 12px;
          font-weight: 800;
          letter-spacing: 1.4px;
        }

        .revision-header h1 {
          font-size: clamp(25px, 4vw, 34px);
          margin: 8px 0;
        }

        .revision-header p {
          color: #64748b;
          margin: 0;
        }

        .revision-count {
          background: #eef2ff;
          border: 1px solid #dce3ff;
          border-radius: 16px;
          padding: 16px 22px;
          display: flex;
          flex-direction: column;
          text-align: center;
        }

        .revision-count strong {
          font-size: 30px;
          color: #4056c7;
        }

        .revision-count span {
          font-size: 12px;
          color: #526079;
        }

        .revision-filters {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 14px;
          padding: 18px;
          background: #f8fafc;
          border: 1px solid #e2e8f0;
          border-radius: 16px;
          margin-bottom: 28px;
        }

        .revision-filters label {
          display: flex;
          flex-direction: column;
          gap: 8px;
          font-size: 13px;
          font-weight: 700;
        }

        .revision-filters select {
          width: 100%;
          padding: 12px;
          border: 1px solid #cbd5e1;
          border-radius: 10px;
          background: white;
          color: #172033;
          font-size: 14px;
        }

        .revision-results-heading {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          margin-bottom: 16px;
        }

        .revision-results-heading h2 {
          font-size: 20px;
          margin: 0;
        }

        .revision-results-heading span {
          color: #64748b;
          font-size: 13px;
        }

        .revision-question {
          background: white;
          border: 1px solid #e2e8f0;
          border-radius: 16px;
          padding: 20px;
          margin-bottom: 16px;
          box-shadow: 0 3px 12px rgba(15, 23, 42, 0.04);
        }

        .revision-question-top {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 10px;
        }

        .revision-number {
          font-size: 13px;
          font-weight: 800;
          color: #475569;
        }

        .wrong-badge {
          background: #fee2e2;
          color: #b91c1c;
          padding: 5px 10px;
          border-radius: 20px;
          font-size: 11px;
          font-weight: 800;
        }

        .revision-meta {
          color: #64748b;
          font-size: 12px;
          margin-top: 12px;
        }

        .revision-question h3 {
          font-size: 16px;
          line-height: 1.65;
          margin: 12px 0 18px;
          white-space: pre-wrap;
        }

        .revision-options {
          display: grid;
          gap: 9px;
        }

        .revision-option {
          display: flex;
          align-items: flex-start;
          gap: 9px;
          flex-wrap: wrap;
          padding: 12px;
          border: 1px solid #e2e8f0;
          border-radius: 10px;
          background: #f8fafc;
          font-size: 14px;
          line-height: 1.5;
        }

        .revision-option strong {
          min-width: 20px;
        }

        .revision-option span:nth-child(2) {
          flex: 1;
          min-width: 120px;
          white-space: pre-wrap;
        }

        .correct-option {
          border-color: #86cda1;
          background: #f0fdf4;
        }

        .selected-option {
          border-color: #f0a0a0;
          background: #fff5f5;
        }

        .option-tag {
          font-size: 10px;
          font-weight: 800;
          color: #15803d;
          background: #dcfce7;
          padding: 4px 7px;
          border-radius: 6px;
        }

        .wrong-tag {
          color: #b91c1c;
          background: #fee2e2;
        }

        .show-answer-button {
          width: 100%;
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-top: 16px;
          padding: 13px 15px;
          border: 0;
          border-radius: 10px;
          background: #eef2ff;
          color: #354bb2;
          font-weight: 800;
          font-size: 13px;
          cursor: pointer;
          text-align: left;
        }

        .show-answer-button span {
          font-size: 20px;
        }

        .revision-explanation {
          margin-top: 14px;
        }

        .answer-summary {
          background: #f8fafc;
          border-radius: 10px;
          padding: 12px 15px;
          margin-bottom: 12px;
        }

        .answer-summary p {
          font-size: 13px;
          line-height: 1.6;
          margin: 5px 0;
        }

        .explanation-box {
          background: #fffbeb;
          border-left: 4px solid #f59e0b;
          border-radius: 8px;
          padding: 15px;
        }

        .explanation-box strong {
          color: #92400e;
          font-size: 13px;
        }

        .explanation-box p {
          color: #78350f;
          font-size: 14px;
          line-height: 1.7;
          white-space: pre-wrap;
          margin-bottom: 0;
        }

        .revision-empty,
        .revision-status {
          text-align: center;
          padding: 45px 20px;
          background: #f8fafc;
          border: 1px solid #e2e8f0;
          border-radius: 16px;
        }

        .empty-icon {
          font-size: 42px;
        }

        .revision-empty h3 {
          margin-bottom: 8px;
        }

        .revision-empty p,
        .revision-status p {
          color: #64748b;
          line-height: 1.6;
        }

        .revision-error {
          color: #991b1b;
          background: #fff7f7;
        }

        .revision-status button,
        .revision-refresh {
          padding: 11px 18px;
          border: 0;
          border-radius: 9px;
          background: #4056c7;
          color: white;
          font-weight: 700;
          cursor: pointer;
        }

        .revision-refresh {
          display: block;
          margin: 24px auto 0;
        }

        .revision-spinner {
          width: 28px;
          height: 28px;
          border: 3px solid #dbe3ff;
          border-top-color: #4056c7;
          border-radius: 50%;
          animation: revision-spin 0.8s linear infinite;
          margin: 0 auto 12px;
        }

        @keyframes revision-spin {
          to { transform: rotate(360deg); }
        }

        @media (max-width: 600px) {
          .revision-filters {
            grid-template-columns: 1fr;
          }

          .revision-question {
            padding: 15px;
          }

          .revision-header {
            align-items: flex-start;
          }
        }
      `}</style>
    </div>
  );
                           }
                  
