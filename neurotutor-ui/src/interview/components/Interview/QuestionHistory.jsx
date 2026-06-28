import React, { useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import useInterviewStore from "../../stores/interviewStore";

/**
 * QuestionHistory — collapsible right panel showing completed questions
 * and the currently active question.
 *
 * Design: minimal glassmorphism strip, expand on click for full transcript.
 */

const CheckIcon = () => (
  <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
    <circle cx="7" cy="7" r="6.5" stroke="currentColor" strokeOpacity="0.4" />
    <path d="M4 7l2 2 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const DotIcon = ({ pulse }) => (
  <motion.div
    className="w-2 h-2 rounded-full bg-cyan-400 flex-shrink-0 mt-0.5"
    animate={pulse ? { opacity: [1, 0.3, 1], scale: [1, 1.3, 1] } : {}}
    transition={pulse ? { duration: 1.5, repeat: Infinity } : {}}
  />
);

const QuestionHistory = () => {
  const isPanelOpen = useInterviewStore((s) => s.isPanelOpen);
  const togglePanel = useInterviewStore((s) => s.togglePanel);
  const questions = useInterviewStore((s) => s.questions);
  const currentIndex = useInterviewStore((s) => s.currentQuestionIndex);
  const [expandedId, setExpandedId] = useState(null);

  const completedQuestions = questions.filter((q) => q.completed);
  const currentQ = questions[currentIndex];

  return (
    <div className="relative h-full flex flex-col">
      {/* Toggle tab — visible when panel is collapsed */}
      {!isPanelOpen && (
        <motion.button
          onClick={togglePanel}
          className="absolute -left-8 top-1/2 -translate-y-1/2 w-8 h-16 flex items-center justify-center bg-white/5 border border-white/10 rounded-l-xl backdrop-blur-sm hover:bg-white/10 transition-colors z-10"
          initial={false}
          whileHover={{ x: -2 }}
        >
          <span className="text-white/40 text-xs rotate-180" style={{ writingMode: "vertical-rl" }}>
            Questions
          </span>
        </motion.button>
      )}

      <AnimatePresence initial={false}>
        {isPanelOpen && (
          <motion.aside
            key="panel"
            initial={{ x: 300, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 300, opacity: 0 }}
            transition={{ type: "spring", stiffness: 300, damping: 30 }}
            className="h-full w-72 flex flex-col"
            style={{
              background: "rgba(10,10,20,0.75)",
              backdropFilter: "blur(20px)",
              WebkitBackdropFilter: "blur(20px)",
              borderLeft: "1px solid rgba(255,255,255,0.07)",
            }}
          >
            {/* Header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/5">
              <div>
                <h3 className="text-white/80 font-semibold text-sm tracking-wide">Interview Progress</h3>
                <p className="text-white/25 text-xs mt-0.5">
                  {completedQuestions.length} of {questions.length} answered
                </p>
              </div>
              <button
                onClick={togglePanel}
                className="w-7 h-7 flex items-center justify-center rounded-lg text-white/30 hover:text-white/60 hover:bg-white/5 transition-colors"
              >
                ✕
              </button>
            </div>

            {/* Progress bar */}
            <div className="px-5 pt-3 pb-1">
              <div className="h-0.5 bg-white/5 rounded-full overflow-hidden">
                <motion.div
                  className="h-full bg-gradient-to-r from-cyan-500 to-blue-500 rounded-full"
                  animate={{
                    width: `${(completedQuestions.length / Math.max(questions.length, 1)) * 100}%`,
                  }}
                  transition={{ duration: 0.5 }}
                />
              </div>
            </div>

            {/* Question list */}
            <div className="flex-1 overflow-y-auto px-3 py-2 space-y-1 scrollbar-thin scrollbar-thumb-white/10">
              {questions.map((q, i) => {
                const isCompleted = q.completed;
                const isCurrent = i === currentIndex && !isCompleted;
                const isExpanded = expandedId === q.id;

                return (
                  <motion.div
                    key={q.id}
                    layout
                    className={`rounded-xl border transition-all cursor-pointer overflow-hidden ${
                      isCurrent
                        ? "border-cyan-500/30 bg-cyan-500/5"
                        : isCompleted
                        ? "border-white/5 bg-white/2 hover:bg-white/5"
                        : "border-white/3 bg-transparent opacity-40"
                    }`}
                    onClick={() => {
                      if (isCompleted) setExpandedId(isExpanded ? null : q.id);
                    }}
                  >
                    <div className="flex items-start gap-2.5 p-3">
                      {/* State icon */}
                      <div
                        className={`mt-0.5 flex-shrink-0 ${isCompleted ? "text-emerald-400" : isCurrent ? "text-cyan-400" : "text-white/20"}`}
                      >
                        {isCompleted ? (
                          <CheckIcon />
                        ) : isCurrent ? (
                          <DotIcon pulse={true} />
                        ) : (
                          <div className="w-2 h-2 rounded-full bg-white/15 mt-0.5" />
                        )}
                      </div>

                      <div className="flex-1 min-w-0">
                        {/* Question number */}
                        <p className="text-[10px] uppercase tracking-wider text-white/30 font-bold mb-0.5">
                          Q{i + 1}
                          {isCurrent && (
                            <span className="ml-2 text-cyan-400/80">Current</span>
                          )}
                        </p>

                        {/* Question text (truncated) */}
                        <p
                          className={`text-xs leading-relaxed ${
                            isCompleted ? "text-white/60" : isCurrent ? "text-white/80" : "text-white/25"
                          } ${!isExpanded ? "line-clamp-2" : ""}`}
                        >
                          {q.text}
                        </p>

                        {/* Summary (if completed) */}
                        {isCompleted && q.summary && (
                          <AnimatePresence>
                            {isExpanded && (
                              <motion.div
                                initial={{ height: 0, opacity: 0 }}
                                animate={{ height: "auto", opacity: 1 }}
                                exit={{ height: 0, opacity: 0 }}
                                transition={{ duration: 0.2 }}
                                className="overflow-hidden"
                              >
                                <div className="mt-2 pt-2 border-t border-white/5">
                                  <p className="text-[10px] uppercase tracking-wider text-emerald-400/60 font-bold mb-1">
                                    AI Feedback
                                  </p>
                                  <p className="text-xs text-white/40 leading-relaxed">{q.summary}</p>
                                </div>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        )}

                        {/* Expand hint */}
                        {isCompleted && (
                          <p className="text-[9px] text-white/20 mt-1">
                            {isExpanded ? "Tap to collapse" : "Tap for feedback"}
                          </p>
                        )}
                      </div>
                    </div>
                  </motion.div>
                );
              })}
            </div>

            {/* Footer */}
            <div className="px-5 py-4 border-t border-white/5">
              <div className="flex items-center gap-2">
                <div className="flex-1 text-center">
                  <p className="text-xs text-white/25">Answered</p>
                  <p className="text-lg font-bold text-white/70">{completedQuestions.length}</p>
                </div>
                <div className="w-px h-8 bg-white/5" />
                <div className="flex-1 text-center">
                  <p className="text-xs text-white/25">Remaining</p>
                  <p className="text-lg font-bold text-white/70">
                    {questions.length - completedQuestions.length}
                  </p>
                </div>
              </div>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>
    </div>
  );
};

export default QuestionHistory;
