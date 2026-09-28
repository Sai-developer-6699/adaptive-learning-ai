import React from "react";

const PALETTE = [
  "bg-[#C9F61C] text-[#0D111E]",
  "bg-[#162BF5] text-white",
  "bg-[#E9ECFA] text-[#0D111E]",
  "bg-[#D1F4E0] text-[#0D111E]",
  "bg-[#FFDFBF] text-[#0D111E]",
];

function getInitials(name = "") {
  const parts = String(name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "NT";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function pickTone(name = "") {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) {
    hash = (hash * 31 + name.charCodeAt(i)) % 997;
  }
  return PALETTE[Math.abs(hash) % PALETTE.length];
}

export default function MonogramAvatar({ name = "", className = "w-11 h-11 text-xs" }) {
  const initials = getInitials(name);
  const tone = pickTone(name);

  return (
    <div
      aria-label={name || "Avatar"}
      className={`border-2 border-[#0D111E] flex items-center justify-center font-pixel select-none flex-shrink-0 ${tone} ${className}`}
    >
      {initials}
    </div>
  );
}
