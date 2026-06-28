/**
 * IdleAnimation — pure procedural animation for the avatar.
 *
 * Drives 3 natural cycles on the avatar's bones / morph targets:
 *   1. Breathing   — subtle chest/spine scale on Z axis
 *   2. Blinking    — random eye-close intervals (3–7s)
 *   3. Head sway   — very slow X/Y rotation drift
 *
 * Usage:
 *   const anim = new IdleAnimation(avatarRef);
 *   anim.update(deltaTime);  // called every frame in useFrame
 *   anim.dispose();          // cleanup
 */
export class IdleAnimation {
  constructor() {
    this.time = 0;
    this.nextBlinkAt = this._randomBlinkDelay();
    this.blinkPhase = 0; // 0 = open, 1 = closing, 2 = opening
    this.blinkTimer = 0;
    this.BLINK_CLOSE_DURATION = 0.08; // seconds
    this.BLINK_OPEN_DURATION = 0.12;
  }

  _randomBlinkDelay() {
    return 3 + Math.random() * 4; // 3–7 seconds
  }

  /**
   * Call this every frame.
   * @param {number} delta  - time since last frame in seconds
   * @returns {Object} animation values to apply to bones/morphs
   */
  update(delta) {
    this.time += delta;

    // ── Breathing ────────────────────────────────────────────────
    // Subtle sine wave on Y scale (chest rise/fall)
    const breathCycle = Math.sin(this.time * 0.5) * 0.008; // ~0.5 Hz, ~1% scale
    const breathX = Math.sin(this.time * 0.5) * 0.004;

    // ── Head sway ────────────────────────────────────────────────
    // Very slow combined XY drift, feels like natural attention
    const headRotY = Math.sin(this.time * 0.13) * 0.04 + Math.sin(this.time * 0.07) * 0.02;
    const headRotX = Math.sin(this.time * 0.11) * 0.025 + Math.cos(this.time * 0.06) * 0.015;
    const headRotZ = Math.sin(this.time * 0.09) * 0.012;

    // ── Blinking ─────────────────────────────────────────────────
    let eyeBlend = 0; // 0 = fully open

    this.nextBlinkAt -= delta;
    if (this.nextBlinkAt <= 0 && this.blinkPhase === 0) {
      this.blinkPhase = 1;
      this.blinkTimer = 0;
    }

    if (this.blinkPhase === 1) {
      // Closing
      this.blinkTimer += delta;
      eyeBlend = Math.min(1, this.blinkTimer / this.BLINK_CLOSE_DURATION);
      if (eyeBlend >= 1) {
        this.blinkPhase = 2;
        this.blinkTimer = 0;
      }
    } else if (this.blinkPhase === 2) {
      // Opening
      this.blinkTimer += delta;
      eyeBlend = 1 - Math.min(1, this.blinkTimer / this.BLINK_OPEN_DURATION);
      if (eyeBlend <= 0) {
        this.blinkPhase = 0;
        this.nextBlinkAt = this._randomBlinkDelay();
        eyeBlend = 0;
      }
    }

    return {
      // Spine / chest scale for breathing
      spineScaleY: 1 + breathCycle,
      spineScaleX: 1 + breathX,
      // Head bone rotation (radians)
      headRotX,
      headRotY,
      headRotZ,
      // Morph target weights (0–1)
      eyeBlinkLeft: eyeBlend,
      eyeBlinkRight: eyeBlend,
    };
  }
}

/**
 * LipSync — maps audio amplitude to mouth-open morph target.
 *
 * In Phase 1: driven by mock audioLevel from the store.
 * In Phase 4: driven by real FFT analyser data.
 *
 * @param {number} audioLevel  - 0 to 1 normalized amplitude
 * @param {number} prev        - previous jaw value (for smoothing)
 * @returns {number} smoothed jaw open value (0–1)
 */
export function updateLipSync(audioLevel, prev = 0) {
  // Target jaw open derived from audio level, with a natural ceiling
  const target = Math.min(audioLevel * 0.85, 0.7);
  // Low-pass smooth: lerp toward target at 60% per frame
  return prev + (target - prev) * 0.55;
}
