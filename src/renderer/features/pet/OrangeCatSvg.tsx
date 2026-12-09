import React, { useId } from 'react';
import type { PetMood } from '@shared/types';

export interface OrangeCatSvgProps {
  mood?: PetMood;
  size?: number;
  className?: string;
}

export const OrangeCatSvg: React.FC<OrangeCatSvgProps> = ({
  mood = 'idle',
  size = 128,
  className = '',
}) => {
  const uid = useId().replace(/:/g, '');
  const glowId = `catGlow-${uid}`;
  const coatId = `catCoat-${uid}`;
  const bellyId = `catBelly-${uid}`;

  const bodyAnimClass =
    mood === 'happy' ? 'animate-cat-happy' : 'animate-cat-breathe';

  const headAnimClass = mood === 'curious' ? 'animate-cat-curious' : '';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 128 128"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label={`Orange companion cat looking ${mood}`}
      className={`select-none ${className}`}
    >
      <defs>
        <radialGradient id={glowId} cx="50%" cy="55%" r="50%">
          <stop offset="0%" stopColor="#fb923c" stopOpacity="0.32" />
          <stop offset="100%" stopColor="#fb923c" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={coatId} x1="36" y1="24" x2="92" y2="112" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fdba74" />
          <stop offset="55%" stopColor="#fb923c" />
          <stop offset="100%" stopColor="#ea580c" />
        </linearGradient>
        <linearGradient id={bellyId} x1="64" y1="74" x2="64" y2="108" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fff7ed" />
          <stop offset="100%" stopColor="#fed7aa" />
        </linearGradient>
      </defs>

      {/* Soft ambient cushion glow */}
      <ellipse cx="64" cy="108" rx="38" ry="11" fill={`url(#${glowId})`} />

      {/* Ground shadow */}
      <ellipse cx="64" cy="110" rx="28" ry="6" fill="#090a0f" fillOpacity="0.45" />

      <g className={bodyAnimClass}>
        {/* Animated swaying tail */}
        <g className="animate-cat-tail">
          <path
            d="M84 98C98 98 110 89 109 76C108.4 69 102 67 98 71C95 74 97 80 94 84C91 88 86 90 82 91"
            stroke="#ea580c"
            strokeWidth="10"
            strokeLinecap="round"
          />
          <path
            d="M84 98C98 98 110 89 109 76C108.4 69 102 67 98 71C95 74 97 80 94 84C91 88 86 90 82 91"
            stroke="#fb923c"
            strokeWidth="6.5"
            strokeLinecap="round"
          />
          <circle cx="104.5" cy="71.5" r="3.2" fill="#fed7aa" />
        </g>

        {/* Torso */}
        <path
          d="M40 76C37 92 42 108 64 108C86 108 91 92 88 76C86 66 77 61 64 61C51 61 42 66 40 76Z"
          fill={`url(#${coatId})`}
          stroke="#c2410c"
          strokeWidth="2.2"
        />

        {/* Warm cream belly */}
        <ellipse cx="64" cy="89" rx="15" ry="14" fill={`url(#${bellyId})`} />

        {/* Collar & tiny golden bell */}
        <path
          d="M46 69C53 74 75 74 82 69"
          stroke="#0f172a"
          strokeWidth="4.2"
          strokeLinecap="round"
        />
        <path
          d="M47 69C54 73.5 74 73.5 81 69"
          stroke="#f97316"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <circle cx="64" cy="75.5" r="4.2" fill="#fbbf24" stroke="#92400e" strokeWidth="1.2" />
        <circle cx="64" cy="76.5" r="1" fill="#78350f" />

        {/* Cozy front paws */}
        <ellipse cx="50" cy="105" rx="7.5" ry="5" fill="#fff7ed" stroke="#c2410c" strokeWidth="1.8" />
        <ellipse cx="78" cy="105" rx="7.5" ry="5" fill="#fff7ed" stroke="#c2410c" strokeWidth="1.8" />

        {/* Head group */}
        <g className={headAnimClass}>
          {/* Left ear (animated twitch) */}
          <g className="animate-cat-ear">
            <path
              d="M36 44L31 20C30.4 17.4 33.4 15.6 35.6 17.2L52 29"
              fill="#fb923c"
              stroke="#c2410c"
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
            <path d="M38 40L35 23L47 31" fill="#fda4af" fillOpacity="0.8" />
          </g>

          {/* Right ear */}
          <path
            d="M92 44L97 20C97.6 17.4 94.6 15.6 92.4 17.2L76 29"
            fill="#fb923c"
            stroke="#c2410c"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path d="M90 40L93 23L81 31" fill="#fda4af" fillOpacity="0.8" />

          {/* Head */}
          <rect
            x="33"
            y="26"
            width="62"
            height="46"
            rx="23"
            fill={`url(#${coatId})`}
            stroke="#c2410c"
            strokeWidth="2.2"
          />

          {/* Tabby forehead stripes */}
          <path d="M64 27V35" stroke="#c2410c" strokeWidth="2.6" strokeLinecap="round" />
          <path d="M56 28.5L58 34.5" stroke="#c2410c" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M72 28.5L70 34.5" stroke="#c2410c" strokeWidth="2.2" strokeLinecap="round" />

          {/* Cheek tabby marks */}
          <path d="M35 49H41" stroke="#c2410c" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M35 54H40" stroke="#c2410c" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M87 49H93" stroke="#c2410c" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M88 54H93" stroke="#c2410c" strokeWidth="1.8" strokeLinecap="round" />

          {/* Muzzle */}
          <ellipse cx="64" cy="57" rx="14.5" ry="10.5" fill="#fff7ed" />

          {/* Rosy cheeks */}
          <ellipse
            cx="45"
            cy="55"
            rx="4.5"
            ry="2.6"
            fill="#fb7185"
            fillOpacity={mood === 'happy' ? 0.65 : 0.35}
          />
          <ellipse
            cx="83"
            cy="55"
            rx="4.5"
            ry="2.6"
            fill="#fb7185"
            fillOpacity={mood === 'happy' ? 0.65 : 0.35}
          />

          {/* Eyes per mood */}
          {mood === 'happy' && (
            <g>
              <path
                d="M46 47C48 42.5 53 42.5 55 47"
                stroke="#1e1b24"
                strokeWidth="2.8"
                strokeLinecap="round"
              />
              <path
                d="M73 47C75 42.5 80 42.5 82 47"
                stroke="#1e1b24"
                strokeWidth="2.8"
                strokeLinecap="round"
              />
            </g>
          )}

          {mood === 'sleeping' && (
            <g>
              <path
                d="M46 46.5C48.5 49.5 53 49.5 55.5 46.5"
                stroke="#1e1b24"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
              <path
                d="M72.5 46.5C75 49.5 79.5 49.5 82 46.5"
                stroke="#1e1b24"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
            </g>
          )}

          {(mood === 'idle' || mood === 'curious') && (
            <g className="animate-cat-blink">
              <ellipse
                cx="50.5"
                cy="46.5"
                rx={mood === 'curious' ? 4.8 : 4.2}
                ry={mood === 'curious' ? 5.2 : 4.6}
                fill="#111319"
              />
              <ellipse
                cx="77.5"
                cy="46.5"
                rx={mood === 'curious' ? 4.8 : 4.2}
                ry={mood === 'curious' ? 5.2 : 4.6}
                fill="#111319"
              />
              {/* Eye catchlights */}
              <circle cx="49" cy="44.8" r="1.5" fill="#ffffff" />
              <circle cx="76" cy="44.8" r="1.5" fill="#ffffff" />
              <circle cx="52" cy="48.2" r="0.7" fill="#fed7aa" />
              <circle cx="79" cy="48.2" r="0.7" fill="#fed7aa" />
            </g>
          )}

          {/* Nose & smile */}
          <path d="M61.5 53.5H66.5L64 56.5Z" fill="#fb7185" />
          <path
            d="M59.5 58.2C61.5 60.5 63.5 59.5 64 57.5C64.5 59.5 66.5 60.5 68.5 58.2"
            stroke="#7c2d12"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Whiskers */}
          <path d="M27 51L41 53" stroke="#fed7aa" strokeWidth="1.5" strokeLinecap="round" />
          <path d="M26 57L41 57" stroke="#fed7aa" strokeWidth="1.5" strokeLinecap="round" />
          <path d="M101 51L87 53" stroke="#fed7aa" strokeWidth="1.5" strokeLinecap="round" />
          <path d="M102 57L87 57" stroke="#fed7aa" strokeWidth="1.5" strokeLinecap="round" />
        </g>
      </g>

      {/* Mood badges */}
      {mood === 'sleeping' && (
        <g className="animate-cat-zzz" fill="#fdba74" fontFamily="sans-serif" fontWeight="700">
          <text x="92" y="28" fontSize="11">
            z
          </text>
          <text x="100" y="21" fontSize="13">
            Z
          </text>
        </g>
      )}

      {mood === 'curious' && (
        <g>
          <circle cx="104" cy="24" r="9" fill="#161922" stroke="#fb923c" strokeWidth="1.5" />
          <text
            x="104"
            y="28"
            textAnchor="middle"
            fill="#fdba74"
            fontSize="12"
            fontWeight="700"
            fontFamily="sans-serif"
          >
            ?
          </text>
        </g>
      )}

      {mood === 'happy' && (
        <g fill="#fbbf24">
          <path d="M104 18L105.8 22.2L110 24L105.8 25.8L104 30L102.2 25.8L98 24L102.2 22.2Z" />
        </g>
      )}
    </svg>
  );
};
