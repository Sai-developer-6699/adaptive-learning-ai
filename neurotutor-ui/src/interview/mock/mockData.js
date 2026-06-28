// Mock data for Phase 1 — no backend needed
// Replace with real API calls in Phase 2

export const MOCK_SESSION = {
  sessionId: "mock-session-001",
  interviewType: "technical",
  company: "Google",
  totalQuestions: 6,
  startedAt: new Date().toISOString(),
};

export const MOCK_QUESTIONS = [
  {
    id: 1,
    text: "Tell me about yourself and your background in software engineering.",
    category: "Behavioral",
    duration: 90,
    summary: null,
    completed: false,
  },
  {
    id: 2,
    text: "Explain the difference between REST and GraphQL APIs, and when you would choose one over the other.",
    category: "Technical",
    duration: 120,
    summary: "Strong understanding of API paradigms, covered tradeoffs well.",
    completed: true,
  },
  {
    id: 3,
    text: "Walk me through how React's reconciliation algorithm works under the hood.",
    category: "Technical",
    duration: 120,
    summary: "Covered virtual DOM diffing, fiber architecture, key prop importance.",
    completed: true,
  },
  {
    id: 4,
    text: "Describe a challenging technical problem you solved and the approach you took.",
    category: "Behavioral",
    duration: 150,
    summary: null,
    completed: false,
  },
  {
    id: 5,
    text: "How would you design a URL shortener system like bit.ly that handles millions of requests per day?",
    category: "System Design",
    duration: 180,
    summary: null,
    completed: false,
  },
  {
    id: 6,
    text: "What are the trade-offs between SQL and NoSQL databases, and how do you decide which to use?",
    category: "Technical",
    duration: 120,
    summary: null,
    completed: false,
  },
];

export const MOCK_AVATAR_STATES = {
  idle: "idle",
  listening: "listening",
  thinking: "thinking",
  speaking: "speaking",
};

// Simulate the AI asking a question (mock audio timing)
export const MOCK_QUESTION_AUDIO_DURATION = 4000; // ms — time avatar speaks before waiting

export const MOCK_LOBBY_OPTIONS = [
  {
    id: "technical",
    label: "Technical Interview",
    description: "Data structures, algorithms, system design",
    icon: "💻",
    color: "from-cyan-500/20 to-blue-600/10",
    border: "border-cyan-800/40",
    questions: 6,
    duration: "45 min",
  },
  {
    id: "behavioral",
    label: "Behavioral Interview",
    description: "STAR method, leadership, communication",
    icon: "🧠",
    color: "from-purple-500/20 to-indigo-600/10",
    border: "border-purple-800/40",
    questions: 5,
    duration: "30 min",
  },
  {
    id: "mock_full",
    label: "Full Mock Interview",
    description: "Complete end-to-end interview simulation",
    icon: "🎯",
    color: "from-amber-500/20 to-orange-600/10",
    border: "border-amber-800/40",
    questions: 8,
    duration: "60 min",
  },
];
