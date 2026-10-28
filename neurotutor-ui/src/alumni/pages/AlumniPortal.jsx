import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ExternalLink, FileText } from "lucide-react";
import ArcadeNavbar from "../../components/ArcadeNavbar";
import MonogramAvatar from "../../components/MonogramAvatar";
import { useAuth } from "../../context/AuthContext";
import { alumniAPI, mentorPortalAPI } from "../../services/api";

const ALUMNI_TABS = [
  { id: "chats", label: "MENTEE CHATS" },
  { id: "submit", label: "SUBMIT INTERVIEW QUESTION" },
  { id: "profile", label: "MY PROFILE" },
];

const VALIDATION_PILLS = [
  { id: "needs_metrics", label: "NEEDS IMPACT METRICS" },
  { id: "format_clean", label: "FORMAT CLEAN" },
  { id: "interview_ready", label: "INTERVIEW READY" },
];

const QUICK_TIPS = [
  "Quantify latency/scale in bullet 1",
  "Explain DB indexing trade-offs",
];

export default function AlumniPortal() {
  const { user, logout } = useAuth();
  const [activeTab, setActiveTab] = useState("chats");
  const [banner, setBanner] = useState(null);

  // Dashboard data
  const [mentor, setMentor] = useState(null);
  const [stats, setStats] = useState({ active_mentees: 0, max_active_mentees: 4, unread_count: 0, past_count: 0 });
  const [activeChats, setActiveChats] = useState([]);
  const [pastChats, setPastChats] = useState([]);
  const [chatFilter, setChatFilter] = useState("active"); // active | past
  const [selectedConnId, setSelectedConnId] = useState(null);

  // Selected chat messages
  const [messages, setMessages] = useState([]);
  const [chatLoading, setChatLoading] = useState(false);
  const [messageText, setMessageText] = useState("");
  const [sending, setSending] = useState(false);
  const messagesEndRef = useRef(null);

  // Submit Interview Question tab
  const [submissions, setSubmissions] = useState([]);
  const [subForm, setSubForm] = useState({
    company: "",
    round_type: "System Design",
    question_text: "",
    answer_notes: "",
    difficulty: "medium",
  });
  const [submittingQ, setSubmittingQ] = useState(false);

  // Profile tab
  const [profileForm, setProfileForm] = useState({
    role: "",
    company: "",
    max_active_mentees: 4,
    focus_bio: "",
  });
  const [savingProfile, setSavingProfile] = useState(false);

  const loadDashboard = useCallback(async () => {
    try {
      const res = await mentorPortalAPI.getDashboard();
      const d = res.data || {};
      setMentor(d.mentor || null);
      setStats(d.stats || { active_mentees: 0, max_active_mentees: 4, unread_count: 0, past_count: 0 });
      const active = d.active_chats || [];
      const past = d.past_chats || [];
      setActiveChats(active);
      setPastChats(past);

      if (d.mentor) {
        setProfileForm({
          role: d.mentor.role || "",
          company: d.mentor.company || "",
          max_active_mentees: d.mentor.max_active_mentees || 4,
          focus_bio: d.mentor.focus_bio || "",
        });
        setSubForm((prev) => ({
          ...prev,
          company: prev.company || d.mentor.company || "",
        }));
      }

      setSelectedConnId((prev) => {
        if (prev && (active.some((c) => c.id === prev) || past.some((c) => c.id === prev))) {
          return prev;
        }
        return active[0]?.id || past[0]?.id || null;
      });
    } catch (err) {
      setBanner({
        type: "error",
        text: err.response?.data?.error || "Unable to load Alumni Mentor Portal.",
      });
    }
  }, []);

  const loadSubmissions = useCallback(async () => {
    try {
      const res = await mentorPortalAPI.getSubmissions();
      setSubmissions(res.data?.submissions || []);
    } catch (err) {
      console.error("Failed to load submissions:", err);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
    loadSubmissions();
  }, [loadDashboard, loadSubmissions]);

  const displayedList = useMemo(
    () => (chatFilter === "active" ? activeChats : pastChats),
    [chatFilter, activeChats, pastChats]
  );

  const selectedConn = useMemo(
    () =>
      activeChats.find((c) => c.id === selectedConnId) ||
      pastChats.find((c) => c.id === selectedConnId) ||
      null,
    [activeChats, pastChats, selectedConnId]
  );

  const loadMessages = useCallback(async (connId) => {
    if (!connId) {
      setMessages([]);
      return;
    }
    setChatLoading(true);
    try {
      const res = await alumniAPI.getMessages(connId);
      setMessages(res.data?.messages || []);
    } catch (err) {
      console.error("Failed loading mentor messages:", err);
    } finally {
      setChatLoading(false);
    }
  }, []);

  useEffect(() => {
    if (selectedConnId) loadMessages(selectedConnId);
  }, [selectedConnId, loadMessages]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleToggleAccepting = async () => {
    if (!mentor) return;
    try {
      const res = await mentorPortalAPI.updateProfile({ is_active: !mentor.is_active });
      if (res.data?.mentor) setMentor(res.data.mentor);
      await loadDashboard();
    } catch {
      setBanner({ type: "error", text: "Could not update availability." });
    }
  };

  const handleOpenResume = async (conn) => {
    if (!conn) return;
    try {
      const res = await mentorPortalAPI.fetchResumeBlob(conn.id);
      const blob = new Blob([res.data], { type: res.headers["content-type"] || "application/pdf" });
      const url = window.URL.createObjectURL(blob);
      window.open(url, "_blank", "noopener,noreferrer");
      await loadDashboard();
    } catch (err) {
      setBanner({
        type: "error",
        text: err.response?.data?.error || "Student has not uploaded a resume yet.",
      });
    }
  };

  const handleValidationTag = async (statusVal) => {
    if (!selectedConn) return;
    const nextVal = selectedConn.validation_status === statusVal ? "" : statusVal;
    try {
      await mentorPortalAPI.setValidationStatus(selectedConn.id, nextVal);
      await loadDashboard();
    } catch {
      setBanner({ type: "error", text: "Could not update validation status." });
    }
  };

  const handleSendReply = async (e) => {
    e.preventDefault();
    if (!messageText.trim() || !selectedConn || sending || selectedConn.status !== "approved") return;

    const text = messageText.trim();
    setMessageText("");
    setSending(true);
    try {
      const res = await mentorPortalAPI.sendMentorReply(selectedConn.id, text);
      const added = res.data?.messages || [];
      setMessages((prev) => [...prev, ...added]);
    } catch (err) {
      setMessageText(text);
      setBanner({ type: "error", text: err.response?.data?.error || "Failed to send message." });
    } finally {
      setSending(false);
    }
  };

  const handleDisconnect = async () => {
    if (!selectedConn) return;
    try {
      const res = await alumniAPI.disconnect(selectedConn.id, "alumni");
      setBanner({ type: "info", text: res.data?.message || "Disconnected from mentee chat." });
      await loadDashboard();
    } catch (err) {
      setBanner({ type: "error", text: err.response?.data?.error || "Failed to disconnect." });
    }
  };

  const handleSubmitQuestion = async (e) => {
    e.preventDefault();
    setSubmittingQ(true);
    try {
      await mentorPortalAPI.createSubmission(subForm);
      setBanner({ type: "info", text: "Submitted for teacher review!" });
      setSubForm((prev) => ({
        ...prev,
        question_text: "",
        answer_notes: "",
      }));
      await loadSubmissions();
    } catch (err) {
      setBanner({ type: "error", text: err.response?.data?.error || "Could not submit question." });
    } finally {
      setSubmittingQ(false);
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await mentorPortalAPI.updateProfile({
        ...profileForm,
        max_active_mentees: Number(profileForm.max_active_mentees) || 4,
      });
      setBanner({ type: "info", text: "Mentor profile saved!" });
      await loadDashboard();
    } catch (err) {
      setBanner({ type: "error", text: err.response?.data?.error || "Failed saving profile." });
    } finally {
      setSavingProfile(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F2F3FA] text-[#0D111E] font-sans">
      <ArcadeNavbar
        activeTab={activeTab}
        user={user}
        onLogout={logout}
        customNavItems={ALUMNI_TABS}
        onTabSelect={(tabId) => setActiveTab(tabId)}
        hideXpBadge
        hideUserChip
        rightBadge={
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleToggleAccepting}
              className={`px-3 py-1.5 border-2 border-[#0D111E] shadow-[2px_2px_0_#0D111E] font-pixel text-[9px] flex items-center gap-2 ${
                mentor?.is_active !== false ? "bg-[#C9F61C] text-[#0D111E]" : "bg-white text-[#4B5568]"
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  mentor?.is_active !== false ? "bg-[#162BF5]" : "bg-[#64748B]"
                }`}
              />
              <span>{mentor?.is_active !== false ? "ACCEPTING STUDENTS" : "PAUSED"}</span>
            </button>
            <MonogramAvatar
              name={mentor?.name || user?.name || "Mentor"}
              className="w-8 h-8 text-[9px] bg-white text-[#0D111E]"
            />
          </div>
        }
      />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-7 space-y-6">
        {banner && (
          <div
            className={`px-4 py-3 border-2 border-[#0D111E] shadow-[4px_4px_0_#0D111E] flex items-center justify-between text-xs font-semibold ${
              banner.type === "error" ? "bg-[#FEE2E2] text-[#991B1B]" : "bg-[#C9F61C] text-[#0D111E]"
            }`}
          >
            <span>{banner.text}</span>
            <button type="button" onClick={() => setBanner(null)} className="ml-4 font-pixel text-[10px]">
              ✕
            </button>
          </div>
        )}

        {/* ════════ TAB 1: MENTEE CHATS ════════ */}
        {activeTab === "chats" && (
          <div className="space-y-6">
            {/* Cobalt Mentor Hero Banner */}
            <div className="bg-[#162BF5] text-white border-2 border-[#0D111E] shadow-[6px_6px_0_#0D111E] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <MonogramAvatar
                  name={mentor?.name || user?.name || "Mentor"}
                  className="w-12 h-12 text-xs bg-white text-[#0D111E]"
                />
                <div>
                  <h1 className="font-arcade font-bold text-xl sm:text-2xl tracking-tight uppercase">
                    {(mentor?.name || user?.name || "ALUMNI MENTOR").toUpperCase()} ·{" "}
                    {(mentor?.role || "SENIOR SWE").toUpperCase()} @{" "}
                    {(mentor?.company || "PARTNER").toUpperCase()}
                  </h1>
                  <p className="text-xs sm:text-sm text-white/90 mt-0.5">
                    {mentor?.focus_bio ||
                      "Helping students validate resumes and crack technical interviews."}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3 flex-shrink-0">
                <span className="bg-white text-[#0D111E] border-2 border-[#0D111E] px-3 py-1.5 font-pixel text-[10px]">
                  {stats.active_mentees} / {stats.max_active_mentees} MENTEES
                </span>
                <span className="bg-[#C9F61C] text-[#0D111E] border-2 border-[#0D111E] px-3 py-1.5 font-pixel text-[10px]">
                  {stats.unread_count} UNREAD
                </span>
              </div>
            </div>

            {/* 2-Column Workspace */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left: Connected Students Sidebar */}
              <div className="lg:col-span-5 bg-white border-2 border-[#0D111E] shadow-[6px_6px_0_#0D111E] p-4 space-y-4">
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setChatFilter("active");
                      if (activeChats[0]) setSelectedConnId(activeChats[0].id);
                    }}
                    className={`py-2 border-2 border-[#0D111E] font-pixel text-[9px] ${
                      chatFilter === "active" ? "bg-[#C9F61C] text-[#0D111E]" : "bg-white text-[#4B5568]"
                    }`}
                  >
                    ACTIVE CHATS ({activeChats.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setChatFilter("past");
                      if (pastChats[0]) setSelectedConnId(pastChats[0].id);
                    }}
                    className={`py-2 border-2 border-[#0D111E] font-pixel text-[9px] ${
                      chatFilter === "past" ? "bg-[#C9F61C] text-[#0D111E]" : "bg-white text-[#4B5568]"
                    }`}
                  >
                    PAST ({pastChats.length})
                  </button>
                </div>

                {displayedList.length === 0 ? (
                  <div className="text-center text-xs text-[#4B5568] py-8">
                    {chatFilter === "active"
                      ? "No teacher-approved mentee chats yet."
                      : "No past disconnected chats."}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {displayedList.map((c) => {
                      const isSelected = selectedConn?.id === c.id;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => setSelectedConnId(c.id)}
                          className={`w-full text-left p-4 border-2 border-[#0D111E] transition-colors ${
                            isSelected ? "bg-[#C9F61C]" : "bg-[#F4F6FD] hover:bg-white"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 mb-1.5">
                            <span className="font-semibold text-sm text-[#0D111E]">
                              {c.student_name}
                            </span>
                            <div className="flex items-center gap-1.5">
                              {c.resume_updated && c.attached_resume && (
                                <span className="bg-[#162BF5] text-white border border-[#0D111E] px-2 py-0.5 font-pixel text-[8px]">
                                  RESUME UPDATED
                                </span>
                              )}
                              {c.unread_count > 0 && (
                                <span className="bg-white text-[#0D111E] border border-[#0D111E] px-2 py-0.5 font-pixel text-[8px]">
                                  {c.unread_count} NEW
                                </span>
                              )}
                            </div>
                          </div>
                          <p className="text-xs text-[#0D111E]/80 line-clamp-2">
                            &ldquo;{c.note || "Requesting interview tips & resume validation."}&rdquo;
                          </p>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Right: Direct Resume + Chat Panel */}
              <div className="lg:col-span-7 space-y-5">
                {!selectedConn ? (
                  <div className="bg-white border-2 border-[#0D111E] shadow-[6px_6px_0_#0D111E] p-10 text-center text-sm text-[#4B5568]">
                    Select a connected student on the left to inspect their latest resume directly and chat.
                  </div>
                ) : (
                  <>
                    {/* Direct Student Resume Card */}
                    <div className="bg-white border-2 border-[#0D111E] shadow-[6px_6px_0_#0D111E] p-5 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 bg-[#162BF5] text-white border-2 border-[#0D111E] flex items-center justify-center">
                            <FileText className="w-5 h-5" />
                          </div>
                          <div>
                            <div className="font-semibold text-sm sm:text-base text-[#0D111E]">
                              {selectedConn.attached_resume?.original_filename || "No resume uploaded yet"}
                            </div>
                            <div className="font-pixel text-[9px] text-[#4B5568] tracking-wider mt-0.5">
                              DIRECT STUDENT RESUME
                              {selectedConn.resume_updated_ago
                                ? ` · UPDATED ${selectedConn.resume_updated_ago.toUpperCase()}`
                                : ""}
                            </div>
                          </div>
                        </div>

                        {selectedConn.attached_resume && selectedConn.status === "approved" && (
                          <button
                            type="button"
                            onClick={() => handleOpenResume(selectedConn)}
                            className="px-4 py-2 bg-[#162BF5] text-white border-2 border-[#0D111E] shadow-[3px_3px_0_#0D111E] font-pixel text-[9px] flex items-center gap-1.5"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span>OPEN / DOWNLOAD</span>
                          </button>
                        )}
                      </div>

                      <div className="border-t border-[#D4D8EB] pt-3 flex flex-wrap items-center gap-2">
                        <span className="font-pixel text-[9px] text-[#4B5568] mr-1">
                          VALIDATION STATUS:
                        </span>
                        {VALIDATION_PILLS.map((pill) => {
                          const active = selectedConn.validation_status === pill.id;
                          return (
                            <button
                              key={pill.id}
                              type="button"
                              disabled={selectedConn.status !== "approved"}
                              onClick={() => handleValidationTag(pill.id)}
                              className={`px-2.5 py-1 border-2 border-[#0D111E] font-pixel text-[9px] ${
                                active ? "bg-[#C9F61C] text-[#0D111E]" : "bg-white text-[#0D111E] hover:bg-[#F2F3FA]"
                              }`}
                            >
                              {pill.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Direct Chat Card */}
                    <div className="bg-white border-2 border-[#0D111E] shadow-[6px_6px_0_#0D111E] flex flex-col">
                      <div className="bg-[#C9F61C] border-b-2 border-[#0D111E] px-5 py-3.5 flex items-center justify-between gap-3">
                        <div>
                          <h3 className="font-semibold text-base text-[#0D111E]">
                            {selectedConn.student_name}
                          </h3>
                          <p className="font-pixel text-[9px] text-[#0D111E]/85 tracking-wider">
                            {selectedConn.status === "approved"
                              ? `APPROVED BY ${(selectedConn.approved_by_name || "PROF. SHARMA").toUpperCase()}`
                              : `CLOSED (${selectedConn.status.toUpperCase()})`}
                          </p>
                        </div>

                        {selectedConn.status === "approved" && (
                          <button
                            type="button"
                            onClick={handleDisconnect}
                            className="px-3 py-1.5 bg-[#B91C1C] text-white border-2 border-[#0D111E] font-pixel text-[9px] hover:bg-[#991B1B]"
                          >
                            DISCONNECT
                          </button>
                        )}
                      </div>

                      {/* Messages */}
                      <div className="bg-[#F4F6FD] p-4 space-y-3 min-h-[250px] max-h-[340px] overflow-y-auto">
                        {chatLoading ? (
                          <div className="text-center text-xs text-[#4B5568] py-10 font-pixel">
                            LOADING CHAT...
                          </div>
                        ) : messages.length === 0 ? (
                          <div className="text-center text-xs text-[#4B5568] py-10">
                            No messages yet. Send interview tips or resume validation notes below!
                          </div>
                        ) : (
                          messages.map((m) => {
                            const isAlumni = m.sender_role === "alumni";
                            return (
                              <div
                                key={m.id}
                                className={`flex ${isAlumni ? "justify-end" : "justify-start"}`}
                              >
                                <div
                                  className={`max-w-[82%] p-3.5 border-2 border-[#0D111E] shadow-[3px_3px_0_#0D111E] text-xs sm:text-sm leading-relaxed ${
                                    isAlumni ? "bg-[#162BF5] text-white" : "bg-white text-[#0D111E]"
                                  }`}
                                >
                                  {m.body}
                                </div>
                              </div>
                            );
                          })
                        )}
                        <div ref={messagesEndRef} />
                      </div>

                      {/* Quick Tip Chips + Composer */}
                      {selectedConn.status === "approved" && (
                        <div className="bg-white border-t-2 border-[#0D111E] p-3 space-y-2.5">
                          <div className="flex flex-wrap gap-2">
                            {QUICK_TIPS.map((tip) => (
                              <button
                                key={tip}
                                type="button"
                                onClick={() =>
                                  setMessageText((prev) => (prev ? `${prev} ${tip}` : tip))
                                }
                                className="px-2.5 py-1 bg-[#F4F6FD] border border-[#0D111E] font-mono text-[11px] text-[#0D111E] hover:bg-[#C9F61C]"
                              >
                                + {tip}
                              </button>
                            ))}
                          </div>
                          <form onSubmit={handleSendReply} className="flex items-center gap-2.5">
                            <input
                              type="text"
                              value={messageText}
                              onChange={(e) => setMessageText(e.target.value)}
                              placeholder="Send interview tip or resume feedback..."
                              className="flex-1 px-3 py-2 border-2 border-[#0D111E] bg-[#F4F6FD] text-xs sm:text-sm focus:outline-none focus:bg-white"
                            />
                            <button
                              type="submit"
                              disabled={sending || !messageText.trim()}
                              className="px-5 py-2 bg-[#162BF5] text-white border-2 border-[#0D111E] shadow-[2px_2px_0_#0D111E] font-pixel text-[10px] disabled:opacity-50"
                            >
                              {sending ? "..." : "SEND"}
                            </button>
                          </form>
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ════════ TAB 2: SUBMIT INTERVIEW QUESTION ════════ */}
        {activeTab === "submit" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <form
              onSubmit={handleSubmitQuestion}
              className="lg:col-span-7 bg-white border-2 border-[#0D111E] shadow-[6px_6px_0_#0D111E] p-6 space-y-4"
            >
              <div className="border-b border-[#D4D8EB] pb-3">
                <h2 className="font-arcade font-bold text-xl tracking-tight">
                  SUBMIT REAL INTERVIEW QUESTION
                </h2>
                <p className="text-xs text-[#4B5568] mt-1">
                  Contribute previously asked questions to strengthen the Learning Room and AI Mock Interview packs.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-pixel text-[9px] text-[#4B5568] mb-1.5">COMPANY</label>
                  <input
                    required
                    type="text"
                    value={subForm.company}
                    onChange={(e) => setSubForm({ ...subForm, company: e.target.value })}
                    placeholder="Stripe"
                    className="w-full px-3 py-2 border-2 border-[#0D111E] text-xs"
                  />
                </div>
                <div>
                  <label className="block font-pixel text-[9px] text-[#4B5568] mb-1.5">ROUND</label>
                  <select
                    value={subForm.round_type}
                    onChange={(e) => setSubForm({ ...subForm, round_type: e.target.value })}
                    className="w-full px-3 py-2 border-2 border-[#0D111E] text-xs bg-white"
                  >
                    <option value="System Design">System Design</option>
                    <option value="Coding / DSA">Coding / DSA</option>
                    <option value="Technical">Technical</option>
                    <option value="Behavioral / HR">Behavioral / HR</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-pixel text-[9px] text-[#4B5568] mb-1.5">
                  QUESTION PROMPT
                </label>
                <textarea
                  required
                  rows={4}
                  value={subForm.question_text}
                  onChange={(e) => setSubForm({ ...subForm, question_text: e.target.value })}
                  placeholder="Exact or paraphrased interview question..."
                  className="w-full p-3 border-2 border-[#0D111E] text-xs"
                />
              </div>

              <div>
                <label className="block font-pixel text-[9px] text-[#4B5568] mb-1.5">
                  WHAT MAKES A STRONG ANSWER / KEY RUBRIC POINTS
                </label>
                <textarea
                  rows={3}
                  value={subForm.answer_notes}
                  onChange={(e) => setSubForm({ ...subForm, answer_notes: e.target.value })}
                  placeholder="Mention idempotency keys, dead-letter queues, and backoff jitter..."
                  className="w-full p-3 border-2 border-[#0D111E] text-xs"
                />
              </div>

              <button
                type="submit"
                disabled={submittingQ}
                className="w-full py-3 bg-[#162BF5] text-white border-2 border-[#0D111E] shadow-[4px_4px_0_#0D111E] font-pixel text-[10px] disabled:opacity-50"
              >
                {submittingQ ? "SUBMITTING..." : "SUBMIT FOR TEACHER REVIEW"}
              </button>
            </form>

            <div className="lg:col-span-5 bg-white border-2 border-[#0D111E] shadow-[6px_6px_0_#0D111E] p-6 space-y-4">
              <h2 className="font-arcade font-bold text-xl tracking-tight border-b border-[#D4D8EB] pb-3">
                YOUR SUBMITTED QUESTIONS
              </h2>
              {submissions.length === 0 ? (
                <div className="text-center text-xs text-[#4B5568] py-8">
                  You haven&apos;t submitted any interview questions yet.
                </div>
              ) : (
                <div className="space-y-3">
                  {submissions.map((s) => {
                    const published = s.status === "published_pack" || s.status === "published_bank";
                    return (
                      <div key={s.id} className="bg-[#F4F6FD] border-2 border-[#0D111E] p-3.5 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-pixel text-[9px] text-[#162BF5] uppercase">
                            {s.company} · {s.round_type}
                          </span>
                          <span
                            className={`px-2 py-0.5 border border-[#0D111E] font-pixel text-[8px] ${
                              published
                                ? "bg-[#C9F61C] text-[#0D111E]"
                                : "bg-white text-[#0D111E]"
                            }`}
                          >
                            {published
                              ? "PUBLISHED"
                              : s.status === "dismissed"
                                ? "DISMISSED"
                                : "PENDING TEACHER"}
                          </span>
                        </div>
                        <p className="text-xs text-[#0D111E]">&ldquo;{s.question_text}&rdquo;</p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ════════ TAB 3: MY PROFILE ════════ */}
        {activeTab === "profile" && (
          <div className="max-w-xl">
            <form
              onSubmit={handleSaveProfile}
              className="bg-white border-2 border-[#0D111E] shadow-[6px_6px_0_#0D111E] p-6 space-y-4"
            >
              <h2 className="font-arcade font-bold text-xl tracking-tight">
                MENTOR PROFILE SETTINGS
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-pixel text-[9px] text-[#4B5568] mb-1.5">ROLE</label>
                  <input
                    type="text"
                    value={profileForm.role}
                    onChange={(e) => setProfileForm({ ...profileForm, role: e.target.value })}
                    className="w-full px-3 py-2 border-2 border-[#0D111E] text-xs"
                  />
                </div>
                <div>
                  <label className="block font-pixel text-[9px] text-[#4B5568] mb-1.5">COMPANY</label>
                  <input
                    type="text"
                    value={profileForm.company}
                    onChange={(e) => setProfileForm({ ...profileForm, company: e.target.value })}
                    className="w-full px-3 py-2 border-2 border-[#0D111E] text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block font-pixel text-[9px] text-[#4B5568] mb-1.5">
                  MAX CONCURRENT MENTEES
                </label>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={profileForm.max_active_mentees}
                  onChange={(e) =>
                    setProfileForm({ ...profileForm, max_active_mentees: e.target.value })
                  }
                  className="w-28 px-3 py-2 border-2 border-[#0D111E] text-xs"
                />
              </div>

              <div>
                <label className="block font-pixel text-[9px] text-[#4B5568] mb-1.5">FOCUS BIO</label>
                <textarea
                  rows={3}
                  value={profileForm.focus_bio}
                  onChange={(e) => setProfileForm({ ...profileForm, focus_bio: e.target.value })}
                  className="w-full p-2.5 border-2 border-[#0D111E] text-xs"
                />
              </div>

              <button
                type="submit"
                disabled={savingProfile}
                className="px-6 py-2.5 bg-[#162BF5] text-white border-2 border-[#0D111E] shadow-[3px_3px_0_#0D111E] font-pixel text-[10px]"
              >
                {savingProfile ? "SAVING..." : "SAVE PROFILE"}
              </button>
            </form>
          </div>
        )}
      </main>
    </div>
  );
}
