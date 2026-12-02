import {GoogleGenAI, ThinkingLevel} from '@google/genai';
import crypto from 'crypto';
import dotenv from 'dotenv';
import express from 'express';
import http from 'http';
import path from 'path';
import {fileURLToPath} from 'url';
import {createServer as createViteServer} from 'vite';
import {WebSocket, WebSocketServer} from 'ws';
import {assignRandomRoles} from './src/shared/roleAssignment.ts';
import type {
  ActivePowerUpType,
  ActivePowerUpView,
  AvatarVisorStyle,
  BriefingRequest,
  ClientPlayerView,
  ClientToServerMessage,
  ConflictWarningState,
  DetectorHint,
  GameMode,
  HunterCountMode,
  LobbyConfig,
  LobbyNotification,
  LobbySnapshot,
  MatchPhase,
  MeetingChatMessage,
  MeetingState,
  MeetingSubPhase,
  OperativeColorId,
  PendingJoinRequest,
  PowerUpSpawn,
  RevealedTargetMarker,
  RevealWindowState,
  Role,
  ServerPlayer,
  ServerToClientMessage,
  WinnerTeam,
} from './src/shared/types.ts';
import {
  CENTRAL_SPAWN_POINTS,
  DEFAULT_VIRTUAL_CAPTURE_RADIUS,
  POWERUP_PICKUP_RADIUS,
  clamp,
  createInitialPowerUps,
  distanceBetween,
  getNearestZoneName,
  resolveVirtualMovement,
} from './src/shared/virtualMap.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const MAX_PLAYERS_PER_LOBBY = 10;
const ROLE_REVEAL_DURATION_MS = 4800;
const VIRTUAL_TICK_MS = 50; // 20Hz authoritative simulation
const CONFLICT_WARNING_DURATION_MS = 5000;
const MEETING_RESULT_DURATION_MS = 4500;
const QR_TOKEN_TTL_MS = 60_000;
const QR_ROTATION_INTERVAL_MS = 45_000;
const POWERUP_RESPAWN_MS = 25_000;

const QR_HMAC_SECRET = process.env.QR_HMAC_SECRET
  ? Buffer.from(process.env.QR_HMAC_SECRET, 'utf8')
  : crypto.randomBytes(32);

const VALID_COLORS: OperativeColorId[] = [
  'crimson',
  'cobalt',
  'amber',
  'emerald',
  'violet',
  'titanium',
  'coral',
  'cyan',
];
const VALID_VISORS: AvatarVisorStyle[] = ['tactical', 'stealth', 'recon', 'vanguard'];

const BASIC_POWERUPS: ActivePowerUpType[] = [
  'SPEED_BOOST',
  'HUNTER_DETECTOR',
  'SHADOW_CLOAK',
  'SHIELD',
];

const POWERUP_DURATIONS_MS: Record<ActivePowerUpType, number> = {
  SPEED_BOOST: 8000,
  HUNTER_DETECTOR: 10000,
  SHADOW_CLOAK: 8000,
  SHIELD: 12000,
};

const BOT_CALLSIGNS = [
  'Sim-Vanguard',
  'Sim-Specter',
  'Sim-Cipher',
  'Sim-Wraith',
  'Sim-Talon',
  'Sim-Pulse',
  'Sim-Mirage',
  'Sim-Apex',
  'Sim-Nova',
  'Sim-Kestrel',
];

interface ServerMeetingRecord {
  isAutomaticConflict: boolean;
  subPhase: MeetingSubPhase;
  initiatorId: string;
  initiatorName: string;
  startedAt: number;
  discussionEndsAt: number;
  endsAt: number;
  votes: Map<string, string>;
  messages: MeetingChatMessage[];
  resultSummary: string | null;
  eliminatedPlayerIds: string[];
  eliminatedPlayerNames: string[];
  noSecondChanceTriggered: boolean;
  voteTally: Record<string, number> | null;
}

interface PendingJoinRequestRecord {
  id: string;
  requestToken: string;
  username: string;
  color: OperativeColorId;
  visor: AvatarVisorStyle;
  requestedAt: number;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  message?: string;
  playerId?: string;
  token?: string;
}

interface BotAiState {
  dirX: number;
  dirY: number;
  nextTurnAt: number;
  lastX: number;
  lastY: number;
}

interface LobbyRecord {
  code: string;
  mode: GameMode;
  // Host is strictly a non-playing administrator & spectator
  hostId: string;
  hostToken: string;
  hostUsername: string;
  hostColor: OperativeColorId;
  hostVisor: AvatarVisorStyle;
  hostConnected: boolean;
  phase: MatchPhase;
  config: LobbyConfig;
  startedAt: number | null;
  endsAt: number | null;
  pausedRemainingMs: number | null;
  winner: WinnerTeam;
  winReason: string | null;
  players: ServerPlayer[];
  powerUps: PowerUpSpawn[];
  usedQrNonces: Set<string>;
  conflictInProgress: boolean;
  conflictWarning: ConflictWarningState | null;
  meeting: ServerMeetingRecord | null;
  pendingJoinRequests: Map<string, PendingJoinRequestRecord>;
  notifications: LobbyNotification[];
  botAi: Map<string, BotAiState>;
  actionTimestamps: Map<string, number>;
  revealTimeout: NodeJS.Timeout | null;
  matchTimeout: NodeJS.Timeout | null;
  virtualTickInterval: NodeJS.Timeout | null;
  realTickInterval: NodeJS.Timeout | null;
  conflictTimeout: NodeJS.Timeout | null;
  meetingDiscussionTimeout: NodeJS.Timeout | null;
  meetingTimeout: NodeJS.Timeout | null;
  meetingResultTimeout: NodeJS.Timeout | null;
  lastBroadcastAt: number;
}

const lobbies: Record<string, LobbyRecord> = {};
const playerSockets: Record<string, WebSocket> = {};

function createDefaultConfig(
  mode: GameMode,
  overrides?: Partial<LobbyConfig>,
): LobbyConfig {
  return {
    matchDurationSec: mode === 'VIRTUAL_WORLD' ? 300 : 600,
    noSecondChance: Boolean(overrides?.noSecondChance),
    hunterCountMode: sanitizeHunterCountMode(overrides?.hunterCountMode),
    shadowsKnowAllies: Boolean(overrides?.shadowsKnowAllies),
    powerUpsEnabled:
      overrides?.powerUpsEnabled !== undefined ? Boolean(overrides.powerUpsEnabled) : true,
    virtualCaptureRadius: DEFAULT_VIRTUAL_CAPTURE_RADIUS,
    discussionDurationSec: clamp(
      Math.round(Number(overrides?.discussionDurationSec) || 15),
      5,
      60,
    ),
    votingDurationSec: clamp(
      Math.round(Number(overrides?.votingDurationSec) || 25),
      10,
      90,
    ),
    playZoneCenter: null,
    playZoneRadiusMeters: 400,
    shadowRevealIntervalSec: 300, // 5 min
    shadowRevealDurationSec: 5, // 5 sec
    hunterRevealIntervalSec: 600, // 10 min
    hunterRevealDurationSec: 10, // 10 sec
  };
}

function generateLobbyCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  do {
    code = '';
    for (let i = 0; i < 6; i++) {
      code += alphabet[crypto.randomInt(0, alphabet.length)];
    }
  } while (lobbies[code]);
  return code;
}

function sanitizeUsername(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().replace(/\s+/g, ' ');
  if (cleaned.length < 2 || cleaned.length > 18) return null;
  return cleaned;
}

function sanitizeColor(raw: unknown): OperativeColorId {
  return VALID_COLORS.includes(raw as OperativeColorId)
    ? (raw as OperativeColorId)
    : 'cobalt';
}

function sanitizeVisor(raw: unknown): AvatarVisorStyle {
  return VALID_VISORS.includes(raw as AvatarVisorStyle)
    ? (raw as AvatarVisorStyle)
    : 'tactical';
}

function sanitizeGameMode(raw: unknown): GameMode {
  return raw === 'REAL_WORLD' ? 'REAL_WORLD' : 'VIRTUAL_WORLD';
}

function sanitizeHunterCountMode(raw: unknown): HunterCountMode {
  if (raw === 'ONE' || raw === 'TWO') return raw;
  return 'AUTO';
}

function createBasePlayer(params: {
  id: string;
  token: string;
  username: string;
  color: OperativeColorId;
  visor: AvatarVisorStyle;
  isBot: boolean;
  pendingNextRound?: boolean;
}): ServerPlayer {
  return {
    id: params.id,
    token: params.token,
    username: params.username,
    color: params.color,
    visor: params.visor,
    isBot: params.isBot,
    connected: true,
    role: null,
    status: 'ALIVE',
    eliminatedReason: null,
    captures: 0,
    emergencyMeetingsLeft: 1,
    pendingNextRound: Boolean(params.pendingNextRound),
    vx: CENTRAL_SPAWN_POINTS[0].x,
    vy: CENTRAL_SPAWN_POINTS[0].y,
    dirX: 0,
    dirY: 1,
    inputDx: 0,
    inputDy: 0,
    activePowerUps: {},
    shieldCharges: 0,
    eliminateCooldownUntil: 0,
    lat: null,
    lng: null,
    locationPermission: false,
    qrNonce: null,
    qrIssuedAt: null,
  };
}

function pushNotification(
  lobby: LobbyRecord,
  text: string,
  tone: LobbyNotification['tone'] = 'info',
): void {
  lobby.notifications.push({
    id: crypto.randomUUID(),
    text,
    tone,
    createdAt: Date.now(),
  });
  if (lobby.notifications.length > 12) {
    lobby.notifications.shift();
  }
}

function signQrPayload(
  lobbyCode: string,
  playerId: string,
  nonce: string,
  exp: number,
): string {
  const body = `v1.${lobbyCode}.${playerId}.${nonce}.${exp}`;
  const sig = crypto
    .createHmac('sha256', QR_HMAC_SECRET)
    .update(body)
    .digest('hex')
    .slice(0, 24);
  return `${body}.${sig}`;
}

