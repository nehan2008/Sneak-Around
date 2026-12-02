import React, {useEffect, useRef, useState} from 'react';
import type {
  ActivePowerUpView,
  ClientPlayerView,
  ConflictWarningState,
  DetectorHint,
  MatchPhase,
  PowerUpSpawn,
  PowerUpType,
  Role,
} from '../shared/types';
import {
  CENTRAL_START_ZONE,
  MAP_ROOMS,
  MAP_WALLS,
  MEETING_ZONE,
  VIRTUAL_WORLD_HEIGHT,
  VIRTUAL_WORLD_WIDTH,
  clamp,
  resolveVirtualMovement,
} from '../shared/virtualMap';
import {OPERATIVE_PALETTES} from './OperativeAvatar';

interface VirtualArenaCanvasProps {
  players: ClientPlayerView[];
  powerUps: PowerUpSpawn[];
  myPlayerId: string;
  myRole: Role | null;
  isSpectatorHost?: boolean;
  spectatorFullMap?: boolean;
  followPlayerId?: string | null;
  myActivePowerUps?: ActivePowerUpView[];
  detectorHint?: DetectorHint | null;
  conflictWarning?: ConflictWarningState | null;
  phase: MatchPhase;
  captureRadius: number;
  capturableTargetIds: string[];
  onMoveInput: (dx: number, dy: number) => void;
}

interface SmoothPos {
  x: number;
  y: number;
  dirX: number;
  dirY: number;
  walkPhase: number;
}

const POWERUP_STYLE: Record<
  PowerUpType,
  {color: string; glyph: string; label: string}
> = {
  SPEED_BOOST: {color: '#00D2FF', glyph: 'SPD', label: 'Speed'},
  HUNTER_DETECTOR: {color: '#F59E0B', glyph: 'DET', label: 'Detector'},
  SHADOW_CLOAK: {color: '#A855F7', glyph: 'CLK', label: 'Cloak'},
  SHIELD: {color: '#34D399', glyph: 'SHD', label: 'Shield'},
  MYSTERY_SUPPLY: {color: '#FBBF24', glyph: '?', label: 'Mystery'},
};

