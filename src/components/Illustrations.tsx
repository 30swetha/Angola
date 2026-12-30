import React from 'react';

/**
 * Flat, friendly character + device + document illustrations inspired by warm
 * editorial workflow scenes: muted terracotta (#F97316), deep ink (#18202B),
 * warm cream (#FFF8F3), dashed connector arcs, and speech-bubble callouts.
 */

export const HeroWorkflowScene: React.FC<{
  variant?: 'landing' | 'applicant' | 'approver';
  className?: string;
}> = ({ variant = 'landing', className = '' }) => {
  const leftBubble =
    variant === 'approver'
      ? 'Subscriber data synced cleanly'
      : variant === 'applicant'
      ? 'I need a smartphone EMI plan'
      : 'Hi, checking my Unitel eligibility';

  const rightBubble =
    variant === 'approver'
      ? 'Approved! Decision logged.'
      : variant === 'applicant'
      ? 'Pre-approved in 10s!'
      : 'Ready! Verified via ML.';

  const centerStatus =
    variant === 'approver'
      ? 'Evaluating...'
      : variant === 'applicant'
      ? 'Scoring SIM...'
      : 'Processing';

  return (
    <div className={`relative w-full max-w-4xl mx-auto select-none ${className}`}>
      <svg
        viewBox="0 0 920 340"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-auto overflow-visible"
        role="img"
        aria-label="Unitel friendly workflow illustration"
      >
        <defs>
          <filter id="softShadow" x="-15%" y="-15%" width="130%" height="140%">
            <feDropShadow dx="0" dy="10" stdDeviation="12" floodColor="#181512" floodOpacity="0.08" />
          </filter>
          <filter id="cardShadow" x="-15%" y="-15%" width="130%" height="135%">
            <feDropShadow dx="0" dy="6" stdDeviation="8" floodColor="#181512" floodOpacity="0.06" />
          </filter>
        </defs>

        {/* Soft organic backdrop blobs */}
        <ellipse cx="460" cy="185" rx="340" ry="125" fill="#F5EADF" opacity="0.55" />
        <ellipse cx="170" cy="245" rx="135" ry="62" fill="#EFE0D0" opacity="0.45" />
        <ellipse cx="755" cy="240" rx="140" ry="66" fill="#EFE0D0" opacity="0.45" />

        {/* Dashed curved connectors matching editorial flow */}
        <path
          d="M 190 155 Q 295 100 375 135"
          stroke="#18202B"
          strokeWidth="2.2"
          strokeDasharray="6 6"
          className="dash-flow"
          strokeLinecap="round"
        />
        <path
          d="M 555 130 Q 655 105 735 160"
          stroke="#18202B"
          strokeWidth="2.2"
          strokeDasharray="6 6"
          className="dash-flow"
          strokeLinecap="round"
        />
        {/* Arrowhead on right top path */}
        <polygon points="656,125 642,115 646,133" fill="#18202B" />

        {/* Bottom connecting arc */}
        <path
          d="M 215 270 Q 465 322 705 268"
          stroke="#D7B293"
          strokeWidth="2"
          strokeDasharray="6 6"
          strokeLinecap="round"
        />

        {/* Floating folder icon badge (top left connector) */}
        <g transform="translate(242, 92)" filter="url(#cardShadow)" className="animate-float-slow">
          <rect x="0" y="6" width="46" height="34" rx="8" fill="#F97316" />
          <path d="M4 6C4 2.7 6.7 0 10 0H21L26 6H4Z" fill="#C96D32" />
          <circle cx="23" cy="23" r="8" fill="#FFFFFF" />
          <path d="M23 19V27M19.5 22.5L23 19L26.5 22.5" stroke="#F97316" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </g>

        {/* Bottom center message / verified envelope badge */}
        <g transform="translate(432, 268)" filter="url(#cardShadow)">
          <rect x="4" y="0" width="44" height="34" rx="6" fill="#F9EFE6" stroke="#FFD7B5" strokeWidth="1.5" />
          <line x1="12" y1="9" x2="38" y2="9" stroke="#D8C2AE" strokeWidth="2" strokeLinecap="round" />
          <line x1="12" y1="15" x2="34" y2="15" stroke="#D8C2AE" strokeWidth="2" strokeLinecap="round" />
          <rect x="0" y="16" width="52" height="32" rx="7" fill="#F97316" />
          <path d="M2 18L26 33L50 18" stroke="#FFE7D1" strokeWidth="2" strokeLinecap="round" />
          <circle cx="26" cy="33" r="7" fill="#FFFFFF" />
          <path d="M22.5 33L25 35.5L29.5 30.5" stroke="#15803D" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </g>

        {/* LEFT: Angled Application Document */}
        <g transform="translate(48, 200) rotate(-14)" filter="url(#cardShadow)">
          <rect x="0" y="0" width="165" height="122" rx="10" fill="#F97316" />
          <rect x="8" y="6" width="149" height="108" rx="6" fill="#FFFFFF" />
          <line x1="22" y1="22" x2="96" y2="22" stroke="#D5D8DD" strokeWidth="3" strokeLinecap="round" />
          <line x1="22" y1="34" x2="136" y2="34" stroke="#E4E7EB" strokeWidth="2.2" strokeLinecap="round" />
          <line x1="22" y1="44" x2="130" y2="44" stroke="#E4E7EB" strokeWidth="2.2" strokeLinecap="round" />
          <line x1="22" y1="54" x2="122" y2="54" stroke="#E4E7EB" strokeWidth="2.2" strokeLinecap="round" />
          <line x1="22" y1="64" x2="134" y2="64" stroke="#E4E7EB" strokeWidth="2.2" strokeLinecap="round" />
          <line x1="22" y1="74" x2="108" y2="74" stroke="#E4E7EB" strokeWidth="2.2" strokeLinecap="round" />
          {/* Signature squiggles */}
          <path d="M36 96 Q44 84 52 94 T68 92 Q74 88 80 95" stroke="#18202B" strokeWidth="1.8" strokeLinecap="round" fill="none" />
          <path d="M104 94 Q112 85 118 93 T134 91" stroke="#F97316" strokeWidth="1.8" strokeLinecap="round" fill="none" />
        </g>

        {/* CENTER: Laptop / Unitel Engine Showcase */}
        <g transform="translate(328, 76)" filter="url(#softShadow)">
          {/* Screen housing */}
          <rect x="20" y="0" width="224" height="148" rx="12" fill="#18202B" />
          <rect x="28" y="8" width="208" height="130" rx="6" fill="#FFFFFF" />
          {/* Subtle indoor window & plant silhouette inside laptop UI */}
          <rect x="44" y="20" width="54" height="62" rx="4" fill="#FFE7D1" />
          <line x1="71" y1="20" x2="71" y2="82" stroke="#FFFFFF" strokeWidth="2" />
          <line x1="44" y1="51" x2="98" y2="51" stroke="#FFFFFF" strokeWidth="2" />
          <ellipse cx="195" cy="68" rx="22" ry="30" fill="#EFE8DF" />
          <ellipse cx="176" cy="80" rx="12" ry="20" fill="#E6DDD2" />

          {/* Central Cloud + Document UI */}
          <g transform="translate(88, 28)">
            <rect x="18" y="-8" width="38" height="32" rx="4" fill="#FFE7D1" stroke="#F97316" strokeWidth="1.6" />
            <line x1="25" y1="2" x2="48" y2="2" stroke="#F97316" strokeWidth="1.8" strokeLinecap="round" />
            <line x1="25" y1="8" x2="45" y2="8" stroke="#F97316" strokeWidth="1.8" strokeLinecap="round" />
            <path
              d="M16 42H62C70 42 76 36 76 28.5C76 21.5 70.8 16 64 15.2C61.5 6.8 53.5 1 44 1C33.5 1 25 8.5 23.2 18.2C14.8 19.2 8 26 8 34.5C8 39 11.5 42 16 42Z"
              fill="#F97316"
            />
            <rect x="27" y="26" width="28" height="6" rx="3" fill="#FFFFFF" />
          </g>

          {/* Progress pill inside laptop */}
          <rect x="52" y="102" width="160" height="22" rx="11" fill="#F2E4D7" />
          <rect x="52" y="102" width="112" height="22" rx="11" fill="#F97316" />
          <text x="108" y="117" textAnchor="middle" fill="#FFFFFF" fontSize="10" fontWeight="700" fontFamily="Poppins, sans-serif">
            {centerStatus}
          </text>

          {/* Laptop Base */}
          <path d="M0 148H264L254 159H10L0 148Z" fill="#D5D2CD" />
          <rect x="108" y="148" width="48" height="4" rx="2" fill="#A9A5A0" />
        </g>

        {/* RIGHT: Angled Signed Agreement + Pen */}
        <g transform="translate(658, 175) rotate(13)" filter="url(#cardShadow)">
          <rect x="0" y="0" width="165" height="122" rx="10" fill="#F97316" />
          <rect x="8" y="6" width="149" height="108" rx="6" fill="#FFFFFF" />
          <line x1="22" y1="22" x2="96" y2="22" stroke="#D5D8DD" strokeWidth="3" strokeLinecap="round" />
          <line x1="22" y1="34" x2="136" y2="34" stroke="#E4E7EB" strokeWidth="2.2" strokeLinecap="round" />
          <line x1="22" y1="44" x2="130" y2="44" stroke="#E4E7EB" strokeWidth="2.2" strokeLinecap="round" />
          <line x1="22" y1="54" x2="122" y2="54" stroke="#E4E7EB" strokeWidth="2.2" strokeLinecap="round" />
          <line x1="22" y1="64" x2="134" y2="64" stroke="#E4E7EB" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M36 94 Q45 83 54 94 T72 90" stroke="#18202B" strokeWidth="1.8" strokeLinecap="round" fill="none" />
          <path d="M102 92 Q112 83 120 92 T138 89" stroke="#15803D" strokeWidth="1.8" strokeLinecap="round" fill="none" />
        </g>

        {/* Friendly Terracotta Fountain/Stylus Pen on bottom right */}
        <g transform="translate(592, 260) rotate(15)" filter="url(#cardShadow)">
          <rect x="0" y="0" width="96" height="12" rx="6" fill="#F97316" />
          <path d="M96 1 L114 6 L96 11 Z" fill="#18202B" />
          <rect x="18" y="-2" width="16" height="16" rx="3" fill="#8F2A03" />
        </g>

        {/* LEFT CHARACTER BADGE + DARK SPEECH CALLOUT */}
        <g transform="translate(106, 22)" filter="url(#cardShadow)">
          {/* Circular Character Portrait */}
          <circle cx="48" cy="40" r="36" fill="#FFFFFF" stroke="#F97316" strokeWidth="3.5" />
          <clipPath id="leftAvatarClip">
            <circle cx="48" cy="40" r="33" />
          </clipPath>
          <g clipPath="url(#leftAvatarClip)">
            <rect x="12" y="6" width="72" height="72" fill="#FFD7B5" />
            {/* Friendly character */}
            <path d="M22 76 C22 56 74 56 74 76 Z" fill="#0369A1" />
            <circle cx="48" cy="34" r="14" fill="#A66E4E" />
            <path d="M34 30 C34 18 62 18 62 30 C56 24 40 24 34 30 Z" fill="#18202B" />
            {/* Smile & glasses */}
            <circle cx="43" cy="34" r="3.5" fill="none" stroke="#18202B" strokeWidth="1.4" />
            <circle cx="53" cy="34" r="3.5" fill="none" stroke="#18202B" strokeWidth="1.4" />
            <line x1="46.5" y1="34" x2="49.5" y2="34" stroke="#18202B" strokeWidth="1.2" />
            <path d="M44 41 Q48 44.5 52 41" stroke="#FFFFFF" strokeWidth="1.5" strokeLinecap="round" fill="none" />
          </g>
          {/* Pointer triangle down */}
          <polygon points="48,92 41,78 55,78" fill="#F97316" />

          {/* Dark Callout Card */}
          <rect x="-24" y="92" width="176" height="54" rx="12" fill="#18202B" />
          <text x="64" y="123" textAnchor="middle" fill="#FFFFFF" fontSize="11" fontWeight="600" fontFamily="Nunito, sans-serif">
            {leftBubble}
          </text>
        </g>

        {/* RIGHT CHARACTER BADGE + WHITE SPEECH CALLOUT */}
        <g transform="translate(698, 22)" filter="url(#cardShadow)">
          {/* Circular Character Portrait */}
          <circle cx="48" cy="40" r="36" fill="#FFFFFF" stroke="#18202B" strokeWidth="3.5" />
          <clipPath id="rightAvatarClip">
            <circle cx="48" cy="40" r="33" />
          </clipPath>
          <g clipPath="url(#rightAvatarClip)">
            <rect x="12" y="6" width="72" height="72" fill="#FFE7D1" />
            <path d="M22 76 C22 56 74 56 74 76 Z" fill="#F97316" />
            <circle cx="48" cy="34" r="14" fill="#C98D6B" />
            <path d="M32 36 C32 16 64 16 64 36 C60 24 36 24 32 36 Z" fill="#18202B" />
            <circle cx="43" cy="34" r="1.5" fill="#18202B" />
            <circle cx="53" cy="34" r="1.5" fill="#18202B" />
            <path d="M44 40.5 Q48 44 52 40.5" stroke="#18202B" strokeWidth="1.5" strokeLinecap="round" fill="none" />
          </g>
          {/* Pointer triangle down */}
          <polygon points="48,92 41,78 55,78" fill="#18202B" />

          {/* Crisp White Callout Card */}
          <rect x="-26" y="92" width="160" height="54" rx="12" fill="#FFFFFF" stroke="#FFD7B5" strokeWidth="1.5" />
          <text x="54" y="123" textAnchor="middle" fill="#111827" fontSize="11.5" fontWeight="700" fontFamily="Nunito, sans-serif">
            {rightBubble}
          </text>
        </g>
      </svg>
    </div>
  );
};

