import React, { useCallback, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import useAlumniStore from "../stores/alumniStore";
import {
  MOCK_RESUME_SKILLS,
  MOCK_RESUME_EXPERIENCE,
  MOCK_RESUME_TARGET_COMPANIES,
} from "../mock/alumniData";

/**
 * ResumeUpload — drag-and-drop PDF upload with a multi-step parsing animation.
 *
 * Flow: idle → uploading (progress) → parsing (AI animation) → done (skills revealed)
 */

const PARSING_STEPS = [
  "Scanning document structure…",
  "Extracting work experience…",
  "Identifying skills & technologies…",
  "Matching to company requirements…",
  "Building your alumni recommendations…",
];

const SkillPill = ({ skill, delay }) => (
  <motion.span
    initial={{ opacity: 0, scale: 0.8, y: 6 }}
    animate={{ opacity: 1, scale: 1, y: 0 }}
    transition={{ delay, duration: 0.3 }}
    className="px-3 py-1 rounded-full text-xs font-semibold"
    style={{
      background: "rgba(245,158,11,0.1)",
      border: "1px solid rgba(245,158,11,0.25)",
      color: "#fbbf24",
    }}
  >
    {skill}
  </motion.span>
);

const ResumeUpload = () => {
  const { resumeStatus, resumeFileName, extractedSkills, extractedExperience, targetCompanies,
    setResumeStatus, setResumeData, resetResume } = useAlumniStore();

  const [isDragging, setIsDragging] = useState(false);
  const [progress, setProgress] = useState(0);
  const [parsingStep, setParsingStep] = useState(0);

  const simulateUpload = useCallback(async (fileName) => {
    setResumeStatus("uploading");
    setProgress(0);

    // Simulate upload progress
    for (let i = 0; i <= 100; i += 8) {
      await new Promise((r) => setTimeout(r, 60));
      setProgress(Math.min(i, 100));
    }

    setResumeStatus("parsing");

    // Simulate AI parsing steps
    for (let i = 0; i < PARSING_STEPS.length; i++) {
      setParsingStep(i);
      await new Promise((r) => setTimeout(r, 600));
    }

    setResumeData(
      fileName,
      MOCK_RESUME_SKILLS,
      MOCK_RESUME_EXPERIENCE,
      MOCK_RESUME_TARGET_COMPANIES
    );
    setResumeStatus("done");
  }, [setResumeStatus, setResumeData]);

  const handleDrop = useCallback((e) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer?.files?.[0] || e.target?.files?.[0];
    if (!file) return;
    simulateUpload(file.name);
  }, [simulateUpload]);

  const handleFileInput = useCallback((e) => {
    const file = e.target.files?.[0];
    if (file) simulateUpload(file.name);
  }, [simulateUpload]);

  // ── States ────────────────────────────────────────────────────────
  if (resumeStatus === "idle") {
    return (
      <div className="w-full max-w-2xl mx-auto">
        <label
          onDrop={handleDrop}
          onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
          onDragLeave={() => setIsDragging(false)}
          className="block cursor-pointer"
          htmlFor="resume-input"
        >
          <motion.div
            animate={{
              borderColor: isDragging ? "rgba(245,158,11,0.6)" : "rgba(255,255,255,0.1)",
              background: isDragging ? "rgba(245,158,11,0.05)" : "rgba(255,255,255,0.02)",
            }}
            transition={{ duration: 0.2 }}
            className="rounded-2xl border-2 border-dashed p-10 text-center"
          >
            <motion.div
              animate={{ y: isDragging ? -4 : 0, scale: isDragging ? 1.1 : 1 }}
              className="text-5xl mb-4"
            >
              📄
            </motion.div>
            <h3 className="text-white/70 font-semibold text-base mb-1">
              {isDragging ? "Drop your resume here" : "Upload your resume"}
            </h3>
            <p className="text-white/30 text-sm mb-4">
              Drag & drop a PDF or click to browse
            </p>
            <div
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold"
              style={{
                background: "rgba(245,158,11,0.12)",
                border: "1px solid rgba(245,158,11,0.3)",
                color: "#f59e0b",
              }}
            >
              Browse Files
            </div>
            <p className="text-white/15 text-xs mt-4">
              PDF · DOCX · Max 5MB · Your data stays private
            </p>
          </motion.div>
        </label>
        <input
          id="resume-input"
          type="file"
          accept=".pdf,.docx"
          className="hidden"
          onChange={handleFileInput}
        />
      </div>
    );
  }

  if (resumeStatus === "uploading") {
    return (
      <div className="w-full max-w-2xl mx-auto rounded-2xl border border-white/8 bg-white/2 p-8">
        <div className="flex items-center gap-3 mb-5">
          <span className="text-2xl">📄</span>
          <div>
            <p className="text-white/70 font-medium text-sm">{resumeFileName}</p>
            <p className="text-white/30 text-xs">Uploading…</p>
          </div>
        </div>
        <div className="h-1.5 bg-white/5 rounded-full overflow-hidden">
          <motion.div
            className="h-full rounded-full"
            style={{
              background: "linear-gradient(90deg, #f59e0b 0%, #fbbf24 100%)",
              width: `${progress}%`,
            }}
            transition={{ duration: 0.1 }}
          />
        </div>
        <p className="text-white/30 text-xs mt-2 text-right">{progress}%</p>
      </div>
    );
  }

  if (resumeStatus === "parsing") {
    return (
      <div className="w-full max-w-2xl mx-auto rounded-2xl border border-amber-500/20 bg-amber-500/3 p-8 text-center">
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ duration: 1.5, repeat: Infinity, ease: "linear" }}
          className="text-4xl mb-4 inline-block"
        >
          ⚙️
        </motion.div>
        <h3 className="text-white/70 font-semibold mb-3">AI is analysing your resume…</h3>
        <AnimatePresence mode="wait">
          <motion.p
            key={parsingStep}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className="text-amber-400/70 text-sm"
          >
            {PARSING_STEPS[parsingStep]}
          </motion.p>
        </AnimatePresence>
        <div className="flex justify-center gap-1 mt-5">
          {PARSING_STEPS.map((_, i) => (
            <div
              key={i}
              className="w-1.5 h-1.5 rounded-full transition-all duration-300"
              style={{ background: i <= parsingStep ? "#f59e0b" : "rgba(255,255,255,0.1)" }}
            />
          ))}
        </div>
      </div>
    );
  }

  // ── Done ──────────────────────────────────────────────────────────
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="w-full max-w-2xl mx-auto rounded-2xl border border-amber-500/20 bg-amber-500/3 p-7"
    >
      <div className="flex items-start justify-between mb-5">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-500/15 flex items-center justify-center text-xl">✅</div>
          <div>
            <p className="text-white/70 font-semibold text-sm">{resumeFileName}</p>
            <p className="text-amber-400/70 text-xs">Resume parsed successfully</p>
          </div>
        </div>
        <button
          onClick={resetResume}
          className="text-white/25 hover:text-white/50 text-xs transition-colors"
        >
          Upload new
        </button>
      </div>

      <div className="space-y-4">
        <div>
          <p className="text-white/40 text-xs uppercase tracking-wider font-bold mb-2">
            Extracted Skills
          </p>
          <div className="flex flex-wrap gap-2">
            {extractedSkills.map((s, i) => (
              <SkillPill key={s} skill={s} delay={i * 0.06} />
            ))}
          </div>
        </div>
        <div>
          <p className="text-white/40 text-xs uppercase tracking-wider font-bold mb-1">
            Experience
          </p>
          <p className="text-white/50 text-sm">{extractedExperience}</p>
        </div>
        <div className="flex items-center gap-2 pt-1">
          <span className="text-white/30 text-xs">Showing alumni at:</span>
          <span className="text-amber-400/80 text-xs font-semibold">
            {targetCompanies.length} matched companies
          </span>
        </div>
      </div>
    </motion.div>
  );
};

export default ResumeUpload;
