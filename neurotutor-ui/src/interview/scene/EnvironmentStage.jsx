import React from "react";

/**
 * EnvironmentStage — renders the virtual office setting:
 *   - Blurred office background panel
 *   - Minimal dark wooden desk barrier at the bottom edge of the frame
 *   - Grounding desk props: Laptop, Notebook (simulating webcam meeting environment)
 */
const EnvironmentStage = () => {
  return (
    <group>
      {/* ── 1. Blurred Modern Office Backdrop ───────────────────────────── */}
      {/* Set back at z = -2.2 to create depth of field separation */}
      <mesh position={[0, 0.15, -2.2]}>
        <planeGeometry args={[4.8, 2.7]} />
        <meshBasicMaterial
          color="#0c0c16" // Dark base color fallback
          transparent
          opacity={0.92}
        />
      </mesh>

      {/* Decorative vertical blurred divider lines on background (office structure) */}
      <mesh position={[-1.2, 0.15, -2.1]}>
        <planeGeometry args={[0.02, 2.7]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.04} />
      </mesh>
      <mesh position={[1.2, 0.15, -2.1]}>
        <planeGeometry args={[0.02, 2.7]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.04} />
      </mesh>

      {/* ── 2. Wood Desk Panel (bottom edge of screen, grounds avatar) ────── */}
      <mesh position={[0, -1.02, 0.5]} rotation={[-Math.PI / 2.05, 0, 0]}>
        <planeGeometry args={[3.2, 0.85]} />
        <meshStandardMaterial
          color="#0d0d14" // Sleek dark corporate table
          roughness={0.7}
          metalness={0.1}
        />
      </mesh>
      
      {/* Metallic desk edge strip */}
      <mesh position={[0, -0.635, 0.92]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[3.2, 0.015]} />
        <meshStandardMaterial color="#334155" roughness={0.3} metalness={0.8} />
      </mesh>

      {/* ── 3. Grounding Meeting Room Props (Laptop & Notebook) ─────────── */}
      {/* Laptop Base */}
      <mesh position={[-0.55, -0.66, 0.78]} rotation={[-Math.PI / 2.05, 0, 0.12]}>
        <boxGeometry args={[0.34, 0.24, 0.012]} />
        <meshStandardMaterial color="#1e293b" roughness={0.4} metalness={0.8} />
      </mesh>
      {/* Laptop Screen (angled open) */}
      <mesh position={[-0.57, -0.58, 0.70]} rotation={[-0.15, 0, 0.12]}>
        <boxGeometry args={[0.34, 0.01, 0.22]} />
        <meshStandardMaterial color="#0f172a" roughness={0.5} metalness={0.8} />
        {/* Back glowing Apple/Windows style logo indicator */}
        <mesh position={[0, 0.006, 0]}>
          <boxGeometry args={[0.04, 0.001, 0.04]} />
          <meshBasicMaterial color="#ffffff" transparent opacity={0.35} />
        </mesh>
      </mesh>

      {/* Notebook */}
      <mesh position={[0.5, -0.67, 0.80]} rotation={[-Math.PI / 2.05, 0, -0.18]}>
        <boxGeometry args={[0.26, 0.34, 0.01]} />
        <meshStandardMaterial color="#b45309" roughness={0.9} /> {/* warm amber leather notebook */}
      </mesh>
      {/* Notebook Pages sheet */}
      <mesh position={[0.5, -0.662, 0.80]} rotation={[-Math.PI / 2.05, 0, -0.18]}>
        <boxGeometry args={[0.24, 0.32, 0.011]} />
        <meshStandardMaterial color="#fefefe" roughness={0.95} />
      </mesh>
    </group>
  );
};

export default EnvironmentStage;
