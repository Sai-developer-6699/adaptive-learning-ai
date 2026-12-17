import React, { useState } from "react";
import useInterviewStore from "../../stores/interviewStore";
import VoiceVisualizer from "../Voice/VoiceVisualizer";
import QuestionHistory from "./QuestionHistory";

const formatOffset = (sec = 0) => {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
};

const LiveTranscriptPanel = () => {
  const [activeTab, setActiveTab] = useState("transcript"); // transcript | progress
  const transcriptEntries = useInterviewStore((s) => s.transcriptEntries);
  const liveSignals = useInterviewStore((s) => s.liveSignals);
  const questions = useInterviewStore((s) => s.questions);
  const voiceState = useInterviewStore((s) => s.voiceState);

  const completedCount = questions.filter((q) => q.completed).length;

  return (
    <aside className="bg-white border-2 border-[#0D111E] shadow-[6px_6px_0_#0D111E] p-4 flex flex-col h-full min-h-[420px]">
      {/* Tab Switcher */}
      <div className="grid grid-cols-2 gap-2 pb-3.5 border-b border-[#E2E6F2]">
        <button
          type="button"
          onClick={() => setActiveTab("transcript")}
          className={`py-2 px-2.5 border-2 border-[#0D111E] font-pixel text-[9px] tracking-wider transition-colors ${
            activeTab === "transcript"
              ? "bg-[#C9F61C] text-[#0D111E] shadow-[2px_2px_0_#0D111E]"
              : "bg-white text-[#4B5568] hover:bg-[#F2F3FA]"
          }`}
        >
          LIVE TRANSCRIPT
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("progress")}
          className={`py-2 px-2.5 border-2 border-[#0D111E] font-pixel text-[9px] tracking-wider transition-colors ${
            activeTab === "progress"
              ? "bg-[#C9F61C] text-[#0D111E] shadow-[2px_2px_0_#0D111E]"
              : "bg-white text-[#4B5568] hover:bg-[#F2F3FA]"
          }`}
        >
          PROGRESS ({completedCount}/{questions.length})
        </button>
      </div>

      {activeTab === "progress" ? (
        <div className="flex-1 flex flex-col min-h-0 pt-3">
          <QuestionHistory embedded />
        </div>
      ) : (
        <div className="flex-1 flex flex-col min-h-0 pt-3 gap-3">
          {/* Chronological Conversation Log */}
          <div className="flex-1 overflow-y-auto space-y-2.5 pr-0.5 max-h-[360px] lg:max-h-none">
            {transcriptEntries.length === 0 ? (
              <div className="border border-[#D4D8EB] bg-[#F4F6FD] p-3 text-xs text-[#4B5568]">
                Conversation transcript will appear here as Daniel speaks and your answers are transcribed.
              </div>
            ) : (
              transcriptEntries.map((entry) => {
                const isCandidate = entry.role === "candidate";
                return (
                  <div
                    key={entry.id}
                    className={`border-2 border-[#0D111E] p-3 ${
                      isCandidate ? "bg-white" : "bg-[#EEF2FF]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span
                        className={`font-pixel text-[9px] tracking-wider ${
                          isCandidate ? "text-[#0D111E]" : "text-[#162BF5]"
                        }`}
                      >
                        {entry.speaker} · {formatOffset(entry.secondsOffset)}
                      </span>
                      {typeof entry.score === "number" && (
                        <span className="bg-[#C9F61C] border border-[#0D111E] px-1.5 py-0.5 font-pixel text-[8px] text-[#0D111E]">
                          {entry.score}%
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#0D111E] leading-relaxed">
                      {entry.text}
                    </p>
                  </div>
                );
              })
            )}
          </div>

          {/* Live Waveform Strip */}
          <div className="border border-[#D4D8EB] bg-[#F4F6FD] px-3 py-1.5">
            <div className="flex items-center justify-between mb-1">
              <span className="font-pixel text-[8px] text-[#4B5568]">
                AUDIO FEED
              </span>
              <span className="font-pixel text-[8px] text-[#162BF5] uppercase">
                {voiceState}
              </span>
            </div>
            <VoiceVisualizer />
          </div>

          {/* Real-Time Signals Card */}
          <div className="bg-[#C9F61C] border-2 border-[#0D111E] shadow-[3px_3px_0_#0D111E] p-3">
            <p className="font-pixel text-[9px] text-[#0D111E] tracking-wider mb-1.5">
              REAL-TIME SIGNALS
            </p>
            <div className="flex items-center justify-between font-pixel text-[10px] text-[#0D111E]">
              <span>
                CLARITY:{" "}
                {liveSignals?.clarity !== null && liveSignals?.clarity !== undefined
                  ? `${liveSignals.clarity}%`
                  : "—"}
              </span>
              <span>
                PACE:{" "}
                {liveSignals?.paceWpm !== null && liveSignals?.paceWpm !== undefined
                  ? `${liveSignals.paceWpm} WPM`
                  : "—"}
              </span>
            </div>
            {liveSignals?.fillerCount !== null && liveSignals?.fillerCount !== undefined && (
              <p className="font-pixel text-[8px] text-[#0D111E]/80 mt-1">
                FILLERS DETECTED: {liveSignals.fillerCount}
              </p>
            )}
          </div>
        </div>
      )}
    </aside>
  );
};

export default LiveTranscriptPanel;
