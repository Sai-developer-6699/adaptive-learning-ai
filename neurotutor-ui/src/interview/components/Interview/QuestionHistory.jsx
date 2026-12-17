import React, { useState } from "react";
import useInterviewStore from "../../stores/interviewStore";

const QuestionHistory = ({ embedded = false }) => {
  const questions = useInterviewStore((s) => s.questions);
  const currentIndex = useInterviewStore((s) => s.currentQuestionIndex);
  const [expandedId, setExpandedId] = useState(null);

  const completedQuestions = questions.filter((q) => q.completed);
  const remainingCount = Math.max(0, questions.length - completedQuestions.length);
  const scored = completedQuestions.filter((q) => typeof q.score === "number");
  const avgScore =
    scored.length > 0
      ? Math.round(scored.reduce((acc, q) => acc + q.score, 0) / scored.length)
      : null;

  const Wrapper = embedded ? "div" : "aside";
  const wrapperClass = embedded
    ? "flex flex-col flex-1 min-h-0"
    : "bg-white border-2 border-[#0D111E] shadow-[6px_6px_0_#0D111E] p-5 flex flex-col h-full";

  return (
    <Wrapper className={wrapperClass}>
      {/* Header */}
      <div className="flex items-start justify-between gap-2 pb-3 border-b border-[#E2E6F2]">
        <div>
          <h3 className="font-arcade font-bold text-base text-[#0D111E] uppercase">
            INTERVIEW PROGRESS
          </h3>
          <p className="text-xs text-[#4B5568] mt-0.5">
            {completedQuestions.length} of {questions.length} answered
          </p>
        </div>
        <span className="bg-[#C9F61C] border border-[#0D111E] font-pixel text-[9px] px-2 py-1 text-[#0D111E] whitespace-nowrap">
          {avgScore !== null ? `AVG ${avgScore}%` : `${questions.length} QUEUED`}
        </span>
      </div>

      {/* Question Cards */}
      <div className="flex-1 overflow-y-auto py-3 space-y-2.5 max-h-[360px] lg:max-h-none">
        {questions.map((q, i) => {
          const isCompleted = q.completed;
          const isCurrent = i === currentIndex && !isCompleted;
          const isExpanded = expandedId === q.id;

          return (
            <div
              key={q.id}
              onClick={() => {
                if (isCompleted) setExpandedId(isExpanded ? null : q.id);
              }}
              className={`p-3 transition-colors ${
                isCurrent
                  ? "bg-[#C9F61C] border-2 border-[#0D111E]"
                  : isCompleted
                    ? "bg-[#ECFDF5] border-2 border-[#0D111E] cursor-pointer"
                    : "bg-[#F4F5FC] border border-[#D4D8EB]"
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="font-pixel text-[9px] text-[#0D111E] tracking-wider">
                  Q{i + 1} · {isCurrent ? "CURRENT" : isCompleted ? "DONE" : "QUEUED"}
                </span>
                {isCurrent && (
                  <span className="w-2 h-2 rounded-full bg-[#162BF5] inline-block" />
                )}
                {isCompleted && (
                  <span className="font-pixel text-[9px] text-[#065F46]">
                    {typeof q.score === "number" ? `${q.score}% ✓` : "✓"}
                  </span>
                )}
              </div>

              <p
                className={`text-xs leading-relaxed ${
                  isCurrent ? "text-[#0D111E] font-medium" : "text-[#4B5568]"
                } ${!isExpanded ? "line-clamp-2" : ""}`}
              >
                {q.text}
              </p>

              {isCompleted && q.summary && isExpanded && (
                <div className="mt-2 pt-2 border-t border-[#0D111E]/15">
                  <p className="font-pixel text-[8px] text-[#065F46] mb-1">
                    AI FEEDBACK
                  </p>
                  <p className="text-xs text-[#0D111E]/80">{q.summary}</p>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Bottom Answered / Remaining Boxes */}
      <div className="pt-3 border-t border-[#E2E6F2] grid grid-cols-2 gap-3">
        <div className="border-2 border-[#0D111E] bg-white p-2.5 text-center">
          <p className="font-pixel text-[9px] text-[#4B5568] mb-0.5">ANSWERED</p>
          <p className="font-arcade font-bold text-lg text-[#0D111E] tabular-nums">
            {completedQuestions.length}
          </p>
        </div>
        <div className="border-2 border-[#0D111E] bg-white p-2.5 text-center">
          <p className="font-pixel text-[9px] text-[#4B5568] mb-0.5">REMAINING</p>
          <p className="font-arcade font-bold text-lg text-[#0D111E] tabular-nums">
            {remainingCount}
          </p>
        </div>
      </div>
    </Wrapper>
  );
};

export default QuestionHistory;
