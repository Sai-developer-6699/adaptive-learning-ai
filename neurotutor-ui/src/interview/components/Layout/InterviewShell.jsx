import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import DigitalHumanCanvas from "../Avatar/DigitalHumanCanvas";
import CurrentQuestion from "../Interview/CurrentQuestion";
import InterviewControls from "../Interview/InterviewControls";
import LiveTranscriptPanel from "../Interview/LiveTranscriptPanel";
import useInterviewStore from "../../stores/interviewStore";

const LiveBadge = () => (
  <div className="flex items-center gap-1.5 px-2.5 py-1 bg-[#B91C1C] border-2 border-[#0D111E] text-white">
    <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
    <span className="font-pixel text-[9px] tracking-wider">REC · LIVE</span>
  </div>
);

const formatDuration = (seconds) => {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
};

const InterviewShell = () => {
  const navigate = useNavigate();
  const company = useInterviewStore((s) => s.company);
  const interviewType = useInterviewStore((s) => s.interviewType);
  const questions = useInterviewStore((s) => s.questions);
  const currentIndex = useInterviewStore((s) => s.currentQuestionIndex);
  const endInterview = useInterviewStore((s) => s.endInterview);
  const avatarLoadStatus = useInterviewStore((s) => s.avatarLoadStatus);
  const sessionStartedAt = useInterviewStore((s) => s.sessionStartedAt);

  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  useEffect(() => {
    const startTs = sessionStartedAt || Date.now();
    const update = () => {
      setElapsedSeconds(Math.max(0, Math.floor((Date.now() - startTs) / 1000)));
    };
    update();
    const id = setInterval(update, 1000);
    return () => clearInterval(id);
  }, [sessionStartedAt]);

  const showActiveUI = avatarLoadStatus === "success";
  const totalCount = Math.max(questions.length, 1);
  const typeLabel = (interviewType || "technical").replace(/_/g, " ").toUpperCase();

  const handleBack = async () => {
    const hasCompleted = await endInterview();
    if (!hasCompleted) {
      navigate("/interview");
    }
  };

  return (
    <div className="fixed inset-0 flex flex-col overflow-hidden bg-[#F2F3FA] text-[#0D111E] font-sans">
      {/* ── Top Video-Interview Header ── */}
      <header className="bg-white border-b-2 border-[#0D111E] px-4 sm:px-6 h-14 flex items-center justify-between flex-shrink-0 z-30">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={handleBack}
            title="Exit interview"
            className="w-8 h-8 bg-white border-2 border-[#0D111E] shadow-[2px_2px_0_#0D111E] hover:bg-[#F2F3FA] flex items-center justify-center transition-colors flex-shrink-0"
          >
            <ArrowLeft className="w-4 h-4 text-[#0D111E]" />
          </button>

          <div className="w-7 h-7 bg-[#162BF5] border-2 border-[#0D111E] flex items-center justify-center text-white font-pixel text-xs flex-shrink-0">
            N
          </div>

          <span className="font-arcade font-bold text-sm sm:text-base uppercase tracking-wide text-[#0D111E] truncate">
            AI INTERVIEW · {company ? `${company.toUpperCase()} · ` : ""}{typeLabel}
          </span>
        </div>

        <div className="flex items-center gap-2.5 flex-shrink-0">
          <div className="hidden sm:block bg-white border-2 border-[#0D111E] px-2.5 py-1 font-pixel text-[10px] text-[#0D111E] tabular-nums">
            {formatDuration(elapsedSeconds)}
          </div>
          {questions.length > 0 && showActiveUI && (
            <span className="font-pixel text-[10px] text-[#0D111E] tabular-nums px-1">
              Q{String(currentIndex + 1).padStart(2, "0")} / {String(totalCount).padStart(2, "0")}
            </span>
          )}
          <LiveBadge />
        </div>
      </header>

      {/* ── Main Interview Studio Workspace ── */}
      <div className="flex-1 overflow-y-auto p-3 sm:p-5">
        <div className="max-w-[1440px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch min-h-full">
          {/* Left Stage: Expanded Avatar Video Viewport + Active Prompt + Controls */}
          <div className="lg:col-span-8 flex flex-col justify-between gap-4 min-w-0">
            <DigitalHumanCanvas />
            {showActiveUI && <CurrentQuestion />}
            {showActiveUI && <InterviewControls />}
          </div>

          {/* Right Sidebar: Live Transcript + Real-Time Signals + Progress */}
          {showActiveUI && (
            <div className="lg:col-span-4 min-w-0">
              <LiveTranscriptPanel />
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default InterviewShell;
