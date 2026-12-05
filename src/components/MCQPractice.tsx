
import { useEffect, useMemo, useState } from "react";
import { supabase } from "../lib/supabase";

type Subject = {
  id: string;
  name: string;
  sort_order: number;
};

type Chapter = {
  id: string;
  subject_id: string;
  name: string;
  sort_order: number;
};

type Question = {
  id: number;
  chapter_id: string;
  question: string;
  option_a: string;
  option_b: string;
  option_c: string;
  option_d: string;
  correct_answer: "A" | "B" | "C" | "D";
  explanation: string | null;
  section: string | null;
};

type DisplayOption = {
  label: "A" | "B" | "C" | "D";
  originalAnswer: "A" | "B" | "C" | "D";
  text: string;
};

type PracticeQuestion = Question & {
  displayOptions: DisplayOption[];
};

type AnswerReview = {
  questionId: number;
  selectedAnswer: string;
  displayedAnswer: string;
};

const shuffle = <T,>(items: T[]): T[] => {
  const result = [...items];

  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }

  return result;
};

function prepareQuestion(question: Question): PracticeQuestion {
  const shuffled = shuffle([
    { originalAnswer: "A" as const, text: question.option_a },
    { originalAnswer: "B" as const, text: question.option_b },
    { originalAnswer: "C" as const, text: question.option_c },
    { originalAnswer: "D" as const, text: question.option_d },
  ]);

  const labels = ["A", "B", "C", "D"] as const;

  return {
    ...question,
    displayOptions: shuffled.map((option, index) => ({
      label: labels[index],
      originalAnswer: option.originalAnswer,
      text: option.text,
    })),
  };
}

