import { useState, useRef, useCallback, useEffect } from "react";
import useInterviewStore from "../stores/interviewStore";

/**
 * Helper to determine the best supported MIME type for the browser.
 */
const getSupportedMimeType = () => {
  if (typeof window === "undefined" || !window.MediaRecorder) return "";
  const types = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/ogg;codecs=opus",
    "audio/mp4",
    "audio/wav",
    "audio/aac"
  ];
  for (const type of types) {
    if (MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(type)) {
      return type;
    }
  }
  return "";
};

/**
 * useMicrophone — manages audio recording from the user's microphone.
 * Uses native MediaRecorder to capture and compile chunks.
 */
const useMicrophone = () => {
  const [isRecording, setIsRecording] = useState(false);
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const startTimeRef = useRef(0);

  const vadIntervalRef = useRef(null);
  const vadAudioContextRef = useRef(null);

  const submitResponse = useInterviewStore((s) => s.submitResponse);
  const isMuted = useInterviewStore((s) => s.isMuted);
  const isHandsFree = useInterviewStore((s) => s.isHandsFree);

  // ── Stop recording ───────────────────────────────────────────────────────
  const stopRecording = useCallback(() => {
    // Clear VAD polling
    if (vadIntervalRef.current) {
      clearInterval(vadIntervalRef.current);
      vadIntervalRef.current = null;
    }
    // Close VAD audio context
    if (vadAudioContextRef.current) {
      try {
        vadAudioContextRef.current.close();
      } catch (e) {}
      vadAudioContextRef.current = null;
    }

    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
  }, []);

  // ── Start recording ──────────────────────────────────────────────────────
  const startRecording = useCallback(async () => {
    if (isMuted) return;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioChunksRef.current = [];
      
      const mimeType = getSupportedMimeType();
      const options = mimeType ? { mimeType } : {};
      
      const recorder = new MediaRecorder(stream, options);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const stopTime = Date.now();
        const duration = (stopTime - startTimeRef.current) / 1000;
        const recordingMimeType = recorder.mimeType || "audio/webm";
        const blob = new Blob(audioChunksRef.current, { type: recordingMimeType });

        console.log(`[useMicrophone] 🎙 Recording STOPPED at: ${new Date(stopTime).toISOString()}`);
        console.log(`[useMicrophone] 🎙 Calculated duration: ${duration.toFixed(2)}s, MIME Type: ${recordingMimeType}, Chunks: ${audioChunksRef.current.length}`);

        // Stop all track streams to release the microphone hardware
        stream.getTracks().forEach((track) => track.stop());

        // Submit to the Zustand store (will hit real API or mock fallback)
        submitResponse(blob, duration);
      };

      startTimeRef.current = Date.now();
      console.log(`[useMicrophone] 🎙 Recording STARTED at: ${new Date(startTimeRef.current).toISOString()} (MIME: ${mimeType || "default"})`);
      recorder.start();
      setIsRecording(true);

      // ── Voice Activity Detection (VAD) for Hands-Free mode ──
      if (isHandsFree) {
        console.log("[useMicrophone] 🎙 VAD system initialized for Hands-Free conversational mode.");
        try {
          const AudioContextClass = window.AudioContext || window.webkitAudioContext;
          const vadCtx = new AudioContextClass();
          vadAudioContextRef.current = vadCtx;

          const source = vadCtx.createMediaStreamSource(stream);
          const analyser = vadCtx.createAnalyser();
          analyser.fftSize = 256;
          source.connect(analyser);

          const dataArray = new Uint8Array(analyser.frequencyBinCount);
          
          let isSpeaking = false;
          let silenceStart = 0;
          const speechThreshold = 0.045; // amplitude threshold to detect speech
          const silenceThreshold = 0.035; // amplitude threshold below which is silence
          const silenceTimeoutMs = 1600;  // 1.6s of silence to auto-submit
          const initialSilenceStart = Date.now();

          vadIntervalRef.current = setInterval(() => {
            analyser.getByteFrequencyData(dataArray);
            let sum = 0;
            for (let i = 0; i < dataArray.length; i++) {
              sum += dataArray[i];
            }
            const avgVolume = sum / dataArray.length / 255;

            if (avgVolume >= speechThreshold) {
              if (!isSpeaking) {
                isSpeaking = true;
                console.log("[useMicrophone] [VAD] 🗣️ User speech detected!");
              }
              silenceStart = 0;
            } else if (avgVolume < silenceThreshold) {
              if (isSpeaking) {
                if (silenceStart === 0) {
                  silenceStart = Date.now();
                } else if (Date.now() - silenceStart > silenceTimeoutMs) {
                  console.log("[useMicrophone] [VAD] 🔇 Silence timeout reached. Auto-submitting response.");
                  stopRecording();
                }
              } else {
                // Safety cutoff: if user remains completely quiet for 9 seconds, auto-submit/stop
                if (Date.now() - initialSilenceStart > 9000) {
                  console.log("[useMicrophone] [VAD] 🔇 9s of initial silence. Stopping recording.");
                  stopRecording();
                }
              }
            }
          }, 100);

        } catch (e) {
          console.warn("[useMicrophone] Failed to initialize VAD AudioContext:", e);
        }
      }

    } catch (err) {
      console.error("[useMicrophone] ❌ Error accessing microphone:", err);
      setIsRecording(false);
    }
  }, [isMuted, isHandsFree, submitResponse, stopRecording]);

  // ── Cleanup on unmount ───────────────────────────────────────────────────
  useEffect(() => {
    return () => {
      if (vadIntervalRef.current) clearInterval(vadIntervalRef.current);
      if (vadAudioContextRef.current) {
        try {
          vadAudioContextRef.current.close();
        } catch (e) {}
      }
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
        mediaRecorderRef.current.stop();
      }
    };
  }, []);

  return {
    isRecording,
    startRecording,
    stopRecording,
  };
};

export default useMicrophone;
