import {
  AlertTriangle,
  Bot,
  Check,
  Clock,
  Copy,
  Crown,
  Eye,
  Gamepad2,
  LogOut,
  MapPin,
  Play,
  Radar,
  Share2,
  Sparkles,
  UserPlus,
  Users,
  UserX,
  Wifi,
  WifiOff,
  XCircle,
} from 'lucide-react';
import React, {useState} from 'react';
import {OperativeAvatar} from '../components/OperativeAvatar';
import type {HunterCountMode, LobbyConfig, LobbySnapshot} from '../shared/types';
import {soundFx} from '../utils/sound';

const WAITING_ROOM_BG_URL = '/src/assets/images/waiting_room_deck_1796214314053.jpg';

interface WaitingRoomScreenProps {
  lobby: LobbySnapshot;
  wsConnected: boolean;
  errorMessage: string | null;
  onAddSimulatedBot: () => void;
  onKickPlayer: (targetId: string) => void;
  onCloseLobby: () => void;
  onLeaveLobby: () => void;
  onUpdateConfig: (config: Partial<LobbyConfig>) => void;
  onStartGame: () => void;
}

const DECK_POSITIONS = [
  {left: '16%', top: '42%'},
  {left: '34%', top: '34%'},
  {left: '52%', top: '46%'},
  {left: '68%', top: '35%'},
  {left: '82%', top: '44%'},
  {left: '24%', top: '65%'},
  {left: '42%', top: '68%'},
  {left: '60%', top: '66%'},
  {left: '76%', top: '64%'},
  {left: '49%', top: '26%'},
];

const VIRTUAL_DURATIONS = [
  {label: '3m', value: 180},
  {label: '5m', value: 300},
  {label: '8m', value: 480},
];

const REAL_WORLD_DURATIONS = [
  {label: '10m', value: 600},
  {label: '15m', value: 900},
  {label: '25m', value: 1500},
];

