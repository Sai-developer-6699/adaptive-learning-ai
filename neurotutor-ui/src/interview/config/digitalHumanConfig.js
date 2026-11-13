/**
 * digitalHumanConfig.js — Configuration settings for the 3D Interview Room.
 * Consolidates lights, camera sway, eye-blink timings, and asset paths in one place.
 */
export const DIGITAL_HUMAN_CONFIG = {
  // ── Lighting settings ──────────────────────────────────────────────────
  lighting: {
    // Warm Key Light (casts facial contours)
    key: {
      position: [-1.5, 1.5, 2.0],
      intensity: 1.8,
      color: "#ffe5be", // 3200K warm tungsten style
    },
    // Cool Rim Light (separates avatar silhouette from backdrop)
    rim: {
      position: [2.0, 0.8, -2.0],
      intensity: 1.1,
      color: "#b0d2ff", // 6500K daylight cool style
    },
    // Soft Fill Light (softens key shadows)
    fill: {
      position: [1.5, 0.5, 1.5],
      intensity: 0.6,
      color: "#ffffff",
    },
    // General ambient exposure
    ambient: {
      intensity: 0.35,
      color: "#ffffff",
    },
  },

  // ── Camera drift parameters (tripod simulation) ────────────────────────
  camera: {
    fov: 34,
    position: [0, 0.05, 2.5], // aligned with recruiter eye level at 65mm lens equiv
    drift: {
      amplitudeX: 0.006, // extremely subtle sway
      amplitudeY: 0.004,
      frequencyX: 0.22,
      frequencyY: 0.17,
    },
  },

  // ── Animation & Gaze Constraints ───────────────────────────────────────
  animation: {
    // Idle breathing scale cycles
    breathing: {
      frequency: 1.4, // breaths per minute scale factor
      chestScaleY: 0.002, // 2mm vertical expansion
      headOffsetY: 0.003,
    },
    // Eye blinking settings
    blinking: {
      minInterval: 3.5, // seconds
      maxInterval: 6.0,
      duration: 0.15, // blink transition speed (s)
    },
    // Subtle gaze tracking offsets
    gaze: {
      microGlanceInterval: 9.0, // check to glance away every 9s
      microGlanceChance: 0.35,  // 35% chance to briefly look away
      lookAwayDuration: 0.45,   // look away for 450ms
    },
    // Lip sync smoothing coefficient
    lipSync: {
      lerpFactor: 0.28, // jaw interpolation smoothing rate
      jawOpenLimit: 0.82, // max open ratio
    },
  },

  // ── Asset directory mappings ───────────────────────────────────────────
  assets: {
    avatars: {
      custom: "/digital-human/avatars/custom.glb",
      default: "/digital-human/avatars/interviewer.glb",
    },
    environments: {
      corporate: "/digital-human/environments/office.webp",
      startup: "/digital-human/environments/startup.webp",
    },
  },

  // ── Render Quality Presets ─────────────────────────────────────────────
  quality: {
    ultra: {
      shadows: true,
      bloom: true,
      ao: true,
      msaa: true,
      textureSize: 2048,
    },
    high: {
      shadows: true,
      bloom: false,
      ao: false,
      msaa: true,
      textureSize: 1024,
    },
    medium: {
      shadows: false,
      bloom: false,
      ao: false,
      msaa: false,
      textureSize: 512,
    },
  },
};