function issuePlayerQrToken(lobby: LobbyRecord, player: ServerPlayer): void {
  player.qrNonce = crypto.randomBytes(10).toString('hex');
  player.qrIssuedAt = Date.now();
}

function getPlayerSignedQr(
  lobby: LobbyRecord,
  player: ServerPlayer,
): {token: string; expiresAt: number} | null {
  // Issued to ALL active living players in REAL_WORLD so glancing at screens never leaks role!
  if (
    lobby.mode !== 'REAL_WORLD' ||
    lobby.phase !== 'PLAYING' ||
    player.status !== 'ALIVE' ||
    player.pendingNextRound
  ) {
    return null;
  }
  if (!player.qrNonce || !player.qrIssuedAt) {
    issuePlayerQrToken(lobby, player);
  }
  const exp = (player.qrIssuedAt ?? Date.now()) + QR_TOKEN_TTL_MS;
  return {
    token: signQrPayload(lobby.code, player.id, player.qrNonce!, exp),
    expiresAt: exp,
  };
}

function verifySignedQrToken(
  lobby: LobbyRecord,
  rawToken: string,
): {ok: true; target: ServerPlayer; nonce: string} | {ok: false; reason: string} {
  const trimmed = rawToken.trim();
  const parts = trimmed.split('.');
  if (parts.length !== 6) {
    return {ok: false, reason: 'Invalid QR token format.'};
  }
  const [ver, code, targetId, nonce, expStr, providedSig] = parts;
  if (ver !== 'v1' || code !== lobby.code) {
    return {ok: false, reason: 'QR token does not belong to this lobby.'};
  }
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || Date.now() > exp) {
    return {ok: false, reason: 'QR token has expired. Scan the player’s active code.'};
  }
  const body = `${ver}.${code}.${targetId}.${nonce}.${expStr}`;
  const expectedSig = crypto
    .createHmac('sha256', QR_HMAC_SECRET)
    .update(body)
    .digest('hex')
    .slice(0, 24);
  const a = Buffer.from(providedSig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return {ok: false, reason: 'QR signature verification failed.'};
  }
  if (lobby.usedQrNonces.has(nonce)) {
    return {ok: false, reason: 'QR token was already consumed (replay rejected).'};
  }
  const target = lobby.players.find(
    (p) => p.id === targetId && p.status === 'ALIVE' && !p.pendingNextRound,
  );
  if (!target) {
    return {ok: false, reason: 'Target is not an active living player.'};
  }
  return {ok: true, target, nonce};
}

function obfuscateCoordinate(
  lat: number,
  lng: number,
  seed: string,
): {lat: number; lng: number} {
  const grid = 0.00022;
  const hash = crypto.createHash('sha256').update(seed).digest();
  const latJitter = (hash[0] / 255 - 0.5) * 0.00014;
  const lngJitter = (hash[1] / 255 - 0.5) * 0.00014;
  return {
    lat: Math.round(lat / grid) * grid + latJitter,
    lng: Math.round(lng / grid) * grid + lngJitter,
  };
}

function computeRevealState(
  lobby: LobbyRecord,
  viewer: ServerPlayer | null,
  viewerIsHost: boolean,
  now: number,
): RevealWindowState | null {
  if (lobby.mode !== 'REAL_WORLD' || lobby.phase !== 'PLAYING' || !lobby.startedAt) {
    return null;
  }

  const startedAt = lobby.startedAt;
  const elapsedSec = Math.max(0, Math.floor((now - startedAt) / 1000));

  const sInt = lobby.config.shadowRevealIntervalSec;
  const sDur = lobby.config.shadowRevealDurationSec;
  const shadowRevealActive = elapsedSec >= sInt && elapsedSec % sInt < sDur;
  const sCycleIndex = Math.floor(elapsedSec / sInt);
  const shadowRevealEndsAt = shadowRevealActive
    ? startedAt + (sCycleIndex * sInt + sDur) * 1000
    : null;
  const nextShadowRevealAt = startedAt + (sCycleIndex + 1) * sInt * 1000;

  const hInt = lobby.config.hunterRevealIntervalSec;
  const hDur = lobby.config.hunterRevealDurationSec;
  const hunterRevealActive = elapsedSec >= hInt && elapsedSec % hInt < hDur;
  const hCycleIndex = Math.floor(elapsedSec / hInt);
  const hunterRevealEndsAt = hunterRevealActive
    ? startedAt + (hCycleIndex * hInt + hDur) * 1000
    : null;
  const nextHunterRevealAt = startedAt + (hCycleIndex + 1) * hInt * 1000;

  let warningMessage: string | null = null;
  const revealedTargets: RevealedTargetMarker[] = [];

  if (!viewerIsHost && viewer && viewer.status === 'ALIVE' && !viewer.pendingNextRound) {
    if (viewer.role === 'SHADOW' && shadowRevealActive) {
      warningMessage = 'WARNING! Your location is being exposed to Hunters!';
    } else if (viewer.role === 'HUNTER' && hunterRevealActive) {
      warningMessage = 'WARNING! Your location is being exposed to Shadows!';
    }

    if (viewer.role === 'HUNTER' && shadowRevealActive) {
      for (const p of lobby.players) {
        if (
          p.role === 'SHADOW' &&
          p.status === 'ALIVE' &&
          !p.pendingNextRound &&
          p.lat !== null &&
          p.lng !== null &&
          (p.activePowerUps.SHADOW_CLOAK ?? 0) <= now
        ) {
          const approx = obfuscateCoordinate(p.lat, p.lng, `${p.id}-${sCycleIndex}`);
          revealedTargets.push({
            id: p.id,
            username: p.username,
            lat: approx.lat,
            lng: approx.lng,
          });
        }
      }
    } else if (viewer.role === 'SHADOW' && hunterRevealActive) {
      for (const p of lobby.players) {
        if (
          p.role === 'HUNTER' &&
          p.status === 'ALIVE' &&
          !p.pendingNextRound &&
          p.lat !== null &&
          p.lng !== null &&
          (p.activePowerUps.SHADOW_CLOAK ?? 0) <= now
        ) {
          const approx = obfuscateCoordinate(p.lat, p.lng, `${p.id}-${hCycleIndex}`);
          revealedTargets.push({
            id: p.id,
            username: p.username,
            lat: approx.lat,
            lng: approx.lng,
          });
        }
      }
    }
  }

  return {
    shadowRevealActive,
    shadowRevealEndsAt,
    nextShadowRevealAt,
    hunterRevealActive,
    hunterRevealEndsAt,
    nextHunterRevealAt,
    warningMessage,
    revealedTargets,
  };
}

function serializeMeetingForViewer(
  lobby: LobbyRecord,
  viewerId: string,
  viewerIsHost: boolean,
): MeetingState | null {
  if (!lobby.meeting) return null;
  const m = lobby.meeting;
  const eligibleVoters = lobby.players.filter(
    (p) => p.status === 'ALIVE' && !p.pendingNextRound,
  ).length;
  return {
    isAutomaticConflict: m.isAutomaticConflict,
    subPhase: m.subPhase,
    initiatorId: m.initiatorId,
    initiatorName: m.initiatorName,
    startedAt: m.startedAt,
    discussionEndsAt: m.discussionEndsAt,
    endsAt: m.endsAt,
    votedPlayerIds: Array.from(m.votes.keys()),
    eligibleVoterCount: eligibleVoters,
    myVote: viewerIsHost ? null : (m.votes.get(viewerId) ?? null),
    messages: m.messages,
    resultSummary: m.resultSummary,
    eliminatedPlayerIds: m.eliminatedPlayerIds,
    eliminatedPlayerNames: m.eliminatedPlayerNames,
    noSecondChanceTriggered: m.noSecondChanceTriggered,
    voteTally: lobby.phase === 'MEETING_RESULT' ? m.voteTally : null,
  };
}

function isPlayerCloaked(player: ServerPlayer, now: number): boolean {
  return (player.activePowerUps.SHADOW_CLOAK ?? 0) > now;
}

