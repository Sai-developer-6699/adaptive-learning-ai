import React, { useState, useEffect, useCallback, useRef } from "react";
import { useAuth } from "../context/AuthContext";
import { questionAPI } from "../services/api";
import { useNavigate, useParams, useSearchParams, Link } from "react-router-dom";
import Cookies from "js-cookie";
import MinimalQuiz from "../components/MinimalQuiz.jsx";
import QuizSidebar from "../components/QuizSidebar.jsx";
import DifficultyBadge from "../components/DifficultyBadge.jsx";
import SessionExpiredModal from "../components/SessionExpiredModal.jsx";
import CollapsibleMetrics from "../components/CollapsibleMetrics.jsx";
import EnhancedConceptMap from "../components/EnhancedConceptMap.jsx";
import AdaptiveLearningPath from "../components/AdaptiveLearningPath.jsx";
import RelatedTopicsPanel from "../components/RelatedTopicsPanel.jsx";
import SessionModal from "../components/SessionModal.jsx";
import CelebrationDialog from "../components/CelebrationDialog.jsx";
import DebugPanel from "../components/DebugPanel.jsx";
import { motion as Motion, AnimatePresence } from "framer-motion";
import { marked } from "marked";
import { BookOpen, Brain, Target, X, Menu } from "lucide-react";
import ArcadeNavbar from "../components/ArcadeNavbar.jsx";

