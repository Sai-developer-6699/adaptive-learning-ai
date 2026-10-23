import React, { useState } from "react";
import { motion as Motion, AnimatePresence } from "framer-motion";
import ConceptMap from "./ConceptMap.jsx";
import QualityRating from "./QualityRating.jsx";

const MinimalQuiz = ({
  question,
  answer,
  onAnswerChange,
  onSubmit,
  onNextQuestion,
  onReviewQuestion,
  onSkipQuestion,
  isSubmitting,
  feedback,
  hint,
  hintCount,
  onGetHint,
  explanation,
  showExplanation,
  onGetExplanation,
  attemptCount,
  prerequisiteHint,
  conceptMap,
  showTerminal,
  setShowTerminal,
  agentLatencies,
  questionMode,
  onRateQuality,
  onMarkForReview,
  showReviewToast,
}) => {
  const [isFocused, setIsFocused] = useState(false);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (answer.trim() && !isSubmitting) {
      onSubmit(e);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      handleSubmit(e);
    }
  };

  return (
    <div className="w-full">
      {/* Mode Indicator */}
      {questionMode && questionMode !== "normal" && (
        <div
          className={`mb-4 p-3 border-2 border-[#0D111E] shadow-[4px_4px_0_#0D111E] ${
            questionMode === "review"
              ? "bg-[#E9ECFA] text-[#0D111E]"
              : "bg-[#FEF3C7] text-[#0D111E]"
          }`}
        >
          <div className="flex items-center gap-2 font-pixel text-[11px]">
            <div
              className={`w-2.5 h-2.5 border border-[#0D111E] ${
                questionMode === "review" ? "bg-[#162BF5]" : "bg-[#F59E0B]"
              }`}
            />
            <span>
              {questionMode === "review" ? "REVIEW MODE" : "SKIP MODE"}
            </span>
          </div>
          <div className="text-xs text-[#4B5568] mt-1">
            {questionMode === "review"
              ? "Reviewing current question to strengthen concept retention."
              : "Skipping to next question without reviewing."}
          </div>
        </div>
      )}

      {!question ? (
        <div className="bg-white border-2 border-[#0D111E] shadow-[6px_6px_0_#0D111E] p-8 text-center">
          <div className="font-arcade font-bold text-lg text-[#0D111E] mb-4">
            No question available
          </div>
          <button
            onClick={() => window.location.reload()}
            className="px-5 py-2.5 bg-[#162BF5] text-white border-2 border-[#0D111E] shadow-[3px_3px_0_#0D111E] font-pixel text-[10px]"
          >
            REFRESH SESSION
          </button>
        </div>
      ) : (
        <Motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
          className="bg-white border-2 border-[#0D111E] shadow-[6px_6px_0_#0D111E]"
        >
          {/* Question Header */}
          <div className="px-6 pt-6 pb-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {question?.concept && (
                <span className="px-2.5 py-1 text-[10px] font-pixel bg-[#162BF5] text-white border border-[#0D111E] uppercase tracking-wider">
                  {question.concept.replace(/_/g, " ")}
                </span>
              )}
              {question?.category && (
                <span className="px-2.5 py-1 text-[10px] font-pixel bg-white text-[#0D111E] border border-[#0D111E] uppercase tracking-wider">
                  {question.category.replace(/_/g, " ")}
                </span>
              )}
              {question?.bloom_level && (
                <span className="px-2.5 py-1 text-[10px] font-pixel bg-[#C9F61C] text-[#0D111E] border border-[#0D111E] uppercase tracking-wider">
                  {question.bloom_level}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <span className="font-pixel text-[10px] text-[#4B5568] uppercase tracking-wider">
                {attemptCount > 0 ? `ATTEMPT ${attemptCount}` : "FIRST ATTEMPT"}
              </span>
              <span className="px-2 py-0.5 bg-[#F2F3FA] border border-[#0D111E] font-pixel text-[10px] text-[#0D111E]">
                +25 XP
              </span>
            </div>
          </div>

          {/* Question Content */}
          <div className="px-6 pb-6 pt-2">
            <h1 className="font-arcade font-bold text-2xl sm:text-[28px] text-[#0D111E] mb-6 leading-snug">
              {question?.text}
            </h1>

            {/* Prerequisite Hint */}
            <AnimatePresence>
              {prerequisiteHint && (
                <Motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="mb-4"
                >
                  <div className="flex items-start gap-2.5 bg-[#EEF1FD] border-2 border-[#162BF5] px-4 py-3">
                    <span className="text-sm mt-0.5">💡</span>
                    <p className="text-xs sm:text-sm text-[#0D111E] font-medium">
                      {prerequisiteHint}
                    </p>
                  </div>
                </Motion.div>
              )}
            </AnimatePresence>

            {/* Concept Map */}
            <AnimatePresence>
              {conceptMap && (
                <Motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="mb-5 p-3 bg-[#090B14] border-2 border-[#0D111E] text-white"
                >
                  <ConceptMap
                    concept={question.concept}
                    prerequisites={conceptMap.prerequisites}
                    successors={conceptMap.successors}
                    related={conceptMap.related}
                  />
                </Motion.div>
              )}
            </AnimatePresence>

            {/* Answer Input */}
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block font-pixel text-[10px] text-[#0D111E] tracking-wider uppercase mb-2">
                  YOUR ANSWER
                </label>
                <div className="relative">
                  <textarea
                    value={answer}
                    onChange={(e) => onAnswerChange(e.target.value)}
                    onKeyDown={handleKeyDown}
                    onFocus={() => setIsFocused(true)}
                    onBlur={() => setIsFocused(false)}
                    placeholder="Explain in your own words..."
                    disabled={isSubmitting}
                    className={`w-full px-4 py-3 border-2 border-[#0D111E] text-[#0D111E] placeholder-[#8A94A8] resize-none transition-colors focus:outline-none ${
                      isFocused ? "bg-white ring-2 ring-[#162BF5]/30" : "bg-[#F8F9FE]"
                    } ${isSubmitting ? "opacity-60 cursor-not-allowed" : ""}`}
                    rows="4"
                  />
                  {isSubmitting && (
                    <div className="absolute top-3 right-3">
                      <div className="w-4 h-4 border-2 border-[#162BF5] border-t-transparent rounded-full animate-spin" />
                    </div>
                  )}
                </div>
              </div>

              {/* Primary Action Buttons */}
              <div className="flex flex-wrap gap-3">
                <button
                  type="submit"
                  disabled={!answer.trim() || isSubmitting || feedback?.is_correct}
                  className="px-6 py-3 bg-[#162BF5] text-white border-2 border-[#0D111E] shadow-[4px_4px_0_#0D111E] hover:shadow-[2px_2px_0_#0D111E] hover:translate-x-[2px] hover:translate-y-[2px] disabled:opacity-50 disabled:cursor-not-allowed disabled:translate-x-0 disabled:translate-y-0 transition-all font-pixel text-[11px] tracking-wider"
                >
                  {isSubmitting
                    ? "CHECKING..."
                    : feedback?.is_correct
                      ? "CORRECT! ✓"
                      : "CHECK ANSWER"}
                </button>

                <button
                  type="button"
                  onClick={onGetHint}
                  disabled={isSubmitting || hintCount >= 3}
                  className="px-5 py-3 bg-white text-[#0D111E] border-2 border-[#0D111E] shadow-[4px_4px_0_#0D111E] hover:bg-[#C9F61C] hover:shadow-[2px_2px_0_#0D111E] hover:translate-x-[2px] hover:translate-y-[2px] disabled:opacity-50 disabled:cursor-not-allowed transition-all font-pixel text-[10px] tracking-wider"
                >
                  💡 HINT ({3 - hintCount} LEFT)
                </button>

                <button
                  type="button"
                  onClick={onGetExplanation}
                  disabled={isSubmitting || !showExplanation}
                  className="px-5 py-3 bg-white text-[#0D111E] border-2 border-[#0D111E] shadow-[4px_4px_0_#0D111E] hover:bg-[#F2F3FA] hover:shadow-[2px_2px_0_#0D111E] hover:translate-x-[2px] hover:translate-y-[2px] disabled:opacity-50 disabled:cursor-not-allowed transition-all font-pixel text-[10px] tracking-wider"
                >
                  📖 EXPLANATION
                </button>
              </div>
            </form>

            {/* Hint Display */}
            <AnimatePresence>
              {hint && (
                <Motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="mt-4 p-4 bg-[#FEF9C3] border-2 border-[#0D111E] shadow-[3px_3px_0_#0D111E]"
                >
                  <div className="font-pixel text-[10px] text-[#0D111E] mb-1">
                    SOCRATIC HINT
                  </div>
                  <p className="text-[#0D111E] text-sm leading-relaxed">{hint}</p>
                </Motion.div>
              )}
            </AnimatePresence>

            {/* Explanation Display */}
            <AnimatePresence>
              {explanation && showExplanation && (
                <Motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="mt-4 p-4 bg-[#ECFDF5] border-2 border-[#0D111E] shadow-[3px_3px_0_#0D111E]"
                >
                  <h4 className="font-pixel text-[10px] text-[#065F46] mb-1.5">
                    EXPLANATION
                  </h4>
                  <p className="text-[#0D111E] text-sm leading-relaxed">
                    {explanation.explanation}
                  </p>
                </Motion.div>
              )}
            </AnimatePresence>

            {/* Feedback Display */}
            <AnimatePresence>
              {feedback && (
                <Motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className={`mt-4 p-4 border-2 border-[#0D111E] shadow-[3px_3px_0_#0D111E] ${
                    feedback.is_correct ? "bg-[#C9F61C]" : "bg-[#FEE2E2]"
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <span className="text-xl leading-none mt-0.5">
                      {feedback.is_correct ? "✅" : "❌"}
                    </span>
                    <div className="flex-1">
                      <p className="font-pixel text-xs text-[#0D111E] mb-1">
                        {feedback.is_correct ? "CORRECT!" : "NEEDS ANOTHER PASS"}
                      </p>
                      <p className="text-sm text-[#0D111E]/90 leading-relaxed">
                        {feedback.feedback || feedback.verdict_message}
                      </p>
                    </div>
                  </div>
                </Motion.div>
              )}
            </AnimatePresence>

            {/* Agent Orchestrator Status Chip */}
            {(isSubmitting || agentLatencies) && (
              <div className="mt-4">
                <button
                  type="button"
                  onClick={() => setShowTerminal(!showTerminal)}
                  className="inline-flex items-center gap-2 px-3 py-1.5 bg-[#0D111E] text-[#C9F61C] border border-[#0D111E] text-xs font-mono"
                >
                  <span
                    className={`w-2 h-2 rounded-full bg-[#C9F61C] ${
                      isSubmitting ? "animate-pulse" : ""
                    }`}
                  />
                  <span>
                    agent://orchestrator {isSubmitting ? "(thinking…)" : "(ready)"}
                  </span>
                </button>
              </div>
            )}

            {/* Card Footer */}
            <div className="mt-6 pt-4 border-t border-[#E2E6F2] flex flex-col sm:flex-row gap-3 justify-between items-center">
              <div className="font-mono text-xs text-[#64748B]">
                Press Ctrl+Enter or Cmd+Enter to check
              </div>

              <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto justify-end">
                {feedback?.is_correct && questionMode === "practice" ? (
                  <div className="w-full sm:w-auto bg-[#0D111E] text-white p-4 border-2 border-[#0D111E]">
                    <h3 className="font-pixel text-[10px] text-[#C9F61C] text-center mb-3">
                      HOW WELL DID YOU KNOW THIS?
                    </h3>
                    <QualityRating onRate={(rating) => onRateQuality(rating)} />
                  </div>
                ) : (
                  <>
                    {feedback && (
                      <button
                        type="button"
                        onClick={onNextQuestion}
                        className="px-4 py-2 bg-[#C9F61C] text-[#0D111E] border-2 border-[#0D111E] shadow-[3px_3px_0_#0D111E] font-pixel text-[10px] hover:translate-x-[1px] hover:translate-y-[1px] transition-all"
                      >
                        NEXT QUESTION →
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        if (feedback) onReviewQuestion();
                        else onMarkForReview();
                      }}
                      className="relative px-3.5 py-2 bg-white text-[#0D111E] border-2 border-[#0D111E] shadow-[2px_2px_0_#0D111E] hover:bg-[#F2F3FA] font-pixel text-[10px] transition-colors"
                    >
                      📝 REVIEW {feedback ? "QUESTION" : "PROGRESS"}
                      {showReviewToast && !feedback && (
                        <div className="absolute left-1/2 -translate-x-1/2 -top-10 w-44 bg-[#C9F61C] border-2 border-[#0D111E] text-[#0D111E] font-pixel text-[9px] py-1 px-2 shadow-[2px_2px_0_#0D111E] pointer-events-none text-center">
                          ADDED TO REVIEW QUEUE!
                        </div>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={onSkipQuestion}
                      className="px-3.5 py-2 bg-white text-[#0D111E] border-2 border-[#0D111E] shadow-[2px_2px_0_#0D111E] hover:bg-[#FEE2E2] font-pixel text-[10px] transition-colors"
                    >
                      ⏭ SKIP QUESTION
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        </Motion.div>
      )}
    </div>
  );
};

export default MinimalQuiz;
