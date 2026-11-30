import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useGLTF } from "@react-three/drei";
import { Check, Clock, Code2, History, Layers, MessageSquare, RefreshCw } from "lucide-react";

useGLTF.preload("/models/interview_lipsync_complete.glb");
import ArcadeNavbar from "../../components/ArcadeNavbar";
import { useAuth } from "../../context/AuthContext";
import { questionAPI } from "../../services/api";
import { interviewAPI } from "../services/interviewAPI";
import useInterviewStore from "../stores/interviewStore";

const MODE_DEFINITIONS = [
  {
    id: "technical",
    label: "Technical Interview",
    desc: "Core engineering, DSA, system design & architecture",
    Icon: Code2,
  },
  {
    id: "behavioral",
    label: "Behavioral Interview",
    desc: "STAR method, trade-offs, ownership & communication",
    Icon: MessageSquare,
  },
  {
    id: "mock_full",
    label: "Full Mock Interview",
    desc: "Complete end-to-end simulation across every question in this pack",
    Icon: Layers,
  },
];

function computeModeStats(pack, modeId) {
  if (!pack) return { qCount: 0, mins: 0 };
  const cats = pack.categories || {};
  const total = pack.question_count || 0;
  const behav = cats.behavioral || 0;
  const tech = Math.max(0, total - behav);

  let qCount = total;
  if (modeId === "technical") qCount = tech > 0 ? tech : total;
  else if (modeId === "behavioral") qCount = behav > 0 ? behav : total;

  return {
    qCount,
    mins: Math.max(4, qCount * 4),
  };
}

