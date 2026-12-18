import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  Lock,
  Plus,
  Trash2,
} from 'lucide-react';
import { DEFAULT_ZONES } from '../data/stations';
import { LineAnalytics, StationConfig, Subtask } from '../types/simulation';

interface StationsTableProps {
  configs: StationConfig[];
  analytics: LineAnalytics;
  selectedStationId: number;
  onSelectStation: (id: number) => void;
  onUpdateStation: (id: number, patch: Partial<StationConfig>) => void;
  onAddSubtask: (
    stationId: number,
    side: 'left' | 'right',
    name: string,
    timeSec: number,
    canSwitchSide: boolean,
    lockedToStation?: boolean
  ) => void;
  onUpdateSubtask: (
    stationId: number,
    side: 'left' | 'right',
    subtaskId: string,
    patch: Partial<Subtask>
  ) => void;
  onDeleteSubtask: (
    stationId: number,
    side: 'left' | 'right',
    subtaskId: string
  ) => void;
  onMoveSubtaskSide: (
    stationId: number,
    fromSide: 'left' | 'right',
    subtaskId: string
  ) => void;
  onMoveSubtaskStation: (
    fromStationId: number,
    toStationId: number,
    side: 'left' | 'right',
    subtaskId: string
  ) => void;
  onAddStation: (name: string, zone: string) => void;
  onDeleteStation: (id: number) => void;
  sectionMode?: 'all' | 'table-only' | 'subtasks-only';
  zoneFilter?: string;
  onZoneFilterChange?: (zone: string) => void;
  search?: string;
  onSearchChange?: (query: string) => void;
  peakBalancingMode?: boolean;
  onTogglePeakBalancing?: (enabled: boolean) => void;
}

