import type {
  ClientToServerMessage,
  GameMode,
  JoinRequestResponse,
  JoinRequestStatusResponse,
  LobbyConfig,
  LobbyPreviewResponse,
  LobbySnapshot,
  PlayerProfile,
  ServerToClientMessage,
} from '../shared/types';

export interface LobbySession {
  code: string;
  playerId: string;
  token: string;
  lobby: LobbySnapshot;
}

export async function createLobbyApi(
  profile: PlayerProfile,
  mode: GameMode,
  config?: Partial<LobbyConfig>,
): Promise<LobbySession> {
  const res = await fetch('/api/lobbies', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({...profile, mode, config}),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Failed to create lobby.');
  }
  return data as LobbySession;
}

export async function validateLobbyCodeApi(code: string): Promise<LobbyPreviewResponse> {
  const normalized = code.trim().toUpperCase();
  const res = await fetch(`/api/lobbies/${encodeURIComponent(normalized)}`);
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Lobby not found.');
  }
  return data as LobbyPreviewResponse;
}

export async function joinLobbyApi(
  code: string,
  profile: PlayerProfile,
): Promise<JoinRequestResponse> {
  const normalized = code.trim().toUpperCase();
  const res = await fetch(`/api/lobbies/${encodeURIComponent(normalized)}/join`, {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify(profile),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Unable to join lobby.');
  }
  return data as JoinRequestResponse;
}

export async function pollJoinRequestStatusApi(
  code: string,
  requestId: string,
  requestToken: string,
): Promise<JoinRequestStatusResponse> {
  const normalized = code.trim().toUpperCase();
  const res = await fetch(
    `/api/lobbies/${encodeURIComponent(normalized)}/join-requests/${encodeURIComponent(requestId)}?token=${encodeURIComponent(requestToken)}`,
  );
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Join request check failed.');
  }
  return data as JoinRequestStatusResponse;
}

export async function detachFromLobbyApi(
  code: string,
  playerId: string,
  token: string,
): Promise<void> {
  const normalized = code.trim().toUpperCase();
  try {
    await fetch(`/api/lobbies/${encodeURIComponent(normalized)}/detach`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({code: normalized, playerId, token}),
    });
  } catch {
    // Best-effort server detachment
  }
}

export interface LobbySocketHandlers {
  onState: (lobby: LobbySnapshot) => void;
  onClosed: (reason: string) => void;
  onKicked: (reason: string) => void;
  onError: (message: string) => void;
  onConnectionChange: (connected: boolean) => void;
}

export class LobbySocketClient {
  private ws: WebSocket | null = null;
  private closedByClient = false;
  private reconnectTimer: number | null = null;
  private readonly code: string;
  private readonly playerId: string;
  private readonly token: string;
  private readonly handlers: LobbySocketHandlers;

  constructor(
    code: string,
    playerId: string,
    token: string,
    handlers: LobbySocketHandlers,
  ) {
    this.code = code;
    this.playerId = playerId;
    this.token = token;
    this.handlers = handlers;
  }

  connect(): void {
    this.closedByClient = false;
    this.openSocket();
  }

  private openSocket(): void {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws`;
    const socket = new WebSocket(wsUrl);
    this.ws = socket;

    socket.onopen = () => {
      this.handlers.onConnectionChange(true);
      this.send({
        type: 'lobby:subscribe',
        code: this.code,
        playerId: this.playerId,
        token: this.token,
      });
    };

    socket.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data) as ServerToClientMessage;
        if (msg.type === 'lobby:state') {
          this.handlers.onState(msg.lobby);
        } else if (msg.type === 'lobby:closed') {
          this.closedByClient = true;
          this.handlers.onClosed(msg.reason);
        } else if (msg.type === 'lobby:kicked') {
          this.closedByClient = true;
          this.handlers.onKicked(msg.reason);
        } else if (msg.type === 'lobby:error') {
          this.handlers.onError(msg.message);
        }
      } catch {
        // Ignore malformed server payload
      }
    };

    socket.onclose = () => {
      this.handlers.onConnectionChange(false);
      if (!this.closedByClient) {
        this.reconnectTimer = window.setTimeout(() => {
          this.openSocket();
        }, 1500);
      }
    };
  }

  send(payload: ClientToServerMessage): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  addSimulatedBot(): void {
    this.send({
      type: 'lobby:add_bot',
      code: this.code,
      playerId: this.playerId,
      token: this.token,
    });
  }

  kickPlayer(targetId: string): void {
    this.send({
      type: 'lobby:kick',
      code: this.code,
      playerId: this.playerId,
      token: this.token,
      targetId,
    });
  }

  closeLobby(): void {
    this.send({
      type: 'lobby:close',
      code: this.code,
      playerId: this.playerId,
      token: this.token,
    });
  }

  updateLobbyConfig(config: Partial<LobbyConfig>): void {
    this.send({
      type: 'lobby:update_settings',
      code: this.code,
      playerId: this.playerId,
      token: this.token,
      config,
    });
  }

  resolveJoinRequest(requestId: string, approve: boolean): void {
    this.send({
      type: 'lobby:resolve_join_request',
      code: this.code,
      playerId: this.playerId,
      token: this.token,
      requestId,
      approve,
    });
  }

  startGame(): void {
    this.send({
      type: 'lobby:start',
      code: this.code,
      playerId: this.playerId,
      token: this.token,
    });
  }

  // Virtual World commands
  sendMoveInput(dx: number, dy: number): void {
    this.send({
      type: 'virtual:move_input',
      code: this.code,
      playerId: this.playerId,
      token: this.token,
      dx,
      dy,
    });
  }

  eliminateVirtualTarget(targetId: string): void {
    this.send({
      type: 'virtual:eliminate',
      code: this.code,
      playerId: this.playerId,
      token: this.token,
      targetId,
    });
  }

  // Shared Meeting & Voting commands (both modes)
  callMeeting(): void {
    this.send({
      type: 'meeting:call',
      code: this.code,
      playerId: this.playerId,
      token: this.token,
    });
  }

  sendMeetingChat(text: string): void {
    this.send({
      type: 'meeting:chat',
      code: this.code,
      playerId: this.playerId,
      token: this.token,
      text,
    });
  }

  castVote(targetId: string): void {
    this.send({
      type: 'meeting:cast_vote',
      code: this.code,
      playerId: this.playerId,
      token: this.token,
      targetId,
    });
  }

  // Real World commands
  updateRealLocation(lat: number, lng: number): void {
    this.send({
      type: 'real:update_location',
      code: this.code,
      playerId: this.playerId,
      token: this.token,
      lat,
      lng,
    });
  }

  clearRealLocation(): void {
    this.send({
      type: 'real:clear_location',
      code: this.code,
      playerId: this.playerId,
      token: this.token,
    });
  }

  verifyRealQrCapture(qrToken: string): void {
    this.send({
      type: 'real:verify_qr_capture',
      code: this.code,
      playerId: this.playerId,
      token: this.token,
      qrToken,
    });
  }

  endMatchEarly(): void {
    this.send({
      type: 'match:end_early',
      code: this.code,
      playerId: this.playerId,
      token: this.token,
    });
  }

  returnToLobby(): void {
    this.send({
      type: 'match:return_to_lobby',
      code: this.code,
      playerId: this.playerId,
      token: this.token,
    });
  }

  disconnect(): void {
    this.closedByClient = true;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }
}
