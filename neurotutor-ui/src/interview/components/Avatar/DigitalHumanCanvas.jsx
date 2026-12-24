import React, { Component, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Environment, Lightformer, useGLTF } from "@react-three/drei";
import * as THREE from "three";
import useInterviewStore from "../../stores/interviewStore";
import { useAuth } from "../../../context/AuthContext";
import { createInterviewerFaceController } from "./interviewer_lipsync";

const MODEL_URL = "/models/interview_lipsync_complete.glb";

const LOADING_STEPS = [
  "Preparing Interview Studio…",
  "Loading Daniel 3D Rig…",
  "Calibrating Audio & Framing…",
  "Ready!",
];

class WebGLErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

const CanvasPreloader = ({ currentStep }) => (
  <div className="w-full max-w-md bg-white border-2 border-[#0D111E] shadow-[6px_6px_0_#0D111E] p-6 flex flex-col items-center gap-5 my-8">
    <div className="w-14 h-14 bg-[#C9F61C] border-2 border-[#0D111E] shadow-[3px_3px_0_#0D111E] flex items-center justify-center text-2xl">
      🎙
    </div>
    <div className="w-full space-y-2.5">
      {LOADING_STEPS.slice(0, 3).map((step, idx) => {
        const isCompleted = currentStep > idx;
        const isActive = currentStep === idx;
        return (
          <div key={idx} className="flex items-center gap-3">
            <div
              className={`w-5 h-5 border-2 border-[#0D111E] flex items-center justify-center font-pixel text-[9px] ${
                isCompleted
                  ? "bg-[#C9F61C] text-[#0D111E]"
                  : isActive
                    ? "bg-[#162BF5] text-white"
                    : "bg-[#F2F3FA] text-transparent"
              }`}
            >
              {isCompleted ? "✓" : isActive ? "●" : ""}
            </div>
            <span
              className={`text-xs font-semibold ${
                isCompleted
                  ? "text-[#4B5568]"
                  : isActive
                    ? "text-[#0D111E]"
                    : "text-[#94A3B8]"
              }`}
            >
              {step}
            </span>
          </div>
        );
      })}
    </div>
  </div>
);

