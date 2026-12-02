import {
  AlertTriangle,
  Bell,
  Clock,
  Compass,
  Crosshair,
  EyeOff,
  Megaphone,
  Shield,
  Sparkles,
  Swords,
  Target,
  Zap,
} from 'lucide-react';
import React, {useEffect, useState} from 'react';
import {MeetingModal} from '../components/MeetingModal';
import {VirtualArenaCanvas} from '../components/VirtualArenaCanvas';
import type {ActivePowerUpType, LobbySnapshot, Role} from '../shared/types';
import {soundFx} from '../utils/sound';

interface VirtualGameplayScreenProps {
  lobby: LobbySnapshot;
  role: Role;
  onMoveInput: (dx: number, dy: number) => void;
  onEliminateTarget: (targetId: string) => void;
  onCallMeeting: () => void;
  onSendMeetingChat: (text: string) => void;
  onCastVote: (targetId: string) => void;
}

const POWERUP_LABELS: Record<ActivePowerUpType, string> = {
  SPEED_BOOST: 'Speed Boost',
  HUNTER_DETECTOR: 'Hunter Detector',
  SHADOW_CLOAK: 'Shadow Cloak',
  SHIELD: 'Deflection Shield',
};

function formatTimeRemaining(endsAt: number | null): string {
  if (!endsAt) return '00:00';
  const remainingSec = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
  const mins = Math.floor(remainingSec / 60);
  const secs = remainingSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const VirtualGameplayScreen: React.FC<VirtualGameplayScreenProps> = ({
  lobby,
  role,
  onMoveInput,
  onEliminateTarget,
  onCallMeeting,
  onSendMeetingChat,
  onCastVote,
}) => {
  const [timeDisplay, setTimeDisplay] = useState(() =>
    formatTimeRemaining(lobby.endsAt),
  );
  const [conflictCountdown, setConflictCountdown] = useState(5);

  const isHunter = role === 'HUNTER';
  const me = lobby.players.find((p) => p.id === lobby.myPlayerId);
  const isAlive = me?.status === 'ALIVE' && !me?.pendingNextRound;
  const primaryTargetId = lobby.capturableTargetIds[0] ?? null;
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

  // Keyboard shortcuts: Space for Hunter Eliminate, M for Emergency Meeting
  useEffect(() => {
    const handleActionKey = (e: KeyboardEvent) => {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (lobby.phase !== 'PLAYING' || !isAlive) return;

      if (e.code === 'Space' && isHunter && primaryTargetId) {
        e.preventDefault();
        soundFx.playCapture();
        onEliminateTarget(primaryTargetId);
      } else if (e.code === 'KeyM' && lobby.myEmergencyMeetingsLeft > 0) {
        e.preventDefault();
        soundFx.playClick();
        onCallMeeting();
      }
    };
    window.addEventListener('keydown', handleActionKey);
    return () => window.removeEventListener('keydown', handleActionKey);
  }, [
    isAlive,
    isHunter,
    lobby.myEmergencyMeetingsLeft,
    lobby.phase,
    onCallMeeting,
    onEliminateTarget,
    primaryTargetId,
  ]);

  return (
    <div className="flex h-[100dvh] flex-col overflow-hidden bg-[#060A14]">
      {/* Compact Tactical Arena Top Bar */}
      <header
        className={`z-20 shrink-0 border-b bg-[#0C1322]/95 px-3 py-2 sm:px-5 ${
          isHunter ? 'border-[#FF2A4B]/35' : 'border-[#00D2FF]/35'
        }`}
      >
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                isHunter
                  ? 'bg-[#FF2A4B]/20 text-[#FF2A4B]'
                  : 'bg-[#00D2FF]/15 text-[#00D2FF]'
              }`}
            >
              {isHunter ? (
                <Crosshair className="h-4 w-4" />
              ) : (
                <EyeOff className="h-4 w-4" />
              )}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className={`font-display text-xs font-bold tracking-wider sm:text-sm ${
                    isHunter ? 'text-[#FF2A4B]' : 'text-[#00D2FF]'
                  }`}
                >
                  {isHunter ? 'HUNTER' : 'SHADOW'}
                </span>
                {lobby.config.noSecondChance && (
                  <span className="hidden items-center gap-1 rounded bg-[#FF2A4B]/15 px-1.5 py-0.5 text-[10px] font-bold text-[#FF8095] sm:inline-flex">
                    <AlertTriangle className="h-2.5 w-2.5" />
                    NO 2ND CHANCE
                  </span>
                )}
              </div>
              <div className="hidden text-[11px] text-slate-400 sm:block">
                {isHunter
                  ? 'Eliminate operatives within close proximity'
                  : 'Evade Hunters · Grab power-ups · Call meetings to vote'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3 sm:gap-5">
            <div className="text-right">
              <div className="text-[10px] font-medium text-slate-400">Hunters</div>
              <div className="font-mono-tabular text-sm font-bold text-[#FF2A4B] sm:text-base">
                {lobby.remainingHunters}
              </div>
            </div>

            <div className="text-right">
              <div className="text-[10px] font-medium text-slate-400">Shadows</div>
              <div className="font-mono-tabular flex items-center justify-end gap-1 text-sm font-bold text-[#00D2FF] sm:text-base">
                <Target className="h-3.5 w-3.5" />
                <span>{lobby.remainingShadows}</span>
              </div>
            </div>

            <div className="text-right">
              <div className="text-[10px] font-medium text-slate-400">Timer</div>
              <div className="font-mono-tabular flex items-center justify-end gap-1 text-sm font-bold text-white sm:text-base">
                <Clock className="h-3.5 w-3.5 text-slate-400" />
                <span>{timeDisplay}</span>
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Full-Viewport 2D Arena */}
      <main className="relative flex-1 overflow-hidden">
        <VirtualArenaCanvas
          players={lobby.players}
          powerUps={lobby.powerUps}
          myPlayerId={lobby.myPlayerId}
          myRole={role}
          myActivePowerUps={lobby.myActivePowerUps}
          detectorHint={lobby.detectorHint}
          conflictWarning={lobby.conflictWarning}
          phase={lobby.phase}
          captureRadius={lobby.config.virtualCaptureRadius}
          capturableTargetIds={lobby.capturableTargetIds}
          onMoveInput={onMoveInput}
        />

        {/* Active Power-Ups & Detector Hint HUD Strip (Top-Left) */}
        {(lobby.myActivePowerUps.length > 0 || lobby.detectorHint) && (
          <div className="pointer-events-none absolute left-3 top-3 z-20 flex flex-col gap-1.5">
            {lobby.myActivePowerUps.map((pu) => {
              const secLeft = Math.max(
                1,
                Math.ceil((pu.expiresAt - lobby.serverNow) / 1000),
              );
              return (
                <div
                  key={pu.type}
                  className="inline-flex items-center gap-2 rounded-lg border border-emerald-400/40 bg-[#060A14]/90 px-2.5 py-1 text-[11px] font-semibold text-emerald-200 backdrop-blur-sm"
                >
                  {pu.type === 'SHIELD' ? (
                    <Shield className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5 text-[#00D2FF]" />
                  )}
                  <span>{POWERUP_LABELS[pu.type]}</span>
                  <span className="font-mono-tabular text-slate-300">{secLeft}s</span>
                </div>
              );
            })}
            {lobby.detectorHint && (
              <div className="inline-flex items-center gap-2 rounded-lg border border-amber-400/50 bg-[#060A14]/90 px-2.5 py-1 text-[11px] font-semibold text-amber-200">
                <Compass className="h-3.5 w-3.5 text-amber-400" />
                <span>
                  Nearest Hunter: {lobby.detectorHint.distanceLabel} (
                  {lobby.detectorHint.zoneName})
                </span>
              </div>
            )}
          </div>
        )}

        {/* Generic Lobby Notification Banner (e.g. NEW MEMBER HAS JOINED THE LOBBY) */}
        {showLatestNotification && lobby.phase === 'PLAYING' && (
          <div className="pointer-events-none absolute inset-x-4 top-3 z-20 flex justify-center">
            <div className="inline-flex items-center gap-2 rounded-xl border border-[#00D2FF]/50 bg-[#0C1322]/95 px-4 py-2 text-xs font-bold tracking-wider text-white shadow-xl">
              <Bell className="h-4 w-4 text-[#00D2FF]" />
              <span>{latestNotification.text}</span>
            </div>
          </div>
        )}

        {/* 5-Second Hunter Conflict Warning Banner */}
        {lobby.phase === 'CONFLICT_WARNING' && lobby.conflictWarning && (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs">
            <div className="w-full max-w-md rounded-2xl border-2 border-[#FF2A4B] bg-[#0C1322] p-6 text-center shadow-[0_0_50px_rgba(255,42,75,0.4)]">
              <Swords className="mx-auto h-10 w-10 text-[#FF2A4B]" />
              <h2 className="font-display mt-3 text-xl font-bold tracking-wider text-white">
                {lobby.conflictWarning.title}
              </h2>
              <p className="mt-2 text-sm text-slate-200">
                {lobby.conflictWarning.message}
              </p>
              <div className="mt-3 rounded-lg border border-amber-400/35 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-200">
                Approximate Sector: {lobby.conflictWarning.zoneName}
              </div>
              <div className="font-mono-tabular mt-4 text-3xl font-bold text-[#FF2A4B]">
                {conflictCountdown}s
              </div>
            </div>
          </div>
        )}

        {/* Thumb-Reachable Bottom-Right Action Controls (Mobile + Desktop) */}
        {isAlive && lobby.phase === 'PLAYING' && (
          <div className="pointer-events-none absolute bottom-4 right-4 z-20 flex flex-col items-end gap-2.5 sm:bottom-6 sm:right-6">
            {isHunter && (
              <button
                type="button"
                disabled={!primaryTargetId}
                onClick={() => {
                  if (!primaryTargetId) return;
                  soundFx.playCapture();
                  onEliminateTarget(primaryTargetId);
                }}
                className={`pointer-events-auto flex min-h-[54px] min-w-[144px] items-center justify-center gap-2 rounded-2xl border-2 px-4 py-3 font-display text-xs font-bold tracking-wider transition-all sm:min-w-[162px] sm:text-sm cursor-pointer ${
                  primaryTargetId
                    ? 'border-white/40 bg-[#FF2A4B] text-white shadow-[0_0_28px_rgba(255,42,75,0.55)] hover:bg-[#E11D48] active:scale-95'
                    : 'border-white/10 bg-[#0C1322]/85 text-slate-500 cursor-not-allowed'
                }`}
              >
                <Zap className="h-4 w-4 sm:h-5 sm:w-5" />
                <span>{primaryTargetId ? 'ELIMINATE' : 'OUT OF RANGE'}</span>
              </button>
            )}

            <button
              type="button"
              disabled={lobby.myEmergencyMeetingsLeft <= 0}
              onClick={() => {
                soundFx.playClick();
                onCallMeeting();
              }}
              className={`pointer-events-auto flex min-h-[50px] min-w-[144px] items-center justify-center gap-2 rounded-2xl border px-4 py-2.5 font-display text-xs font-bold tracking-wider transition-all sm:min-w-[162px] cursor-pointer ${
                lobby.myEmergencyMeetingsLeft > 0
                  ? 'border-[#00D2FF]/60 bg-[#0C1322]/95 text-[#7CEBFF] shadow-[0_0_20px_rgba(0,210,255,0.28)] hover:bg-[#00D2FF] hover:text-[#060A14] active:scale-95'
                  : 'border-white/10 bg-[#0C1322]/75 text-slate-500 cursor-not-allowed'
              }`}
            >
              <Megaphone className="h-4 w-4" />
              <span>
                MEETING ({lobby.myEmergencyMeetingsLeft})
              </span>
            </button>
          </div>
        )}
      </main>

      {(lobby.phase === 'MEETING' || lobby.phase === 'MEETING_RESULT') && (
        <MeetingModal
          lobby={lobby}
          onSendChat={onSendMeetingChat}
          onCastVote={onCastVote}
        />
      )}
    </div>
  );
};
