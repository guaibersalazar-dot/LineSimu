import React, { useMemo } from 'react';
import { Sparkles, Check, RotateCcw, ArrowRight } from 'lucide-react';
import {
  OptimizationPlan,
  SimulationSettings,
  StationConfig,
} from '../types/simulation';
import { buildBottleneckOptimizationPlan } from '../utils/optimizer';

interface BottleneckOptimizerProps {
  configs: StationConfig[];
  settings: SimulationSettings;
  plan?: OptimizationPlan;
  appliedPlan?: OptimizationPlan | null;
  previousConfigsSnapshot: StationConfig[] | null;
  onApplyPlan: (appliedPlan: OptimizationPlan) => void;
  onRevertPlan: () => void;
  onOpenYamazumiTab?: () => void;
}

export const BottleneckOptimizer: React.FC<BottleneckOptimizerProps> = ({
  configs,
  settings,
  plan: providedPlan,
  appliedPlan = null,
  previousConfigsSnapshot,
  onApplyPlan,
  onRevertPlan,
  onOpenYamazumiTab,
}) => {
  const computedPlan = useMemo(
    () => providedPlan ?? buildBottleneckOptimizationPlan(configs, settings),
    [providedPlan, configs, settings]
  );
  const plan = computedPlan;
  const showingAppliedImpact = Boolean(appliedPlan && plan.moves.length === 0);
  const summaryPlan = showingAppliedImpact && appliedPlan ? appliedPlan : plan;

  const cycleGain =
    summaryPlan.beforeAnalytics.effectiveSystemCycleSec -
    summaryPlan.afterAnalytics.effectiveSystemCycleSec;
  const effGain =
    summaryPlan.afterAnalytics.lineEfficiencyPct -
    summaryPlan.beforeAnalytics.lineEfficiencyPct;
  const throughputGain =
    summaryPlan.afterAnalytics.theoreticalThroughputPerHour -
    summaryPlan.beforeAnalytics.theoreticalThroughputPerHour;

  const addedStationsCount =
    summaryPlan.afterAnalytics.stations.length -
    summaryPlan.beforeAnalytics.stations.length;

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-3">
        <div className="max-w-3xl">
          <h2 className="text-base font-semibold text-slate-900">
            {settings.peakBalancingMode
              ? 'Optimizador (Balanceo por Picos)'
              : 'Optimizador (Balanceo por Subtareas)'}
          </h2>
          <p className="text-xs text-slate-500">
            {settings.peakBalancingMode
              ? 'Trabaja con 1 sola subtarea por lado y siempre en el mismo lado: primero verifica si hay estaciones adyacentes del mismo lado (sin Bloqueo) que quepan dentro de la otra sin superar el Takt Time; luego, si una estación sobrepasa el Takt Time, pasa su excedente a la siguiente estación del mismo lado (Pasar actividad de X seg de la estación A a la estación B); y si esa siguiente estación no lo puede recibir, lo coloca en la estación vacía más próxima adelante en el mismo lado (Continuación de ensamble de la estación X).'
              : 'Dentro de una misma estación solo cambia entre lado izquierdo y derecho las subtareas habilitadas. Entre estaciones adyacentes solo transfiere subtareas sin Bloqueo al mismo lado (izquierdo con izquierdo y derecho con derecho); si un lado queda vacío (sin operador), corre las operaciones permitidas de la estación siguiente para rellenarlo, y si es necesario para no sobrepasar el Takt Time crea nuevas estaciones al final de la línea.'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {previousConfigsSnapshot && (
            <button
              type="button"
              onClick={onRevertPlan}
              className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Revertir último cambio
            </button>
          )}
          <button
            type="button"
            disabled={plan.moves.length === 0}
            onClick={() => onApplyPlan(plan)}
            className="flex items-center gap-1.5 rounded-lg bg-sky-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-sky-800 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Aplicar Plan ({plan.moves.length} mejoras)
          </button>
        </div>
      </div>

      {previousConfigsSnapshot && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50/60 px-4 py-2.5 text-xs text-emerald-900">
          <span>
            Plan de mejora aplicado ({previousConfigsSnapshot.length} estaciones anteriores a {configs.length} estaciones actuales). El gráfico optimizado ya está disponible debajo del gráfico original.
          </span>
          {onOpenYamazumiTab && (
            <button
              type="button"
              onClick={onOpenYamazumiTab}
              className="flex items-center gap-1 rounded-md border border-emerald-300 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-50 whitespace-nowrap shrink-0"
            >
              Ver Gráficos Comparativos
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}

      {/* Before / After Impact Matrix */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="min-w-0 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
          <div className="text-xs text-slate-500">Tiempo de Ciclo del Sistema</div>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 font-mono tabular-nums">
            <span className="whitespace-nowrap text-xs text-slate-500">
              {summaryPlan.beforeAnalytics.effectiveSystemCycleSec.toFixed(1)} segundos
            </span>
            <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            <span className="whitespace-nowrap text-sm font-semibold text-slate-900">
              {summaryPlan.afterAnalytics.effectiveSystemCycleSec.toFixed(1)} segundos
            </span>
          </div>
          <div className="mt-1.5 font-mono text-xs font-medium text-emerald-700 tabular-nums">
            {cycleGain > 0
              ? `-${cycleGain.toFixed(1)} segundos por unidad`
              : 'Sin reducción adicional'}
          </div>
        </div>

        <div className="min-w-0 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
          <div className="text-xs text-slate-500">
            {addedStationsCount > 0
              ? `Eficiencia Real de la Línea (${summaryPlan.beforeAnalytics.stations.length} a ${summaryPlan.afterAnalytics.stations.length} estaciones · ${summaryPlan.afterAnalytics.totalOperators} personas)`
              : `Eficiencia Real de la Línea (${summaryPlan.afterAnalytics.stations.length} estaciones · ${summaryPlan.afterAnalytics.totalOperators} personas)`}
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 font-mono tabular-nums">
            <span className="whitespace-nowrap text-xs text-slate-500">
              {summaryPlan.beforeAnalytics.lineEfficiencyPct.toFixed(1)}%
            </span>
            <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            <span className="whitespace-nowrap text-sm font-semibold text-slate-900">
              {summaryPlan.afterAnalytics.lineEfficiencyPct.toFixed(1)}%
            </span>
          </div>
          <div className="mt-1.5 font-mono text-xs font-medium text-emerald-700 tabular-nums">
            {effGain > 0 ? `+${effGain.toFixed(1)} puntos porcentuales` : 'Balance óptimo'}
          </div>
        </div>

        <div className="min-w-0 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
          <div className="text-xs text-slate-500">Cadencia Teórica</div>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 font-mono tabular-nums">
            <span className="whitespace-nowrap text-xs text-slate-500">
              {summaryPlan.beforeAnalytics.theoreticalThroughputPerHour.toFixed(1)} unidades/hora
            </span>
            <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            <span className="whitespace-nowrap text-sm font-semibold text-slate-900">
              {summaryPlan.afterAnalytics.theoreticalThroughputPerHour.toFixed(1)} unidades/hora
            </span>
          </div>
          <div className="mt-1.5 font-mono text-xs font-medium text-emerald-700 tabular-nums">
            {throughputGain > 0
              ? `+${throughputGain.toFixed(1)} motocicletas por hora`
              : 'Estable'}
          </div>
        </div>

        <div className="min-w-0 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
          <div className="text-xs text-slate-500">
            Tiempo de Ocio de la Línea (Segundos y Porcentaje)
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 font-mono tabular-nums">
            <span className="whitespace-nowrap text-xs text-slate-500">
              {summaryPlan.beforeAnalytics.totalIdleTimeSec.toFixed(1)} segundos ({summaryPlan.beforeAnalytics.idleTimePct.toFixed(1)}%)
            </span>
            <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            <span className="whitespace-nowrap text-sm font-semibold text-slate-900">
              {summaryPlan.afterAnalytics.totalIdleTimeSec.toFixed(1)} segundos ({summaryPlan.afterAnalytics.idleTimePct.toFixed(1)}%)
            </span>
          </div>
          <div className="mt-1.5 font-mono text-xs text-slate-600 tabular-nums">
            Tiempo total de trabajo: {summaryPlan.afterAnalytics.totalWorkContentSec.toFixed(1)} segundos
          </div>
        </div>
      </div>

      {/* Applied Changes History (preserved after applying the plan) */}
      {appliedPlan && appliedPlan.moves.length > 0 && (
        <div className="mt-5">
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-semibold text-emerald-900">
              Cambios Aplicados Realizados ({appliedPlan.moves.length})
            </h3>
            <span className="rounded bg-emerald-50 px-2 py-0.5 font-mono text-[11px] font-medium text-emerald-800">
              Plan aplicado a la línea
            </span>
          </div>
          <div className="divide-y divide-emerald-100 rounded-lg border border-emerald-200 bg-emerald-50/20">
            {appliedPlan.moves.map((move, idx) => (
              <div
                key={`applied-${move.id}`}
                className="flex items-center justify-between gap-4 px-3.5 py-2.5 text-xs"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="font-mono text-emerald-700 tabular-nums">
                    {String(idx + 1).padStart(2, '0')}.
                  </span>
                  <span className="text-slate-800">{move.description}</span>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[11px] font-medium text-emerald-800">
                    Aplicado
                  </span>
                  <span
                    className={`font-mono font-medium tabular-nums ${
                      move.type === 'create_station'
                        ? 'text-sky-700'
                        : 'text-emerald-700'
                    }`}
                  >
                    {move.type === 'create_station'
                      ? 'Nueva estación'
                      : `-${move.impactSec.toFixed(1)} segundos`}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Actionable Recommendations List */}
      {(plan.moves.length > 0 || !appliedPlan) && (
        <div className="mt-5">
          <h3 className="mb-2.5 text-xs font-semibold text-slate-800">
            Secuencia de Mejoras Propuestas ({plan.moves.length})
          </h3>
          {plan.moves.length === 0 ? (
            <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50/60 px-4 py-3 text-xs text-emerald-800">
              <Check className="h-4 w-4 shrink-0" />
              <span>
                La línea ya se encuentra equilibrada respecto al Takt Time objetivo ({settings.taktTimeSec} segundos) y las estaciones adyacentes.
              </span>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
              {plan.moves.map((move, idx) => (
                <div
                  key={move.id}
                  className="flex items-center justify-between gap-4 px-3.5 py-2.5 text-xs"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-mono text-slate-400 tabular-nums">
                      {String(idx + 1).padStart(2, '0')}.
                    </span>
                    <span className="text-slate-800">{move.description}</span>
                  </div>
                  <span
                    className={`shrink-0 font-mono font-medium tabular-nums ${
                      move.type === 'create_station'
                        ? 'text-sky-700'
                        : 'text-emerald-700'
                    }`}
                  >
                    {move.type === 'create_station'
                      ? 'Nueva estación'
                      : `-${move.impactSec.toFixed(1)} segundos`}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
