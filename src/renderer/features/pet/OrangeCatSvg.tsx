import React, { useId } from 'react';
import type { CatAnimationState, CatBubbleSide, PetMood } from '@shared/types';

export interface OrangeCatSvgProps {
  mood?: PetMood;
  animationState?: CatAnimationState;
  lookDirection?: CatBubbleSide | null;
  speechPulse?: number;
  size?: number;
  hovered?: boolean;
  className?: string;
}

export const OrangeCatSvg: React.FC<OrangeCatSvgProps> = ({
  mood = 'resting',
  animationState,
  lookDirection = null,
  speechPulse = 0,
  size = 128,
  hovered = false,
  className = '',
}) => {
  const effectiveState: CatAnimationState =
    animationState ?? (mood === 'resting' ? 'idle' : mood);
  const uid = useId().replace(/:/g, '');
  const glowId = `catGlow-${uid}`;
  const coatId = `catCoat-${uid}`;
  const coatDarkId = `catCoatDark-${uid}`;
  const bellyId = `catBelly-${uid}`;

  // Keep continuous CSS keyframes active during expressive states or pointer hover,
  // while keeping passive idle/sleeping frames static so Windows DWM layered composition
  // does not burn GPU/CPU recompositing transparent SVG gradients at 60fps in tray mode.
  const isPassivelyResting =
    !hovered && (effectiveState === 'idle' || effectiveState === 'sleeping');

  const bodyAnimClass = isPassivelyResting
    ? ''
    : effectiveState === 'noticing'
      ? 'animate-cat-notice'
      : effectiveState === 'happy' ||
          effectiveState === 'celebrating' ||
          effectiveState === 'greeting'
        ? 'animate-cat-happy'
        : 'animate-cat-breathe';

  const headAnimClass =
    effectiveState === 'curious' || effectiveState === 'notification'
      ? 'animate-cat-curious'
      : effectiveState === 'talking' || hovered
        ? '-translate-y-0.5 transition-transform duration-200'
        : 'transition-transform duration-200';

  const tailAnimClass = isPassivelyResting
    ? ''
    : effectiveState === 'happy' ||
        effectiveState === 'celebrating' ||
        effectiveState === 'greeting'
      ? 'animate-cat-tail-happy'
      : 'animate-cat-tail';

  const shouldLookTowardBubble =
    Boolean(lookDirection) &&
    (effectiveState === 'notification' ||
      effectiveState === 'noticing' ||
      effectiveState === 'talking');
  const pupilShiftX = shouldLookTowardBubble
    ? lookDirection === 'left'
      ? -2.0
      : lookDirection === 'right'
        ? 2.0
        : 0
    : 0;
  const pupilShiftY =
    shouldLookTowardBubble && lookDirection === 'top' ? -1.6 : 0;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 128 128"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label={`Orange companion cat looking ${mood}`}
      className={`select-none transition-transform duration-300 ${className}`}
    >
      <defs>
        <radialGradient id={glowId} cx="50%" cy="55%" r="50%">
          <stop offset="0%" stopColor="#fb923c" stopOpacity={hovered ? '0.45' : '0.32'} />
          <stop offset="100%" stopColor="#fb923c" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={coatId} x1="36" y1="20" x2="94" y2="112" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fed7aa" />
          <stop offset="35%" stopColor="#fb923c" />
          <stop offset="100%" stopColor="#ea580c" />
        </linearGradient>
        <linearGradient id={coatDarkId} x1="64" y1="60" x2="108" y2="102" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#f97316" />
          <stop offset="100%" stopColor="#c2410c" />
        </linearGradient>
        <linearGradient id={bellyId} x1="64" y1="70" x2="64" y2="108" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fff7ed" />
          <stop offset="100%" stopColor="#fed7aa" />
        </linearGradient>
      </defs>

      {/* Soft ambient cushion glow */}
      <ellipse cx="64" cy="109" rx="40" ry="11" fill={`url(#${glowId})`} />

      {/* Ground shadow */}
      <ellipse cx="64" cy="111" rx="29" ry="5.5" fill="#090a0f" fillOpacity="0.48" />

      <g className={bodyAnimClass}>
        {/* Expressive tail */}
        <g className={tailAnimClass}>
          <path
            d={
              mood === 'sleeping'
                ? 'M82 99C97 101 107 95 106 87C105 81 98 81 94 85C91 88 88 92 82 93'
                : 'M84 98C99 98 111 88 109 74C108 67 101 66 97 70C94 73 97 80 94 84C91 88 86 90 82 91'
            }
            stroke="#c2410c"
            strokeWidth="10.5"
            strokeLinecap="round"
          />
          <path
            d={
              mood === 'sleeping'
                ? 'M82 99C97 101 107 95 106 87C105 81 98 81 94 85C91 88 88 92 82 93'
                : 'M84 98C99 98 111 88 109 74C108 67 101 66 97 70C94 73 97 80 94 84C91 88 86 90 82 91'
            }
            stroke={`url(#${coatDarkId})`}
            strokeWidth="6.8"
            strokeLinecap="round"
          />
          <circle
            cx={mood === 'sleeping' ? 101 : 104.5}
            cy={mood === 'sleeping' ? 84.5 : 70.5}
            r="3.2"
            fill="#fff7ed"
          />
        </g>

        {/* Torso */}
        <path
          d="M39 77C36 93 41 109 64 109C87 109 92 93 89 77C87 66 78 60 64 60C50 60 41 66 39 77Z"
          fill={`url(#${coatId})`}
          stroke="#9a3412"
          strokeWidth="2.1"
        />

        {/* Warm cream chest & belly tuft */}
        <path
          d="M50 75C50 86 50 104 64 104C78 104 78 86 78 75C74 71 69 70 64 70C59 70 54 71 50 75Z"
          fill={`url(#${bellyId})`}
        />

        {/* Collar & warm golden bell */}
        <path
          d="M45 68.5C53 74 75 74 83 68.5"
          stroke="#0f172a"
          strokeWidth="4.4"
          strokeLinecap="round"
        />
        <path
          d="M46 68.5C53.5 73.5 74.5 73.5 82 68.5"
          stroke="#f97316"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <circle cx="64" cy="75.5" r="4.3" fill="#fbbf24" stroke="#92400e" strokeWidth="1.2" />
        <circle cx="62.7" cy="74.2" r="1" fill="#fef3c7" />
        <circle cx="64" cy="76.7" r="1" fill="#78350f" />

        {/* Cozy front paws with toe beans hint */}
        <ellipse cx="49.5" cy="105.5" rx="7.8" ry="5.2" fill="#fff7ed" stroke="#9a3412" strokeWidth="1.8" />
        <ellipse cx="78.5" cy="105.5" rx="7.8" ry="5.2" fill="#fff7ed" stroke="#9a3412" strokeWidth="1.8" />
        <path d="M47.5 107.5V105M51.5 107.5V105" stroke="#fdba74" strokeWidth="1.2" strokeLinecap="round" />
        <path d="M76.5 107.5V105M80.5 107.5V105" stroke="#fdba74" strokeWidth="1.2" strokeLinecap="round" />

        {/* Head group */}
        <g className={headAnimClass}>
          {/* Left ear with subtle twitch on hover/active states */}
          <g className={isPassivelyResting ? '' : 'animate-cat-ear'}>
            <path
              d="M36 44L30.5 19.5C29.8 16.8 33.1 14.9 35.4 16.6L52 28.5"
              fill="#fb923c"
              stroke="#9a3412"
              strokeWidth="2.1"
              strokeLinejoin="round"
            />
            <path d="M38 40L34.8 22.8L47 30.8" fill="#fda4af" fillOpacity="0.82" />
          </g>

          {/* Right ear */}
          <path
            d="M92 44L97.5 19.5C98.2 16.8 94.9 14.9 92.6 16.6L76 28.5"
            fill="#fb923c"
            stroke="#9a3412"
            strokeWidth="2.1"
            strokeLinejoin="round"
          />
          <path d="M90 40L93.2 22.8L81 30.8" fill="#fda4af" fillOpacity="0.82" />

          {/* Soft rounded head */}
          <rect
            x="32.5"
            y="25.5"
            width="63"
            height="46.5"
            rx="23.2"
            fill={`url(#${coatId})`}
            stroke="#9a3412"
            strokeWidth="2.1"
          />

          {/* Subtle forehead & cheek tabby stripes */}
          <path d="M64 26.5V34.5" stroke="#c2410c" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M56 28L58 34" stroke="#c2410c" strokeWidth="2.1" strokeLinecap="round" />
          <path d="M72 28L70 34" stroke="#c2410c" strokeWidth="2.1" strokeLinecap="round" />
          <path d="M34.5 49H40.5" stroke="#c2410c" strokeWidth="1.7" strokeLinecap="round" />
          <path d="M34.5 54H39.5" stroke="#c2410c" strokeWidth="1.7" strokeLinecap="round" />
          <path d="M87.5 49H93.5" stroke="#c2410c" strokeWidth="1.7" strokeLinecap="round" />
          <path d="M88.5 54H93.5" stroke="#c2410c" strokeWidth="1.7" strokeLinecap="round" />

          {/* Cream muzzle */}
          <ellipse cx="64" cy="57" rx="15" ry="10.8" fill="#fff7ed" />

          {/* Soft rosy cheeks */}
          <ellipse
            cx="44.5"
            cy="55"
            rx="4.6"
            ry="2.6"
            fill="#fb7185"
            fillOpacity={mood === 'happy' || mood === 'celebrating' ? 0.65 : 0.35}
          />
          <ellipse
            cx="83.5"
            cy="55"
            rx="4.6"
            ry="2.6"
            fill="#fb7185"
            fillOpacity={mood === 'happy' || mood === 'celebrating' ? 0.65 : 0.35}
          />

          {/* Eyes per PetMood */}
          {(mood === 'happy' || mood === 'celebrating') && (
            <g>
              <path
                d="M45.5 47.5C47.8 42.5 53.2 42.5 55.5 47.5"
                stroke="#1e1b24"
                strokeWidth="2.8"
                strokeLinecap="round"
              />
              <path
                d="M72.5 47.5C74.8 42.5 80.2 42.5 82.5 47.5"
                stroke="#1e1b24"
                strokeWidth="2.8"
                strokeLinecap="round"
              />
            </g>
          )}

          {mood === 'sleeping' && (
            <g>
              <path
                d="M45.5 46.8C48.2 49.8 53 49.8 55.5 46.8"
                stroke="#1e1b24"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
              <path
                d="M72.5 46.8C75 49.8 79.8 49.8 82.5 46.8"
                stroke="#1e1b24"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
            </g>
          )}

          {(effectiveState === 'idle' ||
            effectiveState === 'curious' ||
            effectiveState === 'concerned' ||
            effectiveState === 'noticing' ||
            effectiveState === 'notification' ||
            effectiveState === 'talking' ||
            effectiveState === 'greeting') && (
            <g className={isPassivelyResting ? '' : 'animate-cat-blink'}>
              <ellipse
                cx={50.5 + pupilShiftX}
                cy={46.5 + pupilShiftY}
                rx={
                  effectiveState === 'curious' ||
                  effectiveState === 'notification' ||
                  effectiveState === 'noticing'
                    ? 4.9
                    : 4.2
                }
                ry={
                  effectiveState === 'curious' ||
                  effectiveState === 'notification' ||
                  effectiveState === 'noticing'
                    ? 5.3
                    : 4.6
                }
                fill="#111319"
              />
              <ellipse
                cx={77.5 + pupilShiftX}
                cy={46.5 + pupilShiftY}
                rx={
                  effectiveState === 'curious' ||
                  effectiveState === 'notification' ||
                  effectiveState === 'noticing'
                    ? 4.9
                    : 4.2
                }
                ry={
                  effectiveState === 'curious' ||
                  effectiveState === 'notification' ||
                  effectiveState === 'noticing'
                    ? 5.3
                    : 4.6
                }
                fill="#111319"
              />
              <circle cx={49 + pupilShiftX} cy={44.8 + pupilShiftY} r="1.6" fill="#ffffff" />
              <circle cx={76 + pupilShiftX} cy={44.8 + pupilShiftY} r="1.6" fill="#ffffff" />
              <circle cx={52 + pupilShiftX} cy={48.3 + pupilShiftY} r="0.75" fill="#fed7aa" />
              <circle cx={79 + pupilShiftX} cy={48.3 + pupilShiftY} r="0.75" fill="#fed7aa" />
            </g>
          )}

          {/* Mildly concerned gentle eyebrows (never angry) */}
          {mood === 'concerned' && (
            <g>
              <path
                d="M45 39.5L54 37.5"
                stroke="#7c2d12"
                strokeWidth="2"
                strokeLinecap="round"
              />
              <path
                d="M83 39.5L74 37.5"
                stroke="#7c2d12"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </g>
          )}

          {/* Pink nose & gentle / talking mouth */}
          <path d="M61.5 53.5H66.5L64 56.5Z" fill="#fb7185" />
          {effectiveState === 'talking' ? (
            <ellipse
              cx="64"
              cy="59.6"
              rx={speechPulse % 2 === 1 ? 4.6 : 3.9}
              ry={speechPulse % 2 === 1 ? 3.8 : 2.6}
              fill="#9a3412"
              stroke="#7c2d12"
              strokeWidth="1.2"
              className="animate-cat-talk-mouth"
            />
          ) : mood === 'concerned' ? (
            <path
              d="M60 59.5C62 58 66 58 68 59.5"
              stroke="#7c2d12"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
          ) : (
            <path
              d="M59.5 58.2C61.5 60.5 63.5 59.5 64 57.5C64.5 59.5 66.5 60.5 68.5 58.2"
              stroke="#7c2d12"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {/* Whiskers */}
          <path d="M26 51L40.5 53" stroke="#fff7ed" strokeWidth="1.5" strokeLinecap="round" />
          <path d="M25 57L40.5 57" stroke="#fff7ed" strokeWidth="1.5" strokeLinecap="round" />
          <path d="M102 51L87.5 53" stroke="#fff7ed" strokeWidth="1.5" strokeLinecap="round" />
          <path d="M103 57L87.5 57" stroke="#fff7ed" strokeWidth="1.5" strokeLinecap="round" />
        </g>
      </g>

      {/* Subtle state badges */}
      {mood === 'sleeping' && (
        <g
          className={isPassivelyResting ? '' : 'animate-cat-zzz'}
          fill="#fdba74"
          fontFamily="sans-serif"
          fontWeight="700"
        >
          <text x="93" y="28" fontSize="11">
            z
          </text>
          <text x="101" y="21" fontSize="13">
            Z
          </text>
        </g>
      )}

      {mood === 'curious' && (
        <g>
          <circle cx="105" cy="23" r="8.5" fill="#161922" stroke="#fb923c" strokeWidth="1.5" />
          <text
            x="105"
            y="27"
            textAnchor="middle"
            fill="#fdba74"
            fontSize="11.5"
            fontWeight="700"
            fontFamily="sans-serif"
          >
            ?
          </text>
        </g>
      )}

      {mood === 'concerned' && (
        <g>
          <circle cx="105" cy="23" r="8.5" fill="#161922" stroke="#fbbf24" strokeWidth="1.5" />
          <text
            x="105"
            y="27"
            textAnchor="middle"
            fill="#fde68a"
            fontSize="11.5"
            fontWeight="700"
            fontFamily="sans-serif"
          >
            !
          </text>
        </g>
      )}

      {(mood === 'happy' || mood === 'celebrating') && (
        <g fill="#fbbf24">
          <path d="M104 17L105.8 21.2L110 23L105.8 24.8L104 29L102.2 24.8L98 23L102.2 21.2Z" />
          {mood === 'celebrating' && (
            <>
              <circle cx="24" cy="24" r="3" fill="#fb923c" />
              <circle cx="109" cy="36" r="2.5" fill="#34d399" />
              <path d="M26 14L27.2 17L30 18.2L27.2 19.4L26 22.4L24.8 19.4L22 18.2L24.8 17Z" fill="#fde047" />
            </>
          )}
        </g>
      )}
    </svg>
  );
};