export const WaitingRoomScreen: React.FC<WaitingRoomScreenProps> = ({
  lobby,
  wsConnected,
  errorMessage,
  onAddSimulatedBot,
  onKickPlayer,
  onCloseLobby,
  onLeaveLobby,
  onUpdateConfig,
  onStartGame,
}) => {
  const [copied, setCopied] = useState(false);
  const [sharedNotice, setSharedNotice] = useState<string | null>(null);

  const isHost = lobby.isViewerHost;
  const canStart = isHost && lobby.players.length >= 2;
  const isVirtual = lobby.mode === 'VIRTUAL_WORLD';

  const durationOptions = isVirtual ? VIRTUAL_DURATIONS : REAL_WORLD_DURATIONS;

  const isFastReveal =
    lobby.config.shadowRevealIntervalSec === 30 &&
    lobby.config.hunterRevealIntervalSec === 60;

  const handleCopyCode = async () => {
    soundFx.playClick();
    try {
      await navigator.clipboard.writeText(lobby.code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleShareInvite = async () => {
    soundFx.playClick();
    const inviteUrl = `${window.location.origin}/?code=${lobby.code}`;
    const shareText = `Join my HUNTERS VS SHADOWS (${isVirtual ? 'Virtual World' : 'Real World'}) lobby! Code: ${lobby.code}`;

    if (navigator.share) {
      try {
        await navigator.share({
          title: 'Hunters vs Shadows Lobby Invite',
          text: shareText,
          url: inviteUrl,
        });
        return;
      } catch {
        // Fallback to clipboard copy
      }
    }

    try {
      await navigator.clipboard.writeText(`${shareText} (${inviteUrl})`);
      setSharedNotice('Invite link copied');
      window.setTimeout(() => setSharedNotice(null), 2200);
    } catch {
      setSharedNotice('Share code: ' + lobby.code);
      window.setTimeout(() => setSharedNotice(null), 2200);
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col bg-[#060A14]">
      {/* Top staging bar */}
      <header className="relative z-10 border-b border-white/10 bg-[#0C1322]/95 px-4 py-3 sm:px-6">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 sm:gap-4">
            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                if (isHost) {
                  onCloseLobby();
                } else {
                  onLeaveLobby();
                }
              }}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-white/10 bg-[#060A14] px-3 py-2 text-xs font-medium text-slate-300 hover:border-white/25 hover:text-white cursor-pointer"
            >
              {isHost ? (
                <>
                  <XCircle className="h-3.5 w-3.5 text-[#FF2A4B]" />
                  <span>Close Lobby</span>
                </>
              ) : (
                <>
                  <LogOut className="h-3.5 w-3.5 text-slate-400" />
                  <span>Leave</span>
                </>
              )}
            </button>

            <div>
              <div className="flex items-center gap-2 text-[11px] font-medium text-slate-400">
                <span className="inline-flex items-center gap-1 font-semibold text-white">
                  {isVirtual ? (
                    <Gamepad2 className="h-3.5 w-3.5 text-[#00D2FF]" />
                  ) : (
                    <MapPin className="h-3.5 w-3.5 text-[#FF2A4B]" />
                  )}
                  {isVirtual ? 'VIRTUAL WORLD MODE' : 'REAL WORLD MODE'}
                </span>
                <span aria-hidden="true">·</span>
                <span>Mode locked by host</span>
              </div>
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <Users className="h-4 w-4 text-[#00D2FF]" />
                <span className="font-mono-tabular">
                  {lobby.players.length}/{lobby.maxPlayers} Participating Operatives
                </span>
              </div>
            </div>
          </div>

          {/* Prominent Lobby Code + Copy & Share */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-2 rounded-xl border border-[#00D2FF]/40 bg-[#060A14] px-3.5 py-1.5">
              <span className="text-[11px] font-medium text-slate-400">CODE</span>
              <span className="font-mono-tabular text-lg font-bold tracking-[0.22em] text-white">
                {lobby.code}
              </span>
            </div>

            <button
              type="button"
              onClick={() => void handleCopyCode()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-white/10 bg-[#060A14] px-3 py-2 text-xs font-medium text-slate-200 hover:border-[#00D2FF]/50 cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5 text-slate-300" />
                  <span>Copy Code</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => void handleShareInvite()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-white/10 bg-[#060A14] px-3 py-2 text-xs font-medium text-slate-200 hover:border-[#00D2FF]/50 cursor-pointer"
            >
              <Share2 className="h-3.5 w-3.5 text-[#00D2FF]" />
              <span>{sharedNotice || 'Share Invite'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Waiting Room Content */}
      <main className="relative z-10 mx-auto grid w-full max-w-7xl flex-1 grid-cols-1 gap-6 p-4 sm:p-6 lg:grid-cols-12">
        {/* Spaceship Staging Bay Visual Deck (Left 8 cols) */}
        <section className="relative flex min-h-[380px] flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#080D1A] shadow-2xl lg:col-span-8 lg:min-h-[540px]">
          <img
            src={WAITING_ROOM_BG_URL}
            alt="Spaceship staging bay floor"
            referrerPolicy="no-referrer"
            className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-55"
            onError={(e) => {
              e.currentTarget.style.display = 'none';
            }}
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#060A14]/90 via-transparent to-[#060A14]/55" />

          {/* Top deck status */}
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs text-slate-300">
            <div className="flex items-center gap-2">
              {wsConnected ? (
                <>
                  <Wifi className="h-3.5 w-3.5 text-emerald-400" />
                  <span>Live Lobby Sync Active</span>
                </>
              ) : (
                <>
                  <WifiOff className="h-3.5 w-3.5 text-amber-400" />
                  <span>Reconnecting...</span>
                </>
              )}
            </div>
            <div className="flex items-center gap-2 rounded-lg border border-amber-400/30 bg-[#060A14]/85 px-2.5 py-1 text-[11px] text-amber-200">
              <Crown className="h-3.5 w-3.5 text-amber-300" />
              <span>
                Spectator Host: <strong>{lobby.hostUsername}</strong>
              </span>
            </div>
          </div>

          {/* Positioned Animated Operatives Inside Room */}
          <div className="relative z-10 flex-1">
            {lobby.players.length === 0 ? (
              <div className="flex h-full min-h-[260px] flex-col items-center justify-center px-6 text-center">
                <div className="rounded-2xl border border-white/10 bg-[#060A14]/85 px-6 py-5 backdrop-blur-sm">
                  <p className="font-display text-base font-bold text-white">
                    STAGING DECK EMPTY
                  </p>
                  <p className="mt-1 max-w-sm text-xs text-slate-400">
                    Share code <span className="font-mono-tabular font-bold text-[#00D2FF]">{lobby.code}</span> with
                    at least 2 players (or add simulated test operatives below). As Host,
                    you oversee and spectate the match without playing.
                  </p>
                </div>
              </div>
            ) : (
              lobby.players.map((player, index) => {
                const pos = DECK_POSITIONS[index % DECK_POSITIONS.length];
                const isMe = !isHost && player.id === lobby.myPlayerId;
                return (
                  <div
                    key={player.id}
                    style={{left: pos.left, top: pos.top}}
                    className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center transition-all duration-300"
                  >
                    <OperativeAvatar
                      color={player.color}
                      visor={player.visor}
                      size={70}
                      animateIdle
                    />

                    <div className="mt-1 flex items-center gap-1 rounded-md border border-white/10 bg-[#060A14]/90 px-2 py-0.5 text-xs font-semibold text-white shadow">
                      <span className="max-w-[96px] truncate">
                        {player.username}
                        {isMe ? ' (You)' : ''}
                      </span>
                      {player.isBot && (
                        <span
                          title="Simulated test operative (testing only)"
                          className="text-[10px] font-medium text-amber-300"
                        >
                          SIM
                        </span>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Bottom staging deck prompt */}
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 bg-[#060A14]/85 px-4 py-3 text-xs text-slate-300">
            <div>
              {isHost
                ? lobby.players.length < 2
                  ? 'Need at least 2 participating operatives (excluding Host) to start.'
                  : `Ready to launch ${isVirtual ? 'Virtual World' : 'Real World'} match (${lobby.players.length} players).`
                : 'Waiting for the lobby host to launch the match...'}
            </div>
            {isHost && lobby.players.length < lobby.maxPlayers && (
              <button
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  onAddSimulatedBot();
                }}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-amber-400/40 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-500/20 cursor-pointer"
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>Add Simulated Bot (Test Only)</span>
              </button>
            )}
          </div>
        </section>

        {/* Right Roster & Mode Settings Console (Right 4 cols) */}
        <aside className="flex flex-col justify-between gap-5 rounded-2xl border border-white/10 bg-[#0C1322] p-5 lg:col-span-4">
          <div>
            {/* Non-Playing Host Card */}
            <div className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-amber-400/30 bg-amber-500/5 px-3 py-2.5">
              <div className="flex min-w-0 items-center gap-2.5">
                <OperativeAvatar
                  color={lobby.hostColor}
                  visor={lobby.hostVisor}
                  size={34}
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-amber-200">
                    <Crown className="h-3.5 w-3.5 text-amber-300" />
                    <span className="truncate">{lobby.hostUsername}</span>
                    {isHost && <span className="text-[#00D2FF]">(You)</span>}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Host Administrator · Non-Playing Spectator
                  </div>
                </div>
              </div>
              <span
                className={`text-[11px] font-medium ${
                  lobby.hostConnected ? 'text-emerald-400' : 'text-slate-500'
                }`}
              >
                {lobby.hostConnected ? 'Online' : 'Offline'}
              </span>
            </div>

            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-white">
                Participating Operatives
              </h2>
              <span className="font-mono-tabular text-xs text-slate-400">
                {lobby.players.length} / {lobby.maxPlayers}
              </span>
            </div>

            {errorMessage && (
              <div className="mt-3 rounded-xl border border-[#FF2A4B]/40 bg-[#FF2A4B]/10 p-3 text-xs text-rose-200">
                {errorMessage}
              </div>
            )}

            <ul className="mt-3 max-h-[190px] space-y-2 overflow-y-auto pr-1">
              {lobby.players.length === 0 ? (
                <li className="rounded-xl border border-dashed border-white/10 px-3 py-4 text-center text-xs text-slate-500">
                  No participating operatives joined yet.
                </li>
              ) : (
                lobby.players.map((p) => {
                  const isMe = !isHost && p.id === lobby.myPlayerId;
                  return (
                    <li
                      key={p.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-white/5 bg-[#060A14]/80 px-3 py-2"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <OperativeAvatar color={p.color} visor={p.visor} size={34} />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 text-sm font-semibold text-white">
                            <span className="truncate">{p.username}</span>
                            {isMe && (
                              <span className="text-[11px] font-medium text-[#00D2FF]">
                                You
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                            {p.isBot ? (
                              <span className="inline-flex items-center gap-1 text-amber-300">
                                <Bot className="h-3 w-3" /> Simulated (Test)
                              </span>
                            ) : (
                              <span
                                className={
                                  p.connected ? 'text-emerald-400' : 'text-slate-500'
                                }
                              >
                                {p.connected ? 'Connected' : 'Reconnecting'}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {isHost && (
                        <button
                          type="button"
                          onClick={() => {
                            soundFx.playClick();
                            onKickPlayer(p.id);
                          }}
                          title={`Remove ${p.username}`}
                          aria-label={`Remove ${p.username}`}
                          className="rounded-lg p-2 text-slate-400 hover:bg-[#FF2A4B]/15 hover:text-[#FF2A4B] cursor-pointer"
                        >
                          <UserX className="h-4 w-4" />
                        </button>
                      )}
                    </li>
                  );
                })
              )}
            </ul>

            {/* Match Settings */}
            <div className="mt-4 space-y-3.5 border-t border-white/10 pt-4">
              {/* Timer */}
              <div>
                <div className="flex items-center justify-between text-xs font-medium text-slate-300">
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 text-[#00D2FF]" />
                    Match Timer
                  </span>
                  <span className="font-mono-tabular text-slate-400">
                    {Math.round(lobby.config.matchDurationSec / 60)} min
                  </span>
                </div>
                {isHost && (
                  <div className="mt-2 grid grid-cols-3 gap-2">
                    {durationOptions.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => {
                          soundFx.playClick();
                          onUpdateConfig({matchDurationSec: opt.value});
                        }}
                        className={`rounded-lg py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                          lobby.config.matchDurationSec === opt.value
                            ? 'bg-[#00D2FF] text-[#060A14]'
                            : 'bg-[#060A14] text-slate-300 hover:text-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* No Second Chance Rule */}
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 font-medium text-slate-300">
                  <AlertTriangle className="h-3.5 w-3.5 text-[#FF2A4B]" />
                  No Second Chance
                </span>
                {isHost ? (
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.playClick();
                      onUpdateConfig({noSecondChance: !lobby.config.noSecondChance});
                    }}
                    className={`rounded-lg px-3 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
                      lobby.config.noSecondChance
                        ? 'bg-[#FF2A4B] text-white'
                        : 'bg-[#060A14] text-slate-300 hover:text-white'
                    }`}
                  >
                    {lobby.config.noSecondChance ? 'ACTIVE' : 'OFF'}
                  </button>
                ) : (
                  <span
                    className={`font-semibold ${
                      lobby.config.noSecondChance ? 'text-[#FF2A4B]' : 'text-slate-400'
                    }`}
                  >
                    {lobby.config.noSecondChance ? 'ACTIVE' : 'OFF'}
                  </span>
                )}
              </div>

              {/* Hunter Count */}
              <div>
                <div className="flex items-center justify-between text-xs font-medium text-slate-300">
                  <span>Hunter Count</span>
                  <span className="font-mono-tabular text-slate-400">
                    {lobby.config.hunterCountMode === 'AUTO'
                      ? 'Auto (Majority Shadows)'
                      : lobby.config.hunterCountMode === 'ONE'
                        ? '1 Hunter'
                        : '2 Hunters'}
                  </span>
                </div>
                {isHost && (
                  <div className="mt-1.5 grid grid-cols-3 gap-2">
                    {(
                      [
                        {id: 'AUTO', label: 'Auto'},
                        {id: 'ONE', label: '1 Hunter'},
                        {id: 'TWO', label: '2 Hunters'},
                      ] as Array<{id: HunterCountMode; label: string}>
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          soundFx.playClick();
                          onUpdateConfig({hunterCountMode: opt.id});
                        }}
                        className={`rounded-lg py-1.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                          lobby.config.hunterCountMode === opt.id
                            ? 'bg-[#FF2A4B] text-white'
                            : 'bg-[#060A14] text-slate-300 hover:text-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Shadows Know Allies */}
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 font-medium text-slate-300">
                  <Eye className="h-3.5 w-3.5 text-[#00D2FF]" />
                  Shadows Know Allies
                </span>
                {isHost ? (
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.playClick();
                      onUpdateConfig({
                        shadowsKnowAllies: !lobby.config.shadowsKnowAllies,
                      });
                    }}
                    className={`rounded-lg px-3 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
                      lobby.config.shadowsKnowAllies
                        ? 'bg-[#00D2FF] text-[#060A14]'
                        : 'bg-[#060A14] text-slate-300 hover:text-white'
                    }`}
                  >
                    {lobby.config.shadowsKnowAllies ? 'YES' : 'NO'}
                  </button>
                ) : (
                  <span className="font-semibold text-slate-300">
                    {lobby.config.shadowsKnowAllies ? 'YES' : 'NO'}
                  </span>
                )}
              </div>

              {isVirtual ? (
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-medium text-slate-300">
                    <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
                    Arena Power-Ups
                  </span>
                  {isHost ? (
                    <button
                      type="button"
                      onClick={() => {
                        soundFx.playClick();
                        onUpdateConfig({powerUpsEnabled: !lobby.config.powerUpsEnabled});
                      }}
                      className={`rounded-lg px-3 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
                        lobby.config.powerUpsEnabled
                          ? 'bg-emerald-500 text-[#060A14]'
                          : 'bg-[#060A14] text-slate-300 hover:text-white'
                      }`}
                    >
                      {lobby.config.powerUpsEnabled ? 'ON' : 'OFF'}
                    </button>
                  ) : (
                    <span className="font-semibold text-slate-300">
                      {lobby.config.powerUpsEnabled ? 'ON' : 'OFF'}
                    </span>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  <div>
                    <div className="flex items-center justify-between text-xs font-medium text-slate-300">
                      <span className="inline-flex items-center gap-1.5">
                        <Radar className="h-3.5 w-3.5 text-[#FF2A4B]" />
                        Reveal Schedule
                      </span>
                      <span className="font-mono-tabular text-[11px] text-slate-400">
                        {Math.round(lobby.config.shadowRevealIntervalSec)}s /{' '}
                        {Math.round(lobby.config.hunterRevealIntervalSec)}s
                      </span>
                    </div>
                    {isHost && (
                      <div className="mt-2 grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            soundFx.playClick();
                            onUpdateConfig({
                              shadowRevealIntervalSec: 300,
                              shadowRevealDurationSec: 5,
                              hunterRevealIntervalSec: 600,
                              hunterRevealDurationSec: 10,
                            });
                          }}
                          className={`rounded-lg px-2 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                            !isFastReveal
                              ? 'bg-[#FF2A4B] text-white'
                              : 'bg-[#060A14] text-slate-300 hover:text-white'
                          }`}
                        >
                          Standard (5m / 10m)
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            soundFx.playClick();
                            onUpdateConfig({
                              shadowRevealIntervalSec: 30,
                              shadowRevealDurationSec: 5,
                              hunterRevealIntervalSec: 60,
                              hunterRevealDurationSec: 10,
                            });
                          }}
                          className={`rounded-lg px-2 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                            isFastReveal
                              ? 'bg-[#FF2A4B] text-white'
                              : 'bg-[#060A14] text-slate-300 hover:text-white'
                          }`}
                        >
                          Fast Test (30s / 60s)
                        </button>
                      </div>
                    )}
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-xs font-medium text-slate-300">
                      <span>Safe Play Boundary Radius</span>
                      <span className="font-mono-tabular text-slate-400">
                        {lobby.config.playZoneRadiusMeters}m
                      </span>
                    </div>
                    {isHost && (
                      <div className="mt-2 grid grid-cols-3 gap-2">
                        {[250, 400, 750].map((r) => (
                          <button
                            key={r}
                            type="button"
                            onClick={() => {
                              soundFx.playClick();
                              onUpdateConfig({playZoneRadiusMeters: r});
                            }}
                            className={`rounded-lg py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                              lobby.config.playZoneRadiusMeters === r
                                ? 'bg-[#00D2FF] text-[#060A14]'
                                : 'bg-[#060A14] text-slate-300 hover:text-white'
                            }`}
                          >
                            {r}m
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="space-y-3 border-t border-white/10 pt-4">
            {isHost ? (
              <button
                type="button"
                disabled={!canStart}
                onClick={() => {
                  soundFx.playClick();
                  onStartGame();
                }}
                className="flex min-h-[52px] w-full items-center justify-center gap-2.5 rounded-xl bg-[#FF2A4B] px-5 py-3.5 font-display text-base font-bold tracking-wider text-white shadow-[0_0_24px_rgba(255,42,75,0.3)] transition-colors hover:bg-[#E11D48] disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
              >
                <Play className="h-5 w-5" />
                <span>START MATCH AS SPECTATOR</span>
              </button>
            ) : (
              <div className="rounded-xl border border-[#00D2FF]/30 bg-[#00D2FF]/10 px-4 py-3.5 text-center text-sm font-medium text-[#7CEBFF]">
                Waiting for Host to Launch Match...
              </div>
            )}
            <p className="text-center text-[11px] text-slate-400">
              Every living operative gets 1 Emergency Meeting. Hunters are always hidden
              from Shadows.
            </p>
          </div>
        </aside>
      </main>
    </div>
  );
};
