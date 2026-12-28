export type TileType = 0 | 1 | 2 | 3; // floor, wall, player start, exit

export interface VisionSource extends Point {
  currentAngle: number;
  range: number;
  halfAngle: number;
}

export interface CameraDef extends Point {
  col: number;
  row: number;
  wallCol: number;
  wallRow: number;
  baseAngle: number;
  sweep: number;
  phase: number;
  speed: number;
  range: number;
  halfAngle: number;
}

export interface CameraState extends CameraDef, VisionSource {
  time: number;
  detected: boolean;
}

type Waypoint = { col: number; row: number };

export interface GuardDef {
  waypoints: [Waypoint, Waypoint];
  speed: number;
  range: number;
  halfAngle: number;
  pauseTime: number;
}

export interface GuardState extends VisionSource {
  waypoints: [Waypoint, Waypoint];
  waypointIndex: 0 | 1;
  direction: 1 | -1;
  walkSpeed: number;
  pauseTimer: number;
  pauseTime: number;
  noiseAngle: number | null;
  noiseTimer: number;
  detected: boolean;
}

export interface Point {
  x: number;
  y: number;
}

export interface Laser extends Point {
  vertical: boolean;
  length: number;
}

export interface LaserGrid {
  kind: 'lasers';
  lines: readonly [Laser, ...Laser[]];
  period: number;
  opensAt: number;
  openSeconds: number;
}

export type Feature =
  | { kind: 'none' }
  | LaserGrid
  | { kind: 'relay'; pad: Point; linked: readonly [number, number] }
  | { kind: 'duct'; pad: Point; landing: Point };

export interface GeneratedLevel {
  feature: Feature;
  name: string;
  tiles: string[];
  grid: TileType[][];
  cameras: CameraDef[];
  guards: GuardDef[];
  gems: Point[];
  start: Point;
  exit: Point;
}
