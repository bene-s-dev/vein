/**
 * Zentrale TypeScript-Domain-Typen für VEIN.
 * Wird schrittweise über alle Module (config -> utils -> core -> ui -> scenes) ausgerollt.
 */

export type PlanetId = 'earth' | 'mars';

export interface ComponentRequirement {
  key: string;
  name: string;
  count: number;
  source?: string;
}

export interface VehicleTierBase {
  tier: number;
  name: string;
  stat: string;
  cost: number;
  comp: string | null;
  mountComps: ComponentRequirement[] | null;
  level: number;
  desc: string;
}

export interface TankTier extends VehicleTierBase {
  maxFuel: number;
}

export interface HullTier extends VehicleTierBase {
  shortName: string;
  maxHull: number;
}

export interface EngineTier extends VehicleTierBase {
  moveDuration: number;
  flightSpeed: number;
}

export interface CargoTier extends VehicleTierBase {
  maxCargo: number;
}

export interface SensorTier extends VehicleTierBase {
  radius: number;
}

export interface DrillTier extends VehicleTierBase {}

export interface VehiclePaint {
  id: string;
  name: string;
  hex: string;
  palette: { dark: [number, number, number]; mid: [number, number, number]; light: [number, number, number] } | null;
  cost: number;
}

export interface LightStyle {
  id: string;
  name: string;
  hex: string;
  tint: number;
}

export interface TabletTheme {
  id: string;
  name: string;
  hex: string;
  rgb: string;
}

export interface LeaderboardEntry {
  name: string;
  depth: number;
  level: number;
  created_at?: string;
  title?: string;
  date?: string;
}

export type OreCountMap = Record<string, number>;
