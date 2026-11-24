import { create } from "zustand";
import { interviewAPI } from "../services/interviewAPI";

/**
 * Zustand Store for AI Interview Room (100% Backend-Connected).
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
  isCameraOn: false,
  isPanelOpen: true,
  isInterviewEnded: false,
  isHandsFree: false,
  warningMessage: null,
  sessionStartedAt: null,
  transcriptEntries: [],
  liveSignals: { clarity: null, paceWpm: null, fillerCount: null },

  // ── Conversational & WebSocket State ─────────────────────────────
  acknowledgmentText: null,
  isAcknowledging: false,
  responseType: "next",
  webSocketSend: null,
  onNextQuestionReady: null,
  onThinkingDelta: null,
  onAudioTextChunk: null,

  registerWebSocketSend: (sendFn) => set({ webSocketSend: sendFn }),

  // ── Audio Levels & Lip-Sync ─────────────────────────────────────
  audioLevel: 0,
  speechPlayback: null,
  isRealAPIActive: false,
  avatarLoadStatus: "loading",

  setAvatarLoadStatus: (status) => set({ avatarLoadStatus: status }),
  setSpeechPlayback: (playback) => set({ speechPlayback: playback }),
  clearSpeechPlayback: () => set({ speechPlayback: null }),
  setVoiceState: (state) => set({ voiceState: state }),
  setAudioLevel: (level) => set({ audioLevel: level }),
  setWarningMessage: (msg) => set({ warningMessage: msg }),
  toggleMute: () => set((s) => ({ isMuted: !s.isMuted })),
  toggleCamera: () => set((s) => ({ isCameraOn: !s.isCameraOn })),
  togglePanel: () => set((s) => ({ isPanelOpen: !s.isPanelOpen })),
  toggleHandsFree: () => set((s) => ({ isHandsFree: !s.isHandsFree })),
  appendTranscriptEntry: (entry) =>
    set((s) => ({
      transcriptEntries: [
        ...s.transcriptEntries,
        {
          id: `${Date.now()}-${s.transcriptEntries.length}`,
          timeLabel: entry.timeLabel || "00:00",
          ...entry,
        },
      ],
    })),

  // Open a real past completed session's report directly from Lobby history
  openHistoricalReport: (sessionId, companyName, interviewType) => {
    set({
      sessionId,
      company: companyName,
      interviewType,
      sessionStatus: "completed",
      isInterviewEnded: true,
      isRealAPIActive: true,
      voiceState: "idle",
      warningMessage: null,
    });
  },

  startSession: async (type, companyName, packId) => {
    set({
      voiceState: "thinking",
      sessionStatus: "active",
      avatarLoadStatus: "loading",
      company: companyName,
      companyPackId: packId,
      interviewType: type,
      isInterviewEnded: false,
      completedQuestions: [],
      warningMessage: null,
      sessionStartedAt: Date.now(),
      transcriptEntries: [],
      liveSignals: { clarity: null, paceWpm: null, fillerCount: null },
    });

    try {
      const res = await interviewAPI.createSession(packId, type);
      const backendSessionId = res.data.session_id;
      const qRes = await interviewAPI.getNextQuestion(backendSessionId);

      const serverQueued = qRes.data.queued_questions || res.data.queued_questions || [];
      const firstId = qRes.data.question_id;

      const normalizedQueue =
        serverQueued.length > 0
          ? serverQueued.map((q) => ({
              id: q.id,
              text: q.text,
              category: q.category || "technical",
              difficulty: q.difficulty || "medium",
              audio_url: q.id === firstId ? qRes.data.audio_url : null,
              behavior_timeline: q.id === firstId ? qRes.data.behavior_timeline : null,
              completed: Boolean(q.completed),
              score: q.score ?? null,
              summary: q.summary ?? null,
            }))
          : [
              {
                id: firstId,
                text: qRes.data.question_text,
                category: qRes.data.category || "technical",
                difficulty: qRes.data.difficulty || "medium",
                audio_url: qRes.data.audio_url,
                behavior_timeline: qRes.data.behavior_timeline,
                completed: false,
                score: null,
                summary: null,
              },
            ];

      const startIdx = Math.max(
        0,
        normalizedQueue.findIndex((q) => q.id === firstId)
      );

      set({
        sessionId: backendSessionId,
        isRealAPIActive: true,
        questions: normalizedQueue,
        currentQuestionIndex: startIdx,
        currentQuestionId: firstId,
        currentQuestionAudioUrl: qRes.data.audio_url,
        acknowledgmentText: null,
        transcriptEntries: [
          {
            id: `q-${firstId}-0`,
            speaker: "DANIEL",
            role: "interviewer",
            text: qRes.data.question_text || normalizedQueue[startIdx]?.text,
            secondsOffset: 0,
          },
        ],
        voiceState: "speaking",
      });

      get().saveSessionToStorage();
    } catch (error) {
      set({
        sessionStatus: "lobby",
        voiceState: "idle",
        isRealAPIActive: false,
      });
      throw error;
    }
  },

  // Shared polling flow for both recorded voice and typed responses
  _pollEvaluationTask: (taskId, sessionId, answeredQuestionId) => {
    let pollCount = 0;
    const poll = setInterval(async () => {
      try {
        pollCount += 1;
        const statusRes = await interviewAPI.getTaskStatus(taskId);
        const taskData = statusRes.data || {};

        if (taskData.status === "completed") {
          clearInterval(poll);

          let score = 75;
          let summaryText = "Evaluated by AI Examiner.";
          let evalTranscript = "";
          let evalClarity = null;
          let evalPaceWpm = null;
          let evalFillers = null;
          try {
            const evalRes = await interviewAPI.getQuestionEvaluation(sessionId, answeredQuestionId);
            score = evalRes.data?.semantic_score ?? 75;
            evalTranscript = evalRes.data?.transcript_text || "";
            evalClarity = evalRes.data?.voice_score ?? score;
            evalPaceWpm = evalRes.data?.pace_wpm ?? null;
            evalFillers = evalRes.data?.filler_words_count ?? null;
            const strengths = evalRes.data?.strengths || [];
            const weaknesses = evalRes.data?.weaknesses || [];
            summaryText =
              strengths.length > 0
                ? strengths.join("; ")
                : weaknesses.length > 0
                  ? weaknesses.join("; ")
                  : summaryText;
          } catch {
            // Keep default summary if individual evaluation lookup fails
          }

          const { questions, currentQuestionIndex, transcriptEntries, sessionStartedAt } = get();
          const elapsedSec = sessionStartedAt ? Math.max(0, Math.floor((Date.now() - sessionStartedAt) / 1000)) : 0;
          const nextTranscript = [...transcriptEntries];
          if (evalTranscript) {
            nextTranscript.push({
              id: `ans-${answeredQuestionId}-${Date.now()}`,
              speaker: "YOU",
              role: "candidate",
              text: evalTranscript,
              score,
              secondsOffset: elapsedSec,
            });
          }
          if (taskData.acknowledgment) {
            nextTranscript.push({
              id: `ack-${answeredQuestionId}-${Date.now()}`,
              speaker: "DANIEL",
              role: "interviewer",
              text: taskData.acknowledgment,
              secondsOffset: elapsedSec,
            });
          }

          const updatedQuestions = questions.map((q, idx) =>
            q.id === answeredQuestionId || idx === currentQuestionIndex
              ? {
                  ...q,
                  completed: true,
                  score,
                  summary: summaryText,
                }
              : q
          );

          // Check if evaluation already marked interview complete
          if (taskData.response_type === "complete" || !taskData.next_question_id) {
            set({
              questions: updatedQuestions,
              completedQuestions: updatedQuestions.filter((q) => q.completed),
              transcriptEntries: nextTranscript,
              liveSignals: {
                clarity: evalClarity,
                paceWpm: evalPaceWpm,
                fillerCount: evalFillers,
              },
              isInterviewEnded: true,
              sessionStatus: "completed",
              voiceState: "idle",
            });
            sessionStorage.removeItem("neurotutor_active_session");
            return;
          }

          // Fetch next question details + pre-generated audio if not provided
          try {
            const qRes = await interviewAPI.getNextQuestion(sessionId);
            const nextId = taskData.next_question_id || qRes.data.question_id;
            const nextAudio = taskData.audio_url || qRes.data.audio_url;
            const nextText = taskData.question_text || qRes.data.question_text;

            let nextIdx = updatedQuestions.findIndex((q) => q.id === nextId && !q.completed);
            let finalQuestions = updatedQuestions;
            if (nextIdx === -1) {
              // Probing or newly injected follow-up: point to matching item or append
              const existingIdx = updatedQuestions.findIndex((q) => q.id === nextId);
              if (existingIdx !== -1 && taskData.response_type !== "probe") {
                nextIdx = existingIdx;
              } else {
                finalQuestions = [
                  ...updatedQuestions,
                  {
                    id: nextId,
                    text: nextText,
                    category: qRes.data.category || "follow-up",
                    difficulty: qRes.data.difficulty || "medium",
                    audio_url: nextAudio,
                    completed: false,
                    score: null,
                    summary: null,
                  },
                ];
                nextIdx = finalQuestions.length - 1;
              }
            } else {
              finalQuestions[nextIdx] = {
                ...finalQuestions[nextIdx],
                text: nextText || finalQuestions[nextIdx].text,
                audio_url: nextAudio,
              };
            }

            const finalTranscript = nextText
              ? [
                  ...nextTranscript,
                  {
                    id: `q-${nextId}-${Date.now()}`,
                    speaker: "DANIEL",
                    role: "interviewer",
                    text: nextText,
                    secondsOffset: elapsedSec,
                  },
                ]
              : nextTranscript;

            set({
              questions: finalQuestions,
              completedQuestions: finalQuestions.filter((q) => q.completed),
              transcriptEntries: finalTranscript,
              liveSignals: {
                clarity: evalClarity,
                paceWpm: evalPaceWpm,
                fillerCount: evalFillers,
              },
              currentQuestionIndex: nextIdx,
              currentQuestionId: nextId,
              currentQuestionAudioUrl: nextAudio,
              acknowledgmentText: taskData.acknowledgment || null,
              responseType: taskData.response_type || "next",
              voiceState: "speaking",
            });
            get().saveSessionToStorage();
          } catch {
            // Backend returned NO_MORE_QUESTIONS -> complete interview
            set({
              questions: updatedQuestions,
              completedQuestions: updatedQuestions.filter((q) => q.completed),
              transcriptEntries: nextTranscript,
              liveSignals: {
                clarity: evalClarity,
                paceWpm: evalPaceWpm,
                fillerCount: evalFillers,
              },
              isInterviewEnded: true,
              sessionStatus: "completed",
              voiceState: "idle",
            });
            sessionStorage.removeItem("neurotutor_active_session");
          }
        } else if (taskData.status === "failed" || pollCount > 45) {
          clearInterval(poll);
          set({
            voiceState: "idle",
            warningMessage: "Evaluation timed out or failed on the server. Please try again.",
          });
          setTimeout(() => set({ warningMessage: null }), 4500);
        }
      } catch (pollError) {
        console.error("Polling task status error:", pollError);
      }
    }, 1200);
  },

  // Submit voice audio response
  submitResponse: async (audioBlob, durationSeconds) => {
    const { sessionId, currentQuestionId, webSocketSend } = get();

    if (durationSeconds < 2.0) {
      set({
        voiceState: "idle",
        warningMessage: "Response too short. Please speak for at least 2 seconds.",
      });
      setTimeout(() => set({ warningMessage: null }), 3500);
      return;
    }

    set({ voiceState: "thinking" });

    if (webSocketSend) {
      webSocketSend(audioBlob, durationSeconds);
      return;
    }

    try {
      const res = await interviewAPI.submitAudio(
        sessionId,
        currentQuestionId,
        audioBlob,
        durationSeconds
      );
      get()._pollEvaluationTask(res.data.task_id, sessionId, currentQuestionId);
    } catch (error) {
      const errMsg =
        error.response?.data?.error?.message ||
        error.response?.data?.message ||
        error.message ||
        "Network Error.";
      set({
        voiceState: "idle",
        warningMessage: `Submission failed: ${errMsg}`,
      });
      setTimeout(() => set({ warningMessage: null }), 4500);
    }
  },

  // Submit typed text answer (uses exact same AI evaluation pipeline)
  submitTextResponse: async (transcriptText, durationSeconds = 12) => {
    const { sessionId, currentQuestionId } = get();
    const cleaned = (transcriptText || "").trim();
    if (cleaned.length < 8) {
      set({
        voiceState: "idle",
        warningMessage: "Please write a slightly more detailed answer before submitting.",
      });
      setTimeout(() => set({ warningMessage: null }), 3500);
      return;
    }

    set({ voiceState: "thinking" });
    try {
      const res = await interviewAPI.submitTextAnswer(
        sessionId,
        currentQuestionId,
        cleaned,
        durationSeconds
      );
      get()._pollEvaluationTask(res.data.task_id, sessionId, currentQuestionId);
    } catch (error) {
      const errMsg =
        error.response?.data?.error?.message ||
        error.response?.data?.message ||
        error.message ||
        "Submission Error.";
      set({
        voiceState: "idle",
        warningMessage: `Submission failed: ${errMsg}`,
      });
      setTimeout(() => set({ warningMessage: null }), 4500);
    }
  },

  endInterview: async () => {
    const { sessionId, isRealAPIActive, completedQuestions } = get();
    if (sessionId && isRealAPIActive) {
      try {
        await interviewAPI.completeSession(sessionId);
      } catch {
        // Non-blocking
      }
    }
    sessionStorage.removeItem("neurotutor_active_session");
    if (completedQuestions.length > 0) {
      set({
        isInterviewEnded: true,
        sessionStatus: "completed",
        voiceState: "idle",
      });
      return true;
    }
    get().resetSession();
    return false;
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
      acknowledgmentText: null,
      speechPlayback: null,
      isMuted: false,
      isCameraOn: false,
      isInterviewEnded: false,
      audioLevel: 0,
      isRealAPIActive: false,
      warningMessage: null,
      sessionStartedAt: null,
      transcriptEntries: [],
      liveSignals: { clarity: null, paceWpm: null, fillerCount: null },
    });
    sessionStorage.removeItem("neurotutor_active_session");
  },

  saveSessionToStorage: () => {
    const {
      sessionId,
      sessionStatus,
      questions,
      currentQuestionIndex,
      company,
      interviewType,
    } = get();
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

  resumeSession: () => {
    const saved = sessionStorage.getItem("neurotutor_active_session");
    if (!saved) return;
    try {
      const data = JSON.parse(saved);
      set({
        sessionId: data.sessionId,
        sessionStatus: "active",
        questions: data.questions || [],
        completedQuestions: (data.questions || []).filter((q) => q.completed),
        currentQuestionIndex: data.currentQuestionIndex || 0,
        currentQuestionId: data.questions?.[data.currentQuestionIndex]?.id,
        currentQuestionAudioUrl: data.questions?.[data.currentQuestionIndex]?.audio_url,
        company: data.company,
        interviewType: data.interviewType,
        isRealAPIActive: true,
        voiceState: "thinking",
      });

      setTimeout(() => {
        if (get().sessionStatus === "active") {
          set({ voiceState: "speaking" });
        }
      }, 900);
    } catch {
      sessionStorage.removeItem("neurotutor_active_session");
    }
  },
}));

export default useInterviewStore;