const MinimalDashboard = () => {
  const { user, logout, sessionExpired, handleSessionExpired, renewSession } =
    useAuth();
  const navigate = useNavigate();
  const { questionId } = useParams(); // For practice mode
  const [searchParams] = useSearchParams();
  const conceptParam = searchParams.get("concept");

  // Quiz state
  const [question, setQuestion] = useState(null);
  const [answer, setAnswer] = useState("");
  const [feedback, setFeedback] = useState(null);
  const [hint, setHint] = useState(null);
  const [hintCount, setHintCount] = useState(0);
  const [attemptCount, setAttemptCount] = useState(0);
  const [explanation, setExplanation] = useState(null);
  const [showExplanation, setShowExplanation] = useState(false);
  const [questionMode, setQuestionMode] = useState(questionId ? 'practice' : 'normal'); // 'normal', 'review', 'skip', 'practice'

  // Loading states
  const [loading, setLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isLoadingHint, setIsLoadingHint] = useState(false);

  // Stats state
  const [masteryData, setMasteryData] = useState(null);
  const [reviewStats, setReviewStats] = useState(null);
  const [userData, setUserData] = useState(null);
  const [heatmapData, setHeatmapData] = useState(null);

  // Sidebar state
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Session modal
  const [showSession, setShowSession] = useState(false);

  // Celebration dialog
  const [celebration, setCelebration] = useState({
    open: false,
    type: "goal",
    streakDays: 0,
    level: 1,
    xpBonus: 0,
  });

  // Heatmap refresh key
  const [heatmapRefreshKey, setHeatmapRefreshKey] = useState(0);

  // Enhanced concept mapping states
  const [showConceptMap, setShowConceptMap] = useState(false);
  const [showAdaptivePath, setShowAdaptivePath] = useState(false);
  const [activeConcept, setActiveConcept] = useState(conceptParam || null);

  useEffect(() => {
    if (conceptParam) {
      setActiveConcept(conceptParam);
    }
  }, [conceptParam]);
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [courseCatalog, setCourseCatalog] = useState({ categories: [], subjects: [] });
  const [studyModal, setStudyModal] = useState({
    open: false,
    title: "",
    relPath: "",
    html: "",
    loading: false,
  });

  // Phase 8 states
  const [difficultyRec, setDifficultyRec] = useState(null);
  const [conceptMap, setConceptMap] = useState(null);
  const [prerequisiteHint, setPrerequisiteHint] = useState("");
  const [agentLatencies, setAgentLatencies] = useState(null);
  const [showTerminal, setShowTerminal] = useState(false);

  // Refs
  const difficultyTimerRef = useRef(null);
  const submissionsSinceHeatmapRef = useRef(0);

  // ── Handle concept selection from related topics ───────────────────────────────
  const handleConceptSelect = async (concept) => {
    console.log("Selected concept:", concept);

    // Reset quiz state before fetching
    setSidebarOpen(false);
    setShowAdaptivePath(false);
    setShowConceptMap(false);
    setActiveConcept(concept); // Remember the concept session
    setQuestion(null); // Clear old question immediately
    setFeedback(null);
    setHint(null);
    setAnswer("");
    setHintCount(0);
    setAttemptCount(0);
    setShowExplanation(false);
    setExplanation(null);
    setLoading(true);

    console.log("State reset, sending API request for concept:", concept);

    // Fetch a question for the selected concept
    try {
      console.log("Calling getAdaptiveQuestion...");
      const res = await questionAPI.getAdaptiveQuestion(concept, selectedCategory);
      console.log("Question for concept response:", res.data);

      if (res.data?.question) {
        setQuestion(res.data.question);
        setConceptMap(res.data.concept_map);
        setPrerequisiteHint(res.data.prerequisite_hint || "");

        // Check for latencies in response
        if (res.data.latencies) {
          setAgentLatencies(res.data.latencies);
          console.log(
            "Agent latencies loaded from concept selection:",
            res.data.latencies,
          );
        }
      } else if (res.data?.fallback_question) {
        setQuestion(res.data.fallback_question);
        setConceptMap(res.data.concept_map);
        setPrerequisiteHint(res.data.prerequisite_hint || "");
      }

      window.scrollTo({ top: 0, behavior: 'smooth' }); // Scroll back to quiz area
    } catch (error) {
      console.error("Error fetching question for concept:", error);
    } finally {
      setLoading(false);
    }
  };

  // ── Fetch question ────────────────────────────────────────────────────────
  const fetchQuestion = useCallback(async () => {
    setLoading(true);
    setFeedback(null);
    setHint(null);
    setAnswer("");
    setHintCount(0);
    setAttemptCount(0);
    setShowExplanation(false);
    setExplanation(null);
    setDifficultyRec(null);
    setConceptMap(null);
    setPrerequisiteHint("");
    setAgentLatencies(null);

    try {
      let res;
      if (questionId) {
        console.log(`Fetching specific question ID: ${questionId}`);
        res = await questionAPI.getQuestionById(questionId);
      } else {
        console.log(`Fetching adaptive question${activeConcept ? ` for ${activeConcept}` : ""}...`);
        res = await questionAPI.getAdaptiveQuestion(activeConcept, selectedCategory);
      }
      console.log("Question response:", res.data);

      // Adapt the response structure depending on the endpoint
      const questionData = questionId ? res.data : res.data?.question;
      
      if (questionData) {
        setQuestion(questionData);
        console.log("Question set successfully:", questionData);

        // Check for concept map and latencies in question response
        if (res.data.concept_map) {
          setConceptMap(res.data.concept_map);
          console.log(
            "Concept map loaded from question response:",
            res.data.concept_map,
          );
        }
        if (res.data.latencies) {
          setAgentLatencies(res.data.latencies);
          console.log(
            "Agent latencies loaded from question response:",
            res.data.latencies,
          );
        }
        if (res.data.prerequisite_hint) {
          setPrerequisiteHint(res.data.prerequisite_hint);
        }
      } else if (res.data?.fallback_question) {
        setQuestion(res.data.fallback_question);
        setPrerequisiteHint(res.data.prerequisite_hint || "");
        console.log("Fallback question set:", res.data.fallback_question);

        // Check for concept map and latencies in fallback response
        if (res.data.concept_map) {
          setConceptMap(res.data.concept_map);
          console.log(
            "Concept map loaded from fallback response:",
            res.data.concept_map,
          );
        }
        if (res.data.latencies) {
          setAgentLatencies(res.data.latencies);
          console.log(
            "Agent latencies loaded from fallback response:",
            res.data.latencies,
          );
        }
      } else {
        console.log("No question found, trying random question...");
        // Try random question as fallback
        const randomRes = await questionAPI.getRandomQuestion(activeConcept, selectedCategory);
        console.log("Random question response:", randomRes.data);

        if (randomRes.data?.id || randomRes.data?.text) {
          console.log("Setting question from random response...");
          setQuestion(randomRes.data);
          setPrerequisiteHint(randomRes.data.prerequisite_hint || "");
          console.log("Random question set successfully:", randomRes.data);
          console.log("Question state should now be set to:", randomRes.data);
        } else {
          console.error("No questions available from any endpoint");
          console.log("Final random response data:", randomRes.data);
          setQuestion(null);
        }
      }
    } catch (err) {
      console.error("Failed to fetch question:", err);
      console.error("Error response:", err.response?.data);

      // Try random question as fallback
      try {
        console.log("Trying random question as fallback...");
        const randomRes = await questionAPI.getRandomQuestion(activeConcept, selectedCategory);
        if (randomRes.data?.id || randomRes.data?.text) {
          setQuestion(randomRes.data);
          setPrerequisiteHint(randomRes.data.prerequisite_hint || "");
          console.log(
            "Fallback random question set successfully:",
            randomRes.data,
          );
        } else {
          console.error("No questions available from any endpoint");
          setQuestion(null);
        }
      } catch (fallbackErr) {
        console.error("Fallback also failed:", fallbackErr);
        setQuestion(null);
      }
    } finally {
      setLoading(false);
    }
  }, [questionId, activeConcept, selectedCategory]);

  useEffect(() => {
    questionAPI
      .getCourseCatalog()
      .then((res) => {
        if (res.data) setCourseCatalog(res.data);
      })
      .catch((err) => console.error("Failed loading course catalog:", err));
  }, []);

  const handleOpenStudyMaterial = async (conceptOrTopic) => {
    const target = conceptOrTopic || activeConcept || question?.material_topic || question?.concept;
    if (!target) return;
    setStudyModal({
      open: true,
      title: String(target).split("/").pop().replace(/_/g, " ").toUpperCase(),
      relPath: "",
      html: "",
      loading: true,
    });
    try {
      const res = await questionAPI.get(`/course/material/?concept=${encodeURIComponent(target)}`);
      marked.setOptions({ gfm: true, breaks: true });
      const parsedHtml = marked.parse(res.data?.content || "");
      const safeHtml = String(parsedHtml).replace(/<\/script>/gi, "</scr" + "ipt>");
      setStudyModal({
        open: true,
        title: String(target).split("/").pop().replace(/_/g, " ").toUpperCase(),
        relPath: res.data?.rel_path || "",
        html: safeHtml,
        loading: false,
      });
    } catch {
      setStudyModal({
        open: true,
        title: String(target).toUpperCase(),
        relPath: "",
        html: "<p>Unable to load markdown study material right now.</p>",
        loading: false,
      });
    }
  };

  // ── Load initial stats ────────────────────────────────────────────────────────
  const fetchStats = async () => {
    try {
      console.log("Fetching user stats...");
      const [masteryRes, reviewRes, userRes, heatmapRes] = await Promise.all([
        questionAPI.getMastery(),
        questionAPI.getReviewStats(),
        questionAPI.getUserStats(),
        questionAPI.getHeatmapData(),
      ]);

      console.log("Mastery data:", masteryRes.data);
      console.log("Review stats:", reviewRes.data);
      console.log("User stats:", userRes.data);
      console.log("Heatmap data:", heatmapRes.data);

      // Create mapping dict for ConceptMap
      if (masteryRes.data?.concepts) {
        const masteryDict = {};
        masteryRes.data.concepts.forEach((c) => {
          masteryDict[c.concept] = c.progress_percentage;
        });
        setMasteryData({ ...masteryRes.data, mapping: masteryDict });
      } else {
        setMasteryData(masteryRes.data);
      }

      setReviewStats(reviewRes.data);
      setUserData(userRes.data);

      // Handle heatmap data - convert object to array format
      if (heatmapRes.data && typeof heatmapRes.data === "object") {
        // Convert object to array format for heatmap
        const heatmapArray = Object.entries(heatmapRes.data).map(
          ([date, data]) => ({
            date,
            ...data,
          }),
        );
        setHeatmapData(heatmapArray);
      } else {
        setHeatmapData(heatmapRes.data);
      }

      // Initialize agent latencies as null - will be populated after answer submission
      console.log("Initializing agent latencies to null");
      setAgentLatencies(null);
    } catch (err) {
      console.error("Failed to fetch stats:", err);
      console.error("Error response:", err.response?.data);

      // Set empty data to prevent crashes
      setMasteryData(null);
      setReviewStats(null);
      setUserData(null);
      setHeatmapData([]);
      setAgentLatencies(null);
    }
  };

  // ── Fetch mastery and stats ───────────────────────────────────────────────
  const fetchMasteryAndStats = useCallback(async () => {
    try {
      console.log("Fetching mastery and stats...");
      const [masteryRes, reviewRes, userRes, heatmapRes] = await Promise.all([
        questionAPI.getMasterySummary(),
        questionAPI.getReviewStats(),
        questionAPI.getUserStats(),
        questionAPI.getHeatmapData(),
      ]);

      console.log("Mastery data:", masteryRes.data);
      console.log("Review stats:", reviewRes.data);
      console.log("User stats:", userRes.data);
      console.log("Heatmap data:", heatmapRes.data);

      // Create mapping dict for ConceptMap
      if (masteryRes.data?.concepts) {
        const masteryDict = {};
        masteryRes.data.concepts.forEach((c) => {
          masteryDict[c.concept] = c.progress_percentage;
        });
        setMasteryData({ ...masteryRes.data, mapping: masteryDict });
      } else {
        setMasteryData(masteryRes.data);
      }

      setReviewStats(reviewRes.data);
      setUserData(userRes.data);

      // Handle heatmap data - convert object to array format
      if (heatmapRes.data && typeof heatmapRes.data === "object") {
        // Convert object to array format for heatmap
        const heatmapArray = Object.entries(heatmapRes.data).map(
          ([date, count]) => ({
            date,
            count: Number(count),
          }),
        );
        console.log("Converted heatmap array:", heatmapArray);
        setHeatmapData(heatmapArray);
      } else if (heatmapRes.data && Array.isArray(heatmapRes.data)) {
        setHeatmapData(heatmapRes.data);
      } else if (
        heatmapRes.data &&
        heatmapRes.data.heatmap &&
        Array.isArray(heatmapRes.data.heatmap)
      ) {
        setHeatmapData(heatmapRes.data.heatmap);
      } else {
        console.warn(
          "Heatmap data is not in expected format:",
          heatmapRes.data,
        );
        setHeatmapData([]);
      }
    } catch (err) {
      console.error("Failed to fetch stats:", err);
      console.error("Error response:", err.response?.data);

      // Set empty data to prevent crashes
      setMasteryData(null);
      setReviewStats(null);
      setUserData(null);
      setHeatmapData([]);
    }
  }, []);

  // ── Next question ─────────────────────────────────────────────────────────
  const handleNextQuestion = () => {
    console.log("Loading next question...");
    setQuestionMode('normal');
    // Reset all quiz state
    setQuestion(null);
    setAnswer("");
    setFeedback(null);
    setHint(null);
    setHintCount(0);
    setAttemptCount(0);
    setShowExplanation(false);
    setExplanation(null);
    setDifficultyRec(null);
    setConceptMap(null);
    setPrerequisiteHint("");
    setAgentLatencies(null);

    // Fetch new question
    fetchQuestion();
  };

  // ── Review question ───────────────────────────────────────────────────────
  const handleReviewQuestion = async () => {
    console.log("Reviewing current question...");
    setQuestionMode('review');

    // Save to review queue in backend
    if (question?.id) {
      try {
        await questionAPI.markForReview(question.id);
        console.log("Question marked for manual review in backend.");
      } catch (err) {
        console.error("Failed to mark for review:", err);
      }
    }

    // Keep current question but show review interface
    setShowExplanation(true);
    if (!explanation) {
      handleGetExplanation();
    }
  };

  // ── Skip question ─────────────────────────────────────────────────────────
  const handleSkipQuestion = async () => {
    console.log("Skipping to next question...");
    setQuestionMode('skip');

    // Track skip in backend
    if (question?.id) {
      try {
        await questionAPI.skipQuestion(question.id);
        console.log("Skip event logged in backend.");
      } catch (err) {
        console.error("Failed to log skip event:", err);
      }
    }

    // Reset and load next question without reviewing current
    setQuestion(null);
    setAnswer("");
    setFeedback(null);
    setHint(null);
    setHintCount(0);
    setAttemptCount(0);
    setShowExplanation(false);
    setExplanation(null);
    setDifficultyRec(null);
    setConceptMap(null);
    setPrerequisiteHint("");
    setAgentLatencies(null);

    // Fetch new question
    fetchQuestion();
  };

  // ── Submit answer ────────────────────────────────────────────────────────
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!question || !answer.trim()) return;

    console.log("Submitting answer:", {
      questionId: question.id,
      answer: answer.trim(),
    });
    setIsSubmitting(true);
    setFeedback(null);

    try {
      const res = await questionAPI.submitAnswer({
        question_id: question.id,
        submitted_answer: answer,
      });

      console.log("Submit answer response:", res.data);

      setFeedback(res.data);

      // Handle agent latencies - check different possible locations
      const latencies =
        res.data.agent_latencies ||
        res.data.latencies ||
        res.data.agent_performance ||
        null;
      console.log("Agent latencies found:", latencies);
      console.log("Full response data keys:", Object.keys(res.data));
      setAgentLatencies(latencies);

      const newAttemptCount = (prev) => prev + 1;
      setAttemptCount(newAttemptCount);

      // Debug explanation trigger conditions
      console.log("Explanation trigger check:");
      console.log("- is_correct:", res.data.is_correct);
      console.log("- verdict:", res.data.verdict);
      console.log("- attemptCount:", attemptCount);
      console.log("- Should show explanation:",
        res.data.is_correct ||
        res.data.verdict === "partial" ||
        attemptCount >= 2
      );

      // Show explanation automatically if correct, partially correct, or 3 attempts reached
      if (
        res.data.is_correct ||
        res.data.verdict === "partial" ||
        attemptCount >= 2
      ) {
        console.log("Triggering explanation display...");
        setShowExplanation(true);
        handleGetExplanation();
      } else {
        console.log("Not showing explanation yet");
      }

      // Update user data
      setUserData((prev) => {
        const updated = {
          ...prev,
          xp: (prev?.xp || 0) + (res.data.xp_gained || 0),
          level: res.data.new_level || prev?.level || 1,
          streak_days:
            res.data.streak_days != null
              ? res.data.streak_days
              : prev?.streak_days || 0,
          daily_goal_progress:
            res.data.daily_goal_progress != null
              ? res.data.daily_goal_progress
              : (prev?.daily_goal_progress || 0) +
              (res.data.xp_gained > 0 ? 1 : 0),
        };

        // 🎉 Trigger celebration dialog
        if (res.data.goal_completed) {
          setCelebration({ open: true, type: "goal", xpBonus: 50 });
        } else if (
          res.data.new_level &&
          res.data.new_level > (prev?.level || 1)
        ) {
          setCelebration({
            open: true,
            type: "levelup",
            level: res.data.new_level,
          });
        } else if (
          res.data.streak_days &&
          res.data.streak_days > 0 &&
          res.data.streak_days % 7 === 0
        ) {
          setCelebration({
            open: true,
            type: "streak",
            streakDays: res.data.streak_days,
          });
        }

        return updated;
      });

      // Refresh stats and heatmap
      fetchMasteryAndStats();
      submissionsSinceHeatmapRef.current += 1;
      if (submissionsSinceHeatmapRef.current % 5 === 0) {
        setHeatmapRefreshKey((k) => k + 1);
      }

      // Phase 8 — difficulty recommendation & concept map
      const rec = res.data.difficulty_recommendation;
      if (rec?.show_badge) {
        setDifficultyRec(rec);
        if (difficultyTimerRef.current)
          clearTimeout(difficultyTimerRef.current);
        difficultyTimerRef.current = setTimeout(
          () => setDifficultyRec(null),
          6000,
        );
      }
      if (res.data.concept_map) setConceptMap(res.data.concept_map);
      if (res.data.prerequisite_hint)
        setPrerequisiteHint(res.data.prerequisite_hint);
      else setPrerequisiteHint("");
    } catch (err) {
      console.error("Failed to submit answer:", err);
      console.error("Error response:", err.response?.data);
      setFeedback({
        error:
          err.response?.data?.error || "Unable to submit. Please try again.",
        is_correct: false,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  // ── Handle Quality Rating ────────────────────────────────────────────────
  const handleRateQuality = async (quality) => {
    try {
      setIsSubmitting(true);
      await questionAPI.rateReviewQuality(question.id, quality);
      // Head back to the review hub so they can keep practicing
      navigate("/review");
    } catch (err) {
      console.error("Failed to submit quality rating:", err);
    } finally {
      setIsSubmitting(false);
    }
  };

  // ── Get hint ─────────────────────────────────────────────────────────────
  const handleGetHint = async () => {
    if (hintCount >= 3) return;
    setIsLoadingHint(true);
    setHint(null);

    try {
      console.log("Getting hint for question:", question.id);
      const res = await questionAPI.getHint(question.id);
      console.log("Hint response:", res.data);
      setHint(res.data.hint);
      setHintCount((prev) => prev + 1);
      if (res.data.can_show_answer) setShowExplanation(true);
    } catch (err) {
      console.error("Failed to get hint:", err);
      console.error("Error response:", err.response?.data);
      setHint("Unable to generate hint. Please try again.");
    } finally {
      setIsLoadingHint(false);
    }
  };

  // ── Mark question for manual review ──────────────────────────────────────
  const [showReviewToast, setShowReviewToast] = useState(false);
  const handleMarkForReview = async () => {
    try {
      await questionAPI.markForReview(question.id);
      setShowReviewToast(true);
      setTimeout(() => setShowReviewToast(false), 3000);
    } catch (error) {
      console.error("Error marking question for review:", error);
    }
  };


  // ── Get explanation ───────────────────────────────────────────────────────
  const handleGetExplanation = async () => {
    try {
      console.log("Getting explanation for question:", question?.id);
      if (!question?.id) {
        console.error("No question ID available");
        return;
      }

      // Check authentication status
      const token = Cookies.get("access_token");
      console.log("Auth token present:", !!token);
      if (!token) {
        console.error("No authentication token found");
        alert("Please log in to view explanations");
        return;
      }

      const res = await questionAPI.getExplanation(question.id);
      console.log("Explanation response:", res.data);
      setExplanation(res.data);
    } catch (err) {
      console.error("Failed to get explanation:", err);
      console.error("Error response:", err.response?.data);
      console.error("Error status:", err.response?.status);

      if (err.response?.status === 401) {
        console.error("Authentication required for explanation");
        alert("Please log in to view explanations");
      } else if (err.response?.status === 403) {
        const errorData = err.response?.data;
        if (errorData?.detail?.includes("rate limit")) {
          console.error("Rate limit exceeded for explanations");
          alert("Too many explanation requests. Please wait a while (5 per hour limit).");
        } else {
          console.error("Permission denied for explanation");
          alert("You don't have permission to view explanations. Please log in.");
        }
      } else if (err.response?.status === 429) {
        console.error("Rate limit exceeded for explanations");
        alert("Too many explanation requests. Please wait a while.");
      } else {
        const errorMessage = err.response?.data?.error || err.message || "Unable to get explanation";
        console.error("Explanation error details:", errorMessage);
        alert(`Failed to get explanation: ${errorMessage}`);
      }
    }
  };

  // ── Effects ───────────────────────────────────────────────────────────────
  useEffect(() => {
    fetchQuestion();
  }, [fetchQuestion]);
  useEffect(() => {
    fetchMasteryAndStats();
  }, [fetchMasteryAndStats]);

  // Debug question state changes
  useEffect(() => {
    console.log("Question state changed:", question);
  }, [question]);

  // Session expiry handling
  useEffect(() => {
    const handleSessionExpiredEvent = () => {
      handleSessionExpired();
    };

    window.addEventListener("sessionExpired", handleSessionExpiredEvent);
    return () => {
      window.removeEventListener("sessionExpired", handleSessionExpiredEvent);
    };
  }, [handleSessionExpired]);

  // ── Handle Concept Selection ─────────────────────────────────────────────
  const onConceptSelect = (concept) => {
    console.log("Selected concept:", concept);
    setShowConceptMap(false);
    setShowAdaptivePath(false);
    // If we want to force a fetch for this specific concept, we would need
    // an endpoint for it. For now, we just close the modals or could do more.
  };

  // ── Loading screen ───────────────────────────────────────────────────────
  if (loading && !question)
    return (
      <div className="flex items-center justify-center h-screen bg-[#F2F3FA]">
        <div className="bg-white border-2 border-[#0D111E] shadow-[6px_6px_0_#0D111E] p-8 flex flex-col items-center gap-4">
          <div className="w-10 h-10 border-4 border-[#162BF5] border-t-[#C9F61C] rounded-full animate-spin" />
          <p className="font-pixel text-xs text-[#0D111E]">LOADING QUEST SESSION…</p>
        </div>
      </div>
    );

  const dailyProgress = userData?.daily_goal_progress ?? 0;
  const dailyTarget = userData?.daily_goal_target ?? 5;
  const conceptLabel = (question?.concept || activeConcept || "GENERAL").replace(/_/g, " ").toUpperCase();
  const activeStep = Math.min(4, Math.max(1, dailyProgress + 1));

  return (
    <div className="min-h-screen bg-[#F2F3FA] text-[#0D111E] font-sans relative">
      {/* Shared Neo-Brutalist Navbar */}
      <ArcadeNavbar
        activeTab="learn"
        user={user}
        xp={userData?.xp ?? 0}
        onLogout={logout}
        rightExtra={
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            title="Open detailed stats sidebar"
            className="p-2 bg-white border-2 border-[#0D111E] shadow-[2px_2px_0_#0D111E] hover:bg-[#F2F3FA] text-[#0D111E] transition-colors"
          >
            <Menu className="w-3.5 h-3.5" />
          </button>
        }
      />

      {/* Sub-header Bar: World/Question + Mind Map / Learning Path */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-5 pb-2 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="bg-[#0D111E] text-white font-pixel text-[10px] px-2.5 py-1 tracking-wider">
            WORLD 1 · {conceptLabel}
          </span>
          <span className="font-pixel text-[11px] text-[#4B5568]">
            {questionMode === "practice"
              ? `PRACTICE #${question?.id || ""}`
              : `QUESTION ${String(Math.min(dailyProgress + 1, dailyTarget)).padStart(2, "0")} / ${String(dailyTarget).padStart(2, "0")}`}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => handleOpenStudyMaterial(activeConcept || question?.material_topic || question?.concept)}
            className="flex items-center gap-1.5 px-3.5 py-1.5 bg-[#162BF5] text-white border-2 border-[#0D111E] shadow-[3px_3px_0_#0D111E] hover:bg-[#1020c9] font-pixel text-[10px] transition-colors"
          >
            <BookOpen size={14} />
            <span>STUDY NOTES (.MD)</span>
          </button>
          <button
            type="button"
            onClick={() => setShowConceptMap(true)}
            className="flex items-center gap-1.5 px-3.5 py-1.5 bg-white border-2 border-[#0D111E] shadow-[3px_3px_0_#0D111E] hover:bg-[#C9F61C] text-[#0D111E] font-pixel text-[10px] transition-colors"
          >
            <Brain size={14} />
            <span>MIND MAP</span>
          </button>
          <button
            type="button"
            onClick={() => setShowAdaptivePath(true)}
            className="flex items-center gap-1.5 px-3.5 py-1.5 bg-white border-2 border-[#0D111E] shadow-[3px_3px_0_#0D111E] hover:bg-[#C9F61C] text-[#0D111E] font-pixel text-[10px] transition-colors"
          >
            <Target size={14} />
            <span>LEARNING PATH</span>
          </button>
        </div>
      </div>

      {/* Category & Topic (.md Linked) Practice Filter Bar */}
      {!questionId && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-2 pb-1">
          <div className="bg-white border-2 border-[#0D111E] shadow-[4px_4px_0_#0D111E] p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedCategory("all")}
                className={`px-2.5 py-1 border-2 border-[#0D111E] font-pixel text-[9px] ${
                  selectedCategory === "all"
                    ? "bg-[#C9F61C] text-[#0D111E]"
                    : "bg-white text-[#4B5568] hover:bg-[#F2F3FA]"
                }`}
              >
                ALL CATEGORIES
              </button>
              {(courseCatalog.categories || []).map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`px-2.5 py-1 border-2 border-[#0D111E] font-pixel text-[9px] uppercase ${
                    selectedCategory === cat.id
                      ? "bg-[#162BF5] text-white"
                      : "bg-white text-[#0D111E] hover:bg-[#F2F3FA]"
                  }`}
                >
                  {cat.id.replace(/_/g, " ")} ({cat.count})
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <select
                value={activeConcept || ""}
                onChange={(e) => {
                  const val = e.target.value;
                  if (!val) {
                    setActiveConcept(null);
                  } else {
                    handleConceptSelect(val);
                  }
                }}
                className="px-3 py-1.5 border-2 border-[#0D111E] bg-[#F4F6FD] text-xs font-mono focus:outline-none max-w-[260px]"
              >
                <option value="">All Topics (Adaptive Weakest)</option>
                {(courseCatalog.subjects || []).map((subj) => (
                  <optgroup key={subj.id} label={subj.label}>
                    {subj.topics.map((t) => (
                      <option key={t.topic_key} value={t.concept}>
                        {t.label}
                        {t.question_count > 0 ? ` (${t.question_count} Qs)` : ""}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>
          </div>
        </div>
      )}

      {/* Main Content - 2-Column Quest Layout */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 sm:py-6">
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-6 items-start">
          {/* Main Quiz Area */}
          <div className="min-w-0 space-y-6">
            <MinimalQuiz
              question={question}
              answer={answer}
              onAnswerChange={setAnswer}
              onSubmit={handleSubmit}
              onNextQuestion={handleNextQuestion}
              onReviewQuestion={handleReviewQuestion}
              onMarkForReview={handleMarkForReview}
              onSkipQuestion={handleSkipQuestion}
              questionMode={questionMode}
              isSubmitting={isSubmitting}
              feedback={feedback}
              hint={hint}
              hintCount={hintCount}
              onGetHint={handleGetHint}
              explanation={explanation}
              showExplanation={showExplanation}
              onGetExplanation={handleGetExplanation}
              attemptCount={attemptCount}
              prerequisiteHint={prerequisiteHint}
              conceptMap={conceptMap}
              showTerminal={showTerminal}
              setShowTerminal={setShowTerminal}
              agentLatencies={agentLatencies}
              onRateQuality={handleRateQuality}
              showReviewToast={showReviewToast}
            />

            {/* Collapsible Metrics Below Quiz */}
            <CollapsibleMetrics
              masteryData={masteryData}
              heatmapData={heatmapData}
              reviewStats={reviewStats}
              userData={userData}
            />

            {/* Related Topics Panel */}
            {conceptMap && question?.concept && (
              <RelatedTopicsPanel
                currentConcept={question?.concept}
                conceptMap={conceptMap}
                onTopicSelect={handleConceptSelect}
                className="mt-4"
              />
            )}
          </div>

          {/* Right Sidebar */}
          <div className="space-y-6">
            {/* YOUR PROGRESS Card */}
            <div className="bg-white p-5 border-2 border-[#0D111E] shadow-[6px_6px_0_#0D111E]">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-arcade font-bold text-lg uppercase text-[#0D111E]">
                  YOUR PROGRESS
                </h3>
                <span className="bg-[#C9F61C] border border-[#0D111E] font-pixel text-[10px] px-2 py-0.5 text-[#0D111E]">
                  LVL {userData?.level || 1}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 mb-5">
                <div className="bg-[#F4F6FD] border-2 border-[#0D111E] p-3">
                  <div className="font-arcade font-bold text-2xl text-[#162BF5] tabular-nums">
                    {Number(userData?.xp || 0).toLocaleString()}
                  </div>
                  <div className="font-pixel text-[9px] text-[#4B5568] mt-1">
                    TOTAL XP
                  </div>
                </div>
                <div className="bg-[#F4F6FD] border-2 border-[#0D111E] p-3">
                  <div className="font-arcade font-bold text-2xl text-[#0D111E] tabular-nums">
                    {userData?.streak_days || 0}
                  </div>
                  <div className="font-pixel text-[9px] text-[#4B5568] mt-1">
                    DAY STREAK
                  </div>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between font-pixel text-[10px] text-[#0D111E] mb-2">
                  <span>DAILY GOAL</span>
                  <span>
                    {dailyProgress} / {dailyTarget}
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-1.5">
                  {Array.from({ length: dailyTarget }).map((_, idx) => {
                    const filled = idx < dailyProgress;
                    return (
                      <div
                        key={idx}
                        className={`h-3 border-2 border-[#0D111E] ${
                          filled ? "bg-[#C9F61C]" : "bg-[#F4F6FD]"
                        }`}
                      />
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Cobalt QUEST PATH Card */}
            <div className="bg-[#162BF5] text-white p-5 border-2 border-[#0D111E] shadow-[6px_6px_0_#0D111E]">
              <div className="flex items-center justify-between gap-2 mb-5">
                <span className="font-pixel text-[9px] text-white tracking-wider truncate">
                  QUEST PATH · {conceptLabel}
                </span>
                <span className="font-pixel text-[9px] text-[#C9F61C] whitespace-nowrap">
                  NEXT: INTERVIEW
                </span>
              </div>

              <div className="flex items-center justify-between mb-5 px-1">
                {[1, 2, 3, 4].map((stepNum, i) => {
                  const isDone = stepNum < activeStep;
                  const isCurrent = stepNum === activeStep;
                  return (
                    <React.Fragment key={stepNum}>
                      <div
                        className={`w-8 h-8 flex items-center justify-center border-2 border-[#0D111E] font-pixel text-xs ${
                          isDone || isCurrent
                            ? isCurrent
                              ? "bg-white text-[#0D111E]"
                              : "bg-[#C9F61C] text-[#0D111E]"
                            : "bg-[#0E1ED6] text-white/80"
                        }`}
                      >
                        {stepNum}
                      </div>
                      {i < 3 && (
                        <div
                          className={`h-1 flex-1 mx-1 ${
                            stepNum < activeStep ? "bg-[#C9F61C]" : "bg-white/40"
                          }`}
                        />
                      )}
                    </React.Fragment>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => navigate("/interview")}
                className="w-full py-2.5 bg-[#C9F61C] text-[#0D111E] border-2 border-[#0D111E] shadow-[3px_3px_0_#0D111E] hover:shadow-[1px_1px_0_#0D111E] hover:translate-x-[2px] hover:translate-y-[2px] transition-all font-pixel text-[10px] tracking-wider"
              >
                PROCEED TO AI INTERVIEW →
              </button>
            </div>

            {/* Review Queue */}
            {reviewStats && reviewStats.due_today > 0 && (
              <div className="bg-white p-5 border-2 border-[#0D111E] shadow-[5px_5px_0_#0D111E]">
                <h3 className="font-arcade font-bold text-lg text-[#0D111E] uppercase mb-2">
                  REVIEW DUE
                </h3>
                <div className="flex items-baseline gap-2 mb-3">
                  <span className="font-arcade font-bold text-3xl text-[#162BF5]">
                    {reviewStats.due_today}
                  </span>
                  <span className="text-xs text-[#4B5568]">
                    questions ready for SM-2 review
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => navigate("/review")}
                  className="w-full py-2 bg-[#0D111E] text-[#C9F61C] border-2 border-[#0D111E] font-pixel text-[10px] hover:bg-[#162BF5] hover:text-white transition-colors"
                >
                  START REVIEW →
                </button>
              </div>
            )}

            {/* Agent Activity */}
            {agentLatencies && (
              <div className="bg-white p-5 border-2 border-[#0D111E] shadow-[5px_5px_0_#0D111E]">
                <h3 className="font-arcade font-bold text-base uppercase text-[#0D111E] mb-3">
                  AGENT ACTIVITY
                </h3>
                <div className="space-y-2">
                  {Object.entries(agentLatencies).map(([agent, latency]) => (
                    <div
                      key={agent}
                      className="flex justify-between items-center text-xs border-b border-[#E5E8F4] pb-1.5"
                    >
                      <span className="text-[#4B5568] font-medium capitalize">
                        {agent.replace("Agent", "")}
                      </span>
                      <span
                        className={`font-mono font-bold ${
                          latency < 500
                            ? "text-[#15803D]"
                            : latency < 1000
                              ? "text-[#B45309]"
                              : "text-[#B91C1C]"
                        }`}
                      >
                        {latency}ms
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Sidebar */}
      <QuizSidebar
        isOpen={sidebarOpen}
        onToggle={() => setSidebarOpen(!sidebarOpen)}
        masteryData={masteryData}
        reviewStats={reviewStats}
        userData={userData}
        heatmapData={heatmapData}
        agentLatencies={agentLatencies}
        showTerminal={showTerminal}
        conceptMap={conceptMap}
        prerequisiteHint={prerequisiteHint}
        question={question}
        onDashboardClick={() => {
          setActiveConcept(null);
          setSidebarOpen(false);
        }}
      />

      {/* Difficulty Recommendation Badge */}
      <AnimatePresence>
        {difficultyRec && (
          <DifficultyBadge
            recommendation={difficultyRec}
            onDismiss={() => setDifficultyRec(null)}
          />
        )}
      </AnimatePresence>

      {/* Session Modal */}
      <SessionModal
        isOpen={showSession}
        onClose={() => setShowSession(false)}
        userData={userData}
      />

      {/* Celebration Dialog */}
      <CelebrationDialog
        isOpen={celebration.open}
        onClose={() => setCelebration((prev) => ({ ...prev, open: false }))}
        type={celebration.type}
        streakDays={celebration.streakDays}
        level={celebration.level}
        xpBonus={celebration.xpBonus}
      />

      {/* Session Expired Modal */}
      <SessionExpiredModal
        isOpen={sessionExpired}
        onClose={() => navigate("/login")}
        onLogin={() => navigate("/login")}
        onRenew={renewSession}
      />

      {/* Debug Panel - Remove in production */}
      <DebugPanel
        question={question}
        masteryData={masteryData}
        reviewStats={reviewStats}
        userData={userData}
        heatmapData={heatmapData}
        agentLatencies={agentLatencies}
        setAgentLatencies={setAgentLatencies}
        setConceptMap={setConceptMap}
      />

      {/* Enhanced Concept Map Modal */}
      <EnhancedConceptMap
        isOpen={showConceptMap}
        onClose={() => setShowConceptMap(false)}
        currentConcept={question?.concept}
        conceptMap={conceptMap}
        masteryData={masteryData?.mapping || {}}
        onConceptSelect={onConceptSelect}
      />

      {/* Adaptive Learning Path Modal */}
      <AnimatePresence>
        {showAdaptivePath && (
          <Motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm"
          >
            <Motion.div
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              className="relative w-full max-w-6xl mx-auto h-[90vh] my-auto bg-gray-900 border-2 border-[#0D111E] shadow-2xl overflow-hidden"
            >
              {/* Header */}
              <div className="flex items-center justify-between p-6 border-b border-gray-700">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-gradient-to-br from-indigo-500 to-purple-600 rounded-xl flex items-center justify-center">
                    <Target size={20} className="text-white" />
                  </div>
                  <div>
                    <h2 className="text-xl font-bold text-white">
                      Adaptive Learning Path
                    </h2>
                    <p className="text-sm text-gray-400">
                      Personalized learning recommendations
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setShowAdaptivePath(false)}
                  className="text-gray-400 hover:text-white transition-colors p-2"
                >
                  <X size={20} />
                </button>
              </div>

              {/* Content */}
              <div className="h-[calc(90vh-80px)] overflow-y-auto p-6">
                <AdaptiveLearningPath
                  currentConcept={question?.concept}
                  conceptMap={conceptMap}
                  masteryData={masteryData?.mapping || {}}
                  userProgress={userData?.progress || {}}
                  onConceptSelect={handleConceptSelect}
                />
              </div>
            </Motion.div>
          </Motion.div>
        )}
      </AnimatePresence>

      {/* Connected Course Material (.md) Reader Modal */}
      {studyModal.open && (
        <div className="fixed inset-0 z-50 bg-[#0D111E]/70 flex items-center justify-center p-4">
          <div className="bg-white border-2 border-[#0D111E] shadow-[8px_8px_0_#0D111E] w-full max-w-3xl max-h-[88vh] flex flex-col">
            <div className="bg-[#C9F61C] border-b-2 border-[#0D111E] px-5 py-3.5 flex items-center justify-between gap-3">
              <div>
                <h3 className="font-arcade font-bold text-lg text-[#0D111E]">
                  {studyModal.title} · STUDY NOTES
                </h3>
                {studyModal.relPath && (
                  <p className="font-mono text-[11px] text-[#0D111E]/80">
                    Connected source: data/course_materials/{studyModal.relPath}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setStudyModal((prev) => ({ ...prev, open: false }))}
                className="p-1.5 border-2 border-[#0D111E] bg-white hover:bg-[#FEE2E2]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto bg-white">
              {studyModal.loading ? (
                <div className="text-center font-pixel text-xs text-[#4B5568] py-10">
                  LOADING COURSE MATERIAL...
                </div>
              ) : (
                <div
                  className="prose prose-sm max-w-none text-[#0D111E]"
                  dangerouslySetInnerHTML={{ __html: studyModal.html }}
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default MinimalDashboard;
