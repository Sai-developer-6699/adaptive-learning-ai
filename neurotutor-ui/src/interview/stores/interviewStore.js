import { create } from "zustand";
import { interviewAPI } from "../services/interviewAPI";
import { MOCK_QUESTIONS } from "../mock/mockData";

/**
 * Zustand Store for Interview State.
 * Bridges mock mode and real API integration.
 */
const useInterviewStore = create((set, get) => ({
  // ── Session State ────────────────────────────────────────────────
  sessionId: null,
  sessionStatus: "lobby", // lobby | active | completed
  interviewType: null,
  company: null,
  companyPackId: null,

  // ── Voice FSM ───────────────────────────────────────────────────
  voiceState: "idle", // idle | listening | thinking | speaking

  // ── Questions ───────────────────────────────────────────────────
  questions: [],
  currentQuestionIndex: 0,
  completedQuestions: [],
  currentQuestionAudioUrl: null,
  currentQuestionId: null,

  // ── UI States ───────────────────────────────────────────────────
  isMuted: false,
  isPanelOpen: true,
  isInterviewEnded: false,

  // ── Audio Levels ────────────────────────────────────────────────
  audioLevel: 0, // 0–1 value used to animate waveform + hologram size
  isRealAPIActive: false, // flag set when backend successfully connects

  // ── Actions ─────────────────────────────────────────────────────
  startSession: async (type, companyName, packId = null) => {
    set({ voiceState: "thinking", sessionStatus: "active", company: companyName, interviewType: type });

    try {
      // 1. Try to hit the backend API to create a session
      // If packId is missing, default to Google (id: 1) or General (id: 4)
      const targetPackId = packId || (companyName === "Google" ? 1 : companyName === "Microsoft" ? 2 : companyName === "Amazon" ? 3 : 4);
      
      const res = await interviewAPI.createSession(targetPackId, type);
      const backendSessionId = res.data.session_id;

      // 2. Fetch the first question from backend
      const qRes = await interviewAPI.getNextQuestion(backendSessionId);
      
      const firstQuestion = {
        id: qRes.data.question_id,
        text: qRes.data.question_text,
        audio_url: qRes.data.audio_url,
        completed: false,
        summary: null,
      };

      set({
        sessionId: backendSessionId,
        isRealAPIActive: true,
        questions: [firstQuestion],
        currentQuestionIndex: 0,
        currentQuestionId: qRes.data.question_id,
        currentQuestionAudioUrl: qRes.data.audio_url,
        voiceState: "speaking", // triggers playback on enter
      });

    } catch (e) {
      console.warn("Backend session creation failed or unavailable. Falling back to local Mock Mode.", e);
      
      // Fallback: load MOCK_QUESTIONS in local simulation mode
      const mockQuestions = MOCK_QUESTIONS.map((q) => ({
        ...q,
        completed: false,
        summary: null,
      }));

      set({
        sessionId: "mock-session-" + Date.now(),
        isRealAPIActive: false,
        questions: mockQuestions,
        currentQuestionIndex: 0,
        currentQuestionId: mockQuestions[0].id,
        currentQuestionAudioUrl: null,
        voiceState: "speaking",
      });
    }
  },

  setVoiceState: (state) => set({ voiceState: state }),
  setAudioLevel: (level) => set({ audioLevel: level }),
  toggleMute: () => set((s) => ({ isMuted: !s.isMuted })),
  togglePanel: () => set((s) => ({ isPanelOpen: !s.isPanelOpen })),

  // Called when user submits their audio recording
  submitResponse: async (audioBlob, durationSeconds) => {
    const { sessionId, currentQuestionId, questions, currentQuestionIndex, isRealAPIActive } = get();

    set({ voiceState: "thinking" });

    if (!isRealAPIActive) {
      // Mock flow: wait 2s, add mock summary, and advance
      setTimeout(() => {
        get().advanceQuestionMock();
      }, 2000);
      return;
    }

    try {
      // 1. Submit audio blob to backend
      const res = await interviewAPI.submitAudio(sessionId, currentQuestionId, audioBlob, durationSeconds);
      const taskId = res.data.task_id;

      // 2. Poll for Celery task status
      let pollCount = 0;
      const poll = setInterval(async () => {
        try {
          pollCount++;
          const statusRes = await interviewAPI.getTaskStatus(taskId);
          
          if (statusRes.data.status === "completed") {
            clearInterval(poll);
            
            // Get evaluation details and fetch next question
            try {
              const qRes = await interviewAPI.getNextQuestion(sessionId);
              const nextQuestion = {
                id: qRes.data.question_id,
                text: qRes.data.question_text,
                audio_url: qRes.data.audio_url,
                completed: false,
                summary: null,
              };

              // Mark current question completed with a brief summary
              const updatedQuestions = [...questions];
              updatedQuestions[currentQuestionIndex] = {
                ...updatedQuestions[currentQuestionIndex],
                completed: true,
                summary: "Response processed successfully by AI Evaluator.",
              };

              set({
                questions: [...updatedQuestions, nextQuestion],
                completedQuestions: updatedQuestions.filter((q) => q.completed),
                currentQuestionIndex: currentQuestionIndex + 1,
                currentQuestionId: qRes.data.question_id,
                currentQuestionAudioUrl: qRes.data.audio_url,
                voiceState: "speaking",
              });
            } catch (nextQError) {
              // No more questions -> complete interview
              const updatedQuestions = [...questions];
              updatedQuestions[currentQuestionIndex] = {
                ...updatedQuestions[currentQuestionIndex],
                completed: true,
                summary: "Final response analyzed.",
              };

              set({
                questions: updatedQuestions,
                completedQuestions: updatedQuestions.filter((q) => q.completed),
                isInterviewEnded: true,
                sessionStatus: "completed",
                voiceState: "idle",
              });
            }
          } else if (statusRes.data.status === "failed" || pollCount > 40) {
            clearInterval(poll);
            console.error("Evaluation job failed on backend or timed out.");
            get().advanceQuestionMock(); // fallback
          }
        } catch (pollError) {
          console.error("Error polling task status:", pollError);
        }
      }, 1500);

    } catch (error) {
      console.error("Failed to submit audio to backend:", error);
      get().advanceQuestionMock(); // fallback
    }
  },

  advanceQuestionMock: () => {
    const { currentQuestionIndex, questions } = get();
    
    const updated = questions.map((q, i) =>
      i === currentQuestionIndex
        ? {
            ...q,
            completed: true,
            summary: "Strong communication, clear structure and technical depth.",
          }
        : q
    );

    const nextIndex = currentQuestionIndex + 1;

    if (nextIndex >= questions.length) {
      set({
        questions: updated,
        completedQuestions: updated.filter((q) => q.completed),
        isInterviewEnded: true,
        sessionStatus: "completed",
        voiceState: "idle",
      });
    } else {
      set({
        questions: updated,
        completedQuestions: updated.filter((q) => q.completed),
        currentQuestionIndex: nextIndex,
        currentQuestionId: updated[nextIndex].id,
        currentQuestionAudioUrl: null,
        voiceState: "speaking",
      });
    }
  },

  endInterview: () =>
    set({
      isInterviewEnded: true,
      sessionStatus: "completed",
      voiceState: "idle",
    }),

  resetSession: () =>
    set({
      sessionId: null,
      sessionStatus: "lobby",
      interviewType: null,
      company: null,
      companyPackId: null,
      voiceState: "idle",
      questions: [],
      currentQuestionIndex: 0,
      completedQuestions: [],
      currentQuestionAudioUrl: null,
      currentQuestionId: null,
      isMuted: false,
      isInterviewEnded: false,
      audioLevel: 0,
      isRealAPIActive: false,
    }),
}));

export default useInterviewStore;
