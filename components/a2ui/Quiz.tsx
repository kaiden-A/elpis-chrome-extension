import { useMemo, useState } from "react";
import { createComponentImplementation } from "@a2ui/react";

import { QuizApi } from "@/lib/a2ui/apis";

const LETTERS = ["A", "B", "C", "D", "E", "F"];

export const Quiz = createComponentImplementation(QuizApi, ({ props }) => {
  const questions = useMemo(() => props.questions.slice(0, 12), [props.questions]);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<(number | null)[]>(() =>
    props.questions.map(() => null),
  );
  const [revealed, setRevealed] = useState<boolean[]>(() => props.questions.map(() => false));
  const [finished, setFinished] = useState(false);

  const question = questions[index];
  const answer = answers[index];
  const isRevealed = revealed[index];
  const correct = question ? answer === question.correctIndex : false;
  const score = questions.reduce(
    (total, item, itemIndex) =>
      answers[itemIndex] === item.correctIndex ? total + 1 : total,
    0,
  );
  const answered = revealed.filter(Boolean).length;

  const choose = (optionIndex: number) => {
    if (!question || isRevealed) return;
    setAnswers((current) => {
      const next = [...current];
      next[index] = optionIndex;
      return next;
    });
    setRevealed((current) => {
      const next = [...current];
      next[index] = true;
      return next;
    });
  };

  const next = () => {
    if (index + 1 >= questions.length) {
      setFinished(true);
      return;
    }
    setIndex((current) => current + 1);
  };

  const restart = () => {
    setAnswers(questions.map(() => null));
    setRevealed(questions.map(() => false));
    setIndex(0);
    setFinished(false);
  };

  if (!question) return <div className="ec-empty">This quiz has no questions.</div>;

  if (finished) {
    const percent = Math.round((score / questions.length) * 100);
    return (
      <div className="ec-quiz ec-quiz-result">
        <div className="ec-quiz-result-score">{percent}%</div>
        <div className="ec-quiz-result-label">
          {score} of {questions.length} correct
        </div>
        <div className="ec-quiz-result-bar">
          <span style={{ width: `${percent}%` }} />
        </div>
        <div className="ec-quiz-result-actions">
          <button type="button" className="ec-primary-button" onClick={restart}>
            Try again
          </button>
        </div>
        <div className="ec-quiz-review">
          {questions.map((item, itemIndex) => {
            const chosen = answers[itemIndex];
            const ok = chosen === item.correctIndex;
            return (
              <div key={itemIndex} className={`ec-quiz-review-row ${ok ? "is-correct" : "is-wrong"}`}>
                <span aria-hidden="true">{ok ? "✓" : "×"}</span>
                <div>
                  <div className="ec-quiz-review-prompt">{item.prompt}</div>
                  {!ok ? (
                    <div className="ec-quiz-review-answer">
                      Correct answer: {item.options[item.correctIndex] ?? "—"}
                    </div>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="ec-quiz">
      <div className="ec-quiz-head">
        <div>
          {props.title ? <div className="ec-section-title">{props.title}</div> : null}
          <div className="ec-quiz-progress-label">
            Question {index + 1} of {questions.length}
          </div>
        </div>
        <div className="ec-quiz-score">
          {score}/{answered || 0}
        </div>
      </div>
      <div className="ec-quiz-progress">
        <span style={{ width: `${((index + 1) / questions.length) * 100}%` }} />
      </div>
      <div className="ec-quiz-prompt">{question.prompt}</div>
      <div className="ec-quiz-options" role="group" aria-label="Answer options">
        {question.options.map((option, optionIndex) => {
          const isCorrectOption = optionIndex === question.correctIndex;
          const isChosen = answer === optionIndex;
          const state = !isRevealed
            ? "idle"
            : isCorrectOption
              ? "correct"
              : isChosen
                ? "wrong"
                : "muted";
          return (
            <button
              key={optionIndex}
              type="button"
              className={`ec-quiz-option is-${state}`}
              onClick={() => choose(optionIndex)}
              disabled={isRevealed}
              aria-pressed={isChosen}
            >
              <span className="ec-quiz-letter">{LETTERS[optionIndex]}</span>
              <span>{option}</span>
              {isRevealed && isCorrectOption ? <span className="ec-quiz-mark">✓</span> : null}
              {isRevealed && isChosen && !isCorrectOption ? (
                <span className="ec-quiz-mark">×</span>
              ) : null}
            </button>
          );
        })}
      </div>
      <div aria-live="polite">
        {isRevealed ? (
          <div className={`ec-quiz-feedback ${correct ? "is-correct" : "is-wrong"}`}>
            <div className="ec-quiz-feedback-title">{correct ? "Correct" : "Not quite"}</div>
            {question.explanation ? <div>{question.explanation}</div> : null}
          </div>
        ) : null}
      </div>
      <div className="ec-quiz-actions">
        <button
          type="button"
          className="ec-primary-button"
          onClick={next}
          disabled={!isRevealed}
        >
          {index + 1 >= questions.length ? "See results" : "Next question"}
        </button>
      </div>
    </div>
  );
});
