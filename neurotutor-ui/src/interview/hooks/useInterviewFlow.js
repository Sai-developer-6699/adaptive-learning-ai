import { useEffect, useRef, useCallback } from "react";
import useInterviewStore from "../stores/interviewStore";
import useAudio from "./useAudio";
import useMicrophone from "./useMicrophone";
import useInterviewSocket from "./useInterviewSocket";

/**
 * useInterviewFlow — Coordinates the full-duplex conversational interview flow.
 * Integrates WebSockets, two-phase playback, and barge-in interruption.
 */
const useInterviewFlow = () => {
  const voiceState = useInterviewStore((s) => s.voiceState);
  const setVoiceState = useInterviewStore((s) => s.setVoiceState);
  const questions = useInterviewStore((s) => s.questions);
  const currentIndex = useInterviewStore((s) => s.currentQuestionIndex);
  const currentQuestionAudioUrl = useInterviewStore((s) => s.currentQuestionAudioUrl);
  const isRealAPIActive = useInterviewStore((s) => s.isRealAPIActive);
  const sessionStatus = useInterviewStore((s) => s.sessionStatus);
  const avatarLoadStatus = useInterviewStore((s) => s.avatarLoadStatus);
  const isHandsFree = useInterviewStore((s) => s.isHandsFree);
  const registerWebSocketSend = useInterviewStore((s) => s.registerWebSocketSend);

  const { playSpeechSynthesis, playAudioFromUrl, stopAllAudio } = useAudio();
  const { isRecording, startRecording, stopRecording } = useMicrophone();
  
  // ── 1. WebSocket connection ──
  const { sendAudioChunk, sendInterrupt, isConnected } = useInterviewSocket();

  // Register WebSocket sender callback to the store
  useEffect(() => {
    if (isConnected) {
      registerWebSocketSend(sendAudioChunk);
    } else {
      registerWebSocketSend(null);
    }
  }, [isConnected, sendAudioChunk, registerWebSocketSend]);

  const currentQ = questions[currentIndex];
  const playbackStartTimeRef = useRef(0);
  const speechCancelledRef = useRef(false);

  // ── 1.5 Microphone Controls ──
  const startListening = useCallback(() => {
    if (sessionStatus !== "active") return;
    
    const isRecruiterSpeaking = voiceState === "speaking" || useInterviewStore.getState().isAcknowledging;
    
    // Interruption support: stop playback immediately on client & sync halt on server
    if (isRecruiterSpeaking) {
      speechCancelledRef.current = true;
      stopAllAudio();
      
      const offsetMs = playbackStartTimeRef.current ? Date.now() - playbackStartTimeRef.current : 0;
      sendInterrupt(offsetMs);
      console.log(`[useInterviewFlow] 🎙 Barge-in: student interrupted recruiter. Sent interrupt (offset: ${offsetMs}ms)`);
    }

    setVoiceState("listening");
    startRecording();
  }, [voiceState, sessionStatus, startRecording, setVoiceState, stopAllAudio, sendInterrupt]);

  const stopListening = useCallback(() => {
    if (voiceState !== "listening" || sessionStatus !== "active") return;
    stopRecording();
  }, [voiceState, sessionStatus, stopRecording]);

  // Helper: Promise wrapper for Speech Synthesis
  const playSpeechSynthesisAsync = useCallback((text) => {
    return new Promise((resolve) => {
      speechCancelledRef.current = false;
      playSpeechSynthesis(text, () => {
        resolve();
      });
    });
  }, [playSpeechSynthesis]);

  // Helper: Promise wrapper for URL Audio
  const playAudioFromUrlAsync = useCallback((url) => {
    return new Promise((resolve) => {
      speechCancelledRef.current = false;
      playAudioFromUrl(url, () => {
        resolve();
      });
    });
  }, [playAudioFromUrl]);

  // ── 2. Playback sequence logic (acknowledgment -> pause -> question) ──
  const playConversationalTurn = useCallback(async (acknowledgment, questionText, audioUrl) => {
    if (sessionStatus !== "active") return;
    
    stopAllAudio();
    speechCancelledRef.current = false;
    playbackStartTimeRef.current = Date.now();

    // If backend neural audio is available, play it directly
    if (audioUrl) {
      console.log(`[useInterviewFlow] 🔊 Playing pre-rendered neural voice: ${audioUrl}`);
      useInterviewStore.setState({ isAcknowledging: false, voiceState: "speaking" });
      const fullUrl = audioUrl.startsWith("http") ? audioUrl : `http://127.0.0.1:8000${audioUrl}`;
      await playAudioFromUrlAsync(fullUrl);
      
      if (speechCancelledRef.current) return;
      setVoiceState("idle");
      return;
    }

    // Step A: Play Acknowledgment (Browser Fallback)
    if (acknowledgment) {
      console.log(`[useInterviewFlow] 🔊 Playing acknowledgment: "${acknowledgment}"`);
      useInterviewStore.setState({ isAcknowledging: true, voiceState: "speaking" });
      await playSpeechSynthesisAsync(acknowledgment);
      
      if (speechCancelledRef.current) return;
      
      // Natural 600ms breathing/thinking pause between acknowledgment and question
      useInterviewStore.setState({ isAcknowledging: false, voiceState: "thinking" });
      await new Promise((r) => setTimeout(r, 600));
    }

    if (speechCancelledRef.current) return;

    // Step B: Play Question text (Browser Fallback)
    console.log(`[useInterviewFlow] 🔊 Playing question: "${questionText}"`);
    useInterviewStore.setState({ isAcknowledging: false, voiceState: "speaking" });
    
    playbackStartTimeRef.current = Date.now();
    await playSpeechSynthesisAsync(questionText);

    if (speechCancelledRef.current) return;

    // Transition to waiting/idle state
    console.log(`[useInterviewFlow] 🔊 Turn playback completed.`);
    setVoiceState("idle");
  }, [sessionStatus, stopAllAudio, playSpeechSynthesisAsync, playAudioFromUrlAsync, setVoiceState]);

  // Hook up callback in the store so WebSocket handler can trigger it
  useEffect(() => {
    useInterviewStore.setState({
      onNextQuestionReady: (acknowledgment, questionText, audioUrl) => {
        playConversationalTurn(acknowledgment, questionText, audioUrl);
      }
    });
    return () => {
      useInterviewStore.setState({ onNextQuestionReady: null });
    };
  }, [playConversationalTurn]);

  // ── 3. Auto-play question audio when voiceState changes to "speaking" (for initial question/HTTP fallback) ──
  useEffect(() => {
    if (voiceState !== "speaking" || !currentQ || sessionStatus !== "active" || avatarLoadStatus !== "success") return;

    // Skip if we are already playing via WebSocket callbacks
    if (useInterviewStore.getState().onNextQuestionReady && isConnected) return;

    console.log(`[useInterviewFlow] 🔊 Auto-play fallback triggered for question: "${currentQ.text.slice(0, 40)}..."`);

    const handleSpeechEnd = () => {
      setVoiceState("idle");
    };

    playbackStartTimeRef.current = Date.now();

    if (isRealAPIActive && currentQuestionAudioUrl) {
      const fullAudioUrl = currentQuestionAudioUrl.startsWith("http")
        ? currentQuestionAudioUrl
        : `http://127.0.0.1:8000${currentQuestionAudioUrl}`;
      playAudioFromUrl(fullAudioUrl, handleSpeechEnd);
    } else {
      playSpeechSynthesis(currentQ.text, handleSpeechEnd);
    }

    return () => {
      speechCancelledRef.current = true;
      stopAllAudio();
    };
  }, [
    voiceState,
    currentQ,
    currentQuestionAudioUrl,
    isRealAPIActive,
    sessionStatus,
    avatarLoadStatus,
    playAudioFromUrl,
    playSpeechSynthesis,
    stopAllAudio,
    setVoiceState,
    isConnected
  ]);

  // ── 4. Hands-Free Mode Auto-Listen Trigger ──
  useEffect(() => {
    if (isHandsFree && voiceState === "idle" && sessionStatus === "active" && avatarLoadStatus === "success") {
      console.log("[useInterviewFlow] 🎙️ Hands-Free Mode: Auto-starting microphone recording");
      const timer = setTimeout(() => {
        startListening();
      }, 300);
      return () => clearTimeout(timer);
    }
  }, [voiceState, isHandsFree, sessionStatus, avatarLoadStatus, startListening]);



  return {
    startListening,
    stopListening,
    isRecording,
  };
};

export default useInterviewFlow;
