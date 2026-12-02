import {Award, Crosshair, EyeOff, Home, RotateCcw, ShieldCheck} from 'lucide-react';
import React, {useEffect, useState} from 'react';
import {OperativeAvatar} from '../components/OperativeAvatar';
import {fetchTacticalBriefing} from '../services/briefingService';
import type {LobbySnapshot} from '../shared/types';
import {soundFx} from '../utils/sound';

interface MatchResultsScreenProps {
  lobby: LobbySnapshot;
  onReturnToLobby: () => void;
  onExitToMenu: () => void;
}

export const MatchResultsScreen: React.FC<MatchResultsScreenProps> = ({
  lobby,
  onReturnToLobby,
  onExitToMenu,
}) => {
  const [summaryText, setSummaryText] = useState<string | null>(null);
  const [summaryError, setSummaryError] = useState<string | null>(null);

  const isHost = lobby.isViewerHost;
  const huntersWon = lobby.winner === 'HUNTERS';
  const survivingShadows = lobby.players.filter(
    (p) => p.role === 'SHADOW' && p.status === 'ALIVE',
  ).length;
  const totalHunters = lobby.players.filter((p) => p.role === 'HUNTER').length;
  const totalShadows = lobby.players.filter((p) => p.role === 'SHADOW').length;

  useEffect(() => {
    soundFx.playMatchEnd(huntersWon);

    let cancelled = false;
    fetchTacticalBriefing({
      role: 'SUMMARY',
      mode: lobby.mode,
      username: isHost ? lobby.hostUsername : 'Command',
      playerCount: lobby.players.length,
      hunterCount: totalHunters,
      shadowCount: survivingShadows,
      winner: lobby.winner,
      winReason: lobby.winReason,
      captures: lobby.totalCaptures,
    })
      .then((res) => {
        if (!cancelled) setSummaryText(res.text);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setSummaryError(
            err instanceof Error ? err.message : 'Match debrief unavailable.',
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [
    huntersWon,
    isHost,
    lobby.hostUsername,
    lobby.mode,
    lobby.players.length,
    lobby.totalCaptures,
    lobby.winReason,
    lobby.winner,
    survivingShadows,
    totalHunters,
  ]);

  return (
    <div
      className={`min-h-screen px-4 py-8 sm:px-6 ${
        huntersWon
          ? 'bg-[radial-gradient(ellipse_at_top,#350B18_0%,#060A14_65%)]'
          : 'bg-[radial-gradient(ellipse_at_top,#082847_0%,#060A14_65%)]'
      }`}
    >
      <div className="mx-auto max-w-4xl">
        {/* Outcome Header */}
        <div className="rounded-2xl border border-white/10 bg-[#0C1322]/95 p-6 text-center shadow-2xl sm:p-8">
          <div
            className={`mx-auto flex h-14 w-14 items-center justify-center rounded-2xl ${
              huntersWon
                ? 'bg-[#FF2A4B]/20 text-[#FF2A4B]'
                : 'bg-[#00D2FF]/20 text-[#00D2FF]'
            }`}
          >
            {huntersWon ? (
              <Crosshair className="h-7 w-7" />
            ) : (
              <ShieldCheck className="h-7 w-7" />
            )}
          </div>

          <h1
            className={`font-display mt-4 text-3xl font-bold tracking-wider sm:text-5xl ${
              huntersWon ? 'text-[#FF2A4B]' : 'text-[#00D2FF]'
            }`}
          >
            {huntersWon ? 'HUNTERS VICTORY' : 'SHADOWS VICTORY'}
          </h1>

          <p className="mt-2 text-sm text-slate-300 sm:text-base">
            {lobby.winReason || 'Match concluded.'}
          </p>

          {/* Key Match Statistics */}
          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-white/5 bg-[#060A14] p-3.5">
              <div className="text-[11px] text-slate-400">Surviving Shadows</div>
              <div className="font-mono-tabular mt-1 text-2xl font-bold text-[#00D2FF]">
                {survivingShadows}
              </div>
            </div>

            <div className="rounded-xl border border-white/5 bg-[#060A14] p-3.5">
              <div className="text-[11px] text-slate-400">Eliminations</div>
              <div className="font-mono-tabular mt-1 text-2xl font-bold text-[#FF2A4B]">
                {lobby.totalCaptures}
              </div>
            </div>

            <div className="rounded-xl border border-white/5 bg-[#060A14] p-3.5">
              <div className="text-[11px] text-slate-400">Assigned Hunters</div>
              <div className="font-mono-tabular mt-1 text-2xl font-bold text-white">
                {totalHunters}
              </div>
            </div>

            <div className="rounded-xl border border-white/5 bg-[#060A14] p-3.5">
              <div className="text-[11px] text-slate-400">Assigned Shadows</div>
              <div className="font-mono-tabular mt-1 text-2xl font-bold text-white">
                {totalShadows}
              </div>
            </div>
          </div>

          {/* Gemini Post-Match Debrief */}
          <div className="mt-5 rounded-xl border border-white/10 bg-[#060A14]/80 px-4 py-3 text-left">
            <div className="text-[11px] font-semibold tracking-wider text-slate-400">
              Match Summary
            </div>
            {summaryText ? (
              <p className="mt-1 text-sm text-slate-200">{summaryText}</p>
            ) : summaryError ? (
              <p className="mt-1 text-xs text-amber-300">{summaryError}</p>
            ) : (
              <p className="mt-1 text-xs text-slate-400">Compiling debrief...</p>
            )}
          </div>
        </div>

        {/* Full Operative Role Reveal & Stats Table */}
        <div className="mt-6 rounded-2xl border border-white/10 bg-[#0C1322] p-5 sm:p-6">
          <div className="flex items-center justify-between">
            <h2 className="font-display flex items-center gap-2 text-lg font-bold text-white">
              <Award className="h-5 w-5 text-amber-300" />
              <span>Operative Breakdown</span>
            </h2>
            <span className="font-mono-tabular text-xs text-slate-400">
              Lobby {lobby.code} · Host: {lobby.hostUsername}
            </span>
          </div>

          <div className="mt-4 divide-y divide-white/5">
            {lobby.players.map((p) => {
              const isHunter = p.role === 'HUNTER';
              const isMe = !isHost && p.id === lobby.myPlayerId;
              return (
                <div
                  key={p.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3"
                >
                  <div className="flex items-center gap-3">
                    <OperativeAvatar
                      color={p.color}
                      visor={p.visor}
                      size={40}
                      eliminated={p.status === 'ELIMINATED'}
                      roleTint={isHunter ? 'HUNTER' : 'SHADOW'}
                    />
                    <div>
                      <div className="text-sm font-semibold text-white">
                        {p.username}
                        {isMe ? ' (You)' : ''}
                      </div>
                      <div className="flex items-center gap-2 text-xs text-slate-400">
                        <span
                          className={`inline-flex items-center gap-1 font-semibold ${
                            isHunter ? 'text-[#FF2A4B]' : 'text-[#00D2FF]'
                          }`}
                        >
                          {isHunter ? (
                            <Crosshair className="h-3 w-3" />
                          ) : (
                            <EyeOff className="h-3 w-3" />
                          )}
                          {p.role !== 'UNKNOWN' ? p.role : 'Waiting'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {p.pendingNextRound
                            ? 'Joined Late'
                            : p.status === 'ALIVE'
                              ? 'Survived'
                              : 'Eliminated'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="font-mono-tabular text-xs font-semibold text-slate-300">
                    {isHunter ? `${p.captures} captures` : p.status}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Actions */}
          <div className="mt-6 flex flex-col gap-3 border-t border-white/10 pt-5 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                onExitToMenu();
              }}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#060A14] px-5 py-2.5 text-sm font-semibold text-slate-200 hover:border-white/30 hover:text-white cursor-pointer"
            >
              <Home className="h-4 w-4" />
              <span>Main Menu</span>
            </button>

            {isHost ? (
              <button
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  onReturnToLobby();
                }}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#00D2FF] px-6 py-2.5 font-display text-sm font-bold tracking-wider text-[#060A14] hover:bg-[#38DCFF] cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" />
                <span>RETURN TO LOBBY</span>
              </button>
            ) : (
              <div className="flex items-center justify-center rounded-xl border border-[#00D2FF]/30 bg-[#00D2FF]/10 px-5 py-2.5 text-xs font-medium text-[#7CEBFF]">
                Waiting for host to return to lobby...
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
