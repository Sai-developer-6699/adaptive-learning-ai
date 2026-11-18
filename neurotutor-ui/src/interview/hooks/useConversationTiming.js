import { useCallback } from "react";
import useInterviewStore from "../stores/interviewStore";

/**
 * useConversationTiming — Handles natural recruiter pause timings.
 * Intercepts the transition between User Response and AI Response:
 *   1. Triggers "thinking" state (recruiter looks down/aside).
 *   2. Introduces a 400ms gaze shift + blink.
 *   3. Introduces a 500ms head shift/tilt.
 *   4. Transition to "speaking" state and triggers speech playback.
 */
export const useConversationTiming = () => {
  const setVoiceState = useInterviewStore((s) => s.setVoiceState);

  const delayAIResponse = useCallback((playbackCallback) => {
    // 1. Enter thinking state immediately on transition
    setVoiceState("thinking");

    // 2. Step-by-step lifecycles to simulate human processing
    setTimeout(() => {
      // Small pause representing cognitive transition
      setTimeout(() => {
        // Recruiter returns to eye contact, opens mouth, and starts speaking
        setVoiceState("speaking");
        if (playbackCallback) playbackCallback();
      }, 500); // 500ms head shift / posture tilt
    }, 400); // 400ms gaze shift
  }, [setVoiceState]);

  return { delayAIResponse };
};
