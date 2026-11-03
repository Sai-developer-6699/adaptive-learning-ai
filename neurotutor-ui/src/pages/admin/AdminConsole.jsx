import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Check, Copy, GraduationCap, Plus, RefreshCw, ShieldAlert } from "lucide-react";
import ArcadeNavbar from "../../components/ArcadeNavbar";
import { useAuth } from "../../context/AuthContext";
import { adminAPI } from "../../services/api";

export default function AdminConsole() {
  const { user, logout } = useAuth();
  const [health, setHealth] = useState(null);
  const [teachers, setTeachers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState(null);
  const [copiedId, setCopiedId] = useState(null);

  const [form, setForm] = useState({
    name: "",
    email: "",
    department: "Placement Cell",
  });
  const [creating, setCreating] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [hRes, tRes] = await Promise.allSettled([
        adminAPI.getSystemHealth(),
        adminAPI.getTeachers(),
      ]);
      if (hRes.status === "fulfilled" && hRes.value?.data) {
        setHealth(hRes.value.data);
      }
      if (tRes.status === "fulfilled" && tRes.value?.data) {
        setTeachers(tRes.value.data.teachers || []);
      } else if (tRes.status === "rejected") {
        setBanner({
          type: "error",
          text: tRes.reason?.response?.data?.error || "Superuser permission required.",
        });
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleAddTeacher = async (e) => {
    e.preventDefault();
    setCreating(true);
    try {
      const res = await adminAPI.createTeacher(form);
      const invitePath = res.data?.invite_path || "";
      const fullLink = invitePath ? `${window.location.origin}${invitePath}` : "";
      setBanner({
        type: "info",
        text: `${res.data?.message || "Teacher added."}${fullLink ? ` Setup link: ${fullLink}` : ""}`,
      });
      setForm({ name: "", email: "", department: "Placement Cell" });
      await loadData();
    } catch (err) {
      setBanner({ type: "error", text: err.response?.data?.error || "Could not add teacher." });
    } finally {
      setCreating(false);
    }
  };

  const handleToggleTeacher = async (t) => {
    try {
      await adminAPI.updateTeacher(t.id, { is_active: !t.is_active });
      await loadData();
    } catch {
      setBanner({ type: "error", text: "Failed updating teacher status." });
    }
  };

  const handleRegenerateInvite = async (t) => {
    try {
      const res = await adminAPI.updateTeacher(t.id, { regenerate_invite: true });
      const fullLink = res.data?.invite_path ? `${window.location.origin}${res.data.invite_path}` : "";
      setBanner({ type: "info", text: `New invite link generated: ${fullLink}` });
      await loadData();
    } catch {
      setBanner({ type: "error", text: "Could not regenerate invite." });
    }
  };

  const copyInvite = async (id, path) => {
    if (!path) return;
    const url = `${window.location.origin}${path}`;
    await navigator.clipboard.writeText(url);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  return (
    <div className="min-h-screen bg-[#F2F3FA] text-[#0D111E] font-sans">
      <ArcadeNavbar
        activeTab="admin"
        user={user}
        onLogout={logout}
        customNavItems={[
          { id: "admin", label: "SYSTEM ADMIN", to: "/admin-console" },
          { id: "teacher", label: "TEACHER PORTAL", to: "/teacher" },
        ]}
        hideXpBadge
        hideUserChip
        rightBadge={
          <div className="bg-[#0D111E] text-[#C9F61C] border-2 border-[#0D111E] px-3 py-1.5 flex items-center gap-2 font-pixel text-[10px]">
            <ShieldAlert className="w-3.5 h-3.5" />
            <span>SUPER ADMIN</span>
          </div>
        }
      />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-7 space-y-6">
        {banner && (
          <div
            className={`px-4 py-3 border-2 border-[#0D111E] shadow-[4px_4px_0_#0D111E] flex items-center justify-between text-xs font-semibold break-all ${
              banner.type === "error" ? "bg-[#FEE2E2] text-[#991B1B]" : "bg-[#C9F61C] text-[#0D111E]"
            }`}
          >
            <span>{banner.text}</span>
            <button type="button" onClick={() => setBanner(null)} className="ml-4 font-pixel text-[10px]">
              ✕
            </button>
          </div>
        )}

        {/* Header + System Health Row */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-6 bg-white border-2 border-[#0D111E] shadow-[6px_6px_0_#0D111E] p-6 space-y-3">
            <div className="font-pixel text-[10px] text-[#162BF5]">INITIAL SETUP &amp; TELEMETRY</div>
            <h1 className="font-arcade font-bold text-2xl sm:text-3xl">ADMIN CONTROL DESK</h1>
            <p className="text-xs sm:text-sm text-[#4B5568]">
              Provision new faculty/teacher moderators with one-time activation links and monitor core platform infrastructure.
            </p>
            <div className="pt-2">
              <Link
                to="/teacher"
                className="inline-flex items-center gap-2 px-4 py-2 bg-[#C9F61C] border-2 border-[#0D111E] shadow-[3px_3px_0_#0D111E] font-pixel text-[9px]"
              >
                <GraduationCap className="w-3.5 h-3.5" />
                <span>OPEN TEACHER PORTAL →</span>
              </Link>
            </div>
          </div>

          <div className="lg:col-span-6 grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-white border-2 border-[#0D111E] shadow-[5px_5px_0_#0D111E] p-4">
              <div className="font-pixel text-[8px] text-[#4B5568]">DB HEALTH</div>
              <div className="font-arcade font-bold text-xl text-[#162BF5] mt-1 uppercase">
                {health?.database?.status || "OK"}
              </div>
              <div className="text-[11px] font-mono text-[#4B5568]">
                {health?.database?.latency_ms != null ? `${health.database.latency_ms} ms` : "Connected"}
              </div>
            </div>
            <div className="bg-white border-2 border-[#0D111E] shadow-[5px_5px_0_#0D111E] p-4">
              <div className="font-pixel text-[8px] text-[#4B5568]">REDIS</div>
              <div className="font-arcade font-bold text-xl text-[#0D111E] mt-1 uppercase">
                {health?.redis?.status || "—"}
              </div>
              <div className="text-[11px] font-mono text-[#4B5568]">
                {health?.redis?.latency_ms != null ? `${health.redis.latency_ms} ms` : "Queue cache"}
              </div>
            </div>
            <div className="bg-white border-2 border-[#0D111E] shadow-[5px_5px_0_#0D111E] p-4">
              <div className="font-pixel text-[8px] text-[#4B5568]">STUDENTS</div>
              <div className="font-arcade font-bold text-2xl text-[#0D111E] mt-1">
                {health?.metrics?.total_students ?? 0}
              </div>
              <div className="text-[11px] font-mono text-[#4B5568]">
                {health?.metrics?.active_students_7d ?? 0} active (7d)
              </div>
            </div>
            <div className="bg-[#162BF5] text-white border-2 border-[#0D111E] shadow-[5px_5px_0_#0D111E] p-4">
              <div className="font-pixel text-[8px] text-[#C9F61C]">TEACHERS</div>
              <div className="font-arcade font-bold text-2xl text-white mt-1">
                {teachers.length}
              </div>
              <div className="text-[11px] font-mono text-white/80">Provisioned</div>
            </div>
          </div>
        </div>

        {/* Add New Teacher + Teachers Table */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleAddTeacher}
            className="lg:col-span-4 bg-white border-2 border-[#0D111E] shadow-[6px_6px_0_#0D111E] p-5 space-y-4"
          >
            <h2 className="font-arcade font-bold text-xl border-b border-[#D4D8EB] pb-2.5">
              + ADD NEW TEACHER
            </h2>
            <div>
              <label className="block font-pixel text-[9px] text-[#4B5568] mb-1">FULL NAME</label>
              <input
                required
                type="text"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Prof. Anjali Verma"
                className="w-full px-3 py-2 border-2 border-[#0D111E] text-xs"
              />
            </div>
            <div>
              <label className="block font-pixel text-[9px] text-[#4B5568] mb-1">EMAIL ADDRESS</label>
              <input
                required
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="anjali.verma@university.edu"
                className="w-full px-3 py-2 border-2 border-[#0D111E] text-xs"
              />
            </div>
            <div>
              <label className="block font-pixel text-[9px] text-[#4B5568] mb-1">DEPARTMENT / ROLE</label>
              <input
                type="text"
                value={form.department}
                onChange={(e) => setForm({ ...form, department: e.target.value })}
                placeholder="CSE Placement Cell"
                className="w-full px-3 py-2 border-2 border-[#0D111E] text-xs"
              />
            </div>
            <button
              type="submit"
              disabled={creating}
              className="w-full py-2.5 bg-[#162BF5] text-white border-2 border-[#0D111E] shadow-[3px_3px_0_#0D111E] font-pixel text-[10px] flex items-center justify-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{creating ? "CREATING..." : "CREATE TEACHER & GENERATE INVITE"}</span>
            </button>
          </form>

          <div className="lg:col-span-8 bg-white border-2 border-[#0D111E] shadow-[6px_6px_0_#0D111E] p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[#D4D8EB] pb-2.5">
              <h2 className="font-arcade font-bold text-xl">FACULTY &amp; TEACHER ACCOUNTS</h2>
              <span className="font-pixel text-[9px] text-[#4B5568]">ONE-TIME SETUP LINKS</span>
            </div>

            {loading ? (
              <div className="py-8 text-center font-pixel text-xs text-[#4B5568]">LOADING...</div>
            ) : (
              <div className="space-y-3">
                {teachers.map((t) => (
                  <div
                    key={t.id}
                    className="bg-[#F4F6FD] border-2 border-[#0D111E] p-3.5 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div>
                      <div className="font-semibold text-sm text-[#0D111E]">
                        {t.name}
                        {t.is_superuser && (
                          <span className="ml-2 bg-[#0D111E] text-[#C9F61C] px-1.5 py-0.5 font-pixel text-[8px]">
                            ADMIN
                          </span>
                        )}
                      </div>
                      <div className="text-xs font-mono text-[#4B5568]">{t.email}</div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {t.invite_path ? (
                        <button
                          type="button"
                          onClick={() => copyInvite(t.id, t.invite_path)}
                          className="px-2.5 py-1 bg-[#C9F61C] border border-[#0D111E] font-pixel text-[8px] flex items-center gap-1"
                        >
                          {copiedId === t.id ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                          <span>{copiedId === t.id ? "COPIED LINK" : "COPY SETUP LINK"}</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleRegenerateInvite(t)}
                          className="px-2.5 py-1 bg-white border border-[#0D111E] font-pixel text-[8px] flex items-center gap-1 hover:bg-[#F2F3FA]"
                        >
                          <RefreshCw className="w-3 h-3" />
                          <span>RESET LINK</span>
                        </button>
                      )}

                      {t.id !== user?.id && (
                        <button
                          type="button"
                          onClick={() => handleToggleTeacher(t)}
                          className={`px-2.5 py-1 border border-[#0D111E] font-pixel text-[8px] ${
                            t.is_active ? "bg-white text-[#0D111E]" : "bg-[#FEE2E2] text-[#991B1B]"
                          }`}
                        >
                          {t.is_active ? "ACTIVE" : "DISABLED"}
                        </button>
                      )}
                    </div>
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