/**
 * Compact horizontal pipeline illustration for ML Flow / How It Works
 */
export const PipelineFlowScene: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg
    viewBox="0 0 640 130"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={`w-full max-w-2xl h-auto ${className}`}
    role="img"
    aria-label="Real-time Postgres ML Pipeline Diagram"
  >
    <path d="M 105 64 H 535" stroke="#F97316" strokeWidth="2.2" strokeDasharray="6 6" className="dash-flow" strokeLinecap="round" />

    {/* Node 1: Phone / Generator */}
    <g transform="translate(24, 24)">
      <rect x="0" y="0" width="84" height="82" rx="18" fill="#FFE7D1" stroke="#FFD7B5" strokeWidth="1.5" />
      <rect x="29" y="16" width="26" height="44" rx="6" fill="#18202B" />
      <rect x="33" y="21" width="18" height="32" rx="3" fill="#FFFFFF" />
      <circle cx="42" cy="36" r="5" fill="#F97316" />
      <text x="42" y="74" textAnchor="middle" fill="#111827" fontSize="9.5" fontWeight="700">Stream</text>
    </g>

    {/* Node 2: Postgres */}
    <g transform="translate(184, 24)">
      <rect x="0" y="0" width="84" height="82" rx="18" fill="#FFFFFF" stroke="#FFD7B5" strokeWidth="1.5" />
      <ellipse cx="42" cy="24" rx="17" ry="6" fill="#F97316" />
      <path d="M25 24V50C25 53.3 32.6 56 42 56C51.4 56 59 53.3 59 50V24" stroke="#F97316" strokeWidth="2" fill="#FFE7D1" />
      <ellipse cx="42" cy="24" rx="17" ry="6" fill="#F97316" />
      <text x="42" y="74" textAnchor="middle" fill="#111827" fontSize="9.5" fontWeight="700">PostgreSQL</text>
    </g>

    {/* Node 3: ML Models */}
    <g transform="translate(348, 24)">
      <rect x="0" y="0" width="84" height="82" rx="18" fill="#FFFFFF" stroke="#FFD7B5" strokeWidth="1.5" />
      <circle cx="30" cy="36" r="9" fill="#0369A1" opacity="0.2" stroke="#0369A1" strokeWidth="2" />
      <circle cx="54" cy="36" r="9" fill="#F97316" opacity="0.2" stroke="#F97316" strokeWidth="2" />
      <line x1="39" y1="36" x2="45" y2="36" stroke="#18202B" strokeWidth="2" />
      <text x="42" y="74" textAnchor="middle" fill="#111827" fontSize="9.5" fontWeight="700">Dual ML</text>
    </g>

    {/* Node 4: RL Decision */}
    <g transform="translate(512, 24)">
      <rect x="0" y="0" width="84" height="82" rx="18" fill="#EAF5EE" stroke="#BFE0CB" strokeWidth="1.5" />
      <circle cx="42" cy="36" r="15" fill="#15803D" />
      <path d="M35 36L40 41L50 31" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      <text x="42" y="74" textAnchor="middle" fill="#111827" fontSize="9.5" fontWeight="700">RL Policy</text>
    </g>
  </svg>
);

