import React, { useRef, useState, useEffect } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { DIGITAL_HUMAN_CONFIG } from "../../config/digitalHumanConfig";
import useInterviewStore from "../../stores/interviewStore";

// Local and CDN model asset URLs
const LOCAL_MODEL_URL = "/digital-human/avatars/interviewer.glb";

const getCDNModelUrl = () => {
  const base = "https://models.readyplayer.me/64f9c4ee3b5bba4cc6f6a7f3.glb";
  const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
  if (isMobile) {
    // Ultra-optimized: low poly count (2.5k), compact 256px WebP texture atlas
    return `${base}?lod=2&textureAtlas=256&textureFormat=webp&morphTargets=ARKit,Oculus+Visemes`;
  }
  // Balanced optimization: medium LOD (7k), 512px texture atlas
  return `${base}?lod=1&textureAtlas=512&morphTargets=ARKit,Oculus+Visemes`;
};

// ── Gesture Library Specification ─────────────────────────────────────
const GESTURES = {
  idle: { smile: 0.15, eyebrows: 0.0, tilt: 0.0, nod: false },
  approval_nod: { smile: 0.6, eyebrows: 0.3, tilt: 0.02, nod: true, nodFreq: 7.5, nodAmp: 0.06 },
  thinking_pause: { smile: 0.02, eyebrows: -0.15, tilt: 0.08, nod: false, gaze: "look_aside" },
  followup_question: { smile: 0.15, eyebrows: 0.4, tilt: -0.04, nod: false, gaze: "eye_contact" },
  encouragement: { smile: 0.45, eyebrows: 0.25, tilt: 0.06, nod: true, nodFreq: 5.0, nodAmp: 0.035 },
  agreement: { smile: 0.4, eyebrows: 0.15, tilt: 0.0, nod: true, nodFreq: 6.5, nodAmp: 0.04 },
  clarification: { smile: 0.1, eyebrows: 0.3, tilt: 0.05, nod: false },
  farewell: { smile: 0.65, eyebrows: 0.2, tilt: -0.02, nod: true, nodFreq: 5.5, nodAmp: 0.035 },
  attentive_listening: { smile: 0.2, eyebrows: 0.1, tilt: 0.04, nod: false }
};

