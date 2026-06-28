import { useRef, useEffect, useCallback } from "react";
import useInterviewStore from "../stores/interviewStore";

// Keep track of active audio nodes globally to prevent overlap
let activeAudioSource = null;
let activeUtterance = null;

const useAudio = () => {
  const audioContextRef = useRef(null);
  const analyserRef = useRef(null);
  const animFrameRef = useRef(null);
  const mockOscRef = useRef(0);
  const textUpdateIntervalRef = useRef(null);

  const voiceState = useInterviewStore((s) => s.voiceState);
  const setAudioLevel = useInterviewStore((s) => s.setAudioLevel);

  // ── Initialise AudioContext ─────────────────────────────────────────────
  const initAudio = useCallback(() => {
    if (audioContextRef.current) return;
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    analyserRef.current = analyser;
    audioContextRef.current = ctx;
  }, []);

  // ── Stop all active speech & audio ──────────────────────────────────────
  const stopAllAudio = useCallback(() => {
    // 1. Cancel speech synthesis
    if (window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
    if (activeUtterance) {
      activeUtterance = null;
    }
    if (textUpdateIntervalRef.current) {
      clearInterval(textUpdateIntervalRef.current);
    }

    // 2. Stop audio buffer source
    if (activeAudioSource) {
      try {
        activeAudioSource.stop();
      } catch (e) {}
      activeAudioSource = null;
    }
  }, []);

  // ── Play back via browser TTS (Speech Synthesis) ─────────────────────────
  const playSpeechSynthesis = useCallback((text, onEnd) => {
    stopAllAudio();
    if (!window.speechSynthesis) {
      if (onEnd) onEnd();
      return;
    }

    // Start audio context if suspended
    if (audioContextRef.current && audioContextRef.current.state === "suspended") {
      audioContextRef.current.resume();
    }

    const utterance = new SpeechSynthesisUtterance(text);
    activeUtterance = utterance;

    // Try to get a high-quality English voice
    const voices = window.speechSynthesis.getVoices();
    const defaultVoice = voices.find(
      (v) =>
        v.name.includes("Google US English") ||
        v.name.includes("Natural") ||
        v.lang.startsWith("en-US")
    );
    if (defaultVoice) {
      utterance.voice = defaultVoice;
    }
    utterance.rate = 1.05; // Slightly faster, feels natural

    // Update audio level based on word boundaries to match mouth animation
    utterance.onboundary = (e) => {
      if (e.name === "word") {
        // High amplitude on new words
        setAudioLevel(0.5 + Math.random() * 0.45);
        setTimeout(() => setAudioLevel(0.1 + Math.random() * 0.15), 180);
      }
    };

    utterance.onend = () => {
      setAudioLevel(0);
      if (onEnd) onEnd();
    };

    utterance.onerror = (err) => {
      if (err.error === "interrupted") return;
      console.warn("SpeechSynthesis status:", err.error || err);
      setAudioLevel(0);
      if (onEnd) onEnd();
    };

    // Backup timer in case onend doesn't trigger
    const durationEstimate = (text.split(" ").length * 400) + 1200; // ms
    textUpdateIntervalRef.current = setTimeout(() => {
      if (activeUtterance === utterance) {
        setAudioLevel(0);
        window.speechSynthesis.cancel();
        if (onEnd) onEnd();
      }
    }, durationEstimate);

    window.speechSynthesis.speak(utterance);
  }, [stopAllAudio, setAudioLevel]);

  // ── Play back WAV file from API url ─────────────────────────────────────
  const playAudioFromUrl = useCallback(async (url, onEnd) => {
    stopAllAudio();
    initAudio();

    try {
      const response = await fetch(url);
      const arrayBuffer = await response.arrayBuffer();
      
      if (!audioContextRef.current) return;
      const audioBuffer = await audioContextRef.current.decodeAudioData(arrayBuffer);

      const source = audioContextRef.current.createBufferSource();
      source.buffer = audioBuffer;

      // Connect: source -> analyser -> speakers
      source.connect(analyserRef.current);
      analyserRef.current.connect(audioContextRef.current.destination);

      activeAudioSource = source;

      source.onended = () => {
        setAudioLevel(0);
        if (onEnd) onEnd();
      };

      if (audioContextRef.current.state === "suspended") {
        await audioContextRef.current.resume();
      }

      source.start(0);
    } catch (error) {
      console.error("Error playing audio URL:", error);
      // Fallback to Speech Synthesis if url fails or returns 404
      const currentQText = useInterviewStore.getState().questions[useInterviewStore.getState().currentQuestionIndex]?.text;
      if (currentQText) {
        playSpeechSynthesis(currentQText, onEnd);
      } else if (onEnd) {
        onEnd();
      }
    }
  }, [initAudio, stopAllAudio, setAudioLevel, playSpeechSynthesis]);

  // ── Real-time Analyser loop ─────────────────────────────────────────────
  useEffect(() => {
    const isPlayingRealAudio = !!activeAudioSource;
    const isListening = voiceState === "listening";

    const tick = () => {
      if (isPlayingRealAudio && analyserRef.current) {
        // Read real amplitude from buffer playing
        const bufferLength = analyserRef.current.frequencyBinCount;
        const dataArray = new Uint8Array(bufferLength);
        analyserRef.current.getByteTimeDomainData(dataArray);

        // Calculate root-mean-square (RMS) for amplitude
        let sum = 0;
        for (let i = 0; i < bufferLength; i++) {
          const val = (dataArray[i] - 128) / 128;
          sum += val * val;
        }
        const rms = Math.sqrt(sum / bufferLength);
        setAudioLevel(Math.min(rms * 4.5, 1)); // scale up for visual effect
      } else if (isListening) {
        // Soft pulsing for mic listening state
        mockOscRef.current += 0.035;
        const baseLevel = 0.2 + Math.sin(mockOscRef.current) * 0.1;
        setAudioLevel(Math.max(0, Math.min(1, baseLevel + (Math.random() - 0.5) * 0.04)));
      } else if (voiceState !== "speaking") {
        // Decay
        setAudioLevel((prev) => {
          const next = prev * 0.85;
          return next < 0.01 ? 0 : next;
        });
      }

      animFrameRef.current = requestAnimationFrame(tick);
    };

    animFrameRef.current = requestAnimationFrame(tick);
    return () => {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    };
  }, [voiceState, setAudioLevel]);

  // ── Cleanup on unmount ──────────────────────────────────────────────────
  useEffect(() => {
    return () => {
      stopAllAudio();
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    };
  }, [stopAllAudio]);

  return {
    initAudio,
    stopAllAudio,
    playSpeechSynthesis,
    playAudioFromUrl,
  };
};

export default useAudio;
