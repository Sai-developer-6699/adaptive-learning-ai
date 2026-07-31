import { useRef, useEffect, useCallback } from "react";
import useInterviewStore from "../stores/interviewStore";

// Keep track of active audio nodes globally to prevent overlap
let activeAudioSource = null;
let activeUtterance = null;

const useAudio = () => {
  const voiceState = useInterviewStore((s) => s.voiceState);
  const setAudioLevel = useInterviewStore((s) => s.setAudioLevel);

  const audioContextRef = useRef(null);
  const analyserRef = useRef(null);
  const animFrameRef = useRef(null);
  const mockOscRef = useRef(0);
  const textUpdateIntervalRef = useRef(null);

  const speechCancelledRef = useRef(false);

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
    speechCancelledRef.current = true;
    
    // 1. Cancel speech synthesis
    if (window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
    if (activeUtterance) {
      activeUtterance = null;
    }
    if (textUpdateIntervalRef.current) {
      clearTimeout(textUpdateIntervalRef.current);
      textUpdateIntervalRef.current = null;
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
    speechCancelledRef.current = false;

    if (!window.speechSynthesis) {
      console.warn("[useAudio] ⚠️ SpeechSynthesis is not supported in this browser.");
      if (onEnd) onEnd();
      return;
    }

    // Force-resume SpeechSynthesis queue if it is currently paused
    if (window.speechSynthesis.paused) {
      console.log("[useAudio] 🔊 SpeechSynthesis was paused. Resuming queue.");
      window.speechSynthesis.resume();
    }

    // Start audio context if suspended
    if (audioContextRef.current && audioContextRef.current.state === "suspended") {
      audioContextRef.current.resume();
    }

    // Split paragraphs into sentences for natural phrasing and pauses
    const sentences = text.split(/(?<=[.?!])\s+/).filter(Boolean);
    let currentIndex = 0;

    const playNextSentence = () => {
      if (speechCancelledRef.current) return;

      if (currentIndex >= sentences.length) {
        console.log("[useAudio] 🔊 Full SpeechSynthesis sequence completed.");
        setAudioLevel(0);
        if (onEnd) onEnd();
        return;
      }

      const sentenceText = sentences[currentIndex];
      const utterance = new SpeechSynthesisUtterance(sentenceText);
      activeUtterance = utterance;

      // Select high-quality natural or Google neural voices if available
      const voices = window.speechSynthesis.getVoices();
      const preferredVoice =
        voices.find((v) => v.name.includes("Online (Natural)")) ||
        voices.find((v) => v.name.includes("Natural")) ||
        voices.find((v) => v.name.includes("Google US English")) ||
        voices.find((v) => v.name.includes("Neural")) ||
        voices.find((v) => v.lang.startsWith("en-US")) ||
        voices[0];

      if (preferredVoice) {
        utterance.voice = preferredVoice;
        console.log(`[useAudio] 🔊 Sentence ${currentIndex + 1}/${sentences.length} using voice: ${preferredVoice.name}`);
      }

      // Natural conversational pacing parameters
      utterance.rate = 0.98; // slightly relaxed rate to sound thoughtful
      utterance.pitch = 1.0;

      // Update mouth animation based on word boundaries
      utterance.onboundary = (e) => {
        if (speechCancelledRef.current) return;
        if (e.name === "word") {
          // Speak level simulation
          setAudioLevel(0.45 + Math.random() * 0.45);
          setTimeout(() => {
            if (!speechCancelledRef.current) setAudioLevel(0.08 + Math.random() * 0.12);
          }, 150);
        }
      };

      utterance.onend = () => {
        if (speechCancelledRef.current) return;
        
        // Decay mouth movement during pauses
        setAudioLevel(0);
        currentIndex++;

        // Calculate conversational pause duration based on punctuation
        let pauseMs = 500; // default pause between statements
        if (sentenceText.endsWith("?")) {
          pauseMs = 900; // longer pause after a question to let it sink in
        } else if (sentenceText.endsWith("!")) {
          pauseMs = 700;
        }

        // Wait before starting the next sentence
        textUpdateIntervalRef.current = setTimeout(playNextSentence, pauseMs);
      };

      utterance.onerror = (err) => {
        if (err.error === "interrupted" || speechCancelledRef.current) return;
        console.warn("[useAudio] 🔊 SpeechSynthesis sentence error:", err.error || err);
        setAudioLevel(0);
        currentIndex++;
        textUpdateIntervalRef.current = setTimeout(playNextSentence, 250);
      };

      // Set a backup timer for this specific sentence to avoid getting hung
      const sentenceWords = sentenceText.split(" ").length;
      const durationEstimate = (sentenceWords * 900) + 4000;
      
      textUpdateIntervalRef.current = setTimeout(() => {
        if (activeUtterance === utterance && !speechCancelledRef.current) {
          console.warn("[useAudio] ⚠️ Sentence timeout triggered. Force skipping to next sentence.");
          window.speechSynthesis.cancel();
          setAudioLevel(0);
          currentIndex++;
          playNextSentence();
        }
      }, durationEstimate);

      window.speechSynthesis.speak(utterance);
    };

    // Kick off the sentence sequence
    playNextSentence();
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
