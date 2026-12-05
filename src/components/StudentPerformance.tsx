
import { useEffect, useMemo, useState } from "react";
import { supabase } from "../lib/supabase";

type Session = {
  id: string;
  subject_id: string | null;
  chapter_id: string | null;
  total_questions: number;
  correct_answers: number;
  started_at: string;
  completed_at: string | null;
};

type Subject = {
  id: string;
  name: string;
};

type Chapter = {
  id: string;
  name: string;
};

export default function StudentPerformance() {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function loadPerformance() {
      setLoading(true);
      setError("");

      try {
        const { data: auth, error: authError } =
          await supabase.auth.getUser();

        if (authError || !auth.user) {
          window.location.href = `${import.meta.env.BASE_URL}login/`;
          return;
        }

        const userId = auth.user.id;

        const [sessionResult, subjectResult, chapterResult] =
          await Promise.all([
            supabase
              .from("mcq_practice_sessions")
              .select(
                "id, subject_id, chapter_id, total_questions, correct_answers, started_at, completed_at"
              )
              .eq("user_id", userId)
              .order("started_at", { ascending: false }),

            supabase
              .from("mcq_subjects")
              .select("id, name"),

            supabase
              .from("mcq_chapters")
              .select("id, name"),
          ]);

        if (sessionResult.error) throw sessionResult.error;
        if (subjectResult.error) throw subjectResult.error;
        if (chapterResult.error) throw chapterResult.error;

        setSessions(sessionResult.data || []);
        setSubjects(subjectResult.data || []);
        setChapters(chapterResult.data || []);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Unable to load your performance."
        );
      } finally {
        setLoading(false);
      }
    }

    loadPerformance();
  }, []);

  const completedSessions = useMemo(
    () => sessions.filter((session) => session.completed_at),
    [sessions]
  );

  const totalQuestions = completedSessions.reduce(
    (sum, session) => sum + session.total_questions,
    0
  );

  const totalCorrect = completedSessions.reduce(
    (sum, session) => sum + session.correct_answers,
    0
  );

  const accuracy = totalQuestions
    ? Math.round((totalCorrect / totalQuestions) * 100)
    : 0;

  const subjectPerformance = useMemo(() => {
    return subjects
      .map((subject) => {
        const matching = completedSessions.filter(
          (session) => session.subject_id === subject.id
        );

        const attempted = matching.reduce(
          (sum, session) => sum + session.total_questions,
          0
        );

        const correct = matching.reduce(
          (sum, session) => sum + session.correct_answers,
          0
        );

        return {
          id: subject.id,
          name: subject.name,
          sessions: matching.length,
          attempted,
          correct,
          accuracy: attempted
            ? Math.round((correct / attempted) * 100)
            : 0,
        };
      })
      .filter((item) => item.sessions > 0);
  }, [subjects, completedSessions]);

  function subjectName(id: string | null) {
    return subjects.find((subject) => subject.id === id)?.name ||
      "Unknown paper";
  }

  function chapterName(id: string | null) {
    if (!id) return "All chapters";
    return chapters.find((chapter) => chapter.id === id)?.name ||
      "Unknown chapter";
  }

  if (loading) {
    return (
      <div className="performance-loading">
        <div className="performance-spinner" />
        Loading your performance...
      </div>
    );
  }

  return (
    <main className="performance-page">
      <style>{`
        .performance-page {
          max-width: 1050px;
          margin: auto;
          padding: 25px 15px 80px;
          color: #172033;
        }
        .performance-hero {
          padding: 27px 23px;
          border-radius: 20px;
          color: white;
          background: linear-gradient(135deg,#142b55,#2866b5);
          margin-bottom: 22px;
        }
        .performance-hero small {
          color: #c8dcff;
          font-weight: 800;
          letter-spacing: 1.5px;
        }
        .performance-hero h1 {
          margin: 9px 0;
          font-size: 27px;
        }
        .performance-hero p {
          margin: 0;
          color: #e1eaff;
          line-height: 1.6;
        }
        .performance-grid {
          display: grid;
          grid-template-columns: repeat(4,minmax(0,1fr));
          gap: 13px;
          margin-bottom: 25px;
        }
        .performance-card {
          padding: 19px 14px;
          background: white;
          border: 1px solid #e3e9f2;
          border-radius: 15px;
          box-shadow: 0 7px 22px #142b5509;
        }
        .performance-card span {
          display: block;
          color: #718096;
          font-size: 12px;
          margin-bottom: 9px;
        }
        .performance-card strong {
          color: #194b91;
          font-size: 27px;
        }
        .performance-section {
          padding: 21px;
          background: white;
          border: 1px solid #e3e9f2;
          border-radius: 17px;
          margin-bottom: 20px;
        }
        .performance-section h2 {
          margin: 0 0 17px;
          font-size: 19px;
          color: #263653;
        }
        .subject-row {
          padding: 15px 0;
          border-bottom: 1px solid #edf0f5;
        }
        .subject-row:last-child {
          border-bottom: 0;
        }
        .subject-top {
          display: flex;
          justify-content: space-between;
          gap: 10px;
          font-size: 14px;
          font-weight: 700;
          margin-bottom: 9px;
        }
        .subject-top span:last-child {
          color: #2457a6;
          white-space: nowrap;
        }
        .performance-bar {
          height: 8px;
          background: #edf1f7;
          border-radius: 20px;
          overflow: hidden;
        }
        .performance-bar div {
          height: 100%;
          background: linear-gradient(90deg,#3979d2,#25a477);
          border-radius: 20px;
        }
        .subject-detail {
          margin-top: 7px;
          color: #78859a;
          font-size: 12px;
        }
        .session-item {
          padding: 15px 0;
          border-bottom: 1px solid #edf0f5;
        }
        .session-item:last-child {
          border-bottom: 0;
        }
        .session-title {
          font-weight: 700;
          font-size: 14px;
          color: #263653;
        }
        .session-meta {
          margin-top: 6px;
          color: #7b879a;
          font-size: 12px;
          line-height: 1.6;
        }
        .session-score {
          margin-top: 7px;
          color: #16834b;
          font-size: 13px;
          font-weight: 800;
        }
        .performance-empty {
          padding: 25px 10px;
          text-align: center;
          color: #718096;
          line-height: 1.7;
        }
        .performance-error {
          padding: 13px;
          background: #fff1f1;
          color: #a52828;
          border-radius: 10px;
          overflow-wrap: anywhere;
        }
        .performance-loading {
          padding: 55px 15px;
          text-align: center;
          color: #69758a;
        }
        .performance-spinner {
          width: 30px;
          height: 30px;
          margin: 0 auto 12px;
          border: 3px solid #dce5f2;
          border-top-color: #2457a6;
          border-radius: 50%;
          animation: performancespin .8s linear infinite;
        }
        @keyframes performancespin {
          to { transform: rotate(360deg); }
        }
        @media(max-width:650px) {
          .performance-grid {
            grid-template-columns: repeat(2,minmax(0,1fr));
          }
        }
        @media(max-width:380px) {
          .performance-card strong { font-size: 23px; }
          .performance-section { padding: 16px; }
        }
      `}</style>

      <div className="performance-hero">
        <small>CMA-CAT STUDY HUB</small>
        <h1>My Performance 📊</h1>
        <p>
          Track your progress, understand your accuracy and
          keep improving with every practice session.
        </p>
      </div>

      {error && (
        <div className="performance-error">{error}</div>
      )}

      <div className="performance-grid">
        <div className="performance-card">
          <span>Completed sessions</span>
          <strong>{completedSessions.length}</strong>
        </div>

        <div className="performance-card">
          <span>Questions attempted</span>
          <strong>{totalQuestions}</strong>
        </div>

        <div className="performance-card">
          <span>Correct answers</span>
          <strong>{totalCorrect}</strong>
        </div>

        <div className="performance-card">
          <span>Overall accuracy</span>
          <strong>{accuracy}%</strong>
        </div>
      </div>

      <section className="performance-section">
        <h2>Subject-wise Performance</h2>

        {subjectPerformance.length === 0 ? (
          <div className="performance-empty">
            No completed practice sessions yet.
            Complete a practice session to see your results here.
          </div>
        ) : (
          subjectPerformance.map((item) => (
            <div className="subject-row" key={item.id}>
              <div className="subject-top">
                <span>{item.name}</span>
                <span>{item.accuracy}%</span>
              </div>

              <div className="performance-bar">
                <div style={{ width: `${item.accuracy}%` }} />
              </div>

              <div className="subject-detail">
                {item.sessions} sessions · {item.correct} correct
                out of {item.attempted} questions
              </div>
            </div>
          ))
        )}
      </section>

      <section className="performance-section">
        <h2>Practice History</h2>

        {completedSessions.length === 0 ? (
          <div className="performance-empty">
            Your completed practice sessions will appear here.
          </div>
        ) : (
          completedSessions.map((session) => {
            const score = session.total_questions
              ? Math.round(
                  (session.correct_answers /
                    session.total_questions) * 100
                )
              : 0;

            return (
              <div className="session-item" key={session.id}>
                <div className="session-title">
                  {subjectName(session.subject_id)}
                </div>

                <div className="session-meta">
                  {chapterName(session.chapter_id)}
                  <br />
                  {new Date(session.started_at).toLocaleString("en-IN")}
                </div>

                <div className="session-score">
                  {session.correct_answers} / {session.total_questions}
                  {" "}correct · {score}% accuracy
                </div>
              </div>
            );
          })
        )}
      </section>
    </main>
  );
}