export function serializeLobbyForViewer(
  lobby: LobbyRecord,
  viewerId: string,
): LobbySnapshot {
  const now = Date.now();
  const viewerIsHost = viewerId === lobby.hostId;
  const viewer = viewerIsHost
    ? null
    : lobby.players.find((p) => p.id === viewerId) || null;
  const viewerRole = viewer?.role ?? null;
  const isViewerEliminated = Boolean(viewer && viewer.status === 'ELIMINATED');

  const activePlayers = lobby.players.filter((p) => !p.pendingNextRound);
  const hunterCount = activePlayers.filter(
    (p) => p.role === 'HUNTER' && p.status === 'ALIVE',
  ).length;
  const shadowCount = activePlayers.filter(
    (p) => p.role === 'SHADOW' && p.status === 'ALIVE',
  ).length;
  const totalCaptures = lobby.players.reduce((sum, p) => sum + p.captures, 0);

  // Strict Identity Secrecy & Anti-Ghost Rule:
  // Eliminated players do NOT get live arena positions, role maps, or Spectator views!
  const allowActiveArenaView =
    lobby.mode === 'VIRTUAL_WORLD' &&
    !isViewerEliminated &&
    !viewer?.pendingNextRound &&
    (lobby.phase === 'ROLE_REVEAL' ||
      lobby.phase === 'PLAYING' ||
      lobby.phase === 'CONFLICT_WARNING' ||
      lobby.phase === 'MEETING' ||
      lobby.phase === 'MEETING_RESULT');

  const players: ClientPlayerView[] = lobby.players.map((p) => {
    const isSelf = p.id === viewerId;
    let visibleRole: ClientPlayerView['role'] = 'UNKNOWN';

    if (viewerIsHost || lobby.phase === 'ENDED') {
      visibleRole = p.role ?? 'UNKNOWN';
    } else if (!isViewerEliminated && !viewer?.pendingNextRound) {
      if (isSelf && p.role) {
        visibleRole = p.role;
      } else if (viewerRole === 'HUNTER' && p.role === 'HUNTER') {
        // Hunters may know fellow Hunters; Shadows can NEVER see Hunters
        visibleRole = 'HUNTER';
      } else if (
        viewerRole === 'SHADOW' &&
        lobby.config.shadowsKnowAllies &&
        p.role === 'SHADOW'
      ) {
        visibleRole = 'SHADOW';
      }
    }

    const exposeRealCoords =
      lobby.mode === 'REAL_WORLD' &&
      (viewerIsHost || (isSelf && !isViewerEliminated)) &&
      lobby.phase === 'PLAYING';

    return {
      id: p.id,
      username: p.username,
      color: p.color,
      visor: p.visor,
      isBot: p.isBot,
      connected: p.connected,
      role: visibleRole,
      status: p.status,
      captures: p.captures,
      pendingNextRound: p.pendingNextRound,
      cloaked: isPlayerCloaked(p, now),
      vx: allowActiveArenaView ? p.vx : 0,
      vy: allowActiveArenaView ? p.vy : 0,
      dirX: allowActiveArenaView ? p.dirX : 0,
      dirY: allowActiveArenaView ? p.dirY : 1,
      lat: exposeRealCoords ? p.lat : null,
      lng: exposeRealCoords ? p.lng : null,
    };
  });

  // Virtual World: capturable targets for living Hunters include ALL other active living players
  // (so Hunters can eliminate Shadows OR trigger a Hunter-on-Hunter conflict!).
  const capturableTargetIds: string[] = [];
  if (
    lobby.mode === 'VIRTUAL_WORLD' &&
    lobby.phase === 'PLAYING' &&
    viewer &&
    viewer.role === 'HUNTER' &&
    viewer.status === 'ALIVE' &&
    !viewer.pendingNextRound &&
    viewer.eliminateCooldownUntil <= now
  ) {
    for (const p of lobby.players) {
      if (p.id !== viewer.id && p.status === 'ALIVE' && !p.pendingNextRound) {
        const dist = distanceBetween(viewer.vx, viewer.vy, p.vx, p.vy);
        if (dist <= lobby.config.virtualCaptureRadius) {
          capturableTargetIds.push(p.id);
        }
      }
    }
  }

  // Active power-ups for self only (or empty for host/eliminated)
  const myActivePowerUps: ActivePowerUpView[] = [];
  let detectorHint: DetectorHint | null = null;
  if (viewer && viewer.status === 'ALIVE' && !viewer.pendingNextRound) {
    for (const type of BASIC_POWERUPS) {
      const exp = viewer.activePowerUps[type];
      if (exp && exp > now) {
        myActivePowerUps.push({
          type,
          expiresAt: exp,
          shieldCharges: type === 'SHIELD' ? viewer.shieldCharges : undefined,
        });
      }
    }
    if ((viewer.activePowerUps.HUNTER_DETECTOR ?? 0) > now) {
      let nearestHunter: ServerPlayer | null = null;
      let nearestDist = Infinity;
      for (const p of lobby.players) {
        if (
          p.id !== viewer.id &&
          p.role === 'HUNTER' &&
          p.status === 'ALIVE' &&
          !p.pendingNextRound &&
          !isPlayerCloaked(p, now)
        ) {
          const d = distanceBetween(viewer.vx, viewer.vy, p.vx, p.vy);
          if (d < nearestDist) {
            nearestDist = d;
            nearestHunter = p;
          }
        }
      }
      if (nearestHunter) {
        detectorHint = {
          angleRad: Math.atan2(nearestHunter.vy - viewer.vy, nearestHunter.vx - viewer.vx),
          distanceLabel:
            nearestDist < 220 ? 'NEAR' : nearestDist < 520 ? 'MEDIUM' : 'FAR',
          zoneName: getNearestZoneName(nearestHunter.vx, nearestHunter.vy),
        };
      }
    }
  }

  const qrData = viewer ? getPlayerSignedQr(lobby, viewer) : null;

  const pendingJoinRequests: PendingJoinRequest[] = viewerIsHost
    ? Array.from(lobby.pendingJoinRequests.values())
        .filter((r) => r.status === 'PENDING')
        .map((r) => ({
          id: r.id,
          username: r.username,
          color: r.color,
          visor: r.visor,
          requestedAt: r.requestedAt,
        }))
    : [];

  return {
    code: lobby.code,
    mode: lobby.mode,
    phase: lobby.phase,
    isViewerHost: viewerIsHost,
    hostId: lobby.hostId,
    hostUsername: lobby.hostUsername,
    hostColor: lobby.hostColor,
    hostVisor: lobby.hostVisor,
    hostConnected: lobby.hostConnected,
    myPlayerId: viewerId,
    myRole:
      viewerIsHost || lobby.phase === 'WAITING' || viewer?.pendingNextRound
        ? null
        : viewerRole,
    myStatus: viewerIsHost ? null : (viewer?.status ?? null),
    myEliminationReason: viewer?.eliminatedReason ?? null,
    myEmergencyMeetingsLeft:
      viewer && viewer.status === 'ALIVE' && !viewer.pendingNextRound
        ? viewer.emergencyMeetingsLeft
        : 0,
    myActivePowerUps,
    detectorHint,
    mySignedQrToken: qrData?.token ?? null,
    myQrExpiresAt: qrData?.expiresAt ?? null,
    capturableTargetIds,
    powerUps: allowActiveArenaView && lobby.config.powerUpsEnabled ? lobby.powerUps : [],
    config: lobby.config,
    startedAt: lobby.startedAt,
    endsAt: lobby.endsAt,
    serverNow: now,
    winner: lobby.winner,
    winReason: lobby.winReason,
    remainingHunters: hunterCount,
    remainingShadows: shadowCount,
    totalCaptures,
    maxPlayers: MAX_PLAYERS_PER_LOBBY,
    players,
    conflictWarning: isViewerEliminated ? null : lobby.conflictWarning,
    meeting: isViewerEliminated
      ? null
      : serializeMeetingForViewer(lobby, viewerId, viewerIsHost),
    revealState: isViewerEliminated
      ? null
      : computeRevealState(lobby, viewer, viewerIsHost, now),
    pendingJoinRequests,
    notifications: isViewerEliminated ? [] : lobby.notifications,
  };
}

function sendWs(ws: WebSocket | undefined, message: ServerToClientMessage): void {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(message));
  }
}

function broadcastLobby(lobby: LobbyRecord): void {
  lobby.lastBroadcastAt = Date.now();
  // Send personalized snapshot to Host Spectator
  sendWs(playerSockets[lobby.hostId], {
    type: 'lobby:state',
    lobby: serializeLobbyForViewer(lobby, lobby.hostId),
  });
  // Send role-safe personalized snapshots to participating non-bot players
  for (const player of lobby.players) {
    if (!player.isBot) {
      const sock = playerSockets[player.id];
      sendWs(sock, {
        type: 'lobby:state',
        lobby: serializeLobbyForViewer(lobby, player.id),
      });
    }
  }
}

function clearAllLobbyTimers(lobby: LobbyRecord): void {
  const timers = [
    lobby.revealTimeout,
    lobby.matchTimeout,
    lobby.conflictTimeout,
    lobby.meetingDiscussionTimeout,
    lobby.meetingTimeout,
    lobby.meetingResultTimeout,
  ];
  for (const t of timers) {
    if (t) clearTimeout(t);
  }
  lobby.revealTimeout = null;
  lobby.matchTimeout = null;
  lobby.conflictTimeout = null;
  lobby.meetingDiscussionTimeout = null;
  lobby.meetingTimeout = null;
  lobby.meetingResultTimeout = null;

  if (lobby.virtualTickInterval) {
    clearInterval(lobby.virtualTickInterval);
    lobby.virtualTickInterval = null;
  }
  if (lobby.realTickInterval) {
    clearInterval(lobby.realTickInterval);
    lobby.realTickInterval = null;
  }
}

function clearAllRealLocations(lobby: LobbyRecord): void {
  for (const p of lobby.players) {
    p.lat = null;
    p.lng = null;
    p.locationPermission = false;
    p.qrNonce = null;
    p.qrIssuedAt = null;
  }
}

function endMatch(lobby: LobbyRecord, winner: WinnerTeam, winReason: string): void {
  clearAllLobbyTimers(lobby);
  lobby.phase = 'ENDED';
  lobby.winner = winner;
  lobby.winReason = winReason;
  lobby.meeting = null;
  lobby.conflictWarning = null;
  lobby.conflictInProgress = false;
  lobby.pausedRemainingMs = null;
  clearAllRealLocations(lobby);
  broadcastLobby(lobby);
}

function checkWinConditions(lobby: LobbyRecord): boolean {
  const active = lobby.players.filter((p) => !p.pendingNextRound);
  const remainingShadows = active.filter(
    (p) => p.role === 'SHADOW' && p.status === 'ALIVE',
  ).length;
  const remainingHunters = active.filter(
    (p) => p.role === 'HUNTER' && p.status === 'ALIVE',
  ).length;

  if (remainingShadows === 0) {
    endMatch(lobby, 'HUNTERS', 'All living Shadows have been eliminated.');
    return true;
  }
  if (remainingHunters === 0) {
    endMatch(lobby, 'SHADOWS', 'All Hunters have been eliminated.');
    return true;
  }
  return false;
}

function armMatchTimeout(lobby: LobbyRecord, durationMs: number): void {
  if (lobby.matchTimeout) {
    clearTimeout(lobby.matchTimeout);
  }
  lobby.endsAt = Date.now() + durationMs;
  lobby.matchTimeout = setTimeout(() => {
    const survivingShadows = lobby.players.filter(
      (p) => !p.pendingNextRound && p.role === 'SHADOW' && p.status === 'ALIVE',
    ).length;
    if (survivingShadows > 0) {
      endMatch(
        lobby,
        'SHADOWS',
        `${survivingShadows} Shadow${survivingShadows === 1 ? '' : 's'} survived until the timer expired.`,
      );
    } else {
      endMatch(lobby, 'HUNTERS', 'All Shadows were eliminated.');
    }
  }, durationMs);
}

