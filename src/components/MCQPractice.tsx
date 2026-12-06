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
