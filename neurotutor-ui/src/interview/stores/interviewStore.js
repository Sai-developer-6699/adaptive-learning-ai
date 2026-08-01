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
  isHandsFree: false,

  // ── Conversational & WebSocket State ─────────────────────────────
  acknowledgmentText: null,      // "That's an interesting approach..."
  isAcknowledging: false,        // true while acknowledgment speech is playing
  responseType: "next",          // probe | next | complete
  webSocketSend: null,           // WebSocket sender callback
  onNextQuestionReady: null,     // Callback when next question is received
  onThinkingDelta: null,         // Callback for thought deltas
  onAudioTextChunk: null,        // Callback for text tokens

  registerWebSocketSend: (sendFn) => set({ webSocketSend: sendFn }),

  // ── Audio Levels ────────────────────────────────────────────────
  audioLevel: 0, // 0–1 value used to animate waveform + hologram size
  isRealAPIActive: false, // flag set when backend successfully connects
  avatarLoadStatus: "success", // loading | success | error

  setAvatarLoadStatus: (status) => set({ avatarLoadStatus: status }),
  qualityPreset: "ultra", // ultra | high | medium
  setQualityPreset: (preset) => set({ qualityPreset: preset }),

  // ── Actions ─────────────────────────────────────────────────────
  toggleHandsFree: () => set((s) => ({ isHandsFree: !s.isHandsFree })),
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
        behavior_timeline: qRes.data.behavior_timeline,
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
        voiceState: "thinking",
      });

      setTimeout(() => {
        if (get().sessionStatus === "active") {
          set({ voiceState: "speaking" });
        }
      }, 1200);

      get().saveSessionToStorage();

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
        voiceState: "thinking",
      });

      setTimeout(() => {
        if (get().sessionStatus === "active") {
          set({ voiceState: "speaking" });
        }
      }, 1200);

      get().saveSessionToStorage();
    }
  },

  warningMessage: null,

  setVoiceState: (state) => set({ voiceState: state }),
  setAudioLevel: (level) => set({ audioLevel: level }),
  setWarningMessage: (msg) => set({ warningMessage: msg }),
  toggleMute: () => set((s) => ({ isMuted: !s.isMuted })),
  togglePanel: () => set((s) => ({ isPanelOpen: !s.isPanelOpen })),

  // Called when user submits their audio recording
  submitResponse: async (audioBlob, durationSeconds) => {
    const { sessionId, currentQuestionId, questions, currentQuestionIndex, isRealAPIActive, webSocketSend } = get();

    // Client-side minimum duration validation
    if (durationSeconds < 2.0) {
      set({ voiceState: "idle", warningMessage: "Response too short. Please speak for at least 2 seconds." });
      setTimeout(() => set({ warningMessage: null }), 3500);
      return;
    }

    set({ voiceState: "thinking" });

    if (webSocketSend) {
      console.log("[interviewStore] WebSocket send callback found. Transmitting audio chunk...");
      webSocketSend(audioBlob, durationSeconds);
      return;
    }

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
              // Fetch evaluation score to drive recruiter emotional response
              let score = 75; // default fallback
              try {
                const evalRes = await interviewAPI.getQuestionEvaluation(sessionId, currentQuestionId);
                score = evalRes.data.semantic_score;
              } catch (evalErr) {
                console.warn("Failed to fetch evaluation score, using default.", evalErr);
              }

              const qRes = await interviewAPI.getNextQuestion(sessionId);
              const nextQuestion = {
                id: qRes.data.question_id,
                text: qRes.data.question_text,
                audio_url: qRes.data.audio_url,
                behavior_timeline: qRes.data.behavior_timeline,
                completed: false,
                summary: null,
              };

              // Mark current question completed with a brief summary & score
              const updatedQuestions = [...questions];
              updatedQuestions[currentQuestionIndex] = {
                ...updatedQuestions[currentQuestionIndex],
                completed: true,
                summary: "Response processed successfully by AI Evaluator.",
                score: score,
              };

              set({
                questions: [...updatedQuestions, nextQuestion],
                completedQuestions: updatedQuestions.filter((q) => q.completed),
                currentQuestionIndex: currentQuestionIndex + 1,
                currentQuestionId: qRes.data.question_id,
                currentQuestionAudioUrl: qRes.data.audio_url,
                voiceState: "thinking",
              });

              get().saveSessionToStorage();

              setTimeout(() => {
                if (get().sessionStatus === "active") {
                  set({ voiceState: "speaking" });
                }
              }, 1200);
            } catch (nextQError) {
              // Fetch score for final question before ending
              let finalScore = 75;
              try {
                const evalRes = await interviewAPI.getQuestionEvaluation(sessionId, currentQuestionId);
                finalScore = evalRes.data.semantic_score;
              } catch (e) {}

              // No more questions -> complete interview
              const updatedQuestions = [...questions];
              updatedQuestions[currentQuestionIndex] = {
                ...updatedQuestions[currentQuestionIndex],
                completed: true,
                summary: "Final response analyzed.",
                score: finalScore,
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
      const errMsg = error.response?.data?.error?.message || error.response?.data?.message || error.message || "Network Timeout.";
      set({
        voiceState: "idle",
        warningMessage: `Submission failed: ${errMsg}. Please try again.`
      });
      setTimeout(() => set({ warningMessage: null }), 4500);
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
            score: Math.floor(Math.random() * (92 - 65 + 1) + 65),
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
        voiceState: "thinking",
      });

      get().saveSessionToStorage();

      setTimeout(() => {
        if (get().sessionStatus === "active") {
          set({ voiceState: "speaking" });
        }
      }, 1200);
    }
  },

  endInterview: () => {
    set({
      isInterviewEnded: true,
      sessionStatus: "completed",
      voiceState: "idle",
    });
    sessionStorage.removeItem("neurotutor_active_session");
  },

  resetSession: () => {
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
    });
    sessionStorage.removeItem("neurotutor_active_session");
  },

  // ── Session Autosave Helper ─────────────────────────────────────────
  saveSessionToStorage: () => {
    const { sessionId, sessionStatus, questions, currentQuestionIndex, company, interviewType } = get();
    if (sessionStatus === "active" && sessionId) {
      sessionStorage.setItem(
        "neurotutor_active_session",
        JSON.stringify({
          sessionId,
          questions,
          currentQuestionIndex,
          company,
          interviewType,
        })
      );
    }
  },

  // ── Session Restore Action ──────────────────────────────────────────
  resumeSession: () => {
    const saved = sessionStorage.getItem("neurotutor_active_session");
    if (!saved) return;
    try {
      const data = JSON.parse(saved);
      set({
        sessionId: data.sessionId,
        sessionStatus: "active",
        questions: data.questions,
        completedQuestions: data.questions.filter((q) => q.completed),
        currentQuestionIndex: data.currentQuestionIndex,
        currentQuestionId: data.questions[data.currentQuestionIndex]?.id,
        currentQuestionAudioUrl: data.questions[data.currentQuestionIndex]?.audio_url,
        company: data.company,
        interviewType: data.interviewType,
        isRealAPIActive: typeof data.sessionId === "string" ? !data.sessionId.startsWith("mock-session-") : true,
        voiceState: "thinking",
      });

      // Let timing engine run before starting question speech
      setTimeout(() => {
        if (get().sessionStatus === "active") {
          set({ voiceState: "speaking" });
        }
      }, 1200);
    } catch (e) {
      console.error("Failed to restore session from storage:", e);
      sessionStorage.removeItem("neurotutor_active_session");
    }
  },
}));

export default useInterviewStore;
