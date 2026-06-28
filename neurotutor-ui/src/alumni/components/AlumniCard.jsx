import React from "react";
import { motion, AnimatePresence } from "framer-motion";
import useAlumniStore from "../stores/alumniStore";

/**
 * AlumniCard — a profile card for one alumnus.
 * Shows avatar, name, company, role, key skills, and a connect button.
 * Click anywhere opens the full profile modal.
 */

const ConnectionButton = ({ alumniId }) => {
  const { sendConnection, getConnectionStatus } = useAlumniStore();
  const status = getConnectionStatus(alumniId);

  if (status === "connected") {
    return (
      <motion.div
        initial={{ scale: 0.9 }}
        animate={{ scale: 1 }}
        className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold"
        style={{ background: "rgba(16,185,129,0.12)", color: "#34d399", border: "1px solid rgba(16,185,129,0.25)" }}
      >
        <span>✓</span> Connected
      </motion.div>
    );
  }

  if (status === "pending") {
    return (
      <motion.div
        animate={{ opacity: [0.6, 1, 0.6] }}
        transition={{ duration: 1.5, repeat: Infinity }}
        className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold"
        style={{ background: "rgba(245,158,11,0.1)", color: "#fbbf24", border: "1px solid rgba(245,158,11,0.2)" }}
      >
        ⏳ Pending
      </motion.div>
    );
  }

  return (
    <motion.button
      onClick={(e) => { e.stopPropagation(); sendConnection(alumniId); }}
      whileHover={{ scale: 1.05 }}
      whileTap={{ scale: 0.95 }}
      className="px-3 py-1.5 rounded-xl text-xs font-semibold transition-all"
      style={{ background: "rgba(245,158,11,0.12)", color: "#f59e0b", border: "1px solid rgba(245,158,11,0.25)" }}
    >
      + Connect
    </motion.button>
  );
};

const AlumniCard = ({ alumni, index }) => {
  const openProfile = useAlumniStore((s) => s.openProfile);

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.04, duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
      onClick={() => openProfile(alumni)}
      className="group cursor-pointer rounded-2xl p-5 transition-all"
      style={{
        background: "rgba(255,255,255,0.02)",
        border: "1px solid rgba(255,255,255,0.06)",
      }}
      whileHover={{
        background: "rgba(255,255,255,0.04)",
        borderColor: "rgba(245,158,11,0.15)",
        y: -2,
        transition: { duration: 0.2 },
      }}
    >
      {/* Header */}
      <div className="flex items-start gap-3 mb-4">
        {/* Avatar */}
        <div className="relative flex-shrink-0">
          <img
            src={alumni.avatar}
            alt={alumni.name}
            className="w-12 h-12 rounded-full bg-white/10"
          />
          {alumni.openToReferral && (
            <div
              className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full flex items-center justify-center text-[8px]"
              style={{ background: "rgba(16,185,129,0.9)", border: "2px solid #07070f" }}
              title="Open to referrals"
            >
              ✓
            </div>
          )}
        </div>

        {/* Info */}
        <div className="flex-1 min-w-0">
          <p className="text-white/85 font-semibold text-sm truncate">{alumni.name}</p>
          <p className="text-white/45 text-xs truncate">{alumni.role}</p>
          <div className="flex items-center gap-1.5 mt-1">
            <span
              className="text-[10px] font-bold px-2 py-0.5 rounded-full"
              style={{ background: "rgba(245,158,11,0.1)", color: "#fbbf24", border: "1px solid rgba(245,158,11,0.2)" }}
            >
              {alumni.companyLabel}
            </span>
            <span className="text-white/25 text-[10px]">· {alumni.batch}</span>
          </div>
        </div>

        <ConnectionButton alumniId={alumni.id} />
      </div>

      {/* Bio (truncated) */}
      <p className="text-white/35 text-xs leading-relaxed line-clamp-2 mb-3">{alumni.bio}</p>

      {/* Skills */}
      <div className="flex flex-wrap gap-1.5">
        {alumni.skills.slice(0, 3).map((s) => (
          <span
            key={s}
            className="text-[10px] px-2 py-0.5 rounded-lg"
            style={{ background: "rgba(255,255,255,0.05)", color: "rgba(255,255,255,0.4)", border: "1px solid rgba(255,255,255,0.07)" }}
          >
            {s}
          </span>
        ))}
        {alumni.skills.length > 3 && (
          <span className="text-[10px] text-white/20">+{alumni.skills.length - 3}</span>
        )}
      </div>

      {/* Footer */}
      <div className="flex items-center justify-between mt-4 pt-3" style={{ borderTop: "1px solid rgba(255,255,255,0.05)" }}>
        <div className="flex items-center gap-1 text-[10px] text-white/25">
          <span>🕐</span> {alumni.responseTime}
        </div>
        <div className="flex items-center gap-1 text-[10px] text-white/25">
          <span>🤝</span> {alumni.connections} connections
        </div>
      </div>
    </motion.div>
  );
};

export default AlumniCard;
