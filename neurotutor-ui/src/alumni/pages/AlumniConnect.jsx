import React, { useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Link } from "react-router-dom";
import useAlumniStore from "../stores/alumniStore";
import { ALUMNI, COMPANIES } from "../mock/alumniData";
import ResumeUpload from "../components/ResumeUpload";
import AlumniCard from "../components/AlumniCard";
import AlumniProfile from "../components/AlumniProfile";

/**
 * AlumniConnect — the Alumni Hub main page.
 *
 * Layout:
 *   Header (back nav + title)
 *   Resume Upload strip
 *   Company filter pills
 *   Search bar
 *   Alumni grid
 *   Profile modal (portal-like overlay)
 */

const AlumniConnect = () => {
  const { activeCompanyFilter, setFilter, searchQuery, setSearch,
    resumeStatus, targetCompanies } = useAlumniStore();

  // ── Filtered alumni ───────────────────────────────────────────────
  const filtered = useMemo(() => {
    let list = ALUMNI;

    // If resume is done and a company filter is not manually set, show matched companies first
    if (resumeStatus === "done" && activeCompanyFilter === "all") {
      list = [
        ...list.filter((a) => targetCompanies.includes(a.company)),
        ...list.filter((a) => !targetCompanies.includes(a.company)),
      ];
    } else if (activeCompanyFilter !== "all") {
      list = list.filter((a) => a.company === activeCompanyFilter);
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(
        (a) =>
          a.name.toLowerCase().includes(q) ||
          a.role.toLowerCase().includes(q) ||
          a.companyLabel.toLowerCase().includes(q) ||
          a.skills.some((s) => s.toLowerCase().includes(q))
      );
    }

    return list;
  }, [activeCompanyFilter, searchQuery, resumeStatus, targetCompanies]);

  return (
    <div
      className="min-h-screen relative"
      style={{
        background:
          "radial-gradient(ellipse 100% 50% at 50% -10%, rgba(245,158,11,0.05) 0%, transparent 60%), #07070f",
        fontFamily: "Inter, sans-serif",
      }}
    >
      {/* ── Nav ──────────────────────────────────────────────────── */}
      <motion.header
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        className="sticky top-0 z-30 flex items-center justify-between px-6 py-4"
        style={{ background: "rgba(7,7,15,0.85)", backdropFilter: "blur(20px)", borderBottom: "1px solid rgba(255,255,255,0.04)" }}
      >
        <div className="flex items-center gap-4">
          <Link
            to="/dashboard"
            className="flex items-center gap-1.5 text-white/30 hover:text-white/60 text-sm transition-colors"
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
              <path d="M10 12L6 8l4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            Hub
          </Link>
          <div className="w-px h-4 bg-white/10" />
          <div className="flex items-center gap-2">
            <span className="text-xl">🤝</span>
            <span className="text-white/70 font-semibold text-sm">Alumni Hub</span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span
            className="text-[10px] font-bold px-2.5 py-1 rounded-full"
            style={{ background: "rgba(245,158,11,0.1)", color: "#fbbf24", border: "1px solid rgba(245,158,11,0.2)" }}
          >
            {ALUMNI.length} Alumni
          </span>
          <span
            className="text-[10px] font-bold px-2.5 py-1 rounded-full hidden sm:inline-flex"
            style={{ background: "rgba(255,255,255,0.05)", color: "rgba(255,255,255,0.4)", border: "1px solid rgba(255,255,255,0.08)" }}
          >
            {COMPANIES.length - 1} Companies
          </span>
        </div>
      </motion.header>

      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-10">

        {/* ── Page title ───────────────────────────────────────── */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="text-center"
        >
          <h1 className="text-3xl sm:text-4xl font-black text-white tracking-tight mb-2">
            Connect with
            <span
              className="text-transparent bg-clip-text ml-2"
              style={{ backgroundImage: "linear-gradient(90deg, #f59e0b 0%, #fbbf24 100%)" }}
            >
              Alumni
            </span>
          </h1>
          <p className="text-white/35 text-base max-w-lg mx-auto">
            Upload your resume to get matched with alumni at top companies. Get referrals, mentorship, and insider tips.
          </p>
        </motion.div>

        {/* ── Resume Upload ────────────────────────────────────── */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
        >
          <ResumeUpload />
        </motion.div>

        {/* ── Resume matched banner ─────────────────────────────── */}
        <AnimatePresence>
          {resumeStatus === "done" && activeCompanyFilter === "all" && (
            <motion.div
              initial={{ opacity: 0, y: -8, height: 0 }}
              animate={{ opacity: 1, y: 0, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="flex items-center gap-3 px-4 py-3 rounded-2xl overflow-hidden"
              style={{ background: "rgba(245,158,11,0.06)", border: "1px solid rgba(245,158,11,0.2)" }}
            >
              <span>✨</span>
              <p className="text-amber-400/80 text-sm">
                Showing alumni at your matched companies first — based on your resume
              </p>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ── Company filter + Search ───────────────────────────── */}
        <div className="space-y-4">
          {/* Company pills */}
          <div className="flex items-center gap-2 flex-wrap">
            {COMPANIES.map((c) => (
              <motion.button
                key={c.id}
                onClick={() => setFilter(c.id)}
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.97 }}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium transition-all"
                style={
                  activeCompanyFilter === c.id
                    ? { background: "rgba(245,158,11,0.15)", color: "#f59e0b", border: "1px solid rgba(245,158,11,0.35)" }
                    : { background: "rgba(255,255,255,0.04)", color: "rgba(255,255,255,0.4)", border: "1px solid rgba(255,255,255,0.07)" }
                }
              >
                <span>{c.emoji}</span>
                {c.label}
              </motion.button>
            ))}
          </div>

          {/* Search */}
          <div className="relative">
            <svg className="absolute left-3.5 top-1/2 -translate-y-1/2 text-white/25" width="16" height="16" viewBox="0 0 16 16" fill="none">
              <circle cx="7" cy="7" r="5" stroke="currentColor" strokeWidth="1.5" />
              <path d="M11 11l3 3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
            <input
              type="text"
              placeholder="Search by name, role, skill, or company…"
              value={searchQuery}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-4 py-2.5 rounded-xl text-sm text-white/70 placeholder-white/20 outline-none"
              style={{
                background: "rgba(255,255,255,0.04)",
                border: "1px solid rgba(255,255,255,0.08)",
              }}
            />
          </div>
        </div>

        {/* ── Results header ────────────────────────────────────── */}
        <div className="flex items-center justify-between">
          <p className="text-white/30 text-sm">
            {filtered.length} alumni found
            {activeCompanyFilter !== "all" && (
              <span className="text-amber-400/60 ml-1">
                at {COMPANIES.find((c) => c.id === activeCompanyFilter)?.label}
              </span>
            )}
          </p>
          {resumeStatus === "done" && (
            <span className="text-[10px] text-white/20 font-medium">
              ✨ Resume-matched companies highlighted
            </span>
          )}
        </div>

        {/* ── Alumni grid ───────────────────────────────────────── */}
        <AnimatePresence mode="wait">
          {filtered.length > 0 ? (
            <motion.div
              key={activeCompanyFilter + searchQuery}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
            >
              {filtered.map((alumni, i) => (
                <AlumniCard key={alumni.id} alumni={alumni} index={i} />
              ))}
            </motion.div>
          ) : (
            <motion.div
              key="empty"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="text-center py-20"
            >
              <p className="text-4xl mb-3">🔍</p>
              <p className="text-white/30 text-sm">No alumni found for that search</p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* ── Profile modal ─────────────────────────────────────── */}
      <AlumniProfile />
    </div>
  );
};

export default AlumniConnect;
