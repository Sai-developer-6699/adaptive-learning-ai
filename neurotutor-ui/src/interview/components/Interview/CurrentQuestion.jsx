import React, { useState } from "react";
import { motion as Motion } from "framer-motion";
import { Code2 } from "lucide-react";
import useInterviewStore from "../../stores/interviewStore";

const CurrentQuestion = () => {
  const voiceState = useInterviewStore((s) => s.voiceState);
  const questions = useInterviewStore((s) => s.questions);
  const currentIndex = useInterviewStore((s) => s.currentQuestionIndex);
  const warningMessage = useInterviewStore((s) => s.warningMessage);
  const isInterviewEnded = useInterviewStore((s) => s.isInterviewEnded);
  const submitTextResponse = useInterviewStore((s) => s.submitTextResponse);

  const [showScratchpad, setShowScratchpad] = useState(false);
  const [scratchNotes, setScratchNotes] = useState("");

  const currentQ = questions[currentIndex];
  if (!currentQ) return null;

  const statusText =
    voiceState === "listening"
      ? "LISTENING TO YOUR RESPONSE…"
      : voiceState === "thinking"
        ? "DANIEL IS ANALYZING YOUR ANSWER…"
        : voiceState === "speaking"
          ? "DANIEL IS SPEAKING…"
          : "CLICK ANSWER QUESTION OR USE SCRATCHPAD";

  const handleSubmitScratchpad = async () => {
    const trimmed = scratchNotes.trim();
    if (!trimmed || voiceState === "thinking" || isInterviewEnded) return;
    const words = trimmed.split(/\s+/).length;
    setScratchNotes("");
    setShowScratchpad(false);
    await submitTextResponse(trimmed, Math.max(10, words * 0.5));
  };

  return (
    <div className="w-full bg-white border-2 border-[#0D111E] shadow-[6px_6px_0_#0D111E] px-5 py-4 flex flex-col gap-3">
      {/* Top Meta Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="bg-[#162BF5] text-white border border-[#0D111E] px-2.5 py-1 font-pixel text-[9px] tracking-wider uppercase">
            ACTIVE PROMPT · {currentQ.category ? String(currentQ.category).replace(/_/g, " ") : "GENERAL"}
          </span>
          {currentQ.difficulty && (
            <span className="bg-[#F4F6FD] text-[#0D111E] border border-[#0D111E] px-2 py-1 font-pixel text-[9px] uppercase">
              {currentQ.difficulty}
            </span>
          )}
          <span className="font-pixel text-[9px] text-[#4B5568] uppercase tracking-wider">
            Q{currentIndex + 1}/{questions.length}
          </span>
        </div>

        <button
          type="button"
          onClick={() => setShowScratchpad((v) => !v)}
          className={`flex items-center gap-1.5 px-2.5 py-1 border-2 border-[#0D111E] shadow-[2px_2px_0_#0D111E] font-pixel text-[9px] transition-colors ${
            showScratchpad ? "bg-[#C9F61C] text-[#0D111E]" : "bg-white text-[#0D111E] hover:bg-[#F2F3FA]"
          }`}
        >
          <Code2 className="w-3.5 h-3.5" />
          <span>SCRATCHPAD</span>
        </button>
      </div>

      {/* Question Prompt Text */}
      <Motion.p
        key={currentQ.id}
        initial={{ opacity: 0, y: 4 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22, ease: "easeOut" }}
        className="font-arcade font-bold text-base sm:text-xl text-[#0D111E] leading-snug"
      >
        {currentQ.text}
      </Motion.p>

      {/* Expandable Technical Scratchpad / Notes */}
      {showScratchpad && (
        <div className="border-t-2 border-[#E2E6F2] pt-3 flex flex-col gap-2">
          <textarea
            rows={3}
            value={scratchNotes}
            onChange={(e) => setScratchNotes(e.target.value)}
            disabled={voiceState === "thinking" || isInterviewEnded}
            placeholder="Draft key points, architecture notes, or pseudocode here — submit directly as your answer or keep as talking notes…"
            className="w-full p-2.5 border-2 border-[#0D111E] bg-[#F4F6FD] font-mono text-xs text-[#0D111E] focus:outline-none focus:bg-white"
          />
          <div className="flex items-center justify-between gap-2">
            <span className="font-pixel text-[8px] text-[#4B5568]">
              SCRATCHPAD NOTES ARE SUBMITTED ONLY WHEN YOU CLICK SUBMIT
            </span>
            <button
              type="button"
              onClick={handleSubmitScratchpad}
              disabled={!scratchNotes.trim() || voiceState === "thinking" || isInterviewEnded}
              className="px-3.5 py-1.5 bg-[#162BF5] text-white border-2 border-[#0D111E] shadow-[2px_2px_0_#0D111E] font-pixel text-[9px] disabled:opacity-45"
            >
              {voiceState === "thinking" ? "EVALUATING…" : "SUBMIT AS ANSWER →"}
            </button>
          </div>
        </div>
      )}

      {/* Subtle Voice / State Cue */}
      <div className="flex items-center justify-between gap-2 text-[9px] font-pixel tracking-wider text-[#4B5568]">
        <div className="flex items-center gap-2">
          {voiceState === "listening" && (
            <span className="w-2 h-2 bg-[#162BF5] inline-block animate-pulse" />
          )}
          {voiceState === "thinking" && (
            <span className="w-2 h-2 bg-[#F59E0B] inline-block animate-pulse" />
          )}
          {voiceState === "speaking" && (
            <span className="w-2 h-2 bg-[#C9F61C] border border-[#0D111E] inline-block animate-pulse" />
          )}
          <span>{statusText}</span>
        </div>
      </div>

      {/* Warning Toast */}
      {warningMessage && (
        <div className="px-3.5 py-2 border-2 border-[#0D111E] bg-[#FEE2E2] text-[#991B1B] font-pixel text-[9px]">
          {warningMessage}
        </div>
      )}
    </div>
  );
};

export default CurrentQuestion;
