export type GameMode = 'VIRTUAL_WORLD' | 'REAL_WORLD';

export type Role = 'HUNTER' | 'SHADOW';

export type PublicRole = Role | 'UNKNOWN';

export type HunterCountMode = 'AUTO' | 'ONE' | 'TWO';

export type MatchPhase =
  | 'WAITING'
  | 'ROLE_REVEAL'
  | 'PLAYING'
  | 'CONFLICT_WARNING'
  | 'MEETING'
  | 'MEETING_RESULT'
  | 'ENDED';

export type MeetingSubPhase = 'DISCUSSION' | 'VOTING';

export type PlayerStatus = 'ALIVE' | 'ELIMINATED';

export type WinnerTeam = 'HUNTERS' | 'SHADOWS' | null;

export type PowerUpType =
  | 'SPEED_BOOST'
  | 'HUNTER_DETECTOR'
  | 'SHADOW_CLOAK'
  | 'SHIELD'
  | 'MYSTERY_SUPPLY';

export type ActivePowerUpType = Exclude<PowerUpType, 'MYSTERY_SUPPLY'>;

export type OperativeColorId =
  | 'crimson'
  | 'cobalt'
  | 'amber'
  | 'emerald'
  | 'violet'
  | 'titanium'
  | 'coral'
  | 'cyan';

export type AvatarVisorStyle = 'tactical' | 'stealth' | 'recon' | 'vanguard';

export interface PlayerProfile {
  username: string;
  color: OperativeColorId;
  visor: AvatarVisorStyle;
}

export interface LobbyConfig {
  matchDurationSec: number;
  noSecondChance: boolean;
  hunterCountMode: HunterCountMode;
  shadowsKnowAllies: boolean;
  powerUpsEnabled: boolean;
  virtualCaptureRadius: number;
  discussionDurationSec: number;
  votingDurationSec: number;
  // Real World settings
  playZoneCenter: {lat: number; lng: number} | null;
  playZoneRadiusMeters: number;
  shadowRevealIntervalSec: number;
  shadowRevealDurationSec: number;
  hunterRevealIntervalSec: number;
  hunterRevealDurationSec: number;
}

export interface PowerUpSpawn {
  id: string;
  type: PowerUpType;
  x: number;
  y: number;
  active: boolean;
  respawnAt: number | null;
}

export interface ActivePowerUpView {
  type: ActivePowerUpType;
  expiresAt: number;
  shieldCharges?: number;
}

export interface DetectorHint {
  angleRad: number;
  distanceLabel: 'NEAR' | 'MEDIUM' | 'FAR';
  zoneName: string;
}

export interface PendingJoinRequest {
  id: string;
  username: string;
  color: OperativeColorId;
  visor: AvatarVisorStyle;
  requestedAt: number;
}

export interface LobbyNotification {
  id: string;
  text: string;
  tone: 'info' | 'warning' | 'danger';
  createdAt: number;
}

export interface ConflictWarningState {
  zoneName: string;
  startedAt: number;
  startsMeetingAt: number;
  title: string;
  message: string;
}

export interface ServerPlayer {
  id: string;
  token: string;
  username: string;
  color: OperativeColorId;
  visor: AvatarVisorStyle;
  isBot: boolean;
  connected: boolean;
  role: Role | null;
  status: PlayerStatus;
  eliminatedReason: string | null;
  captures: number;
  emergencyMeetingsLeft: number;
  pendingNextRound: boolean;
  // Virtual World authoritative state
  vx: number;
  vy: number;
  dirX: number;
  dirY: number;
  inputDx: number;
  inputDy: number;
  // Power-ups & cooldowns
  activePowerUps: Partial<Record<ActivePowerUpType, number>>;
  shieldCharges: number;
  eliminateCooldownUntil: number;
  // Real World GPS (active match only)
  lat: number | null;
  lng: number | null;
  locationPermission: boolean;
  // Rotating signed QR nonce (issued to ALL living players in Real World to preserve role secrecy)
  qrNonce: string | null;
  qrIssuedAt: number | null;
}

export interface ClientPlayerView {
  id: string;
  username: string;
  color: OperativeColorId;
  visor: AvatarVisorStyle;
  isBot: boolean;
  connected: boolean;
  /**
   * Role is strictly 'UNKNOWN' unless:
   * - viewer is the non-playing Host Administrator
   * - match has ENDED
   * - p.id === viewerId (self)
   * - viewer is HUNTER viewing fellow HUNTER
   * - shadowsKnowAllies is enabled and viewer is SHADOW viewing fellow SHADOW
   */
  role: PublicRole;
  status: PlayerStatus;
  captures: number;
  pendingNextRound: boolean;
  cloaked: boolean;
  // Virtual World coordinates (populated in VIRTUAL_WORLD)
  vx: number;
  vy: number;
  dirX: number;
  dirY: number;
  // Real World coordinates: strictly populated ONLY for self or Host Spectator
  lat: number | null;
  lng: number | null;
}

export interface RevealedTargetMarker {
  id: string;
  username: string;
  lat: number;
  lng: number;
}

export interface RevealWindowState {
  shadowRevealActive: boolean;
  shadowRevealEndsAt: number | null;
  nextShadowRevealAt: number | null;
  hunterRevealActive: boolean;
  hunterRevealEndsAt: number | null;
  nextHunterRevealAt: number | null;
  warningMessage: string | null;
  revealedTargets: RevealedTargetMarker[];
}

export interface MeetingChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  sentAt: number;
}

