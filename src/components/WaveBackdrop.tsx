import React from 'react';

/**
 * Purely decorative flowing wave ribbons rendered behind page content,
 * matching the warm orange-to-peach-to-cream screenshot aesthetic.
 */
export const WaveBackdrop: React.FC = () => (
  <div
    className="fixed inset-0 z-0 pointer-events-none overflow-hidden"
    aria-hidden="true"
  >
    {/* Subtle darker radial vignette fade at top-left and bottom-right edges */}
    <div
      className="absolute inset-0"
      style={{
        background:
          'radial-gradient(ellipse 90% 42% at 88% 0%, rgba(185, 58, 6, 0.20) 0%, rgba(234, 88, 12, 0.08) 48%, rgba(255, 248, 243, 0) 76%), radial-gradient(ellipse 75% 48% at 0% 55%, rgba(249, 115, 22, 0.14) 0%, rgba(255, 217, 184, 0.06) 45%, rgba(255, 248, 243, 0) 75%), radial-gradient(ellipse 70% 42% at 100% 88%, rgba(234, 88, 12, 0.12) 0%, rgba(255, 217, 184, 0.05) 50%, rgba(255, 248, 243, 0) 80%)',
      }}
    />

    {/* Faint flowing silk wave curves across background */}
    <svg
      viewBox="0 0 1440 900"
      fill="none"
      preserveAspectRatio="none"
      className="w-full h-full opacity-90"
    >
      <defs>
        <linearGradient id="bgWaveWarm1" x1="0" y1="0" x2="1440" y2="260" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#EA580C" stopOpacity="0.16" />
          <stop offset="45%" stopColor="#F97316" stopOpacity="0.09" />
          <stop offset="100%" stopColor="#FFD9B8" stopOpacity="0.04" />
        </linearGradient>
        <linearGradient id="bgWaveWarm2" x1="0" y1="220" x2="1440" y2="620" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.48" />
          <stop offset="50%" stopColor="#FFD9B8" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.35" />
        </linearGradient>
        <linearGradient id="bgWaveWarm3" x1="1440" y1="120" x2="0" y2="860" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F97316" stopOpacity="0.12" />
          <stop offset="55%" stopColor="#FFD9B8" stopOpacity="0.14" />
          <stop offset="100%" stopColor="#EA580C" stopOpacity="0.06" />
        </linearGradient>
      </defs>

      {/* Upper sweeping peach-orange ribbon */}
      <path
        d="M-40 120 C240 240, 560 40, 960 150 C1190 212, 1340 165, 1490 95 L1490 0 L-40 0 Z"
        fill="url(#bgWaveWarm1)"
      />

      {/* Mid flowing delicate translucent wave line */}
      <path
        d="M-20 340 C260 270, 540 430, 880 350 C1140 288, 1300 220, 1480 285"
        stroke="url(#bgWaveWarm2)"
        strokeWidth="2.4"
      />
      <path
        d="M-20 520 C310 610, 620 440, 980 560 C1210 635, 1340 590, 1480 500 L1480 900 L-20 900 Z"
        fill="url(#bgWaveWarm3)"
        opacity="0.45"
      />
      <path
        d="M-20 690 C280 610, 600 760, 960 660 C1200 595, 1340 650, 1480 610"
        stroke="rgba(255,255,255,0.55)"
        strokeWidth="2"
      />
    </svg>
  </div>
);