const DigitalHumanActor = () => {
  const voiceState = useInterviewStore((s) => s.voiceState);
  const audioLevel = useInterviewStore((s) => s.audioLevel);
  const avatarLoadStatus = useInterviewStore((s) => s.avatarLoadStatus);

  // Dynamic state for loaded model
  const [loadedScene, setLoadedScene] = useState(null);
  const [loadError, setLoadError] = useState(true); // Default to true, updated on successful load

  const actorGroupRef = useRef(null);
  
  // Skeletal Bones (GLB)
  const headBoneRef = useRef(null);
  const neckBoneRef = useRef(null);
  const leftEyeGLBRef = useRef(null);
  const rightEyeGLBRef = useRef(null);

  // Mesh morphs (GLB)
  const [faceMesh, setFaceMesh] = useState(null);
  const [teethMesh, setTeethMesh] = useState(null);

  // Procedural Fallback Mesh Refs
  const headRef = useRef(null);
  const torsoRef = useRef(null);
  const leftEyeRef = useRef(null);
  const rightEyeRef = useRef(null);
  const mouthRef = useRef(null);

  // Timings & state variables
  const [isBlinking, setIsBlinking] = useState(false);
  const [gazeLookAway, setGazeLookAway] = useState(false);
  const [gazeOffset, setGazeOffset] = useState({ x: 0, y: 0 });

  // Priority-based animation mixer weights
  const weightsRef = useRef({
    idle: 1.0,
    listening: 0.0,
    thinking: 0.0,
    speaking: 0.0
  });

  // Student Hesitation tracker
  const idleTimeRef = useRef(0);

  const anim = DIGITAL_HUMAN_CONFIG.animation;

  // Retrieve active question and timeline from Zustand store
  const questions = useInterviewStore((s) => s.questions);
  const currentIndex = useInterviewStore((s) => s.currentQuestionIndex);
  
  const completedQuestions = useInterviewStore((s) => s.completedQuestions);
  const lastQuestion = completedQuestions[completedQuestions.length - 1];
  const lastScore = lastQuestion && lastQuestion.score !== undefined ? lastQuestion.score : null;

  // Track speech onset clock time
  const speakingStartTimeRef = useRef(0);
  useEffect(() => {
    if (voiceState === "speaking") {
      speakingStartTimeRef.current = -1; // Flag to initialize on next frame
    } else {
      speakingStartTimeRef.current = 0;
    }
  }, [voiceState]);

  // Load GLB using standard GLTFLoader with local-first -> CDN -> Procedural fallback chain
  useEffect(() => {
    if (avatarLoadStatus !== "loading") return;

    let active = true;
    useInterviewStore.getState().setAvatarLoadStatus("loading");

    import("three/examples/jsm/loaders/GLTFLoader")
      .then(({ GLTFLoader }) => {
        if (!active) return;
        const loader = new GLTFLoader();
        
        // Define helper function to traverse and set model references
        const loadModel = (url, fallbackUrl) => {
          loader.load(
            url,
            (gltf) => {
              if (!active) return;
              
              gltf.scene.traverse((child) => {
                if (child.isBone) {
                  if (child.name === "Head") headBoneRef.current = child;
                  if (child.name === "Neck") neckBoneRef.current = child;
                  if (child.name === "LeftEye" || child.name === "EyeLeft") leftEyeGLBRef.current = child;
                  if (child.name === "RightEye" || child.name === "EyeRight") rightEyeGLBRef.current = child;
                }
                if (child.isMesh && child.morphTargetInfluences) {
                  if (child.name.includes("Head") || child.name.includes("Avatar") || child.name.includes("Face")) {
                    setFaceMesh(child);
                  }
                  if (child.name.includes("Teeth")) {
                    setTeethMesh(child);
                  }
                }
              });
              
              setLoadedScene(gltf.scene);
              setLoadError(false);
              useInterviewStore.getState().setAvatarLoadStatus("success");
              console.log(`✓ Successfully loaded 3D interviewer from: ${url}`);
            },
            null,
            (err) => {
              if (fallbackUrl) {
                console.warn(`Local model not found at ${url}. Trying CDN fallback: ${fallbackUrl}`);
                loadModel(fallbackUrl, null);
              } else {
                console.warn("Failed to load GLB avatar from all sources, triggering UI error state.", err);
                setLoadError(true);
                useInterviewStore.getState().setAvatarLoadStatus("error");
              }
            }
          );
        };

        // Try local asset first, fall back to dynamic device-optimized CDN URL
        loadModel(LOCAL_MODEL_URL, getCDNModelUrl());
      })
      .catch((err) => {
        console.warn("Failed to load GLTFLoader, triggering UI error state:", err);
        setLoadError(true);
        useInterviewStore.getState().setAvatarLoadStatus("error");
      });

    return () => {
      active = false;
    };
  }, [avatarLoadStatus]);

  // ── 1. Gaze & Blinking Timers ──────────────────────────────────────────
  useEffect(() => {
    let blinkTimer;
    let gazeTimer;

    const scheduleBlink = () => {
      const delay = (Math.random() * (anim.blinking.maxInterval - anim.blinking.minInterval) + anim.blinking.minInterval) * 1000;
      blinkTimer = setTimeout(() => {
        setIsBlinking(true);
        
        setTimeout(() => {
          setIsBlinking(false);
          scheduleBlink();
        }, anim.blinking.duration * 1000);
      }, delay);
    };

    const scheduleGazeShift = () => {
      gazeTimer = setInterval(() => {
        if (voiceState === "listening" || voiceState === "speaking") {
          if (Math.random() < anim.gaze.microGlanceChance) {
            setGazeLookAway(true);
            setGazeOffset({
              x: (Math.random() - 0.5) * 0.08,
              y: (Math.random() - 0.5) * 0.05,
            });
            
            setTimeout(() => {
              setGazeLookAway(false);
              setGazeOffset({ x: 0, y: 0 });
            }, anim.gaze.lookAwayDuration * 1000);
          }
        }
      }, anim.gaze.microGlanceInterval * 1000);
    };

    scheduleBlink();
    scheduleGazeShift();

    return () => {
      clearTimeout(blinkTimer);
      clearInterval(gazeTimer);
    };
  }, [voiceState, anim]);

  // ── 2. useFrame Animation Loop (Prioritized Mixer) ────────────────────
  useFrame((state, delta) => {
    const time = state.clock.getElapsedTime();

    // Initialize speaking start time on frame loop if flagged
    if (voiceState === "speaking") {
      if (speakingStartTimeRef.current === -1) {
        speakingStartTimeRef.current = time;
      }
    } else {
      speakingStartTimeRef.current = 0;
    }

    // A. Student Hesitation Awareness Tracker
    if (voiceState === "idle") {
      idleTimeRef.current += delta;
    } else {
      idleTimeRef.current = 0;
    }

    // B. Target Priorities & Weights Resolution
    const targetWeights = {
      idle: voiceState === "idle" ? 1.0 : 0.0,
      listening: voiceState === "listening" ? 1.0 : 0.0,
      thinking: voiceState === "thinking" ? 1.0 : 0.0,
      speaking: voiceState === "speaking" ? 1.0 : 0.0
    };

    // Smoothly interpolate current mixer weights toward active targets
    weightsRef.current.idle = THREE.MathUtils.lerp(weightsRef.current.idle, targetWeights.idle, delta * 3.5);
    weightsRef.current.listening = THREE.MathUtils.lerp(weightsRef.current.listening, targetWeights.listening, delta * 3.5);
    weightsRef.current.thinking = THREE.MathUtils.lerp(weightsRef.current.thinking, targetWeights.thinking, delta * 3.5);
    weightsRef.current.speaking = THREE.MathUtils.lerp(weightsRef.current.speaking, targetWeights.speaking, delta * 3.5);

    // C. Layer Pose Calculations
    // 1. Idle Layer (Encourages if student hesitates)
    let idleSmile = GESTURES.idle.smile;
    let idleTilt = GESTURES.idle.tilt;
    let idleEyebrows = GESTURES.idle.eyebrows;
    let idleNodActive = false;
    let idleNodFreq = 6.0;
    let idleNodAmp = 0.04;

    if (idleTimeRef.current > 10.0) {
      // Gentle encouraging nod
      idleSmile = GESTURES.encouragement.smile;
      idleTilt = GESTURES.encouragement.tilt;
      idleEyebrows = GESTURES.encouragement.eyebrows;
      idleNodActive = true;
      idleNodFreq = GESTURES.encouragement.nodFreq;
      idleNodAmp = GESTURES.encouragement.nodAmp;
    } else if (idleTimeRef.current > 5.0) {
      // Encouraging soft smile and slight tilt
      idleSmile = GESTURES.encouragement.smile;
      idleTilt = GESTURES.encouragement.tilt;
      idleEyebrows = GESTURES.encouragement.eyebrows;
    }

    // 2. Listening Layer (Attentive posture, reacts to last answer)
    const isStrongAnswer = lastScore !== null && lastScore >= 80;
    const isWeakAnswer = lastScore !== null && lastScore < 60;
    const listenGesture = isStrongAnswer ? GESTURES.encouragement : GESTURES.attentive_listening;

    // 3. Thinking Layer (Looks aside thoughtfully)
    const thinkingGesture = GESTURES.thinking_pause;

    // 4. Speaking Layer (Executes timeline behavior instructions)
    const currentQ = questions[currentIndex];
    const timeline = currentQ?.behavior_timeline;
    let speakSmile = GESTURES.followup_question.smile;
    let speakTilt = GESTURES.followup_question.tilt;
    let speakEyebrows = GESTURES.followup_question.eyebrows;
    let speakGaze = GESTURES.followup_question.gaze || "eye_contact";
    let speakNodActive = false;
    let speakNodStartTime = 0;
    let speakNodFreq = 6.5;
    let speakNodAmp = 0.045;

    if (voiceState === "speaking" && timeline?.events) {
      const elapsed = time - speakingStartTimeRef.current;
      timeline.events.forEach((ev) => {
        if (elapsed >= ev.time) {
          if (ev.type === "smile") {
            speakSmile = ev.value;
          } else if (ev.type === "tilt") {
            speakTilt = ev.value;
          } else if (ev.type === "eyebrows") {
            speakEyebrows = ev.value;
          } else if (ev.type === "gaze") {
            speakGaze = ev.value;
          } else if (ev.type === "nod") {
            speakNodActive = true;
            speakNodStartTime = ev.time;
          }
        }
      });
    }

    // D. Final Mixed Outputs (Blended across layers)
    const mixedSmile = 
      weightsRef.current.idle * idleSmile +
      weightsRef.current.listening * listenGesture.smile +
      weightsRef.current.thinking * thinkingGesture.smile +
      weightsRef.current.speaking * speakSmile;

    const mixedTilt = 
      weightsRef.current.idle * idleTilt +
      weightsRef.current.listening * listenGesture.tilt +
      weightsRef.current.thinking * thinkingGesture.tilt +
      weightsRef.current.speaking * speakTilt;

    const mixedEyebrows = 
      weightsRef.current.idle * idleEyebrows +
      weightsRef.current.listening * listenGesture.eyebrows +
      weightsRef.current.thinking * thinkingGesture.eyebrows +
      weightsRef.current.speaking * speakEyebrows;

    const mixedGaze = 
      weightsRef.current.speaking ? speakGaze :
      weightsRef.current.thinking ? "look_aside" : "eye_contact";

    // ── GLB Model Animation Mixer Execution ──
    if (!loadError && loadedScene) {
      // A. Natural posture breathing loop (subtle weight shifts)
      if (headBoneRef.current) {
        const breath = Math.sin(time * anim.breathing.frequency);
        headBoneRef.current.position.y += breath * 0.00015;
      }

      // B. Eye blink morph targets
      if (faceMesh && faceMesh.morphTargetInfluences) {
        const dict = faceMesh.morphTargetDictionary;
        const blinkL = dict["eyeBlinkLeft"];
        const blinkR = dict["eyeBlinkRight"];
        const targetBlinkVal = isBlinking ? 1.0 : 0.0;

        if (blinkL !== undefined) {
          faceMesh.morphTargetInfluences[blinkL] = THREE.MathUtils.lerp(
            faceMesh.morphTargetInfluences[blinkL],
            targetBlinkVal,
            delta * 25
          );
        }
        if (blinkR !== undefined) {
          faceMesh.morphTargetInfluences[blinkR] = THREE.MathUtils.lerp(
            faceMesh.morphTargetInfluences[blinkR],
            targetBlinkVal,
            delta * 25
          );
        }
      }

      // C. Skeletal Bone Rotation Mixer
      if (headBoneRef.current && neckBoneRef.current) {
        let targetRotX = 0;
        let targetRotY = 0;
        let targetRotZ = mixedTilt;

        if (voiceState === "speaking") {
          const speakMod = Math.sin(time * 6.0) * 0.025 * audioLevel;
          targetRotY = speakMod + (mixedGaze === "look_aside" ? 0.15 : gazeOffset.x);
          targetRotX = (Math.cos(time * 4.0) * 0.015 * audioLevel) + (mixedGaze === "look_aside" ? 0.06 : gazeOffset.y);

          if (speakNodActive && speakNodStartTime > 0) {
            const elapsed = time - speakingStartTimeRef.current;
            const timeSinceNod = elapsed - speakNodStartTime;
            if (timeSinceNod < 1.5) {
              const nodWeight = Math.max(0, 1.0 - timeSinceNod / 1.5);
              targetRotX += Math.sin(time * speakNodFreq) * speakNodAmp * nodWeight;
            }
          }
        } else if (voiceState === "thinking") {
          targetRotX = 0.12; // look down
          targetRotY = -0.15; // look aside
        } else if (voiceState === "listening") {
          const nod = Math.sin(time * 0.8) * 0.01;
          targetRotX = 0.04 + nod + gazeOffset.y;
          targetRotY = gazeOffset.x;
          if (isStrongAnswer) {
            targetRotX += Math.sin(time * 5.0) * 0.025; // approval nod
          }
        } else if (voiceState === "idle") {
          // If hesitating, apply sinusoidal tilt and nod offsets
          if (idleNodActive) {
            targetRotX += Math.sin(time * idleNodFreq) * idleNodAmp;
          }
          targetRotY = gazeOffset.x;
          targetRotX = gazeOffset.y;
        }

        headBoneRef.current.rotation.x = THREE.MathUtils.lerp(headBoneRef.current.rotation.x, targetRotX, delta * 4.5);
        headBoneRef.current.rotation.y = THREE.MathUtils.lerp(headBoneRef.current.rotation.y, targetRotY, delta * 4.5);
        headBoneRef.current.rotation.z = THREE.MathUtils.lerp(headBoneRef.current.rotation.z, targetRotZ, delta * 4.5);

        neckBoneRef.current.rotation.y = THREE.MathUtils.lerp(
          neckBoneRef.current.rotation.y,
          targetRotY * 0.15,
          delta * 3.0
        );
      }

      // D. Blendshape Morphs (Smile, Brows, Jaw Speech visemes)
      if (faceMesh && faceMesh.morphTargetInfluences) {
        const dict = faceMesh.morphTargetDictionary;
        const smileL = dict["mouthSmileLeft"];
        const smileR = dict["mouthSmileRight"];
        const browL = dict["browOuterUpLeft"] || dict["browInnerUp"];
        const browR = dict["browOuterUpRight"] || dict["browInnerUp"];
        const jawOpen = dict["jawOpen"];

        if (smileL !== undefined) {
          faceMesh.morphTargetInfluences[smileL] = THREE.MathUtils.lerp(
            faceMesh.morphTargetInfluences[smileL],
            mixedSmile,
            delta * 12
          );
        }
        if (smileR !== undefined) {
          faceMesh.morphTargetInfluences[smileR] = THREE.MathUtils.lerp(
            faceMesh.morphTargetInfluences[smileR],
            mixedSmile,
            delta * 12
          );
        }

        if (browL !== undefined) {
          faceMesh.morphTargetInfluences[browL] = THREE.MathUtils.lerp(
            faceMesh.morphTargetInfluences[browL],
            mixedEyebrows,
            delta * 12
          );
        }
        if (browR !== undefined) {
          faceMesh.morphTargetInfluences[browR] = THREE.MathUtils.lerp(
            faceMesh.morphTargetInfluences[browR],
            mixedEyebrows,
            delta * 12
          );
        }

        if (jawOpen !== undefined) {
          let targetJaw = 0.0;
          if (voiceState === "speaking") {
            targetJaw = THREE.MathUtils.clamp(audioLevel * 0.85, 0.0, 0.45);
          }
          faceMesh.morphTargetInfluences[jawOpen] = THREE.MathUtils.lerp(
            faceMesh.morphTargetInfluences[jawOpen],
            targetJaw,
            0.25
          );
        }
      }

      // E. Teeth morph syncing if present
      if (teethMesh && teethMesh.morphTargetInfluences) {
        const dict = teethMesh.morphTargetDictionary;
        const jawOpenTeeth = dict["jawOpen"];
        if (jawOpenTeeth !== undefined) {
          let targetJaw = 0.0;
          if (voiceState === "speaking") {
            targetJaw = THREE.MathUtils.clamp(audioLevel * 0.85, 0.0, 0.45);
          }
          teethMesh.morphTargetInfluences[jawOpenTeeth] = THREE.MathUtils.lerp(
            teethMesh.morphTargetInfluences[jawOpenTeeth],
            targetJaw,
            0.25
          );
        }
      }
    } 
    // ── Procedural Fallback Animation Mixer Path ──
    else {
      // A. Breathing Loop
      if (torsoRef.current && headRef.current) {
        const breath = Math.sin(time * anim.breathing.frequency);
        torsoRef.current.scale.y = 1 + breath * anim.breathing.chestScaleY;
        headRef.current.position.y = 0.35 + breath * anim.breathing.headOffsetY;
        headRef.current.position.z = breath * 0.002;
      }

      // B. Eye Blinking Y-Scale
      if (leftEyeRef.current && rightEyeRef.current) {
        const browOffset = mixedEyebrows * 0.035;
        const baseEyeHeight = 0.12;
        const targetScaleY = isBlinking ? 0.005 : (baseEyeHeight + browOffset);
        
        leftEyeRef.current.scale.y = THREE.MathUtils.lerp(
          leftEyeRef.current.scale.y,
          targetScaleY,
          delta * 25
        );
        rightEyeRef.current.scale.y = THREE.MathUtils.lerp(
          rightEyeRef.current.scale.y,
          targetScaleY,
          delta * 25
        );
      }

      // C. Head and Torso Rotational Matrix
      if (headRef.current && torsoRef.current) {
        let targetRotX = 0;
        let targetRotY = 0;
        let targetRotZ = mixedTilt;

        if (voiceState === "speaking") {
          const speakMod = Math.sin(time * 6.0) * 0.03 * audioLevel;
          targetRotY = speakMod + (mixedGaze === "look_aside" ? 0.12 : gazeOffset.x);
          targetRotX = (Math.cos(time * 4.0) * 0.015 * audioLevel) + (mixedGaze === "look_aside" ? 0.05 : gazeOffset.y);

          if (speakNodActive && speakNodStartTime > 0) {
            const elapsed = time - speakingStartTimeRef.current;
            const timeSinceNod = elapsed - speakNodStartTime;
            if (timeSinceNod < 1.5) {
              const nodWeight = Math.max(0, 1.0 - timeSinceNod / 1.5);
              targetRotX += Math.sin(time * speakNodFreq) * speakNodAmp * nodWeight;
            }
          }
        } else if (voiceState === "thinking") {
          targetRotX = 0.14;
          targetRotY = -0.15;
        } else if (voiceState === "listening") {
          const nod = Math.sin(time * 0.8) * 0.012;
          targetRotX = 0.05 + nod + gazeOffset.y;
          targetRotY = gazeOffset.x;
          if (isStrongAnswer) {
            targetRotX += Math.sin(time * 5.0) * 0.025; // encouraging nod
          }
        } else if (voiceState === "idle") {
          if (idleNodActive) {
            targetRotX += Math.sin(time * idleNodFreq) * idleNodAmp;
          }
          targetRotY = gazeOffset.x;
          targetRotX = gazeOffset.y;
        }

        headRef.current.rotation.x = THREE.MathUtils.lerp(headRef.current.rotation.x, targetRotX, delta * 4.5);
        headRef.current.rotation.y = THREE.MathUtils.lerp(headRef.current.rotation.y, targetRotY, delta * 4.5);
        headRef.current.rotation.z = THREE.MathUtils.lerp(headRef.current.rotation.z, targetRotZ, delta * 4.5);

        torsoRef.current.rotation.y = THREE.MathUtils.lerp(
          torsoRef.current.rotation.y,
          -targetRotY * 0.35,
          delta * 3.0
        );
      }

      // D. LipSync & Smile Scale
      if (mouthRef.current) {
        let targetMouthScaleY = 0.02; // closed
        const targetMouthScaleX = 0.065 + mixedSmile * 0.045; // Smile widening

        if (voiceState === "speaking") {
          targetMouthScaleY = THREE.MathUtils.clamp(
            audioLevel * anim.lipSync.jawOpenLimit,
            0.02,
            0.24
          );
        }

        mouthRef.current.scale.y = THREE.MathUtils.lerp(
          mouthRef.current.scale.y,
          targetMouthScaleY,
          anim.lipSync.lerpFactor * 1.5
        );
        mouthRef.current.scale.x = THREE.MathUtils.lerp(
          mouthRef.current.scale.x,
          targetMouthScaleX,
          anim.lipSync.lerpFactor * 1.5
        );
      }
    }
  });

  // Render GLB Primitive model if successfully loaded without error
  if (!loadError && loadedScene) {
    return (
      <group ref={actorGroupRef} position={[0, -0.92, 0.15]} scale={[0.92, 0.92, 0.92]}>
        <primitive object={loadedScene} />
      </group>
    );
  }

  // Graceful Local Fallback: Render procedural shapes when offline or loading
  return (
    <group ref={actorGroupRef} position={[0, -0.65, 0.3]}>
      {/* ── 1. Torso ── */}
      <group ref={torsoRef}>
        <mesh position={[0, -0.28, 0]}>
          <boxGeometry args={[0.72, 0.42, 0.24]} />
          <meshStandardMaterial color="#1a1a24" roughness={0.85} metalness={0.1} />
        </mesh>
        <mesh position={[-0.4, -0.36, -0.02]} rotation={[0, 0, 0.12]}>
          <cylinderGeometry args={[0.09, 0.07, 0.32, 12]} />
          <meshStandardMaterial color="#1a1a24" roughness={0.85} />
        </mesh>
        <mesh position={[0.4, -0.36, -0.02]} rotation={[0, 0, -0.12]}>
          <cylinderGeometry args={[0.09, 0.07, 0.32, 12]} />
          <meshStandardMaterial color="#1a1a24" roughness={0.85} />
        </mesh>
        <mesh position={[0, -0.14, 0.105]} rotation={[0.4, 0, 0]}>
          <boxGeometry args={[0.2, 0.16, 0.04]} />
          <meshStandardMaterial color="#2d3748" roughness={0.7} />
        </mesh>
        <mesh position={[0, -0.18, 0.09]}>
          <boxGeometry args={[0.14, 0.18, 0.04]} />
          <meshStandardMaterial color="#0b0c10" roughness={0.9} />
        </mesh>
      </group>

      {/* ── 2. Neck ── */}
      <mesh position={[0, 0.02, 0]}>
        <cylinderGeometry args={[0.075, 0.082, 0.16, 16]} />
        <meshStandardMaterial color="#e0b59b" roughness={0.65} />
      </mesh>

      {/* ── 3. Head & Face ── */}
      <group ref={headRef} position={[0, 0.35, 0]}>
        <mesh position={[0, 0, 0]}>
          <sphereGeometry args={[0.26, 32, 32]} />
          <meshStandardMaterial color="#f0c0a3" roughness={0.55} />
        </mesh>
        <mesh position={[0, -0.02, 0.26]}>
          <coneGeometry args={[0.024, 0.08, 4]} rotation={[0.4, 0, 0]} />
          <meshStandardMaterial color="#ebac8a" roughness={0.55} />
        </mesh>
        <mesh ref={leftEyeRef} position={[-0.095, 0.05, 0.21]}>
          <sphereGeometry args={[0.026, 16, 16]} />
          <meshBasicMaterial color="#ffffff" />
          <mesh position={[0, 0, 0.018]}>
            <sphereGeometry args={[0.014, 8, 8]} />
            <meshBasicMaterial color="#1a110a" />
          </mesh>
        </mesh>
        <mesh ref={rightEyeRef} position={[0.095, 0.05, 0.21]}>
          <sphereGeometry args={[0.026, 16, 16]} />
          <meshBasicMaterial color="#ffffff" />
          <mesh position={[0, 0, 0.018]}>
            <sphereGeometry args={[0.014, 8, 8]} />
            <meshBasicMaterial color="#1a110a" />
          </mesh>
        </mesh>
        <mesh position={[-0.095, 0.095, 0.22]} rotation={[0, 0, -0.05]}>
          <boxGeometry args={[0.055, 0.008, 0.01]} />
          <meshBasicMaterial color="#322216" />
        </mesh>
        <mesh position={[0.095, 0.095, 0.22]} rotation={[0, 0, 0.05]}>
          <boxGeometry args={[0.055, 0.008, 0.01]} />
          <meshBasicMaterial color="#322216" />
        </mesh>
        <mesh position={[0, 0.12, -0.02]} scale={[1.05, 0.95, 1.05]}>
          <sphereGeometry args={[0.24, 16, 16]} />
          <meshStandardMaterial color="#362214" roughness={0.9} />
        </mesh>
        <mesh position={[0, 0.21, 0.14]} rotation={[0.2, 0, 0]}>
          <boxGeometry args={[0.22, 0.08, 0.12]} />
          <meshStandardMaterial color="#362214" roughness={0.9} />
        </mesh>
        <mesh ref={mouthRef} position={[0, -0.1, 0.22]}>
          <torusGeometry args={[0.038, 0.006, 8, 24]} />
          <meshBasicMaterial color="#0f0f15" />
        </mesh>
      </group>
    </group>
  );
};

export default DigitalHumanActor;