/**
 * Compact onboarding character + device spot illustration
 */
export const OnboardingSpot: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg
    viewBox="0 0 180 120"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={`w-36 h-24 shrink-0 ${className}`}
    role="img"
    aria-label="Onboarding device illustration"
  >
    <ellipse cx="90" cy="68" rx="70" ry="42" fill="#F6E7D9" opacity="0.6" />
    <path d="M36 74 Q88 30 142 64" stroke="#18202B" strokeWidth="1.8" strokeDasharray="5 5" strokeLinecap="round" />
    {/* Mini document */}
    <g transform="translate(22, 46) rotate(-10)">
      <rect x="0" y="0" width="46" height="54" rx="8" fill="#FFFFFF" stroke="#F97316" strokeWidth="2" />
      <line x1="10" y1="15" x2="34" y2="15" stroke="#D5D8DD" strokeWidth="2.5" strokeLinecap="round" />
      <line x1="10" y1="24" x2="36" y2="24" stroke="#E4E7EB" strokeWidth="2" strokeLinecap="round" />
      <line x1="10" y1="32" x2="28" y2="32" stroke="#E4E7EB" strokeWidth="2" strokeLinecap="round" />
      <path d="M12 43 Q18 37 24 43 T34 41" stroke="#F97316" strokeWidth="1.5" fill="none" />
    </g>
    {/* Mini smartphone */}
    <g transform="translate(106, 26) rotate(8)">
      <rect x="0" y="0" width="46" height="72" rx="10" fill="#18202B" />
      <rect x="4" y="6" width="38" height="60" rx="6" fill="#FFFFFF" />
      <circle cx="23" cy="28" r="10" fill="#FFE7D1" stroke="#F97316" strokeWidth="2" />
      <path d="M19 28L22 31L28 25" stroke="#15803D" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="11" y="45" width="24" height="7" rx="3.5" fill="#F97316" />
    </g>
  </svg>
);

