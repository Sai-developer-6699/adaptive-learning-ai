import { useEffect, useRef, useCallback } from "react";
import useInterviewStore from "../stores/interviewStore";

const useInterviewSocket = () => {
  const socketRef = useRef(null);
  const sessionId = useInterviewStore((s) => s.sessionId);
  const isRealAPIActive = useInterviewStore((s) => s.isRealAPIActive);
  const setVoiceState = useInterviewStore((s) => s.setVoiceState);
  const questions = useInterviewStore((s) => s.questions);
  const currentQuestionIndex = useInterviewStore((s) => s.currentQuestionIndex);
  
  // Custom store setters for streaming response updates
  const setThoughts = useInterviewStore((s) => s.setThoughts); 
  const setStreamedText = useInterviewStore((s) => s.setStreamedText);


  const connect = useCallback(() => {
    if (!sessionId || !isRealAPIActive || socketRef.current) return;

    const wsUrl = `ws://127.0.0.1:8000/ws/interview/${sessionId}/`;
    console.log(`[useInterviewSocket] Connecting to WebSocket: ${wsUrl}`);
    
    const socket = new WebSocket(wsUrl);
    socketRef.current = socket;

    socket.onopen = () => {
      console.log("[useInterviewSocket] WebSocket connection established.");
    };

    socket.onmessage = (event) => {
      const data = JSON.parse(event.data);
      console.log("[useInterviewSocket] Message received:", data.type);

      switch (data.type) {
        case "CONNECTION_ESTABLISHED":
          console.log("[useInterviewSocket] Handshake completed successfully.");
          break;

        case "AGENT_STATE_CHANGE":
          setVoiceState(data.state);
          break;

        case "AGENT_THINKING_DELTA":
          // Append or display reasoning thoughts for visual avatar cue changes
          if (useInterviewStore.getState().onThinkingDelta) {
            useInterviewStore.getState().onThinkingDelta(data.thought);
          }
          break;

        case "AUDIO_TEXT_CHUNK":
          if (useInterviewStore.getState().onAudioTextChunk) {
            useInterviewStore.getState().onAudioTextChunk(data.text);
          }
          break;

        case "INTERRUPT_ACKNOWLEDGED":
          console.log("[useInterviewSocket] Server acknowledged interruption offset.");
          break;

        case "TURN_COMPLETED":
          // Update the store when the turn finishes completely
          const store = useInterviewStore.getState();
          const score = data.depth_score ? data.depth_score * 10 : 75;
          
          const updatedQuestions = [...store.questions];
          updatedQuestions[store.currentQuestionIndex] = {
            ...updatedQuestions[store.currentQuestionIndex],
            completed: true,
            summary: data.response_type === "probe" ? "Follow-up question answered." : "Concept explanation processed.",
            score: score,
          };

          const nextQuestion = {
            id: data.next_question_id || (store.currentQuestionIndex + 2), // fallback
            text: data.question_text || "Next question details.",
            audio_url: null,
            completed: false,
            summary: null,
          };

          if (data.response_type === "complete") {
            useInterviewStore.setState({
              questions: updatedQuestions,
              completedQuestions: updatedQuestions.filter((q) => q.completed),
              isInterviewEnded: true,
              sessionStatus: "completed",
              voiceState: "idle",
            });
          } else {
            useInterviewStore.setState({
              questions: [...updatedQuestions, nextQuestion],
              completedQuestions: updatedQuestions.filter((q) => q.completed),
              currentQuestionIndex: store.currentQuestionIndex + 1,
              currentQuestionId: nextQuestion.id,
              voiceState: "speaking",
            });
            
            // Trigger playback on the flow controller
            if (useInterviewStore.getState().onNextQuestionReady) {
              useInterviewStore.getState().onNextQuestionReady(data.acknowledgment || "", nextQuestion.text, data.audio_url);
            }
          }
          break;

        case "ERROR":
          console.error("[useInterviewSocket] Error message from socket server:", data.message);
          break;

        default:
          break;
      }
    };

    socket.onerror = (error) => {
      console.error("[useInterviewSocket] WebSocket error occurred:", error);
    };

    socket.onclose = (event) => {
      console.log(`[useInterviewSocket] WebSocket closed: Code ${event.code}`);
      socketRef.current = null;
    };
  }, [sessionId, isRealAPIActive, setVoiceState]);

  const disconnect = useCallback(() => {
    if (socketRef.current) {
      socketRef.current.close();
      socketRef.current = null;
    }
  }, []);

  const sendSpeechText = useCallback((text, duration) => {
    if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
      socketRef.current.send(JSON.stringify({
        type: "student_speech",
        text,
        duration
      }));
    }
  }, []);

  const sendAudioChunk = useCallback(async (audioBlob, duration) => {
    if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
      // Convert audio blob to base64
      const reader = new FileReader();
      reader.onloadend = () => {
        const base64Data = reader.result.split(",")[1];
        socketRef.current.send(JSON.stringify({
          type: "student_audio",
          audio: base64Data,
          duration
        }));
      };
      reader.readAsDataURL(audioBlob);
    }
  }, []);

  const sendInterrupt = useCallback((offsetMs) => {
    if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
      socketRef.current.send(JSON.stringify({
        type: "interrupt",
        offset_ms: offsetMs
      }));
    }
  }, []);

  useEffect(() => {
    connect();
    return () => disconnect();
  }, [connect, disconnect]);

  return {
    sendSpeechText,
    sendAudioChunk,
    sendInterrupt,
    isConnected: !!socketRef.current
  };
};

export default useInterviewSocket;
