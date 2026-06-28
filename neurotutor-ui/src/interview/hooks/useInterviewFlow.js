import { useEffect, useRef, useCallback } from "react";
import useInterviewStore from "../stores/interviewStore";
import useAudio from "./useAudio";
import useMicrophone from "./useMicrophone";

/**
 * useInterviewFlow — Coordinates the interview flow:
 *   - Fetches and plays question audio (Real URL or Speech Synthesis fallback).
 *   - Synchronizes avatar voice state with audio playback.
 *   - Starts and stops microphone recording on user action.
 */
const useInterviewFlow = () => {
  const voiceState = useInterviewStore((s) => s.voiceState);
  const setVoiceState = useInterviewStore((s) => s.setVoiceState);
  const questions = useInterviewStore((s) => s.questions);
  const currentIndex = useInterviewStore((s) => s.currentQuestionIndex);
  const currentQuestionAudioUrl = useInterviewStore((s) => s.currentQuestionAudioUrl);
  const isRealAPIActive = useInterviewStore((s) => s.isRealAPIActive);
  const sessionStatus = useInterviewStore((s) => s.sessionStatus);

  const { playSpeechSynthesis, playAudioFromUrl, stopAllAudio } = useAudio();
  const { isRecording, startRecording, stopRecording } = useMicrophone();

  const currentQ = questions[currentIndex];

  // ── 1. Auto-play question audio when voiceState changes to "speaking" ──
  useEffect(() => {
    if (voiceState !== "speaking" || !currentQ || sessionStatus !== "active") return;

    const handleSpeechEnd = () => {
      setVoiceState("idle");
    };

    // If real backend is active and returned an audio URL, play it
    if (isRealAPIActive && currentQuestionAudioUrl) {
      // The media URL might need backend host prepended (e.g. http://127.0.0.1:8000)
      const fullAudioUrl = currentQuestionAudioUrl.startsWith("http")
        ? currentQuestionAudioUrl
        : `http://127.0.0.1:8000${currentQuestionAudioUrl}`;

      playAudioFromUrl(fullAudioUrl, handleSpeechEnd);
    } else {
      // Fallback: use Web Speech Synthesis (makes sound play immediately!)
      playSpeechSynthesis(currentQ.text, handleSpeechEnd);
    }

    return () => {
      stopAllAudio();
    };
  }, [
    voiceState,
    currentQ,
    currentQuestionAudioUrl,
    isRealAPIActive,
    sessionStatus,
    playAudioFromUrl,
    playSpeechSynthesis,
    stopAllAudio,
    setVoiceState,
  ]);

  // ── 2. Microphone Controls (PTT triggers) ────────────────────────────────
  const startListening = useCallback(() => {
    if (voiceState !== "idle" || sessionStatus !== "active") return;
    setVoiceState("listening");
    startRecording();
  }, [voiceState, sessionStatus, startRecording, setVoiceState]);

  const stopListening = useCallback(() => {
    if (voiceState !== "listening" || sessionStatus !== "active") return;
    stopRecording();
    // note: useMicrophone calls submitResponse internally upon stop recording, 
    // which transitions the state to "thinking"
  }, [voiceState, sessionStatus, stopRecording]);

  return {
    startListening,
    stopListening,
    isRecording,
  };
};

export default useInterviewFlow;