function InterviewerGLBRig({ onFirstFrame }) {
  const voiceState = useInterviewStore((s) => s.voiceState);
  const audioLevel = useInterviewStore((s) => s.audioLevel);
  const speechPlayback = useInterviewStore((s) => s.speechPlayback);

  const { scene } = useGLTF(MODEL_URL);
  const groupRef = useRef(null);
  const hasNotifiedReadyRef = useRef(false);
  const face = useMemo(() => createInterviewerFaceController(scene, 16), [scene]);

  // Compute exact geometric centering & uniform normalization so hands/torso never clip
  const { centeredOffset, normScale } = useMemo(() => {
    const box = new THREE.Box3().setFromObject(scene);
    const center = new THREE.Vector3();
    const size = new THREE.Vector3();
    box.getCenter(center);
    box.getSize(size);
    const maxDim = Math.max(size.x, size.y, size.z) || 1;
    const scale = 1.0 / maxDim;
    // Inner child is rotated -90 deg around Y (source +X -> world +Z, +Z -> -X)
    return {
      centeredOffset: [center.z * scale, -center.y * scale, -center.x * scale],
      normScale: scale,
    };
  }, [scene]);

  const blinkTimerRef = useRef({ nextAt: 2.5, blinkingUntil: 0 });
  const nodSmoothRef = useRef(0);

  useEffect(() => {
    try {
      if (voiceState === "listening") {
        face.setExpression("listening");
      } else if (voiceState === "thinking") {
        face.setExpression("thinking");
      } else if (voiceState === "speaking") {
        face.setExpression("friendly");
      } else {
        face.setExpression("friendly");
      }
    } catch {
      // Ignore unknown preset
    }
  }, [face, voiceState]);

  useFrame((state, delta) => {
    if (!hasNotifiedReadyRef.current) {
      hasNotifiedReadyRef.current = true;
      onFirstFrame?.();
    }

    const t = state.clock.elapsedTime;

    if (groupRef.current) {
      const breath = Math.sin(t * 1.45) * 0.006;
      const clampedDelta = Math.min(delta, 0.05);

      if (voiceState === "speaking") {
        // Conversational nod & gentle gesture cadence synced to voice energy
        const targetNod = Math.sin(t * 3.1) * 0.02 + Math.min(audioLevel, 0.5) * 0.045;
        nodSmoothRef.current = THREE.MathUtils.lerp(nodSmoothRef.current, targetNod, clampedDelta * 8);
        groupRef.current.position.x = centeredOffset[0] + Math.sin(t * 0.7) * 0.012;
        groupRef.current.position.y = centeredOffset[1] + breath + Math.abs(Math.sin(t * 1.9)) * 0.005;
        groupRef.current.position.z = centeredOffset[2] + 0.02;
        groupRef.current.rotation.y = Math.sin(t * 0.75) * 0.055;
        groupRef.current.rotation.x = nodSmoothRef.current;
        groupRef.current.rotation.z = Math.sin(t * 0.55) * 0.02;
      } else if (voiceState === "listening") {
        // Attentive forward lean & slow affirming micro-nods
        groupRef.current.position.x = THREE.MathUtils.lerp(groupRef.current.position.x, centeredOffset[0], clampedDelta * 4);
        groupRef.current.position.y = centeredOffset[1] + breath;
        groupRef.current.position.z = THREE.MathUtils.lerp(groupRef.current.position.z, centeredOffset[2] + 0.045, clampedDelta * 3);
        groupRef.current.rotation.y = Math.sin(t * 0.55) * 0.03;
        groupRef.current.rotation.x = 0.035 + Math.max(0, Math.sin(t * 1.6)) * 0.018;
        groupRef.current.rotation.z = Math.sin(t * 0.4) * 0.012;
      } else if (voiceState === "thinking") {
        // Subtle contemplative angle while Groq evaluates
        groupRef.current.position.x = centeredOffset[0];
        groupRef.current.position.y = centeredOffset[1] + breath * 0.7;
        groupRef.current.position.z = centeredOffset[2];
        groupRef.current.rotation.y = -0.065 + Math.sin(t * 0.5) * 0.025;
        groupRef.current.rotation.x = -0.025;
        groupRef.current.rotation.z = 0.022;
      } else {
        // Calm idle interview posture
        groupRef.current.position.x = centeredOffset[0] + Math.sin(t * 0.35) * 0.005;
        groupRef.current.position.y = centeredOffset[1] + breath;
        groupRef.current.position.z = centeredOffset[2];
        groupRef.current.rotation.y = Math.sin(t * 0.45) * 0.035;
        groupRef.current.rotation.x = Math.sin(t * 0.35) * 0.012;
        groupRef.current.rotation.z = Math.sin(t * 0.3) * 0.008;
      }
    }

    // Periodic eye blink
    const bt = blinkTimerRef.current;
    if (t >= bt.nextAt) {
      bt.blinkingUntil = t + 0.14;
      bt.nextAt = t + 2.8 + Math.random() * 2.5;
    }
    if (t <= bt.blinkingUntil) {
      face.setBlink(1, 1);
    } else {
      face.setBlink(0, 0);
    }

    // Lip-sync
    if (voiceState === "speaking") {
      if (speechPlayback?.visemes?.length) {
        const elapsedMs = performance.now() - speechPlayback.startPerfMs;
        face.applyVisemeEvents(speechPlayback.visemes, elapsedMs);
      } else if (audioLevel > 0.04) {
        face.setVisemeName(audioLevel > 0.32 ? "viseme_aa" : "viseme_E");
      } else {
        face.setVisemeName("viseme_sil");
      }
    } else {
      face.resetSpeech();
    }

    face.update(delta);
  });

  return (
    <group ref={groupRef} position={centeredOffset}>
      <group rotation={[0, -Math.PI / 2, 0]} scale={normScale}>
        <primitive object={scene} dispose={null} />
      </group>
    </group>
  );
}