export const VirtualArenaCanvas: React.FC<VirtualArenaCanvasProps> = ({
  players,
  powerUps,
  myPlayerId,
  myRole,
  isSpectatorHost = false,
  spectatorFullMap = false,
  followPlayerId = null,
  myActivePowerUps = [],
  detectorHint = null,
  conflictWarning = null,
  phase,
  captureRadius,
  capturableTargetIds,
  onMoveInput,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const playersRef = useRef(players);
  playersRef.current = players;

  const powerUpsRef = useRef(powerUps);
  powerUpsRef.current = powerUps;

  const propsRef = useRef({
    myPlayerId,
    myRole,
    isSpectatorHost,
    spectatorFullMap,
    followPlayerId,
    myActivePowerUps,
    detectorHint,
    conflictWarning,
    phase,
    captureRadius,
    capturableTargetIds,
  });
  propsRef.current = {
    myPlayerId,
    myRole,
    isSpectatorHost,
    spectatorFullMap,
    followPlayerId,
    myActivePowerUps,
    detectorHint,
    conflictWarning,
    phase,
    captureRadius,
    capturableTargetIds,
  };

  const smoothPosRef = useRef<Map<string, SmoothPos>>(new Map());
  const keysHeldRef = useRef<Set<string>>(new Set());
  const joystickVecRef = useRef<{dx: number; dy: number}>({dx: 0, dy: 0});
  const lastSentVecRef = useRef<{dx: number; dy: number; at: number}>({
    dx: 0,
    dy: 0,
    at: 0,
  });
  const onMoveInputRef = useRef(onMoveInput);
  onMoveInputRef.current = onMoveInput;

  const [joystickPuck, setJoystickPuck] = useState<{
    x: number;
    y: number;
    active: boolean;
  }>({
    x: 0,
    y: 0,
    active: false,
  });
  const joystickPointerIdRef = useRef<number | null>(null);
  const joystickBaseRef = useRef<HTMLDivElement | null>(null);

  const computeCombinedInput = () => {
    if (propsRef.current.isSpectatorHost) {
      return {dx: 0, dy: 0};
    }
    const keys = keysHeldRef.current;
    let kx = 0;
    let ky = 0;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) kx -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) kx += 1;
    if (keys.has('KeyW') || keys.has('ArrowUp')) ky -= 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) ky += 1;

    if (kx !== 0 || ky !== 0) {
      const mag = Math.hypot(kx, ky);
      return {dx: kx / mag, dy: ky / mag};
    }
    return joystickVecRef.current;
  };

  const emitInputIfChanged = (force = false) => {
    if (propsRef.current.isSpectatorHost) return;
    const {dx, dy} = computeCombinedInput();
    const prev = lastSentVecRef.current;
    const now = performance.now();
    const changed = Math.abs(dx - prev.dx) > 0.03 || Math.abs(dy - prev.dy) > 0.03;
    const isMoving = Math.abs(dx) > 0.01 || Math.abs(dy) > 0.01;
    if (changed || force || (isMoving && now - prev.at > 160)) {
      lastSentVecRef.current = {dx, dy, at: now};
      onMoveInputRef.current(
        propsRef.current.phase === 'PLAYING' ? dx : 0,
        propsRef.current.phase === 'PLAYING' ? dy : 0,
      );
    }
  };

  // Keyboard listener + window blur safety (disabled for spectator host)
  useEffect(() => {
    if (isSpectatorHost) return;

    const isMovementKey = (code: string) =>
      code === 'KeyW' ||
      code === 'KeyA' ||
      code === 'KeyS' ||
      code === 'KeyD' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight';

    const handleKeyDown = (e: KeyboardEvent) => {
      const activeTag = document.activeElement?.tagName;
      if (activeTag === 'INPUT' || activeTag === 'TEXTAREA') return;
      if (!isMovementKey(e.code)) return;
      e.preventDefault();
      if (!keysHeldRef.current.has(e.code)) {
        keysHeldRef.current.add(e.code);
        emitInputIfChanged(true);
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (!isMovementKey(e.code)) return;
      if (keysHeldRef.current.has(e.code)) {
        keysHeldRef.current.delete(e.code);
        emitInputIfChanged(true);
      }
    };

    const clearAllKeys = () => {
      keysHeldRef.current.clear();
      joystickVecRef.current = {dx: 0, dy: 0};
      setJoystickPuck({x: 0, y: 0, active: false});
      onMoveInputRef.current(0, 0);
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', clearAllKeys);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', clearAllKeys);
      onMoveInputRef.current(0, 0);
    };
  }, [isSpectatorHost]);

  // 60fps animation & canvas render loop
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();

    const syncCanvasSize = () => {
      const container = containerRef.current;
      const canvas = canvasRef.current;
      if (!container || !canvas) return;
      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.max(1, Math.floor(rect.width * dpr));
      const targetH = Math.max(1, Math.floor(rect.height * dpr));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
    };

    const resizeObserver = new ResizeObserver(syncCanvasSize);
    if (containerRef.current) {
      resizeObserver.observe(containerRef.current);
    }
    syncCanvasSize();

    const drawLoop = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      const canvas = canvasRef.current;
      if (!canvas) {
        rafId = requestAnimationFrame(drawLoop);
        return;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        rafId = requestAnimationFrame(drawLoop);
        return;
      }

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const viewW = canvas.width / dpr;
      const viewH = canvas.height / dpr;
      const {
        myPlayerId: selfId,
        myRole: selfRole,
        isSpectatorHost: isHost,
        spectatorFullMap: fullMap,
        followPlayerId: followId,
        myActivePowerUps: activePUs,
        detectorHint: detHint,
        conflictWarning: confWarn,
        phase: matchPhase,
        captureRadius: capRadius,
        capturableTargetIds: capturableIds,
      } = propsRef.current;

      const list = playersRef.current;
      const map = smoothPosRef.current;
      const combined = computeCombinedInput();
      const mePlayer = list.find((p) => p.id === selfId);
      const hasSpeedBoost = activePUs.some((p) => p.type === 'SPEED_BOOST');
      const hasShield = activePUs.some((p) => p.type === 'SHIELD');

      // Update smoothed positions (client-side prediction for self, lerp for remotes)
      for (const p of list) {
        let s = map.get(p.id);
        if (!s) {
          s = {x: p.vx, y: p.vy, dirX: p.dirX, dirY: p.dirY, walkPhase: 0};
          map.set(p.id, s);
        }

        const prevX = s.x;
        const prevY = s.y;

        if (
          !isHost &&
          p.id === selfId &&
          p.status === 'ALIVE' &&
          !p.pendingNextRound &&
          matchPhase === 'PLAYING' &&
          (Math.abs(combined.dx) > 0.01 || Math.abs(combined.dy) > 0.01)
        ) {
          const mag = Math.hypot(combined.dx, combined.dy);
          const predicted = resolveVirtualMovement(
            s.x,
            s.y,
            combined.dx,
            combined.dy,
            dt * Math.min(1, mag),
            hasSpeedBoost ? 1.4 : 1,
          );
          s.x = predicted.x + (p.vx - predicted.x) * Math.min(1, dt * 7);
          s.y = predicted.y + (p.vy - predicted.y) * Math.min(1, dt * 7);
          s.dirX = combined.dx / mag;
          s.dirY = combined.dy / mag;
        } else {
          const lerpFactor = Math.min(1, dt * 15);
          s.x += (p.vx - s.x) * lerpFactor;
          s.y += (p.vy - s.y) * lerpFactor;
          s.dirX = p.dirX;
          s.dirY = p.dirY;
        }

        const movedDist = Math.hypot(s.x - prevX, s.y - prevY);
        if (movedDist > 0.15) {
          s.walkPhase += dt * 12;
        }
      }

      // Camera positioning (Spectator Full-Map Overview vs Follow vs Self-Track)
      let worldScale = 1;
      let camX = 0;
      let camY = 0;

      if (isHost && fullMap) {
        worldScale = Math.min(
          (viewW - 24) / VIRTUAL_WORLD_WIDTH,
          (viewH - 24) / VIRTUAL_WORLD_HEIGHT,
        );
        const scaledW = VIRTUAL_WORLD_WIDTH * worldScale;
        const scaledH = VIRTUAL_WORLD_HEIGHT * worldScale;
        camX = -(viewW - scaledW) / (2 * worldScale);
        camY = -(viewH - scaledH) / (2 * worldScale);
      } else {
        const focusTargetId = isHost
          ? followId ?? list.find((p) => p.status === 'ALIVE')?.id ?? list[0]?.id ?? ''
          : selfId;
        const focusPlayer = list.find((p) => p.id === focusTargetId);
        const focusSmooth = map.get(focusTargetId) ?? {
          x: focusPlayer?.vx ?? VIRTUAL_WORLD_WIDTH / 2,
          y: focusPlayer?.vy ?? VIRTUAL_WORLD_HEIGHT / 2,
          dirX: 0,
          dirY: 1,
          walkPhase: 0,
        };
        camX = clamp(
          focusSmooth.x - viewW / 2,
          -120,
          Math.max(-120, VIRTUAL_WORLD_WIDTH - viewW + 120),
        );
        camY = clamp(
          focusSmooth.y - viewH / 2,
          -90,
          Math.max(-90, VIRTUAL_WORLD_HEIGHT - viewH + 90),
        );
      }

      const mySmooth = map.get(selfId) ?? {
        x: mePlayer?.vx ?? VIRTUAL_WORLD_WIDTH / 2,
        y: mePlayer?.vy ?? VIRTUAL_WORLD_HEIGHT / 2,
        dirX: 0,
        dirY: 1,
        walkPhase: 0,
      };

      ctx.save();
      ctx.scale(dpr, dpr);

      // Deep space background
      ctx.fillStyle = '#03060E';
      ctx.fillRect(0, 0, viewW, viewH);

      ctx.save();
      ctx.scale(worldScale, worldScale);
      ctx.translate(-camX, -camY);

      // Facility deck base
      ctx.fillStyle = '#09101E';
      ctx.fillRect(0, 0, VIRTUAL_WORLD_WIDTH, VIRTUAL_WORLD_HEIGHT);

      // Tactical 40px floor grid
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.05)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let gx = 48; gx <= VIRTUAL_WORLD_WIDTH - 48; gx += 40) {
        ctx.moveTo(gx, 48);
        ctx.lineTo(gx, VIRTUAL_WORLD_HEIGHT - 48);
      }
      for (let gy = 48; gy <= VIRTUAL_WORLD_HEIGHT - 48; gy += 40) {
        ctx.moveTo(48, gy);
        ctx.lineTo(VIRTUAL_WORLD_WIDTH - 48, gy);
      }
      ctx.stroke();

      const pulse = 0.5 + 0.5 * Math.sin(now * 0.004);

      // Named facility rooms (plus conflict sector highlight if active)
      for (const room of MAP_ROOMS) {
        const isConflictRoom =
          confWarn && confWarn.zoneName.toLowerCase().includes(room.name.toLowerCase());
        ctx.fillStyle = isConflictRoom
          ? `rgba(255, 42, 75, ${0.12 + pulse * 0.14})`
          : 'rgba(15, 23, 42, 0.55)';
        ctx.fillRect(room.x, room.y, room.w, room.h);
        ctx.strokeStyle = isConflictRoom ? '#FF2A4B' : `${room.accent}33`;
        ctx.lineWidth = isConflictRoom ? 3 : 2;
        ctx.strokeRect(room.x, room.y, room.w, room.h);

        ctx.fillStyle = isConflictRoom ? '#FF8095' : `${room.accent}88`;
        ctx.font = '700 13px "Space Grotesk", system-ui, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(room.name.toUpperCase(), room.x + 14, room.y + 24);
      }

      // Central Staging Hub ring (where everyone spawns together)
      ctx.save();
      ctx.beginPath();
      ctx.arc(
        CENTRAL_START_ZONE.x,
        CENTRAL_START_ZONE.y,
        CENTRAL_START_ZONE.radius,
        0,
        Math.PI * 2,
      );
      ctx.fillStyle = 'rgba(148, 163, 184, 0.05)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 6]);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(148, 163, 184, 0.65)';
      ctx.font = '600 10px "Inter", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        'CENTRAL STAGING HUB',
        CENTRAL_START_ZONE.x,
        CENTRAL_START_ZONE.y + CENTRAL_START_ZONE.radius - 10,
      );
      ctx.restore();

      // Command Council Table landmark ring
      ctx.save();
      ctx.beginPath();
      ctx.arc(MEETING_ZONE.x, MEETING_ZONE.y, MEETING_ZONE.radius, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0, 210, 255, 0.06)';
      ctx.fill();
      ctx.setLineDash([8, 6]);
      ctx.lineWidth = 2;
      ctx.strokeStyle = `rgba(0, 210, 255, ${0.35 + pulse * 0.3})`;
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#7CEBFF';
      ctx.font = '600 11px "Inter", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        'COMMAND COUNCIL',
        MEETING_ZONE.x,
        MEETING_ZONE.y + MEETING_ZONE.radius - 14,
      );
      ctx.restore();

      // Walls and tactical obstacles
      for (const wall of MAP_WALLS) {
        if (wall.kind === 'obstacle') {
          ctx.fillStyle = '#172033';
          ctx.fillRect(wall.x, wall.y, wall.w, wall.h);
          ctx.strokeStyle = '#334155';
          ctx.lineWidth = 2;
          ctx.strokeRect(wall.x, wall.y, wall.w, wall.h);
          if (wall.label) {
            ctx.fillStyle = '#94A3B8';
            ctx.font = '600 10px "Inter", system-ui, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(
              wall.label.toUpperCase(),
              wall.x + wall.w / 2,
              wall.y + wall.h / 2 + 3,
            );
          }
        } else {
          ctx.fillStyle = '#1E293B';
          ctx.fillRect(wall.x, wall.y, wall.w, wall.h);
          ctx.fillStyle = '#334155';
          ctx.fillRect(wall.x, wall.y, wall.w, Math.min(5, wall.h));
          ctx.strokeStyle = '#0F172A';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(wall.x, wall.y, wall.w, wall.h);
        }
      }

      // Collectible Power-Ups
      for (const pu of powerUpsRef.current) {
        const style = POWERUP_STYLE[pu.type];
        ctx.save();
        ctx.translate(pu.x, pu.y);

        if (!pu.active) {
          ctx.beginPath();
          ctx.arc(0, 0, 16, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.2)';
          ctx.setLineDash([4, 4]);
          ctx.lineWidth = 1.5;
          ctx.stroke();
          ctx.restore();
          continue;
        }

        const hoverY = Math.sin(now * 0.005 + pu.x * 0.01) * 3;
        ctx.translate(0, hoverY);

        ctx.beginPath();
        ctx.arc(0, 0, 21 + pulse * 3, 0, Math.PI * 2);
        ctx.fillStyle = `${style.color}22`;
        ctx.fill();

        ctx.beginPath();
        ctx.arc(0, 0, 16, 0, Math.PI * 2);
        ctx.fillStyle = '#060A14';
        ctx.fill();
        ctx.strokeStyle = style.color;
        ctx.lineWidth = 2.2;
        ctx.stroke();

        ctx.fillStyle = style.color;
        ctx.font = '700 10px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(style.glyph, 0, 0.5);
        ctx.restore();
      }

      // Hunter proximity sweep ring around SELF ONLY (never exposed to Shadows)
      if (!isHost && selfRole === 'HUNTER' && mePlayer?.status === 'ALIVE') {
        ctx.save();
        ctx.beginPath();
        ctx.arc(mySmooth.x, mySmooth.y, capRadius, 0, Math.PI * 2);
        ctx.fillStyle =
          capturableIds.length > 0
            ? 'rgba(255, 42, 75, 0.12)'
            : 'rgba(255, 42, 75, 0.04)';
        ctx.fill();
        ctx.strokeStyle =
          capturableIds.length > 0
            ? 'rgba(255, 42, 75, 0.7)'
            : 'rgba(255, 42, 75, 0.25)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([6, 6]);
        ctx.stroke();
        ctx.restore();
      }

      // Render active operatives (skip pendingNextRound players cleanly)
      const activePlayers = list.filter((p) => !p.pendingNextRound);
      const ordered = [...activePlayers].sort((a, b) => {
        if (a.status !== b.status) return a.status === 'ELIMINATED' ? -1 : 1;
        return a.vy - b.vy;
      });

      const capturableSet = new Set(capturableIds);

      for (const p of ordered) {
        const s = map.get(p.id) ?? {
          x: p.vx,
          y: p.vy,
          dirX: p.dirX,
          dirY: p.dirY,
          walkPhase: 0,
        };
        const pal = OPERATIVE_PALETTES[p.color] ?? OPERATIVE_PALETTES.cobalt;
        const isDead = p.status === 'ELIMINATED';
        const isSelf = !isHost && p.id === selfId;
        const isTargetable = !isHost && !isDead && capturableSet.has(p.id);
        const bob = !isDead ? Math.sin(s.walkPhase) * 2.2 : 0;

        // Calculate opacity for Shadow Cloak (strictly hides cloaked player at range)
        let alpha = isDead ? 0.25 : 1;
        if (!isDead && p.cloaked) {
          if (isSelf || isHost) {
            alpha = 0.55;
          } else {
            const distFromSelf = Math.hypot(s.x - mySmooth.x, s.y - mySmooth.y);
            alpha = distFromSelf < 140 ? 0.28 : 0.08;
          }
        }

        ctx.save();
        ctx.translate(s.x, s.y);
        ctx.globalAlpha = alpha;

        // Ground shadow
        ctx.beginPath();
        ctx.ellipse(0, 18, 16, 6, 0, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(2, 6, 23, 0.65)';
        ctx.fill();

        // Target lock ring (visible to living Hunter when target is in capture range)
        if (isTargetable) {
          ctx.beginPath();
          ctx.arc(0, 0, 26, 0, Math.PI * 2);
          ctx.strokeStyle = '#FF2A4B';
          ctx.lineWidth = 2.5;
          ctx.stroke();
        }

        // Shield aura on self
        if (isSelf && hasShield) {
          ctx.beginPath();
          ctx.arc(0, 0, 28, 0, Math.PI * 2);
          ctx.strokeStyle = '#34D399';
          ctx.lineWidth = 2.2;
          ctx.stroke();
        }

        // Self subtle highlight ring
        if (isSelf) {
          ctx.beginPath();
          ctx.arc(0, 2, 23, 0, Math.PI * 2);
          ctx.strokeStyle =
            selfRole === 'HUNTER' ? 'rgba(255,42,75,0.55)' : 'rgba(0,210,255,0.55)';
          ctx.lineWidth = 1.8;
          ctx.stroke();
        }

        // Host spectator role ring
        if (isHost && !isDead) {
          ctx.beginPath();
          ctx.arc(0, 2, 24, 0, Math.PI * 2);
          ctx.strokeStyle = p.role === 'HUNTER' ? '#FF2A4B' : '#00D2FF';
          ctx.lineWidth = 2;
          ctx.stroke();
        }

        // Character exo-body (neutral visuals unless viewer is authorized to know role)
        ctx.translate(0, bob);
        ctx.fillStyle = pal.suitDark;
        ctx.beginPath();
        ctx.roundRect(-15, -6, 30, 18, 7);
        ctx.fill();

        ctx.fillStyle = pal.suitPrimary;
        ctx.strokeStyle = '#0B1220';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.roundRect(-13, -15, 26, 28, 11);
        ctx.fill();
        ctx.stroke();

        // Directional visor
        const vxOffset = clamp(s.dirX * 4, -4, 4);
        const vyOffset = clamp(s.dirY * 3, -3, 3);
        ctx.fillStyle = '#090D16';
        ctx.strokeStyle = pal.visorGlow;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.roundRect(-8 + vxOffset, -10 + vyOffset, 16, 8, 4);
        ctx.fill();
        ctx.stroke();

        if (isDead) {
          ctx.strokeStyle = '#FF2A4B';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(-7, -9);
          ctx.lineTo(7, 3);
          ctx.moveTo(7, -9);
          ctx.lineTo(-7, 3);
          ctx.stroke();
        }

        ctx.restore();

        // Hide distant cloaked player's nameplate from non-host opponents
        const hideNameplate =
          !isHost &&
          !isSelf &&
          p.cloaked &&
          Math.hypot(s.x - mySmooth.x, s.y - mySmooth.y) > 140;

        if (!hideNameplate) {
          ctx.save();
          ctx.font = '600 11px "Inter", system-ui, sans-serif';
          // Authorized role tag ONLY when: Host Spectator, or fellow Hunter (for Hunters), or fellow Shadow (when shadowsKnowAllies)
          let suffix = '';
          let tagColor = '#F8FAFC';
          if (isHost && p.role !== 'UNKNOWN') {
            suffix = p.role === 'HUNTER' ? ' [H]' : ' [S]';
            tagColor = p.role === 'HUNTER' ? '#FF8095' : '#7CEBFF';
          } else if (isSelf) {
            suffix = ' (You)';
          } else if (selfRole === 'HUNTER' && p.role === 'HUNTER') {
            suffix = ' [Hunter]';
            tagColor = '#FF8095';
          } else if (selfRole === 'SHADOW' && p.role === 'SHADOW') {
            suffix = ' [Shadow]';
            tagColor = '#7CEBFF';
          }

          const label = `${p.username}${suffix}`;
          const textW = ctx.measureText(label).width;
          const pillW = textW + 12;
          ctx.fillStyle = 'rgba(6, 10, 20, 0.85)';
          ctx.beginPath();
          ctx.roundRect(s.x - pillW / 2, s.y + 22, pillW, 18, 5);
          ctx.fill();
          ctx.fillStyle = isDead ? '#94A3B8' : tagColor;
          ctx.textAlign = 'center';
          ctx.fillText(label, s.x, s.y + 34);
          ctx.restore();
        }
      }

      // HUNTER_DETECTOR directional compass arrow around self
      if (!isHost && detHint && mePlayer?.status === 'ALIVE') {
        ctx.save();
        ctx.translate(mySmooth.x, mySmooth.y);
        ctx.rotate(detHint.angleRad);
        ctx.translate(46, 0);
        ctx.beginPath();
        ctx.moveTo(10, 0);
        ctx.lineTo(-6, -7);
        ctx.lineTo(-3, 0);
        ctx.lineTo(-6, 7);
        ctx.closePath();
        ctx.fillStyle = '#F59E0B';
        ctx.fill();
        ctx.strokeStyle = '#060A14';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.restore();
      }

      ctx.restore();

      // Top-right tactical facility minimap (hidden in Host Full-Map view)
      const showMinimap = viewW > 420 && !(isHost && fullMap);
      if (showMinimap) {
        const mmScale = 0.11;
        const mmW = VIRTUAL_WORLD_WIDTH * mmScale;
        const mmH = VIRTUAL_WORLD_HEIGHT * mmScale;
        const mmX = viewW - mmW - 14;
        const mmY = 14;

        ctx.save();
        ctx.fillStyle = 'rgba(6, 10, 20, 0.86)';
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(mmX, mmY, mmW, mmH, 8);
        ctx.fill();
        ctx.stroke();

        ctx.translate(mmX, mmY);
        ctx.fillStyle = 'rgba(51, 65, 85, 0.75)';
        for (const w of MAP_WALLS) {
          ctx.fillRect(w.x * mmScale, w.y * mmScale, w.w * mmScale, w.h * mmScale);
        }

        // Council beacon
        ctx.beginPath();
        ctx.arc(
          MEETING_ZONE.x * mmScale,
          MEETING_ZONE.y * mmScale,
          MEETING_ZONE.radius * mmScale,
          0,
          Math.PI * 2,
        );
        ctx.strokeStyle = 'rgba(0, 210, 255, 0.75)';
        ctx.lineWidth = 1.2;
        ctx.stroke();

        if (isHost) {
          // Host spectator sees all players on minimap
          for (const p of activePlayers) {
            if (p.status === 'ELIMINATED') continue;
            const s = map.get(p.id);
            const px = s ? s.x : p.vx;
            const py = s ? s.y : p.vy;
            ctx.beginPath();
            ctx.arc(px * mmScale, py * mmScale, 3.2, 0, Math.PI * 2);
            ctx.fillStyle = p.role === 'HUNTER' ? '#FF2A4B' : '#00D2FF';
            ctx.fill();
          }
        } else {
          // Non-host only sees self on minimap (strictly no leaked positions)
          ctx.beginPath();
          ctx.arc(mySmooth.x * mmScale, mySmooth.y * mmScale, 3.5, 0, Math.PI * 2);
          ctx.fillStyle = selfRole === 'HUNTER' ? '#FF2A4B' : '#00D2FF';
          ctx.fill();
        }
        ctx.restore();
      }

      ctx.restore();
      rafId = requestAnimationFrame(drawLoop);
    };

    rafId = requestAnimationFrame(drawLoop);
    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
    };
  }, []);

  const updateJoystickFromPointer = (clientX: number, clientY: number) => {
    const base = joystickBaseRef.current;
    if (!base) return;
    const rect = base.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxRadius = rect.width * 0.36;
    const rawX = clientX - cx;
    const rawY = clientY - cy;
    const dist = Math.hypot(rawX, rawY);
    const deadzone = 5;
    if (dist <= deadzone) {
      joystickVecRef.current = {dx: 0, dy: 0};
      setJoystickPuck({x: 0, y: 0, active: true});
      emitInputIfChanged(false);
      return;
    }
    const clampedDist = Math.min(dist, maxRadius);
    const nx = (rawX / dist) * (clampedDist / maxRadius);
    const ny = (rawY / dist) * (clampedDist / maxRadius);

    joystickVecRef.current = {dx: nx, dy: ny};
    setJoystickPuck({
      x: (rawX / dist) * clampedDist,
      y: (rawY / dist) * clampedDist,
      active: true,
    });
    emitInputIfChanged(false);
  };

  const resetJoystick = () => {
    joystickPointerIdRef.current = null;
    joystickVecRef.current = {dx: 0, dy: 0};
    setJoystickPuck({x: 0, y: 0, active: false});
    emitInputIfChanged(true);
  };

  return (
    <div
      ref={containerRef}
      className="relative h-full w-full select-none overflow-hidden bg-[#03060E] touch-none overscroll-none"
    >
      <canvas ref={canvasRef} className="block h-full w-full" />

      {/* Responsive Mobile Virtual Joystick (strictly hidden for Host Spectator) */}
      {!isSpectatorHost && phase === 'PLAYING' && (
        <div className="pointer-events-none absolute bottom-4 left-4 z-20 flex flex-col items-start gap-1.5 sm:bottom-6 sm:left-6">
          <div
            ref={joystickBaseRef}
            role="application"
            aria-label="Virtual movement joystick"
            onPointerDown={(e) => {
              e.preventDefault();
              e.currentTarget.setPointerCapture(e.pointerId);
              joystickPointerIdRef.current = e.pointerId;
              updateJoystickFromPointer(e.clientX, e.clientY);
            }}
            onPointerMove={(e) => {
              if (joystickPointerIdRef.current !== e.pointerId) return;
              updateJoystickFromPointer(e.clientX, e.clientY);
            }}
            onPointerUp={(e) => {
              if (joystickPointerIdRef.current === e.pointerId) {
                resetJoystick();
              }
            }}
            onPointerCancel={resetJoystick}
            className={`pointer-events-auto relative flex h-28 w-28 sm:h-32 sm:w-32 touch-none items-center justify-center rounded-full border bg-[#060A14]/75 backdrop-blur-sm transition-colors ${
              joystickPuck.active
                ? myRole === 'HUNTER'
                  ? 'border-[#FF2A4B]/70 shadow-[0_0_24px_rgba(255,42,75,0.28)]'
                  : 'border-[#00D2FF]/70 shadow-[0_0_24px_rgba(0,210,255,0.28)]'
                : 'border-white/20'
            }`}
          >
            {/* Crosshair axes & deadzone guide */}
            <div className="pointer-events-none absolute inset-x-4 h-px bg-white/10" />
            <div className="pointer-events-none absolute inset-y-4 w-px bg-white/10" />
            <div className="pointer-events-none h-12 w-12 rounded-full border border-white/10" />
            <div
              style={{
                transform: `translate(${joystickPuck.x}px, ${joystickPuck.y}px)`,
              }}
              className={`pointer-events-none absolute h-12 w-12 rounded-full border-2 shadow-lg transition-colors ${
                joystickPuck.active
                  ? myRole === 'HUNTER'
                    ? 'border-[#FF2A4B] bg-[#FF2A4B]/50'
                    : 'border-[#00D2FF] bg-[#00D2FF]/50'
                  : 'border-white/40 bg-slate-700/85'
              }`}
            />
          </div>
          <div className="hidden rounded bg-[#060A14]/85 px-2 py-0.5 text-[10px] text-slate-400 sm:block">
            WASD / Arrows or Drag Stick
          </div>
        </div>
      )}
    </div>
  );
};