function placePlayersAtCentralStart(lobby: LobbyRecord): void {
  lobby.players.forEach((p, idx) => {
    const pt = CENTRAL_SPAWN_POINTS[idx % CENTRAL_SPAWN_POINTS.length];
    p.vx = pt.x;
    p.vy = pt.y;
    p.dirX = 0;
    p.dirY = 1;
    p.inputDx = 0;
    p.inputDy = 0;
  });
}

function startVirtualSimulation(lobby: LobbyRecord): void {
  if (lobby.virtualTickInterval) {
    clearInterval(lobby.virtualTickInterval);
  }
  const dtSec = VIRTUAL_TICK_MS / 1000;

  lobby.virtualTickInterval = setInterval(() => {
    if (lobby.phase !== 'PLAYING') return;

    const now = Date.now();
    let stateChanged = false;

    // Respawn power-ups if timer elapsed
    if (lobby.config.powerUpsEnabled) {
      for (const pu of lobby.powerUps) {
        if (!pu.active && pu.respawnAt !== null && now >= pu.respawnAt) {
          pu.active = true;
          pu.respawnAt = null;
          stateChanged = true;
        }
      }
    }

    for (const p of lobby.players) {
      if (p.status !== 'ALIVE' || p.pendingNextRound) continue;

      // Expire timed power-ups
      for (const type of BASIC_POWERUPS) {
        const exp = p.activePowerUps[type];
        if (exp && now >= exp) {
          delete p.activePowerUps[type];
          if (type === 'SHIELD') p.shieldCharges = 0;
          stateChanged = true;
        }
      }

      let dx = p.inputDx;
      let dy = p.inputDy;

      if (p.isBot) {
        let ai = lobby.botAi.get(p.id);
        if (!ai) {
          const angle = (crypto.randomInt(0, 360) * Math.PI) / 180;
          ai = {
            dirX: Math.cos(angle),
            dirY: Math.sin(angle),
            nextTurnAt: now + 1500 + crypto.randomInt(0, 1500),
            lastX: p.vx,
            lastY: p.vy,
          };
          lobby.botAi.set(p.id, ai);
        }
        const stuck =
          Math.hypot(p.vx - ai.lastX, p.vy - ai.lastY) < 1.2 && now > ai.nextTurnAt - 800;
        if (now >= ai.nextTurnAt || stuck) {
          const angle = (crypto.randomInt(0, 360) * Math.PI) / 180;
          ai.dirX = Math.cos(angle);
          ai.dirY = Math.sin(angle);
          ai.nextTurnAt = now + 1400 + crypto.randomInt(0, 1800);
        }
        ai.lastX = p.vx;
        ai.lastY = p.vy;
        dx = ai.dirX * 0.6;
        dy = ai.dirY * 0.6;
      }

      if (Math.abs(dx) > 0.01 || Math.abs(dy) > 0.01) {
        const mag = Math.hypot(dx, dy);
        const speedMult = (p.activePowerUps.SPEED_BOOST ?? 0) > now ? 1.45 : 1.0;
        const nextPos = resolveVirtualMovement(
          p.vx,
          p.vy,
          dx,
          dy,
          dtSec * Math.min(1, mag),
          speedMult,
        );
        if (
          Math.abs(nextPos.x - p.vx) > 0.05 ||
          Math.abs(nextPos.y - p.vy) > 0.05
        ) {
          p.vx = nextPos.x;
          p.vy = nextPos.y;
          p.dirX = dx / mag;
          p.dirY = dy / mag;
          stateChanged = true;
        }
      }

      // Check power-up pad pickups
      if (lobby.config.powerUpsEnabled) {
        for (const pu of lobby.powerUps) {
          if (!pu.active) continue;
          if (distanceBetween(p.vx, p.vy, pu.x, pu.y) <= POWERUP_PICKUP_RADIUS) {
            pu.active = false;
            pu.respawnAt = now + POWERUP_RESPAWN_MS;
            const granted: ActivePowerUpType =
              pu.type === 'MYSTERY_SUPPLY'
                ? BASIC_POWERUPS[crypto.randomInt(0, BASIC_POWERUPS.length)]
                : pu.type;
            p.activePowerUps[granted] = now + POWERUP_DURATIONS_MS[granted];
            if (granted === 'SHIELD') {
              p.shieldCharges = 1;
            }
            stateChanged = true;
          }
        }
      }
    }

    if (stateChanged || now - lobby.lastBroadcastAt >= 200) {
      broadcastLobby(lobby);
    }
  }, VIRTUAL_TICK_MS);
}

function startRealWorldTicker(lobby: LobbyRecord): void {
  if (lobby.realTickInterval) {
    clearInterval(lobby.realTickInterval);
  }
  let lastQrRotateAt = Date.now();

  lobby.realTickInterval = setInterval(() => {
    if (lobby.phase !== 'PLAYING') return;
    const now = Date.now();
    if (now - lastQrRotateAt >= QR_ROTATION_INTERVAL_MS) {
      lastQrRotateAt = now;
      for (const p of lobby.players) {
        if (p.status === 'ALIVE' && !p.pendingNextRound) {
          issuePlayerQrToken(lobby, p);
        }
      }
    }
    broadcastLobby(lobby);
  }, 1000);
}

function startEmergencyMeeting(
  lobby: LobbyRecord,
  opts: {isAutomaticConflict: boolean; initiatorId: string; initiatorName: string},
): void {
  const now = Date.now();
  if (lobby.phase === 'PLAYING') {
    lobby.pausedRemainingMs = Math.max(10_000, (lobby.endsAt ?? now) - now);
  }
  if (lobby.matchTimeout) {
    clearTimeout(lobby.matchTimeout);
    lobby.matchTimeout = null;
  }
  lobby.conflictWarning = null;
  lobby.phase = 'MEETING';

  for (const p of lobby.players) {
    p.inputDx = 0;
    p.inputDy = 0;
  }

  const discussionMs = lobby.config.discussionDurationSec * 1000;
  const votingMs = lobby.config.votingDurationSec * 1000;
  const discussionEndsAt = now + discussionMs;
  const endsAt = discussionEndsAt + votingMs;

  const meetingRecord: ServerMeetingRecord = {
    isAutomaticConflict: opts.isAutomaticConflict,
    subPhase: 'DISCUSSION',
    initiatorId: opts.initiatorId,
    initiatorName: opts.initiatorName,
    startedAt: now,
    discussionEndsAt,
    endsAt,
    votes: new Map(),
    messages: [
      {
        id: crypto.randomUUID(),
        senderId: 'SYSTEM',
        senderName: 'Council Dispatch',
        text: opts.isAutomaticConflict
          ? 'Automatic Emergency Meeting initiated following a Hunter conflict. Discuss and vote.'
          : `${opts.initiatorName} called an Emergency Meeting. Discussion is open.`,
        sentAt: now,
      },
    ],
    resultSummary: null,
    eliminatedPlayerIds: [],
    eliminatedPlayerNames: [],
    noSecondChanceTriggered: false,
    voteTally: null,
  };

  lobby.meeting = meetingRecord;
  lobby.meetingDiscussionTimeout = setTimeout(() => {
    if (!lobby.meeting || lobby.phase !== 'MEETING') return;
    lobby.meeting.subPhase = 'VOTING';
    // Living simulated bots cast SKIP cleanly when voting opens
    for (const p of lobby.players) {
      if (p.isBot && p.status === 'ALIVE' && !p.pendingNextRound) {
        lobby.meeting.votes.set(p.id, 'SKIP');
      }
    }
    const eligibleCount = lobby.players.filter(
      (p) => p.status === 'ALIVE' && !p.pendingNextRound,
    ).length;
    if (lobby.meeting.votes.size >= eligibleCount && eligibleCount > 0) {
      resolveMeeting(lobby);
    } else {
      broadcastLobby(lobby);
    }
  }, discussionMs);

  lobby.meetingTimeout = setTimeout(() => resolveMeeting(lobby), discussionMs + votingMs);
  broadcastLobby(lobby);
}

function triggerHunterConflictWarning(lobby: LobbyRecord, zoneName: string): void {
  // Single automatic meeting guard — prevent overlapping or infinite loops
  if (lobby.conflictInProgress || lobby.phase !== 'PLAYING') {
    return;
  }
  lobby.conflictInProgress = true;
  const now = Date.now();
  lobby.pausedRemainingMs = Math.max(10_000, (lobby.endsAt ?? now) - now);
  if (lobby.matchTimeout) {
    clearTimeout(lobby.matchTimeout);
    lobby.matchTimeout = null;
  }
  for (const p of lobby.players) {
    p.inputDx = 0;
    p.inputDy = 0;
  }

  lobby.phase = 'CONFLICT_WARNING';
  lobby.conflictWarning = {
    zoneName,
    startedAt: now,
    startsMeetingAt: now + CONFLICT_WARNING_DURATION_MS,
    title: 'HUNTER CONFLICT DETECTED',
    message: 'An elimination between Hunters has occurred. Emergency Meeting begins in 5 seconds.',
  };
  broadcastLobby(lobby);

  lobby.conflictTimeout = setTimeout(() => {
    lobby.conflictTimeout = null;
    if (lobby.phase !== 'CONFLICT_WARNING') return;
    startEmergencyMeeting(lobby, {
      isAutomaticConflict: true,
      initiatorId: 'SYSTEM',
      initiatorName: 'Hunter Conflict Alert',
    });
  }, CONFLICT_WARNING_DURATION_MS);
}

