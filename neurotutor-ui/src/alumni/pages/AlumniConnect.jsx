import React, { useEffect, useMemo, useRef, useState, useCallback } from "react";
import { Search, Upload, MessageSquare, ShieldCheck, Check, X, FileText, ExternalLink } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { alumniAPI, questionAPI } from "../../services/api";
import ArcadeNavbar from "../../components/ArcadeNavbar";
import MonogramAvatar from "../../components/MonogramAvatar";

const API_ORIGIN = (
  import.meta.env.VITE_API_URL || "http://127.0.0.1:8000/api"
).replace(/\/api\/?$/, "");

const resolveMediaUrl = (url) => {
  if (!url) return "";
  if (url.startsWith("http")) return url;
  return `${API_ORIGIN}${url}`;
};

const AlumniConnect = () => {
  const { user, logout } = useAuth();
  const [userStats, setUserStats] = useState(null);

  const [mentors, setMentors] = useState([]);
  const [counts, setCounts] = useState({ all: 0, active_chat: 0, pending_teacher: 0, past_chat: 0 });
  const [resume, setResume] = useState(null);
  const [facultyModerator, setFacultyModerator] = useState("Prof. Sharma");

  const [activeTab, setActiveTab] = useState("all"); // all | active | pending | past
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState(null); // { type: 'info'|'error', text }

  // Resume upload state
  const fileInputRef = useRef(null);
  const [uploadingResume, setUploadingResume] = useState(false);

  // Active Chat state
  const [activeChatMentorId, setActiveChatMentorId] = useState(null);
  const [chatMessages, setChatMessages] = useState([]);
  const [chatResume, setChatResume] = useState(null);
  const [chatLoading, setChatLoading] = useState(false);
  const [messageText, setMessageText] = useState("");
  const [sendingMsg, setSendingMsg] = useState(false);
  const messagesEndRef = useRef(null);

  // Faculty approval queue (visible when user.is_staff)
  const [showFacultyModal, setShowFacultyModal] = useState(false);
  const [teacherRequests, setTeacherRequests] = useState([]);
  const [loadingTeacher, setLoadingTeacher] = useState(false);

  const loadDirectory = useCallback(async () => {
    try {
      const [dirRes, statsRes] = await Promise.allSettled([
        alumniAPI.getDirectory(),
        questionAPI.getUserStats(),
      ]);
      if (statsRes.status === "fulfilled" && statsRes.value?.data) {
        setUserStats(statsRes.value.data);
      }
      if (dirRes.status === "fulfilled" && dirRes.value?.data) {
        const data = dirRes.value.data;
        const list = data.mentors || [];
        setMentors(list);
        setCounts(data.counts || { all: list.length, active_chat: 0, pending_teacher: 0, past_chat: 0 });
        setResume(data.resume || null);
        if (data.faculty_moderator) setFacultyModerator(data.faculty_moderator);

        // Auto-select first approved mentor if none selected, or keep selected history/approved chat
        setActiveChatMentorId((prev) => {
          const keepSelected = list.find(
            (m) =>
              m.id === prev &&
              (m.connection_status === "approved" ||
                m.raw_status === "disconnected" ||
                m.raw_status === "rejected")
          );
          if (keepSelected) return prev;
          const firstApproved = list.find((m) => m.connection_status === "approved");
          return firstApproved ? firstApproved.id : null;
        });
      }
    } catch (err) {
      console.error("Failed to load Alumni Hub directory:", err);
      setBanner({ type: "error", text: "Unable to load Alumni Hub right now." });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDirectory();
  }, [loadDirectory]);

  const activeChatMentor = useMemo(
    () =>
      mentors.find(
        (m) =>
          m.id === activeChatMentorId &&
          (m.connection_status === "approved" ||
            ((m.raw_status === "disconnected" || m.raw_status === "rejected") &&
              Boolean(m.connection?.id)))
      ) || null,
    [mentors, activeChatMentorId]
  );

  const loadMessages = useCallback(async (connectionId) => {
    if (!connectionId) {
      setChatMessages([]);
      setChatResume(null);
      return;
    }
    setChatLoading(true);
    try {
      const res = await alumniAPI.getMessages(connectionId);
      setChatMessages(res.data?.messages || []);
      setChatResume(res.data?.attached_resume || null);
    } catch (err) {
      console.error("Failed to load messages:", err);
    } finally {
      setChatLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeChatMentor?.connection?.id) {
      loadMessages(activeChatMentor.connection.id);
    } else {
      setChatMessages([]);
      setChatResume(null);
    }
  }, [activeChatMentor?.connection?.id, loadMessages]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chatMessages.length]);

  const filteredMentors = useMemo(() => {
    let list = mentors;
    if (activeTab === "active") {
      list = list.filter((m) => m.connection_status === "approved");
    } else if (activeTab === "pending") {
      list = list.filter((m) => m.connection_status === "pending_teacher");
    } else if (activeTab === "past") {
      list = list.filter(
        (m) => (m.raw_status === "disconnected" || m.raw_status === "rejected") && Boolean(m.connection?.id)
      );
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(
        (m) =>
          m.name.toLowerCase().includes(q) ||
          m.role.toLowerCase().includes(q) ||
          m.company.toLowerCase().includes(q) ||
          m.focus_bio.toLowerCase().includes(q) ||
          (m.skills || []).some((s) => s.toLowerCase().includes(q))
      );
    }
    return list;
  }, [mentors, activeTab, searchQuery]);

  // ── Actions ───────────────────────────────────────────────────────────────
  const handleResumeChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingResume(true);
    setBanner(null);
    try {
      const res = await alumniAPI.uploadResume(file);
      const uploadedResume = res.data?.resume;
      setResume(uploadedResume);
      setChatResume(uploadedResume);
      setBanner({
        type: "info",
        text: "Resume updated. Connected alumni can view your latest file directly.",
      });
      await loadDirectory();
    } catch (err) {
      setBanner({
        type: "error",
        text: err.response?.data?.error || "Failed to upload resume.",
      });
    } finally {
      setUploadingResume(false);
      e.target.value = "";
    }
  };

  const handleConnect = async (mentorId) => {
    setBanner(null);
    try {
      const res = await alumniAPI.connect(mentorId);
      setBanner({
        type: "info",
        text: res.data?.message || `Connection request sent to ${facultyModerator} for approval.`,
      });
      await loadDirectory();
    } catch (err) {
      setBanner({
        type: "error",
        text: err.response?.data?.error || "Could not send connection request.",
      });
    }
  };

  const handleCancelRequest = async (connectionId) => {
    setBanner(null);
    try {
      await alumniAPI.cancelRequest(connectionId);
      setBanner({ type: "info", text: "Connection request cancelled." });
      await loadDirectory();
    } catch (err) {
      setBanner({
        type: "error",
        text: err.response?.data?.error || "Could not cancel request.",
      });
    }
  };

  const handleDisconnect = async (connectionId, by = "student") => {
    setBanner(null);
    try {
      const res = await alumniAPI.disconnect(connectionId, by);
      setBanner({
        type: "info",
        text: res.data?.message || "Disconnected. Chat is now closed.",
      });
      await loadDirectory();
    } catch (err) {
      setBanner({
        type: "error",
        text: err.response?.data?.error || "Could not disconnect.",
      });
    }
  };

  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!messageText.trim() || !activeChatMentor?.connection?.id || sendingMsg) return;

    const text = messageText.trim();
    setMessageText("");
    setSendingMsg(true);
    try {
      const res = await alumniAPI.sendMessage(activeChatMentor.connection.id, text);
      const added = res.data?.messages || [];
      setChatMessages((prev) => [...prev, ...added]);
      if (res.data?.attached_resume) {
        setChatResume(res.data.attached_resume);
      }
    } catch (err) {
      setMessageText(text);
      setBanner({
        type: "error",
        text: err.response?.data?.error || "Failed to send message.",
      });
    } finally {
      setSendingMsg(false);
    }
  };

  // ── Faculty Queue (for staff/teacher accounts) ────────────────────────────
  const openFacultyQueue = async () => {
    setShowFacultyModal(true);
    setLoadingTeacher(true);
    try {
      const res = await alumniAPI.getTeacherRequests();
      setTeacherRequests(res.data?.requests || []);
    } catch (err) {
      setBanner({
        type: "error",
        text: err.response?.data?.detail || "Faculty permission required.",
      });
    } finally {
      setLoadingTeacher(false);
    }
  };

  const handleTeacherDecision = async (connId, approve) => {
    try {
      if (approve) {
        await alumniAPI.approveRequest(connId);
      } else {
        await alumniAPI.rejectRequest(connId);
      }
      const res = await alumniAPI.getTeacherRequests();
      setTeacherRequests(res.data?.requests || []);
      await loadDirectory();
    } catch (err) {
      setBanner({
        type: "error",
        text: err.response?.data?.error || "Action failed.",
      });
    }
  };

  const effectiveResume = chatResume || resume;

  return (
    <div className="min-h-screen bg-[#F2F3FA] text-[#0D111E] font-sans">
      <ArcadeNavbar
        activeTab="alumni"
        user={user}
        xp={userStats?.xp ?? 0}
        onLogout={logout}
      />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-7 space-y-6">
        {/* Feedback Banner */}
        {banner && (
          <div
            className={`px-4 py-3 border-2 border-[#0D111E] shadow-[4px_4px_0_#0D111E] flex items-center justify-between text-xs font-semibold ${
              banner.type === "error" ? "bg-[#FEE2E2] text-[#991B1B]" : "bg-[#C9F61C] text-[#0D111E]"
            }`}
          >
            <span>{banner.text}</span>
            <button
              type="button"
              onClick={() => setBanner(null)}
              className="ml-4 font-pixel text-[10px]"
            >
              ✕
            </button>
          </div>
        )}

        {/* ── Top Strip: Header Card + Resume Validation Card ── */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Left Hero Card */}
          <div className="lg:col-span-8 bg-white border-2 border-[#0D111E] shadow-[6px_6px_0_#0D111E] p-6 flex flex-col justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-3 mb-3">
                <span className="bg-[#162BF5] text-white font-pixel text-[9px] px-2.5 py-1 tracking-wider border border-[#0D111E]">
                  STAGE 03 · CONNECT
                </span>
                <span className="font-pixel text-[9px] text-[#4B5568] tracking-wider uppercase">
                  TEACHER-APPROVED MENTORSHIP
                </span>
              </div>

              <h1 className="font-arcade font-bold text-2xl sm:text-3xl uppercase text-[#0D111E] tracking-tight mb-2">
                ALUMNI TIPS &amp; RESUME VALIDATION
              </h1>
              <p className="text-xs sm:text-sm text-[#4B5568] max-w-2xl leading-relaxed mb-5">
                Request a connection for interview tips or resume validation. Your
                faculty mentor approves the request, unlocking a direct chat
                where either of you can disconnect anytime.
              </p>
            </div>

            {/* Filter Tabs */}
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => setActiveTab("all")}
                className={`px-3.5 py-2 border-2 border-[#0D111E] font-pixel text-[10px] tracking-wider transition-all ${
                  activeTab === "all"
                    ? "bg-[#C9F61C] text-[#0D111E] shadow-[2px_2px_0_#0D111E]"
                    : "bg-white text-[#0D111E] hover:bg-[#F2F3FA]"
                }`}
              >
                ALL ALUMNI ({counts.all})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("active")}
                className={`px-3.5 py-2 border-2 border-[#0D111E] font-pixel text-[10px] tracking-wider transition-all ${
                  activeTab === "active"
                    ? "bg-[#C9F61C] text-[#0D111E] shadow-[2px_2px_0_#0D111E]"
                    : "bg-white text-[#0D111E] hover:bg-[#F2F3FA]"
                }`}
              >
                ACTIVE CHAT ({counts.active_chat})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("pending")}
                className={`px-3.5 py-2 border-2 border-[#0D111E] font-pixel text-[10px] tracking-wider transition-all ${
                  activeTab === "pending"
                    ? "bg-[#C9F61C] text-[#0D111E] shadow-[2px_2px_0_#0D111E]"
                    : "bg-white text-[#0D111E] hover:bg-[#F2F3FA]"
                }`}
              >
                PENDING TEACHER ({counts.pending_teacher})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("past")}
                className={`px-3.5 py-2 border-2 border-[#0D111E] font-pixel text-[10px] tracking-wider transition-all ${
                  activeTab === "past"
                    ? "bg-[#C9F61C] text-[#0D111E] shadow-[2px_2px_0_#0D111E]"
                    : "bg-white text-[#0D111E] hover:bg-[#F2F3FA]"
                }`}
              >
                PAST CHATS ({counts.past_chat || 0})
              </button>
            </div>
          </div>

          {/* Right Resume Validation Cobalt Card */}
          <div className="lg:col-span-4 bg-[#162BF5] text-white border-2 border-[#0D111E] shadow-[6px_6px_0_#0D111E] p-6 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-2 mb-4">
                <span className="font-pixel text-[10px] tracking-wider text-white">
                  RESUME VALIDATION
                </span>
                <span className="bg-[#C9F61C] text-[#0D111E] border border-[#0D111E] font-pixel text-[9px] px-2 py-0.5">
                  {resume ? "READY" : "UPLOAD"}
                </span>
              </div>

              <div className="font-pixel text-sm sm:text-base text-[#C9F61C] tracking-wide break-all mb-1.5">
                {resume?.original_filename
                  ? resume.original_filename.toUpperCase()
                  : "NO RESUME ATTACHED"}
              </div>
              <p className="text-xs text-white/85 mb-4">
                Visible directly to alumni when you connect. Professor does not
                need to share it.
              </p>

              {resume?.file_url && (
                <a
                  href={resolveMediaUrl(resume.file_url)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-[11px] font-mono text-[#C9F61C] underline mb-3"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Preview uploaded resume</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>

            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.doc,.docx,.txt"
                className="hidden"
                onChange={handleResumeChange}
              />
              <button
                type="button"
                disabled={uploadingResume}
                onClick={() => fileInputRef.current?.click()}
                className="w-full py-2.5 bg-[#C9F61C] text-[#0D111E] border-2 border-[#0D111E] shadow-[3px_3px_0_#0D111E] hover:shadow-[1px_1px_0_#0D111E] hover:translate-x-[2px] hover:translate-y-[2px] transition-all font-pixel text-[10px] tracking-wider flex items-center justify-center gap-2 disabled:opacity-60"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>
                  {uploadingResume
                    ? "UPLOADING..."
                    : resume
                      ? "UPDATE RESUME"
                      : "UPLOAD RESUME"}
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* ── Search & Faculty Moderator Bar ── */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter by company, interview focus, or skill (Stripe, SQL, Systems)..."
              className="w-full pl-10 pr-4 py-2.5 bg-white border-2 border-[#0D111E] text-xs sm:text-sm text-[#0D111E] placeholder-[#8A94A8] focus:outline-none focus:ring-2 focus:ring-[#162BF5]/30"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <span className="font-pixel text-[10px] text-[#4B5568] tracking-wider">
              FACULTY MODERATOR: {facultyModerator.toUpperCase()}
            </span>
            {user?.is_staff && (
              <button
                type="button"
                onClick={openFacultyQueue}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#C9F61C] border-2 border-[#0D111E] shadow-[3px_3px_0_#0D111E] font-pixel text-[10px] text-[#0D111E] hover:bg-[#b8e612]"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>FACULTY APPROVALS</span>
              </button>
            )}
          </div>
        </div>

        {/* ── Main 2-Column Workspace: Alumni Cards + Direct Chat ── */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Alumni List */}
          <div className="lg:col-span-7 space-y-4">
            {loading ? (
              <div className="bg-white border-2 border-[#0D111E] shadow-[5px_5px_0_#0D111E] p-8 text-center font-pixel text-xs">
                LOADING ALUMNI NETWORK...
              </div>
            ) : filteredMentors.length === 0 ? (
              <div className="bg-white border-2 border-[#0D111E] shadow-[5px_5px_0_#0D111E] p-8 text-center text-sm text-[#4B5568]">
                No alumni match the current filter.
              </div>
            ) : (
              filteredMentors.map((mentor) => {
                const status = mentor.connection_status;
                const connId = mentor.connection?.id;
                const isSelectedChat = activeChatMentor?.id === mentor.id;

                return (
                  <div
                    key={mentor.id}
                    className={`bg-white border-2 border-[#0D111E] shadow-[5px_5px_0_#0D111E] p-5 transition-colors ${
                      isSelectedChat ? "ring-2 ring-[#162BF5]" : ""
                    }`}
                  >
                    {/* Header Row */}
                    <div className="flex items-start justify-between gap-3 mb-3">
                      <div className="flex items-center gap-3.5 min-w-0">
                        <MonogramAvatar name={mentor.name} className="w-12 h-12 text-xs" />
                        <div className="min-w-0">
                          <h2 className="font-arcade font-bold text-lg uppercase text-[#0D111E] truncate">
                            {mentor.name}
                          </h2>
                          <p className="text-xs text-[#4B5568] truncate">
                            {mentor.role} @ {mentor.company} · {mentor.batch}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-col items-end gap-1">
                        <span
                          className={`px-2.5 py-1 border border-[#0D111E] font-pixel text-[9px] tracking-wider whitespace-nowrap ${
                            status === "approved"
                              ? "bg-[#C9F61C] text-[#0D111E]"
                              : status === "pending_teacher"
                                ? "bg-[#E9ECFA] text-[#0D111E]"
                                : mentor.is_full
                                  ? "bg-[#FEE2E2] text-[#991B1B]"
                                  : "bg-white text-[#0D111E]"
                          }`}
                        >
                          {status === "approved"
                            ? "CHAT APPROVED"
                            : status === "pending_teacher"
                              ? "PENDING TEACHER"
                              : mentor.is_full
                                ? `FULL (${mentor.slots_used}/${mentor.max_active_mentees})`
                                : "AVAILABLE"}
                        </span>
                        <span className="font-pixel text-[8px] text-[#4B5568]">
                          {mentor.slots_used ?? 0}/{mentor.max_active_mentees ?? 4} SLOTS
                        </span>
                      </div>
                    </div>

                    {/* Bio */}
                    <p className="text-xs sm:text-sm text-[#4B5568] leading-relaxed mb-4">
                      {mentor.focus_bio}
                      {status === "approved" && (
                        <span className="ml-1 text-[#0D111E] font-medium">
                          Approved by {mentor.connection?.approved_by_name || facultyModerator}.
                        </span>
                      )}
                      {status === "pending_teacher" && (
                        <span className="ml-1 text-[#0D111E] font-medium">
                          Request sent to {facultyModerator} for approval.
                        </span>
                      )}
                    </p>

                    {/* Action Footer */}
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      {status === "approved" ? (
                        <>
                          <button
                            type="button"
                            onClick={() => setActiveChatMentorId(mentor.id)}
                            className="inline-flex items-center gap-2 px-4 py-2 bg-[#162BF5] text-white border-2 border-[#0D111E] shadow-[3px_3px_0_#0D111E] hover:shadow-[1px_1px_0_#0D111E] hover:translate-x-[2px] hover:translate-y-[2px] transition-all font-pixel text-[10px]"
                          >
                            <MessageSquare className="w-3.5 h-3.5" />
                            <span>OPEN CHAT</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDisconnect(connId, "student")}
                            className="px-4 py-2 bg-[#FEE2E2] text-[#991B1B] border-2 border-[#0D111E] shadow-[3px_3px_0_#0D111E] hover:bg-[#FECACA] font-pixel text-[10px]"
                          >
                            DISCONNECT
                          </button>
                        </>
                      ) : status === "pending_teacher" ? (
                        <>
                          <span className="font-pixel text-[9px] text-[#4B5568] tracking-wider">
                            AWAITING APPROVAL
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCancelRequest(connId)}
                            className="px-4 py-2 bg-white text-[#0D111E] border-2 border-[#0D111E] shadow-[3px_3px_0_#0D111E] hover:bg-[#F2F3FA] font-pixel text-[10px]"
                          >
                            CANCEL REQUEST
                          </button>
                        </>
                      ) : (
                        <>
                          <span className="font-pixel text-[9px] text-[#4B5568] tracking-wider">
                            INTERVIEW TIPS · RESUME
                          </span>
                          <div className="flex items-center gap-2">
                            {(mentor.raw_status === "disconnected" || mentor.raw_status === "rejected") &&
                              connId && (
                                <button
                                  type="button"
                                  onClick={() => setActiveChatMentorId(mentor.id)}
                                  className="px-3 py-2 bg-white text-[#0D111E] border-2 border-[#0D111E] shadow-[3px_3px_0_#0D111E] hover:bg-[#F2F3FA] font-pixel text-[10px]"
                                >
                                  VIEW HISTORY
                                </button>
                              )}
                            <button
                              type="button"
                              disabled={mentor.is_full}
                              onClick={() => handleConnect(mentor.id)}
                              className={`px-5 py-2 border-2 border-[#0D111E] font-pixel text-[10px] ${
                                mentor.is_full
                                  ? "bg-[#E2E8F0] text-[#64748B] cursor-not-allowed"
                                  : "bg-[#162BF5] text-white shadow-[3px_3px_0_#0D111E] hover:shadow-[1px_1px_0_#0D111E] hover:translate-x-[2px] hover:translate-y-[2px] transition-all"
                              }`}
                            >
                              {mentor.is_full ? "AT CAPACITY" : "CONNECT"}
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Right: Direct Chat Panel */}
          <div className="lg:col-span-5 lg:sticky lg:top-20">
            {activeChatMentor ? (
              <div className="bg-white border-2 border-[#0D111E] shadow-[6px_6px_0_#0D111E] flex flex-col">
                {/* Lime Header */}
                <div className="bg-[#C9F61C] border-b-2 border-[#0D111E] p-4 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <MonogramAvatar name={activeChatMentor.name} className="w-10 h-10 text-[10px] bg-white text-[#0D111E]" />
                    <div className="min-w-0">
                      <h3 className="font-arcade font-bold text-base text-[#0D111E] truncate">
                        {activeChatMentor.name}
                      </h3>
                      <p className="font-pixel text-[9px] text-[#0D111E]/80 tracking-wider truncate">
                        {activeChatMentor.connection_status === "approved"
                          ? `APPROVED BY ${(
                              activeChatMentor.connection?.approved_by_name ||
                              facultyModerator
                            ).toUpperCase()}`
                          : `CLOSED · DISCONNECTED BY ${(
                              activeChatMentor.connection?.disconnected_by || "MENTOR"
                            ).toUpperCase()}`}
                      </p>
                    </div>
                  </div>

                  {activeChatMentor.connection_status === "approved" ? (
                    <button
                      type="button"
                      onClick={() =>
                        handleDisconnect(activeChatMentor.connection.id, "student")
                      }
                      className="px-3 py-1.5 bg-[#B91C1C] text-white border-2 border-[#0D111E] font-pixel text-[9px] hover:bg-[#991B1B] flex-shrink-0"
                    >
                      DISCONNECT
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={activeChatMentor.is_full}
                      onClick={() => handleConnect(activeChatMentor.id)}
                      className="px-3 py-1.5 bg-[#162BF5] text-white border-2 border-[#0D111E] font-pixel text-[9px] disabled:opacity-50 flex-shrink-0"
                    >
                      {activeChatMentor.is_full ? "FULL" : "RECONNECT"}
                    </button>
                  )}
                </div>

                {/* Chat Status & Direct Resume Visibility Strip */}
                <div className="bg-[#F4F6FD] border-b border-[#D4D8EB] px-4 py-2.5 text-center space-y-1">
                  <div className="font-pixel text-[9px] text-[#4B5568] tracking-wider">
                    {activeChatMentor.connection_status === "approved"
                      ? "CHAT UNLOCKED · EITHER PARTY CAN DISCONNECT ANYTIME"
                      : "READ-ONLY PAST CHAT HISTORY · RECONNECT TO RESUME"}
                  </div>
                  <div className="text-[11px] text-[#0D111E] flex items-center justify-center gap-1.5 flex-wrap">
                    <span className="font-medium">Direct resume visible to alumnus:</span>
                    {effectiveResume?.file_url ? (
                      <a
                        href={resolveMediaUrl(effectiveResume.file_url)}
                        target="_blank"
                        rel="noreferrer"
                        className="font-mono font-bold text-[#162BF5] underline inline-flex items-center gap-1"
                      >
                        {effectiveResume.original_filename}
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    ) : (
                      <span className="text-[#64748B] font-mono">None uploaded yet</span>
                    )}
                  </div>
                </div>

                {/* Messages Feed */}
                <div className="bg-[#F4F6FD] p-4 space-y-3 min-h-[290px] max-h-[380px] overflow-y-auto">
                  {chatLoading ? (
                    <div className="text-center text-xs text-[#4B5568] py-10 font-pixel">
                      LOADING CHAT...
                    </div>
                  ) : chatMessages.length === 0 ? (
                    <div className="text-center text-xs text-[#4B5568] py-10">
                      Say hello to {activeChatMentor.name} to ask for interview
                      tips or resume validation!
                    </div>
                  ) : (
                    chatMessages.map((msg) => {
                      const isStudent = msg.sender_role === "student";
                      return (
                        <div
                          key={msg.id}
                          className={`flex ${isStudent ? "justify-end" : "justify-start"}`}
                        >
                          <div
                            className={`max-w-[85%] p-3.5 border-2 border-[#0D111E] shadow-[3px_3px_0_#0D111E] text-xs sm:text-sm leading-relaxed ${
                              isStudent
                                ? "bg-[#162BF5] text-white"
                                : "bg-white text-[#0D111E]"
                            }`}
                          >
                            {msg.body}
                          </div>
                        </div>
                      );
                    })
                  )}
                  <div ref={messagesEndRef} />
                </div>

                {/* Message Composer (only when connection is approved) */}
                {activeChatMentor.connection_status === "approved" && (
                  <form
                    onSubmit={handleSendMessage}
                    className="p-3 bg-white border-t-2 border-[#0D111E] flex items-center gap-2.5"
                  >
                    <input
                      type="text"
                      value={messageText}
                      onChange={(e) => setMessageText(e.target.value)}
                      placeholder="Ask for interview tips or resume feedback..."
                      disabled={sendingMsg}
                      className="flex-1 px-3 py-2 bg-[#F8F9FE] border-2 border-[#0D111E] text-xs sm:text-sm text-[#0D111E] placeholder-[#8A94A8] focus:bg-white focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={!messageText.trim() || sendingMsg}
                      className="px-4 py-2 bg-[#162BF5] text-white border-2 border-[#0D111E] shadow-[2px_2px_0_#0D111E] font-pixel text-[10px] disabled:opacity-50"
                    >
                      {sendingMsg ? "..." : "SEND"}
                    </button>
                  </form>
                )}
              </div>
            ) : (
              <div className="bg-white border-2 border-[#0D111E] shadow-[6px_6px_0_#0D111E] p-6 space-y-4">
                <div className="inline-block bg-[#C9F61C] border border-[#0D111E] font-pixel text-[9px] px-2.5 py-1">
                  DIRECT ALUMNI CHAT
                </div>
                <h3 className="font-arcade font-bold text-xl uppercase text-[#0D111E]">
                  HOW TEACHER-APPROVED CHAT WORKS
                </h3>
                <ol className="space-y-2.5 text-xs sm:text-sm text-[#4B5568]">
                  <li>
                    <strong className="text-[#0D111E]">1. Upload Resume:</strong>{" "}
                    Your latest resume is attached directly for alumni—no
                    professor sharing needed.
                  </li>
                  <li>
                    <strong className="text-[#0D111E]">2. Request Connect:</strong>{" "}
                    Clicking <span className="font-pixel text-[10px]">CONNECT</span>{" "}
                    sends a request to {facultyModerator}.
                  </li>
                  <li>
                    <strong className="text-[#0D111E]">3. Chat &amp; Disconnect:</strong>{" "}
                    Once approved, chat unlocks here and either party can
                    disconnect anytime.
                  </li>
                </ol>
              </div>
            )}
          </div>
        </div>
      </main>

      {/* ── Faculty Approval Queue Modal (Staff / Teacher Accounts) ── */}
      {showFacultyModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white border-2 border-[#0D111E] shadow-[8px_8px_0_#0D111E] w-full max-w-2xl max-h-[85vh] flex flex-col">
            <div className="bg-[#162BF5] text-white border-b-2 border-[#0D111E] px-5 py-4 flex items-center justify-between">
              <div>
                <h3 className="font-arcade font-bold text-lg uppercase">
                  FACULTY MODERATOR APPROVAL QUEUE
                </h3>
                <p className="text-xs text-white/80">
                  Approve or decline student–alumni requests (student resumes go directly to alumni).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowFacultyModal(false)}
                className="p-1.5 bg-white text-[#0D111E] border border-[#0D111E]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-3 bg-[#F2F3FA]">
              {loadingTeacher ? (
                <p className="font-pixel text-xs text-center py-8">LOADING REQUESTS...</p>
              ) : teacherRequests.length === 0 ? (
                <p className="text-sm text-[#4B5568] text-center py-8">
                  No student–alumni requests yet.
                </p>
              ) : (
                teacherRequests.map((req) => (
                  <div
                    key={req.id}
                    className="bg-white border-2 border-[#0D111E] shadow-[3px_3px_0_#0D111E] p-4 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div>
                      <div className="font-arcade font-bold text-sm text-[#0D111E]">
                        {req.student_name} ({req.student_email}) → {req.mentor_name}
                      </div>
                      <div className="text-xs text-[#4B5568]">
                        {req.mentor_role} @ {req.mentor_company} · Status:{" "}
                        <span className="font-pixel text-[9px] text-[#0D111E]">
                          {req.status.toUpperCase()}
                        </span>
                      </div>
                    </div>

                    {req.status === "pending_teacher" && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleTeacherDecision(req.id, true)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 bg-[#C9F61C] border-2 border-[#0D111E] font-pixel text-[9px] text-[#0D111E]"
                        >
                          <Check className="w-3 h-3" />
                          APPROVE
                        </button>
                        <button
                          type="button"
                          onClick={() => handleTeacherDecision(req.id, false)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 bg-[#FEE2E2] border-2 border-[#0D111E] font-pixel text-[9px] text-[#991B1B]"
                        >
                          <X className="w-3 h-3" />
                          DECLINE
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AlumniConnect;
