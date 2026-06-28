import React, { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import InterviewShell from "../components/Layout/InterviewShell";
import InterviewReport from "../components/Interview/InterviewReport";
import useInterviewStore from "../stores/interviewStore";
import useAudio from "../hooks/useAudio";

/**
 * InterviewRoom — the main immersive interview page.
 * Renders the active shell during session and the summary report upon completion.
 */
const InterviewRoom = () => {
  const navigate = useNavigate();
  const sessionStatus = useInterviewStore((s) => s.sessionStatus);

  // Initialize audio context
  const { initAudio } = useAudio();

  useEffect(() => {
    // Guard: if no session is active or completed, redirect to lobby
    if (sessionStatus === "lobby") {
      navigate("/interview", { replace: true });
      return;
    }

    // Initialize audio on user interaction
    initAudio();
  }, [sessionStatus, navigate, initAudio]);

  if (sessionStatus === "completed") {
    return <InterviewReport />;
  }

  if (sessionStatus !== "active") return null;

  return <InterviewShell />;
};

export default InterviewRoom;
