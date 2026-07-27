import api from "../../services/api";

/**
 * interviewAPI — maps client requests to the Django backend tutor app endpoints.
 * All voice interview endpoints use the "/v1/" version prefix as defined in urls.py.
 */
export const interviewAPI = {
  // Get all available company packs
  getCompanyPacks: async () => {
    try {
      const res = await api.get("/v1/interview/packs/");
      return res.data;
    } catch (e) {
      // Mock pack list matching seeded packs in seed_interview
      return [
        { id: 1, company_name: "Google", description: "Technical engineering and systems interviews at Google scale." },
        { id: 2, company_name: "Microsoft", description: "Design, algorithms, and collaborative system design focus." },
        { id: 3, company_name: "Amazon", description: "Microservices, scalability, and Leadership Principles focus." },
        { id: 4, company_name: "General", description: "Core computer science concepts, object-oriented design, and DSA." },
      ];
    }
  },

  // Create session
  // POST /api/v1/interview/session/create/
  createSession: (companyPackId, interviewType = "technical") => {
    return api.post("/v1/interview/session/create/", {
      company_pack_id: companyPackId,
      interview_type: interviewType,
    });
  },

  // Fetch next question + its Piper TTS audio URL
  // GET /api/v1/interview/session/{id}/next-question/
  getNextQuestion: (sessionId) => {
    return api.get(`/v1/interview/session/${sessionId}/next-question/`);
  },

  // Submit recorded audio response
  // POST /api/v1/interview/session/{id}/submit-audio/
  submitAudio: (sessionId, questionId, audioBlob, durationSeconds) => {
    // Detect correct extension based on MIME type to avoid backend decoder confusion
    let ext = "webm";
    if (audioBlob.type) {
      const mime = audioBlob.type.split(";")[0];
      const parts = mime.split("/");
      if (parts.length > 1) {
        ext = parts[1];
      }
    }
    // Normalize common audio formats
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

  // Poll task status (Celery evaluation job status)
  // GET /api/v1/tasks/{task_id}/
  getTaskStatus: (taskId) => {
    return api.get(`/v1/tasks/${taskId}/`);
  },

  // Fetch session evaluation report
  // GET /api/v1/interview/session/{id}/report/
  getSessionReport: (sessionId) => {
    return api.get(`/v1/interview/session/${sessionId}/report/`);
  },

  // Fetch individual question evaluation details
  // GET /api/v1/interview/session/{id}/question/{qid}/evaluation/
  getQuestionEvaluation: (sessionId, qid) => {
    return api.get(`/v1/interview/session/${sessionId}/question/${qid}/evaluation/`);
  },
};
