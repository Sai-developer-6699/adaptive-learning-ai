import React, { useEffect, useRef, useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { motion, useMotionValue, useTransform, AnimatePresence } from "framer-motion";
import { useAuth } from "../context/AuthContext";

/* ─── Particle Background ───────────────────────────────────────────────── */
const ParticleField = () => {
  const canvasRef = useRef(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    let raf;
    const particles = Array.from({ length: 55 }, () => ({
      x: Math.random() * window.innerWidth,
      y: Math.random() * window.innerHeight,
      r: Math.random() * 1.4 + 0.3,
      dx: (Math.random() - 0.5) * 0.25,
      dy: (Math.random() - 0.5) * 0.25,
      o: Math.random() * 0.25 + 0.05,
    }));

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener("resize", resize);

    const draw = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      particles.forEach((p) => {
        p.x += p.dx;
        p.y += p.dy;
        if (p.x < 0) p.x = canvas.width;
        if (p.x > canvas.width) p.x = 0;
        if (p.y < 0) p.y = canvas.height;
        if (p.y > canvas.height) p.y = 0;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255,255,255,${p.o})`;
        ctx.fill();
      });
      raf = requestAnimationFrame(draw);
    };
    draw();
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
    };
  }, []);
  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 pointer-events-none z-0"
      style={{ opacity: 0.5 }}
    />
  );
};

/* ─── Hero Card ─────────────────────────────────────────────────────────── */
const HeroCard = ({ card, index }) => {
  const navigate = useNavigate();
  const ref = useRef(null);
  const [hovered, setHovered] = useState(false);

  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const rotateX = useTransform(y, [-60, 60], [6, -6]);
  const rotateY = useTransform(x, [-60, 60], [-6, 6]);

  const handleMouseMove = (e) => {
    if (!ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    x.set(e.clientX - rect.left - rect.width / 2);
    y.set(e.clientY - rect.top - rect.height / 2);
  };
  const handleMouseLeave = () => {
    x.set(0);
    y.set(0);
    setHovered(false);
  };

  return (
    <motion.div
      ref={ref}
      className="relative cursor-pointer select-none"
      style={{ perspective: 1000 }}
      initial={{ opacity: 0, y: 40 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.65, delay: index * 0.12, ease: [0.16, 1, 0.3, 1] }}
      onMouseMove={handleMouseMove}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={handleMouseLeave}
      onClick={() => navigate(card.href)}
    >
      <motion.div
        animate={{
          y: hovered ? -10 : 0,
          scale: hovered ? 1.025 : 1,
        }}
        transition={{ type: "spring", stiffness: 300, damping: 22 }}
        className="relative rounded-[28px] overflow-hidden"
        // Card dimensions
        style={{
          rotateX,
          rotateY,
          transformStyle: "preserve-3d",
          minHeight: 420,
          width: "100%",
          maxWidth: 400,
          margin: "0 auto",
        }}
      >
        {/* Glass base */}
        <div
          className="absolute inset-0 rounded-[28px]"
          style={{
            background: `linear-gradient(145deg, ${card.bgFrom} 0%, ${card.bgTo} 100%)`,
            border: `1px solid ${card.borderColor}`,
            backdropFilter: "blur(24px)",
            WebkitBackdropFilter: "blur(24px)",
          }}
        />

        {/* Glow on hover */}
        <AnimatePresence>
          {hovered && (
            <motion.div
              className="absolute inset-0 rounded-[28px] pointer-events-none"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.3 }}
              style={{
                boxShadow: `0 0 60px 10px ${card.glowColor}, 0 30px 60px rgba(0,0,0,0.4)`,
              }}
            />
          )}
        </AnimatePresence>

        {/* Content */}
        <div className="relative z-10 flex flex-col h-full p-8" style={{ minHeight: 420 }}>
          {/* Hero illustration */}
          <div
            className="w-full rounded-2xl overflow-hidden mb-7 flex-shrink-0"
            style={{ height: 180 }}
          >
            <img
              src={card.image}
              alt={card.title}
              className="w-full h-full object-cover"
              style={{ filter: `saturate(1.1) brightness(0.92)` }}
            />
            {/* Image overlay for depth */}
            <div
              className="absolute inset-0 rounded-2xl"
              style={{
                background: `linear-gradient(to bottom, transparent 50%, ${card.bgFrom.replace("0.06", "0.8")} 100%)`,
              }}
            />
          </div>

          {/* Icon + Title */}
          <div className="flex items-center gap-3 mb-3">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center text-xl flex-shrink-0"
              style={{ background: card.iconBg }}
            >
              {card.icon}
            </div>
            <h2 className="text-white font-bold text-xl tracking-tight">{card.title}</h2>
          </div>

          {/* Description */}
          <p className="text-white/45 text-sm leading-relaxed mb-5">{card.description}</p>

          {/* Feature pills */}
          <div className="flex flex-wrap gap-2 mb-6 flex-1">
            {card.features.map((f) => (
              <span
                key={f}
                className="text-[11px] font-medium px-2.5 py-1 rounded-lg"
                style={{
                  background: card.pillBg,
                  color: card.pillColor,
                  border: `1px solid ${card.pillBorder}`,
                }}
              >
                {f}
              </span>
            ))}
          </div>

          {/* CTA */}
          <motion.div
            animate={{ opacity: hovered ? 1 : 0.7 }}
            className="flex items-center justify-between"
          >
            <span
              className="text-sm font-semibold flex items-center gap-2"
              style={{ color: card.accentColor }}
            >
              {card.cta}
              <motion.span
                animate={{ x: hovered ? 4 : 0 }}
                transition={{ type: "spring", stiffness: 400, damping: 20 }}
              >
                →
              </motion.span>
            </span>
            <div
              className="w-8 h-8 rounded-full flex items-center justify-center"
              style={{ background: card.iconBg }}
            >
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                <path
                  d="M2.5 7h9M8 3.5L11.5 7 8 10.5"
                  stroke={card.accentColor}
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
          </motion.div>
        </div>
      </motion.div>
    </motion.div>
  );
};

/* ─── Cards Config ───────────────────────────────────────────────────────── */
const CARDS = [
  {
    id: "learn",
    href: "/learn",
    icon: "🧠",
    title: "NeuroTutor",
    description:
      "Adaptive learning that evolves with you. Master every concept with AI-driven questions, spaced repetition, and Bloom's taxonomy tracking.",
    features: ["Adaptive Questions", "Mastery Tracking", "Spaced Repetition", "Concept Maps"],
    cta: "Continue Learning",
    image: "/learning_hero.png",
    accentColor: "#00f3ff",
    glowColor: "rgba(0,243,255,0.18)",
    bgFrom: "rgba(0,243,255,0.06)",
    bgTo: "rgba(0,60,120,0.15)",
    borderColor: "rgba(0,243,255,0.15)",
    iconBg: "rgba(0,243,255,0.12)",
    pillBg: "rgba(0,243,255,0.07)",
    pillColor: "#67e8f9",
    pillBorder: "rgba(0,243,255,0.15)",
  },
  {
    id: "interview",
    href: "/interview",
    icon: "🎙",
    title: "AI Interview",
    description:
      "Practice with a realistic 3D AI interviewer. Get instant feedback on technical depth, communication clarity, and confidence.",
    features: ["3D AI Interviewer", "Voice Analysis", "Real-time Feedback", "Session Reports"],
    cta: "Start Interview",
    image: "/interview_hero.png",
    accentColor: "#bc13fe",
    glowColor: "rgba(188,19,254,0.18)",
    bgFrom: "rgba(188,19,254,0.06)",
    bgTo: "rgba(80,0,120,0.15)",
    borderColor: "rgba(188,19,254,0.15)",
    iconBg: "rgba(188,19,254,0.12)",
    pillBg: "rgba(188,19,254,0.07)",
    pillColor: "#d946ef",
    pillBorder: "rgba(188,19,254,0.15)",
  },
  {
    id: "alumni",
    href: "/alumni",
    icon: "🤝",
    title: "Alumni Hub",
    description:
      "Upload your resume, match with alumni at top companies, and get direct referrals, mentorship, and insider interview tips.",
    features: ["Resume Matching", "Company Alumni", "Mentorship", "Referrals"],
    cta: "Explore Network",
    image: "/alumni_hero.png",
    accentColor: "#f59e0b",
    glowColor: "rgba(245,158,11,0.18)",
    bgFrom: "rgba(245,158,11,0.06)",
    bgTo: "rgba(120,60,0,0.15)",
    borderColor: "rgba(245,158,11,0.15)",
    iconBg: "rgba(245,158,11,0.12)",
    pillBg: "rgba(245,158,11,0.07)",
    pillColor: "#fbbf24",
    pillBorder: "rgba(245,158,11,0.15)",
  },
];

/* ─── Greeting ───────────────────────────────────────────────────────────── */
const getGreeting = () => {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
};

/* ─── Main Component ─────────────────────────────────────────────────────── */
const HubDashboard = () => {
  const { user, logout } = useAuth();
  const firstName = user?.name?.split(" ")[0] || user?.email?.split("@")[0] || "there";

  return (
    <div
      className="min-h-screen relative overflow-x-hidden"
      style={{
        background:
          "radial-gradient(ellipse 120% 60% at 20% -10%, rgba(0,243,255,0.05) 0%, transparent 60%), radial-gradient(ellipse 80% 50% at 80% 110%, rgba(188,19,254,0.06) 0%, transparent 60%), radial-gradient(ellipse 60% 40% at 50% 50%, rgba(245,158,11,0.03) 0%, transparent 70%), #07070f",
        fontFamily: "Inter, sans-serif",
      }}
    >
      {/* Subtle noise texture overlay */}
      <div
        className="fixed inset-0 pointer-events-none z-0 opacity-[0.025]"
        style={{
          backgroundImage:
            "url(\"data:image/svg+xml,%3Csvg viewBox='0 0 256 256' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noise'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noise)'/%3E%3C/svg%3E\")",
        }}
      />

      {/* Particles */}
      <ParticleField />

      {/* ── Nav ──────────────────────────────────────────────────────── */}
      <motion.nav
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="relative z-10 flex items-center justify-between px-8 py-5"
        style={{ borderBottom: "1px solid rgba(255,255,255,0.04)" }}
      >
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 bg-gradient-to-br from-cyan-400 to-blue-600 rounded-xl flex items-center justify-center text-black font-black text-sm">
            N
          </div>
          <span className="text-white/70 font-semibold text-sm tracking-tight">NeuroTutor</span>
        </div>
        <div className="flex items-center gap-4">
          <span className="text-white/25 text-xs font-mono hidden sm:block">
            {user?.email}
          </span>
          <button
            onClick={() => logout()}
            className="text-white/25 hover:text-white/60 text-xs transition-colors px-3 py-1.5 rounded-lg hover:bg-white/5"
          >
            Sign out
          </button>
        </div>
      </motion.nav>

      {/* ── Hero greeting ───────────────────────────────────────────── */}
      <div className="relative z-10 text-center pt-16 pb-14 px-4">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.05, ease: [0.16, 1, 0.3, 1] }}
        >
          <p className="text-white/35 text-sm font-medium mb-2 tracking-wide">
            {getGreeting()}, {firstName} 👋
          </p>
          <h1 className="text-3xl sm:text-4xl font-black text-white tracking-tight leading-tight">
            Continue your
            <br />
            <span
              className="text-transparent bg-clip-text"
              style={{
                backgroundImage:
                  "linear-gradient(90deg, #00f3ff 0%, #bc13fe 50%, #f59e0b 100%)",
              }}
            >
              placement journey
            </span>
          </h1>
        </motion.div>
      </div>

      {/* ── Three hero cards ────────────────────────────────────────── */}
      <div className="relative z-10 px-4 sm:px-8 pb-20 max-w-[1280px] mx-auto">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 lg:gap-8 items-start">
          {CARDS.map((card, i) => (
            <HeroCard key={card.id} card={card} index={i} />
          ))}
        </div>
      </div>

      {/* ── Bottom whisper ──────────────────────────────────────────── */}
      <motion.p
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.8 }}
        className="relative z-10 text-center text-white/15 text-xs pb-8 tracking-wide"
      >
        Built for the AI Championship Cup · 2026
      </motion.p>
    </div>
  );
};

export default HubDashboard;