export default function InterviewLobby() {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const startSession = useInterviewStore((s) => s.startSession);
  const resumeSession = useInterviewStore((s) => s.resumeSession);
  const openHistoricalReport = useInterviewStore((s) => s.openHistoricalReport);

  const [xp, setXp] = useState(0);
  const [packs, setPacks] = useState([]);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const [selectedPackId, setSelectedPackId] = useState(null);
  const [selectedType, setSelectedType] = useState("technical");
  const [isStarting, setIsStarting] = useState(false);

  const [savedSessionInfo, setSavedSessionInfo] = useState(null);

  const loadLobbyData = async () => {
    setLoading(true);
    setLoadError("");
    try {
      const [packsData, histData, statsRes] = await Promise.all([
        interviewAPI.getCompanyPacks(),
        interviewAPI.getHistory(),
        questionAPI.getUserStats().catch(() => null),
      ]);

      const list = Array.isArray(packsData) ? packsData : [];
      setPacks(list);
      setHistory(Array.isArray(histData) ? histData : []);
      if (statsRes?.data?.xp != null) setXp(statsRes.data.xp);

      if (list.length > 0) {
        const preferred = list.find((p) => p.question_count > 0) || list[0];
        setSelectedPackId((prev) => (list.some((p) => p.id === prev) ? prev : preferred.id));
      }
    } catch (err) {
      setLoadError(err.response?.data?.error?.message || "Unable to connect to the interview backend.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLobbyData();
    const saved = sessionStorage.getItem("neurotutor_active_session");
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed?.sessionId && !String(parsed.sessionId).startsWith("mock-session-")) {
          setSavedSessionInfo(parsed);
        } else {
          sessionStorage.removeItem("neurotutor_active_session");
        }
      } catch {
        sessionStorage.removeItem("neurotutor_active_session");
      }
    }
  }, []);

  const selectedPack = useMemo(
    () => packs.find((p) => p.id === selectedPackId) || packs[0] || null,
    [packs, selectedPackId]
  );

  const unlockAudioContext = () => {
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (AudioContextClass) {
        const dummyCtx = new AudioContextClass();
        if (dummyCtx.state === "suspended") dummyCtx.resume();
      }
      if (window.speechSynthesis) {
        window.speechSynthesis.cancel();
        const silent = new SpeechSynthesisUtterance(" ");
        silent.volume = 0;
        window.speechSynthesis.speak(silent);
      }
    } catch {
      // Ignore audio pre-unlock restrictions
    }
  };

  const handleStart = async () => {
    if (!selectedPack || selectedPack.question_count === 0) return;
    setIsStarting(true);
    setLoadError("");
    unlockAudioContext();
    try {
      await startSession(selectedType, selectedPack.company_name, selectedPack.id);
      navigate("/interview/room");
    } catch (err) {
      setLoadError(err.response?.data?.error?.message || err.message || "Could not start interview session.");
    } finally {
      setIsStarting(false);
    }
  };

  const handleResume = () => {
    unlockAudioContext();
    resumeSession();
    navigate("/interview/room");
  };

  const handleDiscard = () => {
    sessionStorage.removeItem("neurotutor_active_session");
    setSavedSessionInfo(null);
  };

  const handleViewPastReport = (sess) => {
    openHistoricalReport(sess.id, sess.company_name, sess.interview_type);
    navigate("/interview/room");
  };

  return (
    <div className="min-h-screen bg-[#F2F3FA] text-[#0D111E] font-sans">
      <ArcadeNavbar activeTab="interview" user={user} xp={xp} onLogout={logout} />

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        {/* Recovery Banner (Real Active Session Only) */}
        {savedSessionInfo && (
          <div className="bg-[#C9F61C] border-2 border-[#0D111E] shadow-[5px_5px_0_#0D111E] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="font-pixel text-[9px] text-[#0D111E] tracking-wider">
                INCOMPLETE BACKEND SESSION
              </div>
              <p className="text-sm font-semibold text-[#0D111E] mt-0.5">
                Resume {savedSessionInfo.company} ({savedSessionInfo.interviewType}) — Q
                {(savedSessionInfo.currentQuestionIndex || 0) + 1} of{" "}
                {savedSessionInfo.questions?.length || 1}
              </p>
            </div>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleDiscard}
                className="px-3.5 py-2 bg-white border-2 border-[#0D111E] font-pixel text-[9px]"
              >
                DISCARD
              </button>
              <button
                type="button"
                onClick={handleResume}
                className="px-4 py-2 bg-[#162BF5] text-white border-2 border-[#0D111E] shadow-[2px_2px_0_#0D111E] font-pixel text-[9px]"
              >
                RESUME SESSION →
              </button>
            </div>
          </div>
        )}

        {loadError && (
          <div className="bg-[#FEE2E2] border-2 border-[#0D111E] shadow-[4px_4px_0_#0D111E] p-4 flex items-center justify-between gap-3 text-xs font-semibold text-[#991B1B]">
            <span>{loadError}</span>
            <button
              type="button"
              onClick={loadLobbyData}
              className="px-3 py-1.5 bg-white border-2 border-[#0D111E] font-pixel text-[9px] text-[#0D111E] flex items-center gap-1"
            >
              <RefreshCw className="w-3 h-3" />
              <span>RETRY</span>
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Live Backend Session Builder */}
          <div className="lg:col-span-8 bg-white border-2 border-[#0D111E] shadow-[6px_6px_0_#0D111E] p-6 sm:p-8 space-y-6">
            <div className="text-center space-y-2 pb-2 border-b border-[#E2E6F2]">
              <span className="inline-flex items-center gap-2 px-3 py-1 bg-[#162BF5] text-white border border-[#0D111E] font-pixel text-[9px] tracking-wider">
                <span className="w-2 h-2 bg-[#C9F61C] inline-block animate-pulse" />
                3D AI INTERVIEW · DANIEL (GROQ VOICE)
              </span>
              <h1 className="font-arcade font-bold text-3xl sm:text-4xl uppercase tracking-tight">
                START YOUR INTERVIEW
              </h1>
              <p className="text-xs sm:text-sm text-[#4B5568] max-w-lg mx-auto">
                Questions, packs, audio synthesis, and readiness scores are loaded live from your college placement question bank.
              </p>
            </div>

            {loading ? (
              <div className="py-12 text-center font-pixel text-xs text-[#4B5568]">
                LOADING COMPANY PACKS FROM BACKEND...
              </div>
            ) : (
              <>
                {/* Step 1: Company Pack Selection */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <label className="font-pixel text-[10px] text-[#4B5568] tracking-wider">
                      1. COMPANY / FOCUS PACK
                    </label>
                    <span className="font-pixel text-[9px] text-[#162BF5]">
                      {packs.length} ACTIVE PACKS IN DB
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {packs.map((pack) => {
                      const active = selectedPack?.id === pack.id;
                      return (
                        <button
                          key={pack.id}
                          type="button"
                          onClick={() => setSelectedPackId(pack.id)}
                          className={`p-3 border-2 border-[#0D111E] text-left transition-all ${
                            active
                              ? "bg-[#C9F61C] shadow-[3px_3px_0_#0D111E]"
                              : "bg-[#F4F6FD] hover:bg-white"
                          }`}
                        >
                          <div className="font-pixel text-[10px] text-[#0D111E] uppercase truncate">
                            {pack.company_name}
                          </div>
                          <div className="text-[11px] font-mono text-[#4B5568] mt-1">
                            {pack.question_count} Qs · v{pack.version}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                  {selectedPack?.description && (
                    <p className="text-xs text-[#4B5568] bg-[#F4F6FD] border border-[#D4D8EB] px-3 py-2">
                      {selectedPack.description}
                    </p>
                  )}
                </div>

                {/* Step 2: Interview Type (Real Counts from Selected Pack) */}
                <div className="space-y-2.5">
                  <label className="block font-pixel text-[10px] text-[#4B5568] tracking-wider">
                    2. INTERVIEW TYPE
                  </label>
                  <div className="space-y-2.5">
                    {MODE_DEFINITIONS.map((mode) => {
                      const isSelected = selectedType === mode.id;
                      const { qCount, mins } = computeModeStats(selectedPack, mode.id);
                      const ModeIcon = mode.Icon;
                      return (
                        <button
                          key={mode.id}
                          type="button"
                          onClick={() => setSelectedType(mode.id)}
                          className={`w-full text-left p-4 border-2 border-[#0D111E] flex items-center justify-between gap-4 transition-all ${
                            isSelected
                              ? "bg-[#C9F61C] shadow-[4px_4px_0_#0D111E]"
                              : "bg-[#F4F6FD] hover:bg-white"
                          }`}
                        >
                          <div className="flex items-center gap-3.5 min-w-0">
                            <div className="w-10 h-10 bg-white border-2 border-[#0D111E] flex items-center justify-center flex-shrink-0">
                              <ModeIcon className="w-5 h-5 text-[#0D111E]" />
                            </div>
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2.5">
                                <span className="font-semibold text-sm sm:text-base text-[#0D111E]">
                                  {mode.label}
                                </span>
                                <span className="font-pixel text-[9px] text-[#0D111E]/80">
                                  {qCount}Q · ~{mins} MIN
                                </span>
                              </div>
                              <p className="text-xs text-[#4B5568] mt-0.5">{mode.desc}</p>
                            </div>
                          </div>
                          <div
                            className={`w-6 h-6 rounded-full border-2 border-[#0D111E] flex items-center justify-center flex-shrink-0 ${
                              isSelected ? "bg-[#0D111E] text-[#C9F61C]" : "bg-white"
                            }`}
                          >
                            {isSelected && <Check className="w-3.5 h-3.5" />}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Begin Button */}
                <button
                  type="button"
                  disabled={isStarting || !selectedPack || selectedPack.question_count === 0}
                  onClick={handleStart}
                  className="w-full py-3.5 bg-[#162BF5] text-white border-2 border-[#0D111E] shadow-[4px_4px_0_#0D111E] hover:translate-x-[1px] hover:translate-y-[1px] font-pixel text-[11px] tracking-wider disabled:opacity-50"
                >
                  {isStarting
                    ? "PREPARING 3D INTERVIEW SESSION..."
                    : selectedPack?.question_count === 0
                      ? "SELECTED PACK HAS NO QUESTIONS YET"
                      : `BEGIN ${selectedPack?.company_name?.toUpperCase() || ""} INTERVIEW →`}
                </button>
              </>
            )}
          </div>

          {/* Right: Real Past Interview History & Reports */}
          <div className="lg:col-span-4 bg-white border-2 border-[#0D111E] shadow-[6px_6px_0_#0D111E] p-5 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#D4D8EB]">
              <div className="flex items-center gap-2">
                <History className="w-4 h-4 text-[#162BF5]" />
                <h2 className="font-arcade font-bold text-lg uppercase">PAST SESSIONS</h2>
              </div>
              <span className="font-pixel text-[9px] text-[#4B5568]">
                {history.length} LOGGED
              </span>
            </div>

            {history.length === 0 ? (
              <div className="text-center py-8 text-xs text-[#4B5568] space-y-2">
                <p>No mock interviews completed yet.</p>
                <p className="font-mono text-[11px]">
                  Every voice or typed session saves to PostgreSQL for review here.
                </p>
              </div>
            ) : (
              <div className="space-y-3 max-h-[460px] overflow-y-auto pr-1">
                {history.map((s) => (
                  <div
                    key={s.id}
                    className="bg-[#F4F6FD] border-2 border-[#0D111E] p-3.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-xs sm:text-sm text-[#0D111E]">
                        {s.company_name} · {String(s.interview_type || "technical").replace(/_/g, " ")}
                      </span>
                      <span
                        className={`px-2 py-0.5 border border-[#0D111E] font-pixel text-[8px] ${
                          s.status === "completed" ? "bg-[#C9F61C]" : "bg-white"
                        }`}
                      >
                        {s.status.toUpperCase()}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-[11px] font-mono text-[#4B5568]">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {new Date(s.created_at).toLocaleDateString()}
                      </span>
                      <span>
                        {s.answered_count}/{s.total_questions} Qs
                        {s.score_pct != null ? ` · ${s.score_pct}%` : ""}
                      </span>
                    </div>

                    {s.answered_count > 0 && (
                      <button
                        type="button"
                        onClick={() => handleViewPastReport(s)}
                        className="w-full py-1.5 bg-white border border-[#0D111E] hover:bg-[#C9F61C] font-pixel text-[9px]"
                      >
                        VIEW REPORT →
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
