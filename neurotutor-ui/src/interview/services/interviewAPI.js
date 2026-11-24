import api from "../../services/api";

/**
 * interviewAPI — maps client requests directly to Django backend tutor endpoints.
 */
export const interviewAPI = {
  // Get deduplicated active company packs with real DB question counts
  getCompanyPacks: async () => {
    const res = await api.get("/v1/interview/packs/");
    return res.data;
  },

  // Get student's real past mock interview sessions
  getHistory: async () => {
    const res = await api.get("/v1/interview/history/");
    return res.data?.sessions || [];
  },

  // Create session -> returns session_id + real queued_questions
  createSession: (companyPackId, interviewType = "technical") => {
    return api.post("/v1/interview/session/create/", {
      company_pack_id: companyPackId,
      interview_type: interviewType,
    });
  },

  // Fetch next unanswered question + Groq Daniel TTS audio URL + queued_questions
  getNextQuestion: (sessionId) => {
    return api.get(`/v1/interview/session/${sessionId}/next-question/`);
  },

  // Submit recorded audio response
  submitAudio: (sessionId, questionId, audioBlob, durationSeconds) => {
    let ext = "webm";
    if (audioBlob.type) {
      const mime = audioBlob.type.split(";")[0];
      const parts = mime.split("/");
      if (parts.length > 1) {
        ext = parts[1];
      }
    }
    if (ext === "x-m4a" || ext === "mp4") ext = "m4a";
    else if (ext === "ogg") ext = "ogg";
    else if (ext === "wav" || ext === "wave") ext = "wav";

    const formData = new FormData();
    formData.append("audio_file", audioBlob, `response.${ext}`);
    formData.append("question_id", questionId);
    formData.append("duration_seconds", durationSeconds.toFixed(2));

    return api.post(`/v1/interview/session/${sessionId}/submit-audio/`, formData, {
      headers: {
        "Content-Type": "multipart/form-data",
      },
    });
  },

  // Submit typed text answer through the exact same AI evaluator
  submitTextAnswer: (sessionId, questionId, transcriptText, durationSeconds = 12) => {
    return api.post(`/v1/interview/session/${sessionId}/submit-text/`, {
      question_id: questionId,
      transcript_text: transcriptText,
      duration_seconds: durationSeconds,
    });
  },

  // Complete / end session early and compute final score
  completeSession: (sessionId) => {
    return api.post(`/v1/interview/session/${sessionId}/complete/`);
  },

  // Poll task status
  getTaskStatus: (taskId) => {
    return api.get(`/v1/tasks/${taskId}/`);
  },

  // Fetch session evaluation report
  getSessionReport: (sessionId) => {
    return api.get(`/v1/interview/session/${sessionId}/report/`);
  },

  // Fetch individual question evaluation details
  getQuestionEvaluation: (sessionId, qid) => {
    return api.get(`/v1/interview/session/${sessionId}/question/${qid}/evaluation/`);
  },
};