useGLTF.preload(MODEL_URL);

const PortraitFallback = () => (
  <img
    src="/digital-human/avatars/ai_recruiter_avatar.png"
    alt="Daniel, AI Interviewer"
    className="w-full h-full object-contain select-none pointer-events-none"
  />
);

const getUserMonogramAndName = (user) => {
  const rawName = (user?.full_name || user?.name || "").trim();
  if (rawName) {
    const parts = rawName.split(/\s+/).filter(Boolean);
    const initials =
      parts.length >= 2
        ? `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
        : parts[0].slice(0, 2).toUpperCase();
    return { initials, firstName: parts[0].toUpperCase() };
  }
  const emailName = (user?.email || "YOU").split("@")[0].replace(/[^a-zA-Z0-9]/g, "");
  return {
    initials: (emailName.slice(0, 2) || "YU").toUpperCase(),
    firstName: (emailName.slice(0, 10) || "YOU").toUpperCase(),
  };
};

const CandidatePiP = ({ isCameraOn, isListening, user }) => {
  const videoRef = useRef(null);
  const [camError, setCamError] = useState(false);
  const { initials, firstName } = useMemo(() => getUserMonogramAndName(user), [user]);
  const hasMediaApi = typeof navigator !== "undefined" && Boolean(navigator.mediaDevices?.getUserMedia);
  const showCamError = isCameraOn && (!hasMediaApi || camError);

  useEffect(() => {
    let stream = null;
    let cancelled = false;

    if (!isCameraOn) {
      if (videoRef.current) videoRef.current.srcObject = null;
      return;
    }

    if (!hasMediaApi) {
      return;
    }

    navigator.mediaDevices
      .getUserMedia({ video: { width: 320, height: 240 }, audio: false })
      .then((mediaStream) => {
        if (cancelled) {
          mediaStream.getTracks().forEach((t) => t.stop());
          return;
        }
        stream = mediaStream;
        setCamError(false);
        if (videoRef.current) {
          videoRef.current.srcObject = mediaStream;
        }
      })
      .catch(() => {
        if (!cancelled) setCamError(true);
      });

    return () => {
      cancelled = true;
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
      }
    };
  }, [isCameraOn, hasMediaApi]);

  return (
    <div className="w-32 sm:w-40 bg-white border-2 border-[#0D111E] shadow-[4px_4px_0_#0D111E] p-1.5 z-20 select-none">
      <div className="relative h-20 sm:h-24 w-full border border-[#0D111E] bg-[#162BF5] overflow-hidden flex flex-col items-center justify-center">
        {isCameraOn && !showCamError ? (
          <video
            ref={videoRef}
            autoPlay
            muted
            playsInline
            className="w-full h-full object-cover scale-x-[-1]"
          />
        ) : (
          <div className="flex flex-col items-center justify-center text-white">
            <span className="font-arcade font-bold text-xl tracking-wider">
              {initials}
            </span>
            <span className="font-pixel text-[8px] opacity-85 mt-0.5 tracking-wider">
              {showCamError ? "NO CAM" : "CAM OFF"}
            </span>
          </div>
        )}
      </div>

      <div className="mt-1 flex items-center justify-between px-0.5">
        <span className="font-pixel text-[8px] text-[#0D111E] truncate">
          YOU ({firstName})
        </span>
        <span
          className={`w-2 h-2 rounded-full border border-[#0D111E] ${
            isListening
              ? "bg-[#C9F61C] animate-pulse"
              : isCameraOn && !showCamError
                ? "bg-[#10B981]"
                : "bg-[#94A3B8]"
          }`}
        />
      </div>
    </div>
  );
};

const DigitalHumanCanvas = () => {
  const { user } = useAuth();
  const voiceState = useInterviewStore((s) => s.voiceState);
  const setAvatarLoadStatus = useInterviewStore((s) => s.setAvatarLoadStatus);
  const audioLevel = useInterviewStore((s) => s.audioLevel);
  const isCameraOn = useInterviewStore((s) => s.isCameraOn);
  const questions = useInterviewStore((s) => s.questions);
  const currentIndex = useInterviewStore((s) => s.currentQuestionIndex);
  const acknowledgmentText = useInterviewStore((s) => s.acknowledgmentText);

  const [loadStep, setLoadStep] = useState(0);
  const [isReady, setIsReady] = useState(false);

  const currentQ = questions[currentIndex];

  useEffect(() => {
    setAvatarLoadStatus("loading");
    const t1 = setTimeout(() => setLoadStep(1), 250);
    const t2 = setTimeout(() => setLoadStep(2), 700);
    // Safety fallback only if WebGL fails to fire first frame
    const fallbackTimer = setTimeout(() => {
      setLoadStep(3);
      setIsReady(true);
      setAvatarLoadStatus("success");
    }, 10000);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(fallbackTimer);
    };
  }, [setAvatarLoadStatus]);

  const handleAvatarReady = useCallback(() => {
    setLoadStep(3);
    setIsReady(true);
    setAvatarLoadStatus("success");
  }, [setAvatarLoadStatus]);

  const phaseMeta = (() => {
    switch (voiceState) {
      case "speaking":
        return { key: "speaking", label: "DANIEL · SPEAKING", cls: "bg-[#C9F61C] text-[#0D111E]" };
      case "listening":
        return { key: "listening", label: "DANIEL · LISTENING", cls: "bg-[#162BF5] text-white" };
      case "thinking":
        return { key: "evaluating", label: "DANIEL · EVALUATING", cls: "bg-[#FEF3C7] text-[#0D111E]" };
      default:
        return { key: "idle", label: "DANIEL · READY", cls: "bg-[#E9ECFA] text-[#0D111E]" };
    }
  })();

  const activeCaption =
    voiceState === "thinking"
      ? "Analyzing your response structure, depth, and key concepts…"
      : acknowledgmentText && voiceState === "speaking"
        ? acknowledgmentText
        : currentQ?.text || "Waiting for interview prompt…";

  const pulseScale =
    voiceState === "speaking" || voiceState === "listening"
      ? 1 + Math.min(audioLevel, 0.5) * 0.14
      : 1;

  return (
    <div className="w-full bg-white border-2 border-[#0D111E] shadow-[6px_6px_0_#0D111E] p-3 flex flex-col">
      {/* Stage Top Status Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5">
        <div className="flex items-center gap-2.5">
          <span
            className={`px-2.5 py-1 border border-[#0D111E] font-pixel text-[9px] tracking-wider ${phaseMeta.cls}`}
          >
            {phaseMeta.label}
          </span>
          <span className="font-pixel text-[9px] text-[#4B5568] uppercase tracking-wider">
            {isReady ? "3D AVATAR LIVE" : "LOADING 3D STUDIO…"}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {[
            { id: "speaking", label: "SPEAKING", activeCls: "bg-[#C9F61C] text-[#0D111E]" },
            { id: "listening", label: "LISTENING", activeCls: "bg-[#162BF5] text-white" },
            { id: "evaluating", label: "EVALUATING", activeCls: "bg-[#FEF3C7] text-[#0D111E]" },
          ].map((pill) => {
            const isActive = phaseMeta.key === pill.id;
            return (
              <span
                key={pill.id}
                className={`px-2 py-0.5 border border-[#0D111E] font-pixel text-[8px] tracking-wider transition-colors ${
                  isActive ? pill.activeCls : "bg-white text-[#4B5568]"
                }`}
              >
                {pill.label}
              </span>
            );
          })}
        </div>
      </div>

      {/* Expanded Widescreen Studio Viewport (stays mounted so WebGL & GLB warm cleanly without snapping) */}
      <div
        className="relative w-full h-[330px] sm:h-[385px] xl:h-[430px] border-2 border-[#0D111E] overflow-hidden bg-[#0B1020]"
        style={{
          backgroundImage:
            "linear-gradient(to right, rgba(255,255,255,0.045) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.045) 1px, transparent 1px)",
          backgroundSize: "34px 34px",
        }}
      >
        {/* Subtle studio audio radar rings centered behind Daniel */}
        <div
          aria-hidden="true"
          style={{ transform: `translate(-50%, -50%) scale(${pulseScale})` }}
          className="pointer-events-none absolute left-1/2 top-[46%] transition-transform duration-100"
        >
          <div className="w-56 h-56 sm:w-72 sm:h-72 rounded-full border border-[#C9F61C]/20 flex items-center justify-center">
            <div className="w-40 h-40 sm:w-52 sm:h-52 rounded-full border border-[#C9F61C]/30 flex items-center justify-center">
              <div className="w-24 h-24 sm:w-32 sm:h-32 rounded-full border border-[#162BF5]/40" />
            </div>
          </div>
        </div>

        {/* Full-frame 3D Canvas with zero-network procedural Environment */}
        <div
          className={`absolute inset-0 transition-opacity duration-300 ${
            isReady ? "opacity-100" : "opacity-0"
          }`}
        >
          <WebGLErrorBoundary fallback={<PortraitFallback />}>
            <Canvas
              camera={{ position: [0, 0.03, 1.88], fov: 36 }}
              onCreated={({ camera }) => camera.lookAt(0, 0.02, 0)}
              dpr={[1, 1.75]}
              gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
            >
              <hemisphereLight intensity={0.55} color="#ffffff" groundColor="#1e293b" />
              <ambientLight intensity={0.65} />
              <directionalLight position={[-1.4, 1.8, 2.4]} intensity={1.7} color="#fff6eb" />
              <directionalLight position={[1.8, 1.0, 1.4]} intensity={0.95} color="#dbeafe" />
              <directionalLight position={[0, 2.2, -1.5]} intensity={0.8} color="#c9f61c" />
              <Environment resolution={64}>
                <Lightformer form="rect" intensity={1.8} position={[-2, 2, 2]} scale={[4, 4, 1]} color="#fff7ed" />
                <Lightformer form="rect" intensity={1.2} position={[2, 1, 2]} scale={[4, 4, 1]} color="#e0f2fe" />
                <Lightformer form="ring" intensity={0.9} position={[0, 3, -2]} scale={[3, 3, 1]} color="#c9f61c" />
              </Environment>
              <Suspense fallback={null}>
                <InterviewerGLBRig onFirstFrame={handleAvatarReady} />
              </Suspense>
            </Canvas>
          </WebGLErrorBoundary>
        </div>

        {/* Non-blocking Smooth Loading Overlay until frame 1 renders */}
        {!isReady && (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#0B1020]/90 p-4">
            <CanvasPreloader currentStep={loadStep} />
          </div>
        )}

        {/* Bottom-left Live Subtitle Caption */}
        {isReady && (
          <div className="absolute left-3 bottom-3 right-36 sm:right-48 z-20 pointer-events-none">
            <div className="inline-block max-w-xl bg-white/95 border-2 border-[#0D111E] shadow-[3px_3px_0_#0D111E] px-3 py-2">
              <p className="text-xs sm:text-sm text-[#0D111E] leading-snug line-clamp-2">
                <span className="font-bold">Daniel:</span> &ldquo;{activeCaption}&rdquo;
              </p>
            </div>
          </div>
        )}

        {/* Bottom-right Candidate Self-View PiP */}
        {isReady && (
          <div className="absolute right-3 bottom-3 z-20">
            <CandidatePiP
              isCameraOn={isCameraOn}
              isListening={voiceState === "listening"}
              user={user}
            />
          </div>
        )}
      </div>
    </div>
  );
};

export default DigitalHumanCanvas;
