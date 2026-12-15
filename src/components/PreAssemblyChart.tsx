import React from 'react';
import { PreAssemblyEvaluationResult } from '../types/preAssembly';
import { formatDurationVerbose } from '../data/preAssembly';

interface PreAssemblyChartProps {
  evaluation: PreAssemblyEvaluationResult;
  title: string;
  subtitle: string;
  maxYMinOverride?: number;
  badgeText?: string;
  badgeTone?: 'initial' | 'projected' | 'applied';
}

export const PreAssemblyChart: React.FC<PreAssemblyChartProps> = ({
  evaluation,
  title,
  subtitle,
  maxYMinOverride,
  badgeText,
  badgeTone = 'initial',
}) => {
  const targetMin = evaluation.targetTimeSec / 60;
  const maxEstMin = evaluation.stations.reduce(
    (max, s) => Math.max(max, s.estimatedTotalSec / 60),
    targetMin
  );
  const maxYMin =
    maxYMinOverride ?? Math.max(10, Math.ceil((maxEstMin * 1.18) / 10) * 10);

  const targetBottomPct = Math.min(100, (targetMin / maxYMin) * 100);

  const badgeClass =
    badgeTone === 'applied'
      ? 'text-emerald-700'
      : badgeTone === 'projected'
        ? 'text-sky-700'
        : 'text-slate-600';

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
            {badgeText && (
              <span className={`font-mono text-[11px] font-semibold ${badgeClass}`}>
                · {badgeText}
              </span>
            )}
          </div>
          <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600">
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-sm bg-emerald-600" />
            Correcto
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-sm bg-sky-600" />
            Excedente
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-sm bg-rose-600" />
            Faltan personas
          </span>
          <span className="flex items-center gap-1.5 font-medium text-emerald-800">
            <span className="inline-block h-0.5 w-4 border-t-2 border-dashed border-emerald-600" />
            Meta ({Math.round(targetMin)} min)
          </span>
        </div>
      </div>

      {/* Plot Area */}
      <div className="relative mt-6 h-64 pl-11 pr-2">
        {/* Horizontal Gridlines */}
        {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
          const val = Math.round(maxYMin * ratio);
          return (
            <div
              key={ratio}
              className="pointer-events-none absolute inset-x-11 border-t border-slate-100"
              style={{ bottom: `${ratio * 100}%` }}
            >
              <span className="absolute -left-11 -top-2 font-mono text-[11px] text-slate-400 tabular-nums">
                {val}m
              </span>
            </div>
          );
        })}

        {/* Target Time Horizontal Dashed Reference Line */}
        <div
          className="pointer-events-none absolute inset-x-11 z-10 border-t-2 border-dashed border-emerald-600"
          style={{ bottom: `${targetBottomPct}%` }}
        >
          <span className="absolute right-0 -top-5 rounded bg-emerald-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-800 tabular-nums">
            Meta {Math.round(targetMin)} min
          </span>
        </div>

        {/* Station Bars */}
        <div className="relative z-0 flex h-full items-end gap-2">
          {evaluation.stations.map((st) => {
            const estMin = st.estimatedTotalSec / 60;
            const barHeightPct = Math.min(100, Math.max(2, (estMin / maxYMin) * 100));
            const barColor =
              st.status === 'shortage'
                ? 'bg-rose-600'
                : st.status === 'surplus'
                  ? 'bg-sky-600'
                  : 'bg-emerald-600';
            const valueColor =
              st.status === 'shortage'
                ? 'text-rose-700'
                : st.status === 'surplus'
                  ? 'text-sky-700'
                  : 'text-emerald-700';

            return (
              <div
                key={st.stationId}
                title={`${st.code} · ${st.name}${st.isSymmetric ? ` · Simétrico (${st.requiredUnits} pzas)` : ''} · ${st.assignedPeople}/${st.requiredPeople} pers. · Estimado: ${formatDurationVerbose(st.estimatedTotalSec)}`}
                className="flex h-full min-w-0 flex-1 flex-col items-center justify-end"
              >
                <span
                  className={`mb-1 font-mono text-[10px] font-semibold tabular-nums ${valueColor}`}
                >
                  {Math.round(estMin)}m
                </span>
                <div
                  className={`w-full max-w-[44px] rounded-t-sm transition-all ${barColor}`}
                  style={{ height: `${barHeightPct}%` }}
                />
              </div>
            );
          })}
        </div>
      </div>

      {/* X-Axis Labels */}
      <div className="mt-2 flex items-start gap-2 pl-11 pr-2">
        {evaluation.stations.map((st) => (
          <div key={st.stationId} className="min-w-0 flex-1 text-center">
            <div className="truncate font-mono text-[10px] font-semibold text-slate-800 tabular-nums">
              {st.code}
              {st.isSymmetric ? ' ×2' : ''}
            </div>
            <div
              className={`truncate font-mono text-[9.5px] tabular-nums ${
                st.status === 'shortage'
                  ? 'font-semibold text-rose-700'
                  : st.status === 'surplus'
                    ? 'text-sky-700'
                    : 'text-slate-500'
              }`}
            >
              {st.assignedPeople}/{st.requiredPeople}p
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