/**
 * Tasteful minimal spot illustration for empty states & compact callouts
 */
export const SpotEmptyState: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg
    viewBox="0 0 140 100"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={`w-28 h-20 mx-auto ${className}`}
    role="img"
    aria-label="Empty state spot illustration"
  >
    <ellipse cx="70" cy="58" rx="54" ry="30" fill="#F6E7D9" opacity="0.65" />
    <path d="M28 56 Q70 20 112 52" stroke="#F97316" strokeWidth="1.8" strokeDasharray="4 4" strokeLinecap="round" />
    <rect x="44" y="28" width="52" height="54" rx="10" fill="#FFFFFF" stroke="#FFD7B5" strokeWidth="2" />
    <line x1="56" y1="43" x2="84" y2="43" stroke="#D5D8DD" strokeWidth="3" strokeLinecap="round" />
    <line x1="56" y1="53" x2="78" y2="53" stroke="#E4E7EB" strokeWidth="2.5" strokeLinecap="round" />
    <circle cx="88" cy="70" r="12" fill="#F97316" />
    <path d="M84 70H92M88 66V74" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" />
  </svg>
);

/**
 * Custom Editorial SVG Emblems matching the warm terracotta / charcoal / cream style
 */
export const StageIconStream: React.FC<{ className?: string }> = ({ className = 'w-11 h-11' }) => (
  <svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" className={`${className} shrink-0`}>
    <rect x="2" y="2" width="44" height="44" rx="14" fill="#FFE7D1" stroke="#FFD7B5" strokeWidth="1.5" />
    <path d="M12 31C12 24.5 17.5 19 24 19C30.5 19 36 24.5 36 31" stroke="#F97316" strokeWidth="2.2" strokeLinecap="round" strokeDasharray="3.5 3" />
    <path d="M16.5 31C16.5 26.8 19.9 23.5 24 23.5C28.1 23.5 31.5 26.8 31.5 31" stroke="#18202B" strokeWidth="2.2" strokeLinecap="round" />
    <circle cx="24" cy="31" r="3.5" fill="#F97316" />
    <circle cx="34" cy="14" r="3" fill="#15803D" />
  </svg>
);