export const StationsTable: React.FC<StationsTableProps> = ({
  configs,
  analytics,
  selectedStationId,
  onSelectStation,
  onUpdateStation,
  onAddSubtask,
  onUpdateSubtask,
  onDeleteSubtask,
  onMoveSubtaskSide,
  onMoveSubtaskStation,
  onAddStation,
  onDeleteStation,
  sectionMode = 'all',
  zoneFilter: controlledZoneFilter,
  onZoneFilterChange,
  search: controlledSearch,
  onSearchChange,
  peakBalancingMode = false,
  onTogglePeakBalancing,
}) => {
  const [newStationName, setNewStationName] = useState('');
  const [newStationZone, setNewStationZone] = useState(DEFAULT_ZONES[0]);
  const [localZoneFilter, setLocalZoneFilter] = useState<string>('Todas');
  const [localSearch, setLocalSearch] = useState('');
  const zoneFilter = controlledZoneFilter ?? localZoneFilter;
  const setZoneFilter = onZoneFilterChange ?? setLocalZoneFilter;
  const search = controlledSearch ?? localSearch;
  const setSearch = onSearchChange ?? setLocalSearch;
  const [subtaskViewMode, setSubtaskViewMode] = useState<'station' | 'all'>(
    'station'
  );
  const [globalSideFilter, setGlobalSideFilter] = useState<
    'all' | 'left' | 'right'
  >('all');

  // New subtask draft inputs (per side for selected station)
  const [newLeftName, setNewLeftName] = useState('');
  const [newLeftSec, setNewLeftSec] = useState(8);
  const [newLeftCanSwitch, setNewLeftCanSwitch] = useState(true);
  const [newLeftLocked, setNewLeftLocked] = useState(false);
  const [newRightName, setNewRightName] = useState('');
  const [newRightSec, setNewRightSec] = useState(8);
  const [newRightCanSwitch, setNewRightCanSwitch] = useState(true);
  const [newRightLocked, setNewRightLocked] = useState(false);

  // Global add-subtask draft
  const [globalAddStationId, setGlobalAddStationId] = useState<number>(
    selectedStationId
  );
  const [globalAddSide, setGlobalAddSide] = useState<'left' | 'right'>('left');
  const [globalAddName, setGlobalAddName] = useState('');
  const [globalAddSec, setGlobalAddSec] = useState(8);
  const [globalAddCanSwitch, setGlobalAddCanSwitch] = useState(true);
  const [globalAddLocked, setGlobalAddLocked] = useState(false);

  const uniqueZones = useMemo(() => {
    const set = new Set<string>(DEFAULT_ZONES);
    for (const c of configs) {
      if (c.zone.trim()) set.add(c.zone.trim());
    }
    return Array.from(set);
  }, [configs]);

  const activeZonesInUse = useMemo(() => {
    const set = new Set<string>();
    for (const c of configs) {
      if (c.zone.trim()) set.add(c.zone.trim());
    }
    return ['Todas', ...Array.from(set)];
  }, [configs]);

  const effectiveZoneFilter = activeZonesInUse.includes(zoneFilter)
    ? zoneFilter
    : 'Todas';

  const rows = configs
    .map((cfg, idx) => ({ cfg, stats: analytics.stations[idx] }))
    .filter(({ cfg }) =>
      effectiveZoneFilter === 'Todas' ? true : cfg.zone === effectiveZoneFilter
    )
    .filter(({ cfg }) => {
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (
        cfg.code.toLowerCase().includes(q) ||
        cfg.name.toLowerCase().includes(q) ||
        cfg.zone.toLowerCase().includes(q) ||
        cfg.leftSubtasks.some((s) => s.name.toLowerCase().includes(q)) ||
        cfg.rightSubtasks.some((s) => s.name.toLowerCase().includes(q))
      );
    });

  const selectedStation =
    configs.find((c) => c.id === selectedStationId) ?? configs[0];

  const effectiveGlobalAddStationId = configs.some(
    (c) => c.id === globalAddStationId
  )
    ? globalAddStationId
    : (configs[0]?.id ?? 1);

  const effectiveGlobalAddStation =
    configs.find((c) => c.id === effectiveGlobalAddStationId) ?? configs[0];

  const globalTargetSideOccupied = Boolean(
    peakBalancingMode &&
      effectiveGlobalAddStation &&
      (globalAddSide === 'left'
        ? effectiveGlobalAddStation.leftSubtasks.length
        : effectiveGlobalAddStation.rightSubtasks.length) >= 1
  );

  const handleAddLeft = (e: React.FormEvent) => {
    e.preventDefault();
    if (peakBalancingMode && selectedStation.leftSubtasks.length >= 1) return;
    const trimmed = newLeftName.trim();
    if (!trimmed) return;
    onAddSubtask(
      selectedStation.id,
      'left',
      trimmed,
      Math.max(1, Math.min(180, Number(newLeftSec) || 1)),
      newLeftCanSwitch,
      newLeftLocked
    );
    setNewLeftName('');
    setNewLeftSec(8);
    setNewLeftCanSwitch(true);
    setNewLeftLocked(false);
  };

  const handleAddRight = (e: React.FormEvent) => {
    e.preventDefault();
    if (peakBalancingMode && selectedStation.rightSubtasks.length >= 1) return;
    const trimmed = newRightName.trim();
    if (!trimmed) return;
    onAddSubtask(
      selectedStation.id,
      'right',
      trimmed,
      Math.max(1, Math.min(180, Number(newRightSec) || 1)),
      newRightCanSwitch,
      newRightLocked
    );
    setNewRightName('');
    setNewRightSec(8);
    setNewRightCanSwitch(true);
    setNewRightLocked(false);
  };

  const handleGlobalAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (globalTargetSideOccupied) return;
    const trimmed = globalAddName.trim();
    if (!trimmed) return;
    onAddSubtask(
      effectiveGlobalAddStationId,
      globalAddSide,
      trimmed,
      Math.max(1, Math.min(180, Number(globalAddSec) || 1)),
      globalAddCanSwitch,
      globalAddLocked
    );
    setGlobalAddName('');
    setGlobalAddSec(8);
    setGlobalAddCanSwitch(true);
    setGlobalAddLocked(false);
  };

  const allSubtaskRows = useMemo(() => {
    const list: Array<{
      station: StationConfig;
      side: 'left' | 'right';
      subtask: Subtask;
    }> = [];
    for (const st of configs) {
      if (effectiveZoneFilter !== 'Todas' && st.zone !== effectiveZoneFilter) {
        continue;
      }
      if (globalSideFilter === 'all' || globalSideFilter === 'left') {
        for (const sub of st.leftSubtasks) {
          list.push({ station: st, side: 'left', subtask: sub });
        }
      }
      if (globalSideFilter === 'all' || globalSideFilter === 'right') {
        for (const sub of st.rightSubtasks) {
          list.push({ station: st, side: 'right', subtask: sub });
        }
      }
    }
    if (!search.trim()) return list;
    const q = search.toLowerCase();
    return list.filter(
      (item) =>
        item.station.code.toLowerCase().includes(q) ||
        item.station.name.toLowerCase().includes(q) ||
        item.subtask.name.toLowerCase().includes(q)
    );
  }, [configs, effectiveZoneFilter, globalSideFilter, search]);

  const renderSideSubtaskEditor = (
    side: 'left' | 'right',
    subtasks: Subtask[],
    totalSec: number
  ) => {
    const isLeft = side === 'left';
    const sideLimitReached = Boolean(peakBalancingMode && subtasks.length >= 1);
    const oppositeList = isLeft
      ? selectedStation.rightSubtasks
      : selectedStation.leftSubtasks;
    const oppositeSideOccupied = Boolean(
      peakBalancingMode && oppositeList.length >= 1
    );
    const selectedIdx = configs.findIndex((c) => c.id === selectedStation.id);
    const prevStation = selectedIdx > 0 ? configs[selectedIdx - 1] : undefined;
    const nextStation =
      selectedIdx >= 0 && selectedIdx < configs.length - 1
        ? configs[selectedIdx + 1]
        : undefined;
    const prevSideOccupied = Boolean(
      peakBalancingMode &&
        prevStation &&
        (isLeft ? prevStation.leftSubtasks.length : prevStation.rightSubtasks.length) >= 1
    );
    const nextSideOccupied = Boolean(
      peakBalancingMode &&
        nextStation &&
        (isLeft ? nextStation.leftSubtasks.length : nextStation.rightSubtasks.length) >= 1
    );
    const nameVal = isLeft ? newLeftName : newRightName;
    const secVal = isLeft ? newLeftSec : newRightSec;
    const canSwitchVal = isLeft ? newLeftCanSwitch : newRightCanSwitch;
    const lockedVal = isLeft ? newLeftLocked : newRightLocked;
    const setNameVal = isLeft ? setNewLeftName : setNewRightName;
    const setSecVal = isLeft ? setNewLeftSec : setNewRightSec;
    const setCanSwitchVal = isLeft
      ? setNewLeftCanSwitch
      : setNewRightCanSwitch;
    const setLockedVal = isLeft ? setNewLeftLocked : setNewRightLocked;

    return (
      <div className="rounded-lg border border-slate-200 bg-slate-50/50 p-3.5">
        <div className="mb-2.5 flex items-center justify-between border-b border-slate-200 pb-2">
          <div>
            <h4
              className={`text-xs font-semibold ${
                isLeft ? 'text-sky-900' : 'text-slate-900'
              }`}
            >
              {isLeft ? 'Subtareas Lado Izquierdo' : 'Subtareas Lado Derecho'}
            </h4>
            <span className="text-[11px] text-slate-500">
              {subtasks.length} {subtasks.length === 1 ? 'subtarea' : 'subtareas'} ·{' '}
              {subtasks.filter((s) => s.canSwitchSide).length} L↔R ·{' '}
              {subtasks.filter((s) => s.lockedToStation).length} bloqueadas
            </span>
          </div>
          <div className="text-right">
            <span className="text-[11px] text-slate-500">Total lado</span>
            <div className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
              {totalSec} s
            </div>
          </div>
        </div>

        <div className="space-y-1.5">
          {subtasks.length === 0 ? (
            <div className="rounded border border-dashed border-amber-300 bg-amber-50/50 py-4 px-3 text-center text-xs text-amber-800">
              Sin subtareas asignadas (lado sin operador). Puedes añadir una subtarea debajo o usar el optimizador para rellenar este espacio.
            </div>
          ) : (
            subtasks.map((sub) => (
              <div
                key={sub.id}
                className="flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2 py-1.5"
              >
                <input
                  type="text"
                  value={sub.name}
                  onChange={(e) =>
                    onUpdateSubtask(selectedStation.id, side, sub.id, {
                      name: e.target.value,
                    })
                  }
                  aria-label={`Nombre de subtarea ${sub.name}`}
                  className="min-w-0 flex-1 rounded px-1.5 py-0.5 text-xs text-slate-800 focus:bg-slate-50 focus:outline-none focus:ring-1 focus:ring-sky-600"
                />

                <label
                  title="Habilitar que esta subtarea pueda pasar del lado izquierdo al derecho o viceversa (usado también por el optimizador)"
                  className="flex shrink-0 cursor-pointer items-center gap-1 rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-medium text-slate-700 hover:bg-slate-100"
                >
                  <input
                    type="checkbox"
                    checked={sub.canSwitchSide}
                    onChange={(e) =>
                      onUpdateSubtask(selectedStation.id, side, sub.id, {
                        canSwitchSide: e.target.checked,
                      })
                    }
                    aria-label={`Permitir cambiar de lado la subtarea ${sub.name}`}
                    className="h-3.5 w-3.5 rounded border-slate-300 text-sky-600 focus:ring-sky-600"
                  />
                  <span>L↔R</span>
                </label>

                <label
                  title="Bloqueo de estación: si está activa, esta subtarea solo puede realizarse en esta estación y el optimizador no la moverá a estaciones adyacentes"
                  className={`flex shrink-0 cursor-pointer items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-medium transition-colors ${
                    sub.lockedToStation
                      ? 'border-amber-300 bg-amber-50 text-amber-800'
                      : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={Boolean(sub.lockedToStation)}
                    onChange={(e) =>
                      onUpdateSubtask(selectedStation.id, side, sub.id, {
                        lockedToStation: e.target.checked,
                      })
                    }
                    aria-label={`Bloqueo de estación para ${sub.name}`}
                    className="h-3.5 w-3.5 rounded border-slate-300 text-amber-600 focus:ring-amber-600"
                  />
                  <Lock className="h-3 w-3 shrink-0" />
                  <span>Bloqueo</span>
                </label>

                <input
                  type="number"
                  min={1}
                  max={peakBalancingMode ? Math.max(360, sub.timeSec) : 180}
                  value={sub.timeSec}
                  onChange={(e) => {
                    const maxAllowed = peakBalancingMode
                      ? Math.max(360, sub.timeSec)
                      : 180;
                    onUpdateSubtask(selectedStation.id, side, sub.id, {
                      timeSec: Math.max(
                        1,
                        Math.min(maxAllowed, Number(e.target.value) || 1)
                      ),
                    });
                  }}
                  aria-label={`Duración de ${sub.name} en segundos`}
                  className="w-14 rounded border border-slate-200 px-1 py-0.5 text-right font-mono text-xs text-slate-900 tabular-nums focus:border-sky-600 focus:outline-none"
                />
                <span className="font-mono text-[11px] text-slate-400">s</span>

                <button
                  type="button"
                  disabled={!sub.canSwitchSide || oppositeSideOccupied}
                  onClick={() =>
                    onMoveSubtaskSide(selectedStation.id, side, sub.id)
                  }
                  title={
                    oppositeSideOccupied
                      ? 'Balanceo por Picos: el lado opuesto ya tiene su subtarea asignada'
                      : !sub.canSwitchSide
                        ? 'Casilla L↔R deshabilitada: esta operación no puede cambiar de lado'
                        : `Mover al lado ${isLeft ? 'derecho' : 'izquierdo'}`
                  }
                  aria-label={`Mover ${sub.name} al lado ${isLeft ? 'derecho' : 'izquierdo'}`}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-sky-700 disabled:cursor-not-allowed disabled:opacity-35"
                >
                  <ArrowLeftRight className="h-3.5 w-3.5" />
                </button>

                <button
                  type="button"
                  disabled={
                    selectedStation.id <= 1 ||
                    Boolean(sub.lockedToStation) ||
                    prevSideOccupied
                  }
                  onClick={() =>
                    onMoveSubtaskStation(
                      selectedStation.id,
                      selectedStation.id - 1,
                      side,
                      sub.id
                    )
                  }
                  title={
                    sub.lockedToStation
                      ? 'Bloqueo activo: esta subtarea solo se puede hacer en esta estación'
                      : prevSideOccupied
                        ? `Balanceo por Picos: E${String(selectedStation.id - 1).padStart(2, '0')} ya tiene subtarea en este lado`
                        : `Mover a E${String(selectedStation.id - 1).padStart(2, '0')}`
                  }
                  aria-label={`Mover ${sub.name} a estación anterior`}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-35"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                </button>

                <button
                  type="button"
                  disabled={
                    selectedStation.id >= configs.length ||
                    Boolean(sub.lockedToStation) ||
                    nextSideOccupied
                  }
                  onClick={() =>
                    onMoveSubtaskStation(
                      selectedStation.id,
                      selectedStation.id + 1,
                      side,
                      sub.id
                    )
                  }
                  title={
                    sub.lockedToStation
                      ? 'Bloqueo activo: esta subtarea solo se puede hacer en esta estación'
                      : nextSideOccupied
                        ? `Balanceo por Picos: E${String(selectedStation.id + 1).padStart(2, '0')} ya tiene subtarea en este lado`
                        : `Mover a E${String(selectedStation.id + 1).padStart(2, '0')}`
                  }
                  aria-label={`Mover ${sub.name} a estación siguiente`}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-35"
                >
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() =>
                    onDeleteSubtask(selectedStation.id, side, sub.id)
                  }
                  title="Eliminar subtarea"
                  aria-label={`Eliminar subtarea ${sub.name}`}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded border border-slate-200 text-slate-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))
          )}
        </div>

        {/* Add Subtask Form (disabled when Balanceo por Picos already has 1 subtask on this side) */}
        {sideLimitReached ? (
          <div className="mt-3 rounded-md border border-sky-200 bg-sky-50/70 px-3 py-2 text-[11px] font-medium text-sky-900">
            Balanceo por Picos activo: solo se permite 1 subtarea por lado (no se pueden añadir más).
          </div>
        ) : (
          <form
            onSubmit={isLeft ? handleAddLeft : handleAddRight}
            className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-200 pt-2.5"
          >
            <input
              type="text"
              value={nameVal}
              onChange={(e) => setNameVal(e.target.value)}
              placeholder={`Nueva subtarea lado ${isLeft ? 'izquierdo' : 'derecho'}...`}
              className="h-8 min-w-[140px] flex-1 rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none"
            />
            <label
              title="Habilitar cambio de lado izquierdo/derecho"
              className="flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-700"
            >
              <input
                type="checkbox"
                checked={canSwitchVal}
                onChange={(e) => setCanSwitchVal(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-slate-300 text-sky-600 focus:ring-sky-600"
              />
              <span>L↔R</span>
            </label>
            <label
              title="Bloquear esta subtarea en la estación actual para que no pueda moverse entre estaciones adyacentes"
              className={`flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-md border px-2 text-xs ${
                lockedVal
                  ? 'border-amber-300 bg-amber-50 font-medium text-amber-800'
                  : 'border-slate-200 bg-white text-slate-700'
              }`}
            >
              <input
                type="checkbox"
                checked={lockedVal}
                onChange={(e) => setLockedVal(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-slate-300 text-amber-600 focus:ring-amber-600"
              />
              <Lock className="h-3 w-3 shrink-0" />
              <span>Bloqueo</span>
            </label>
            <input
              type="number"
              min={1}
              max={180}
              value={secVal}
              onChange={(e) => setSecVal(Number(e.target.value))}
              aria-label="Segundos nueva subtarea"
              className="h-8 w-14 rounded-md border border-slate-200 bg-white px-2 text-right font-mono text-xs text-slate-900 tabular-nums focus:border-sky-600 focus:outline-none"
            />
            <button
              type="submit"
              disabled={!nameVal.trim()}
              className="flex h-8 shrink-0 items-center gap-1 rounded-md bg-slate-900 px-3 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              Añadir
            </button>
          </form>
        )}
      </div>
    );
  };

  const showTable = sectionMode !== 'subtasks-only';
  const showSubtasks = sectionMode !== 'table-only';

  return (
    <div className="space-y-4">
      {showTable && (
        <>
          {/* Editable Zone Datalist shared across rows */}
          <datalist id="station-zones-list">
            {uniqueZones.map((z) => (
              <option key={z} value={z} />
            ))}
          </datalist>

          {/* Main Station Editable Table */}
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Tabla de Estaciones
                </h2>
              </div>

          <div className="flex flex-wrap items-center gap-3">
            {onTogglePeakBalancing && (
              <label
                title="Al activar Balanceo por Picos cada lado se consolida en 1 sola subtarea (sin añadir más) y el optimizador nivela picos e integra estaciones del mismo lado sin superar el Takt Time"
                className={`flex h-8 cursor-pointer items-center gap-2 rounded-lg border px-3 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  peakBalancingMode
                    ? 'border-sky-600 bg-sky-50 text-sky-900'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <input
                  type="checkbox"
                  checked={Boolean(peakBalancingMode)}
                  onChange={(e) => onTogglePeakBalancing(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-slate-300 text-sky-700 focus:ring-sky-600"
                />
                <span>Balanceo por Picos</span>
              </label>
            )}

            <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
              {activeZonesInUse.map((z) => (
                <button
                  key={z}
                  type="button"
                  onClick={() => setZoneFilter(z)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    effectiveZoneFilter === z
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {z}
                </button>
              ))}
            </div>

            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar estación, zona o subtarea..."
              className="h-8 w-52 rounded-lg border border-slate-200 px-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none"
            />
          </div>
        </div>

        {/* Add Station Bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const nextCode = `E${String(configs.length + 1).padStart(2, '0')}`;
            onAddStation(
              newStationName.trim() || `Estación ${nextCode}`,
              newStationZone.trim() || DEFAULT_ZONES[0]
            );
            setNewStationName('');
          }}
          className="mb-4 flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-slate-50/70 p-2.5"
        >
          <span className="text-xs font-medium text-slate-700 px-1">
            Nueva estación:
          </span>
          <input
            type="text"
            value={newStationName}
            onChange={(e) => setNewStationName(e.target.value)}
            placeholder={`Nombre (por defecto Estación E${String(configs.length + 1).padStart(2, '0')})`}
            className="h-8 min-w-[200px] flex-1 rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none"
          />
          <input
            type="text"
            list="station-zones-list"
            value={newStationZone}
            onChange={(e) => setNewStationZone(e.target.value)}
            placeholder="Zona..."
            aria-label="Zona de la nueva estación"
            className="h-8 w-44 rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none"
          />
          <button
            type="submit"
            className="flex h-8 shrink-0 items-center gap-1.5 rounded-md bg-sky-700 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-sky-800 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            Añadir estación
          </button>
        </form>

        {rows.length === 0 ? (
          <div className="py-10 text-center">
            <p className="text-sm text-slate-600">
              No hay estaciones que coincidan con el filtro aplicado.
            </p>
            <button
              type="button"
              onClick={() => {
                setZoneFilter('Todas');
                setSearch('');
              }}
              className="mt-3 rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
            >
              Limpiar filtros
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-center text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2.5 px-2 text-center font-medium">Cód.</th>
                  <th className="py-2.5 px-2 text-center font-medium">Estación</th>
                  <th className="py-2.5 px-2 text-center font-medium">Zona</th>
                  <th className="py-2.5 px-2 text-center font-medium">Izq. (s)</th>
                  <th className="py-2.5 px-2 text-center font-medium">Der. (s)</th>
                  <th className="py-2.5 px-2 text-center font-medium">Desbalance</th>
                  <th
                    className="py-2.5 px-2 text-center font-medium"
                    title="Tiempo de ciclo total + 17% estándar"
                  >
                    Ciclo Total Estándar
                  </th>
                  <th className="py-2.5 px-2 text-center font-medium">Utilización</th>
                  <th className="py-2.5 px-2 text-center font-medium">Estado</th>
                  <th className="py-2.5 px-2 text-center font-medium">Eliminar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map(({ cfg, stats }) => {
                  const isSelected = cfg.id === selectedStationId;
                  return (
                    <tr
                      key={cfg.id}
                      onClick={() => onSelectStation(cfg.id)}
                      className={`cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-sky-50/70'
                          : stats.isBottleneck
                            ? 'bg-rose-50/60 hover:bg-rose-100/60'
                            : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="py-2 px-2 text-center font-mono font-semibold text-slate-600 tabular-nums">
                        {cfg.code}
                      </td>
                      <td
                        className="py-2 px-2 text-center"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <input
                          type="text"
                          value={cfg.name}
                          onChange={(e) =>
                            onUpdateStation(cfg.id, { name: e.target.value })
                          }
                          onFocus={() => onSelectStation(cfg.id)}
                          aria-label={`Nombre de estación ${cfg.code}`}
                          className="w-full min-w-[165px] rounded border border-transparent bg-transparent px-2 py-1 text-center font-medium text-slate-900 hover:border-slate-200 focus:border-sky-600 focus:bg-white focus:outline-none"
                        />
                      </td>
                      <td
                        className="py-2 px-2 text-center"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <input
                          type="text"
                          list="station-zones-list"
                          value={cfg.zone}
                          onChange={(e) =>
                            onUpdateStation(cfg.id, { zone: e.target.value })
                          }
                          onFocus={() => onSelectStation(cfg.id)}
                          aria-label={`Zona de estación ${cfg.code}`}
                          className="w-full min-w-[140px] rounded border border-transparent bg-transparent px-2 py-1 text-center text-slate-700 hover:border-slate-200 focus:border-sky-600 focus:bg-white focus:outline-none"
                        />
                      </td>
                      <td className="py-2 px-2 text-center font-mono tabular-nums text-slate-700">
                        {cfg.leftSubtasks.length === 0 ? (
                          <span className="text-[11px] font-medium text-amber-700">
                            0 s (Sin op.)
                          </span>
                        ) : (
                          <>
                            <span className="mr-1.5 text-[10px] text-slate-400">
                              ({cfg.leftSubtasks.length})
                            </span>
                            <span className="font-medium text-slate-900">
                              {cfg.leftTimeSec} s
                            </span>
                          </>
                        )}
                      </td>
                      <td className="py-2 px-2 text-center font-mono tabular-nums text-slate-700">
                        {cfg.rightSubtasks.length === 0 ? (
                          <span className="text-[11px] font-medium text-amber-700">
                            0 s (Sin op.)
                          </span>
                        ) : (
                          <>
                            <span className="mr-1.5 text-[10px] text-slate-400">
                              ({cfg.rightSubtasks.length})
                            </span>
                            <span className="font-medium text-slate-900">
                              {cfg.rightTimeSec} s
                            </span>
                          </>
                        )}
                      </td>
                      <td className="py-2 px-2 text-center font-mono tabular-nums text-slate-700">
                        {stats.imbalanceSec.toFixed(1)} s
                      </td>
                      <td
                        className="py-2 px-2 text-center font-mono font-semibold tabular-nums text-slate-900"
                        title={`Ciclo base + 17% suplemento = ${stats.totalStationCycle.toFixed(1)} s estándar`}
                      >
                        {stats.totalStationCycle.toFixed(1)} s
                      </td>
                      <td className="py-2 px-2 text-center font-mono tabular-nums text-slate-700">
                        {stats.utilizationPct.toFixed(1)}%
                      </td>
                      <td className="py-2 px-2 text-center font-medium whitespace-nowrap">
                        {stats.isBottleneck ? (
                          <span className="font-semibold text-rose-700">
                            Cuello de Botella
                          </span>
                        ) : !stats.hasLeftOperator || !stats.hasRightOperator ? (
                          <span className="font-medium text-amber-700">
                            {stats.operatorCount === 0
                              ? 'Vacía (0 op.)'
                              : 'Dispareja (1 op.)'}
                          </span>
                        ) : (
                          <span className="text-emerald-700">Nominal</span>
                        )}
                      </td>
                      <td
                        className="py-2 px-2 text-center"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          disabled={configs.length <= 1}
                          onClick={() => onDeleteStation(cfg.id)}
                          title={
                            configs.length <= 1
                              ? 'Debe existir al menos 1 estación en la línea'
                              : `Eliminar estación ${cfg.code}`
                          }
                          aria-label={`Eliminar estación ${cfg.code}`}
                          className="inline-flex h-7 w-7 items-center justify-center rounded border border-slate-200 text-slate-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 disabled:cursor-not-allowed disabled:opacity-35"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
          </div>
        </>
      )}

      {/* Subtasks Breakdown Section (Per Side & Per Station) */}
      {showSubtasks && (
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <h3 className="text-base font-semibold text-slate-900">
              Desglose de Subtareas
            </h3>
            {peakBalancingMode && (
              <span className="rounded-md border border-sky-200 bg-sky-50 px-2 py-0.5 text-[11px] font-medium text-sky-900">
                Modo Balanceo por Picos · Máx. 1 subtarea por lado
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {subtaskViewMode === 'station' && (
              <label className="flex items-center gap-2 text-xs text-slate-600">
                <span>Estación:</span>
                <select
                  value={selectedStation.id}
                  onChange={(e) => onSelectStation(Number(e.target.value))}
                  className="h-8 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-900 focus:border-sky-600 focus:outline-none"
                >
                  {configs.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} · {c.name}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setSubtaskViewMode('station')}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  subtaskViewMode === 'station'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Por Estación ({selectedStation.code})
              </button>
              <button
                type="button"
                onClick={() => setSubtaskViewMode('all')}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  subtaskViewMode === 'all'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Tabla Global ({allSubtaskRows.length})
              </button>
            </div>
          </div>
        </div>

        {subtaskViewMode === 'station' ? (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {renderSideSubtaskEditor(
              'left',
              selectedStation.leftSubtasks,
              selectedStation.leftTimeSec
            )}
            {renderSideSubtaskEditor(
              'right',
              selectedStation.rightSubtasks,
              selectedStation.rightTimeSec
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
                {(
                  [
                    ['all', 'Ambos lados'],
                    ['left', 'Solo Izquierdo'],
                    ['right', 'Solo Derecho'],
                  ] as const
                ).map(([k, lbl]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setGlobalSideFilter(k)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                      globalSideFilter === k
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>

              <form
                onSubmit={handleGlobalAdd}
                className="flex flex-wrap items-center gap-2"
              >
                <select
                  value={effectiveGlobalAddStationId}
                  onChange={(e) => setGlobalAddStationId(Number(e.target.value))}
                  aria-label="Seleccionar estación para añadir subtarea"
                  className="h-8 rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-800"
                >
                  {configs.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} · {c.name}
                    </option>
                  ))}
                </select>
                <select
                  value={globalAddSide}
                  onChange={(e) =>
                    setGlobalAddSide(e.target.value as 'left' | 'right')
                  }
                  aria-label="Seleccionar lado para añadir subtarea"
                  className="h-8 rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-800"
                >
                  <option value="left">Lado Izq.</option>
                  <option value="right">Lado Der.</option>
                </select>
                <input
                  type="text"
                  value={globalAddName}
                  disabled={globalTargetSideOccupied}
                  onChange={(e) => setGlobalAddName(e.target.value)}
                  placeholder={
                    globalTargetSideOccupied
                      ? 'Máx. 1 subtarea por lado (Balanceo por Picos)'
                      : 'Nombre de subtarea...'
                  }
                  className="h-8 w-44 rounded-md border border-slate-200 px-2.5 text-xs text-slate-800 disabled:bg-slate-100 disabled:text-slate-400"
                />
                <label className="flex h-8 cursor-pointer items-center gap-1 rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={globalAddCanSwitch}
                    disabled={globalTargetSideOccupied}
                    onChange={(e) => setGlobalAddCanSwitch(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-slate-300 text-sky-600 focus:ring-sky-600"
                  />
                  <span>L↔R</span>
                </label>
                <label
                  title="Bloquear en la estación seleccionada"
                  className={`flex h-8 cursor-pointer items-center gap-1 rounded-md border px-2 text-xs ${
                    globalAddLocked
                      ? 'border-amber-300 bg-amber-50 font-medium text-amber-800'
                      : 'border-slate-200 bg-white text-slate-700'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={globalAddLocked}
                    disabled={globalTargetSideOccupied}
                    onChange={(e) => setGlobalAddLocked(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-slate-300 text-amber-600 focus:ring-amber-600"
                  />
                  <Lock className="h-3 w-3 shrink-0" />
                  <span>Bloqueo</span>
                </label>
                <input
                  type="number"
                  min={1}
                  max={180}
                  value={globalAddSec}
                  disabled={globalTargetSideOccupied}
                  onChange={(e) => setGlobalAddSec(Number(e.target.value))}
                  aria-label="Duración en segundos"
                  className="h-8 w-14 rounded-md border border-slate-200 px-2 text-right font-mono text-xs text-slate-900 tabular-nums disabled:bg-slate-100 disabled:text-slate-400"
                />
                <button
                  type="submit"
                  disabled={!globalAddName.trim() || globalTargetSideOccupied}
                  title={
                    globalTargetSideOccupied
                      ? 'Balanceo por Picos activo: este lado ya tiene su subtarea asignada'
                      : 'Añadir subtarea'
                  }
                  className="flex h-8 items-center gap-1 rounded-md bg-slate-900 px-3 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-40"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Añadir
                </button>
              </form>
            </div>

            <div className="max-h-96 overflow-y-auto rounded-lg border border-slate-200">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="sticky top-0 bg-slate-50 text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="py-2 px-3 font-medium">Estación</th>
                    <th className="py-2 px-3 font-medium">Zona</th>
                    <th className="py-2 px-3 font-medium">Lado</th>
                    <th className="py-2 px-3 font-medium">Subtarea</th>
                    <th className="py-2 px-3 font-medium text-center">Cambia lado (L↔R)</th>
                    <th className="py-2 px-3 font-medium text-center">Bloqueo</th>
                    <th className="py-2 px-3 font-medium text-right">Tiempo (s)</th>
                    <th className="py-2 px-3 font-medium text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {allSubtaskRows.map(({ station, side, subtask }) => (
                      <tr key={subtask.id} className="hover:bg-slate-50/80">
                        <td className="py-1.5 px-3 font-mono text-slate-700 whitespace-nowrap">
                          {station.code} · {station.name}
                        </td>
                        <td className="py-1.5 px-3 text-slate-600 whitespace-nowrap">
                          {station.zone}
                        </td>
                        <td className="py-1.5 px-3 whitespace-nowrap">
                          <span
                            className={`font-medium ${
                              side === 'left' ? 'text-sky-800' : 'text-slate-800'
                            }`}
                          >
                            {side === 'left' ? 'Izquierdo' : 'Derecho'}
                          </span>
                        </td>
                        <td className="py-1.5 px-3">
                          <input
                            type="text"
                            value={subtask.name}
                            onChange={(e) =>
                              onUpdateSubtask(station.id, side, subtask.id, {
                                name: e.target.value,
                              })
                            }
                            className="w-full min-w-[180px] rounded border border-transparent px-1.5 py-0.5 text-slate-900 hover:border-slate-200 focus:border-sky-600 focus:bg-white focus:outline-none"
                          />
                        </td>
                        <td className="py-1.5 px-3 text-center">
                          <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-slate-700">
                            <input
                              type="checkbox"
                              checked={subtask.canSwitchSide}
                              onChange={(e) =>
                                onUpdateSubtask(station.id, side, subtask.id, {
                                  canSwitchSide: e.target.checked,
                                })
                              }
                              aria-label={`Permitir cambio L/R para ${subtask.name}`}
                              className="h-3.5 w-3.5 rounded border-slate-300 text-sky-600 focus:ring-sky-600"
                            />
                            <span>{subtask.canSwitchSide ? 'Habilitado' : 'Fijo'}</span>
                          </label>
                        </td>
                        <td className="py-1.5 px-3 text-center">
                          <label
                            title="Bloqueo de estación: impide mover la subtarea entre estaciones adyacentes"
                            className={`inline-flex cursor-pointer items-center gap-1 rounded border px-1.5 py-0.5 text-[11px] ${
                              subtask.lockedToStation
                                ? 'border-amber-300 bg-amber-50 font-medium text-amber-800'
                                : 'border-transparent text-slate-600 hover:bg-slate-100'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={Boolean(subtask.lockedToStation)}
                              onChange={(e) =>
                                onUpdateSubtask(station.id, side, subtask.id, {
                                  lockedToStation: e.target.checked,
                                })
                              }
                              aria-label={`Bloqueo de estación para ${subtask.name}`}
                              className="h-3.5 w-3.5 rounded border-slate-300 text-amber-600 focus:ring-amber-600"
                            />
                            <Lock className="h-3 w-3 shrink-0" />
                            <span>
                              {subtask.lockedToStation ? 'Bloqueo' : 'Libre'}
                            </span>
                          </label>
                        </td>
                        <td className="py-1.5 px-3 text-right">
                          <input
                            type="number"
                            min={1}
                            max={
                              peakBalancingMode
                                ? Math.max(360, subtask.timeSec)
                                : 180
                            }
                            value={subtask.timeSec}
                            onChange={(e) => {
                              const maxAllowed = peakBalancingMode
                                ? Math.max(360, subtask.timeSec)
                                : 180;
                              onUpdateSubtask(station.id, side, subtask.id, {
                                timeSec: Math.max(
                                  1,
                                  Math.min(
                                    maxAllowed,
                                    Number(e.target.value) || 1
                                  )
                                ),
                              });
                            }}
                            className="w-14 rounded border border-slate-200 bg-white px-1.5 py-0.5 text-right font-mono text-xs text-slate-900 tabular-nums focus:border-sky-600 focus:outline-none"
                          />
                        </td>
                        <td className="py-1.5 px-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              disabled={
                                !subtask.canSwitchSide ||
                                Boolean(
                                  peakBalancingMode &&
                                    (side === 'left'
                                      ? station.rightSubtasks.length
                                      : station.leftSubtasks.length) >= 1
                                )
                              }
                              onClick={() =>
                                onMoveSubtaskSide(station.id, side, subtask.id)
                              }
                              title={
                                peakBalancingMode &&
                                (side === 'left'
                                  ? station.rightSubtasks.length
                                  : station.leftSubtasks.length) >= 1
                                  ? 'Balanceo por Picos: el lado opuesto ya tiene su subtarea asignada'
                                  : !subtask.canSwitchSide
                                    ? 'Casilla L↔R deshabilitada'
                                    : 'Cambiar de lado'
                              }
                              className="rounded border border-slate-200 p-1 text-slate-600 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-35"
                            >
                              <ArrowLeftRight className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onDeleteSubtask(station.id, side, subtask.id)
                              }
                              title="Eliminar subtarea"
                              className="rounded border border-slate-200 p-1 text-slate-500 hover:bg-rose-50 hover:text-rose-700"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
      )}
    </div>
  );
};