function resolveMeeting(lobby: LobbyRecord): void {
  if (lobby.phase !== 'MEETING' || !lobby.meeting) return;
  if (lobby.meetingDiscussionTimeout) {
    clearTimeout(lobby.meetingDiscussionTimeout);
    lobby.meetingDiscussionTimeout = null;
  }
  if (lobby.meetingTimeout) {
    clearTimeout(lobby.meetingTimeout);
    lobby.meetingTimeout = null;
  }

  const m = lobby.meeting;
  const totalVotesCast = m.votes.size;
  const counts = new Map<string, number>();
  const voteTally: Record<string, number> = {};

  for (const target of m.votes.values()) {
    if (target === 'SKIP') {
      voteTally['Skip'] = (voteTally['Skip'] ?? 0) + 1;
    } else {
      counts.set(target, (counts.get(target) ?? 0) + 1);
      const p = lobby.players.find((x) => x.id === target);
      const key = p?.username ?? 'Unknown';
      voteTally[key] = (voteTally[key] ?? 0) + 1;
    }
  }
  m.voteTally = voteTally;

  let maxVotes = 0;
  let topTargets: string[] = [];
  for (const [candidateId, count] of counts.entries()) {
    if (count > maxVotes) {
      maxVotes = count;
      topTargets = [candidateId];
    } else if (count === maxVotes) {
      topTargets.push(candidateId);
    }
  }

  // Strictly > 50% of valid votes cast AND unique top target
  if (totalVotesCast === 0 || maxVotes === 0) {
    m.resultSummary = 'Insufficient votes cast — nobody was eliminated.';
  } else if (topTargets.length > 1) {
    m.resultSummary = 'Vote ended in a tie — nobody was eliminated.';
  } else if (maxVotes <= totalVotesCast / 2) {
    m.resultSummary =
      'No candidate received more than half of valid votes — nobody was eliminated.';
  } else {
    const accused = lobby.players.find(
      (p) => p.id === topTargets[0] && p.status === 'ALIVE' && !p.pendingNextRound,
    );
    if (!accused) {
      m.resultSummary = 'Target unavailable — nobody was eliminated.';
    } else {
      accused.status = 'ELIMINATED';
      accused.eliminatedReason = 'Eliminated by majority vote in Emergency Meeting.';
      accused.lat = null;
      accused.lng = null;
      accused.inputDx = 0;
      accused.inputDy = 0;
      m.eliminatedPlayerIds.push(accused.id);
      m.eliminatedPlayerNames.push(accused.username);

      if (accused.role === 'HUNTER') {
        m.resultSummary = `${accused.username} was eliminated by majority vote (Hunter neutralized).`;
      } else {
        // Innocent Shadow wrongly voted out
        const caller =
          !m.isAutomaticConflict && m.initiatorId !== 'SYSTEM'
            ? lobby.players.find((p) => p.id === m.initiatorId)
            : null;
        if (
          lobby.config.noSecondChance &&
          caller &&
          caller.role === 'SHADOW' &&
          caller.status === 'ALIVE' &&
          caller.id !== accused.id
        ) {
          caller.status = 'ELIMINATED';
          caller.eliminatedReason =
            'No Second Chance penalty: initiated an accusation that eliminated an innocent Shadow.';
          caller.lat = null;
          caller.lng = null;
          caller.inputDx = 0;
          caller.inputDy = 0;
          m.noSecondChanceTriggered = true;
          m.eliminatedPlayerIds.push(caller.id);
          m.eliminatedPlayerNames.push(caller.username);
          m.resultSummary = `No Second Chance! ${accused.username} was an innocent Shadow — caller ${caller.username} was also eliminated.`;
        } else {
          m.resultSummary = `${accused.username} was eliminated by majority vote.`;
        }
      }
    }
  }

  lobby.phase = 'MEETING_RESULT';
  broadcastLobby(lobby);

  lobby.meetingResultTimeout = setTimeout(() => {
    lobby.meeting = null;
    lobby.conflictInProgress = false;
    if (checkWinConditions(lobby)) return;

    if (lobby.mode === 'VIRTUAL_WORLD') {
      placePlayersAtCentralStart(lobby);
    }
    lobby.phase = 'PLAYING';
    const remaining = Math.max(10_000, lobby.pausedRemainingMs ?? 60_000);
    lobby.pausedRemainingMs = null;
    armMatchTimeout(lobby, remaining);
    broadcastLobby(lobby);
  }, MEETING_RESULT_DURATION_MS);
}

function checkRateLimit(
  lobby: LobbyRecord,
  playerId: string,
  actionKey: string,
  minIntervalMs: number,
): boolean {
  const key = `${playerId}:${actionKey}`;
  const now = Date.now();
  const prev = lobby.actionTimestamps.get(key) ?? 0;
  if (now - prev < minIntervalMs) {
    return false;
  }
  lobby.actionTimestamps.set(key, now);
  return true;
}

function authenticateParticipant(
  code: string,
  playerId: string,
  token: string,
): {lobby: LobbyRecord; isHost: boolean; player: ServerPlayer | null} | null {
  const normalizedCode = code.trim().toUpperCase();
  const lobby = lobbies[normalizedCode];
  if (!lobby) return null;
  if (lobby.hostId === playerId && lobby.hostToken === token) {
    return {lobby, isHost: true, player: null};
  }
  const player = lobby.players.find((p) => p.id === playerId && p.token === token);
  if (!player) return null;
  return {lobby, isHost: false, player};
}

function removeEliminatedOrDetachedPlayer(lobby: LobbyRecord, playerId: string): void {
  const idx = lobby.players.findIndex((p) => p.id === playerId);
  if (idx === -1) return;
  const p = lobby.players[idx];
  const sock = playerSockets[p.id];
  if (sock) {
    delete playerSockets[p.id];
  }
  if (lobby.phase === 'WAITING') {
    lobby.players.splice(idx, 1);
  } else {
    // Rotate token so the departed/eliminated player can never re-authenticate to previous match
    p.token = crypto.randomBytes(24).toString('hex');
    p.connected = false;
    p.lat = null;
    p.lng = null;
  }
}

const geminiClient = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

