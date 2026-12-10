import React, { useState } from "react";
import { motion as Motion } from "framer-motion";
import { useNavigate } from "react-router-dom";
import {
  Keyboard,
  Mic,
  MicOff,
  PhoneOff,
  Video,
  VideoOff,
  AudioLines,
} from "lucide-react";
import useInterviewStore from "../../stores/interviewStore";
import useInterviewFlow from "../../hooks/useInterviewFlow";

const InterviewControls = () => {
  const isMuted = useInterviewStore((s) => s.isMuted);
  const toggleMute = useInterviewStore((s) => s.toggleMute);
  const isCameraOn = useInterviewStore((s) => s.isCameraOn);
  const toggleCamera = useInterviewStore((s) => s.toggleCamera);
  const voiceState = useInterviewStore((s) => s.voiceState);
  const endInterview = useInterviewStore((s) => s.endInterview);
  const isInterviewEnded = useInterviewStore((s) => s.isInterviewEnded);
  const isHandsFree = useInterviewStore((s) => s.isHandsFree);
  const toggleHandsFree = useInterviewStore((s) => s.toggleHandsFree);
  const submitTextResponse = useInterviewStore((s) => s.submitTextResponse);

  const { startListening, stopListening } = useInterviewFlow();
  const navigate = useNavigate();

  const pressStartTimeRef = React.useRef(0);
  const isHoldingRef = React.useRef(false);
  const [isToggleMode, setIsToggleMode] = useState(false);
  const [textMode, setTextMode] = useState(false);
  const [typedAnswer, setTypedAnswer] = useState("");

  const canSpeak =
    (voiceState === "idle" || voiceState === "speaking") &&
    !isMuted &&
    !isInterviewEnded;
  const isListening = voiceState === "listening";

  const handleMicDown = (e) => {
    if (e?.cancelable) e.preventDefault();
    if (isHandsFree) return;
    if (!canSpeak && !isListening) return;

    if (isListening && isToggleMode) {
      setIsToggleMode(false);
      stopListening();
      return;
    }

    if (!canSpeak) return;

    pressStartTimeRef.current = Date.now();
    isHoldingRef.current = true;
    setIsToggleMode(false);
    startListening();
  };

  const handleMicUp = (e) => {
    if (e?.cancelable) e.preventDefault();
    if (isHandsFree || !isListening) return;

    const pressDuration = Date.now() - pressStartTimeRef.current;
    isHoldingRef.current = false;

    if (pressDuration < 350) {
      setIsToggleMode(true);
    } else {
      setIsToggleMode(false);
      stopListening();
    }
  };

  const handleMouseLeave = () => {
    if (isHandsFree) return;
    if (isHoldingRef.current && isListening && !isToggleMode) {
      isHoldingRef.current = false;
      stopListening();
    }
  };

  const handleEnd = async () => {
    const hasCompleted = await endInterview();
    if (!hasCompleted) {
      navigate("/interview");
    }
  };

  const handleSubmitTyped = async (e) => {
    e.preventDefault();
    if (!typedAnswer.trim() || voiceState === "thinking") return;
    const val = typedAnswer.trim();
    setTypedAnswer("");
    setTextMode(false);
    await submitTextResponse(val, Math.max(8, val.split(/\s+/).length * 0.5));
  };

  const primaryLabel = isListening
    ? isHandsFree
      ? "LISTENING…"
      : isToggleMode
        ? "STOP & SUBMIT"
        : "RELEASE TO SEND"
    : voiceState === "thinking"
      ? "EVALUATING…"
      : voiceState === "speaking"
        ? "ANSWER QUESTION"
        : isHandsFree
          ? "AUTO READY"
          : "ANSWER QUESTION";

  return (
    <div className="w-full flex flex-col gap-3">
      {textMode && (
        <form
          onSubmit={handleSubmitTyped}
          className="bg-white border-2 border-[#0D111E] shadow-[5px_5px_0_#0D111E] p-3 flex flex-col sm:flex-row gap-2.5"
        >
          <textarea
            rows={2}
            value={typedAnswer}
            onChange={(e) => setTypedAnswer(e.target.value)}
            disabled={voiceState === "thinking" || isInterviewEnded}
            placeholder="Type your interview answer here (evaluated with the same AI rubric)…"
            className="flex-1 p-2.5 border-2 border-[#0D111E] bg-[#F4F6FD] text-xs sm:text-sm focus:outline-none focus:bg-white"
          />
          <button
            type="submit"
            disabled={!typedAnswer.trim() || voiceState === "thinking" || isInterviewEnded}
            className="px-5 py-2 bg-[#162BF5] text-white border-2 border-[#0D111E] shadow-[2px_2px_0_#0D111E] font-pixel text-[10px] disabled:opacity-50"
          >
            {voiceState === "thinking" ? "EVALUATING…" : "SUBMIT →"}
          </button>
        </form>
      )}

      <div className="bg-white border-2 border-[#0D111E] shadow-[6px_6px_0_#0D111E] px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
        {/* Left: Mute, Camera, Auto */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleMute}
            className={`px-3 py-2 border-2 border-[#0D111E] shadow-[2px_2px_0_#0D111E] font-pixel text-[9px] flex items-center gap-1.5 transition-colors ${
              isMuted ? "bg-[#FEE2E2] text-[#991B1B]" : "bg-white text-[#0D111E] hover:bg-[#F2F3FA]"
            }`}
          >
            {isMuted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
            <span>{isMuted ? "UNMUTE" : "MUTE"}</span>
          </button>

          <button
            type="button"
            onClick={toggleCamera}
            className={`px-3 py-2 border-2 border-[#0D111E] shadow-[2px_2px_0_#0D111E] font-pixel text-[9px] flex items-center gap-1.5 transition-colors ${
              isCameraOn ? "bg-[#C9F61C] text-[#0D111E]" : "bg-white text-[#0D111E] hover:bg-[#F2F3FA]"
            }`}
          >
            {isCameraOn ? <Video className="w-3.5 h-3.5" /> : <VideoOff className="w-3.5 h-3.5" />}
            <span>CAMERA</span>
          </button>

          <button
            type="button"
            onClick={toggleHandsFree}
            title="Auto-listen right after Daniel finishes speaking"
            className={`hidden sm:flex px-3 py-2 border-2 border-[#0D111E] shadow-[2px_2px_0_#0D111E] font-pixel text-[9px] items-center gap-1.5 transition-colors ${
              isHandsFree ? "bg-[#C9F61C] text-[#0D111E]" : "bg-white text-[#0D111E] hover:bg-[#F2F3FA]"
            }`}
          >
            <AudioLines className="w-3.5 h-3.5" />
            <span>AUTO</span>
          </button>
        </div>

        {/* Center: Primary Answer Question Voice CTA */}
        <Motion.button
          type="button"
          onMouseDown={handleMicDown}
          onMouseUp={handleMicUp}
          onMouseLeave={handleMouseLeave}
          onTouchStart={handleMicDown}
          onTouchEnd={handleMicUp}
          disabled={(!canSpeak && !isListening) || isInterviewEnded || isHandsFree}
          whileTap={canSpeak && !isHandsFree ? { scale: 0.97 } : {}}
          className={`px-5 sm:px-7 py-2.5 border-2 border-[#0D111E] shadow-[3px_3px_0_#0D111E] font-pixel text-[10px] tracking-wider flex items-center gap-2 transition-colors ${
            isListening
              ? "bg-[#C9F61C] text-[#0D111E]"
              : voiceState === "thinking"
                ? "bg-[#FEF3C7] text-[#0D111E]"
                : "bg-[#162BF5] hover:bg-[#1122CC] text-white"
          } ${isInterviewEnded ? "opacity-40 cursor-not-allowed" : isHandsFree ? "opacity-85 cursor-default" : "cursor-pointer"}`}
        >
          <Mic className="w-4 h-4" />
          <span>{primaryLabel}</span>
        </Motion.button>

        {/* Right: Type toggle + End Session */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setTextMode((v) => !v)}
            className={`px-3 py-2 border-2 border-[#0D111E] shadow-[2px_2px_0_#0D111E] font-pixel text-[9px] flex items-center gap-1.5 transition-colors ${
              textMode ? "bg-[#C9F61C] text-[#0D111E]" : "bg-white text-[#0D111E] hover:bg-[#F2F3FA]"
            }`}
          >
            <Keyboard className="w-3.5 h-3.5" />
            <span>{textMode ? "VOICE" : "TYPE"}</span>
          </button>

          <button
            type="button"
            onClick={handleEnd}
            className="px-3.5 py-2 border-2 border-[#0D111E] shadow-[2px_2px_0_#0D111E] bg-[#FEE2E2] hover:bg-[#FECACA] text-[#991B1B] font-pixel text-[9px] flex items-center gap-1.5 transition-colors"
          >
            <PhoneOff className="w-3.5 h-3.5" />
            <span>END</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default InterviewControls;
