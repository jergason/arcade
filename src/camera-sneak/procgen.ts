import type { CameraDef, GuardDef, Point, TileType } from './types';
import { COLS, ROWS, TILE } from './constants';

type Patrol = [col: number, row: number, endCol: number, endRow: number];

interface Room {
  name: string;
  // Each camera is mounted on a solid tile. Phases are in reading order.
  map: string;
  phases: number[];
  period: number;
  patrols: Patrol[];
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

export interface GeneratedLevel {
  name: string;
  tiles: string[];
  grid: TileType[][];
  cameras: CameraDef[];
  guards: GuardDef[];
  gems: Point[];
  start: Point;
  exit: Point;
}

const mulberry32 = (seed: number) => () => {
  seed = seed + 0x6D2B79F5 | 0;
  let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
};

const mounts = new Map<string, [number, number, number]>([
  ['v', [0, 1, 90]], ['^', [0, -1, -90]], ['>', [1, 0, 0]], ['<', [-1, 0, 180]],
]);
export const center = (col: number, row: number): Point => ({
  x: (col + 0.5) * TILE, y: (row + 0.5) * TILE,
});

export const generateLevel = (route: Route): GeneratedLevel => {
  const { level } = route;
  const remix = route.mode === 'remix';
  const rng = mulberry32((remix ? route.seed : 0) + level * 7919);
  const room = rooms[remix ? Math.floor(rng() * rooms.length) : level - 1];
  const flip = remix && rng() < 0.5;
  const mirror = (row: number) => flip ? ROWS - 1 - row : row;
  const rows = room.map.trim().split('\n');
  const tiles = flip ? rows.reverse().map(line => line.replace(/[v^]/g, c => c === 'v' ? '^' : 'v')) : rows;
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
      const period = remix ? 5.2 + rng() * 2 : room.period;
      // Keep the entrance safe through the entire cycle, even on remixes.
      const x = (c + 0.5) * TILE + dc * (TILE / 2 + 2);
      const y = (r + 0.5) * TILE + dr * (TILE / 2 + 2);
      const safeRange = Math.hypot(x - start.x, y - start.y) - TILE / 2;
      cameras.push({
        col: c + dc, row: r + dr, wallCol: c, wallRow: r, x, y,
        baseAngle, sweep: narrow ? 32 : 46,
        halfAngle: narrow ? 14 : 17,
        range: Math.min((narrow ? 6.6 : 8.5) * TILE, safeRange),
        phase: remix ? rng() * 2 * Math.PI : room.phases[cameras.length],
        speed: Math.PI * 2 / period,
      });
    }
    return s === '.' || s === '*' ? 0 : 1;
  }));
  const guards = room.patrols.map<GuardDef>(([x, y, tx, ty]) => ({
    waypoints: [{ col: x, row: mirror(y) }, { col: tx, row: mirror(ty) }],
    speed: 1.55, halfAngle: 26, range: TILE * 4.2, pauseTime: 0.75,
  }));
  const exitRow = tiles.findIndex(line => line.endsWith('E'));
  grid[exitRow][COLS - 2] = 3;
  return {
    name: room.name, tiles, grid, cameras, guards, gems,
    start,
    exit: center(COLS - 2, exitRow),
  };
};
