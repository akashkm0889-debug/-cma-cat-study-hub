
import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";

type Question = {
  id: number;
  chapter_id: string;
  question: string;
  option_a: string;
  option_b: string;
  option_c: string;
  option_d: string;
  correct_answer?: string;
  explanation?: string | null;
};

type WrongAnswer = {
  question_id: number;
  session_id: string;
};

type RetryQuestion = Question & {
  selectedAnswer?: string;
  checked?: boolean;
};

export default function IncorrectRetry() {
  const [questions, setQuestions] = useState<RetryQuestion[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedAnswer, setSelectedAnswer] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [sessionId, setSessionId] = useState("");
  const [userId, setUserId] = useState("");
  const [started, setStarted] = useState(false);
  const [finished, setFinished] = useState(false);
  const [score, setScore] = useState(0);
  const [answered, setAnswered] = useState(0);

  useEffect(() => {
    loadQuestions();
  }, []);

  async function loadQuestions() {
    setLoading(true);
    setError("");

    try {
      const { data: authData, error: authError } =
        await supabase.auth.getUser();

      if (authError) throw authError;
      if (!authData.user) {
        throw new Error("Please log in to retry incorrect questions.");
      }

      const user = authData.user;
      setUserId(user.id);

      const { data: wrongAnswers, error: answerError } =
        await supabase
          .from("mcq_student_answers")
          .select("question_id, session_id")
          .eq("user_id", user.id)
          .eq("is_correct", false);

      if (answerError) throw answerError;

      const uniqueIds = [
        ...new Set(
          ((wrongAnswers || []) as WrongAnswer[]).map(
            (answer) => answer.question_id
          )
        ),
      ];

      if (uniqueIds.length === 0) {
        setQuestions([]);
        return;
      }

      const { data: questionData, error: questionError } =
        await supabase
          .from("mcq_questions")
          .select(
            "id, chapter_id, question, option_a, option_b, option_c, option_d, correct_answer, explanation"
          )
          .in("id", uniqueIds);

      if (questionError) throw questionError;

      const shuffled = [...((questionData || []) as Question[])];

      for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
      }

      setQuestions(shuffled);
    } catch (err) {
      console.error(err);
      setError(
        err instanceof Error ? err.message : "Unable to load questions."
      );
    } finally {
      setLoading(false);
    }
  }

  async function startRetry() {
    if (!userId || questions.length === 0) return;

    setSaving(true);
    setError("");

    try {
      const { data: session, error: sessionError } =
        await supabase
          .from("mcq_practice_sessions")
          .insert({
            user_id: userId,
            subject_id: null,
            chapter_id: null,
            total_questions: questions.length,
            correct_answers: 0,
          })
          .select("id")
          .single();

      if (sessionError) throw sessionError;

      setSessionId(session.id);
      setCurrentIndex(0);
      setSelectedAnswer("");
      setScore(0);
      setAnswered(0);
      setStarted(true);
    } catch (err) {
      console.error(err);
      setError(
        err instanceof Error
          ? err.message
          : "Could not start retry session."
      );
    } finally {
      setSaving(false);
    }
  }

  const currentQuestion = questions[currentIndex];

  async function submitAnswer() {
    if (!currentQuestion || !selectedAnswer || !sessionId) return;

    setSaving(true);
    setError("");

    const isCorrect =
      selectedAnswer === currentQuestion.correct_answer;

    try {
      const { error: insertError } = await supabase
        .from("mcq_student_answers")
        .insert({
          session_id: sessionId,
          user_id: userId,
          question_id: currentQuestion.id,
          selected_answer: selectedAnswer,
          is_correct: isCorrect,
        });

      if (insertError) throw insertError;

      const newScore = score + (isCorrect ? 1 : 0);
      const newAnswered = answered + 1;

      setScore(newScore);
      setAnswered(newAnswered);

      setQuestions((previous) =>
        previous.map((question, index) =>
          index === currentIndex
            ? {
                ...question,
                selectedAnswer,
                checked: true,
              }
            : question
        )
      );

      if (newAnswered === questions.length) {
        const { error: updateError } = await supabase
          .from("mcq_practice_sessions")
          .update({
            correct_answers: newScore,
            completed_at: new Date().toISOString(),
          })
          .eq("id", sessionId)
          .eq("user_id", userId);

        if (updateError) throw updateError;
      }
    } catch (err) {
      console.error(err);
      setError(
        err instanceof Error
          ? err.message
          : "Could not save your answer. Please try again."
      );
    } finally {
      setSaving(false);
    }
  }

  function nextQuestion() {
    if (currentIndex + 1 >= questions.length) {
      setFinished(true);
      return;
    }

    setCurrentIndex((index) => index + 1);
    setSelectedAnswer("");
  }

  async function restartRetry() {
    setQuestions([]);
    setCurrentIndex(0);
    setSelectedAnswer("");
    setStarted(false);
    setFinished(false);
    setScore(0);
    setAnswered(0);
    setSessionId("");
    await loadQuestions();
  }

  if (loading) {
    return <div className="retry-status">Loading incorrect questions...</div>;
  }

  if (error && questions.length === 0) {
    return (
      <div className="retry-status retry-error">
        <h2>Unable to load retry quiz</h2>
        <p>{error}</p>
        <button onClick={loadQuestions}>Try Again</button>
      </div>
    );
  }

  const accuracy =
    answered > 0 ? Math.round((score / answered) * 100) : 0;

  return (
    <div className="retry-container">
      <header className="retry-header">
        <span>LEARN FROM YOUR MISTAKES</span>
        <h1>Retry Incorrect Questions</h1>
        <p>Try again and improve your accuracy.</p>
      </header>

      {!started && !finished && (
        <section className="retry-start">
          <div className="retry-icon">🔄</div>
          <h2>Your retry practice</h2>
          <strong className="retry-total">{questions.length}</strong>
          <p>Previously incorrect questions available</p>

          {questions.length > 0 ? (
            <button onClick={startRetry} disabled={saving}>
              {saving ? "Starting..." : "Start Retry Practice"}
            </button>
          ) : (
            <p className="retry-success">
              🎉 No incorrect questions available. Keep up the good work!
            </p>
          )}
        </section>
      )}

      {started && !finished && currentQuestion && (
        <section className="retry-quiz">
          <div className="retry-progress">
            <span>
              Question {currentIndex + 1} of {questions.length}
            </span>
            <span>
              Correct: {score}
            </span>
          </div>

          <div className="retry-progress-track">
            <div
              style={{
                width: `${((currentIndex + 1) / questions.length) * 100}%`,
              }}
            />
          </div>

          <h2>{currentQuestion.question}</h2>

          <div className="retry-options">
            {(["A", "B", "C", "D"] as const).map((letter) => {
              const optionKey = `option_${letter.toLowerCase()}` as
                | "option_a"
                | "option_b"
                | "option_c"
                | "option_d";

              const isCorrect =
                currentQuestion.correct_answer === letter;

              const isSelected = selectedAnswer === letter;
              const checked = currentQuestion.checked;

              return (
                <button
                  key={letter}
                  className={`retry-option ${
                    isSelected ? "retry-selected" : ""
                  } ${
                    checked && isCorrect ? "retry-correct" : ""
                  } ${
                    checked && isSelected && !isCorrect
                      ? "retry-wrong"
                      : ""
                  }`}
                  disabled={!!checked || saving}
                  onClick={() => setSelectedAnswer(letter)}
                >
                  <strong>{letter}.</strong>
                  <span>{currentQuestion[optionKey]}</span>
                  {checked && isCorrect && <b>✓</b>}
                  {checked && isSelected && !isCorrect && <b>✕</b>}
                </button>
              );
            })}
          </div>

          {!currentQuestion.checked ? (
            <button
              className="retry-main-button"
              onClick={submitAnswer}
              disabled={!selectedAnswer || saving}
            >
              {saving ? "Saving..." : "Submit Answer"}
            </button>
          ) : (
            <div className="retry-feedback">
              <h3>
                {currentQuestion.selectedAnswer ===
                currentQuestion.correct_answer
                  ? "Correct! 🎉"
                  : "Not quite. Keep learning! 💪"}
              </h3>

              <p>
                <strong>Correct answer:</strong>{" "}
                {currentQuestion.correct_answer}
              </p>

              <div className="retry-explanation">
                <strong>Explanation</strong>
                <p>
                  {currentQuestion.explanation ||
                    "No explanation is available."}
                </p>
              </div>

              <button
                className="retry-main-button"
                onClick={nextQuestion}
              >
                {currentIndex + 1 === questions.length
                  ? "View Results"
                  : "Next Question"}
              </button>
            </div>
          )}

          {error && <p className="retry-error-message">{error}</p>}
        </section>
      )}

      {finished && (
        <section className="retry-results">
          <div className="retry-icon">🏆</div>
          <h2>Retry Practice Completed!</h2>

          <div className="retry-stats">
            <div>
              <strong>{answered}</strong>
              <span>Attempted</span>
            </div>
            <div>
              <strong>{score}</strong>
              <span>Correct</span>
            </div>
            <div>
              <strong>{accuracy}%</strong>
              <span>Accuracy</span>
            </div>
          </div>

          <p>Your new answers have been saved successfully.</p>

          <button
            className="retry-main-button"
            onClick={restartRetry}
          >
            Retry Again
          </button>
        </section>
      )}

      <style>{`
        .retry-container {
          max-width: 850px;
          margin: 0 auto;
          padding: 30px 18px 55px;
          color: #172033;
        }

        .retry-header {
          margin-bottom: 28px;
        }

        .retry-header > span {
          color: #5268d8;
          font-size: 12px;
          font-weight: 800;
          letter-spacing: 1.3px;
        }

        .retry-header h1 {
          font-size: clamp(25px, 4vw, 34px);
          margin: 9px 0;
        }

        .retry-header p {
          color: #64748b;
        }

        .retry-start,
        .retry-results,
        .retry-quiz {
          padding: 25px;
          background: white;
          border: 1px solid #e2e8f0;
          border-radius: 18px;
          box-shadow: 0 4px 16px rgba(15, 23, 42, .05);
        }

        .retry-start,
        .retry-results {
          text-align: center;
        }

        .retry-icon {
          font-size: 42px;
          margin-bottom: 12px;
        }

        .retry-total {
          display: block;
          font-size: 48px;
          color: #4056c7;
        }

        .retry-start p {
          color: #64748b;
        }

        .retry-start button,
        .retry-main-button,
        .retry-status button {
          padding: 13px 22px;
          border: 0;
          border-radius: 10px;
          background: #4056c7;
          color: white;
          font-weight: 800;
          cursor: pointer;
          margin-top: 15px;
        }

        button:disabled {
          opacity: .55;
          cursor: not-allowed;
        }

        .retry-progress {
          display: flex;
          justify-content: space-between;
          gap: 12px;
          color: #64748b;
          font-size: 13px;
          font-weight: 700;
        }

        .retry-progress-track {
          height: 8px;
          border-radius: 20px;
          background: #e2e8f0;
          overflow: hidden;
          margin: 12px 0 25px;
        }

        .retry-progress-track div {
          height: 100%;
          background: #5268d8;
          transition: width .2s;
        }

        .retry-quiz h2 {
          font-size: 18px;
          line-height: 1.7;
          white-space: pre-wrap;
          margin-bottom: 22px;
        }

        .retry-options {
          display: grid;
          gap: 11px;
        }

        .retry-option {
          width: 100%;
          display: flex;
          gap: 10px;
          align-items: flex-start;
          padding: 14px;
          border: 1px solid #dbe2ea;
          border-radius: 11px;
          background: #f8fafc;
          text-align: left;
          color: #172033;
          font-size: 14px;
          line-height: 1.5;
          cursor: pointer;
        }

        .retry-option span {
          flex: 1;
          white-space: pre-wrap;
        }

        .retry-selected {
          border: 2px solid #5268d8;
          background: #eef2ff;
        }

        .retry-correct {
          border: 2px solid #16a34a;
          background: #f0fdf4;
        }

        .retry-wrong {
          border: 2px solid #dc2626;
          background: #fef2f2;
        }

        .retry-main-button {
          width: 100%;
          margin-top: 20px;
        }

        .retry-feedback {
          margin-top: 22px;
          padding: 16px;
          background: #f8fafc;
          border-radius: 12px;
        }

        .retry-feedback h3 {
          margin-top: 0;
        }

        .retry-explanation {
          text-align: left;
          padding: 14px;
          background: #fffbeb;
          border-left: 4px solid #f59e0b;
          border-radius: 8px;
        }

        .retry-explanation p {
          line-height: 1.7;
          white-space: pre-wrap;
        }

        .retry-stats {
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          gap: 12px;
          margin: 25px 0;
        }

        .retry-stats div {
          padding: 16px 8px;
          border-radius: 12px;
          background: #eef2ff;
          display: flex;
          flex-direction: column;
          gap: 6px;
        }

        .retry-stats strong {
          color: #4056c7;
          font-size: 27px;
        }

        .retry-stats span {
          font-size: 12px;
          color: #64748b;
        }

        .retry-status {
          padding: 45px 20px;
          text-align: center;
          color: #64748b;
        }

        .retry-error,
        .retry-error-message {
          color: #b91c1c;
        }

        .retry-success {
          color: #15803d !important;
        }

        @media (max-width: 500px) {
          .retry-quiz,
          .retry-start,
          .retry-results {
            padding: 17px;
          }

          .retry-stats {
            gap: 7px;
          }
        }
      `}</style>
    </div>
  );
            }
            