export const StageIconDatabase: React.FC<{ className?: string }> = ({ className = 'w-11 h-11' }) => (
  <svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" className={`${className} shrink-0`}>
    <rect x="2" y="2" width="44" height="44" rx="14" fill="#FFF8F3" stroke="#FFD7B5" strokeWidth="1.5" />
    <path d="M13 17V31C13 33.8 17.9 36 24 36C30.1 36 35 33.8 35 31V17" fill="#FFE7D1" stroke="#18202B" strokeWidth="2" />
    <ellipse cx="24" cy="17" rx="11" ry="4.5" fill="#F97316" stroke="#18202B" strokeWidth="1.8" />
    <path d="M13 24C13 26.8 17.9 29 24 29C30.1 29 35 26.8 35 24" stroke="#18202B" strokeWidth="1.8" />
  </svg>
);

export const StageIconFeatures: React.FC<{ className?: string }> = ({ className = 'w-11 h-11' }) => (
  <svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" className={`${className} shrink-0`}>
    <rect x="2" y="2" width="44" height="44" rx="14" fill="#EBF4F3" stroke="#C5DEDB" strokeWidth="1.5" />
    <rect x="12" y="13" width="24" height="6" rx="3" fill="#FFFFFF" stroke="#0369A1" strokeWidth="1.8" />
    <circle cx="29" cy="16" r="2.2" fill="#F97316" />
    <rect x="12" y="22" width="24" height="6" rx="3" fill="#FFFFFF" stroke="#0369A1" strokeWidth="1.8" />
    <circle cx="19" cy="25" r="2.2" fill="#18202B" />
    <rect x="12" y="31" width="24" height="6" rx="3" fill="#FFFFFF" stroke="#0369A1" strokeWidth="1.8" />
    <circle cx="27" cy="34" r="2.2" fill="#15803D" />
  </svg>
);

