import type {PowerUpSpawn, PowerUpType} from './types.ts';

export interface MapRect {
  x: number;
  y: number;
  w: number;
  h: number;
  kind?: 'wall' | 'obstacle';
  label?: string;
}

export interface MapRoom {
  id: string;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  accent: string;
}

export interface MeetingZone {
  x: number;
  y: number;
  radius: number;
  label: string;
}

export interface SpawnPoint {
  x: number;
  y: number;
}

export const VIRTUAL_WORLD_WIDTH = 1600;
export const VIRTUAL_WORLD_HEIGHT = 1000;
export const PLAYER_COLLISION_RADIUS = 19;
export const PLAYER_MOVE_SPEED = 235; // world px per second
export const DEFAULT_VIRTUAL_CAPTURE_RADIUS = 84;
export const POWERUP_PICKUP_RADIUS = 36;

export const CENTRAL_START_ZONE: MeetingZone = {
  x: 800,
  y: 625,
  radius: 90,
  label: 'Central Staging Hub',
};

export const MEETING_ZONE: MeetingZone = {
  x: 800,
  y: 250,
  radius: 112,
  label: 'Command Council Table',
};

export const MAP_ROOMS: MapRoom[] = [
  {
    id: 'command',
    name: 'Command Bridge',
    x: 590,
    y: 70,
    w: 420,
    h: 320,
    accent: '#00D2FF',
  },
  {
    id: 'medbay',
    name: 'Medbay',
    x: 110,
    y: 90,
    w: 360,
    h: 250,
    accent: '#38BDF8',
  },
  {
    id: 'biolab',
    name: 'Bio-Lab',
    x: 1130,
    y: 90,
    w: 360,
    h: 250,
    accent: '#34D399',
  },
  {
    id: 'reactor',
    name: 'Reactor Core',
    x: 100,
    y: 430,
    w: 370,
    h: 240,
    accent: '#FF2A4B',
  },
  {
    id: 'atrium',
    name: 'Central Atrium',
    x: 560,
    y: 460,
    w: 480,
    h: 250,
    accent: '#94A3B8',
  },
  {
    id: 'cryo',
    name: 'Cryo Bay',
    x: 120,
    y: 730,
    w: 420,
    h: 200,
    accent: '#60A5FA',
  },
  {
    id: 'cargo',
    name: 'Cargo Hold',
    x: 1060,
    y: 440,
    w: 430,
    h: 490,
    accent: '#F59E0B',
  },
];

// Exterior walls, room partitions with multiple doorway corridors, and tactical obstacles
export const MAP_WALLS: MapRect[] = [
  // Outer perimeter boundary
  {x: 0, y: 0, w: 1600, h: 48, kind: 'wall'},
  {x: 0, y: 952, w: 1600, h: 48, kind: 'wall'},
  {x: 0, y: 48, w: 48, h: 904, kind: 'wall'},
  {x: 1552, y: 48, w: 48, h: 904, kind: 'wall'},

  // Medbay partitions (top-left)
  {x: 470, y: 48, w: 26, h: 115, kind: 'wall'},
  {x: 470, y: 250, w: 26, h: 100, kind: 'wall'},
  {x: 48, y: 340, w: 165, h: 24, kind: 'wall'},
  {x: 315, y: 340, w: 181, h: 24, kind: 'wall'},

  // Command Bridge partitions (top-center)
  {x: 580, y: 382, w: 150, h: 24, kind: 'wall'},
  {x: 870, y: 382, w: 150, h: 24, kind: 'wall'},
  {x: 580, y: 48, w: 24, h: 115, kind: 'wall'},
  {x: 996, y: 48, w: 24, h: 115, kind: 'wall'},
  {x: 750, y: 222, w: 100, h: 56, kind: 'obstacle', label: 'Council Table'},

  // Bio-Lab partitions (top-right)
  {x: 1104, y: 48, w: 26, h: 115, kind: 'wall'},
  {x: 1104, y: 250, w: 26, h: 100, kind: 'wall'},
  {x: 1104, y: 340, w: 155, h: 24, kind: 'wall'},
  {x: 1365, y: 340, w: 187, h: 24, kind: 'wall'},
  {x: 1245, y: 155, w: 120, h: 34, kind: 'obstacle', label: 'Bio Bench'},

  // Reactor Core walls & central core pillar (mid-left)
  {x: 470, y: 420, w: 24, h: 95, kind: 'wall'},
  {x: 470, y: 605, w: 24, h: 90, kind: 'wall'},
  {x: 48, y: 690, w: 160, h: 24, kind: 'wall'},
  {x: 320, y: 690, w: 174, h: 24, kind: 'wall'},
  {x: 215, y: 505, w: 110, h: 90, kind: 'obstacle', label: 'Reactor'},

  // Central Atrium tactical pillars (creating weaving loops around Central Hub)
  {x: 640, y: 505, w: 62, h: 62, kind: 'obstacle'},
  {x: 898, y: 505, w: 62, h: 62, kind: 'obstacle'},
  {x: 760, y: 765, w: 80, h: 115, kind: 'wall'},

  // Cryo Bay partitions (bottom-left)
  {x: 560, y: 790, w: 24, h: 162, kind: 'wall'},
  {x: 230, y: 805, w: 120, h: 40, kind: 'obstacle', label: 'Cryo Pod'},

  // Cargo Hold partitions & shipping crates (right wing)
  {x: 1036, y: 430, w: 24, h: 130, kind: 'wall'},
  {x: 1036, y: 665, w: 24, h: 145, kind: 'wall'},
  {x: 1185, y: 515, w: 96, h: 68, kind: 'obstacle', label: 'Crate A'},
  {x: 1350, y: 615, w: 92, h: 82, kind: 'obstacle', label: 'Crate B'},
  {x: 1175, y: 755, w: 110, h: 64, kind: 'obstacle', label: 'Crate C'},
];

