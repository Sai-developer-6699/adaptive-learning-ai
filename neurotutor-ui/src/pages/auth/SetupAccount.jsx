import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Eye, EyeOff, Loader2, ShieldCheck } from "lucide-react";
import { authAPI } from "../../services/api";
import { useAuth } from "../../context/AuthContext";

export default function SetupAccount() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token") || "";
  const navigate = useNavigate();
  const { setSession } = useAuth();

  const [checking, setChecking] = useState(true);
  const [inviteInfo, setInviteInfo] = useState(null);
  const [error, setError] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!token) {
      setError("Missing invite token in URL.");
      setChecking(false);
      return;
    }
    authAPI
      .inspectInvite(token)
      .then((res) => {
        setInviteInfo(res.data);
      })
      .catch((err) => {
        setError(err.response?.data?.error || "Invite link is invalid or expired.");
      })
      .finally(() => setChecking(false));
  }, [token]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await authAPI.acceptInvite({
        token,
        password,
        password_confirm: confirm,
      });
      const { user, tokens } = res.data;
      if (setSession) {
        setSession(user, tokens);
      }
      if (user?.effective_role === "teacher" || user?.role === "teacher" || user?.is_staff) {
        navigate("/teacher");
      } else if (user?.effective_role === "alumni" || user?.role === "alumni") {
        navigate("/mentor");
      } else {
        navigate("/dashboard");
      }
    } catch (err) {
      setError(err.response?.data?.error || "Could not activate account.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-2 font-sans bg-[#F8F8FC] text-[#0D111E]">
      {/* Left Cobalt Panel */}
      <div className="bg-[#162BF5] text-white border-b-2 lg:border-b-0 lg:border-r-2 border-[#0D111E] p-6 sm:p-10 flex flex-col justify-between">
        <div className="flex items-center justify-between gap-3">
          <Link to="/" className="flex items-center gap-3">
            <div className="w-8 h-8 bg-[#C9F61C] border-2 border-[#0D111E] flex items-center justify-center font-pixel text-sm text-[#0D111E] shadow-[2px_2px_0_#0D111E]">
              N
            </div>
            <span className="font-pixel text-sm tracking-wider text-white">NEUROTUTOR</span>
          </Link>
          <span className="bg-[#C9F61C] text-[#0D111E] border-2 border-[#0D111E] font-pixel text-[9px] px-2.5 py-1">
            INVITE ACTIVATION
          </span>
        </div>

        <div className="my-10 lg:my-auto max-w-lg space-y-4">
          <div className="font-pixel text-[10px] text-[#C9F61C] tracking-wider">
            SECURE ONBOARDING
          </div>
          <h1 className="font-arcade font-bold text-4xl sm:text-5xl leading-[1.04] uppercase">
            ACTIVATE YOUR PORTAL.
          </h1>
          <p className="text-sm text-white/85 leading-relaxed">
            Set your personal password using your one-time institutional invite link to access
            your Teacher Moderation Desk or Alumni Mentorship Portal.
          </p>
        </div>

        <div className="font-pixel text-[9px] text-white/75 tracking-wider">
          ONE-TIME TOKEN · 72H EXPIRY · ROLE-LOCKED
        </div>
      </div>

      {/* Right Setup Card */}
      <div className="flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md bg-white border-2 border-[#0D111E] shadow-[8px_8px_0_#0D111E] p-7 space-y-5">
          <div className="inline-flex items-center gap-2 bg-[#162BF5] text-white border border-[#0D111E] px-2.5 py-1 font-pixel text-[9px]">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>ACCOUNT SETUP</span>
          </div>

          {checking ? (
            <div className="py-10 text-center font-pixel text-xs text-[#4B5568]">
              VERIFYING INVITE LINK...
            </div>
          ) : error && !inviteInfo ? (
            <div className="space-y-4">
              <div className="bg-[#FEE2E2] border-2 border-[#0D111E] p-3 text-xs text-[#991B1B] font-semibold">
                {error}
              </div>
              <Link
                to="/login"
                className="inline-block px-4 py-2 bg-[#162BF5] text-white border-2 border-[#0D111E] font-pixel text-[10px]"
              >
                BACK TO SIGN IN
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <h2 className="font-arcade font-bold text-2xl uppercase">
                  WELCOME, {inviteInfo?.name?.toUpperCase()}
                </h2>
                <p className="text-xs text-[#4B5568] mt-1 font-mono">
                  {inviteInfo?.email} · ROLE: {String(inviteInfo?.role || "").toUpperCase()}
                  {inviteInfo?.department_or_company
                    ? ` · ${inviteInfo.department_or_company}`
                    : ""}
                </p>
              </div>

              {error && (
                <div className="bg-[#FEE2E2] border-2 border-[#0D111E] p-2.5 text-xs text-[#991B1B]">
                  {error}
                </div>
              )}

              <div>
                <label className="block font-pixel text-[9px] text-[#0D111E] mb-1.5">
                  CHOOSE PASSWORD (MIN 8 CHARS)
                </label>
                <div className="relative">
                  <input
                    required
                    type={showPw ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter new password"
                    className="w-full px-3 py-2.5 pr-10 border-2 border-[#0D111E] bg-[#F4F6FD] text-sm focus:outline-none focus:bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw(!showPw)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#4B5568]"
                  >
                    {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block font-pixel text-[9px] text-[#0D111E] mb-1.5">
                  CONFIRM PASSWORD
                </label>
                <input
                  required
                  type={showPw ? "text" : "password"}
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  placeholder="Re-enter password"
                  className="w-full px-3 py-2.5 border-2 border-[#0D111E] bg-[#F4F6FD] text-sm focus:outline-none focus:bg-white"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 bg-[#162BF5] text-white border-2 border-[#0D111E] shadow-[4px_4px_0_#0D111E] font-pixel text-[10px] flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{submitting ? "ACTIVATING..." : "SET PASSWORD & ENTER PORTAL →"}</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
