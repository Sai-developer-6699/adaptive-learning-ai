import { useRef, useEffect, useCallback } from "react";
import useInterviewStore from "../stores/interviewStore";
import { generateVisemesFromText } from "../utils/visemeGenerator";

// Keep track of active audio nodes & decoded buffer cache globally
let activeAudioSource = null;
let activeUtterance = null;
const decodedAudioCache = new Map();
const inFlightAudioFetches = new Map();

const useAudio = () => {
  const voiceState = useInterviewStore((s) => s.voiceState);
  const setAudioLevel = useInterviewStore((s) => s.setAudioLevel);
  const setSpeechPlayback = useInterviewStore((s) => s.setSpeechPlayback);
  const clearSpeechPlayback = useInterviewStore((s) => s.clearSpeechPlayback);

  const audioContextRef = useRef(null);
  const analyserRef = useRef(null);
  const animFrameRef = useRef(null);
  const mockOscRef = useRef(0);
  const textUpdateIntervalRef = useRef(null);
  const playbackTokenRef = useRef(0);
  const abortControllerRef = useRef(null);
  const speechCancelledRef = useRef(false);

  // ── Initialise AudioContext once ────────────────────────────────────────
  const initAudio = useCallback(() => {
    if (!audioContextRef.current) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      const ctx = new AudioCtx({ latencyHint: "interactive" });
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      // Connect analyser -> destination once to prevent stacking gain across turns
      analyser.connect(ctx.destination);
      analyserRef.current = analyser;
      audioContextRef.current = ctx;
    }
    if (audioContextRef.current.state === "suspended") {
      audioContextRef.current.resume().catch(() => {});
    }
    return audioContextRef.current;
  }, []);

  // ── Decode URL to AudioBuffer with caching & deduplication ─────────────
  const loadAudioBuffer = useCallback(
    async (url, signal) => {
      if (decodedAudioCache.has(url)) {
        return decodedAudioCache.get(url);
      }

      const ctx = initAudio();
      let promise = inFlightAudioFetches.get(url);
      if (!promise) {
        promise = fetch(url, { signal, cache: "force-cache" })
          .then((res) => {
            if (!res.ok) throw new Error(`Audio fetch failed (${res.status})`);
            return res.arrayBuffer();
          })
          .then((arrBuf) => ctx.decodeAudioData(arrBuf))
          .then((decoded) => {
            if (decodedAudioCache.size > 24) {
              const oldest = decodedAudioCache.keys().next().value;
              decodedAudioCache.delete(oldest);
            }
            decodedAudioCache.set(url, decoded);
            inFlightAudioFetches.delete(url);
            return decoded;
          })
          .catch((err) => {
            inFlightAudioFetches.delete(url);
            throw err;
          });
        inFlightAudioFetches.set(url, promise);
      }
      return promise;
    },
    [initAudio]
  );

  // ── Prefetch next question audio silently before speech triggers ────────
  const prefetchAudioUrl = useCallback(
    (url) => {
      if (!url || decodedAudioCache.has(url) || inFlightAudioFetches.has(url)) return;
      loadAudioBuffer(url).catch(() => {});
    },
    [loadAudioBuffer]
  );

  // ── Stop all active speech & audio ──────────────────────────────────────
  const stopAllAudio = useCallback(() => {
    speechCancelledRef.current = true;
    playbackTokenRef.current += 1;

    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }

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

    if (activeAudioSource) {
      try {
        activeAudioSource.onended = null;
        activeAudioSource.stop();
        activeAudioSource.disconnect();
      } catch {
        // Ignore already-stopped source errors
      }
      activeAudioSource = null;
    }
    setAudioLevel(0);
    clearSpeechPlayback();
  }, [clearSpeechPlayback, setAudioLevel]);

  // ── Play back via browser TTS (Speech Synthesis fallback) ─────────────────
  const playSpeechSynthesis = useCallback(
    (text, onEnd) => {
      stopAllAudio();
      speechCancelledRef.current = false;
      const myToken = ++playbackTokenRef.current;

      if (!window.speechSynthesis) {
        if (onEnd) onEnd();
        return;
      }

      if (window.speechSynthesis.paused) {
        window.speechSynthesis.resume();
      }

      initAudio();

      const sentences = (text || "").split(/(?<=[.?!])\s+/).filter(Boolean);
      let currentIndex = 0;

      const playNextSentence = () => {
        if (speechCancelledRef.current || myToken !== playbackTokenRef.current) return;

        if (currentIndex >= sentences.length) {
          setAudioLevel(0);
          if (onEnd) onEnd();
          return;
        }

        const sentenceText = sentences[currentIndex];
        const utterance = new SpeechSynthesisUtterance(sentenceText);
        activeUtterance = utterance;

        const voices = window.speechSynthesis.getVoices();
        const preferredVoice =
          voices.find((v) => /Daniel|Guy|Ryan|David|Mark|Male/i.test(v.name) && v.lang.startsWith("en")) ||
          voices.find((v) => v.name.includes("Online (Natural)") && v.lang.startsWith("en")) ||
          voices.find((v) => v.name.includes("Natural") && v.lang.startsWith("en")) ||
          voices.find((v) => v.lang.startsWith("en-US")) ||
          voices[0];

        if (preferredVoice) {
          utterance.voice = preferredVoice;
        }

        utterance.rate = 0.98;
        utterance.pitch = 1.0;

        utterance.onboundary = (e) => {
          if (speechCancelledRef.current || myToken !== playbackTokenRef.current) return;
          if (e.name === "word") {
            setAudioLevel(0.45 + Math.random() * 0.4);
            setTimeout(() => {
              if (!speechCancelledRef.current && myToken === playbackTokenRef.current) {
                setAudioLevel(0.1 + Math.random() * 0.12);
              }
            }, 140);
          }
        };

        utterance.onend = () => {
          if (speechCancelledRef.current || myToken !== playbackTokenRef.current) return;
          setAudioLevel(0);
          currentIndex++;
          const pauseMs = sentenceText.endsWith("?") ? 750 : sentenceText.endsWith("!") ? 550 : 400;
          textUpdateIntervalRef.current = setTimeout(playNextSentence, pauseMs);
        };

        utterance.onerror = (err) => {
          if (err.error === "interrupted" || speechCancelledRef.current || myToken !== playbackTokenRef.current) return;
          setAudioLevel(0);
          currentIndex++;
          textUpdateIntervalRef.current = setTimeout(playNextSentence, 200);
        };

        const sentenceWords = sentenceText.split(" ").length;
        const durationEstimate = sentenceWords * 900 + 4000;
        textUpdateIntervalRef.current = setTimeout(() => {
          if (activeUtterance === utterance && !speechCancelledRef.current && myToken === playbackTokenRef.current) {
            window.speechSynthesis.cancel();
            setAudioLevel(0);
            currentIndex++;
            playNextSentence();
          }
        }, durationEstimate);

        const sentenceDurationMs = Math.max(900, sentenceText.split(/\s+/).filter(Boolean).length * 420);
        setSpeechPlayback({
          startPerfMs: performance.now(),
          durationMs: sentenceDurationMs,
          visemes: generateVisemesFromText(sentenceText, sentenceDurationMs),
          source: "speech_synthesis",
        });

        window.speechSynthesis.speak(utterance);
      };

      playNextSentence();
    },
    [initAudio, stopAllAudio, setAudioLevel, setSpeechPlayback]
  );

  // ── Play back WAV file from API URL with strict race-cancellation ─────
  const playAudioFromUrl = useCallback(
    async (url, onEnd) => {
      stopAllAudio();
      speechCancelledRef.current = false;
      const myToken = ++playbackTokenRef.current;

      const controller = new AbortController();
      abortControllerRef.current = controller;

      try {
        const ctx = initAudio();
        const audioBuffer = await loadAudioBuffer(url, controller.signal);

        if (speechCancelledRef.current || myToken !== playbackTokenRef.current) {
          return;
        }

        if (ctx.state === "suspended") {
          await ctx.resume();
        }

        if (speechCancelledRef.current || myToken !== playbackTokenRef.current) {
          return;
        }

        const source = ctx.createBufferSource();
        source.buffer = audioBuffer;
        source.connect(analyserRef.current);
        activeAudioSource = source;

        const stateSnap = useInterviewStore.getState();
        const spokenText = stateSnap.isAcknowledging
          ? stateSnap.acknowledgmentText
          : stateSnap.questions?.[stateSnap.currentQuestionIndex]?.text || "";
        const durationMs = Math.max(400, (audioBuffer.duration || 2) * 1000);
        setSpeechPlayback({
          startPerfMs: performance.now(),
          durationMs,
          visemes: generateVisemesFromText(spokenText, durationMs),
          source: "groq_orpheus",
        });

        source.onended = () => {
          if (activeAudioSource === source) {
            activeAudioSource = null;
          }
          if (myToken !== playbackTokenRef.current) return;
          setAudioLevel(0);
          clearSpeechPlayback();
          if (onEnd) onEnd();
        };

        source.start(0);
      } catch (error) {
        if (error?.name === "AbortError" || myToken !== playbackTokenRef.current) {
          return;
        }
        console.error("Error playing audio URL:", error);
        const snap = useInterviewStore.getState();
        const currentQText = snap.questions?.[snap.currentQuestionIndex]?.text;
        if (currentQText) {
          playSpeechSynthesis(currentQText, onEnd);
        } else if (onEnd) {
          onEnd();
        }
      } finally {
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
        }
      }
    },
    [initAudio, loadAudioBuffer, stopAllAudio, setAudioLevel, setSpeechPlayback, clearSpeechPlayback, playSpeechSynthesis]
  );

  // ── Real-time Analyser loop (checks activeAudioSource live every frame) ─
  useEffect(() => {
    const isListening = voiceState === "listening";

    const tick = () => {
      if (activeAudioSource && analyserRef.current) {
        const bufferLength = analyserRef.current.frequencyBinCount;
        const dataArray = new Uint8Array(bufferLength);
        analyserRef.current.getByteTimeDomainData(dataArray);

        let sum = 0;
        for (let i = 0; i < bufferLength; i++) {
          const val = (dataArray[i] - 128) / 128;
          sum += val * val;
        }
        const rms = Math.sqrt(sum / bufferLength);
        setAudioLevel(Math.min(rms * 4.5, 1));
      } else if (isListening) {
        mockOscRef.current += 0.035;
        const baseLevel = 0.2 + Math.sin(mockOscRef.current) * 0.1;
        setAudioLevel(Math.max(0, Math.min(1, baseLevel + (Math.random() - 0.5) * 0.04)));
      } else if (voiceState !== "speaking") {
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
    prefetchAudioUrl,
    stopAllAudio,
    playSpeechSynthesis,
    playAudioFromUrl,
  };
};

export default useAudio;
