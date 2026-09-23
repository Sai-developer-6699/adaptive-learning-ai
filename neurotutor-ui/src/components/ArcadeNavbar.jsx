import React from "react";
import { Link, useNavigate } from "react-router-dom";
import { Zap, LogOut } from "lucide-react";

const ArcadeNavbar = ({
  activeTab = "dashboard",
  user,
  xp = 0,
  onLogout,
  rightExtra = null,
  customNavItems = null,
  onTabSelect = null,
  hideXpBadge = false,
  hideUserChip = false,
  rightBadge = null,
}) => {
  const navigate = useNavigate();

  const displayName =
    user?.name?.trim() || user?.email?.split("@")[0] || "Player";
  const firstName = displayName.split(" ")[0];
  const initials = displayName
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join("") || "NT";

  const navItems = customNavItems || [
    { id: "dashboard", label: "DASHBOARD", to: "/dashboard" },
    { id: "learn", label: "LEARNING ROOM", to: "/learn" },
    { id: "interview", label: "AI INTERVIEW", to: "/interview" },
    { id: "alumni", label: "ALUMNI HUB", to: "/alumni" },
  ];

  const handleLogout = () => {
    if (onLogout) onLogout();
    navigate("/login");
  };

  return (
    <header className="sticky top-0 z-50 bg-white border-b-2 border-[#0D111E]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
        {/* Left: Logo + Nav Tabs */}
        <div className="flex items-center gap-4 lg:gap-7">
          <Link to="/" className="flex items-center gap-2.5 group flex-shrink-0">
            <div className="w-8 h-8 bg-[#162BF5] border-2 border-[#0D111E] flex items-center justify-center text-white font-pixel text-sm shadow-[2px_2px_0_#0D111E] group-hover:translate-x-[-1px] group-hover:translate-y-[-1px] transition-transform">
              N
            </div>
            <span className="font-pixel text-xs sm:text-sm tracking-wider text-[#0D111E]">
              NEUROTUTOR
            </span>
          </Link>

          <nav className="hidden md:flex items-center gap-1.5 lg:gap-2">
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              const cls = `px-3 py-1.5 font-pixel text-[10px] tracking-wider transition-all ${
                isActive
                  ? "bg-[#C9F61C] text-[#0D111E] border-2 border-[#0D111E] shadow-[2px_2px_0_#0D111E]"
                  : "text-[#0D111E]/75 hover:text-[#162BF5] border-2 border-transparent"
              }`;
              if (onTabSelect) {
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onTabSelect(item.id)}
                    className={cls}
                  >
                    {item.label}
                  </button>
                );
              }
              return (
                <Link key={item.id} to={item.to} className={cls}>
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Right: XP Badge / Custom Badge + User + Sign out */}
        <div className="flex items-center gap-2.5 sm:gap-3">
          {rightExtra}
          {rightBadge}

          {!hideXpBadge && (
            <div className="bg-[#C9F61C] border-2 border-[#0D111E] shadow-[2px_2px_0_#0D111E] px-2.5 sm:px-3 py-1 flex items-center gap-1.5 font-pixel text-[10px] sm:text-[11px] text-[#0D111E]">
              <Zap className="w-3.5 h-3.5 fill-[#0D111E]" />
              <span className="tabular-nums">{Number(xp || 0).toLocaleString()} XP</span>
            </div>
          )}

          {!hideUserChip && (
            <div className="hidden sm:flex items-center gap-2 border-2 border-[#0D111E] bg-white px-2 py-1 shadow-[2px_2px_0_#0D111E]">
              <span className="bg-[#F2F3FA] border border-[#0D111E] px-1.5 py-0.5 font-pixel text-[10px] text-[#0D111E]">
                {initials}
              </span>
              <span className="text-xs font-semibold text-[#0D111E] max-w-[90px] truncate">
                {firstName}
              </span>
            </div>
          )}

          <button
            type="button"
            onClick={handleLogout}
            title="Sign out"
            className="p-2 bg-white border-2 border-[#0D111E] shadow-[2px_2px_0_#0D111E] hover:bg-[#FEE2E2] text-[#0D111E] transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Mobile Nav Bar */}
      <div className="md:hidden border-t border-[#0D111E]/15 px-3 py-2 flex items-center gap-2 overflow-x-auto bg-[#F8F9FE]">
        {navItems.map((item) => {
          const isActive = activeTab === item.id;
          const cls = `px-2.5 py-1 font-pixel text-[9px] tracking-wider whitespace-nowrap ${
            isActive
              ? "bg-[#C9F61C] text-[#0D111E] border-2 border-[#0D111E]"
              : "text-[#0D111E]/75 border border-[#0D111E]/20 bg-white"
          }`;
          if (onTabSelect) {
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onTabSelect(item.id)}
                className={cls}
              >
                {item.label}
              </button>
            );
          }
          return (
            <Link key={item.id} to={item.to} className={cls}>
              {item.label}
            </Link>
          );
        })}
      </div>
    </header>
  );
};

export default ArcadeNavbar;
