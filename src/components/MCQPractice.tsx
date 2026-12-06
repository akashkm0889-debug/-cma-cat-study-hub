
import { useEffect, useMemo, useRef, useState } from "react";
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
  section: string | null;
};

type DisplayOption = {
  label: "A" | "B" | "C" | "D";
  originalAnswer: "A" | "B" | "C" | "D";
  text: string;
};

type PracticeQuestion = Question & {
  displayOptions: DisplayOption[];
  correct_answer?: "A" | "B" | "C" | "D";
  explanation?: string | null;
};

type AnswerReview = {
  questionId: number;
  selectedAnswer: string;
  displayedAnswer: string;
};

type TimerMode = "none" | "total" | "question";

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

function formatTime(seconds: number) {
  const safe = Math.max(0, seconds);
  const minutes = Math.floor(safe / 60);
  const remaining = safe % 60;

  return `${String(minutes).padStart(2, "0")}:${String(
    remaining
  ).padStart(2, "0")}`;
}

export default function MCQPractice() {
  const [userId, setUserId] = useState("");
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [subjectId, setSubjectId] = useState("");
  const [chapterId, setChapterId] = useState("all");
  const [questionCount, setQuestionCount] = useState("10");

  const [timerMode, setTimerMode] = useState<TimerMode>("none");
  const [totalTimeChoice, setTotalTimeChoice] = useState("20");
  const [customTotalMinutes, setCustomTotalMinutes] = useState("20");
  const [questionTimeChoice, setQuestionTimeChoice] = useState("60");
  const [customQuestionSeconds, setCustomQuestionSeconds] =
    useState("60");
const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [isBookmarked, setIsBookmarked] = useState(false);
const [bookmarkBusy, setBookmarkBusy] = useState(false);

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

  const timeoutLock = useRef(false);

  const currentQuestion = questions[currentIndex];
  const answered = selectedAnswer !== "";

  const isCorrect =
    answered && selectedAnswer === currentQuestion?.correct_answer;

  const totalSeconds = Math.max(
    60,
    Number(customTotalMinutes || totalTimeChoice) * 60
  );

  const questionSeconds = Math.max(
    5,
    Number(customQuestionSeconds || questionTimeChoice)
  );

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
 
// Check whether the current question is bookmarked.
useEffect(() => {
  async function checkBookmark() {
    if (!userId || !currentQuestion?.id) {
      setIsBookmarked(false);
      return;
    }

    const { data, error } = await supabase
      .from("mcq_student_bookmarks")
      .select("id")
      .eq("user_id", userId)
      .eq("question_id", currentQuestion.id)
      .maybeSingle();

    if (error) {
      setError(error.message);
      return;
    }

    setIsBookmarked(!!data);
  }

  checkBookmark();
}, [userId, currentQuestion?.id]);

// Add or remove the current question bookmark.
async function toggleBookmark() {
  if (!userId || !currentQuestion || bookmarkBusy) return;

  setBookmarkBusy(true);
  setError("");

  if (isBookmarked) {
    const { error } = await supabase
      .from("mcq_student_bookmarks")
      .delete()
      .eq("user_id", userId)
      .eq("question_id", currentQuestion.id);

    if (error) {
      setError(error.message);
    } else {
      setIsBookmarked(false);
    }
  } else {
    const { error } = await supabase
      .from("mcq_student_bookmarks")
      .insert({
        user_id: userId,
        question_id: currentQuestion.id,
      });

    if (error) {
      setError(error.message);
    } else {
      setIsBookmarked(true);
    }
  }

  setBookmarkBusy(false);
}
    
  // Run the selected countdown.
  useEffect(() => {
    if (
      !questions.length ||
      finished ||
      timerMode === "none" ||
      saving ||
      remainingSeconds <= 0
    ) {
      return;
    }

    const interval = window.setInterval(() => {
      setRemainingSeconds((previous) =>
        previous <= 1 ? 0 : previous - 1
      );
    }, 1000);

    return () => window.clearInterval(interval);
  }, [
    questions.length,
    finished,
    timerMode,
    saving,
    currentIndex,
    remainingSeconds,
  ]);

  async function fetchQuestions(): Promise<Question[]> {
    const selectedChapters =
      chapterId === "all"
        ? chapters.map((chapter) => chapter.id)
        : [chapterId];

    if (!selectedChapters.length) return [];

    const { data, error: questionError } = await supabase.rpc(
      "get_practice_questions",
      {
        p_chapter_ids: selectedChapters,
        p_limit: null,
      }
    );

    if (questionError) throw questionError;

    return (data || []) as Question[];
  }

  async function startPractice() {
    if (!subjectId || !chapters.length) {
      setError("Please select a paper first.");
      return;
    }

    if (
      timerMode === "total" &&
      (!Number.isFinite(totalSeconds) || totalSeconds < 60)
    ) {
      setError("Please enter a valid total time.");
      return;
    }

    if (
      timerMode === "question" &&
      (!Number.isFinite(questionSeconds) || questionSeconds < 5)
    ) {
      setError("Please enter a valid question time.");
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
      timeoutLock.current = false;

      if (timerMode === "total") {
        setRemainingSeconds(totalSeconds);
      } else if (timerMode === "question") {
        setRemainingSeconds(questionSeconds);
      } else {
        setRemainingSeconds(0);
      }
    } catch (err: any) {
      setError(err.message || "Unable to start practice.");
    }

    setStarting(false);
  }

  async function chooseAnswer(option: string) {
    if (answered || !currentQuestion || saving || timeoutLock.current) {
      return;
    }

    setSaving(true);
    setError("");

    const { data: answerData, error: answerError } = await supabase.rpc(
      "submit_practice_answer",
      {
        p_session_id: sessionId,
        p_question_id: currentQuestion.id,
        p_selected_answer: option,
      }
    );

    if (answerError) {
      setError(answerError.message);
      setSaving(false);
      return;
    }

    const answerResult = Array.isArray(answerData)
      ? answerData[0]
      : answerData;

    if (!answerResult) {
      setError("The server did not return the answer result. Please try again.");
      setSaving(false);
      return;
    }

    const correct = answerResult.is_correct === true;

    setQuestions((previous) =>
      previous.map((question) =>
        question.id === currentQuestion.id
          ? {
              ...question,
              correct_answer: answerResult.correct_answer,
              explanation: answerResult.explanation,
            }
          : question
      )
    );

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

  async function finishPractice() {
    const { data, error: finishError } = await supabase.rpc(
      "finish_practice_session",
      {
        p_session_id: sessionId,
      }
    );

    if (finishError) {
      setError(finishError.message);
      return;
    }

    const finishResult = Array.isArray(data) ? data[0] : data;

    if (!finishResult) {
      setError("The server did not return the completed practice result.");
      return;
    }

    setCorrectCount(Number(finishResult.correct_answers) || 0);
    setFinished(true);
    setRemainingSeconds(0);
  }

  // Automatically record an unanswered question as incorrect.
  async function skipTimedOutQuestion() {
    if (
      !currentQuestion ||
      answered ||
      saving ||
      timeoutLock.current ||
      finished
    ) {
      return;
    }

    timeoutLock.current = true;
    setSaving(true);
    setError("");

    const { data: answerData, error: answerError } = await supabase.rpc(
      "submit_practice_answer",
      {
        p_session_id: sessionId,
        p_question_id: currentQuestion.id,
        p_selected_answer: null,
      }
    );

    if (answerError) {
      setError(answerError.message);
      timeoutLock.current = false;
      setSaving(false);
      return;
    }

    const answerResult = Array.isArray(answerData)
      ? answerData[0]
      : answerData;

    if (!answerResult) {
      setError("The server did not return the timed-out answer result.");
      timeoutLock.current = false;
      setSaving(false);
      return;
    }

    setQuestions((previous) =>
      previous.map((question) =>
        question.id === currentQuestion.id
          ? {
              ...question,
              correct_answer: answerResult.correct_answer,
              explanation: answerResult.explanation,
            }
          : question
      )
    );

    setAnswerReview((previous) => [ 
      ...previous,
      {
        questionId: currentQuestion.id,
        selectedAnswer: "",
        displayedAnswer: "Not answered - Time expired",
      },
    ]);

    setSaving(false);

    if (currentIndex === questions.length - 1) {
      await finishPractice();
      return;
    }

    setCurrentIndex((previous) => previous + 1);
    setSelectedAnswer("");
    setRemainingSeconds(questionSeconds);
    timeoutLock.current = false;
  }

  // Automatically submit the session when the total timer expires.
  async function submitOnTotalTimeout() {
    if (saving || timeoutLock.current || finished) return;

    timeoutLock.current = true;
    setSaving(true);
    setError("");

    const recordedIds = new Set(
      answerReview.map((item) => item.questionId)
    );

    const unansweredQuestions = questions.filter(
      (question) => !recordedIds.has(question.id)
    );

    if (unansweredQuestions.length) {
      const recordedResults: Array<{
        questionId: number;
        correct_answer: "A" | "B" | "C" | "D";
        explanation: string | null;
      }> = [];

      for (const question of unansweredQuestions) {
        const { data, error: submitError } = await supabase.rpc(
          "submit_practice_answer",
          {
            p_session_id: sessionId,
            p_question_id: question.id,
            p_selected_answer: null,
          }
        );

        if (submitError) {
          setError(submitError.message);
          timeoutLock.current = false;
          setSaving(false);
          return;
        }

        const result = Array.isArray(data) ? data[0] : data;

        if (!result) {
          setError("The server did not return a result for an unanswered question.");
          timeoutLock.current = false;
          setSaving(false);
          return;
        }

        recordedResults.push({
          questionId: question.id,
          correct_answer: result.correct_answer,
          explanation: result.explanation,
        });
      }

      setQuestions((previous) =>
        previous.map((question) => {
          const result = recordedResults.find(
            (item) => item.questionId === question.id
          );

          return result
            ? {
                ...question,
                correct_answer: result.correct_answer,
                explanation: result.explanation,
              }
            : question;
        })
      );

      setAnswerReview((previous) => [
        ...previous,
        ...unansweredQuestions.map((question) => ({
          questionId: question.id,
          selectedAnswer: "",
          displayedAnswer: "Not answered - Total time expired",
        })),
      ]);
    }

    setSaving(false);
    await finishPractice();
  }

  // React to countdown reaching zero.
  useEffect(() => {
    if (
      !questions.length ||
      finished ||
      saving ||
      remainingSeconds !== 0 ||
      timerMode === "none"
    ) {
      return;
    }

    if (timerMode === "total") {
      void submitOnTotalTimeout();
    } else if (timerMode === "question") {
      void skipTimedOutQuestion();
    }
  }, [
    remainingSeconds,
    timerMode,
    questions.length,
    currentIndex,
    finished,
    saving,
  ]);

  async function nextQuestion() {
    if (!answered || saving) return;

    if (currentIndex === questions.length - 1) {
      await finishPractice();
      return;
    }

    setCurrentIndex((previous) => previous + 1);
    setSelectedAnswer("");
    timeoutLock.current = false;

    if (timerMode === "question") {
      setRemainingSeconds(questionSeconds);
    }
  }

  function resetPractice() {
    setQuestions([]);
    setCurrentIndex(0);
    setSelectedAnswer("");
    setCorrectCount(0);
    setAnswerReview([]);
    setSessionId("");
    setFinished(false);
    setRemainingSeconds(0);
    setError("");
    timeoutLock.current = false;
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

  const timerWarning = remainingSeconds <= 10;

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
        .mcq-field select,
        .mcq-field input {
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
        .mcq-review > h3 { margin: 0 0 7px; font-size: 21px; }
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
        .mcq-timer {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 12px;
          padding: 13px 15px;
          margin-bottom: 18px;
          border-radius: 12px;
          background: #edf4ff;
          color: #17458f;
          font-weight: 800;
        }
        .mcq-timer strong { font-size: 23px; font-variant-numeric: tabular-nums; }
        .mcq-timer.warning {
          background: #fff0f0;
          color: #bd2929;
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

          <div className="mcq-field">
            <label htmlFor="mcq-timer-mode">Practice timer</label>
            <select
              id="mcq-timer-mode"
              value={timerMode}
              onChange={(e) => setTimerMode(e.target.value as TimerMode)}
            >
              <option value="none">Untimed Practice</option>
              <option value="total">Total Countdown Timer</option>
              <option value="question">Per-Question Timer</option>
            </select>
          </div>

          {timerMode === "total" && (
            <>
              <div className="mcq-field">
                <label htmlFor="mcq-total-time">Total time limit</label>
                <select
                  id="mcq-total-time"
                  value={totalTimeChoice}
                  onChange={(e) => {
                    setTotalTimeChoice(e.target.value);
                    if (e.target.value !== "custom") {
                      setCustomTotalMinutes(e.target.value);
                    }
                  }}
                >
                  <option value="10">10 minutes</option>
                  <option value="20">20 minutes</option>
                  <option value="30">30 minutes</option>
                  <option value="60">60 minutes</option>
                  <option value="custom">Custom time</option>
                </select>
              </div>

              {totalTimeChoice === "custom" && (
                <div className="mcq-field">
                  <label htmlFor="mcq-custom-total">Custom minutes</label>
                  <input
                    id="mcq-custom-total"
                    type="number"
                    min="1"
                    max="600"
                    value={customTotalMinutes}
                    onChange={(e) => setCustomTotalMinutes(e.target.value)}
                  />
                </div>
              )}
            </>
          )}

          {timerMode === "question" && (
            <>
              <div className="mcq-field">
                <label htmlFor="mcq-question-time">
                  Time allowed per question
                </label>
                <select
                  id="mcq-question-time"
                  value={questionTimeChoice}
                  onChange={(e) => {
                    setQuestionTimeChoice(e.target.value);
                    if (e.target.value !== "custom") {
                      setCustomQuestionSeconds(e.target.value);
                    }
                  }}
                >
                  <option value="30">30 seconds</option>
                  <option value="45">45 seconds</option>
                  <option value="60">60 seconds</option>
                  <option value="90">90 seconds</option>
                  <option value="120">120 seconds</option>
                  <option value="custom">Custom time</option>
                </select>
              </div>

              {questionTimeChoice === "custom" && (
                <div className="mcq-field">
                  <label htmlFor="mcq-custom-question">
                    Custom seconds per question
                  </label>
                  <input
                    id="mcq-custom-question"
                    type="number"
                    min="5"
                    max="3600"
                    value={customQuestionSeconds}
                    onChange={(e) =>
                      setCustomQuestionSeconds(e.target.value)
                    }
                  />
                </div>
              )}
            </>
          )}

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
          {timerMode !== "none" && (
            <div className={`mcq-timer ${timerWarning ? "warning" : ""}`}>
              <span>
                {timerMode === "total"
                  ? "Total time remaining"
                  : "Time for this question"}
              </span>
              <strong>{formatTime(remainingSeconds)}</strong>
            </div>
          )}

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
            <span className="mcq-tag">
              {timerMode === "none" ? "Practice Mode" : "Timed Practice"}
            </span>
            <span className="mcq-tag">
              {chapters.find(
                (chapter) => chapter.id === currentQuestion.chapter_id
              )?.name || "CMA-CAT"}
            </span>
          </div>
<button
  type="button"
  onClick={toggleBookmark}
  disabled={bookmarkBusy}
  style={{
    border: "1px solid #d8dfeb",
    borderRadius: "10px",
    padding: "10px 15px",
    background: isBookmarked ? "#fff7df" : "#ffffff",
    color: isBookmarked ? "#a66a00" : "#34415a",
    fontWeight: 700,
    cursor: bookmarkBusy ? "wait" : "pointer",
    marginBottom: "12px",
  }}
>
  {bookmarkBusy
    ? "Saving..."
    : isBookmarked
      ? "★ Bookmarked"
      : "☆ Bookmark Question"}
</button>

          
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
                disabled={answered || saving || timeoutLock.current}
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
                disabled={saving}
              >
                {currentIndex === questions.length - 1
                  ? "Finish Practice"
                  : "Next Question"}
              </button>
            </>
          )}

          {saving && (
            <p className="mcq-muted">Saving your answer...</p>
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
              <span>Total questions</span>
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
                    {question.displayOptions.map((option) => (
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
