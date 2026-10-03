import axios from "axios";
import Cookies from "js-cookie";

const API_BASE_URL =
  import.meta.env.VITE_API_URL || "http://127.0.0.1:8000/api";

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    "Content-Type": "application/json",
  },
  timeout: 30000,
});

// Interceptor to add access token to requests
api.interceptors.request.use(
  (config) => {
    const token = Cookies.get("access_token");
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error),
);

// Interceptor to handle token refresh on 401
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    // Handle token expiry
    if (error.response?.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true;

      try {
        const refreshToken = Cookies.get("refresh_token");
        if (refreshToken) {
          const response = await axios.post(
            `${API_BASE_URL}/auth/token/refresh/`,
            {
              refresh: refreshToken,
            },
            { timeout: 10000 },
          );

          if (response.status === 200) {
            const { access } = response.data;
            Cookies.set("access_token", access);
            // Retry original request with new token
            originalRequest.headers.Authorization = `Bearer ${access}`;
            return api(originalRequest);
          }
        }
      } catch (e) {
        console.error("Token refresh failed:", e);
        // Clear tokens and let AuthContext handle session expiry
        Cookies.remove("access_token");
        Cookies.remove("refresh_token");

        // Trigger session expiry handling
        if (window.dispatchEvent) {
          window.dispatchEvent(new CustomEvent("sessionExpired"));
        }
      }
    }

    return Promise.reject(error);
  },
);

export const authAPI = {
  login: (credentials) => api.post("/auth/login/", credentials),
  register: (userData) => api.post("/auth/register/", userData),
  inspectInvite: (token) => api.get(`/auth/invite/${encodeURIComponent(token)}/`),
  acceptInvite: (payload) => api.post("/auth/invite/accept/", payload),
  logout: () => {
    const refresh = Cookies.get("refresh_token");
    return api.post("/auth/logout/", { refresh_token: refresh });
  },
  getUser: () => api.get("/auth/profile/"),
};

export const questionAPI = {
  submitAnswer: (data) => api.post("/submit-answer/", data),
  // Adaptive: mastery-based next question (supports optional concept + category)
  getAdaptiveQuestion: (concept, category) => {
    const params = {};
    if (concept) params.concept = concept;
    if (category && category !== "all") params.category = category;
    return api.get("/mastery/next-question/", { params });
  },
  // Fallback when adaptive returns no question (e.g. all mastered)
  getRandomQuestion: (concept, category) => {
    const params = {};
    if (concept) params.concept = concept;
    if (category && category !== "all") params.category = category;
    return api.get("/question/random/", { params });
  },
  getCourseCatalog: () => api.get("/course/catalog/"),
  getQuestionById: (questionId) => api.get(`/question/id/${questionId}/`),
  getHint: (questionId) => api.get(`/question/hint/?question_id=${questionId}`),
  getExplanation: (questionId) =>
    api.get(`/question/explanation/?question_id=${questionId}`),
  markForReview: (questionId) => api.post("/question/mark-review/", { question_id: questionId }),
  rateReviewQuality: (questionId, quality) => api.post("/question/rate-review/", { question_id: questionId, quality }),
  skipQuestion: (questionId) => api.post("/question/skip/", { question_id: questionId }),
  getManualReviews: () => api.get("/user/manual-reviews/"),
  getMasterySummary: () => api.get("/mastery/summary/"),
  getReviewQueue: () => api.get("/review/queue/"),
  getReviewStats: () => api.get("/review/stats/"),
  getHeatmapData: () => api.get("/gamification/heatmap/"),
  getLeaderboard: () => api.get("/gamification/leaderboard/"),
  getUserStats: () => api.get("/gamification/me/"),
  // Phase 8 – concept map for a given concept
  getConceptMap: (concept) => api.get("/concept/map/", { params: { concept } }),
  // Generic get method for course materials and other endpoints
  get: (url) => api.get(url),
};

