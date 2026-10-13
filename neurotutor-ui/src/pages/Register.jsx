import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion as Motion } from "framer-motion";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { useAuth } from "../context/AuthContext";

const QUEST_PREVIEW = [
  { num: "01", title: "LEARNING ROOM", reward: "+25 XP / Q", active: true },
  { num: "02", title: "AI INTERVIEW", reward: "+100 XP", active: false },
  { num: "03", title: "ALUMNI HUB", reward: "REFERRALS", active: false },
];

export default function Register() {
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    password: "",
  });
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [infoMsg, setInfoMsg] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const { register } = useAuth();
  const navigate = useNavigate();

  const handleChange = (e) => {
    setFormData((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setInfoMsg("");

    if (formData.password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }

    setIsLoading(true);
    try {
      await register({
        ...formData,
        password_confirm: formData.password,
      });
      navigate("/dashboard");
    } catch (err) {
      const data = err.response?.data;
      const msg =
        data?.email?.[0] ||
        data?.password?.[0] ||
        data?.name?.[0] ||
        data?.non_field_errors?.[0] ||
        data?.detail ||
        "Registration failed. Please check your details.";
      setError(msg);
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSocialNotice = (provider) => {
    setError("");
    setInfoMsg(`${provider} sign-up is coming soon. Please register with your email below.`);
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-2 font-sans bg-[#F8F8FC] text-[#0D111E]">
      {/* ── Left Cobalt Showcase Panel ── */}
      <div className="bg-[#162BF5] text-white border-b-2 lg:border-b-0 lg:border-r-2 border-[#0D111E] p-6 sm:p-10 flex flex-col justify-between min-h-[440px] lg:min-h-screen">
        {/* Top Brand + Free Badge */}
        <div className="flex items-center justify-between gap-3">
          <Link to="/" className="flex items-center gap-3 group">
            <div className="w-8 h-8 bg-[#C9F61C] border-2 border-[#0D111E] flex items-center justify-center font-pixel text-sm text-[#0D111E] shadow-[2px_2px_0_#0D111E] group-hover:translate-x-[-1px] group-hover:translate-y-[-1px] transition-transform">
              N
            </div>
            <span className="font-pixel text-sm tracking-wider text-white">
              NEUROTUTOR
            </span>
          </Link>

          <span className="bg-[#C9F61C] text-[#0D111E] border-2 border-[#0D111E] font-pixel text-[9px] px-2.5 py-1 tracking-wider">
            FREE TO START
          </span>
        </div>

        {/* Center Pitch + Hannah / 3-Stage Preview Card */}
        <Motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
          className="my-10 lg:my-auto max-w-lg space-y-6"
        >
          <div className="space-y-3">
            <div className="font-pixel text-[10px] text-[#C9F61C] tracking-wider uppercase">
              3-STAGE PLACEMENT SYSTEM
            </div>
            <h1 className="font-arcade font-bold text-4xl sm:text-5xl leading-[1.02] tracking-tight uppercase text-white">
              TURN PREP
              <br />
              INTO A QUEST.
            </h1>
            <p className="text-sm sm:text-base text-white/85 leading-relaxed max-w-md">
              Master core CS concepts, practice live with Daniel your 3D AI
              interviewer, and match with alumni at top engineering teams.
            </p>
          </div>

          {/* Hannah + 3-Stage Card */}
          <div className="bg-white text-[#0D111E] border-2 border-[#0D111E] shadow-[6px_6px_0_#0D111E] p-5">
            <div className="flex items-center gap-3.5 mb-4">
              <div className="w-11 h-11 border-2 border-[#0D111E] overflow-hidden bg-[#F2F3FA] flex-shrink-0">
                <img
                  src="/digital-human/avatars/ai_recruiter_avatar.png"
                  alt="Daniel • AI Interviewer"
                  className="w-full h-full object-cover object-top"
                />
              </div>
              <div>
                <div className="font-arcade font-bold text-base text-[#0D111E]">
                  Daniel • AI Interviewer
                </div>
                <div className="font-pixel text-[9px] text-[#4B5568] tracking-wider">
                  READY FOR YOUR FIRST MOCK
                </div>
              </div>
            </div>

            <div className="space-y-2">
              {QUEST_PREVIEW.map((item) => (
                <div
                  key={item.num}
                  className={`flex items-center justify-between px-3 py-2 border-2 border-[#0D111E] font-pixel text-[10px] ${
                    item.active ? "bg-[#C9F61C]" : "bg-[#F8F9FE]"
                  }`}
                >
                  <span>
                    {item.num} · {item.title}
                  </span>
                  <span>{item.reward}</span>
                </div>
              ))}
            </div>
          </div>
        </Motion.div>

        <div className="flex items-center justify-between font-pixel text-[9px] text-white/90 tracking-wider">
          <span>FIRST QUEST IN 5 MINUTES</span>
          <span>+50 XP WELCOME</span>
        </div>
      </div>

      {/* ── Right Form Panel ── */}
      <div className="flex flex-col p-6 sm:p-10 min-h-screen">
        {/* Top-right Sign In Link */}
        <div className="flex justify-end mb-6">
          <Link
            to="/login"
            className="font-pixel text-[10px] tracking-wider text-[#0D111E] underline underline-offset-4 hover:text-[#162BF5]"
          >
            SIGN IN
          </Link>
        </div>

        {/* Centered Register Card */}
        <Motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.06 }}
          className="w-full max-w-md mx-auto my-auto bg-white border-2 border-[#0D111E] shadow-[6px_6px_0_#0D111E] p-6 sm:p-8"
        >
          <div className="inline-block bg-[#C9F61C] text-[#0D111E] border border-[#0D111E] font-pixel text-[9px] px-2.5 py-1 tracking-wider mb-4">
            NEW PLAYER · +50 XP BONUS
          </div>

          <h2 className="font-arcade font-bold text-3xl leading-[1.05] uppercase text-[#0D111E] mb-2">
            CREATE YOUR
            <br />
            FREE ACCOUNT
          </h2>

          <p className="text-xs sm:text-sm text-[#4B5568] leading-relaxed mb-6">
            Start your placement quest in five minutes—adaptive study, AI
            interviews, and alumni referrals.
          </p>

          {/* Social Buttons */}
          <div className="grid grid-cols-2 gap-3 mb-5">
            <button
              type="button"
              onClick={() => handleSocialNotice("Google")}
              className="flex items-center justify-center gap-2 py-2.5 bg-white border-2 border-[#0D111E] shadow-[3px_3px_0_#0D111E] hover:bg-[#F2F3FA] font-pixel text-[10px] text-[#0D111E] transition-colors"
            >
              <span className="font-sans font-bold text-sm">G</span>
              <span>GOOGLE</span>
            </button>
            <button
              type="button"
              onClick={() => handleSocialNotice("GitHub")}
              className="flex items-center justify-center gap-2 py-2.5 bg-white border-2 border-[#0D111E] shadow-[3px_3px_0_#0D111E] hover:bg-[#F2F3FA] font-pixel text-[10px] text-[#0D111E] transition-colors"
            >
              <svg viewBox="0 0 16 16" className="w-3.5 h-3.5 fill-current" aria-hidden="true">
                <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
              </svg>
              <span>GITHUB</span>
            </button>
          </div>

          {/* Divider */}
          <div className="flex items-center gap-3 mb-5">
            <div className="h-[1px] flex-1 bg-[#D6DBE8]" />
            <span className="font-pixel text-[9px] text-[#64748B] tracking-wider">
              OR REGISTER WITH EMAIL
            </span>
            <div className="h-[1px] flex-1 bg-[#D6DBE8]" />
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="p-3 border-2 border-[#0D111E] bg-[#FEE2E2] text-[#991B1B] text-xs font-semibold">
                {error}
              </div>
            )}
            {infoMsg && (
              <div className="p-3 border-2 border-[#0D111E] bg-[#EEF1FD] text-[#0D111E] text-xs font-medium">
                {infoMsg}
              </div>
            )}

            <div>
              <label
                htmlFor="name"
                className="block font-pixel text-[9px] text-[#0D111E] tracking-wider mb-1.5"
              >
                FULL NAME
              </label>
              <input
                id="name"
                name="name"
                type="text"
                placeholder="Aarav Kulkarni"
                value={formData.name}
                onChange={handleChange}
                required
                className="w-full px-3.5 py-2.5 bg-[#F2F3FA] border-2 border-[#0D111E] text-sm text-[#0D111E] placeholder-[#8A94A8] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#162BF5]/30"
              />
            </div>

            <div>
              <label
                htmlFor="email"
                className="block font-pixel text-[9px] text-[#0D111E] tracking-wider mb-1.5"
              >
                EMAIL ADDRESS
              </label>
              <input
                id="email"
                name="email"
                type="email"
                placeholder="aarav@university.edu"
                value={formData.email}
                onChange={handleChange}
                required
                className="w-full px-3.5 py-2.5 bg-[#F2F3FA] border-2 border-[#0D111E] text-sm text-[#0D111E] placeholder-[#8A94A8] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#162BF5]/30"
              />
            </div>

            <div>
              <label
                htmlFor="password"
                className="block font-pixel text-[9px] text-[#0D111E] tracking-wider mb-1.5"
              >
                PASSWORD
              </label>
              <div className="relative">
                <input
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  placeholder="Create a strong password"
                  value={formData.password}
                  onChange={handleChange}
                  required
                  minLength={8}
                  className="w-full px-3.5 py-2.5 pr-10 bg-[#F2F3FA] border-2 border-[#0D111E] text-sm text-[#0D111E] placeholder-[#8A94A8] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#162BF5]/30"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#4B5568] hover:text-[#0D111E]"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <p className="text-[11px] text-[#64748B] mt-1.5">
                Use at least 8 characters.
              </p>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-3.5 bg-[#162BF5] text-white border-2 border-[#0D111E] shadow-[4px_4px_0_#0D111E] hover:shadow-[2px_2px_0_#0D111E] hover:translate-x-[2px] hover:translate-y-[2px] disabled:opacity-60 transition-all font-pixel text-[11px] tracking-wider flex items-center justify-center gap-2"
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>CREATING ACCOUNT...</span>
                </>
              ) : (
                <span>CREATE FREE ACCOUNT →</span>
              )}
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-[#E2E6F2] text-center text-xs text-[#4B5568]">
            Already have an account?{" "}
            <Link
              to="/login"
              className="font-pixel text-[10px] text-[#162BF5] hover:underline ml-1"
            >
              SIGN IN
            </Link>
          </div>
        </Motion.div>
      </div>
    </div>
  );
}
