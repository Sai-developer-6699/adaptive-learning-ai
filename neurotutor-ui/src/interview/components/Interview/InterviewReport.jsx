import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { BookOpen, CheckCircle2, ChevronDown, ChevronUp, Lightbulb, RotateCcw } from "lucide-react";
import ArcadeNavbar from "../../../components/ArcadeNavbar";
import { useAuth } from "../../../context/AuthContext";
import { interviewAPI } from "../../services/interviewAPI";
import useInterviewStore from "../../stores/interviewStore";

export default function InterviewReport() {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const { sessionId, company, interviewType, resetSession } = useInterviewStore();

  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");
  const [expandedIndex, setExpandedIndex] = useState(0);

  useEffect(() => {
    let active = true;
    const fetchReport = async () => {
      if (!sessionId) {
        setErrorMsg("No interview session ID found.");
        setLoading(false);
        return;
      }
      setLoading(true);
      setErrorMsg("");
      try {
        const res = await interviewAPI.getSessionReport(sessionId);
        if (active) setReport(res.data);
      } catch (err) {
        if (active) {
          setErrorMsg(
            err.response?.data?.error?.message ||
              "Could not load evaluation report for this session."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    fetchReport();
    return () => {
      active = false;
    };
  }, [sessionId]);

  const handleReturnDashboard = () => {
    resetSession();
    navigate("/dashboard");
  };

  const handleNewInterview = () => {
    resetSession();
    navigate("/interview");
  };

  return (
    <div className="min-h-screen bg-[#F2F3FA] text-[#0D111E] font-sans">
      <ArcadeNavbar activeTab="interview" user={user} onLogout={logout} />

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        {loading ? (
          <div className="bg-white border-2 border-[#0D111E] shadow-[6px_6px_0_#0D111E] p-12 text-center space-y-3">
            <div className="w-10 h-10 mx-auto border-4 border-[#162BF5] border-t-[#C9F61C] rounded-full animate-spin" />
            <p className="font-pixel text-xs text-[#0D111E]">
              GENERATING REAL EVALUATION REPORT...
            </p>
          </div>
        ) : errorMsg || !report ? (
          <div className="bg-white border-2 border-[#0D111E] shadow-[6px_6px_0_#0D111E] p-8 text-center space-y-4">
            <h2 className="font-arcade font-bold text-2xl">REPORT UNAVAILABLE</h2>
            <p className="text-sm text-[#4B5568]">{errorMsg || "No evaluation data saved yet."}</p>
            <button
              type="button"
              onClick={handleNewInterview}
              className="px-5 py-2.5 bg-[#162BF5] text-white border-2 border-[#0D111E] shadow-[3px_3px_0_#0D111E] font-pixel text-[10px]"
            >
              BACK TO INTERVIEW LOBBY →
            </button>
          </div>
        ) : (
          <>
            {/* Hero Summary Banner */}
            <div className="bg-white border-2 border-[#0D111E] shadow-[6px_6px_0_#0D111E] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="inline-block bg-[#C9F61C] border border-[#0D111E] px-2.5 py-0.5 font-pixel text-[9px] mb-2">
                  PERFORMANCE SUMMARY · SESSION #{sessionId}
                </div>
                <h1 className="font-arcade font-bold text-3xl uppercase tracking-tight">
                  INTERVIEW REPORT
                </h1>
                <p className="text-xs sm:text-sm text-[#4B5568] mt-1">
                  {company || "General"} ·{" "}
                  {String(interviewType || "technical").replace(/_/g, " ").toUpperCase()}
                </p>
              </div>

              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={handleNewInterview}
                  className="px-4 py-2.5 bg-white border-2 border-[#0D111E] shadow-[3px_3px_0_#0D111E] hover:bg-[#C9F61C] font-pixel text-[9px] flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>NEW INTERVIEW</span>
                </button>
                <button
                  type="button"
                  onClick={handleReturnDashboard}
                  className="px-4 py-2.5 bg-[#162BF5] text-white border-2 border-[#0D111E] shadow-[3px_3px_0_#0D111E] font-pixel text-[9px]"
                >
                  DASHBOARD →
                </button>
              </div>
            </div>

            {/* 3 Score Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <div className="bg-[#162BF5] text-white border-2 border-[#0D111E] shadow-[6px_6px_0_#0D111E] p-5 space-y-1.5">
                <div className="font-pixel text-[9px] text-[#C9F61C] tracking-wider">
                  READINESS INDEX
                </div>
                <div className="font-arcade font-bold text-4xl tabular-nums">
                  {Math.round(report.readiness_index ?? 0)}%
                </div>
                <p className="text-xs text-white/80">Combined technical &amp; delivery score</p>
              </div>

              <div className="bg-white border-2 border-[#0D111E] shadow-[6px_6px_0_#0D111E] p-5 space-y-1.5">
                <div className="font-pixel text-[9px] text-[#4B5568] tracking-wider">
                  TECHNICAL DEPTH
                </div>
                <div className="font-arcade font-bold text-4xl text-[#0D111E] tabular-nums">
                  {Math.round((report.average_semantic_score ?? 0) * 10)}%
                </div>
                <p className="text-xs text-[#4B5568]">
                  Avg score {Number(report.average_semantic_score ?? 0).toFixed(1)} / 10
                </p>
              </div>

              <div className="bg-white border-2 border-[#0D111E] shadow-[6px_6px_0_#0D111E] p-5 space-y-1.5">
                <div className="font-pixel text-[9px] text-[#4B5568] tracking-wider">
                  VOICE &amp; PACING
                </div>
                <div className="font-arcade font-bold text-4xl text-[#0D111E] tabular-nums">
                  {report.average_voice_score != null ? `${Math.round(report.average_voice_score)}%` : "TEXT"}
                </div>
                <p className="text-xs text-[#4B5568]">
                  {report.average_voice_score != null
                    ? "Clarity, pace & filler word control"
                    : "Evaluated via typed responses"}
                </p>
              </div>
            </div>

            {/* Strengths & Weaknesses */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="bg-white border-2 border-[#0D111E] shadow-[6px_6px_0_#0D111E] p-5 space-y-3">
                <div className="flex items-center gap-2 font-pixel text-[10px] text-[#065F46]">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>KEY STRENGTHS</span>
                </div>
                {report.strengths?.length ? (
                  <ul className="space-y-2 text-xs sm:text-sm text-[#0D111E]">
                    {report.strengths.map((s, i) => (
                      <li key={i} className="bg-[#ECFDF5] border border-[#0D111E] p-2.5">
                        {s}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-[#4B5568]">Complete more questions to extract strengths.</p>
                )}
              </div>

              <div className="bg-white border-2 border-[#0D111E] shadow-[6px_6px_0_#0D111E] p-5 space-y-3">
                <div className="flex items-center gap-2 font-pixel text-[10px] text-[#991B1B]">
                  <Lightbulb className="w-4 h-4" />
                  <span>DEVELOPMENT AREAS</span>
                </div>
                {report.weaknesses?.length ? (
                  <ul className="space-y-2 text-xs sm:text-sm text-[#0D111E]">
                    {report.weaknesses.map((w, i) => (
                      <li key={i} className="bg-[#FEF3C7] border border-[#0D111E] p-2.5">
                        {w}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-[#4B5568]">No major gaps flagged in this session.</p>
                )}
              </div>
            </div>

            {/* Weak Concepts -> Direct Link to Learning Room */}
            {report.missing_concepts?.length > 0 && (
              <div className="bg-white border-2 border-[#0D111E] shadow-[6px_6px_0_#0D111E] p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-pixel text-[10px] text-[#162BF5]">
                    CONCEPTS TO STRENGTHEN IN LEARNING ROOM
                  </span>
                  <span className="font-pixel text-[9px] text-[#4B5568]">
                    {report.missing_concepts.length} DETECTED
                  </span>
                </div>
                <div className="flex flex-wrap gap-2.5">
                  {report.missing_concepts.slice(0, 6).map((concept, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => {
                        resetSession();
                        navigate(`/learn?concept=${encodeURIComponent(concept)}`);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#F4F6FD] border-2 border-[#0D111E] hover:bg-[#C9F61C] font-pixel text-[9px]"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>{String(concept).replace(/_/g, " ").toUpperCase()} →</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Question-by-Question Breakdown */}
            <div className="bg-white border-2 border-[#0D111E] shadow-[6px_6px_0_#0D111E] p-5 space-y-3">
              <h2 className="font-arcade font-bold text-xl uppercase pb-2 border-b border-[#D4D8EB]">
                QUESTION-BY-QUESTION BREAKDOWN
              </h2>
              {(report.details || []).map((q, idx) => {
                const isExpanded = expandedIndex === idx;
                return (
                  <div key={idx} className="border-2 border-[#0D111E] bg-[#F4F6FD]">
                    <button
                      type="button"
                      onClick={() => setExpandedIndex(isExpanded ? null : idx)}
                      className="w-full p-4 flex items-center justify-between gap-4 text-left hover:bg-white transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="bg-[#C9F61C] border border-[#0D111E] px-2 py-0.5 font-pixel text-[9px]">
                          Q{idx + 1}
                        </span>
                        <span className="text-xs sm:text-sm font-semibold text-[#0D111E] truncate">
                          {q.question_text}
                        </span>
                      </div>
                      <div className="flex items-center gap-3 flex-shrink-0">
                        <span className="font-pixel text-[10px] text-[#162BF5]">
                          {Number(q.semantic_score ?? 0).toFixed(1)}/10
                        </span>
                        {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                      </div>
                    </button>

                    {isExpanded && (
                      <div className="p-4 border-t-2 border-[#0D111E] bg-white space-y-3 text-xs">
                        <div>
                          <div className="font-pixel text-[9px] text-[#4B5568] mb-1">
                            YOUR TRANSCRIPT
                          </div>
                          <p className="italic text-[#0D111E] bg-[#F4F6FD] border border-[#D4D8EB] p-3">
                            &ldquo;{q.transcript_text || "No response recorded."}&rdquo;
                          </p>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                          <div className="border border-[#0D111E] p-2.5">
                            <div className="font-pixel text-[8px] text-[#4B5568]">PACING</div>
                            <div className="font-bold text-sm mt-0.5">{q.pace_wpm || 0} WPM</div>
                          </div>
                          <div className="border border-[#0D111E] p-2.5">
                            <div className="font-pixel text-[8px] text-[#4B5568]">FILLERS</div>
                            <div className="font-bold text-sm mt-0.5">{q.filler_words_count || 0}</div>
                          </div>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div className="bg-[#ECFDF5] border border-[#0D111E] p-3">
                            <div className="font-pixel text-[8px] text-[#065F46] mb-1">STRENGTHS</div>
                            <p className="text-[#0D111E]">{q.strengths || "—"}</p>
                          </div>
                          <div className="bg-[#FEF3C7] border border-[#0D111E] p-3">
                            <div className="font-pixel text-[8px] text-[#92400E] mb-1">IMPROVEMENTS</div>
                            <p className="text-[#0D111E]">{q.weaknesses || "—"}</p>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}
      </main>
    </div>
  );
}
