import { useState, useRef, useCallback, useEffect } from "react";
import useInterviewStore from "../stores/interviewStore";

/**
 * useMicrophone — manages audio recording from the user's microphone.
 * Uses native MediaRecorder to capture and compile chunks.
 */
const useMicrophone = () => {
  const [isRecording, setIsRecording] = useState(false);
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const startTimeRef = useRef(0);

  const submitResponse = useInterviewStore((s) => s.submitResponse);
  const isMuted = useInterviewStore((s) => s.isMuted);

  // ── Start recording ──────────────────────────────────────────────────────
  const startRecording = useCallback(async () => {
    if (isMuted) return;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioChunksRef.current = [];
      
      const recorder = new MediaRecorder(stream, { mimeType: "audio/webm" });
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const duration = (Date.now() - startTimeRef.current) / 1000;
        const blob = new Blob(audioChunksRef.current, { type: "audio/webm" });

        // Stop all track streams to release the microphone hardware
        stream.getTracks().forEach((track) => track.stop());

        // Submit to the Zustand store (will hit real API or mock fallback)
        submitResponse(blob, duration);
      };

      startTimeRef.current = Date.now();
      recorder.start();
      setIsRecording(true);
    } catch (err) {
      console.error("Error accessing microphone:", err);
      // Fallback: trigger mock submit if mic permission is denied
      setIsRecording(false);
    }
  }, [isMuted, submitResponse]);

  // ── Stop recording ───────────────────────────────────────────────────────
  const stopRecording = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
  }, []);

  // ── Cleanup on unmount ───────────────────────────────────────────────────
  useEffect(() => {
    return () => {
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