export interface MeetingState {
  isAutomaticConflict: boolean;
  subPhase: MeetingSubPhase;
  initiatorId: string;
  initiatorName: string;
  startedAt: number;
  discussionEndsAt: number;
  endsAt: number;
  votedPlayerIds: string[];
  eligibleVoterCount: number;
  myVote: string | null; // playerId or 'SKIP'
  messages: MeetingChatMessage[];
  resultSummary: string | null;
  eliminatedPlayerIds: string[];
  eliminatedPlayerNames: string[];
  noSecondChanceTriggered: boolean;
  voteTally: Record<string, number> | null;
}

export interface LobbySnapshot {
  code: string;
  mode: GameMode;
  phase: MatchPhase;
  // Non-playing Host Administrator metadata
  isViewerHost: boolean;
  hostId: string;
  hostUsername: string;
  hostColor: OperativeColorId;
  hostVisor: AvatarVisorStyle;
  hostConnected: boolean;
  // Viewer-specific fields (null/empty when viewer is Host)
  myPlayerId: string;
  myRole: Role | null;
  myStatus: PlayerStatus | null;
  myEliminationReason: string | null;
  myEmergencyMeetingsLeft: number;
  myActivePowerUps: ActivePowerUpView[];
  detectorHint: DetectorHint | null;
  mySignedQrToken: string | null;
  myQrExpiresAt: number | null;
  /**
   * Virtual World only: IDs of living players within capture radius of
   * this living Hunter (includes both Shadows and fellow Hunters so Hunter conflicts can occur).
   */
  capturableTargetIds: string[];
  powerUps: PowerUpSpawn[];
  config: LobbyConfig;
  startedAt: number | null;
  endsAt: number | null;
  serverNow: number;
  winner: WinnerTeam;
  winReason: string | null;
  remainingHunters: number;
  remainingShadows: number;
  totalCaptures: number;
  maxPlayers: number;
  players: ClientPlayerView[];
  conflictWarning: ConflictWarningState | null;
  meeting: MeetingState | null;
  revealState: RevealWindowState | null;
  pendingJoinRequests: PendingJoinRequest[];
  notifications: LobbyNotification[];
}

export interface LobbyPreviewResponse {
  code: string;
  mode: GameMode;
  playerCount: number;
  maxPlayers: number;
  phase: MatchPhase;
  requiresHostApproval: boolean;
}

export interface JoinRequestResponse {
  status: 'JOINED' | 'PENDING_APPROVAL';
  code: string;
  requestId?: string;
  requestToken?: string;
  playerId?: string;
  token?: string;
  lobby?: LobbySnapshot;
}

export interface JoinRequestStatusResponse {
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  message?: string;
  code?: string;
  playerId?: string;
  token?: string;
  lobby?: LobbySnapshot;
}

export interface BriefingRequest {
  role: Role | 'HOST' | 'SUMMARY';
  mode: GameMode;
  username: string;
  playerCount: number;
  hunterCount: number;
  shadowCount: number;
  winner?: WinnerTeam;
  winReason?: string | null;
  captures?: number;
}

export interface BriefingResponse {
  text: string;
  model: string;
}

export type ClientToServerMessage =
  | {
      type: 'lobby:subscribe';
      code: string;
      playerId: string;
      token: string;
    }
  | {
      type: 'lobby:add_bot';
      code: string;
      playerId: string;
      token: string;
    }
  | {
      type: 'lobby:kick';
      code: string;
      playerId: string;
      token: string;
      targetId: string;
    }
  | {
      type: 'lobby:close';
      code: string;
      playerId: string;
      token: string;
    }
  | {
      type: 'lobby:update_settings';
      code: string;
      playerId: string;
      token: string;
      config: Partial<LobbyConfig>;
    }
  | {
      type: 'lobby:start';
      code: string;
      playerId: string;
      token: string;
    }
  | {
      type: 'lobby:resolve_join_request';
      code: string;
      playerId: string;
      token: string;
      requestId: string;
      approve: boolean;
    }
  // Virtual World messages
  | {
      type: 'virtual:move_input';
      code: string;
      playerId: string;
      token: string;
      dx: number;
      dy: number;
    }
  | {
      type: 'virtual:eliminate';
      code: string;
      playerId: string;
      token: string;
      targetId: string;
    }
  // Shared Meeting & Voting messages (Virtual + Real World)
  | {
      type: 'meeting:call';
      code: string;
      playerId: string;
      token: string;
    }
  | {
      type: 'meeting:chat';
      code: string;
      playerId: string;
      token: string;
      text: string;
    }
  | {
      type: 'meeting:cast_vote';
      code: string;
      playerId: string;
      token: string;
      targetId: string; // playerId or 'SKIP'
    }
  // Real World messages
  | {
      type: 'real:update_location';
      code: string;
      playerId: string;
      token: string;
      lat: number;
      lng: number;
    }
  | {
      type: 'real:clear_location';
      code: string;
      playerId: string;
      token: string;
    }
  | {
      type: 'real:verify_qr_capture';
      code: string;
      playerId: string;
      token: string;
      qrToken: string;
    }
  // Shared match lifecycle messages (Host only)
  | {
      type: 'match:end_early';
      code: string;
      playerId: string;
      token: string;
    }
  | {
      type: 'match:return_to_lobby';
      code: string;
      playerId: string;
      token: string;
    };

export type ServerToClientMessage =
  | {
      type: 'lobby:state';
      lobby: LobbySnapshot;
    }
  | {
      type: 'lobby:closed';
      reason: string;
    }
  | {
      type: 'lobby:kicked';
      reason: string;
    }
  | {
      type: 'lobby:error';
      message: string;
    };