export const alumniAPI = {
  getDirectory: () => api.get("/alumni/directory/"),
  uploadResume: (file) => {
    const formData = new FormData();
    formData.append("file", file);
    return api.post("/alumni/resume/", formData, {
      headers: { "Content-Type": "multipart/form-data" },
    });
  },
  connect: (mentorId, note = "") =>
    api.post("/alumni/connect/", { mentor_id: mentorId, note }),
  cancelRequest: (connectionId) =>
    api.post(`/alumni/connections/${connectionId}/cancel/`),
  disconnect: (connectionId, by = "student") =>
    api.post(`/alumni/connections/${connectionId}/disconnect/`, { by }),
  getMessages: (connectionId) =>
    api.get(`/alumni/connections/${connectionId}/messages/`),
  sendMessage: (connectionId, body) =>
    api.post(`/alumni/connections/${connectionId}/messages/`, { body }),
  getTeacherRequests: () => api.get("/alumni/teacher/requests/"),
  approveRequest: (connectionId) =>
    api.post(`/alumni/teacher/requests/${connectionId}/approve/`),
  rejectRequest: (connectionId) =>
    api.post(`/alumni/teacher/requests/${connectionId}/reject/`),
};

export const mentorPortalAPI = {
  getDashboard: () => api.get("/alumni/mentor/me/"),
  updateProfile: (payload) => api.patch("/alumni/mentor/me/", payload),
  setValidationStatus: (connId, validationStatus) =>
    api.post(`/alumni/mentor/connections/${connId}/validation-status/`, {
      validation_status: validationStatus,
    }),
  sendMentorReply: (connId, body) =>
    api.post(`/alumni/connections/${connId}/messages/`, {
      body,
      sender_role: "alumni",
      auto_reply: false,
    }),
  fetchResumeBlob: (connId) =>
    api.get(`/alumni/mentor/connections/${connId}/resume/`, {
      responseType: "blob",
    }),
  getSubmissions: () => api.get("/alumni/mentor/submissions/"),
  createSubmission: (payload) => api.post("/alumni/mentor/submissions/", payload),
};

export const teacherAPI = {
  getOverview: () => api.get("/teacher/overview/"),
  getConnectionsBoard: () => api.get("/teacher/connections/"),
  revokeConnection: (connId) => api.post(`/teacher/connections/${connId}/revoke/`),
  getKnowledgeTopics: () => api.get("/teacher/knowledge/topics/"),
  getKnowledgeMaterial: (topic) =>
    api.get("/teacher/knowledge/material/", { params: topic ? { topic } : {} }),
  saveKnowledgeMaterial: (payloadOrFormData, isMultipart = false) =>
    api.post(
      "/teacher/knowledge/material/",
      payloadOrFormData,
      isMultipart ? { headers: { "Content-Type": "multipart/form-data" } } : undefined
    ),
  getQuestionMetadata: () => api.get("/teacher/question-metadata/"),
  getQuestions: (params = {}) => api.get("/teacher/questions/", { params }),
  createQuestion: (payload) => api.post("/teacher/questions/", payload),
  autoTagQuestion: (questionText) =>
    api.post("/teacher/questions/auto-tag/", { question_text: questionText }),
  getPacks: () => api.get("/teacher/packs/"),
  createPack: (payload) => api.post("/teacher/packs/", payload),
  addPackQuestion: (packId, payload) =>
    api.post(`/teacher/packs/${packId}/questions/`, payload),
  getSubmissions: () => api.get("/teacher/submissions/"),
  decideSubmission: (subId, payload) =>
    api.post(`/teacher/submissions/${subId}/decide/`, payload),
  getRoster: () => api.get("/teacher/roster/"),
  inviteMentor: (payload) => api.post("/teacher/roster/", payload),
  updateMentor: (mentorId, payload) => api.patch(`/teacher/roster/${mentorId}/`, payload),
  issueMentorInvite: (mentorId, email) =>
    api.post(`/teacher/roster/${mentorId}/invite/`, email ? { email } : {}),
};

export const adminAPI = {
  getSystemHealth: () => api.get("/v1/dashboard/admin/"),
  getTeachers: () => api.get("/admin/teachers/"),
  createTeacher: (payload) => api.post("/admin/teachers/", payload),
  updateTeacher: (userId, payload) => api.patch(`/admin/teachers/${userId}/`, payload),
};

export default api;
