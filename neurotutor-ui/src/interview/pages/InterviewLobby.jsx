import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import useInterviewStore from "../stores/interviewStore";
import { MOCK_LOBBY_OPTIONS } from "../mock/mockData";

/**
 * InterviewLobby — the pre-interview selection screen.
 *
 * Design: premium dark card, minimal, feels like a briefing room.
 * User selects interview type → triggers session → enters room.
 */

const fadeUp = (delay = 0) => ({
  initial: { opacity: 0, y: 20 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.5, delay, ease: "easeOut" },
});

import { interviewAPI } from "../services/interviewAPI";

const STATIC_COMPANIES = [
  { id: 4, company_key: "general", label: "General", color: "#bc13fe" },
  { id: 1, company_key: "google", label: "Google", color: "#4285F4" },
  { id: 2, company_key: "microsoft", label: "Microsoft", color: "#00a4ef" },
  { id: 3, company_key: "amazon", label: "Amazon", color: "#ff9900" },
];

const InterviewLobby = () => {
  const navigate = useNavigate();
  const startSession = useInterviewStore((s) => s.startSession);
  const resumeSession = useInterviewStore((s) => s.resumeSession);

  const [selectedType, setSelectedType] = useState(null);
  const [companiesList, setCompaniesList] = useState(STATIC_COMPANIES);
  const [selectedCompanyId, setSelectedCompanyId] = useState(4); // Default to General
  const [isStarting, setIsStarting] = useState(false);
  const [hasSavedSession, setHasSavedSession] = useState(false);
  const [savedSessionInfo, setSavedSessionInfo] = useState(null);

  // Load actual DB company packs on mount
  useEffect(() => {
    const fetchPacks = async () => {
      try {
        const packs = await interviewAPI.getCompanyPacks();
        if (packs && packs.length > 0) {
          const colorMap = {
            Google: "#4285F4",
            Microsoft: "#00a4ef",
            Amazon: "#ff9900",
            General: "#bc13fe",
          };
          const mapped = packs.map((p) => ({
            id: p.id,
            company_key: p.company_name.toLowerCase(),
            label: p.company_name,
            color: colorMap[p.company_name] || "#ffffff",
          }));
          setCompaniesList(mapped);
          
          // Default selection to General or the first item
          const generalPack = mapped.find((p) => p.company_key === "general");
          setSelectedCompanyId(generalPack ? generalPack.id : mapped[0].id);
        }
      } catch (err) {
        console.warn("Failed to load backend company packs, using static fallback.", err);
      }
    };
    fetchPacks();
  }, []);

  // Check storage on mount
  useEffect(() => {
    const saved = sessionStorage.getItem("neurotutor_active_session");
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        setHasSavedSession(true);
        setSavedSessionInfo(parsed);
      } catch (e) {}
    }
  }, []);

  // Preload recruiter avatar GLB asset in the background to warm cache
  useEffect(() => {
    const preloadAvatar = async () => {
      try {
        const cache = await caches.open("neurotutor-avatar-cache");
        const match = await cache.match("/digital-human/avatars/interviewer.glb");
        if (!match) {
          await cache.add("/digital-human/avatars/interviewer.glb");
          console.log("✓ AI Recruiter avatar preloaded in background cache successfully.");
        } else {
          console.log("✓ AI Recruiter avatar already warm in cache.");
        }
      } catch (e) {
        console.warn("Avatar preloading skipped or unavailable:", e);
      }
    };
    preloadAvatar();
  }, []);

  const unlockAudioContext = () => {
    try {
      // 1. Create a dummy AudioContext on user gesture to unlock Web Audio API
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (AudioContextClass) {
        const dummyCtx = new AudioContextClass();
        if (dummyCtx.state === "suspended") {
          dummyCtx.resume();
        }
        console.log("[Lobby] 🔊 Web Audio API unlocked on user gesture.");
      }

      // 2. Play a silent/brief dummy utterance on user gesture to unlock SpeechSynthesis
      if (window.speechSynthesis) {
        window.speechSynthesis.cancel();
        const silentUtterance = new SpeechSynthesisUtterance(" ");
        silentUtterance.volume = 0;
        window.speechSynthesis.speak(silentUtterance);
        console.log("[Lobby] 🔊 SpeechSynthesis unlocked on user gesture.");
      }
    } catch (e) {
      console.warn("[Lobby] Failed to pre-unlock audio components:", e);
    }
  };

  const handleStart = async () => {
    if (!selectedType) return;
    setIsStarting(true);

    // Pre-unlock audio capabilities on this direct user gesture
    unlockAudioContext();

    // Small delay for the animation to play
    await new Promise((r) => setTimeout(r, 600));

    const selectedPack = companiesList.find((c) => c.id === selectedCompanyId) || companiesList[0];

    // Try starting session with real packId
    await startSession(selectedType.id, selectedPack.label, selectedPack.id);
    navigate("/interview/room");
  };

  const handleResume = () => {
    // Pre-unlock audio capabilities on this direct user gesture
    unlockAudioContext();
    resumeSession();
    navigate("/interview/room");
  };

  const handleDiscard = () => {
    sessionStorage.removeItem("neurotutor_active_session");
    setHasSavedSession(false);
    setSavedSessionInfo(null);
  };

  return (
    <div
      className="min-h-screen flex flex-col items-center justify-center px-4 relative overflow-hidden"
      style={{ background: "#07070f", fontFamily: "Inter, sans-serif" }}
    >
      {/* Background glows */}
      <div className="fixed inset-0 pointer-events-none">
        <div
          className="absolute top-[-20%] left-1/2 -translate-x-1/2 w-[800px] h-[500px] rounded-full opacity-20"
          style={{
            background: "radial-gradient(ellipse, rgba(0,243,255,0.12) 0%, transparent 70%)",
          }}
        />
        <div
          className="absolute bottom-[-10%] right-[10%] w-[500px] h-[400px] rounded-full opacity-15"
          style={{
            background: "radial-gradient(ellipse, rgba(188,19,254,0.1) 0%, transparent 70%)",
          }}
        />
      </div>

      {/* Back to dashboard */}
      <motion.button
        {...fadeUp(0)}
        onClick={() => navigate("/dashboard")}
        className="absolute top-6 left-6 flex items-center gap-2 text-white/30 hover:text-white/70 text-sm transition-colors"
      >
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
          <path d="M10 12L6 8l4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        Dashboard
      </motion.button>

      <div className="w-full max-w-2xl space-y-8 relative z-10">
        {/* Header */}
        <motion.div {...fadeUp(0.05)} className="text-center space-y-3">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/5 border border-white/10 text-white/40 text-xs font-bold uppercase tracking-widest">
            <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse inline-block" />
            AI Interview
          </div>
          <h1 className="text-4xl font-black text-white tracking-tight">
            Start Your Interview
          </h1>
          <p className="text-white/35 text-base max-w-md mx-auto leading-relaxed">
            Practice with an AI interviewer that feels like the real thing. Select your session type to begin.
          </p>
        </motion.div>

        {/* Session Recovery Banner */}
        {hasSavedSession && savedSessionInfo && (
          <motion.div
            {...fadeUp(0.08)}
            className="p-5 rounded-2xl border border-purple-500/20 bg-purple-500/5 backdrop-blur-md flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
          >
            <div className="space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-purple-400">
                Incomplete Session Found
              </span>
              <p className="text-white/80 font-medium text-sm">
                Resume your active {savedSessionInfo.company} {savedSessionInfo.interviewType} session?
              </p>
              <p className="text-white/35 text-xs">
                Question {savedSessionInfo.currentQuestionIndex + 1} of {savedSessionInfo.questions.length}
              </p>
            </div>
            <div className="flex gap-2 flex-shrink-0">
              <button
                onClick={handleDiscard}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold border border-white/6 text-white/40 hover:text-white/70 hover:border-white/12 transition-colors cursor-pointer"
              >
                Discard
              </button>
              <button
                onClick={handleResume}
                className="px-4 py-2 rounded-xl text-xs font-bold text-black bg-purple-400 hover:bg-purple-300 transition-colors shadow-[0_0_20px_rgba(188,19,254,0.25)] cursor-pointer"
              >
                Resume Session
              </button>
            </div>
          </motion.div>
        )}

        {/* Interview type selection */}
        <motion.div {...fadeUp(0.1)} className="space-y-3">
          <p className="text-xs font-bold uppercase tracking-widest text-white/30 px-1">
            Interview Type
          </p>
          <div className="grid grid-cols-1 gap-3">
            {MOCK_LOBBY_OPTIONS.map((opt, i) => {
              const isSelected = selectedType?.id === opt.id;
              return (
                <motion.button
                  key={opt.id}
                  onClick={() => setSelectedType(opt)}
                  className={`relative w-full text-left p-4 rounded-2xl border transition-all group overflow-hidden ${
                    isSelected
                      ? `border-white/20 ${opt.color} shadow-[0_0_30px_rgba(0,0,0,0.3)]`
                      : `border-white/6 bg-white/2 hover:border-white/12 hover:bg-white/4`
                  }`}
                  style={
                    isSelected
                      ? {
                          background: `linear-gradient(135deg, rgba(0,243,255,0.06) 0%, rgba(0,0,0,0) 100%)`,
                          borderColor: "rgba(255,255,255,0.15)",
                        }
                      : {}
                  }
                  whileHover={{ scale: 1.01 }}
                  whileTap={{ scale: 0.99 }}
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: i * 0.05 + 0.15 }}
                >
                  {/* Selected indicator */}
                  {isSelected && (
                    <motion.div
                      layoutId="selection"
                      className="absolute inset-0 rounded-2xl"
                      style={{
                        background: "linear-gradient(135deg, rgba(0,243,255,0.04) 0%, rgba(188,19,254,0.04) 100%)",
                        border: "1px solid rgba(255,255,255,0.12)",
                      }}
                    />
                  )}

                  <div className="relative flex items-center gap-4">
                    <span className="text-2xl">{opt.icon}</span>
                    <div className="flex-1">
                      <div className="flex items-center gap-3">
                        <p className="text-white font-semibold text-sm">{opt.label}</p>
                        <span className="text-[10px] text-white/30 font-mono">
                          {opt.questions}Q · {opt.duration}
                        </span>
                      </div>
                      <p className="text-white/35 text-xs mt-0.5">{opt.description}</p>
                    </div>
                    {/* Check indicator */}
                    <div
                      className={`w-5 h-5 rounded-full border flex items-center justify-center flex-shrink-0 transition-all ${
                        isSelected
                          ? "border-cyan-400 bg-cyan-400/15"
                          : "border-white/10"
                      }`}
                    >
                      {isSelected && (
                        <motion.svg
                          width="10"
                          height="10"
                          viewBox="0 0 10 10"
                          fill="none"
                          initial={{ scale: 0 }}
                          animate={{ scale: 1 }}
                        >
                          <path d="M2 5l2 2 4-4" stroke="#00f3ff" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                        </motion.svg>
                      )}
                    </div>
                  </div>
                </motion.button>
              );
            })}
          </div>
        </motion.div>

        {/* Company selection */}
        <motion.div {...fadeUp(0.2)} className="space-y-3">
          <p className="text-xs font-bold uppercase tracking-widest text-white/30 px-1">
            Company / Focus Area
          </p>
          <div className="flex flex-wrap gap-2">
            {companiesList.map((c) => (
              <button
                key={c.id}
                onClick={() => setSelectedCompanyId(c.id)}
                className={`px-4 py-2 rounded-xl text-sm font-medium transition-all border ${
                  selectedCompanyId === c.id
                    ? "border-white/20 text-white"
                    : "border-white/6 text-white/35 hover:text-white/60 hover:border-white/12"
                }`}
                style={
                  selectedCompanyId === c.id
                    ? { background: `${c.color}15`, borderColor: `${c.color}40`, color: c.color }
                    : {}
                }
              >
                {c.label}
              </button>
            ))}
          </div>
        </motion.div>

        {/* Start button */}
        <motion.div {...fadeUp(0.3)} className="pt-2">
          <AnimatePresence mode="wait">
            {isStarting ? (
              <motion.div
                key="loading"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="flex flex-col items-center gap-4 py-6"
              >
                <div className="flex gap-2">
                  {[0, 1, 2].map((i) => (
                    <motion.div
                      key={i}
                      className="w-2.5 h-2.5 rounded-full bg-cyan-400"
                      animate={{ y: [-4, 0, -4] }}
                      transition={{ duration: 0.6, delay: i * 0.1, repeat: Infinity }}
                    />
                  ))}
                </div>
                <p className="text-white/40 text-sm">Preparing your AI interviewer…</p>
              </motion.div>
            ) : (
              <motion.button
                key="start"
                onClick={handleStart}
                disabled={!selectedType}
                className={`w-full py-4 rounded-2xl text-base font-bold transition-all relative overflow-hidden ${
                  selectedType
                    ? "text-black cursor-pointer"
                    : "text-white/20 cursor-not-allowed bg-white/3 border border-white/6"
                }`}
                style={
                  selectedType
                    ? {
                        background: "linear-gradient(135deg, #00f3ff 0%, #0060ff 100%)",
                        boxShadow: "0 0 40px rgba(0,243,255,0.35)",
                      }
                    : {}
                }
                whileHover={selectedType ? { scale: 1.01, boxShadow: "0 0 60px rgba(0,243,255,0.5)" } : {}}
                whileTap={selectedType ? { scale: 0.99 } : {}}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.35 }}
              >
                {selectedType ? (
                  <span className="flex items-center justify-center gap-2">
                    Begin Interview
                    <motion.span
                      animate={{ x: [0, 4, 0] }}
                      transition={{ duration: 1.5, repeat: Infinity }}
                    >
                      →
                    </motion.span>
                  </span>
                ) : (
                  "Select an interview type to continue"
                )}
              </motion.button>
            )}
          </AnimatePresence>
        </motion.div>

        {/* Disclaimer */}
        <motion.p
          {...fadeUp(0.4)}
          className="text-center text-white/20 text-xs leading-relaxed"
        >
          AI-powered mock interview. Responses are analyzed for depth, clarity, and structure.
        </motion.p>
      </div>
    </div>
  );
};

export default InterviewLobby;
