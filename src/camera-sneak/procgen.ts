import type { CameraDef, GeneratedLevel, GuardDef, LaserGrid, Point, TileType } from './types';
import { center, COLS, TILE } from './constants';
import { horizontal, vertical } from './lasers';
import { generateRemix } from './remix';

export { center } from './constants';
export type { GeneratedLevel } from './types';

type Patrol = [col: number, row: number, endCol: number, endRow: number];

interface Room {
  name: string;
  // Each camera is mounted on a solid tile. Phases are in reading order.
  map: string;
  phases: number[];
  period: number;
  patrols: Patrol[];
  lasers?: LaserGrid;
}

export const rooms: Room[] = [
  {
    name: 'Loading Bay', period: 7.2, phases: [2.65, 3.65, 1.1, 2.87],
    patrols: [],
    map: `
################################
####..####..####.......###..####
####..####..#v##..XX...###..####
#.....#XX#........XX...#v#...HH#
#......XX....................HH#
#.........................*....#
#.......*.....#HH#.............#
#.@...........#HH#.............E
#.............####.............#
#..............................#
#..XX.....................XX...#
#..XX...........*.........XX...#
#......#^#..XX....#^##...###.###
####...###..XX....####...###.###
####...###........####...###.###
################################`,
  },
  {
    name: 'Split Signal', period: 6.8, phases: [1.5, 5.7, 0.35, 2.8, 2.8, 4],
    lasers: {
      kind: 'lasers', period: 3.8, opensAt: 1.95, openSeconds: 1.8,
      lines: [vertical(11, 6, 10), vertical(12, 6, 10)],
    },
    patrols: [],
    map: `
################################
#####..###....###....####...####
#####..###....#v#....##v#...####
#####.......................####
#####......XX...*..XX..........#
#..........XX......XX.....*....#
#..............................#
#.@..HH#>......HH.......##HH...E
#....HH##......HH.......<#HH...#
#..............................#
#.....*.....XX.....XX..........#
####........XX.....XX..........#
####...#^#............#^#...####
####...###.....###....###...####
####...###.....###....###...####
################################`,
  },
  {
    name: 'Night Shift', period: 6.4, phases: [0.7, 2.4, 4, 1.3, 3.8, 2.6],
    patrols: [[14, 6, 23, 6]],
    map: `
################################
####.......###.......####...####
####...*...###.......####...####
####.......#v#.......#v##......E
#.....###........XX............#
#.....#v#........XX............<
#..............................#
###XX..................##HH....#
###XX.......HH...XX....##HH....#
#...........HH...XX............#
#..............*...............#
#.@.......................*....#
#.....##^#...###..##^#.....#####
#.....####...###..####.....#####
#.....####...###..####.....#####
################################`,
  },
  {
    name: 'Switchyard', period: 6.0, phases: [4.2, 0.35, 0, 2.6, 3.4, 5.6, 1.3],
    lasers: {
      kind: 'lasers', period: 5, opensAt: 2.7, openSeconds: 2.1,
      lines: [vertical(7, 4, 10), horizontal(7, 6, 12)],
    },
    patrols: [[16, 3, 16, 11]],
    map: `
################################
####...####....XX....###....####
####...####....XX....###....####
#......#v##..........###.......#
#.@............*.....#v#.......#
#..............................#
#...XX......<##..###......HH...#
#...XX......###..##>......HH...#
#..............................#
#.......................*......E
#......##>...........XX........#
#.....*HH#...........XX......###
#####..HH....##^#............###
#####........####.......#^#..###
#####........####.......###..###
################################`,
  },
  {
    name: 'Cross Talk', period: 5.7, phases: [0.55, 3.35, 5.4, 1.9, 3.2, 0.4, 2.25, 6.1],
    patrols: [[14, 7, 18, 7]],
    map: `
################################
####.....###........###.....####
####.....#v#........#v#.....####
####..HH......####..........####
####..HH......<##>.............#
#........*...............XX....#
#........................XX....#
#..........XX......XX..........E
#.@..XX....XX......XX..*.......#
#....XX........................#
#.......................HH.....#
#.............<##>......HH..####
#####.........####..........####
#####...#^#.....*...#^#.....####
#####...###.........###.....####
################################`,
  },
  {
    name: 'Lockdown', period: 5.4, phases: [6, 0.7, 2.4, 1.2, 3.7, 3.6, 5.9, 2.7],
    lasers: {
      kind: 'lasers', period: 6.3, opensAt: 1.7, openSeconds: 4,
      lines: [vertical(14, 6, 10), vertical(18, 6, 10), horizontal(7, 12, 21), horizontal(8, 12, 21)],
    },
    patrols: [[12, 3, 12, 11], [20, 11, 20, 3]],
    map: `
################################
#####...####...###...####...####
#####...#v##...#v#...##v#...####
#####..........................#
#............XX...XX....*......<
#............XX...XX......HH...#
#....XX...................HH...#
#.@..XX...HH....*....HH........E
#.........HH.........HH........#
#.........................HH...#
#.......*....XX...XX......HH...#
####.........XX...XX...........<
####...#^#............#^#......#
####...###.....#^#....###...####
####...###.....###....###...####
################################`,
  },
];

export type Route = { mode: 'campaign'; level: number } | { mode: 'remix'; level: number; seed: number };

const mounts = new Map<string, [number, number, number]>([
  ['v', [0, 1, 90]], ['^', [0, -1, -90]], ['>', [1, 0, 0]], ['<', [-1, 0, 180]],
]);
export const generateLevel = (route: Route): GeneratedLevel => {
  if (route.mode === 'remix') return generateRemix(route.seed, route.level);
  const room = rooms[route.level - 1];
  const tiles = room.map.trim().split('\n');
  const startRow = tiles.findIndex(line => line.includes('@'));
  const start = center(tiles[startRow].indexOf('@'), startRow);
  const cameras: CameraDef[] = [];
  const gems: Point[] = [];
  const grid = tiles.map((line, r) => Array.from(line, (s, c): TileType => {
    if (s === '@') return 2;
    if (s === '*') gems.push(center(c, r));
    const mount = mounts.get(s);
    if (mount) {
      const [dc, dr, baseAngle] = mount;
      const narrow = dc !== 0;
      // Keep the entrance safe through the entire cycle, even at the extremes of the sweep.
      const x = (c + 0.5) * TILE + dc * (TILE / 2 + 2);
      const y = (r + 0.5) * TILE + dr * (TILE / 2 + 2);
      const safeRange = Math.hypot(x - start.x, y - start.y) - TILE / 2;
      cameras.push({
        col: c + dc, row: r + dr, wallCol: c, wallRow: r, x, y,
        baseAngle, sweep: narrow ? 32 : 46,
        halfAngle: narrow ? 14 : 17,
        range: Math.min((narrow ? 6.6 : 8.5) * TILE, safeRange),
        phase: room.phases[cameras.length],
        speed: Math.PI * 2 / room.period,
      });
    }
    return s === '.' || s === '*' ? 0 : 1;
  }));
  const guards = room.patrols.map<GuardDef>(([x, y, tx, ty]) => ({
    waypoints: [{ col: x, row: y }, { col: tx, row: ty }],
    speed: 1.55, halfAngle: 26, range: TILE * 4.2, pauseTime: 0.75,
  }));
  const exitRow = tiles.findIndex(line => line.endsWith('E'));
  grid[exitRow][COLS - 2] = 3;
  return {
    name: room.name, tiles, grid, cameras, guards, gems, feature: room.lasers ?? { kind: 'none' },
    start,
    exit: center(COLS - 2, exitRow),
  };
};
