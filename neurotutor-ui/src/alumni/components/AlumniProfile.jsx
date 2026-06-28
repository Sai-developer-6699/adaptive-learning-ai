import React from "react";
import { motion, AnimatePresence } from "framer-motion";
import useAlumniStore from "../stores/alumniStore";

/**
 * AlumniProfile — full-screen modal showing the complete alumni profile.
 * Opens when user clicks any alumni card.
 */

const ConnectionButton = ({ alumni }) => {
  const { sendConnection, getConnectionStatus } = useAlumniStore();
  const status = getConnectionStatus(alumni.id);

  if (status === "connected") {
    return (
      <div
        className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold"
        style={{ background: "rgba(16,185,129,0.12)", color: "#34d399", border: "1px solid rgba(16,185,129,0.3)" }}
      >
        ✓ Connected — Request sent
      </div>
    );
  }
  if (status === "pending") {
    return (
      <motion.div
        animate={{ opacity: [0.7, 1, 0.7] }}
        transition={{ duration: 1.5, repeat: Infinity }}
        className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold"
        style={{ background: "rgba(245,158,11,0.1)", color: "#fbbf24", border: "1px solid rgba(245,158,11,0.25)" }}
      >
        ⏳ Request pending…
      </motion.div>
    );
  }
  return (
    <motion.button
      onClick={() => sendConnection(alumni.id)}
      whileHover={{ scale: 1.02 }}
      whileTap={{ scale: 0.98 }}
      className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold"
      style={{
        background: "linear-gradient(135deg, rgba(245,158,11,0.2) 0%, rgba(251,191,36,0.15) 100%)",
        color: "#f59e0b",
        border: "1px solid rgba(245,158,11,0.35)",
      }}
    >
      🤝 Send Connection Request
    </motion.button>
  );
};

const AlumniProfile = () => {
  const selectedAlumni = useAlumniStore((s) => s.selectedAlumni);
  const closeProfile = useAlumniStore((s) => s.closeProfile);

  return (
    <AnimatePresence>
      {selectedAlumni && (
        <>
          {/* Backdrop */}
          <motion.div
            key="backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={closeProfile}
            className="fixed inset-0 z-40"
            style={{ background: "rgba(0,0,0,0.7)", backdropFilter: "blur(8px)" }}
          />

          {/* Modal */}
          <motion.div
            key="modal"
            initial={{ opacity: 0, scale: 0.92, y: 30 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            transition={{ type: "spring", stiffness: 320, damping: 28 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            style={{ pointerEvents: "none" }}
          >
            <div
              className="relative w-full max-w-lg max-h-[85vh] overflow-y-auto rounded-3xl p-8"
              style={{
                pointerEvents: "all",
                background: "rgba(12,12,24,0.97)",
                border: "1px solid rgba(245,158,11,0.2)",
                boxShadow: "0 40px 80px rgba(0,0,0,0.6), 0 0 40px rgba(245,158,11,0.06)",
              }}
            >
              {/* Close */}
              <button
                onClick={closeProfile}
                className="absolute top-5 right-5 w-8 h-8 flex items-center justify-center rounded-xl text-white/30 hover:text-white/70 hover:bg-white/5 transition-all"
              >
                ✕
              </button>

              {/* Header */}
              <div className="flex items-start gap-4 mb-6">
                <img
                  src={selectedAlumni.avatar}
                  alt={selectedAlumni.name}
                  className="w-16 h-16 rounded-2xl bg-white/10 flex-shrink-0"
                />
                <div>
                  <h2 className="text-white font-bold text-xl">{selectedAlumni.name}</h2>
                  <p className="text-white/50 text-sm">{selectedAlumni.role}</p>
                  <div className="flex items-center gap-2 mt-1.5">
                    <span
                      className="text-xs font-bold px-2.5 py-0.5 rounded-full"
                      style={{ background: "rgba(245,158,11,0.12)", color: "#fbbf24", border: "1px solid rgba(245,158,11,0.25)" }}
                    >
                      {selectedAlumni.companyLabel}
                    </span>
                    <span className="text-white/30 text-xs">{selectedAlumni.college} · {selectedAlumni.batch}</span>
                  </div>
                </div>
              </div>

              {/* Bio */}
              <div className="mb-5">
                <p className="text-white/50 text-sm leading-relaxed">{selectedAlumni.bio}</p>
              </div>

              {/* Stats row */}
              <div className="grid grid-cols-3 gap-3 mb-6">
                {[
                  { label: "Connections", value: selectedAlumni.connections },
                  { label: "Availability", value: selectedAlumni.availability },
                  { label: "Response", value: selectedAlumni.responseTime },
                ].map((s) => (
                  <div
                    key={s.label}
                    className="text-center p-3 rounded-xl"
                    style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.06)" }}
                  >
                    <p className="text-white/70 font-semibold text-sm">{s.value}</p>
                    <p className="text-white/25 text-[10px] mt-0.5">{s.label}</p>
                  </div>
                ))}
              </div>

              {/* Skills */}
              <div className="mb-5">
                <p className="text-white/35 text-xs uppercase tracking-wider font-bold mb-2">Skills</p>
                <div className="flex flex-wrap gap-2">
                  {selectedAlumni.skills.map((s) => (
                    <span
                      key={s}
                      className="text-xs px-2.5 py-1 rounded-lg"
                      style={{ background: "rgba(255,255,255,0.05)", color: "rgba(255,255,255,0.55)", border: "1px solid rgba(255,255,255,0.08)" }}
                    >
                      {s}
                    </span>
                  ))}
                </div>
              </div>

              {/* Top tip */}
              <div
                className="rounded-2xl p-4 mb-5"
                style={{ background: "rgba(245,158,11,0.06)", border: "1px solid rgba(245,158,11,0.15)" }}
              >
                <p className="text-amber-400/60 text-[10px] uppercase tracking-wider font-bold mb-1">💡 Top Tip</p>
                <p className="text-white/65 text-sm leading-relaxed italic">"{selectedAlumni.tip}"</p>
              </div>

              {/* Interview tips */}
              <div className="mb-7">
                <p className="text-white/35 text-xs uppercase tracking-wider font-bold mb-2">Interview Advice</p>
                <ul className="space-y-1.5">
                  {selectedAlumni.interviewTips.map((tip, i) => (
                    <li key={i} className="flex items-start gap-2 text-white/50 text-sm">
                      <span className="text-amber-400/60 mt-0.5 flex-shrink-0">→</span>
                      {tip}
                    </li>
                  ))}
                </ul>
              </div>

              {/* Referral badge */}
              {selectedAlumni.openToReferral && (
                <div
                  className="flex items-center gap-2 px-4 py-2.5 rounded-xl mb-5"
                  style={{ background: "rgba(16,185,129,0.07)", border: "1px solid rgba(16,185,129,0.2)" }}
                >
                  <span className="text-emerald-400 text-sm">✓</span>
                  <p className="text-emerald-400/70 text-xs font-medium">
                    Open to giving referrals — connect and ask!
                  </p>
                </div>
              )}

              {/* CTA */}
              <ConnectionButton alumni={selectedAlumni} />
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
};

export default AlumniProfile;
