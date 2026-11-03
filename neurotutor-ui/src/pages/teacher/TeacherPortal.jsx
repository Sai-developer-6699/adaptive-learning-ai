import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  Check,
  Copy,
  GraduationCap,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import ArcadeNavbar from "../../components/ArcadeNavbar";
import MonogramAvatar from "../../components/MonogramAvatar";
import { useAuth } from "../../context/AuthContext";
import { alumniAPI, teacherAPI } from "../../services/api";

const TEACHER_TABS = [
  { id: "approvals", label: "APPROVAL QUEUE" },
  { id: "knowledge", label: "KNOWLEDGE BASE" },
  { id: "packs", label: "INTERVIEW PACKS" },
  { id: "roster", label: "ALUMNI ROSTER" },
  { id: "analytics", label: "COHORT ANALYTICS" },
];

const formatAge = (iso) => {
  if (!iso) return "RECENTLY";
  const mins = Math.max(1, Math.floor((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 60) return `${mins}M AGO`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}H AGO`;
  return `${Math.floor(hrs / 24)}D AGO`;
};

const formatDateShort = (iso) => {
  if (!iso) return "TODAY";
  const d = new Date(iso);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" }).toUpperCase();
};

export default function TeacherPortal() {
  const { user, logout } = useAuth();
  const [activeTab, setActiveTab] = useState("approvals");
  const [banner, setBanner] = useState(null);

  // Overview + Analytics
  const [overview, setOverview] = useState({
    faculty_name: user?.name || "Prof. Sharma",
    counts: {
      pending_requests: 0,
      active_chats: 0,
      disconnected: 0,
      active_packs: 0,
      submissions_in_review: 0,
      total_questions: 0,
      indexed_chunks: 0,
      last_indexed_at: null,
    },
    analytics: {
      cohort_readiness_pct: 78,
      resumes_validated: 0,
      avg_mock_score: 8.4,
      category_breakdown: [],
    },
  });

  // Tab 1: Approvals & Ledger
  const [pendingRequests, setPendingRequests] = useState([]);
  const [ledger, setLedger] = useState([]);
  const [ledgerSearch, setLedgerSearch] = useState("");
  const [loadingApprovals, setLoadingApprovals] = useState(true);

  // Tab 2: Knowledge Base & Question Bank
  const [topics, setTopics] = useState([]);
  const [selectedTopic, setSelectedTopic] = useState("database_systems/indexing");
  const [mdContent, setMdContent] = useState("");
  const [ragStats, setRagStats] = useState({ total_chunks: 0, last_indexed_at: null });
  const [savingMaterial, setSavingMaterial] = useState(false);
  const kbFileRef = useRef(null);
  const [selectedFileName, setSelectedFileName] = useState("");

  const [metadata, setMetadata] = useState({
    categories: [],
    grouped_concepts: [],
    sub_categories: [],
    bloom_levels: ["remember", "understand", "apply", "analyze", "evaluate", "create"],
    difficulties: ["easy", "medium", "hard"],
  });
  const [questions, setQuestions] = useState([]);
  const [questionCategoryFilter, setQuestionCategoryFilter] = useState("all");
  const [showNewQModal, setShowNewQModal] = useState(false);
  const [autoTagging, setAutoTagging] = useState(false);
  const [newQ, setNewQ] = useState({
    text: "",
    correct_answer: "",
    category: "technical",
    concept: "indexing",
    sub_category: "",
    bloom_level: "understand",
    difficulty: "medium",
  });

  // Tab 3: Interview Packs & Alumni Submissions
  const [packs, setPacks] = useState([]);
  const [submissions, setSubmissions] = useState([]);
  const [editingPack, setEditingPack] = useState(null);
  const [showNewPackModal, setShowNewPackModal] = useState(false);
  const [newPackForm, setNewPackForm] = useState({ company_name: "", description: "" });
  const [packQForm, setPackQForm] = useState({
    question_text: "",
    category: "system_design",
    concept: "",
    difficulty: "medium",
    bloom_level: "analyze",
    expected_keywords: "",
    rubric_guidelines: "",
  });

  // Tab 4: Roster
  const [roster, setRoster] = useState([]);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [inviteForm, setInviteForm] = useState({
    name: "",
    email: "",
    role: "Senior SWE",
    company: "",
    batch: "Class of '22",
    max_active_mentees: 4,
    focus_bio: "",
  });

  const loadOverview = useCallback(async () => {
    try {
      const res = await teacherAPI.getOverview();
      if (res.data) setOverview(res.data);
    } catch (err) {
      console.error("Failed to load teacher overview:", err);
    }
  }, []);

  const loadConnections = useCallback(async () => {
    setLoadingApprovals(true);
    try {
      const res = await teacherAPI.getConnectionsBoard();
      setPendingRequests(res.data?.pending_requests || []);
      setLedger(res.data?.ledger || []);
    } catch (err) {
      setBanner({
        type: "error",
        text: err.response?.data?.error || "Unable to load connection queue.",
      });
    } finally {
      setLoadingApprovals(false);
    }
  }, []);

  const loadKnowledge = useCallback(async () => {
    try {
      const [topicsRes, metaRes] = await Promise.all([
        teacherAPI.getKnowledgeTopics(),
        teacherAPI.getQuestionMetadata(),
      ]);
      const tList = topicsRes.data?.topics || [];
      setTopics(tList);
      if (topicsRes.data?.rag_stats) setRagStats(topicsRes.data.rag_stats);
      if (metaRes.data) setMetadata(metaRes.data);

      const initialTopic =
        tList.find((t) => t.topic_key === selectedTopic)?.topic_key ||
        tList[0]?.topic_key ||
        "";
      if (initialTopic) {
        setSelectedTopic(initialTopic);
        const matRes = await teacherAPI.getKnowledgeMaterial(initialTopic);
        setMdContent(matRes.data?.content || "");
      }
    } catch (err) {
      console.error("Failed loading knowledge data:", err);
    }
  }, [selectedTopic]);

  const loadQuestions = useCallback(async (category = questionCategoryFilter) => {
    try {
      const res = await teacherAPI.getQuestions({ category });
      setQuestions(res.data?.questions || []);
    } catch (err) {
      console.error("Failed loading questions:", err);
    }
  }, [questionCategoryFilter]);

  const loadPacksAndSubmissions = useCallback(async () => {
    try {
      const [packsRes, subsRes] = await Promise.all([
        teacherAPI.getPacks(),
        teacherAPI.getSubmissions(),
      ]);
      setPacks(packsRes.data?.packs || []);
      setSubmissions(subsRes.data?.submissions || []);
    } catch (err) {
      console.error("Failed loading packs/submissions:", err);
    }
  }, []);

  const loadRoster = useCallback(async () => {
    try {
      const res = await teacherAPI.getRoster();
      setRoster(res.data?.roster || []);
    } catch (err) {
      console.error("Failed loading roster:", err);
    }
  }, []);

  useEffect(() => {
    loadOverview();
    loadConnections();
    loadKnowledge();
    loadQuestions("all");
    loadPacksAndSubmissions();
    loadRoster();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleTopicChange = async (topicKey) => {
    setSelectedTopic(topicKey);
    setSelectedFileName("");
    try {
      const res = await teacherAPI.getKnowledgeMaterial(topicKey);
      setMdContent(res.data?.content || "");
    } catch {
      setBanner({ type: "error", text: "Failed to load selected topic markdown." });
    }
  };

  const handleKbFilePicked = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSelectedFileName(file.name);
    if (file.name.toLowerCase().endsWith(".md") || file.name.toLowerCase().endsWith(".txt")) {
      const txt = await file.text();
      setMdContent(txt);
    } else {
      // PDF: upload directly on click SAVE or immediately
      const fd = new FormData();
      fd.append("topic_key", selectedTopic);
      fd.append("file", file);
      setSavingMaterial(true);
      try {
        const res = await teacherAPI.saveKnowledgeMaterial(fd, true);
        if (res.data?.rag_stats) setRagStats(res.data.rag_stats);
        const refreshed = await teacherAPI.getKnowledgeMaterial(selectedTopic);
        setMdContent(refreshed.data?.content || "");
        setBanner({ type: "info", text: res.data?.message || "PDF extracted and indexed." });
      } catch (err) {
        setBanner({ type: "error", text: err.response?.data?.error || "Failed to index PDF." });
      } finally {
        setSavingMaterial(false);
      }
    }
  };

  const handleSaveAndReindex = async () => {
    if (!selectedTopic || !mdContent.trim()) {
      setBanner({ type: "error", text: "Select a topic and provide Markdown content." });
      return;
    }
    setSavingMaterial(true);
    try {
      const res = await teacherAPI.saveKnowledgeMaterial({
        topic_key: selectedTopic,
        content: mdContent,
      });
      if (res.data?.rag_stats) setRagStats(res.data.rag_stats);
      setBanner({ type: "info", text: res.data?.message || "Saved & re-indexed RAG!" });
      await loadOverview();
    } catch (err) {
      setBanner({ type: "error", text: err.response?.data?.error || "Failed to save & re-index." });
    } finally {
      setSavingMaterial(false);
    }
  };

  const handleConnectionDecision = async (connId, action) => {
    try {
      if (action === "approve") await alumniAPI.approveRequest(connId);
      else if (action === "decline") await alumniAPI.rejectRequest(connId);
      else if (action === "revoke") await teacherAPI.revokeConnection(connId);

      setBanner({
        type: "info",
        text:
          action === "approve"
            ? "Connection approved! Direct student–alumni chat unlocked."
            : action === "decline"
              ? "Connection request declined."
              : "Connection revoked by faculty moderator.",
      });
      await Promise.all([loadConnections(), loadOverview()]);
    } catch (err) {
      setBanner({ type: "error", text: err.response?.data?.error || "Action failed." });
    }
  };

  const handleAutoTag = async () => {
    if (!newQ.text.trim()) return;
    setAutoTagging(true);
    try {
      const res = await teacherAPI.autoTagQuestion(newQ.text);
      const d = res.data || {};
      setNewQ((prev) => ({
        ...prev,
        category: d.category || prev.category,
        concept: d.concept || prev.concept,
        sub_category: d.sub_category ?? prev.sub_category,
        bloom_level: d.bloom_level || prev.bloom_level,
        difficulty: d.difficulty || prev.difficulty,
        correct_answer: d.correct_answer || prev.correct_answer,
      }));
    } catch (err) {
      console.error("Auto-tag failed:", err);
    } finally {
      setAutoTagging(false);
    }
  };

  const handleCreateQuestion = async (e) => {
    e.preventDefault();
    try {
      const res = await teacherAPI.createQuestion(newQ);
      setBanner({ type: "info", text: res.data?.message || "Question saved." });
      setShowNewQModal(false);
      setNewQ({
        text: "",
        correct_answer: "",
        category: "technical",
        concept: "indexing",
        sub_category: "",
        bloom_level: "understand",
        difficulty: "medium",
      });
      await Promise.all([loadQuestions(questionCategoryFilter), loadOverview()]);
    } catch (err) {
      setBanner({ type: "error", text: err.response?.data?.error || "Could not create question." });
    }
  };

  const handleSubmissionDecision = async (subId, action) => {
    try {
      const res = await teacherAPI.decideSubmission(subId, { action });
      setBanner({ type: "info", text: res.data?.message || "Updated submission." });
      await Promise.all([loadPacksAndSubmissions(), loadQuestions(questionCategoryFilter), loadOverview()]);
    } catch (err) {
      setBanner({ type: "error", text: err.response?.data?.error || "Decision failed." });
    }
  };

  const handleCreatePack = async (e) => {
    e.preventDefault();
    try {
      await teacherAPI.createPack(newPackForm);
      setShowNewPackModal(false);
      setNewPackForm({ company_name: "", description: "" });
      setBanner({ type: "info", text: "Company Interview Pack saved." });
      await Promise.all([loadPacksAndSubmissions(), loadOverview()]);
    } catch (err) {
      setBanner({ type: "error", text: err.response?.data?.error || "Failed to save pack." });
    }
  };

  const handleAddPackQuestion = async (e) => {
    e.preventDefault();
    if (!editingPack) return;
    try {
      const res = await teacherAPI.addPackQuestion(editingPack.id, packQForm);
      setEditingPack(res.data?.pack || editingPack);
      setPackQForm({
        question_text: "",
        category: "system_design",
        concept: "",
        difficulty: "medium",
        bloom_level: "analyze",
        expected_keywords: "",
        rubric_guidelines: "",
      });
      setBanner({ type: "info", text: res.data?.message || "Added question to company pack." });
      await Promise.all([loadPacksAndSubmissions(), loadOverview()]);
    } catch (err) {
      setBanner({ type: "error", text: err.response?.data?.error || "Failed adding question." });
    }
  };

  const [copiedMentorId, setCopiedMentorId] = useState(null);

  const handleInviteMentor = async (e) => {
    e.preventDefault();
    try {
      const res = await teacherAPI.inviteMentor(inviteForm);
      setShowInviteModal(false);
      const fullLink = res.data?.invite_path
        ? `${window.location.origin}${res.data.invite_path}`
        : "";
      setBanner({
        type: "info",
        text: `${res.data?.message || "Alumnus invited."}${fullLink ? ` One-time setup link: ${fullLink}` : ""}`,
      });
      setInviteForm({
        name: "",
        email: "",
        role: "Senior SWE",
        company: "",
        batch: "Class of '22",
        max_active_mentees: 4,
        focus_bio: "",
      });
      await loadRoster();
    } catch (err) {
      setBanner({ type: "error", text: err.response?.data?.error || "Could not add alumnus." });
    }
  };

  const handleCopyMentorInvite = async (mentor) => {
    try {
      let path = mentor.invite_path;
      if (!path) {
        const res = await teacherAPI.issueMentorInvite(mentor.id, mentor.email);
        path = res.data?.invite_path;
        await loadRoster();
      }
      if (path) {
        const url = `${window.location.origin}${path}`;
        await navigator.clipboard.writeText(url);
        setCopiedMentorId(mentor.id);
        setTimeout(() => setCopiedMentorId(null), 1800);
        setBanner({ type: "info", text: `Copied invite link for ${mentor.name}: ${url}` });
      }
    } catch (err) {
      setBanner({ type: "error", text: err.response?.data?.error || "Add an email first to issue a setup link." });
    }
  };

  const handleToggleMentorActive = async (mentor) => {
    try {
      await teacherAPI.updateMentor(mentor.id, { is_active: !mentor.is_active });
      await loadRoster();
    } catch {
      setBanner({ type: "error", text: "Failed updating mentor status." });
    }
  };

  const filteredLedger = useMemo(() => {
    const q = ledgerSearch.trim().toLowerCase();
    if (!q) return ledger;
    return ledger.filter(
      (r) =>
        r.student_name.toLowerCase().includes(q) ||
        r.mentor_name.toLowerCase().includes(q) ||
        r.mentor_company.toLowerCase().includes(q)
    );
  }, [ledger, ledgerSearch]);

  const inReviewSubs = useMemo(
    () => submissions.filter((s) => s.status === "pending"),
    [submissions]
  );

  const facultyName = (overview.faculty_name || user?.name || "PROF. SHARMA").toUpperCase();

  return (
    <div className="min-h-screen bg-[#F2F3FA] text-[#0D111E] font-sans">
      <ArcadeNavbar
        activeTab={activeTab}
        user={user}
        onLogout={logout}
        customNavItems={TEACHER_TABS}
        onTabSelect={(tabId) => setActiveTab(tabId)}
        hideXpBadge
        hideUserChip
        rightBadge={
          <div className="flex items-center gap-2">
            {user?.is_superuser && (
              <Link
                to="/admin-console"
                className="bg-[#0D111E] text-[#C9F61C] border-2 border-[#0D111E] px-2.5 py-1.5 flex items-center gap-1.5 font-pixel text-[9px] hover:bg-[#1e2640]"
              >
                <ShieldAlert className="w-3.5 h-3.5" />
                <span>ADMIN</span>
              </Link>
            )}
            <div className="bg-[#162BF5] text-white border-2 border-[#0D111E] shadow-[2px_2px_0_#0D111E] px-3 py-1.5 flex items-center gap-2 font-pixel text-[10px] tracking-wider">
              <GraduationCap className="w-3.5 h-3.5" />
              <span>FACULTY · {facultyName}</span>
            </div>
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

        {/* ════════ TAB 1: APPROVAL QUEUE ════════ */}
        {activeTab === "approvals" && (
          <div className="space-y-6">
            {/* Hero + 3 Counter Cards */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-8 bg-white border-2 border-[#0D111E] shadow-[6px_6px_0_#0D111E] p-6 flex flex-col justify-between">
                <div>
                  <div className="font-pixel text-[10px] text-[#162BF5] tracking-wider mb-2">
                    MENTORSHIP MODERATION
                  </div>
                  <h1 className="font-arcade font-bold text-2xl sm:text-3xl tracking-tight text-[#0D111E]">
                    TEACHER APPROVAL QUEUE
                  </h1>
                  <p className="text-xs sm:text-sm text-[#4B5568] mt-1.5">
                    Review student–alumni connection requests and unlock direct mentorship chats.
                  </p>
                </div>

                <div className="mt-5 bg-[#C9F61C] border-2 border-[#0D111E] px-4 py-2.5 flex items-center gap-2 font-pixel text-[10px] tracking-wider text-[#0D111E]">
                  <ShieldCheck className="w-4 h-4 flex-shrink-0" />
                  <span>
                    POLICY: RESUMES REMAIN DIRECT STUDENT-TO-ALUMNUS — NEVER ROUTED THROUGH TEACHERS.
                  </span>
                </div>
              </div>

              <div className="lg:col-span-4 flex flex-col gap-3">
                <div className="bg-[#162BF5] text-white border-2 border-[#0D111E] shadow-[6px_6px_0_#0D111E] px-5 py-4 flex items-center justify-between">
                  <span className="font-pixel text-[10px] tracking-wider">PENDING REQUESTS</span>
                  <span className="font-arcade font-bold text-3xl text-[#C9F61C] tabular-nums">
                    {overview.counts.pending_requests}
                  </span>
                </div>
                <div className="bg-white border-2 border-[#0D111E] shadow-[6px_6px_0_#0D111E] px-5 py-4 flex items-center justify-between">
                  <span className="font-pixel text-[10px] tracking-wider">ACTIVE CHATS</span>
                  <span className="font-arcade font-bold text-3xl text-[#0D111E] tabular-nums">
                    {overview.counts.active_chats}
                  </span>
                </div>
                <div className="bg-white border-2 border-[#0D111E] shadow-[6px_6px_0_#0D111E] px-5 py-4 flex items-center justify-between">
                  <span className="font-pixel text-[10px] tracking-wider">DISCONNECTED</span>
                  <span className="font-arcade font-bold text-3xl text-[#0D111E] tabular-nums">
                    {overview.counts.disconnected}
                  </span>
                </div>
              </div>
            </div>

            {/* Pending Connection Requests */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-arcade font-bold text-lg tracking-tight">
                  PENDING CONNECTION REQUESTS
                </h2>
                <span className="font-pixel text-[9px] text-[#4B5568] tracking-wider">
                  NO RESUME PREVIEW SHOWN
                </span>
              </div>

              {loadingApprovals ? (
                <div className="bg-white border-2 border-[#0D111E] shadow-[5px_5px_0_#0D111E] p-8 text-center font-pixel text-xs text-[#4B5568]">
                  LOADING APPROVAL QUEUE...
                </div>
              ) : pendingRequests.length === 0 ? (
                <div className="bg-white border-2 border-[#0D111E] shadow-[5px_5px_0_#0D111E] p-8 text-center text-sm text-[#4B5568]">
                  No pending student–alumni connection requests right now.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  {pendingRequests.map((req) => (
                    <div
                      key={req.id}
                      className="bg-white border-2 border-[#0D111E] shadow-[5px_5px_0_#0D111E] p-5 flex flex-col justify-between gap-4"
                    >
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h3 className="font-arcade font-bold text-lg text-[#0D111E]">
                              {req.student_name}
                            </h3>
                            <p className="text-xs text-[#4B5568] font-mono">
                              {req.student_email}
                              {req.student_meta ? ` · ${req.student_meta}` : ""}
                            </p>
                          </div>
                          <span className="px-2 py-1 border border-[#0D111E] bg-[#F2F3FA] font-pixel text-[9px]">
                            {formatAge(req.created_at)}
                          </span>
                        </div>

                        <div className="bg-[#F4F6FD] border border-[#D4D8EB] p-3 space-y-1">
                          <div className="font-pixel text-[9px] text-[#162BF5] tracking-wider uppercase">
                            REQUESTED: {req.mentor_name.toUpperCase()} ({req.mentor_role.toUpperCase()} @ {req.mentor_company.toUpperCase()})
                          </div>
                          <p className="text-xs text-[#4B5568] italic">
                            &ldquo;{req.note || "Requesting interview tips and direct resume validation."}&rdquo;
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => handleConnectionDecision(req.id, "approve")}
                          className="flex-1 py-2.5 bg-[#162BF5] text-white border-2 border-[#0D111E] shadow-[3px_3px_0_#0D111E] hover:translate-x-[1px] hover:translate-y-[1px] font-pixel text-[10px]"
                        >
                          APPROVE &amp; UNLOCK CHAT
                        </button>
                        <button
                          type="button"
                          onClick={() => handleConnectionDecision(req.id, "decline")}
                          className="px-4 py-2.5 bg-[#FEE2E2] text-[#0D111E] border-2 border-[#0D111E] shadow-[3px_3px_0_#0D111E] hover:bg-[#FECACA] font-pixel text-[10px]"
                        >
                          DECLINE
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Connections Audit Ledger */}
            <div className="bg-white border-2 border-[#0D111E] shadow-[6px_6px_0_#0D111E] p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <h2 className="font-arcade font-bold text-lg tracking-tight">
                  CONNECTIONS AUDIT LEDGER
                </h2>
                <div className="relative w-full sm:w-72">
                  <Search className="w-3.5 h-3.5 text-[#4B5568] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={ledgerSearch}
                    onChange={(e) => setLedgerSearch(e.target.value)}
                    placeholder="Search student or alumnus..."
                    className="w-full pl-9 pr-3 py-1.5 border-2 border-[#0D111E] text-xs bg-white focus:outline-none focus:bg-[#F4F6FD]"
                  />
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b-2 border-[#0D111E] font-pixel text-[9px] text-[#4B5568] tracking-wider">
                      <th className="py-2.5 pr-4">STUDENT</th>
                      <th className="py-2.5 pr-4">ALUMNUS</th>
                      <th className="py-2.5 pr-4">STATUS</th>
                      <th className="py-2.5 pr-4">DISCONNECTED BY</th>
                      <th className="py-2.5 text-right">ACTION</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#D4D8EB] text-xs">
                    {filteredLedger.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-6 text-center text-[#4B5568]">
                          No approved or past connection records yet.
                        </td>
                      </tr>
                    ) : (
                      filteredLedger.map((row) => (
                        <tr key={row.id}>
                          <td className="py-3 pr-4 font-semibold text-[#0D111E]">
                            {row.student_name}
                          </td>
                          <td className="py-3 pr-4 text-[#4B5568]">
                            {row.mentor_name} ({row.mentor_company})
                          </td>
                          <td className="py-3 pr-4">
                            <span
                              className={`px-2 py-0.5 border border-[#0D111E] font-pixel text-[9px] ${
                                row.status === "approved"
                                  ? "bg-[#C9F61C] text-[#0D111E]"
                                  : "bg-[#F2F3FA] text-[#4B5568]"
                              }`}
                            >
                              {row.status.toUpperCase()}
                            </span>
                          </td>
                          <td className="py-3 pr-4 font-pixel text-[9px] text-[#0D111E]">
                            {row.disconnected_by ? row.disconnected_by.toUpperCase() : "—"}
                          </td>
                          <td className="py-3 text-right font-pixel text-[9px]">
                            {row.status === "approved" ? (
                              <button
                                type="button"
                                onClick={() => handleConnectionDecision(row.id, "revoke")}
                                className="text-[#B91C1C] hover:underline"
                              >
                                REVOKE
                              </button>
                            ) : (
                              <span className="text-[#4B5568]">CLOSED</span>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ════════ TAB 2: KNOWLEDGE BASE ════════ */}
        {activeTab === "knowledge" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left: Course Material & RAG Indexer */}
            <div className="lg:col-span-7 bg-white border-2 border-[#0D111E] shadow-[6px_6px_0_#0D111E] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#D4D8EB]">
                <h2 className="font-arcade font-bold text-xl tracking-tight">
                  COURSE MATERIAL &amp; RAG INDEXER
                </h2>
                <span className="bg-[#C9F61C] border-2 border-[#0D111E] px-2.5 py-1 font-pixel text-[9px]">
                  {ragStats.total_chunks || 0} CHUNKS ·{" "}
                  {ragStats.last_indexed_at ? `INDEXED ${formatAge(ragStats.last_indexed_at)}` : "READY"}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-pixel text-[9px] text-[#4B5568] mb-1.5 tracking-wider">
                    CONCEPT / TOPIC
                  </label>
                  <select
                    value={selectedTopic}
                    onChange={(e) => handleTopicChange(e.target.value)}
                    className="w-full px-3 py-2 border-2 border-[#0D111E] bg-white text-xs font-mono focus:outline-none"
                  >
                    {topics.map((t) => (
                      <option key={t.topic_key} value={t.topic_key}>
                        {t.topic_key}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-pixel text-[9px] text-[#4B5568] mb-1.5 tracking-wider">
                    UPLOAD .MD / .TXT / .PDF
                  </label>
                  <input
                    ref={kbFileRef}
                    type="file"
                    accept=".md,.txt,.pdf"
                    onChange={handleKbFilePicked}
                    className="hidden"
                  />
                  <div className="flex items-center gap-2 border-2 border-[#0D111E] px-2.5 py-1.5 bg-white">
                    <button
                      type="button"
                      onClick={() => kbFileRef.current?.click()}
                      className="px-2.5 py-0.5 bg-[#F2F3FA] border border-[#0D111E] text-xs font-medium hover:bg-[#C9F61C]"
                    >
                      Choose File
                    </button>
                    <span className="text-xs text-[#4B5568] truncate">
                      {selectedFileName || "No file chosen"}
                    </span>
                  </div>
                </div>
              </div>

              <div>
                <label className="block font-pixel text-[9px] text-[#4B5568] mb-1.5 tracking-wider">
                  MARKDOWN CONTENT (CHROMADB + BM25)
                </label>
                <textarea
                  rows={9}
                  value={mdContent}
                  onChange={(e) => setMdContent(e.target.value)}
                  className="w-full p-3 border-2 border-[#0D111E] bg-[#F4F6FD] font-mono text-xs leading-relaxed focus:outline-none focus:bg-white"
                  placeholder="## Topic Heading&#10;Write or paste markdown notes for this concept..."
                />
              </div>

              <button
                type="button"
                disabled={savingMaterial}
                onClick={handleSaveAndReindex}
                className="w-full py-3 bg-[#162BF5] text-white border-2 border-[#0D111E] shadow-[4px_4px_0_#0D111E] hover:translate-x-[1px] hover:translate-y-[1px] font-pixel text-[10px] flex items-center justify-center gap-2 disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${savingMaterial ? "animate-spin" : ""}`} />
                <span>{savingMaterial ? "SAVING & RE-INDEXING..." : "SAVE & RE-INDEX RAG"}</span>
              </button>
            </div>

            {/* Right: Question Bank */}
            <div className="lg:col-span-5 bg-white border-2 border-[#0D111E] shadow-[6px_6px_0_#0D111E] p-5 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-[#D4D8EB]">
                <h2 className="font-arcade font-bold text-xl tracking-tight">QUESTION BANK</h2>
                <button
                  type="button"
                  onClick={() => setShowNewQModal(true)}
                  className="px-3 py-1.5 bg-[#C9F61C] border-2 border-[#0D111E] shadow-[2px_2px_0_#0D111E] font-pixel text-[9px] flex items-center gap-1 hover:bg-[#b8e416]"
                >
                  <Plus className="w-3 h-3" />
                  <span>NEW QUESTION</span>
                </button>
              </div>

              {/* Category Filter Pills */}
              <div className="flex flex-wrap gap-2">
                {[
                  { id: "all", label: "ALL" },
                  { id: "technical", label: "TECHNICAL" },
                  { id: "system_design", label: "SYSTEM_DESIGN" },
                  { id: "coding", label: "CODING" },
                  { id: "behavioral", label: "BEHAVIORAL" },
                  { id: "theoretical", label: "THEORETICAL" },
                ].map((cat) => {
                  const active = questionCategoryFilter === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => {
                        setQuestionCategoryFilter(cat.id);
                        loadQuestions(cat.id);
                      }}
                      className={`px-2.5 py-1 border-2 border-[#0D111E] font-pixel text-[9px] ${
                        active ? "bg-[#162BF5] text-white" : "bg-white text-[#0D111E] hover:bg-[#F2F3FA]"
                      }`}
                    >
                      {cat.label}
                    </button>
                  );
                })}
              </div>

              {/* Questions List */}
              <div className="space-y-3 max-h-[430px] overflow-y-auto pr-1">
                {questions.length === 0 ? (
                  <div className="text-center text-xs text-[#4B5568] py-8">
                    No questions found in this category. Click + NEW QUESTION to add one.
                  </div>
                ) : (
                  questions.map((q) => (
                    <div
                      key={q.id}
                      className="bg-[#F4F6FD] border-2 border-[#0D111E] p-3.5 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-pixel text-[9px] text-[#162BF5] uppercase">
                          {(q.concept || "GENERAL").replace(/_/g, " ")} · {q.bloom_level.toUpperCase()}
                        </span>
                        <span className="font-pixel text-[9px] text-[#0D111E]">
                          {q.difficulty_label}
                        </span>
                      </div>
                      <p className="text-xs sm:text-sm text-[#0D111E] leading-snug">{q.text}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* ════════ TAB 3: INTERVIEW PACKS ════════ */}
        {activeTab === "packs" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left: Company Interview Packs */}
            <div className="lg:col-span-6 bg-white border-2 border-[#0D111E] shadow-[6px_6px_0_#0D111E] p-5 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-[#D4D8EB]">
                <h2 className="font-arcade font-bold text-xl tracking-tight">
                  COMPANY INTERVIEW PACKS
                </h2>
                <div className="flex items-center gap-2">
                  <span className="bg-[#C9F61C] border-2 border-[#0D111E] px-2.5 py-1 font-pixel text-[9px]">
                    {packs.filter((p) => p.is_active).length} ACTIVE PACKS
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowNewPackModal(true)}
                    className="px-2.5 py-1 bg-white border-2 border-[#0D111E] font-pixel text-[9px] hover:bg-[#F2F3FA]"
                  >
                    + PACK
                  </button>
                </div>
              </div>

              <div className="space-y-3">
                {packs.map((pack) => (
                  <div
                    key={pack.id}
                    className="bg-[#F4F6FD] border-2 border-[#0D111E] p-4 flex items-center justify-between gap-3"
                  >
                    <div>
                      <div className="font-semibold text-sm sm:text-base text-[#0D111E]">
                        {pack.company_name}
                      </div>
                      <div className="font-pixel text-[9px] text-[#4B5568] mt-1 tracking-wider">
                        V{pack.version} · REFRESHED {formatDateShort(pack.refresh_date)} · {pack.question_count} QUESTIONS
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setEditingPack(pack)}
                      className="px-4 py-2 bg-[#162BF5] text-white border-2 border-[#0D111E] shadow-[2px_2px_0_#0D111E] font-pixel text-[9px]"
                    >
                      EDIT PACK
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Right: Alumni Submitted Questions */}
            <div className="lg:col-span-6 bg-white border-2 border-[#0D111E] shadow-[6px_6px_0_#0D111E] p-5 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-[#D4D8EB]">
                <h2 className="font-arcade font-bold text-xl tracking-tight">
                  ALUMNI SUBMITTED QUESTIONS
                </h2>
                <span className="bg-[#162BF5] text-white border-2 border-[#0D111E] px-2.5 py-1 font-pixel text-[9px]">
                  {inReviewSubs.length} IN REVIEW
                </span>
              </div>

              {inReviewSubs.length === 0 ? (
                <div className="text-center text-xs text-[#4B5568] py-8">
                  No pending alumni question submissions right now.
                </div>
              ) : (
                <div className="space-y-3">
                  {inReviewSubs.map((sub) => (
                    <div
                      key={sub.id}
                      className="bg-[#F4F6FD] border-2 border-[#0D111E] p-4 space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-pixel text-[9px] text-[#162BF5] uppercase">
                          {sub.author_name} · {sub.company} · {sub.round_type}
                        </span>
                        <span className="bg-[#C9F61C] border border-[#0D111E] px-2 py-0.5 font-pixel text-[9px] uppercase">
                          {sub.difficulty}
                        </span>
                      </div>
                      <p className="text-xs sm:text-sm text-[#0D111E]">
                        &ldquo;{sub.question_text}&rdquo;
                      </p>
                      {sub.answer_notes && (
                        <p className="text-[11px] text-[#4B5568]">
                          Rubric notes: {sub.answer_notes}
                        </p>
                      )}
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => handleSubmissionDecision(sub.id, "add_to_pack")}
                          className="px-3 py-1.5 bg-[#162BF5] text-white border-2 border-[#0D111E] font-pixel text-[9px]"
                        >
                          ADD TO COMPANY PACK
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSubmissionDecision(sub.id, "publish_to_bank")}
                          className="px-3 py-1.5 bg-white text-[#0D111E] border-2 border-[#0D111E] font-pixel text-[9px] hover:bg-[#F2F3FA]"
                        >
                          PUBLISH TO BANK
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSubmissionDecision(sub.id, "dismiss")}
                          className="px-3 py-1.5 bg-[#FEE2E2] text-[#0D111E] border-2 border-[#0D111E] font-pixel text-[9px] hover:bg-[#FECACA]"
                        >
                          DISMISS
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ════════ TAB 4: ALUMNI ROSTER ════════ */}
        {activeTab === "roster" && (
          <div className="bg-white border-2 border-[#0D111E] shadow-[6px_6px_0_#0D111E] p-5 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#D4D8EB]">
              <h2 className="font-arcade font-bold text-xl tracking-tight">
                ALUMNI MENTOR ROSTER
              </h2>
              <button
                type="button"
                onClick={() => setShowInviteModal(true)}
                className="px-4 py-2 bg-[#162BF5] text-white border-2 border-[#0D111E] shadow-[3px_3px_0_#0D111E] font-pixel text-[10px]"
              >
                + INVITE ALUMNUS
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {roster.map((m) => (
                <div
                  key={m.id}
                  className="bg-[#F4F6FD] border-2 border-[#0D111E] p-4 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <MonogramAvatar name={m.name} className="w-11 h-11 text-xs" />
                    <div className="min-w-0">
                      <div className="font-semibold text-sm text-[#0D111E] truncate">
                        {m.name} · {m.company}
                      </div>
                      <div className="font-pixel text-[9px] text-[#4B5568] mt-0.5 tracking-wider">
                        {m.active_mentees} / {m.max_active_mentees} ACTIVE MENTEES
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    {m.email && (
                      <button
                        type="button"
                        onClick={() => handleCopyMentorInvite(m)}
                        className="px-2.5 py-1 bg-white border-2 border-[#0D111E] font-pixel text-[8px] flex items-center gap-1 hover:bg-[#F2F3FA]"
                      >
                        {copiedMentorId === m.id ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                        <span>
                          {copiedMentorId === m.id
                            ? "COPIED"
                            : m.invite_path
                              ? "SETUP LINK"
                              : "INVITE LINK"}
                        </span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleToggleMentorActive(m)}
                      className={`px-3 py-1 border-2 border-[#0D111E] font-pixel text-[9px] ${
                        m.is_active ? "bg-[#C9F61C] text-[#0D111E]" : "bg-white text-[#4B5568]"
                      }`}
                    >
                      {m.is_active ? "ACTIVE" : "PAUSED"}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ════════ TAB 5: COHORT ANALYTICS ════════ */}
        {activeTab === "analytics" && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div className="bg-white border-2 border-[#0D111E] shadow-[6px_6px_0_#0D111E] p-6 space-y-2">
              <div className="font-pixel text-[10px] text-[#4B5568] tracking-wider">
                COHORT INTERVIEW READINESS
              </div>
              <div className="font-arcade font-bold text-4xl text-[#162BF5]">
                {overview.analytics.cohort_readiness_pct}%
              </div>
            </div>
            <div className="bg-white border-2 border-[#0D111E] shadow-[6px_6px_0_#0D111E] p-6 space-y-2">
              <div className="font-pixel text-[10px] text-[#4B5568] tracking-wider">
                RESUMES VALIDATED
              </div>
              <div className="font-arcade font-bold text-4xl text-[#0D111E]">
                {overview.analytics.resumes_validated}
              </div>
            </div>
            <div className="bg-white border-2 border-[#0D111E] shadow-[6px_6px_0_#0D111E] p-6 space-y-2">
              <div className="font-pixel text-[10px] text-[#4B5568] tracking-wider">
                AVG MOCK SCORE
              </div>
              <div className="font-arcade font-bold text-4xl text-[#0D111E]">
                {overview.analytics.avg_mock_score}
              </div>
            </div>
          </div>
        )}
      </main>

      {/* ── Modal: + New Question (Structured Categories & Grouped Concepts) ── */}
      {showNewQModal && (
        <div className="fixed inset-0 z-50 bg-[#0D111E]/60 flex items-center justify-center p-4">
          <div className="bg-white border-2 border-[#0D111E] shadow-[8px_8px_0_#0D111E] w-full max-w-xl max-h-[90vh] overflow-y-auto">
            <div className="bg-[#C9F61C] border-b-2 border-[#0D111E] px-5 py-3.5 flex items-center justify-between">
              <h3 className="font-arcade font-bold text-lg">ADD QUESTION TO BANK</h3>
              <button type="button" onClick={() => setShowNewQModal(false)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateQuestion} className="p-5 space-y-4">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-pixel text-[9px] text-[#4B5568]">QUESTION TEXT</label>
                  <button
                    type="button"
                    onClick={handleAutoTag}
                    disabled={autoTagging || !newQ.text.trim()}
                    className="px-2.5 py-1 bg-[#F4F6FD] border border-[#0D111E] font-pixel text-[8px] flex items-center gap-1 hover:bg-[#C9F61C] disabled:opacity-50"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>{autoTagging ? "TAGGING..." : "AUTO-TAG WITH AI"}</span>
                  </button>
                </div>
                <textarea
                  required
                  rows={3}
                  value={newQ.text}
                  onChange={(e) => setNewQ({ ...newQ, text: e.target.value })}
                  className="w-full p-2.5 border-2 border-[#0D111E] text-xs"
                  placeholder="Write the practice question prompt..."
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-pixel text-[9px] text-[#4B5568] mb-1">
                    CATEGORY
                  </label>
                  <select
                    value={newQ.category}
                    onChange={(e) => setNewQ({ ...newQ, category: e.target.value })}
                    className="w-full p-2 border-2 border-[#0D111E] text-xs bg-white"
                  >
                    {metadata.categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-pixel text-[9px] text-[#4B5568] mb-1">
                    CONCEPT / TOPIC (.MD LINKED)
                  </label>
                  <select
                    value={newQ.concept}
                    onChange={(e) => setNewQ({ ...newQ, concept: e.target.value })}
                    className="w-full p-2 border-2 border-[#0D111E] text-xs bg-white"
                  >
                    {metadata.grouped_concepts.map((grp) => (
                      <optgroup key={grp.subject} label={grp.label}>
                        {grp.concepts.map((c) => (
                          <option key={`${grp.subject}_${c.id}`} value={c.id}>
                            {c.label}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-pixel text-[9px] text-[#4B5568] mb-1">
                    DIFFICULTY
                  </label>
                  <select
                    value={newQ.difficulty}
                    onChange={(e) => setNewQ({ ...newQ, difficulty: e.target.value })}
                    className="w-full p-2 border-2 border-[#0D111E] text-xs bg-white uppercase"
                  >
                    {metadata.difficulties.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-pixel text-[9px] text-[#4B5568] mb-1">
                    BLOOM LEVEL
                  </label>
                  <select
                    value={newQ.bloom_level}
                    onChange={(e) => setNewQ({ ...newQ, bloom_level: e.target.value })}
                    className="w-full p-2 border-2 border-[#0D111E] text-xs bg-white uppercase"
                  >
                    {metadata.bloom_levels.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-pixel text-[9px] text-[#4B5568] mb-1">
                    SUB-CATEGORY
                  </label>
                  <input
                    type="text"
                    value={newQ.sub_category}
                    onChange={(e) => setNewQ({ ...newQ, sub_category: e.target.value })}
                    placeholder="e.g. indexing"
                    className="w-full p-2 border-2 border-[#0D111E] text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block font-pixel text-[9px] text-[#4B5568] mb-1">
                  MODEL ANSWER / KEY POINTS
                </label>
                <textarea
                  rows={3}
                  value={newQ.correct_answer}
                  onChange={(e) => setNewQ({ ...newQ, correct_answer: e.target.value })}
                  className="w-full p-2.5 border-2 border-[#0D111E] text-xs"
                  placeholder="Reference answer used by AI grader..."
                />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewQModal(false)}
                  className="px-4 py-2 border-2 border-[#0D111E] font-pixel text-[9px]"
                >
                  CANCEL
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-[#162BF5] text-white border-2 border-[#0D111E] shadow-[3px_3px_0_#0D111E] font-pixel text-[9px]"
                >
                  SAVE QUESTION
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Modal: Edit Company Pack Questions ── */}
      {editingPack && (
        <div className="fixed inset-0 z-50 bg-[#0D111E]/60 flex items-center justify-center p-4">
          <div className="bg-white border-2 border-[#0D111E] shadow-[8px_8px_0_#0D111E] w-full max-w-2xl max-h-[90vh] overflow-y-auto">
            <div className="bg-[#162BF5] text-white border-b-2 border-[#0D111E] px-5 py-3.5 flex items-center justify-between">
              <h3 className="font-arcade font-bold text-lg">
                {editingPack.company_name.toUpperCase()} · V{editingPack.version}
              </h3>
              <button type="button" onClick={() => setEditingPack(null)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-5">
              <div className="space-y-2 max-h-52 overflow-y-auto">
                {(editingPack.questions || []).map((q, idx) => (
                  <div key={q.id} className="bg-[#F4F6FD] border border-[#0D111E] p-3 text-xs space-y-1">
                    <div className="flex justify-between font-pixel text-[8px] text-[#162BF5]">
                      <span>
                        Q{idx + 1} · {(q.category || "technical").toUpperCase()} · {q.difficulty.toUpperCase()}
                      </span>
                      {q.submitted_by_name && <span>FROM {q.submitted_by_name.toUpperCase()}</span>}
                    </div>
                    <div className="text-[#0D111E]">{q.question_text}</div>
                  </div>
                ))}
              </div>

              <form onSubmit={handleAddPackQuestion} className="border-t-2 border-[#0D111E] pt-4 space-y-3">
                <div className="font-pixel text-[10px] text-[#0D111E]">
                  ADD QUESTION TO {editingPack.company_name.toUpperCase()} PACK
                </div>
                <textarea
                  required
                  rows={2}
                  value={packQForm.question_text}
                  onChange={(e) => setPackQForm({ ...packQForm, question_text: e.target.value })}
                  placeholder="Enter company interview prompt..."
                  className="w-full p-2.5 border-2 border-[#0D111E] text-xs"
                />
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <select
                    value={packQForm.category}
                    onChange={(e) => setPackQForm({ ...packQForm, category: e.target.value })}
                    className="p-2 border-2 border-[#0D111E] text-xs bg-white"
                  >
                    <option value="system_design">System Design</option>
                    <option value="technical">Technical</option>
                    <option value="coding">Coding / DSA</option>
                    <option value="behavioral">Behavioral / HR</option>
                    <option value="theoretical">Theoretical</option>
                  </select>
                  <select
                    value={packQForm.difficulty}
                    onChange={(e) => setPackQForm({ ...packQForm, difficulty: e.target.value })}
                    className="p-2 border-2 border-[#0D111E] text-xs bg-white uppercase"
                  >
                    <option value="easy">Easy</option>
                    <option value="medium">Medium</option>
                    <option value="hard">Hard</option>
                  </select>
                  <input
                    type="text"
                    value={packQForm.expected_keywords}
                    onChange={(e) => setPackQForm({ ...packQForm, expected_keywords: e.target.value })}
                    placeholder="Keywords (comma separated)"
                    className="p-2 border-2 border-[#0D111E] text-xs"
                  />
                </div>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#C9F61C] border-2 border-[#0D111E] shadow-[3px_3px_0_#0D111E] font-pixel text-[9px]"
                >
                  + ADD TO PACK
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* ── Modal: Create Company Pack ── */}
      {showNewPackModal && (
        <div className="fixed inset-0 z-50 bg-[#0D111E]/60 flex items-center justify-center p-4">
          <div className="bg-white border-2 border-[#0D111E] shadow-[8px_8px_0_#0D111E] w-full max-w-md p-5 space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="font-arcade font-bold text-lg">NEW COMPANY PACK</h3>
              <button type="button" onClick={() => setShowNewPackModal(false)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreatePack} className="space-y-3">
              <input
                required
                type="text"
                value={newPackForm.company_name}
                onChange={(e) => setNewPackForm({ ...newPackForm, company_name: e.target.value })}
                placeholder="Company & Track (e.g. Stripe · Backend SWE)"
                className="w-full p-2.5 border-2 border-[#0D111E] text-xs"
              />
              <textarea
                rows={3}
                value={newPackForm.description}
                onChange={(e) => setNewPackForm({ ...newPackForm, description: e.target.value })}
                placeholder="Pack focus & interview rounds covered..."
                className="w-full p-2.5 border-2 border-[#0D111E] text-xs"
              />
              <button
                type="submit"
                className="w-full py-2.5 bg-[#162BF5] text-white border-2 border-[#0D111E] font-pixel text-[10px]"
              >
                CREATE PACK
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ── Modal: Invite Alumnus ── */}
      {showInviteModal && (
        <div className="fixed inset-0 z-50 bg-[#0D111E]/60 flex items-center justify-center p-4">
          <div className="bg-white border-2 border-[#0D111E] shadow-[8px_8px_0_#0D111E] w-full max-w-md p-5 space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="font-arcade font-bold text-lg">INVITE ALUMNUS MENTOR</h3>
              <button type="button" onClick={() => setShowInviteModal(false)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleInviteMentor} className="space-y-3">
              <input
                required
                type="text"
                value={inviteForm.name}
                onChange={(e) => setInviteForm({ ...inviteForm, name: e.target.value })}
                placeholder="Full Name (e.g. Priya Nair)"
                className="w-full p-2.5 border-2 border-[#0D111E] text-xs"
              />
              <input
                type="email"
                value={inviteForm.email}
                onChange={(e) => setInviteForm({ ...inviteForm, email: e.target.value })}
                placeholder="Alumni Login Email (optional)"
                className="w-full p-2.5 border-2 border-[#0D111E] text-xs"
              />
              <div className="grid grid-cols-2 gap-2.5">
                <input
                  required
                  type="text"
                  value={inviteForm.company}
                  onChange={(e) => setInviteForm({ ...inviteForm, company: e.target.value })}
                  placeholder="Company (Stripe)"
                  className="p-2.5 border-2 border-[#0D111E] text-xs"
                />
                <input
                  required
                  type="text"
                  value={inviteForm.role}
                  onChange={(e) => setInviteForm({ ...inviteForm, role: e.target.value })}
                  placeholder="Role (Senior SWE)"
                  className="p-2.5 border-2 border-[#0D111E] text-xs"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2.5 bg-[#162BF5] text-white border-2 border-[#0D111E] font-pixel text-[10px]"
              >
                ADD TO ROSTER
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
