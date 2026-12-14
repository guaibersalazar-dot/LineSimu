import React from 'react';
import { OperatorState } from '../types/simulation';

interface OperatorFigureSvgProps {
  side: 'left' | 'right';
  state: OperatorState;
  isRunning: boolean;
  large?: boolean;
}

export const OperatorFigureSvg: React.FC<OperatorFigureSvgProps> = ({
  side,
  state,
  isRunning,
  large = false,
}) => {
  const isAssembling = state === 'assembling' && isRunning;
  const isWaitingPartner = state === 'waiting_partner';
  const isBlocked = state === 'blocked' || state === 'waiting_line';
  const isStarved = state === 'starved';

  const bodyColor =
    side === 'left' ? '#0284c7' : '#334155'; // Sky-blue left jacket, deep slate right jacket
  const helmetColor =
    isBlocked
      ? '#dc2626'
      : isWaitingPartner
        ? '#d97706'
        : isStarved
          ? '#94a3b8'
          : '#0f172a';

  // Left operator sits at top facing DOWN (+Y); Right operator sits at bottom facing UP (-Y)
  const rotation = side === 'left' ? 0 : 180;
  const animClass = isAssembling
    ? side === 'left'
      ? 'animate-work-left'
      : 'animate-work-right'
    : '';

  const size = large ? 62 : 32;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      className="overflow-visible select-none"
      aria-hidden="true"
    >
      <g transform={`rotate(${rotation} 24 24)`}>
        {/* Shoulders / Torso */}
        <rect
          x="11"
          y="10"
          width="26"
          height="14"
          rx="6"
          fill={bodyColor}
          opacity={isStarved ? 0.5 : 1}
        />

        {/* Arms + Pneumatic Tool */}
        <g className={animClass}>
          {isAssembling ? (
            <>
              {/* Extended arms reaching down toward motorcycle */}
              <path
                d="M 14 21 L 16 34 L 22 36"
                fill="none"
                stroke={bodyColor}
                strokeWidth="4.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M 34 21 L 32 34 L 26 36"
                fill="none"
                stroke={bodyColor}
                strokeWidth="4.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {/* Tool / Torque Wrench */}
              <rect x="21" y="34" width="6" height="9" rx="1.5" fill="#475569" />
              <circle
                cx="24"
                cy="44"
                r="4"
                fill="none"
                stroke="#0284c7"
                strokeWidth="1.6"
                className="animate-torque"
              />
            </>
          ) : isWaitingPartner ? (
            <>
              {/* Relaxed arms with slight pause posture */}
              <path
                d="M 13 21 L 11 30"
                fill="none"
                stroke={bodyColor}
                strokeWidth="4"
                strokeLinecap="round"
              />
              <path
                d="M 35 21 L 37 30"
                fill="none"
                stroke={bodyColor}
                strokeWidth="4"
                strokeLinecap="round"
              />
            </>
          ) : (
            <>
              {/* Neutral / Standby arms */}
              <path
                d="M 13 21 L 12 28"
                fill="none"
                stroke={bodyColor}
                strokeWidth="3.8"
                strokeLinecap="round"
                opacity={isStarved ? 0.55 : 1}
              />
              <path
                d="M 35 21 L 36 28"
                fill="none"
                stroke={bodyColor}
                strokeWidth="3.8"
                strokeLinecap="round"
                opacity={isStarved ? 0.55 : 1}
              />
            </>
          )}
        </g>

        {/* Hard Hat / Head */}
        <circle cx="24" cy="17" r="7.5" fill={helmetColor} />
        <path
          d="M 18 19 Q 24 22 30 19"
          fill="none"
          stroke="#e2e8f0"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
      </g>
    </svg>
  );
};