export default function MCQPractice() {
  const [userId, setUserId] = useState("");
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [subjectId, setSubjectId] = useState("");
  const [chapterId, setChapterId] = useState("all");
  const [questionCount, setQuestionCount] = useState("10");

  const [questions, setQuestions] = useState<PracticeQuestion[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedAnswer, setSelectedAnswer] = useState("");
  const [correctCount, setCorrectCount] = useState(0);
  const [sessionId, setSessionId] = useState("");
  const [answerReview, setAnswerReview] = useState<AnswerReview[]>([]);

  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [finished, setFinished] = useState(false);

  const currentQuestion = questions[currentIndex];
  const answered = selectedAnswer !== "";

  const isCorrect =
    answered && selectedAnswer === currentQuestion?.correct_answer;

  const progress = useMemo(() => {
    if (!questions.length) return 0;

    return Math.round(
      ((currentIndex + (answered ? 1 : 0)) / questions.length) * 100
    );
  }, [currentIndex, answered, questions.length]);

  useEffect(() => {
    async function initialise() {
      setLoading(true);
      setError("");

      const { data: authData, error: authError } =
        await supabase.auth.getUser();

      if (authError || !authData.user) {
        window.location.href = `${import.meta.env.BASE_URL}login/`;
        return;
      }

      setUserId(authData.user.id);

      const { data, error: subjectError } = await supabase
        .from("mcq_subjects")
        .select("id, name, sort_order")
        .order("sort_order", { ascending: true });

      if (subjectError) {
        setError(subjectError.message);
      } else {
        setSubjects(data || []);
      }

      setLoading(false);
    }

    initialise();
  }, []);

  useEffect(() => {
    async function loadChapters() {
      if (!subjectId) {
        setChapters([]);
        return;
      }

      const { data, error: chapterError } = await supabase
        .from("mcq_chapters")
        .select("id, subject_id, name, sort_order")
        .eq("subject_id", subjectId)
        .order("sort_order", { ascending: true });

      if (chapterError) {
        setError(chapterError.message);
      } else {
        setChapters(data || []);
      }

      setChapterId("all");
    }

    loadChapters();
  }, [subjectId]);

  async function fetchQuestions(): Promise<Question[]> {
    const selectedChapters =
      chapterId === "all"
        ? chapters.map((chapter) => chapter.id)
        : [chapterId];

    if (!selectedChapters.length) return [];

    let allQuestions: Question[] = [];
    let from = 0;
    const pageSize = 1000;

    while (true) {
      const { data, error: questionError } = await supabase
        .from("mcq_questions")
        .select(
          "id, chapter_id, question, option_a, option_b, option_c, option_d, correct_answer, explanation, section"
        )
        .in("chapter_id", selectedChapters)
        .order("id", { ascending: true })
        .range(from, from + pageSize - 1);

      if (questionError) throw questionError;

      const page = (data || []) as Question[];
      allQuestions = allQuestions.concat(page);

      if (page.length < pageSize) break;

      from += pageSize;
    }

    return allQuestions;
  }

  async function startPractice() {
    if (!subjectId || !chapters.length) {
      setError("Please select a paper first.");
      return;
    }

    setStarting(true);
    setError("");

    try {
      const availableQuestions = await fetchQuestions();

      if (!availableQuestions.length) {
        setError("No questions were found for this selection.");
        setStarting(false);
        return;
      }

      const selectedQuestions = shuffle(availableQuestions);

      const finalQuestions =
        questionCount === "all"
          ? selectedQuestions
          : selectedQuestions.slice(0, Number(questionCount));

      const { data: session, error: sessionError } = await supabase
        .from("mcq_practice_sessions")
        .insert({
          user_id: userId,
          subject_id: subjectId,
          chapter_id: chapterId === "all" ? null : chapterId,
          total_questions: finalQuestions.length,
          correct_answers: 0,
        })
        .select("id")
        .single();

      if (sessionError) throw sessionError;

      setSessionId(session.id);

      const preparedQuestions = finalQuestions.map(prepareQuestion);

      setQuestions(preparedQuestions);
      setCurrentIndex(0);
      setSelectedAnswer("");
      setCorrectCount(0);
      setAnswerReview([]);
      setFinished(false);
    } catch (err: any) {
      setError(err.message || "Unable to start practice.");
    }

    setStarting(false);
  }

  async function chooseAnswer(option: string) {
    if (answered || !currentQuestion || saving) return;

    setSaving(true);
    setError("");

    const correct = option === currentQuestion.correct_answer;

    const { error: answerError } = await supabase
      .from("mcq_student_answers")
      .insert({
        session_id: sessionId,
        user_id: userId,
        question_id: currentQuestion.id,
        selected_answer: option,
        is_correct: correct,
      });

    if (answerError) {
      setError(answerError.message);
      setSaving(false);
      return;
    }

    setSelectedAnswer(option);

    const selectedDisplayOption = currentQuestion.displayOptions.find(
      (item) => item.originalAnswer === option
    );

    setAnswerReview((previous) => [
      ...previous,
      {
        questionId: currentQuestion.id,
        selectedAnswer: option,
        displayedAnswer: selectedDisplayOption?.label || option,
      },
    ]);

    if (correct) {
      setCorrectCount((previous) => previous + 1);
    }

    setSaving(false);
  }

  async function finishPractice(finalScore: number) {
    const { error: updateError } = await supabase
      .from("mcq_practice_sessions")
      .update({
        correct_answers: finalScore,
        completed_at: new Date().toISOString(),
      })
      .eq("id", sessionId);

    if (updateError) {
      setError(updateError.message);
      return;
    }

    setFinished(true);
  }

  async function nextQuestion() {
    if (!answered) return;

    if (currentIndex === questions.length - 1) {
      const finalScore = correctCount;
      await finishPractice(finalScore);
      return;
    }

    setCurrentIndex((previous) => previous + 1);
    setSelectedAnswer("");
  }

  function resetPractice() {
    setQuestions([]);
    setCurrentIndex(0);
    setSelectedAnswer("");
    setCorrectCount(0);
    setAnswerReview([]);
    setSessionId("");
    setFinished(false);
    setError("");
  }

  if (loading) {
    return (
      <div className="mcq-loading">
        <div className="mcq-spinner" />
        <p>Preparing your study space...</p>
      </div>
    );
  }

  const optionEntries: DisplayOption[] =
    currentQuestion?.displayOptions || [];

  return (
    <section className="mcq-app">
      <style>{`
        .mcq-app {
          max-width: 900px;
          margin: 0 auto;
          padding: 22px 14px 90px;
          color: #172033;
        }
        .mcq-app * { box-sizing: border-box; }
        .mcq-hero {
          background: linear-gradient(135deg,#142b55,#2457a6);
          color: white;
          border-radius: 20px;
          padding: 25px 22px;
          margin-bottom: 20px;
        }
        .mcq-hero small {
          color: #c8dcff;
          font-weight: 700;
          letter-spacing: 1.5px;
        }
        .mcq-hero h2 { margin: 9px 0; font-size: 27px; }
        .mcq-hero p { margin: 0; color: #e1eaff; line-height: 1.6; }
        .mcq-panel {
          background: white;
          border: 1px solid #e5eaf2;
          border-radius: 17px;
          padding: 20px;
          box-shadow: 0 8px 25px rgba(20,43,85,.06);
        }
        .mcq-panel h3 { margin: 0 0 7px; font-size: 19px; }
        .mcq-muted { color: #69758a; font-size: 14px; line-height: 1.6; }
        .mcq-field { margin-top: 19px; }
        .mcq-field label {
          display: block;
          font-size: 13px;
          font-weight: 700;
          margin-bottom: 8px;
          color: #34415a;
        }
        .mcq-field select {
          width: 100%;
          min-height: 48px;
          border: 1px solid #d8dfeb;
          border-radius: 11px;
          padding: 10px 12px;
          background: #fff;
          color: #172033;
          font-size: 15px;
        }
        .mcq-counts {
          display: grid;
          grid-template-columns: repeat(3,1fr);
          gap: 9px;
        }
        .mcq-count {
          border: 1px solid #d8dfeb;
          border-radius: 10px;
          background: white;
          padding: 12px 5px;
          font-weight: 700;
          color: #34415a;
          cursor: pointer;
        }
        .mcq-count.active {
          border-color: #2457a6;
          background: #edf4ff;
          color: #17458f;
        }
        .mcq-primary {
          border: 0;
          border-radius: 12px;
          background: #2457a6;
          color: white;
          padding: 15px 18px;
          width: 100%;
          font-size: 15px;
          font-weight: 700;
          cursor: pointer;
          margin-top: 22px;
        }
        .mcq-primary:disabled { opacity: .55; cursor: not-allowed; }
        .mcq-error {
          margin-top: 14px;
          background: #fff1f1;
          border: 1px solid #ffd2d2;
          color: #a52828;
          padding: 12px;
          border-radius: 10px;
          font-size: 13px;
        }
        .mcq-progress-head {
          display: flex;
          justify-content: space-between;
          gap: 10px;
          color: #64718a;
          font-size: 13px;
          margin-bottom: 9px;
        }
        .mcq-progress {
          height: 8px;
          background: #e9eef6;
          border-radius: 20px;
          overflow: hidden;
          margin-bottom: 22px;
        }
        .mcq-progress > div {
          height: 100%;
          background: #2d70c8;
          transition: width .2s;
        }
        .mcq-question-meta {
          display: flex;
          flex-wrap: wrap;
          gap: 8px;
          margin-bottom: 14px;
        }
        .mcq-tag {
          background: #edf4ff;
          color: #2457a6;
          padding: 6px 10px;
          border-radius: 30px;
          font-size: 12px;
          font-weight: 700;
        }
        .mcq-question {
          font-size: 19px;
          line-height: 1.65;
          font-weight: 650;
          white-space: pre-wrap;
          margin: 10px 0 22px;
        }
        .mcq-option {
          display: flex;
          align-items: flex-start;
          gap: 12px;
          width: 100%;
          text-align: left;
          border: 1px solid #dfe5ee;
          border-radius: 12px;
          background: white;
          padding: 14px;
          margin: 10px 0;
          cursor: pointer;
          color: #253149;
          font-size: 15px;
          line-height: 1.55;
        }
        .mcq-option:disabled { cursor: default; opacity: 1; }
        .mcq-option .letter {
          flex: 0 0 29px;
          height: 29px;
          border-radius: 8px;
          background: #edf1f7;
          display: grid;
          place-items: center;
          font-weight: 800;
          color: #34415a;
        }
        .mcq-option.correct {
          border-color: #21a366;
          background: #edfff5;
        }
        .mcq-option.correct .letter { background: #21a366; color: white; }
        .mcq-option.wrong {
          border-color: #dc5555;
          background: #fff1f1;
        }
        .mcq-option.wrong .letter { background: #dc5555; color: white; }
        .mcq-feedback {
          border-radius: 12px;
          padding: 15px;
          margin-top: 18px;
          line-height: 1.6;
          font-size: 14px;
        }
        .mcq-feedback.good { background: #edfff5; border: 1px solid #b8edcf; }
        .mcq-feedback.bad { background: #fff5ed; border: 1px solid #ffdbbd; }
        .mcq-feedback strong { display: block; margin-bottom: 5px; }
        .mcq-next { margin-top: 17px; }
        .mcq-stats {
          display: grid;
          grid-template-columns: repeat(3,1fr);
          gap: 10px;
          margin: 18px 0;
        }
        .mcq-stat {
          background: #f3f6fb;
          border-radius: 12px;
          padding: 14px 8px;
          text-align: center;
        }
        .mcq-stat strong { display: block; font-size: 22px; color: #194b91; }
        .mcq-stat span { color: #68758b; font-size: 12px; }
        .mcq-loading { text-align: center; padding: 55px 15px; color: #69758a; }
        .mcq-spinner {
          width: 30px; height: 30px; margin: 0 auto 12px;
          border: 3px solid #dce5f2; border-top-color: #2457a6;
          border-radius: 50%; animation: mcqspin .8s linear infinite;
        }
        @keyframes mcqspin { to { transform: rotate(360deg); } }

        .mcq-review {
          margin-top: 28px;
          border-top: 1px solid #e5eaf2;
          padding-top: 22px;
        }
        .mcq-review > h3 {
          margin: 0 0 7px;
          font-size: 21px;
        }
        .mcq-review-card {
          border: 1px solid #e1e7f0;
          border-radius: 14px;
          padding: 16px;
          margin: 14px 0;
          background: #fff;
        }
        .mcq-review-number {
          display: flex;
          justify-content: space-between;
          align-items: center;
          flex-wrap: wrap;
          gap: 10px;
          font-weight: 800;
          color: #34415a;
        }
        .mcq-review-correct {
          color: #16834c;
          background: #edfff5;
          padding: 5px 10px;
          border-radius: 20px;
          font-size: 12px;
        }
        .mcq-review-wrong {
          color: #bd3434;
          background: #fff1f1;
          padding: 5px 10px;
          border-radius: 20px;
          font-size: 12px;
        }
        .mcq-review-question {
          font-weight: 650;
          line-height: 1.6;
          white-space: pre-wrap;
          margin: 13px 0;
        }
        .mcq-review-answer {
          font-size: 14px;
          line-height: 1.6;
          margin: 6px 0;
        }
        .mcq-review-options {
          background: #f7f9fc;
          border-radius: 10px;
          padding: 10px 13px;
          margin-top: 12px;
        }
        .mcq-review-options p {
          margin: 7px 0;
          line-height: 1.5;
          font-size: 14px;
        }
        .mcq-review-explanation {
          background: #fff7e8;
          border-left: 4px solid #e69a26;
          border-radius: 8px;
          padding: 12px;
          margin-top: 12px;
          line-height: 1.6;
          font-size: 14px;
        }
        .mcq-review-explanation p {
          margin: 6px 0 0;
          white-space: pre-wrap;
        }
        @media(max-width:520px) {
          .mcq-app { padding: 15px 10px 85px; }
          .mcq-hero { padding: 21px 18px; }
          .mcq-hero h2 { font-size: 24px; }
          .mcq-panel { padding: 16px; }
          .mcq-question { font-size: 17px; }
          .mcq-review-card { padding: 13px; }
        }
      `}</style>

      <div className="mcq-hero">
        <small>CMA-CAT STUDY HUB</small>
        <h2>MCQ Practice</h2>
        <p>Strengthen your concepts with focused, chapter-wise practice.</p>
      </div>

      {!questions.length && !finished && (
        <div className="mcq-panel">
          <h3>Set up your practice</h3>
          <p className="mcq-muted">
            Choose your paper, select a chapter and decide how many questions
            you want to attempt.
          </p>

          <div className="mcq-field">
            <label htmlFor="mcq-subject">Select paper</label>
            <select
              id="mcq-subject"
              value={subjectId}
              onChange={(e) => setSubjectId(e.target.value)}
            >
              <option value="">Choose a paper</option>
              {subjects.map((subject) => (
                <option key={subject.id} value={subject.id}>
                  {subject.name}
                </option>
              ))}
            </select>
          </div>

          <div className="mcq-field">
            <label htmlFor="mcq-chapter">Select chapter</label>
            <select
              id="mcq-chapter"
              value={chapterId}
              onChange={(e) => setChapterId(e.target.value)}
              disabled={!subjectId}
            >
              <option value="all">All chapters in this paper</option>
              {chapters.map((chapter) => (
                <option key={chapter.id} value={chapter.id}>
                  {chapter.name}
                </option>
              ))}
            </select>
          </div>

          <div className="mcq-field">
            <label>Number of questions</label>
            <div className="mcq-counts">
              {["10", "20", "30", "50", "all"].map((count) => (
                <button
                  type="button"
                  key={count}
                  className={`mcq-count ${questionCount === count ? "active" : ""}`}
                  onClick={() => setQuestionCount(count)}
                >
                  {count === "all" ? "All" : count}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            className="mcq-primary"
            onClick={startPractice}
            disabled={!subjectId || starting}
          >
            {starting ? "Preparing questions..." : "Start Practice"}
          </button>

          {error && <div className="mcq-error">{error}</div>}
        </div>
      )}

      {questions.length > 0 && !finished && currentQuestion && (
        <div className="mcq-panel">
          <div className="mcq-progress-head">
            <span>
              Question {currentIndex + 1} of {questions.length}
            </span>
            <span>{progress}% completed</span>
          </div>

          <div className="mcq-progress">
            <div style={{ width: `${progress}%` }} />
          </div>

          <div className="mcq-question-meta">
            <span className="mcq-tag">Practice Mode</span>
            <span className="mcq-tag">
              {chapters.find(
                (chapter) => chapter.id === currentQuestion.chapter_id
              )?.name || "CMA-CAT"}
            </span>
          </div>

          <div className="mcq-question">{currentQuestion.question}</div>

          {optionEntries.map((option) => {
            const chosen = selectedAnswer === option.originalAnswer;

            const correctOption =
              currentQuestion.correct_answer === option.originalAnswer;

            let optionClass = "mcq-option";

            if (answered && correctOption) {
              optionClass += " correct";
            } else if (answered && chosen && !correctOption) {
              optionClass += " wrong";
            }

            return (
              <button
                type="button"
                key={option.label}
                className={optionClass}
                disabled={answered || saving}
                onClick={() => chooseAnswer(option.originalAnswer)}
              >
                <span className="letter">{option.label}</span>
                <span>{option.text}</span>
              </button>
            );
          })}

          {answered && (
            <>
              <div className={`mcq-feedback ${isCorrect ? "good" : "bad"}`}>
                <strong>
                  {isCorrect
                    ? "Correct answer!"
                    : "Not quite. Keep learning!"}
                </strong>

                {isCorrect
                  ? "Well done. You selected the right option."
                  : `Correct answer: ${
                      currentQuestion.displayOptions.find(
                        (option) =>
                          option.originalAnswer ===
                          currentQuestion.correct_answer
                      )?.label || currentQuestion.correct_answer
                    }`}

                {currentQuestion.explanation && (
                  <p>
                    <strong>Explanation</strong>
                    {currentQuestion.explanation}
                  </p>
                )}
              </div>

              <button
                type="button"
                className="mcq-primary mcq-next"
                onClick={nextQuestion}
              >
                {currentIndex === questions.length - 1
                  ? "Finish Practice"
                  : "Next Question"}
              </button>
            </>
          )}

          {error && <div className="mcq-error">{error}</div>}
        </div>
      )}

      {finished && (
        <div className="mcq-panel">
          <h3>Practice completed!</h3>
          <p className="mcq-muted">
            Great effort. Here is your performance for this session.
          </p>

          <div className="mcq-stats">
            <div className="mcq-stat">
              <strong>{questions.length}</strong>
              <span>Attempted</span>
            </div>

            <div className="mcq-stat">
              <strong>{correctCount}</strong>
              <span>Correct</span>
            </div>

            <div className="mcq-stat">
              <strong>
                {questions.length
                  ? Math.round((correctCount / questions.length) * 100)
                  : 0}%
              </strong>
              <span>Accuracy</span>
            </div>
          </div>

          <div className="mcq-review">
            <h3>Review All Answers</h3>
            <p className="mcq-muted">
              Review your responses, correct answers and explanations.
            </p>

            {questions.map((question, index) => {
              const review = answerReview.find(
                (item) => item.questionId === question.id
              );

              const chosen = review?.selectedAnswer || "";

              const isQuestionCorrect =
                chosen !== "" && chosen === question.correct_answer;

              const correctDisplayOption = question.displayOptions.find(
                (option) => option.originalAnswer === question.correct_answer
              );

              const options: DisplayOption[] = question.displayOptions;

              return (
                <div className="mcq-review-card" key={question.id}>
                  <div className="mcq-review-number">
                    <span>Question {index + 1}</span>

                    <span
                      className={
                        isQuestionCorrect
                          ? "mcq-review-correct"
                          : "mcq-review-wrong"
                      }
                    >
                      {isQuestionCorrect ? "Correct" : "Incorrect"}
                    </span>
                  </div>

                  <p className="mcq-review-question">
                    {question.question}
                  </p>

                  <p className="mcq-review-answer">
                    <strong>Your answer:</strong>{" "}
                    {review?.displayedAnswer || "Not recorded"}
                  </p>

                  <p className="mcq-review-answer">
                    <strong>Correct answer:</strong>{" "}
                    {correctDisplayOption?.label || question.correct_answer}
                  </p>

                  <div className="mcq-review-options">
                    {options.map((option) => (
                      <p key={option.label}>
                        <strong>{option.label}:</strong> {option.text}

                        {option.originalAnswer === question.correct_answer && (
                          <span> ✓ Correct answer</span>
                        )}

                        {option.originalAnswer === chosen &&
                          option.originalAnswer !== question.correct_answer && (
                            <span> ← Your answer</span>
                          )}
                      </p>
                    ))}
                  </div>

                  {question.explanation && (
                    <div className="mcq-review-explanation">
                      <strong>Explanation</strong>
                      <p>{question.explanation}</p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <button
            type="button"
            className="mcq-primary"
            onClick={resetPractice}
          >
            Start Another Practice
          </button>
        </div>
      )}
    </section>
  );
}