async function startServer() {
  const app = express();
  app.use(express.json({limit: '64kb'}));

  app.get('/api/health', (_req, res) => {
    res.json({status: 'ok'});
  });

  app.post('/api/lobbies', (req, res) => {
    const username = sanitizeUsername(req.body?.username);
    if (!username) {
      res.status(400).json({error: 'Enter a callsign between 2 and 18 characters.'});
      return;
    }

    const mode = sanitizeGameMode(req.body?.mode);
    const code = generateLobbyCode();
    const hostId = `host-${crypto.randomUUID()}`;
    const hostToken = crypto.randomBytes(24).toString('hex');

    const lobby: LobbyRecord = {
      code,
      mode,
      hostId,
      hostToken,
      hostUsername: username,
      hostColor: sanitizeColor(req.body?.color),
      hostVisor: sanitizeVisor(req.body?.visor),
      hostConnected: true,
      phase: 'WAITING',
      config: createDefaultConfig(mode, req.body?.config),
      startedAt: null,
      endsAt: null,
      pausedRemainingMs: null,
      winner: null,
      winReason: null,
      players: [], // Host is strictly NOT a participating player!
      powerUps: [],
      usedQrNonces: new Set(),
      conflictInProgress: false,
      conflictWarning: null,
      meeting: null,
      pendingJoinRequests: new Map(),
      notifications: [],
      botAi: new Map(),
      actionTimestamps: new Map(),
      revealTimeout: null,
      matchTimeout: null,
      virtualTickInterval: null,
      realTickInterval: null,
      conflictTimeout: null,
      meetingDiscussionTimeout: null,
      meetingTimeout: null,
      meetingResultTimeout: null,
      lastBroadcastAt: Date.now(),
    };

    lobbies[code] = lobby;

    res.status(201).json({
      code,
      playerId: hostId,
      token: hostToken,
      lobby: serializeLobbyForViewer(lobby, hostId),
    });
  });

  app.get('/api/lobbies/:code', (req, res) => {
    const code = String(req.params.code || '').trim().toUpperCase();
    if (!/^[A-Z2-9]{6}$/.test(code)) {
      res.status(400).json({error: 'Lobby codes must be 6 alphanumeric characters.'});
      return;
    }
    const lobby = lobbies[code];
    if (!lobby) {
      res
        .status(404)
        .json({error: 'Lobby not found. Check the 6-character code and try again.'});
      return;
    }

    res.json({
      code: lobby.code,
      mode: lobby.mode,
      playerCount: lobby.players.length,
      maxPlayers: MAX_PLAYERS_PER_LOBBY,
      phase: lobby.phase,
      requiresHostApproval: lobby.phase !== 'WAITING',
    });
  });

  app.post('/api/lobbies/:code/join', (req, res) => {
    const code = String(req.params.code || '').trim().toUpperCase();
    if (!/^[A-Z2-9]{6}$/.test(code)) {
      res.status(400).json({error: 'Lobby codes must be 6 alphanumeric characters.'});
      return;
    }

    const lobby = lobbies[code];
    if (!lobby) {
      res.status(404).json({
        error: 'Lobby not found. No active staging room matches that code.',
      });
      return;
    }

    if (lobby.phase === 'ENDED') {
      res.status(409).json({
        error: 'This round just ended. Wait for the host to reopen the waiting room.',
      });
      return;
    }

    if (lobby.players.length >= MAX_PLAYERS_PER_LOBBY) {
      res.status(409).json({error: 'Lobby is full (maximum 10 operatives).'});
      return;
    }

    const username = sanitizeUsername(req.body?.username);
    if (!username) {
      res.status(400).json({error: 'Enter a callsign between 2 and 18 characters.'});
      return;
    }

    const duplicate =
      lobby.hostUsername.toLowerCase() === username.toLowerCase() ||
      lobby.players.some((p) => p.username.toLowerCase() === username.toLowerCase()) ||
      Array.from(lobby.pendingJoinRequests.values()).some(
        (r) => r.status === 'PENDING' && r.username.toLowerCase() === username.toLowerCase(),
      );
    if (duplicate) {
      res.status(409).json({
        error: `Callsign "${username}" is already taken in lobby ${code}. Choose another name.`,
      });
      return;
    }

    // Active-match join requires Host approval
    if (lobby.phase !== 'WAITING') {
      const requestId = crypto.randomUUID();
      const requestToken = crypto.randomBytes(20).toString('hex');
      const record: PendingJoinRequestRecord = {
        id: requestId,
        requestToken,
        username,
        color: sanitizeColor(req.body?.color),
        visor: sanitizeVisor(req.body?.visor),
        requestedAt: Date.now(),
        status: 'PENDING',
      };
      lobby.pendingJoinRequests.set(requestId, record);
      broadcastLobby(lobby);

      res.status(202).json({
        status: 'PENDING_APPROVAL',
        code,
        requestId,
        requestToken,
      });
      return;
    }

    const playerId = crypto.randomUUID();
    const token = crypto.randomBytes(24).toString('hex');

    const requestedColor = sanitizeColor(req.body?.color);
    const usedColors = new Set(lobby.players.map((p) => p.color));
    const assignedColor = usedColors.has(requestedColor)
      ? VALID_COLORS.find((c) => !usedColors.has(c)) ?? requestedColor
      : requestedColor;

    const newPlayer = createBasePlayer({
      id: playerId,
      token,
      username,
      color: assignedColor,
      visor: sanitizeVisor(req.body?.visor),
      isBot: false,
    });

    lobby.players.push(newPlayer);
    broadcastLobby(lobby);

    res.status(200).json({
      status: 'JOINED',
      code,
      playerId,
      token,
      lobby: serializeLobbyForViewer(lobby, playerId),
    });
  });

  app.get('/api/lobbies/:code/join-requests/:requestId', (req, res) => {
    const code = String(req.params.code || '').trim().toUpperCase();
    const requestId = String(req.params.requestId || '').trim();
    const reqToken = String(req.query.token || '').trim();

    const lobby = lobbies[code];
    if (!lobby) {
      res.status(404).json({error: 'Target lobby was closed or does not exist.'});
      return;
    }
    const record = lobby.pendingJoinRequests.get(requestId);
    if (!record || record.requestToken !== reqToken) {
      res.status(404).json({error: 'Join request not found or invalid token.'});
      return;
    }

    if (record.status === 'PENDING') {
      res.json({status: 'PENDING'});
      return;
    }

    if (record.status === 'REJECTED') {
      res.json({
        status: 'REJECTED',
        message: record.message || 'The lobby host declined your entry request.',
      });
      return;
    }

    res.json({
      status: 'APPROVED',
      code: lobby.code,
      playerId: record.playerId,
      token: record.token,
      lobby: serializeLobbyForViewer(lobby, record.playerId!),
    });
  });

  // Explicit detach endpoint so leaving/eliminated players cannot linger or inspect old match
  app.post('/api/lobbies/:code/detach', (req, res) => {
    const code = String(req.body?.code || req.params.code || '').trim().toUpperCase();
    const playerId = String(req.body?.playerId || '');
    const token = String(req.body?.token || '');
    const auth = authenticateParticipant(code, playerId, token);
    if (auth && !auth.isHost && auth.player) {
      removeEliminatedOrDetachedPlayer(auth.lobby, auth.player.id);
      broadcastLobby(auth.lobby);
    }
    res.json({ok: true});
  });

  app.post('/api/briefing', async (req, res) => {
    const body = req.body as Partial<BriefingRequest>;
    if (!body || !body.role || !body.username) {
      res.status(400).json({error: 'Missing briefing parameters.'});
      return;
    }

    if (!geminiClient) {
      res.status(503).json({
        error:
          'Gemini tactical dispatch is unavailable until GEMINI_API_KEY is configured in Settings > Secrets.',
      });
      return;
    }

    const cleanName = sanitizeUsername(body.username) ?? 'Operative';
    const modeLabel =
      body.mode === 'REAL_WORLD' ? 'Real World GPS Hunt' : 'Virtual World 2D Arena';
    const playerCount = Number(body.playerCount) || 2;
    const hunterCount = Number(body.hunterCount) || 1;
    const shadowCount = Number(body.shadowCount) || 1;

    let prompt = '';
    if (body.role === 'HOST') {
      prompt = `You are Match Control for "Hunters vs Shadows" (${modeLabel}). Give host administrator ${cleanName} a crisp 2-sentence spectator dispatch: ${playerCount} active operatives (${hunterCount} Hunters, ${shadowCount} Shadows). Remind them to observe silently and manage player admissions without interfering. Plain text under 35 words.`;
    } else if (body.role === 'HUNTER') {
      prompt =
        body.mode === 'REAL_WORLD'
          ? `You are Tactical Command for "Hunters vs Shadows" (${modeLabel}). Give ${cleanName} (assigned HUNTER) a crisp 2-sentence briefing. ${playerCount} operatives (${hunterCount} Hunters, ${shadowCount} Shadows). Remind them to blend in, track Shadow reveal pings, and scan QR tokens to eliminate targets. Under 38 words, plain text.`
          : `You are Tactical Command for "Hunters vs Shadows" (${modeLabel}). Give ${cleanName} (assigned HUNTER) a crisp 2-sentence briefing. ${playerCount} operatives (${hunterCount} Hunters, ${shadowCount} Shadows). Remind them to conceal their identity, intercept Shadows, and eliminate them via close proximity. Under 38 words, plain text.`;
    } else if (body.role === 'SHADOW') {
      prompt =
        body.mode === 'REAL_WORLD'
          ? `You are Stealth Relay for "Hunters vs Shadows" (${modeLabel}). Give ${cleanName} (assigned SHADOW) a crisp 2-sentence survival directive. ${playerCount} operatives (${hunterCount} Hunters, ${shadowCount} Shadows). Remind them to watch for reveal windows, call meetings wisely, and survive. Under 38 words, plain text.`
          : `You are Stealth Relay for "Hunters vs Shadows" (${modeLabel}). Give ${cleanName} (assigned SHADOW) a crisp 2-sentence survival directive. ${playerCount} operatives (${hunterCount} Hunters, ${shadowCount} Shadows). Remind them to evade suspicious operatives, collect power-ups, and vote out Hunters. Under 38 words, plain text.`;
    } else {
      prompt = `You are Post-Match Telemetry for "Hunters vs Shadows" (${modeLabel}). Summarize in 2 concise sentences: Winner = ${body.winner ?? 'UNKNOWN'}, Reason = ${body.winReason ?? 'Match concluded'}, Surviving Shadows = ${shadowCount}, Captures = ${body.captures ?? 0}. Plain text only, under 40 words.`;
    }

    try {
      const response = await geminiClient.models.generateContent({
        model: 'gemini-3.1-flash-lite',
        contents: prompt,
        config: {
          thinkingConfig: {
            thinkingLevel: ThinkingLevel.MINIMAL,
          },
        },
      });
      const text = (response.text ?? '').trim();
      if (!text) {
        res.status(502).json({error: 'Empty briefing returned from Gemini.'});
        return;
      }
      res.json({text, model: 'gemini-3.1-flash-lite'});
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Failed to generate tactical briefing.';
      res.status(502).json({error: message});
    }
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({noServer: true});

  server.on('upgrade', (req, socket, head) => {
    const pathname = new URL(req.url || '/', 'http://localhost').pathname;
    if (pathname === '/ws') {
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req);
      });
    } else {
      socket.on('error', () => {});
    }
  });

  wss.on('connection', (ws) => {
    let boundId: string | null = null;
    let boundLobbyCode: string | null = null;

    ws.on('message', (raw) => {
      let msg: ClientToServerMessage;
      try {
        msg = JSON.parse(raw.toString()) as ClientToServerMessage;
      } catch {
        sendWs(ws, {type: 'lobby:error', message: 'Invalid WebSocket payload.'});
        return;
      }

      if (msg.type === 'lobby:subscribe') {
        const auth = authenticateParticipant(msg.code, msg.playerId, msg.token);
        if (!auth) {
          sendWs(ws, {
            type: 'lobby:error',
            message: 'Lobby session expired or detached.',
          });
          return;
        }
        boundId = msg.playerId;
        boundLobbyCode = auth.lobby.code;
        playerSockets[msg.playerId] = ws;
        if (auth.isHost) {
          auth.lobby.hostConnected = true;
        } else if (auth.player) {
          auth.player.connected = true;
        }
        broadcastLobby(auth.lobby);
        return;
      }

      const auth = authenticateParticipant(msg.code, msg.playerId, msg.token);
      if (!auth) {
        sendWs(ws, {type: 'lobby:error', message: 'Unauthorized lobby action.'});
        return;
      }
      const {lobby, isHost, player} = auth;

      // --- HOST-ONLY LOBBY & SPECTATOR MANAGEMENT ---
      if (msg.type === 'lobby:add_bot') {
        if (!isHost || lobby.phase !== 'WAITING') return;
        if (lobby.players.length >= MAX_PLAYERS_PER_LOBBY) {
          sendWs(ws, {
            type: 'lobby:error',
            message: 'Lobby is at full capacity (10 operatives).',
          });
          return;
        }
        const usedNames = new Set([
          lobby.hostUsername.toLowerCase(),
          ...lobby.players.map((p) => p.username.toLowerCase()),
        ]);
        const nextName =
          BOT_CALLSIGNS.find((n) => !usedNames.has(n.toLowerCase())) ??
          `Sim-Unit-${lobby.players.length + 1}`;
        const usedColors = new Set(lobby.players.map((p) => p.color));
        const nextColor =
          VALID_COLORS.find((c) => !usedColors.has(c)) ??
          VALID_COLORS[lobby.players.length % VALID_COLORS.length];

        lobby.players.push(
          createBasePlayer({
            id: `bot-${crypto.randomUUID()}`,
            token: 'simulated-bot',
            username: nextName,
            color: nextColor,
            visor: VALID_VISORS[lobby.players.length % VALID_VISORS.length],
            isBot: true,
          }),
        );
        broadcastLobby(lobby);
        return;
      }

      if (msg.type === 'lobby:kick') {
        if (!isHost) return;
        const idx = lobby.players.findIndex((p) => p.id === msg.targetId);
        if (idx === -1) return;
        const [removed] = lobby.players.splice(idx, 1);
        if (!removed.isBot) {
          sendWs(playerSockets[removed.id], {
            type: 'lobby:kicked',
            reason: 'The host removed you from the lobby.',
          });
          delete playerSockets[removed.id];
        }
        if (lobby.phase !== 'WAITING' && lobby.phase !== 'ENDED') {
          checkWinConditions(lobby);
        } else {
          broadcastLobby(lobby);
        }
        return;
      }

      if (msg.type === 'lobby:close') {
        if (!isHost) return;
        clearAllLobbyTimers(lobby);
        clearAllRealLocations(lobby);
        for (const p of lobby.players) {
          if (!p.isBot) {
            sendWs(playerSockets[p.id], {
              type: 'lobby:closed',
              reason: 'The host closed the lobby.',
            });
          }
          delete playerSockets[p.id];
        }
        delete playerSockets[lobby.hostId];
        delete lobbies[lobby.code];
        return;
      }

      if (msg.type === 'lobby:update_settings') {
        if (!isHost || lobby.phase !== 'WAITING') return;
        const cfg = msg.config || {};
        if (cfg.matchDurationSec !== undefined) {
          lobby.config.matchDurationSec = clamp(
            Math.round(Number(cfg.matchDurationSec) || 300),
            60,
            1800,
          );
        }
        if (cfg.noSecondChance !== undefined) {
          lobby.config.noSecondChance = Boolean(cfg.noSecondChance);
        }
        if (cfg.hunterCountMode !== undefined) {
          lobby.config.hunterCountMode = sanitizeHunterCountMode(cfg.hunterCountMode);
        }
        if (cfg.shadowsKnowAllies !== undefined) {
          lobby.config.shadowsKnowAllies = Boolean(cfg.shadowsKnowAllies);
        }
        if (cfg.powerUpsEnabled !== undefined) {
          lobby.config.powerUpsEnabled = Boolean(cfg.powerUpsEnabled);
        }
        if (cfg.virtualCaptureRadius !== undefined) {
          lobby.config.virtualCaptureRadius = clamp(
            Math.round(Number(cfg.virtualCaptureRadius) || DEFAULT_VIRTUAL_CAPTURE_RADIUS),
            55,
            120,
          );
        }
        if (cfg.discussionDurationSec !== undefined) {
          lobby.config.discussionDurationSec = clamp(
            Math.round(Number(cfg.discussionDurationSec) || 15),
            5,
            60,
          );
        }
        if (cfg.votingDurationSec !== undefined) {
          lobby.config.votingDurationSec = clamp(
            Math.round(Number(cfg.votingDurationSec) || 25),
            10,
            90,
          );
        }
        if (cfg.playZoneRadiusMeters !== undefined) {
          lobby.config.playZoneRadiusMeters = clamp(
            Math.round(Number(cfg.playZoneRadiusMeters) || 400),
            100,
            2000,
          );
        }
        if (cfg.shadowRevealIntervalSec !== undefined) {
          lobby.config.shadowRevealIntervalSec = clamp(
            Math.round(Number(cfg.shadowRevealIntervalSec) || 300),
            15,
            900,
          );
        }
        if (cfg.shadowRevealDurationSec !== undefined) {
          lobby.config.shadowRevealDurationSec = clamp(
            Math.round(Number(cfg.shadowRevealDurationSec) || 5),
            3,
            30,
          );
        }
        if (cfg.hunterRevealIntervalSec !== undefined) {
          lobby.config.hunterRevealIntervalSec = clamp(
            Math.round(Number(cfg.hunterRevealIntervalSec) || 600),
            15,
            1200,
          );
        }
        if (cfg.hunterRevealDurationSec !== undefined) {
          lobby.config.hunterRevealDurationSec = clamp(
            Math.round(Number(cfg.hunterRevealDurationSec) || 10),
            3,
            30,
          );
        }
        broadcastLobby(lobby);
        return;
      }

      if (msg.type === 'lobby:resolve_join_request') {
        if (!isHost) return;
        const reqRecord = lobby.pendingJoinRequests.get(msg.requestId);
        if (!reqRecord || reqRecord.status !== 'PENDING') return;

        if (!msg.approve) {
          reqRecord.status = 'REJECTED';
          reqRecord.message = 'The host declined your entry request.';
          broadcastLobby(lobby);
          return;
        }

        if (lobby.players.length >= MAX_PLAYERS_PER_LOBBY) {
          reqRecord.status = 'REJECTED';
          reqRecord.message = 'Lobby reached maximum capacity before approval.';
          broadcastLobby(lobby);
          return;
        }

        const newPlayerId = crypto.randomUUID();
        const newToken = crypto.randomBytes(24).toString('hex');
        const usedColors = new Set(lobby.players.map((p) => p.color));
        const assignedColor = usedColors.has(reqRecord.color)
          ? VALID_COLORS.find((c) => !usedColors.has(c)) ?? reqRecord.color
          : reqRecord.color;

        // Server decides whether late joiner enters active match (when PLAYING) or waits for next round
        const enterCurrentMatch = lobby.phase === 'PLAYING';
        const newPlayer = createBasePlayer({
          id: newPlayerId,
          token: newToken,
          username: reqRecord.username,
          color: assignedColor,
          visor: reqRecord.visor,
          isBot: false,
          pendingNextRound: !enterCurrentMatch,
        });

        if (enterCurrentMatch) {
          // Secure balanced joining rule: assign SHADOW so Hunter ratio is not unfairly inflated mid-round,
          // and never disclose existing players' roles to the newcomer.
          newPlayer.role = 'SHADOW';
          if (lobby.mode === 'REAL_WORLD') {
            issuePlayerQrToken(lobby, newPlayer);
          }
        }

        lobby.players.push(newPlayer);
        reqRecord.status = 'APPROVED';
        reqRecord.playerId = newPlayerId;
        reqRecord.token = newToken;

        // Broadcast generic notification to EVERYONE in the lobby without role info
        pushNotification(lobby, 'NEW MEMBER HAS JOINED THE LOBBY', 'info');
        broadcastLobby(lobby);
        return;
      }

      if (msg.type === 'lobby:start') {
        if (!isHost || lobby.phase !== 'WAITING') return;
        if (lobby.players.length < 2) {
          sendWs(ws, {
            type: 'lobby:error',
            message:
              'At least 2 participating operatives (excluding Host) are required to start.',
          });
          return;
        }

        const {assignments} = assignRandomRoles(
          lobby.players.map((p) => p.id),
          (min, max) => crypto.randomInt(min, max),
          lobby.config.hunterCountMode,
        );

        lobby.usedQrNonces.clear();
        lobby.botAi.clear();
        lobby.meeting = null;
        lobby.conflictWarning = null;
        lobby.conflictInProgress = false;
        lobby.notifications = [];
        lobby.pausedRemainingMs = null;

        for (const p of lobby.players) {
          p.role = assignments[p.id];
          p.status = 'ALIVE';
          p.eliminatedReason = null;
          p.captures = 0;
          p.emergencyMeetingsLeft = 1;
          p.pendingNextRound = false;
          p.activePowerUps = {};
          p.shieldCharges = 0;
          p.eliminateCooldownUntil = 0;
          p.lat = null;
          p.lng = null;
          p.locationPermission = false;
          p.qrNonce = null;
          p.qrIssuedAt = null;
          if (lobby.mode === 'REAL_WORLD') {
            issuePlayerQrToken(lobby, p);
          }
        }

        if (lobby.mode === 'VIRTUAL_WORLD') {
          placePlayersAtCentralStart(lobby);
          lobby.powerUps = lobby.config.powerUpsEnabled ? createInitialPowerUps() : [];
        } else {
          lobby.powerUps = [];
        }

        clearAllLobbyTimers(lobby);
        lobby.phase = 'ROLE_REVEAL';
        lobby.winner = null;
        lobby.winReason = null;
        lobby.startedAt = null;
        lobby.endsAt = null;
        broadcastLobby(lobby);

        lobby.revealTimeout = setTimeout(() => {
          const now = Date.now();
          lobby.phase = 'PLAYING';
          lobby.startedAt = now;
          armMatchTimeout(lobby, lobby.config.matchDurationSec * 1000);
          if (lobby.mode === 'VIRTUAL_WORLD') {
            startVirtualSimulation(lobby);
          } else {
            startRealWorldTicker(lobby);
          }
          broadcastLobby(lobby);
        }, ROLE_REVEAL_DURATION_MS);
        return;
      }

      if (msg.type === 'match:end_early') {
        if (!isHost || lobby.phase === 'WAITING' || lobby.phase === 'ENDED') return;
        const survivingShadows = lobby.players.filter(
          (p) => !p.pendingNextRound && p.role === 'SHADOW' && p.status === 'ALIVE',
        ).length;
        if (survivingShadows > 0) {
          endMatch(
            lobby,
            'SHADOWS',
            `Match concluded by host with ${survivingShadows} surviving Shadow${survivingShadows === 1 ? '' : 's'}.`,
          );
        } else {
          endMatch(lobby, 'HUNTERS', 'All Shadows were eliminated.');
        }
        return;
      }

      if (msg.type === 'match:return_to_lobby') {
        if (!isHost) return;
        clearAllLobbyTimers(lobby);
        clearAllRealLocations(lobby);
        lobby.phase = 'WAITING';
        lobby.startedAt = null;
        lobby.endsAt = null;
        lobby.pausedRemainingMs = null;
        lobby.winner = null;
        lobby.winReason = null;
        lobby.meeting = null;
        lobby.conflictWarning = null;
        lobby.conflictInProgress = false;
        lobby.powerUps = [];
        lobby.notifications = [];
        lobby.usedQrNonces.clear();
        lobby.botAi.clear();
        for (const p of lobby.players) {
          p.role = null;
          p.status = 'ALIVE';
          p.eliminatedReason = null;
          p.captures = 0;
          p.emergencyMeetingsLeft = 1;
          p.pendingNextRound = false;
          p.activePowerUps = {};
          p.shieldCharges = 0;
          p.eliminateCooldownUntil = 0;
          p.inputDx = 0;
          p.inputDy = 0;
        }
        broadcastLobby(lobby);
        return;
      }

      // --- STRICT GUARD: NON-PLAYING HOST CANNOT PERFORM ANY GAMEPLAY ACTIONS ---
      if (isHost || !player) {
        sendWs(ws, {
          type: 'lobby:error',
          message: 'Host administrator cannot participate as a player.',
        });
        return;
      }

      // Guard: Eliminated or waiting-for-next-round players cannot act
      if (player.status === 'ELIMINATED' || player.pendingNextRound) {
        return;
      }

      // --- VIRTUAL WORLD PLAYER ACTIONS ---
      if (msg.type === 'virtual:move_input') {
        if (lobby.mode !== 'VIRTUAL_WORLD' || lobby.phase !== 'PLAYING') return;
        const dx = Number.isFinite(msg.dx) ? clamp(msg.dx, -1, 1) : 0;
        const dy = Number.isFinite(msg.dy) ? clamp(msg.dy, -1, 1) : 0;
        player.inputDx = dx;
        player.inputDy = dy;
        return;
      }

      if (msg.type === 'virtual:eliminate') {
        if (lobby.mode !== 'VIRTUAL_WORLD' || lobby.phase !== 'PLAYING') return;
        if (!checkRateLimit(lobby, player.id, 'eliminate', 250)) return;
        if (player.role !== 'HUNTER') {
          sendWs(ws, {type: 'lobby:error', message: 'Only living Hunters can eliminate.'});
          return;
        }
        const now = Date.now();
        if (player.eliminateCooldownUntil > now) {
          sendWs(ws, {
            type: 'lobby:error',
            message: 'Weapon recharging after Shield deflection.',
          });
          return;
        }
        const target = lobby.players.find(
          (p) =>
            p.id === msg.targetId &&
            p.id !== player.id &&
            p.status === 'ALIVE' &&
            !p.pendingNextRound,
        );
        if (!target) {
          sendWs(ws, {type: 'lobby:error', message: 'Target is not an active player.'});
          return;
        }
        const dist = distanceBetween(player.vx, player.vy, target.vx, target.vy);
        if (dist > lobby.config.virtualCaptureRadius) {
          sendWs(ws, {
            type: 'lobby:error',
            message: 'Target is outside elimination proximity range.',
          });
          return;
        }

        // Shield Power-Up absorption check
        if (target.shieldCharges > 0 && (target.activePowerUps.SHIELD ?? 0) > now) {
          target.shieldCharges = 0;
          delete target.activePowerUps.SHIELD;
          player.eliminateCooldownUntil = now + 2500;
          sendWs(ws, {
            type: 'lobby:error',
            message: 'Target Shield absorbed your elimination attempt!',
          });
          sendWs(playerSockets[target.id], {
            type: 'lobby:error',
            message: 'Your Shield absorbed an elimination attempt!',
          });
          broadcastLobby(lobby);
          return;
        }

        target.status = 'ELIMINATED';
        target.inputDx = 0;
        target.inputDy = 0;
        player.captures += 1;

        if (target.role === 'HUNTER') {
          target.eliminatedReason = 'Eliminated during a Hunter conflict.';
          const zoneName = getNearestZoneName(target.vx, target.vy);
          if (!checkWinConditions(lobby)) {
            triggerHunterConflictWarning(lobby, zoneName);
          }
          return;
        }

        target.eliminatedReason = 'Eliminated by a Hunter in Virtual Arena.';
        if (!checkWinConditions(lobby)) {
          broadcastLobby(lobby);
        }
        return;
      }

      // --- EMERGENCY MEETINGS & VOTING (BOTH MODES, EVERY LIVING PLAYER) ---
      if (msg.type === 'meeting:call') {
        if (lobby.phase !== 'PLAYING') return;
        if (!checkRateLimit(lobby, player.id, 'meeting_call', 800)) return;
        if (player.emergencyMeetingsLeft <= 0) {
          sendWs(ws, {
            type: 'lobby:error',
            message: 'You have already used your personal Emergency Meeting this match.',
          });
          return;
        }

        player.emergencyMeetingsLeft -= 1;
        startEmergencyMeeting(lobby, {
          isAutomaticConflict: false,
          initiatorId: player.id,
          initiatorName: player.username,
        });
        return;
      }

      if (msg.type === 'meeting:chat') {
        if (lobby.phase !== 'MEETING' || !lobby.meeting) return;
        if (!checkRateLimit(lobby, player.id, 'meeting_chat', 350)) return;
        const cleanText = String(msg.text ?? '').trim().slice(0, 180);
        if (!cleanText) return;

        lobby.meeting.messages.push({
          id: crypto.randomUUID(),
          senderId: player.id,
          senderName: player.username,
          text: cleanText,
          sentAt: Date.now(),
        });
        if (lobby.meeting.messages.length > 70) {
          lobby.meeting.messages.shift();
        }
        broadcastLobby(lobby);
        return;
      }

      if (msg.type === 'meeting:cast_vote') {
        if (lobby.phase !== 'MEETING' || !lobby.meeting) return;
        if (lobby.meeting.subPhase !== 'VOTING') {
          sendWs(ws, {
            type: 'lobby:error',
            message: 'Voting opens once the discussion period ends.',
          });
          return;
        }
        if (!checkRateLimit(lobby, player.id, 'cast_vote', 150)) return;
        if (lobby.meeting.votes.has(player.id)) return;

        if (msg.targetId !== 'SKIP') {
          const target = lobby.players.find(
            (p) => p.id === msg.targetId && p.status === 'ALIVE' && !p.pendingNextRound,
          );
          if (!target) {
            sendWs(ws, {type: 'lobby:error', message: 'Invalid vote target.'});
            return;
          }
        }

        // EVERY living player (both Hunters and Shadows) can vote!
        lobby.meeting.votes.set(player.id, msg.targetId);
        const eligibleCount = lobby.players.filter(
          (p) => p.status === 'ALIVE' && !p.pendingNextRound,
        ).length;
        if (lobby.meeting.votes.size >= eligibleCount) {
          resolveMeeting(lobby);
        } else {
          broadcastLobby(lobby);
        }
        return;
      }

      // --- REAL WORLD ACTIONS ---
      if (msg.type === 'real:update_location') {
        if (lobby.mode !== 'REAL_WORLD' || lobby.phase !== 'PLAYING') return;
        if (!Number.isFinite(msg.lat) || !Number.isFinite(msg.lng)) return;
        if (Math.abs(msg.lat) > 90 || Math.abs(msg.lng) > 180) return;

        player.lat = msg.lat;
        player.lng = msg.lng;
        player.locationPermission = true;
        if (!lobby.config.playZoneCenter) {
          lobby.config.playZoneCenter = {lat: msg.lat, lng: msg.lng};
        }
        broadcastLobby(lobby);
        return;
      }

      if (msg.type === 'real:clear_location') {
        player.lat = null;
        player.lng = null;
        player.locationPermission = false;
        broadcastLobby(lobby);
        return;
      }

      if (msg.type === 'real:verify_qr_capture') {
        if (lobby.mode !== 'REAL_WORLD' || lobby.phase !== 'PLAYING') return;
        if (!checkRateLimit(lobby, player.id, 'qr_verify', 150)) return;
        if (player.role !== 'HUNTER') {
          sendWs(ws, {
            type: 'lobby:error',
            message: 'Only living Hunters can verify QR captures.',
          });
          return;
        }
        const verification = verifySignedQrToken(lobby, String(msg.qrToken || ''));
        if (!verification.ok) {
          sendWs(ws, {type: 'lobby:error', message: verification.reason});
          return;
        }
        if (verification.target.id === player.id) {
          sendWs(ws, {type: 'lobby:error', message: 'You cannot eliminate yourself.'});
          return;
        }

        lobby.usedQrNonces.add(verification.nonce);
        const target = verification.target;
        target.status = 'ELIMINATED';
        target.lat = null;
        target.lng = null;
        target.qrNonce = null;
        target.qrIssuedAt = null;
        player.captures += 1;

        if (target.role === 'HUNTER') {
          target.eliminatedReason = 'Eliminated during a Real World Hunter conflict.';
          if (!checkWinConditions(lobby)) {
            triggerHunterConflictWarning(lobby, 'Active Sector Perimeter');
          }
          return;
        }

        target.eliminatedReason = 'Captured via Real World QR verification.';
        if (!checkWinConditions(lobby)) {
          broadcastLobby(lobby);
        }
      }
    });

    ws.on('close', () => {
      if (boundId && boundLobbyCode) {
        if (playerSockets[boundId] === ws) {
          delete playerSockets[boundId];
        }
        const lobby = lobbies[boundLobbyCode];
        if (lobby) {
          if (boundId === lobby.hostId) {
            lobby.hostConnected = false;
            broadcastLobby(lobby);
          } else {
            const p = lobby.players.find((x) => x.id === boundId);
            if (p) {
              p.connected = false;
              p.inputDx = 0;
              p.inputDy = 0;
              if (lobby.mode === 'REAL_WORLD') {
                p.lat = null;
                p.lng = null;
              }
              broadcastLobby(lobby);
            }
          }
        }
      }
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: {server},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Hunters vs Shadows server listening on http://localhost:${PORT}`);
  });
}

startServer();
