import React from 'react';

interface MotorcycleUnitSvgProps {
  stage: number; // 1..20
  unitId: number | null;
  large?: boolean;
}

export const MotorcycleUnitSvg: React.FC<MotorcycleUnitSvgProps> = ({
  stage,
  unitId,
  large = false,
}) => {
  if (unitId === null) {
    return (
      <div
        className={`flex items-center justify-center ${
          large ? 'h-14 w-36' : 'h-7 w-14'
        } rounded border border-dashed border-slate-300 bg-slate-100/60`}
      >
        <span className="font-mono text-[9px] text-slate-400">Vacío</span>
      </div>
    );
  }

  const w = large ? 136 : 56;
  const h = large ? 54 : 24;

  const hasForks = stage >= 3;
  const hasSwingarm = stage >= 4;
  const hasEngine = stage >= 5;
  const hasRearWheel = stage >= 7;
  const hasFrontWheel = stage >= 8;
  const hasExhaust = stage >= 9;
  const hasTank = stage >= 13;
  const hasHandlebar = stage >= 14;
  const hasHeadlight = stage >= 15;
  const hasSeat = stage >= 16;
  const hasFairing = stage >= 17;
  const isFinalQA = stage >= 20;

  return (
    <svg
      width={w}
      height={h}
      viewBox="0 0 120 48"
      className="overflow-visible select-none"
      aria-label={`Motocicleta #${unitId} en etapa ${stage} de 20`}
    >
      {/* Shadow */}
      <ellipse cx="60" cy="24" rx="46" ry="11" fill="rgba(15,23,42,0.08)" />

      {/* Rear Wheel (left side of top-down view, tail at x=16) */}
      {hasRearWheel && (
        <g>
          <rect x="6" y="18" width="22" height="12" rx="5" fill="#1e293b" />
          <rect x="9" y="20" width="16" height="8" rx="3" fill="#334155" />
          <rect x="15" y="16" width="4" height="16" rx="1" fill="#64748b" />
        </g>
      )}

      {/* Front Wheel (right side of top-down view, front at x=104) */}
      {hasFrontWheel && (
        <g>
          <rect x="92" y="19" width="21" height="10" rx="4.5" fill="#1e293b" />
          <rect x="95" y="21" width="15" height="6" rx="2.5" fill="#334155" />
          <rect x="100" y="17" width="3" height="14" rx="1" fill="#94a3b8" />
        </g>
      )}

      {/* Dual Exhaust Pipes */}
      {hasExhaust && (
        <g>
          <path
            d="M 58 14 L 30 12 L 16 14"
            stroke="#94a3b8"
            strokeWidth="2.6"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M 58 34 L 30 36 L 16 34"
            stroke="#94a3b8"
            strokeWidth="2.6"
            strokeLinecap="round"
            fill="none"
          />
        </g>
      )}

      {/* Swingarm */}
      {hasSwingarm && (
        <path
          d="M 42 20 L 17 19 M 42 28 L 17 29"
          stroke="#475569"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
      )}

      {/* Main Trellis Frame (Stage >= 1) */}
      <path
        d="M 28 24 L 44 18 L 78 19 L 90 24 L 78 29 L 44 30 Z"
        fill="none"
        stroke="#334155"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      <line x1="44" y1="24" x2="86" y2="24" stroke="#475569" strokeWidth="2.2" />

      {/* Engine Block */}
      {hasEngine && (
        <g>
          <rect x="52" y="15" width="20" height="18" rx="3" fill="#64748b" stroke="#334155" strokeWidth="1" />
          <line x1="56" y1="16" x2="56" y2="32" stroke="#94a3b8" strokeWidth="1.2" />
          <line x1="61" y1="16" x2="61" y2="32" stroke="#94a3b8" strokeWidth="1.2" />
          <line x1="66" y1="16" x2="66" y2="32" stroke="#94a3b8" strokeWidth="1.2" />
        </g>
      )}

      {/* Front Forks */}
      {hasForks && (
        <g>
          <line x1="87" y1="17" x2="101" y2="19" stroke="#cbd5e1" strokeWidth="2.5" strokeLinecap="round" />
          <line x1="87" y1="31" x2="101" y2="29" stroke="#cbd5e1" strokeWidth="2.5" strokeLinecap="round" />
          <rect x="85" y="16" width="5" height="16" rx="1.5" fill="#1e293b" />
        </g>
      )}

      {/* Side Fairings */}
      {hasFairing && (
        <path
          d="M 50 15 Q 72 11 90 18 L 90 30 Q 72 37 50 33 Z"
          fill="#0284c7"
          fillOpacity="0.88"
          stroke="#0369a1"
          strokeWidth="1"
        />
      )}

      {/* Fuel Tank */}
      {hasTank && (
        <path
          d="M 55 18 Q 68 15 80 20 L 80 28 Q 68 33 55 30 Z"
          fill="#0369a1"
          stroke="#0c4a6e"
          strokeWidth="1"
        />
      )}

      {/* Seat */}
      {hasSeat && (
        <rect
          x="30"
          y="19"
          width="24"
          height="10"
          rx="4"
          fill="#0f172a"
          stroke="#334155"
          strokeWidth="0.8"
        />
      )}

      {/* Handlebars */}
      {hasHandlebar && (
        <g>
          <path
            d="M 85 7 L 88 18 L 88 30 L 85 41"
            fill="none"
            stroke="#0f172a"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
          <rect x="83" y="5" width="4" height="5" rx="1.2" fill="#334155" />
          <rect x="83" y="38" width="4" height="5" rx="1.2" fill="#334155" />
        </g>
      )}

      {/* LED Headlight */}
      {hasHeadlight && (
        <g>
          <path d="M 92 20 L 98 22 L 98 26 L 92 28 Z" fill="#fef08a" stroke="#eab308" strokeWidth="0.8" />
          {isFinalQA && (
            <polygon
              points="98,21 116,15 116,33 98,27"
              fill="rgba(250, 204, 21, 0.25)"
            />
          )}
        </g>
      )}
    </svg>
  );
};
