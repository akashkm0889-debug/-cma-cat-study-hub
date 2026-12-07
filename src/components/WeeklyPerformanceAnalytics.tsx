import { useEffect, useMemo, useState } from "react";
import { supabase } from "../lib/supabase";

type DailyActivity = {
  activity_date: string;
  mcqs_attempted: number | null;
  correct_answers: number | null;
  study_minutes: number | null;
  study_seconds_remainder: number | null;
  practice_sessions_completed: number | null;
};

type WeeklyGoals = {
  daily_mcq_goal: number;
  daily_study_minutes_goal: number;
  target_accuracy: number;
};

type DaySummary = {
  date: string;
  label: string;
  mcqs: number;
  correct: number;
  studyMinutes: number;
};

const DEFAULT_GOALS: WeeklyGoals = {
  daily_mcq_goal: 30,
  daily_study_minutes_goal: 120,
  target_accuracy: 80,
};

function indiaDateString(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function shiftDate(dateString: string, days: number) {
  const date = new Date(`${dateString}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function formatMinutes(totalMinutes: number) {
  const minutes = Math.max(0, Math.round(totalMinutes));
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;

  if (hours > 0 && remainder > 0) return `${hours}h ${remainder}m`;
  if (hours > 0) return `${hours}h`;
  return `${remainder}m`;
}

function formatChange(current: number, previous: number, suffix = "") {
  if (previous === 0) {
    return current === 0 ? "No change" : `New activity${suffix}`;
  }

  const change = ((current - previous) / previous) * 100;
  const rounded = Math.round(Math.abs(change));
  if (rounded === 0) return "No change";
  return `${change > 0 ? "+" : "−"}${rounded}%${suffix}`;
}

export default function WeeklyPerformanceAnalytics() {
  const [rows, setRows] = useState<DailyActivity[]>([]);
  const [goals, setGoals] = useState<WeeklyGoals>(DEFAULT_GOALS);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function loadAnalytics() {
      try {
        setLoading(true);
        setErrorMessage("");

        const {
          data: { user },
          error: authError,
        } = await supabase.auth.getUser();

        if (authError) throw authError;
        if (!user) throw new Error("Please log in to view your weekly analytics.");

        const today = indiaDateString();
        const startDate = shiftDate(today, -13);

        const [activityResult, goalsResult] = await Promise.all([
          supabase
            .from("student_daily_activity")
            .select(
              "activity_date,mcqs_attempted,correct_answers,study_minutes,study_seconds_remainder,practice_sessions_completed"
            )
            .eq("user_id", user.id)
            .gte("activity_date", startDate)
            .lte("activity_date", today)
            .order("activity_date", { ascending: true }),
          supabase
            .from("student_goals")
            .select(
              "daily_mcq_goal,daily_study_minutes_goal,target_accuracy"
            )
            .eq("user_id", user.id)
            .maybeSingle(),
        ]);

        if (activityResult.error) throw activityResult.error;
        if (goalsResult.error) throw goalsResult.error;

        if (cancelled) return;

        setRows((activityResult.data || []) as DailyActivity[]);

        if (goalsResult.data) {
          setGoals({
            daily_mcq_goal: Number(goalsResult.data.daily_mcq_goal) || 30,
            daily_study_minutes_goal:
              Number(goalsResult.data.daily_study_minutes_goal) || 120,
            target_accuracy: Number(goalsResult.data.target_accuracy) || 80,
          });
        }
      } catch (error) {
        if (!cancelled) {
          setErrorMessage(
            error instanceof Error
              ? error.message
              : "Unable to load weekly analytics."
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadAnalytics();

    return () => {
      cancelled = true;
    };
  }, []);

  const analytics = useMemo(() => {
    const today = indiaDateString();
    const currentStart = shiftDate(today, -6);
    const previousStart = shiftDate(today, -13);
    const previousEnd = shiftDate(today, -7);

    const currentRows = rows.filter(
      (row) => row.activity_date >= currentStart && row.activity_date <= today
    );
    const previousRows = rows.filter(
      (row) =>
        row.activity_date >= previousStart && row.activity_date <= previousEnd
    );

    const sum = (items: DailyActivity[]) =>
      items.reduce(
        (total, row) => ({
          mcqs: total.mcqs + Number(row.mcqs_attempted || 0),
          correct: total.correct + Number(row.correct_answers || 0),
          studyMinutes:
            total.studyMinutes +
            Number(row.study_minutes || 0) +
            Number(row.study_seconds_remainder || 0) / 60,
          sessions:
            total.sessions + Number(row.practice_sessions_completed || 0),
        }),
        { mcqs: 0, correct: 0, studyMinutes: 0, sessions: 0 }
      );

    const current = sum(currentRows);
    const previous = sum(previousRows);
    const accuracy =
      current.mcqs > 0 ? (current.correct / current.mcqs) * 100 : 0;
    const previousAccuracy =
      previous.mcqs > 0 ? (previous.correct / previous.mcqs) * 100 : 0;

    const byDate = new Map(rows.map((row) => [row.activity_date, row]));
    const days: DaySummary[] = Array.from({ length: 7 }, (_, index) => {
      const date = shiftDate(currentStart, index);
      const row = byDate.get(date);

      return {
        date,
        label: new Intl.DateTimeFormat("en-IN", {
          timeZone: "Asia/Kolkata",
          weekday: "short",
        }).format(new Date(`${date}T12:00:00+05:30`)),
        mcqs: Number(row?.mcqs_attempted || 0),
        correct: Number(row?.correct_answers || 0),
        studyMinutes:
          Number(row?.study_minutes || 0) +
          Number(row?.study_seconds_remainder || 0) / 60,
      };
    });

    const mostStudiedDay = days.reduce<DaySummary | null>(
      (best, day) =>
        day.studyMinutes > 0 &&
        (!best || day.studyMinutes > best.studyMinutes)
          ? day
          : best,
      null
    );

    return {
      current,
      previous,
      accuracy,
      previousAccuracy,
      days,
      mostStudiedDay,
      mcqGoal: goals.daily_mcq_goal * 7,
      studyGoal: goals.daily_study_minutes_goal * 7,
      today,
    };
  }, [rows, goals]);

  const maxStudy = Math.max(1, ...analytics.days.map((day) => day.studyMinutes));
  const maxMcqs = Math.max(1, ...analytics.days.map((day) => day.mcqs));

  if (loading) {
    return (
      <section className="weekly-analytics" aria-labelledby="weekly-analytics-title">
        <p className="weekly-analytics-status">Loading your weekly performance...</p>
      </section>
    );
  }

  return (
    <section className="weekly-analytics" aria-labelledby="weekly-analytics-title">
      <div className="weekly-analytics-heading">
        <div>
          <div className="weekly-analytics-eyebrow">YOUR PERFORMANCE INSIGHTS</div>
          <h2 id="weekly-analytics-title">Weekly Performance Analytics</h2>
          <p>Last 7 days compared with the previous 7 days</p>
        </div>
        <span className="weekly-analytics-period">7-day overview</span>
      </div>

      {errorMessage ? (
        <p className="weekly-analytics-error" role="alert">{errorMessage}</p>
      ) : (
        <>
          <div className="weekly-analytics-stats">
            <article className="weekly-analytics-stat">
              <span>MCQs attempted</span>
              <strong>{currentNumber(analytics.current.mcqs)}</strong>
              <small>{formatChange(analytics.current.mcqs, analytics.previous.mcqs)} vs previous 7 days</small>
            </article>
            <article className="weekly-analytics-stat">
              <span>Correct answers</span>
              <strong>{currentNumber(analytics.current.correct)}</strong>
              <small>{formatChange(analytics.current.correct, analytics.previous.correct)} vs previous 7 days</small>
            </article>
            <article className="weekly-analytics-stat">
              <span>Weekly accuracy</span>
              <strong>{analytics.accuracy.toFixed(1)}%</strong>
              <small>
                {analytics.current.mcqs > 0
                  ? `${(analytics.accuracy - goals.target_accuracy) >= 0 ? "Above" : "Below"} your ${goals.target_accuracy}% target`
                  : "No MCQs attempted this week"}
              </small>
            </article>
            <article className="weekly-analytics-stat">
              <span>Study time</span>
              <strong>{formatMinutes(analytics.current.studyMinutes)}</strong>
              <small>{formatChange(analytics.current.studyMinutes, analytics.previous.studyMinutes)} vs previous 7 days</small>
            </article>
          </div>

          <div className="weekly-analytics-goals">
            <div className="weekly-analytics-subheading">
              <h3>Weekly goals vs achievements</h3>
              <span>Based on your saved daily targets × 7</span>
            </div>
            <GoalProgress
              label="MCQ target"
              actual={analytics.current.mcqs}
              target={analytics.mcqGoal}
              format={(value) => `${Math.round(value)} MCQs`}
            />
            <GoalProgress
              label="Study-time target"
              actual={analytics.current.studyMinutes}
              target={analytics.studyGoal}
              format={formatMinutes}
            />
          </div>

          <div className="weekly-analytics-charts">
            <div className="weekly-analytics-chart-card">
              <div className="weekly-analytics-subheading">
                <h3>Daily MCQ activity</h3>
                <span>Questions attempted</span>
              </div>
              <div className="weekly-analytics-bars">
                {analytics.days.map((day) => (
                  <div className="weekly-analytics-day" key={`mcq-${day.date}`}>
                    <div className="weekly-analytics-bar-area">
                      <div
                        className="weekly-analytics-bar mcq-bar"
                        style={{ height: `${day.mcqs > 0 ? Math.max(5, (day.mcqs / maxMcqs) * 100) : 3}%` }}
                        title={`${day.date}: ${day.mcqs} MCQs`}
                      />
                    </div>
                    <strong>{day.label}</strong>
                    <small>{day.mcqs}</small>
                  </div>
                ))}
              </div>
            </div>

            <div className="weekly-analytics-chart-card">
              <div className="weekly-analytics-subheading">
                <h3>Daily study time</h3>
                <span>Hours and minutes</span>
              </div>
              <div className="weekly-analytics-bars">
                {analytics.days.map((day) => (
                  <div className="weekly-analytics-day" key={`study-${day.date}`}>
                    <div className="weekly-analytics-bar-area">
                      <div
                        className="weekly-analytics-bar study-bar"
                        style={{ height: `${day.studyMinutes > 0 ? Math.max(5, (day.studyMinutes / maxStudy) * 100) : 3}%` }}
                        title={`${day.date}: ${formatMinutes(day.studyMinutes)}`}
                      />
                    </div>
                    <strong>{day.label}</strong>
                    <small>{Math.round(day.studyMinutes)}m</small>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="weekly-analytics-insight">
            <span className="weekly-analytics-insight-icon">🌟</span>
            <div>
              <strong>Most productive study day</strong>
              <p>
                {analytics.mostStudiedDay
                  ? `${analytics.mostStudiedDay.label} — ${formatMinutes(analytics.mostStudiedDay.studyMinutes)} of study time`
                  : "No study time has been recorded in the last 7 days yet."}
              </p>
            </div>
          </div>

          <p className="weekly-analytics-note">
            Weekly comparisons use the last 7 days against the 7 days before that.
            Mock-test completion is not included because mock-test activity tracking
            has not yet been connected to the daily activity records.
          </p>
        </>
      )}
    </section>
  );
}

function currentNumber(value: number) {
  return Math.round(value).toLocaleString("en-IN");
}

function GoalProgress({
  label,
  actual,
  target,
  format,
}: {
  label: string;
  actual: number;
  target: number;
  format: (value: number) => string;
}) {
  const percentage = target > 0 ? Math.min(100, (actual / target) * 100) : 0;

  return (
    <div className="weekly-goal-progress">
      <div className="weekly-goal-progress-label">
        <strong>{label}</strong>
        <span>{format(actual)} / {format(target)}</span>
      </div>
      <div
        className="weekly-goal-progress-track"
        role="progressbar"
        aria-label={label}
        aria-valuenow={Math.min(100, Math.round(percentage))}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <span style={{ width: `${percentage}%` }} />
      </div>
      <small>{Math.round((actual / Math.max(1, target)) * 100)}% achieved</small>
    </div>
  );
}