export const StageIconCohorts: React.FC<{ className?: string }> = ({ className = 'w-11 h-11' }) => (
  <svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" className={`${className} shrink-0`}>
    <rect x="2" y="2" width="44" height="44" rx="14" fill="#FFE7D1" stroke="#FFD7B5" strokeWidth="1.5" />
    <circle cx="19" cy="20" r="5" fill="#F97316" />
    <path d="M11.5 34C11.5 29.5 14.8 27 19 27C23.2 27 26.5 29.5 26.5 34" fill="#F97316" />
    <circle cx="30" cy="19" r="4" fill="#18202B" opacity="0.85" />
    <path d="M25 33.5C25.5 29.8 28 28 31 28C34 28 36.5 29.8 36.5 33.5" stroke="#18202B" strokeWidth="2" strokeLinecap="round" />
  </svg>
);

export const StageIconUsage: React.FC<{ className?: string }> = ({ className = 'w-11 h-11' }) => (
  <svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" className={`${className} shrink-0`}>
    <rect x="2" y="2" width="44" height="44" rx="14" fill="#EBF4F3" stroke="#C5DEDB" strokeWidth="1.5" />
    <rect x="12" y="13" width="11" height="10" rx="3" fill="#0369A1" />
    <rect x="26" y="13" width="10" height="10" rx="3" fill="#F97316" />
    <rect x="12" y="26" width="11" height="9" rx="3" fill="#FFFFFF" stroke="#18202B" strokeWidth="1.8" />
    <rect x="26" y="26" width="10" height="9" rx="3" fill="#18202B" />
  </svg>
);

