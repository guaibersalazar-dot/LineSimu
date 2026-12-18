export interface PreAssemblyStation {
  id: string;
  code: string;
  name: string;
  timePerUnitSec: number;
  assignedPeople: number;
  isSymmetric?: boolean;
}

export interface PreAssemblySettings {
  targetUnits: number;
  targetHours: number;
  targetMinutes: number;
}

export type PreAssemblyStationStatus = 'ok' | 'surplus' | 'shortage';

export interface PreAssemblyStationEvaluation {
  stationId: string;
  code: string;
  name: string;
  timePerUnitSec: number;
  standardTimeSec: number;
  isSymmetric: boolean;
  requiredUnits: number;
  assignedPeople: number;
  requiredPeople: number;
  deltaPeople: number; // requiredPeople - assignedPeople (>0 shortage, <0 surplus, 0 ok)
  status: PreAssemblyStationStatus;
  estimatedTotalSec: number;
  effectiveCyclePerUnitSec: number;
  targetTaktPerUnitSec: number;
  meetsTarget: boolean;
}

export interface PreAssemblyTransferMove {
  id: string;
  fromStationId: string;
  fromCode: string;
  fromName: string;
  toStationId: string;
  toCode: string;
  toName: string;
  peopleCount: number;
}

export interface PreAssemblyEvaluationResult {
  targetUnits: number;
  targetTimeSec: number;
  targetTaktPerUnitSec: number;
  totalAssignedPeople: number;
  totalRequiredPeople: number;
  totalSurplusPeople: number;
  totalShortagePeople: number;
  netMissingPeople: number; // max(0, totalShortagePeople - totalSurplusPeople)
  netExcessPeople: number; // max(0, totalSurplusPeople - totalShortagePeople)
  estimatedMakespanSec: number; // slowest station completion time
  allStationsMeetTarget: boolean;
  stations: PreAssemblyStationEvaluation[];
  transfers: PreAssemblyTransferMove[];
}

export interface AppliedPreAssemblyChange {
  stationId: string;
  code: string;
  name: string;
  beforePeople: number;
  afterPeople: number;
  deltaPeople: number;
  beforeEstimatedSec: number;
  afterEstimatedSec: number;
  isSymmetric?: boolean;
}

export interface AppliedPreAssemblySummary {
  targetUnits: number;
  targetTimeSec: number;
  beforeMakespanSec: number;
  afterMakespanSec: number;
  beforeTotalPeople: number;
  afterTotalPeople: number;
  changes: AppliedPreAssemblyChange[];
}
