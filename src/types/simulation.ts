export type StationZone = string;

export interface Subtask {
  id: string;
  name: string;
  timeSec: number;
  canSwitchSide: boolean;
  lockedToStation?: boolean;
}

export interface StationConfig {
  id: number;
  code: string;
  name: string;
  zone: StationZone;
  leftTask: string;
  rightTask: string;
  leftTimeSec: number;
  rightTimeSec: number;
  leftSubtasks: Subtask[];
  rightSubtasks: Subtask[];
  leftEfficiency: number;
  rightEfficiency: number;
  kaizenBoost: boolean;
}

export type FlowMode = 'synchronous' | 'buffered';

export interface SimulationSettings {
  taktTimeSec: number;
  transferTimeSec: number;
  flowMode: FlowMode;
  bufferCapacity: number;
  speedMultiplier: number;
  stochasticVariability: boolean;
  preloadedLine: boolean;
  peakBalancingMode?: boolean;
}

export type OperatorState =
  | 'assembling'
  | 'waiting_partner'
  | 'waiting_line'
  | 'blocked'
  | 'starved'
  | 'transferring';

export interface StationRuntime {
  stationId: number;
  unitId: number | null;
  leftElapsed: number;
  leftTarget: number;
  leftDone: boolean;
  leftState: OperatorState;
  rightElapsed: number;
  rightTarget: number;
  rightDone: boolean;
  rightState: OperatorState;
  transferProgress: number;
  isTransferring: boolean;
  completedCount: number;
  busyTimeLeft: number;
  busyTimeRight: number;
  partnerWaitLeft: number;
  partnerWaitRight: number;
  blockedTime: number;
  starvedTime: number;
}

export interface CompletedUnitLog {
  unitId: number;
  completedAtSimSec: number;
  cycleIntervalSec: number;
}

export interface SimulationState {
  simTimeSec: number;
  nextUnitId: number;
  totalProduced: number;
  isRunning: boolean;
  globalTransferring: boolean;
  globalTransferProgress: number;
  stations: StationRuntime[];
  buffers: number[][];
  recentCompletions: CompletedUnitLog[];
  lastCompletionTimeSec: number;
}

export interface StationAnalytics {
  id: number;
  code: string;
  name: string;
  zone: string;
  effLeft: number;
  effRight: number;
  hasLeftOperator: boolean;
  hasRightOperator: boolean;
  operatorCount: number;
  stationCycle: number;
  totalStationCycle: number;
  imbalanceSec: number;
  isBottleneck: boolean;
  exceedsTakt: boolean;
  utilizationPct: number;
}

export interface LineAnalytics {
  bottleneckStationId: number;
  bottleneckCode: string;
  bottleneckName: string;
  bottleneckCycleSec: number;
  effectiveSystemCycleSec: number;
  theoreticalThroughputPerHour: number;
  taktThroughputPerHour: number;
  lineEfficiencyPct: number;
  stationBalancePct: number;
  dualSymmetryPct: number;
  totalImbalanceSec: number;
  totalWorkContentSec: number;
  totalOperators: number;
  totalAvailableTimeSec: number;
  totalIdleTimeSec: number;
  idleTimePct: number;
  meetsTakt: boolean;
  taktMarginSec: number;
  stationsOverTakt: number;
  stations: StationAnalytics[];
}

export interface OptimizationMove {
  id: string;
  type: 'rebalance_dual' | 'transfer_adjacent' | 'kaizen_assist' | 'create_station';
  stationId: number;
  targetStationId?: number;
  fromSide?: 'left' | 'right';
  toSide?: 'left' | 'right';
  subtaskName?: string;
  secondsMoved: number;
  description: string;
  impactSec: number;
}

export interface OptimizationPlan {
  moves: OptimizationMove[];
  proposedStations: StationConfig[];
  beforeAnalytics: LineAnalytics;
  afterAnalytics: LineAnalytics;
}