// All participating players begin together in the Central Atrium staging hub
export const CENTRAL_SPAWN_POINTS: SpawnPoint[] = [
  {x: 800, y: 575},
  {x: 848, y: 590},
  {x: 865, y: 635},
  {x: 838, y: 678},
  {x: 785, y: 685},
  {x: 742, y: 662},
  {x: 735, y: 612},
  {x: 762, y: 580},
  {x: 800, y: 630},
  {x: 895, y: 625},
];

export const INITIAL_POWERUP_SPAWNS: {id: string; type: PowerUpType; x: number; y: number}[] = [
  {id: 'pu-speed', type: 'SPEED_BOOST', x: 245, y: 205},
  {id: 'pu-detector', type: 'HUNTER_DETECTOR', x: 1315, y: 245},
  {id: 'pu-cloak', type: 'SHADOW_CLOAK', x: 150, y: 550},
  {id: 'pu-shield', type: 'SHIELD', x: 1320, y: 845},
  {id: 'pu-mystery-1', type: 'MYSTERY_SUPPLY', x: 405, y: 855},
  {id: 'pu-mystery-2', type: 'MYSTERY_SUPPLY', x: 800, y: 155},
];

export function createInitialPowerUps(): PowerUpSpawn[] {
  return INITIAL_POWERUP_SPAWNS.map((s) => ({
    ...s,
    active: true,
    respawnAt: null,
  }));
}

export function getNearestZoneName(x: number, y: number): string {
  for (const room of MAP_ROOMS) {
    if (x >= room.x && x <= room.x + room.w && y >= room.y && y <= room.y + room.h) {
      return room.name;
    }
  }
  let closest = 'Central Corridors';
  let minD = Infinity;
  for (const room of MAP_ROOMS) {
    const cx = room.x + room.w / 2;
    const cy = room.y + room.h / 2;
    const d = Math.hypot(x - cx, y - cy);
    if (d < minD) {
      minD = d;
      closest = `Near ${room.name}`;
    }
  }
  return closest;
}

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function distanceBetween(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): number {
  return Math.hypot(x2 - x1, y2 - y1);
}

export function isInMeetingZone(x: number, y: number): boolean {
  return (
    distanceBetween(x, y, MEETING_ZONE.x, MEETING_ZONE.y) <= MEETING_ZONE.radius
  );
}

/**
 * Resolves circle-vs-AABB collisions against all facility walls & obstacles,
 * substepped in max 10px increments to prevent tunneling.
 */
export function resolveVirtualMovement(
  startX: number,
  startY: number,
  dx: number,
  dy: number,
  dtSec: number,
  speedMultiplier = 1,
): {x: number; y: number} {
  const mag = Math.hypot(dx, dy);
  const normDx = mag > 0.001 ? dx / mag : 0;
  const normDy = mag > 0.001 ? dy / mag : 0;

  const totalDist = PLAYER_MOVE_SPEED * speedMultiplier * Math.max(0, dtSec);
  const steps = Math.max(1, Math.ceil(totalDist / 10));
  const stepDist = totalDist / steps;

  let nx = startX;
  let ny = startY;
  const r = PLAYER_COLLISION_RADIUS;

  for (let s = 0; s < steps; s++) {
    nx += normDx * stepDist;
    ny += normDy * stepDist;

    for (let pass = 0; pass < 2; pass++) {
      nx = clamp(nx, 48 + r, VIRTUAL_WORLD_WIDTH - 48 - r);
      ny = clamp(ny, 48 + r, VIRTUAL_WORLD_HEIGHT - 48 - r);

      for (const wall of MAP_WALLS) {
        const closestX = clamp(nx, wall.x, wall.x + wall.w);
        const closestY = clamp(ny, wall.y, wall.y + wall.h);
        const distX = nx - closestX;
        const distY = ny - closestY;
        const distSq = distX * distX + distY * distY;

        if (distSq < r * r) {
          const dist = Math.sqrt(distSq);
          if (dist > 0.0001) {
            const overlap = r - dist;
            nx += (distX / dist) * overlap;
            ny += (distY / dist) * overlap;
          } else {
            const leftPen = nx - wall.x;
            const rightPen = wall.x + wall.w - nx;
            const topPen = ny - wall.y;
            const bottomPen = wall.y + wall.h - ny;
            const minPen = Math.min(leftPen, rightPen, topPen, bottomPen);
            if (minPen === leftPen) nx = wall.x - r;
            else if (minPen === rightPen) nx = wall.x + wall.w + r;
            else if (minPen === topPen) ny = wall.y - r;
            else ny = wall.y + wall.h + r;
          }
        }
      }
    }
  }

  return {x: nx, y: ny};
}
