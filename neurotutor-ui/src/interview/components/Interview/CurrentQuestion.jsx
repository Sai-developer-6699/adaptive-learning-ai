import React from "react";
import { motion, AnimatePresence } from "framer-motion";
import useInterviewStore from "../../stores/interviewStore";

/**
 * CurrentQuestion — displays the current interview question as a
 * centered text overlay at the top of the avatar area.
 *
 * Appears when the avatar is speaking (AI is asking the question),
 * then fades to a subtle reminder during the user's listening/speaking turn.
 */

const CurrentQuestion = () => {
  const voiceState = useInterviewStore((s) => s.voiceState);
  const questions = useInterviewStore((s) => s.questions);
  const currentIndex = useInterviewStore((s) => s.currentQuestionIndex);
  const warningMessage = useInterviewStore((s) => s.warningMessage);

  const currentQ = questions[currentIndex];
  if (!currentQ) return null;

  const isSpeaking = voiceState === "speaking";
  const isListening = voiceState === "listening";
  const isThinking = voiceState === "thinking";

  return (
    <div className="absolute top-6 left-1/2 -translate-x-1/2 w-[90%] max-w-xl bg-white/[0.03] border border-white/5 backdrop-blur-md px-6 py-4 rounded-2xl flex flex-col items-center shadow-2xl z-20 pointer-events-auto">
      {/* Question number badge */}
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex items-center gap-2 mb-2.5"
      >
        <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/30">
          Question {currentIndex + 1} of {questions.length}
        </span>
      </motion.div>

      {/* The question text */}
      <AnimatePresence mode="wait">
        <motion.p
          key={currentQ.id}
          initial={{ opacity: 0, y: 12, filter: "blur(4px)" }}
          animate={{
            opacity: isListening || isThinking ? 0.45 : 1,
            y: 0,
            filter: "blur(0px)",
          }}
          exit={{ opacity: 0, y: -8, filter: "blur(4px)" }}
          transition={{ duration: 0.55, ease: "easeOut" }}
          className="text-center font-medium leading-relaxed max-w-lg text-white/90"
          style={{
            fontSize: "0.95rem",
            textShadow: isSpeaking ? "0 0 30px rgba(255,255,255,0.15)" : "none",
          }}
        >
          {currentQ.text}
        </motion.p>
      </AnimatePresence>

      {/* Status hint — no labels, just a tiny state dot */}
      <motion.div
        className="mt-4 flex items-center gap-2"
        animate={{ opacity: 1 }}
      >
        {voiceState === "idle" && (
          <motion.div
            className="flex items-center gap-1.5 text-xs text-white/25 font-medium"
            animate={{ opacity: [0.5, 0.9, 0.5] }}
            transition={{ duration: 2, repeat: Infinity }}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-white/30 inline-block" />
            Press to respond
          </motion.div>
        )}
        {voiceState === "listening" && (
          <motion.div
            className="flex items-center gap-1.5 text-xs text-cyan-400/70 font-medium"
            animate={{ opacity: [0.6, 1, 0.6] }}
            transition={{ duration: 1, repeat: Infinity }}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 inline-block animate-pulse" />
            Listening…
          </motion.div>
        )}
        {voiceState === "thinking" && (
          <motion.div className="flex items-center gap-1.5 text-xs text-amber-400/70 font-medium">
            <motion.span
              className="w-1.5 h-1.5 rounded-full bg-amber-400 inline-block"
              animate={{ opacity: [0.4, 1, 0.4] }}
              transition={{ duration: 0.8, repeat: Infinity }}
            />
            Processing…
          </motion.div>
        )}
      </motion.div>

      {/* Warning Message Toast */}
      <AnimatePresence>
        {warningMessage && (
          <motion.div
            initial={{ opacity: 0, y: -20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.95 }}
            className="mt-4 px-4 py-2.5 rounded-xl border border-red-500/20 bg-red-500/10 backdrop-blur-md flex items-center gap-2 pointer-events-auto shadow-lg"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-red-400 animate-pulse" />
            <span className="text-red-300 text-xs font-semibold">{warningMessage}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default CurrentQuestion;
