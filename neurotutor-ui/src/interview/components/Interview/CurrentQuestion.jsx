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

  const currentQ = questions[currentIndex];
  if (!currentQ) return null;

  const isSpeaking = voiceState === "speaking";
  const isListening = voiceState === "listening";
  const isThinking = voiceState === "thinking";

  return (
    <div className="absolute top-0 left-0 right-0 flex flex-col items-center pt-8 px-8 pointer-events-none z-20">
      {/* Question number badge */}
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex items-center gap-2 mb-3"
      >
        <span className="text-xs font-bold uppercase tracking-[0.2em] text-white/30">
          Question {currentIndex + 1} of {questions.length}
        </span>
      </motion.div>

      {/* The question text */}
      <AnimatePresence mode="wait">
        <motion.p
          key={currentQ.id}
          initial={{ opacity: 0, y: 12, filter: "blur(4px)" }}
          animate={{
            opacity: isListening || isThinking ? 0.35 : 1,
            y: 0,
            filter: "blur(0px)",
          }}
          exit={{ opacity: 0, y: -8, filter: "blur(4px)" }}
          transition={{ duration: 0.55, ease: "easeOut" }}
          className="text-center font-medium leading-relaxed max-w-2xl"
          style={{
            fontSize: "clamp(1rem, 1.8vw, 1.25rem)",
            color: isSpeaking ? "rgba(255,255,255,0.95)" : "rgba(255,255,255,0.4)",
            textShadow: isSpeaking ? "0 0 40px rgba(255,255,255,0.2)" : "none",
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
    </div>
  );
};

export default CurrentQuestion;
