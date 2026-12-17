import React from 'react';
import { LineAnalytics, SimulationSettings } from '../types/simulation';
import { getEffectiveTransferSec } from '../utils/simulationEngine';

interface YamazumiChartProps {
  analytics: LineAnalytics;
  settings: SimulationSettings;
  selectedStationId: number;
  onSelectStation: (id: number) => void;
  title?: string;
  subtitle?: string;
  maxYOverride?: number;
}

export const YamazumiChart: React.FC<YamazumiChartProps> = ({
  analytics,
  settings,
  selectedStationId,
  onSelectStation,
  title,
  subtitle,
  maxYOverride,
}) => {
  const effectiveTransferSec = getEffectiveTransferSec(settings.transferTimeSec);
  const maxY =
    maxYOverride ??
    Math.max(
      settings.taktTimeSec + 10,
      analytics.effectiveSystemCycleSec + 8,
      60
    );

  const taktBottomPct = (settings.taktTimeSec / maxY) * 100;
  const bottleneckBottomPct = (analytics.effectiveSystemCycleSec / maxY) * 100;
  const emptySlotHeightPct = Math.min(100, Math.max(22, taktBottomPct));
  const hasAnyEmptySide = analytics.stations.some(
    (st) => !st.hasLeftOperator || !st.hasRightOperator
  );

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            {title ?? 'Gráfico'}
          </h2>
          <p className="text-xs text-slate-500">
            {subtitle ??
              `Cada estación muestra el tiempo estándar (+17%) del operador izquierdo y derecho más la transferencia estándar (${effectiveTransferSec.toFixed(1)} s).`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-5 text-xs text-slate-600">
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-sm bg-sky-600" />
            Operador Izquierdo
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-sm bg-slate-700" />
            Operador Derecho
          </span>
          {hasAnyEmptySide && (
            <span className="flex items-center gap-1.5 font-medium text-amber-800">
              <span className="inline-block h-2.5 w-2.5 rounded-sm border border-dashed border-amber-500 bg-amber-50" />
              Espacio vacío (sin op.)
            </span>
          )}
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-4 bg-emerald-600" />
            Takt ({settings.taktTimeSec} s)
          </span>
          {!analytics.meetsTakt && (
            <span className="flex items-center gap-1.5 text-rose-700 font-medium">
              <span className="inline-block h-0.5 w-4 border-t-2 border-dashed border-rose-600" />
              Cuello ({analytics.effectiveSystemCycleSec.toFixed(1)} s)
            </span>
          )}
        </div>
      </div>

      {/* Chart Plot Area */}
      <div className="relative mt-6 h-80 pl-11 pr-2">
        {/* Horizontal Gridlines */}
        {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
          const val = Math.round(maxY * ratio);
          return (
            <div
              key={ratio}
              className="pointer-events-none absolute inset-x-11 border-t border-slate-100"
              style={{ bottom: `${ratio * 100}%` }}
            >
              <span className="absolute -left-11 -top-2 font-mono text-[11px] text-slate-400 tabular-nums">
                {val}s
              </span>
            </div>
          );
        })}

        {/* Takt Time Reference Line */}
        <div
          className="pointer-events-none absolute inset-x-11 z-10 border-t-2 border-emerald-600"
          style={{ bottom: `${taktBottomPct}%` }}
        >
          <span className="absolute right-0 -top-5 rounded bg-emerald-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-800 tabular-nums">
            Takt {settings.taktTimeSec} s
          </span>
        </div>

        {/* System Bottleneck Line (shown only when Takt Time is exceeded) */}
        {!analytics.meetsTakt && (
          <div
            className="pointer-events-none absolute inset-x-11 z-10 border-t-2 border-dashed border-rose-600"
            style={{ bottom: `${bottleneckBottomPct}%` }}
          >
            <span className="absolute left-1 -top-5 rounded bg-rose-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-rose-800 tabular-nums">
              Cuello {analytics.bottleneckCode}: {analytics.effectiveSystemCycleSec.toFixed(1)} s
            </span>
          </div>
        )}

        {/* Station Dual Bars */}
        <div className="relative z-0 flex h-full items-end gap-1.5">
          {analytics.stations.map((st) => {
            const hasLeft = st.hasLeftOperator;
            const hasRight = st.hasRightOperator;
            const isDispareja = !hasLeft || !hasRight;
            const leftTotal = hasLeft ? st.effLeft + effectiveTransferSec : 0;
            const rightTotal = hasRight ? st.effRight + effectiveTransferSec : 0;
            const leftH = Math.min(100, (leftTotal / maxY) * 100);
            const rightH = Math.min(100, (rightTotal / maxY) * 100);
            const transferH = Math.min(100, (effectiveTransferSec / maxY) * 100);
            const isSelected = st.id === selectedStationId;

            return (
              <button
                key={st.id}
                type="button"
                onClick={() => onSelectStation(st.id)}
                title={`${st.code} ${st.name} · Estándar (+17%) · Izq: ${
                  hasLeft ? `${st.effLeft.toFixed(1)}s` : 'Sin operador (0s)'
                } · Der: ${
                  hasRight ? `${st.effRight.toFixed(1)}s` : 'Sin operador (0s)'
                } · Total estándar: ${st.totalStationCycle.toFixed(1)}s`}
                className={`group flex h-full flex-1 flex-col justify-end rounded-t px-0.5 pt-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 ${
                  isSelected
                    ? 'bg-sky-50/80 ring-1 ring-sky-500'
                    : st.isBottleneck
                      ? 'bg-rose-50/60'
                      : isDispareja
                        ? 'bg-amber-50/50'
                        : 'hover:bg-slate-50'
                }`}
              >
                <div className="flex h-full w-full items-end justify-center gap-0.5">
                  {/* Left Bar or Empty Slot */}
                  {hasLeft ? (
                    <div
                      className={`relative w-1/2 rounded-t-sm transition-all ${
                        leftTotal > settings.taktTimeSec
                          ? 'bg-rose-600'
                          : 'bg-sky-600 group-hover:bg-sky-500'
                      }`}
                      style={{ height: `${leftH}%` }}
                    >
                      <div
                        className="absolute inset-x-0 bottom-0 bg-slate-900/20"
                        style={{ height: `${leftH > 0 ? (transferH / leftH) * 100 : 0}%` }}
                      />
                    </div>
                  ) : (
                    <div
                      className="flex w-1/2 items-center justify-center overflow-hidden rounded-t-sm border border-dashed border-amber-500 bg-amber-50/60"
                      style={{ height: `${emptySlotHeightPct}%` }}
                    >
                      <span className="font-mono text-[8px] font-semibold text-amber-700 [writing-mode:vertical-rl] rotate-180 select-none">
                        Sin op.
                      </span>
                    </div>
                  )}

                  {/* Right Bar or Empty Slot */}
                  {hasRight ? (
                    <div
                      className={`relative w-1/2 rounded-t-sm transition-all ${
                        rightTotal > settings.taktTimeSec
                          ? 'bg-rose-600'
                          : 'bg-slate-700 group-hover:bg-slate-600'
                      }`}
                      style={{ height: `${rightH}%` }}
                    >
                      <div
                        className="absolute inset-x-0 bottom-0 bg-slate-900/25"
                        style={{ height: `${rightH > 0 ? (transferH / rightH) * 100 : 0}%` }}
                      />
                    </div>
                  ) : (
                    <div
                      className="flex w-1/2 items-center justify-center overflow-hidden rounded-t-sm border border-dashed border-amber-500 bg-amber-50/60"
                      style={{ height: `${emptySlotHeightPct}%` }}
                    >
                      <span className="font-mono text-[8px] font-semibold text-amber-700 [writing-mode:vertical-rl] rotate-180 select-none">
                        Sin op.
                      </span>
                    </div>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* X-Axis Station Labels */}
      <div className="mt-2 flex items-center gap-1.5 pl-11 pr-2">
        {analytics.stations.map((st) => {
          const isDispareja = !st.hasLeftOperator || !st.hasRightOperator;
          return (
            <button
              key={st.id}
              type="button"
              onClick={() => onSelectStation(st.id)}
              className={`flex-1 text-center font-mono text-[10px] tabular-nums ${
                st.id === selectedStationId
                  ? 'font-semibold text-sky-700'
                  : st.isBottleneck
                    ? 'font-semibold text-rose-700'
                    : isDispareja
                      ? 'font-semibold text-amber-700'
                      : 'text-slate-500'
              }`}
            >
              {st.code}
            </button>
          );
        })}
      </div>
    </div>
  );
};
