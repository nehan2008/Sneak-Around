import {
  AlertTriangle,
  Bell,
  Bot,
  Check,
  Clock,
  Crosshair,
  Crown,
  Eye,
  EyeOff,
  Flag,
  Gamepad2,
  MapPin,
  Maximize2,
  Radar,
  ShieldAlert,
  Swords,
  UserCheck,
  UserX,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import React, {useEffect, useState} from 'react';
import {MeetingModal} from '../components/MeetingModal';
import {OperativeAvatar} from '../components/OperativeAvatar';
import {TacticalMap} from '../components/TacticalMap';
import {VirtualArenaCanvas} from '../components/VirtualArenaCanvas';
import type {LobbySnapshot} from '../shared/types';
import {soundFx} from '../utils/sound';

interface HostSpectatorScreenProps {
  lobby: LobbySnapshot;
  errorMessage: string | null;
  onResolveJoinRequest: (requestId: string, approve: boolean) => void;
  onKickPlayer: (targetId: string) => void;
  onEndMatchEarly: () => void;
  onCloseLobby: () => void;
}

function formatTimeRemaining(targetMs: number | null): string {
  if (!targetMs) return '00:00';
  const remainingSec = Math.max(0, Math.ceil((targetMs - Date.now()) / 1000));
  const mins = Math.floor(remainingSec / 60);
  const secs = remainingSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const HostSpectatorScreen: React.FC<HostSpectatorScreenProps> = ({
  lobby,
  errorMessage,
  onResolveJoinRequest,
  onKickPlayer,
  onEndMatchEarly,
  onCloseLobby,
}) => {
  const [timeDisplay, setTimeDisplay] = useState(() =>
    formatTimeRemaining(lobby.endsAt),
  );
  const [fullMapOverview, setFullMapOverview] = useState(true);
  const [followPlayerId, setFollowPlayerId] = useState<string | null>(null);
  const [conflictCountdown, setConflictCountdown] = useState(5);

  const isVirtual = lobby.mode === 'VIRTUAL_WORLD';
  const latestNotification = lobby.notifications[lobby.notifications.length - 1] ?? null;
  const showLatestNotification =
    latestNotification && Date.now() - latestNotification.createdAt < 7500;

  useEffect(() => {
    setTimeDisplay(formatTimeRemaining(lobby.endsAt));
    const interval = window.setInterval(() => {
      if (lobby.phase === 'PLAYING') {
        setTimeDisplay(formatTimeRemaining(lobby.endsAt));
      }
      if (lobby.phase === 'CONFLICT_WARNING' && lobby.conflictWarning) {
        const rem = Math.max(
          1,
          Math.ceil((lobby.conflictWarning.startsMeetingAt - Date.now()) / 1000),
        );
        setConflictCountdown(rem);
      }
    }, 250);
    return () => window.clearInterval(interval);
  }, [lobby.endsAt, lobby.phase, lobby.conflictWarning]);

  const reveal = lobby.revealState;

  return (
    <div className="flex min-h-[100dvh] flex-col bg-[#060A14]">
      {/* Host Spectator Control Header */}
      <header className="z-20 shrink-0 border-b border-amber-400/30 bg-[#0C1322]/95 px-4 py-2.5 sm:px-6">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-500/20 text-amber-300">
              <Crown className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-display text-sm font-bold tracking-wider text-amber-200">
                  HOST SPECTATOR CONTROL
                </span>
                <span className="rounded border border-white/10 bg-[#060A14] px-2 py-0.5 font-mono-tabular text-xs font-bold text-[#00D2FF]">
                  {lobby.code}
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-300">
                  {isVirtual ? (
                    <Gamepad2 className="h-3.5 w-3.5 text-[#00D2FF]" />
                  ) : (
                    <MapPin className="h-3.5 w-3.5 text-[#FF2A4B]" />
                  )}
                  {isVirtual ? 'Virtual World' : 'Real World'}
                </span>
                {lobby.config.noSecondChance && (
                  <span className="inline-flex items-center gap-1 rounded bg-[#FF2A4B]/20 px-2 py-0.5 text-[10px] font-bold text-[#FF8095]">
                    <AlertTriangle className="h-3 w-3" />
                    NO 2ND CHANCE
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-400">
                Non-playing observer · You see all identities and manage pending admissions
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-3 rounded-lg border border-white/10 bg-[#060A14] px-3 py-1.5 text-xs">
              <span>
                <strong className="font-mono-tabular text-[#FF2A4B]">
                  {lobby.remainingHunters}
                </strong>{' '}
                <span className="text-slate-400">H</span>
              </span>
              <span className="text-slate-600">/</span>
              <span>
                <strong className="font-mono-tabular text-[#00D2FF]">
                  {lobby.remainingShadows}
                </strong>{' '}
                <span className="text-slate-400">S</span>
              </span>
              <span className="text-slate-600">·</span>
              <span className="inline-flex items-center gap-1 font-mono-tabular font-bold text-white">
                <Clock className="h-3.5 w-3.5 text-slate-400" />
                {lobby.phase === 'ROLE_REVEAL' ? 'PREP' : timeDisplay}
              </span>
            </div>

            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                onEndMatchEarly();
              }}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/15 bg-[#060A14] px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-white/30 cursor-pointer"
            >
              <Flag className="h-3.5 w-3.5 text-amber-300" />
              <span>End Match</span>
            </button>

            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                onCloseLobby();
              }}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#FF2A4B]/40 bg-[#FF2A4B]/10 px-3 py-1.5 text-xs font-semibold text-[#FF8095] hover:bg-[#FF2A4B]/20 cursor-pointer"
            >
              <XCircle className="h-3.5 w-3.5" />
              <span>Close Lobby</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Spectator Grid */}
      <main className="mx-auto grid w-full max-w-7xl flex-1 grid-cols-1 gap-4 p-4 lg:grid-cols-12">
        {/* Left: Full-Map Spectator Viewport (8 cols) */}
        <section className="flex min-h-[420px] flex-col gap-3 lg:col-span-8">
          {showLatestNotification && (
            <div className="flex items-center justify-center gap-2 rounded-xl border border-[#00D2FF]/45 bg-[#0C1322] px-4 py-2 text-xs font-bold tracking-wider text-white">
              <Bell className="h-4 w-4 text-[#00D2FF]" />
              <span>{latestNotification.text}</span>
            </div>
          )}

          {lobby.phase === 'CONFLICT_WARNING' && lobby.conflictWarning && (
            <div className="flex items-center justify-between gap-3 rounded-xl border-2 border-[#FF2A4B] bg-[#210A12] px-4 py-3 text-xs text-white">
              <div className="flex items-center gap-2.5">
                <Swords className="h-5 w-5 shrink-0 text-[#FF2A4B]" />
                <div>
                  <div className="font-display font-bold tracking-wider">
                    {lobby.conflictWarning.title}
                  </div>
                  <div className="text-slate-300">
                    {lobby.conflictWarning.message} Sector: {lobby.conflictWarning.zoneName}
                  </div>
                </div>
              </div>
              <span className="font-mono-tabular text-lg font-bold text-[#FF2A4B]">
                {conflictCountdown}s
              </span>
            </div>
          )}

          {isVirtual ? (
            <div className="relative flex flex-1 flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#03060E]">
              {/* Camera Control Strip */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#0C1322] px-3 py-2 text-xs">
                <span className="inline-flex items-center gap-1.5 font-medium text-slate-300">
                  <Eye className="h-3.5 w-3.5 text-[#00D2FF]" />
                  <span>
                    {fullMapOverview
                      ? 'Full Arena Overview'
                      : `Following ${
                          lobby.players.find((p) => p.id === followPlayerId)?.username ??
                          'Operative'
                        }`}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    soundFx.playClick();
                    setFullMapOverview((v) => !v);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#060A14] px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:border-[#00D2FF]/50 cursor-pointer"
                >
                  <Maximize2 className="h-3 w-3 text-[#00D2FF]" />
                  <span>
                    {fullMapOverview ? 'Switch to Follow Camera' : 'Show Full Arena'}
                  </span>
                </button>
              </div>

              <div className="relative min-h-[380px] flex-1">
                <VirtualArenaCanvas
                  players={lobby.players}
                  powerUps={lobby.powerUps}
                  myPlayerId={lobby.myPlayerId}
                  myRole={null}
                  isSpectatorHost
                  spectatorFullMap={fullMapOverview}
                  followPlayerId={followPlayerId}
                  conflictWarning={lobby.conflictWarning}
                  phase={lobby.phase}
                  captureRadius={lobby.config.virtualCaptureRadius}
                  capturableTargetIds={[]}
                  onMoveInput={() => {}}
                />

                {lobby.phase === 'ROLE_REVEAL' && (
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/55">
                    <div className="rounded-2xl border border-amber-400/40 bg-[#0C1322]/95 px-6 py-4 text-center">
                      <div className="font-display text-lg font-bold text-amber-200">
                        ROLES ASSIGNED — DEPLOYING OPERATIVES
                      </div>
                      <p className="mt-1 text-xs text-slate-300">
                        All {lobby.players.length} participants start in the Central Atrium.
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="flex flex-1 flex-col gap-3">
              <div className="min-h-[360px] flex-1">
                <TacticalMap
                  role="SHADOW"
                  isHostSpectator
                  hostPlayers={lobby.players}
                  trackingEnabled={false}
                  playZoneCenter={lobby.config.playZoneCenter}
                  playZoneRadiusMeters={lobby.config.playZoneRadiusMeters}
                  revealedTargets={[]}
                />
              </div>

              {reveal && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-white/10 bg-[#0C1322] p-3 text-xs">
                    <div className="flex items-center justify-between font-semibold text-slate-200">
                      <span className="inline-flex items-center gap-1.5">
                        <Radar className="h-4 w-4 text-[#FF2A4B]" />
                        <span>Shadow Exposure Window</span>
                      </span>
                      <span className="font-mono-tabular text-[#FF2A4B]">
                        {reveal.shadowRevealActive
                          ? `ACTIVE ${formatTimeRemaining(reveal.shadowRevealEndsAt)}`
                          : formatTimeRemaining(reveal.nextShadowRevealAt)}
                      </span>
                    </div>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-[#0C1322] p-3 text-xs">
                    <div className="flex items-center justify-between font-semibold text-slate-200">
                      <span className="inline-flex items-center gap-1.5">
                        <Radar className="h-4 w-4 text-[#00D2FF]" />
                        <span>Hunter Exposure Window</span>
                      </span>
                      <span className="font-mono-tabular text-[#00D2FF]">
                        {reveal.hunterRevealActive
                          ? `ACTIVE ${formatTimeRemaining(reveal.hunterRevealEndsAt)}`
                          : formatTimeRemaining(reveal.nextHunterRevealAt)}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </section>

        {/* Right: Host Admin Queue & Full-Intel Roster (4 cols) */}
        <aside className="flex flex-col gap-4 lg:col-span-4">
          {errorMessage && (
            <div className="rounded-xl border border-[#FF2A4B]/50 bg-[#FF2A4B]/10 p-3 text-xs text-rose-200">
              {errorMessage}
            </div>
          )}

          {/* Pending Join Requests Queue */}
          <div className="rounded-2xl border border-[#00D2FF]/35 bg-[#0C1322] p-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display flex items-center gap-2 text-sm font-bold tracking-wider text-white">
                <UserCheck className="h-4 w-4 text-[#00D2FF]" />
                <span>PENDING JOIN REQUESTS</span>
              </h2>
              <span className="font-mono-tabular rounded bg-[#060A14] px-2 py-0.5 text-xs font-bold text-[#00D2FF]">
                {lobby.pendingJoinRequests.length}
              </span>
            </div>

            {lobby.pendingJoinRequests.length === 0 ? (
              <p className="mt-3 text-xs text-slate-400">
                No incoming join requests. Players trying to join this active match
                require your approval here.
              </p>
            ) : (
              <ul className="mt-3 space-y-2">
                {lobby.pendingJoinRequests.map((req) => (
                  <li
                    key={req.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[#00D2FF]/30 bg-[#060A14] px-3 py-2.5"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <OperativeAvatar
                        color={req.color}
                        visor={req.visor}
                        size={32}
                      />
                      <div className="min-w-0">
                        <div className="truncate text-xs font-bold text-white">
                          {req.username}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          Requesting entry
                        </div>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          soundFx.playClick();
                          onResolveJoinRequest(req.id, true);
                        }}
                        aria-label={`Approve ${req.username}`}
                        className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-500 text-[#060A14] hover:bg-emerald-400 cursor-pointer"
                      >
                        <Check className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          soundFx.playClick();
                          onResolveJoinRequest(req.id, false);
                        }}
                        aria-label={`Reject ${req.username}`}
                        className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#FF2A4B]/20 text-[#FF2A4B] hover:bg-[#FF2A4B]/35 cursor-pointer"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Full Spectator Operative Roster */}
          <div className="flex-1 rounded-2xl border border-white/10 bg-[#0C1322] p-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display flex items-center gap-2 text-sm font-bold tracking-wider text-white">
                <Users className="h-4 w-4 text-amber-300" />
                <span>LIVE OPERATIVE INTEL ({lobby.players.length})</span>
              </h2>
              <span className="text-[10px] text-slate-400">Host eyes only</span>
            </div>

            <ul className="mt-3 max-h-[360px] space-y-2 overflow-y-auto pr-1">
              {lobby.players.map((p) => {
                const isHunter = p.role === 'HUNTER';
                const isDead = p.status === 'ELIMINATED';
                const isFollowed = !fullMapOverview && followPlayerId === p.id;
                return (
                  <li
                    key={p.id}
                    className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs ${
                      isFollowed
                        ? 'border-[#00D2FF] bg-[#00D2FF]/10'
                        : 'border-white/5 bg-[#060A14]/85'
                    }`}
                  >
                    <button
                      type="button"
                      disabled={!isVirtual}
                      onClick={() => {
                        if (!isVirtual) return;
                        soundFx.playClick();
                        setFollowPlayerId(p.id);
                        setFullMapOverview(false);
                      }}
                      className={`flex min-w-0 flex-1 items-center gap-2.5 text-left ${
                        isVirtual ? 'cursor-pointer' : 'cursor-default'
                      }`}
                    >
                      <OperativeAvatar
                        color={p.color}
                        visor={p.visor}
                        size={32}
                        eliminated={isDead}
                        roleTint={isHunter ? 'HUNTER' : 'SHADOW'}
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 font-semibold text-white">
                          <span className="truncate">{p.username}</span>
                          {p.isBot && <Bot className="h-3 w-3 shrink-0 text-amber-300" />}
                        </div>
                        <div className="flex items-center gap-1.5 text-[11px]">
                          {p.pendingNextRound ? (
                            <span className="text-amber-300">Waiting next round</span>
                          ) : (
                            <span
                              className={`inline-flex items-center gap-1 font-bold ${
                                isHunter ? 'text-[#FF2A4B]' : 'text-[#00D2FF]'
                              }`}
                            >
                              {isHunter ? (
                                <Crosshair className="h-3 w-3" />
                              ) : (
                                <EyeOff className="h-3 w-3" />
                              )}
                              {p.role}
                            </span>
                          )}
                          <span className="text-slate-600">·</span>
                          <span
                            className={isDead ? 'text-rose-400' : 'text-emerald-400'}
                          >
                            {isDead ? 'Eliminated' : 'Alive'}
                          </span>
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        soundFx.playClick();
                        onKickPlayer(p.id);
                      }}
                      title={`Remove ${p.username}`}
                      aria-label={`Remove ${p.username}`}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-[#FF2A4B]/15 hover:text-[#FF2A4B] cursor-pointer"
                    >
                      <UserX className="h-4 w-4" />
                    </button>
                  </li>
                );
              })}
            </ul>
            {isVirtual && (
              <p className="mt-2.5 text-[11px] text-slate-500">
                Tip: Click any operative in the list to lock the spectator camera on them.
              </p>
            )}
          </div>
        </aside>
      </main>

      {(lobby.phase === 'MEETING' || lobby.phase === 'MEETING_RESULT') && (
        <MeetingModal
          lobby={lobby}
          onSendChat={() => {}}
          onCastVote={() => {}}
        />
      )}

      {lobby.phase === 'ENDED' && (
        <div className="sr-only">
          <ShieldAlert />
        </div>
      )}
    </div>
  );
};