export const StageIconAnomaly: React.FC<{ className?: string }> = ({ className = 'w-11 h-11' }) => (
  <svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" className={`${className} shrink-0`}>
    <rect x="2" y="2" width="44" height="44" rx="14" fill="#FCEEEB" stroke="#F0CCC5" strokeWidth="1.5" />
    <path d="M24 11L35 16V24.5C35 30.8 30.3 35.6 24 37.5C17.7 35.6 13 30.8 13 24.5V16L24 11Z" fill="#FFFFFF" stroke="#DC2626" strokeWidth="2" />
    <path d="M24 18V25" stroke="#DC2626" strokeWidth="2.4" strokeLinecap="round" />
    <circle cx="24" cy="30" r="1.6" fill="#18202B" />
  </svg>
);

export const StageIconForecast: React.FC<{ className?: string }> = ({ className = 'w-11 h-11' }) => (
  <svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" className={`${className} shrink-0`}>
    <rect x="2" y="2" width="44" height="44" rx="14" fill="#FBF4E2" stroke="#EED9A7" strokeWidth="1.5" />
    <path d="M12 31L19 24L25 27L35 16" stroke="#F97316" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M29 16H35V22" stroke="#18202B" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    <line x1="12" y1="35" x2="36" y2="35" stroke="#CBB792" strokeWidth="2" strokeLinecap="round" />
  </svg>
);

export const StageIconPolicy: React.FC<{ className?: string }> = ({ className = 'w-11 h-11' }) => (
  <svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" className={`${className} shrink-0`}>
    <rect x="2" y="2" width="44" height="44" rx="14" fill="#EAF5EE" stroke="#C2DFCB" strokeWidth="1.5" />
    <rect x="13" y="12" width="22" height="24" rx="5" fill="#FFFFFF" stroke="#15803D" strokeWidth="1.8" />
    <line x1="18" y1="19" x2="30" y2="19" stroke="#18202B" strokeWidth="2" strokeLinecap="round" />
    <line x1="18" y1="24" x2="26" y2="24" stroke="#B7C2C7" strokeWidth="2" strokeLinecap="round" />
    <circle cx="30" cy="30" r="6" fill="#15803D" />
    <path d="M27.5 30L29.2 31.7L32.8 28.2" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

