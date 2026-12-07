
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

type Subject = {
  id: string;
  name: string;
};

type Chapter = {
  id: string;
  subject_id: string;
  name: string;
};

type BookmarkItem = {
  bookmarkId: number;
  question: Question;
  createdAt: string;
};

const optionLabels = ["A", "B", "C", "D"] as const;

export default function BookmarkedQuestions() {
  const [items, setItems] = useState<BookmarkItem[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [selectedSubject, setSelectedSubject] = useState("all");
  const [selectedChapter, setSelectedChapter] = useState("all");
  const [expanded, setExpanded] = useState<number[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [removingId, setRemovingId] = useState<number | null>(null);

  useEffect(() => {
    loadBookmarks();
  }, []);

    async function loadBookmarks() {
    setLoading(true);
    setError("");

    try {
      const { data: authData, error: authError } =
        await supabase.auth.getUser();

      if (authError) throw authError;

      if (!authData.user) {
        throw new Error("Please log in to view your bookmarks.");
      }

      const [bookmarkResult, subjectResult, chapterResult] =
        await Promise.all([
          supabase.rpc("get_bookmarked_questions"),

          supabase.from("mcq_subjects").select("id, name"),

          supabase
            .from("mcq_chapters")
            .select("id, subject_id, name"),
        ]);

      if (bookmarkResult.error) throw bookmarkResult.error;
      if (subjectResult.error) throw subjectResult.error;
      if (chapterResult.error) throw chapterResult.error;

      setSubjects(subjectResult.data || []);
      setChapters(chapterResult.data || []);

      const bookmarkRows = bookmarkResult.data || [];

      const bookmarkItems: BookmarkItem[] = bookmarkRows.map(
        (row: any) => ({
          bookmarkId: row.bookmark_id,
          createdAt: row.created_at,
          question: {
            id: row.id,
            chapter_id: row.chapter_id,
            question: row.question,
            option_a: row.option_a,
            option_b: row.option_b,
            option_c: row.option_c,
            option_d: row.option_d,
            correct_answer: row.correct_answer,
            explanation: row.explanation,
          },
        })
      );

      setItems(bookmarkItems);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load your bookmarks."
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
      const chapter = chapters.find(
        (entry) => entry.id === item.question.chapter_id
      );

      const subjectMatch =
        selectedSubject === "all" ||
        chapter?.subject_id === selectedSubject;

      const chapterMatch =
        selectedChapter === "all" ||
        item.question.chapter_id === selectedChapter;

      return subjectMatch && chapterMatch;
    });
  }, [items, chapters, selectedSubject, selectedChapter]);

  function getSubjectName(chapterId: string) {
    const chapter = chapters.find(
      (item) => item.id === chapterId
    );

    return subjects.find(
      (subject) => subject.id === chapter?.subject_id
    )?.name || "Subject not available";
  }

  function getChapterName(chapterId: string) {
    return chapters.find(
      (chapter) => chapter.id === chapterId
    )?.name || "Chapter not available";
  }

  function toggleAnswer(questionId: number) {
    setExpanded((previous) =>
      previous.includes(questionId)
        ? previous.filter((id) => id !== questionId)
        : [...previous, questionId]
    );
  }

  async function removeBookmark(
    bookmarkId: number,
    questionId: number
  ) {
    if (removingId !== null) return;

    setRemovingId(bookmarkId);
    setError("");

    try {
      const { data: authData, error: authError } =
        await supabase.auth.getUser();

      if (authError) throw authError;
      if (!authData.user) {
        throw new Error("Please log in again.");
      }

      const { error: deleteError } = await supabase
        .from("mcq_student_bookmarks")
        .delete()
        .eq("id", bookmarkId)
        .eq("user_id", authData.user.id);

      if (deleteError) throw deleteError;

      setItems((previous) =>
        previous.filter(
          (item) => item.question.id !== questionId
        )
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to remove this bookmark."
      );
    } finally {
      setRemovingId(null);
    }
  }

  if (loading) {
    return (
      <div className="bookmarks-status">
        Loading your bookmarked questions...
      </div>
    );
  }

  if (error && items.length === 0) {
    return (
      <div className="bookmarks-status bookmarks-error">
        <h2>Unable to load bookmarks</h2>
        <p>{error}</p>
        <button onClick={loadBookmarks}>Try Again</button>
      </div>
    );
  }

  return (
    <div className="bookmarks-container">
      <header className="bookmarks-header">
        <div>
          <span className="bookmarks-eyebrow">
            YOUR SAVED QUESTIONS
          </span>
          <h1>My Bookmarked Questions</h1>
          <p>
            Keep important questions together for quick revision.
          </p>
        </div>

        <div className="bookmarks-count">
          <strong>{items.length}</strong>
          <span>Saved questions</span>
        </div>
      </header>

      {error && (
        <p className="bookmarks-error" role="alert">
          {error}
        </p>
      )}

      {items.length > 0 && (
        <div className="bookmarks-filters">
          <label>
            Subject
            <select
              value={selectedSubject}
              onChange={(event) => {
                setSelectedSubject(event.target.value);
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
              onChange={(event) =>
                setSelectedChapter(event.target.value)
              }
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
      )}

      <section className="bookmarks-results">
        <div className="bookmarks-results-heading">
          <h2>Saved Questions</h2>
          <span>{filteredItems.length} questions</span>
        </div>

        {items.length === 0 ? (
          <div className="bookmarks-empty">
            <div className="empty-icon">☆</div>
            <h3>No bookmarks yet</h3>
            <p>
              Go to MCQ Practice and tap Bookmark Question
              to save important questions here.
            </p>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="bookmarks-empty">
            <h3>No questions found</h3>
            <p>Try changing your subject or chapter filter.</p>
          </div>
        ) : (
          filteredItems.map((item, index) => {
            const question = item.question;
            const isExpanded = expanded.includes(question.id);

            const options = [
              question.option_a,
              question.option_b,
              question.option_c,
              question.option_d,
            ];

            return (
              <article
                className="bookmark-question"
                key={item.bookmarkId}
              >
                <div className="bookmark-question-top">
                  <span className="bookmark-number">
                    Question {index + 1}
                  </span>
                  <span className="saved-badge">
                    ★ Saved
                  </span>
                </div>

                <div className="bookmark-meta">
                  {getSubjectName(question.chapter_id)} ·{" "}
                  {getChapterName(question.chapter_id)}
                </div>

                <h3>{question.question}</h3>

                <div className="bookmark-options">
                  {options.map((option, optionIndex) => {
                    const letter = optionLabels[optionIndex];
                    const correct =
                      question.correct_answer === letter;

                    return (
                      <div
                        key={letter}
                        className={
                          correct
                            ? "bookmark-option correct"
                            : "bookmark-option"
                        }
                      >
                        <strong>{letter}.</strong> {option}
                        {correct && (
                          <span> ✓ Correct Answer</span>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="bookmark-actions">
                  <button
                    type="button"
                    onClick={() => toggleAnswer(question.id)}
                  >
                    {isExpanded
                      ? "Hide Explanation"
                      : "View Explanation"}
                  </button>

                  <button
                    type="button"
                    className="remove-bookmark"
                    disabled={removingId === item.bookmarkId}
                    onClick={() =>
                      removeBookmark(
                        item.bookmarkId,
                        question.id
                      )
                    }
                  >
                    {removingId === item.bookmarkId
                      ? "Removing..."
                      : "Remove Bookmark"}
                  </button>
                </div>

                {isExpanded && (
                  <div className="bookmark-explanation">
                    <strong>Explanation / Solution</strong>
                    <p>
                      {question.explanation ||
                        "No explanation is available for this question."}
                    </p>
                  </div>
                )}
              </article>
            );
          })
        )}
      </section>
    </div>
  );
}
