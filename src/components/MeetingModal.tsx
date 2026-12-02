import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Crown,
  MessageSquare,
  Send,
  ShieldAlert,
  Swords,
  Users,
} from 'lucide-react';
import React, {useEffect, useRef, useState} from 'react';
import type {LobbySnapshot} from '../shared/types';
import {soundFx} from '../utils/sound';
import {OperativeAvatar} from './OperativeAvatar';

interface MeetingModalProps {
  lobby: LobbySnapshot;
  onSendChat: (text: string) => void;
  onCastVote: (targetId: string) => void;
}

export const MeetingModal: React.FC<MeetingModalProps> = ({
  lobby,
  onSendChat,
  onCastVote,
}) => {
  const [chatInput, setChatInput] = useState('');
  const [secondsLeft, setSecondsLeft] = useState(0);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const meeting = lobby.meeting;
  const isHost = lobby.isViewerHost;
  const me = lobby.players.find((p) => p.id === lobby.myPlayerId);
  const isActiveParticipant =
    !isHost && Boolean(me) && me?.status === 'ALIVE' && !me?.pendingNextRound;
  const isVotingOpen =
    lobby.phase === 'MEETING' && meeting?.subPhase === 'VOTING';
  const canVote = isActiveParticipant && isVotingOpen && !meeting?.myVote;

  useEffect(() => {
    if (!meeting) return;
    const updateTimer = () => {
      const targetTs =
        meeting.subPhase === 'DISCUSSION' ? meeting.discussionEndsAt : meeting.endsAt;
      const rem = Math.max(0, Math.ceil((targetTs - Date.now()) / 1000));
      setSecondsLeft(rem);
    };
    updateTimer();
    const id = window.setInterval(updateTimer, 250);
    return () => window.clearInterval(id);
  }, [meeting]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({behavior: 'smooth'});
  }, [meeting?.messages.length]);

  if (!meeting) return null;

  const votedSet = new Set(meeting.votedPlayerIds);
  const activePlayers = lobby.players.filter((p) => !p.pendingNextRound);

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = chatInput.trim();
    if (!trimmed || !isActiveParticipant) return;
    onSendChat(trimmed);
    setChatInput('');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 backdrop-blur-sm sm:p-5">
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[#00D2FF]/40 bg-[#0C1322] shadow-2xl">
        {/* Header */}
        <div
          className={`flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-4 py-3.5 sm:px-5 ${
            meeting.isAutomaticConflict ? 'bg-[#210A12]' : 'bg-[#060A14]'
          }`}
        >
          <div className="flex items-center gap-3">
            <div
              className={`flex h-9 w-9 items-center justify-center rounded-lg ${
                meeting.isAutomaticConflict
                  ? 'bg-[#FF2A4B]/20 text-[#FF2A4B]'
                  : 'bg-[#00D2FF]/15 text-[#00D2FF]'
              }`}
            >
              {meeting.isAutomaticConflict ? (
                <Swords className="h-5 w-5" />
              ) : (
                <Users className="h-5 w-5" />
              )}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-base font-bold tracking-wider text-white sm:text-lg">
                  {meeting.isAutomaticConflict
                    ? 'HUNTER CONFLICT MEETING'
                    : 'EMERGENCY MEETING'}
                </h2>
                {lobby.config.noSecondChance && (
                  <span className="inline-flex items-center gap-1 rounded bg-[#FF2A4B]/20 px-2 py-0.5 text-[10px] font-bold text-[#FF8095]">
                    <AlertTriangle className="h-3 w-3" />
                    NO SECOND CHANCE
                  </span>
                )}
                {isHost && (
                  <span className="inline-flex items-center gap-1 rounded bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                    <Crown className="h-3 w-3" />
                    HOST OBSERVER
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400">
                {meeting.isAutomaticConflict
                  ? 'Triggered automatically by Hunter-on-Hunter elimination'
                  : `Called by ${meeting.initiatorName}`}{' '}
                · {meeting.votedPlayerIds.length}/{meeting.eligibleVoterCount} votes cast
              </p>
            </div>
          </div>

          {lobby.phase === 'MEETING' && (
            <div className="flex items-center gap-2">
              <span
                className={`rounded-md px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider ${
                  meeting.subPhase === 'DISCUSSION'
                    ? 'bg-amber-500/15 text-amber-300'
                    : 'bg-[#00D2FF]/15 text-[#00D2FF]'
                }`}
              >
                {meeting.subPhase === 'DISCUSSION' ? 'Discussion' : 'Voting Open'}
              </span>
              <div className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#0C1322] px-3 py-1.5">
                <Clock className="h-4 w-4 text-[#00D2FF]" />
                <span className="font-mono-tabular text-base font-bold text-white">
                  {secondsLeft}s
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Result Banner during MEETING_RESULT */}
        {lobby.phase === 'MEETING_RESULT' ? (
          <div className="flex flex-1 flex-col items-center justify-center overflow-y-auto p-6 text-center sm:p-8">
            <div
              className={`flex h-16 w-16 items-center justify-center rounded-2xl ${
                meeting.eliminatedPlayerIds.length > 0
                  ? 'bg-[#FF2A4B]/20 text-[#FF2A4B]'
                  : 'bg-[#00D2FF]/20 text-[#00D2FF]'
              }`}
            >
              <ShieldAlert className="h-8 w-8" />
            </div>
            <h3 className="font-display mt-4 text-2xl font-bold text-white">
              MEETING VERDICT
            </h3>
            <p className="mt-2 max-w-lg text-sm text-slate-200 sm:text-base">
              {meeting.resultSummary}
            </p>

            {meeting.noSecondChanceTriggered && (
              <div className="mt-4 inline-flex items-center gap-2 rounded-xl border border-[#FF2A4B]/50 bg-[#FF2A4B]/15 px-4 py-2 text-xs font-bold text-[#FF8095]">
                <AlertTriangle className="h-4 w-4" />
                <span>
                  NO SECOND CHANCE PENALTY TRIGGERED — BOTH ACCUSED SHADOW & CALLER
                  ELIMINATED
                </span>
              </div>
            )}

            {meeting.voteTally && (
              <div className="mt-5 w-full max-w-md rounded-xl border border-white/10 bg-[#060A14] p-4 text-left">
                <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Anonymous Ballot Tally
                </div>
                <div className="space-y-1.5 text-xs">
                  {Object.entries(meeting.voteTally).map(([targetKey, count]) => {
                    const targetName =
                      targetKey === 'SKIP'
                        ? 'Skip Vote'
                        : lobby.players.find((p) => p.id === targetKey)?.username ??
                          'Operative';
                    return (
                      <div
                        key={targetKey}
                        className="flex items-center justify-between rounded-lg bg-[#0C1322] px-3 py-1.5"
                      >
                        <span className="font-medium text-slate-200">{targetName}</span>
                        <span className="font-mono-tabular font-bold text-[#00D2FF]">
                          {count} {count === 1 ? 'vote' : 'votes'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <p className="mt-4 text-xs text-slate-400">Resuming match shortly...</p>
          </div>
        ) : (
          <div className="grid flex-1 grid-cols-1 overflow-hidden lg:grid-cols-12">
            {/* Voting Grid (Left 7 cols) */}
            <div className="flex flex-col justify-between overflow-y-auto border-b border-white/10 p-4 lg:col-span-7 lg:border-b-0 lg:border-r">
              <div>
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
                  <span>
                    {isHost
                      ? 'Spectating meeting anonymously (Host cannot chat or vote).'
                      : me?.pendingNextRound
                        ? 'Waiting for next round (cannot vote in current meeting).'
                        : meeting.subPhase === 'DISCUSSION'
                          ? `Discussion phase — voting opens in ${secondsLeft}s.`
                          : meeting.myVote
                            ? 'Secret ballot locked. Waiting for remaining operatives...'
                            : 'Select a suspect (requires >50% majority of votes cast) or skip.'}
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {activePlayers.map((p) => {
                    const isDead = p.status === 'ELIMINATED';
                    const isSelf = !isHost && p.id === lobby.myPlayerId;
                    const isMyChoice = meeting.myVote === p.id;
                    const hasSubmittedBallot = votedSet.has(p.id);
                    const isInitiator = p.id === meeting.initiatorId;
                    return (
                      <div
                        key={p.id}
                        className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 ${
                          isMyChoice
                            ? 'border-[#00D2FF] bg-[#00D2FF]/15'
                            : isDead
                              ? 'border-white/5 bg-[#060A14]/45 opacity-55'
                              : 'border-white/10 bg-[#060A14]/90'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <OperativeAvatar
                            color={p.color}
                            visor={p.visor}
                            size={34}
                            eliminated={isDead}
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 truncate text-sm font-semibold text-white">
                              <span className="truncate">
                                {p.username}
                                {isSelf ? ' (You)' : ''}
                              </span>
                              {isInitiator && !meeting.isAutomaticConflict && (
                                <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-bold text-amber-300">
                                  CALLER
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-2 text-[11px] text-slate-400">
                              <span>
                                {isDead
                                  ? 'Eliminated'
                                  : hasSubmittedBallot
                                    ? 'Ballot cast'
                                    : 'Active'}
                              </span>
                              {isHost && p.role !== 'UNKNOWN' && (
                                <span
                                  className={
                                    p.role === 'HUNTER'
                                      ? 'font-semibold text-[#FF8095]'
                                      : 'font-semibold text-[#7CEBFF]'
                                  }
                                >
                                  · {p.role}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        {canVote && !isDead && (
                          <button
                            type="button"
                            onClick={() => {
                              soundFx.playClick();
                              onCastVote(p.id);
                            }}
                            className="min-h-[36px] shrink-0 rounded-lg bg-[#FF2A4B] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#E11D48] cursor-pointer"
                          >
                            Vote
                          </button>
                        )}
                        {isMyChoice && (
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#00D2FF]" />
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {isActiveParticipant && isVotingOpen && (
                <div className="mt-4 flex justify-end border-t border-white/10 pt-3">
                  <button
                    type="button"
                    disabled={Boolean(meeting.myVote)}
                    onClick={() => {
                      soundFx.playClick();
                      onCastVote('SKIP');
                    }}
                    className={`min-h-[44px] rounded-xl px-5 py-2 text-xs font-bold tracking-wider transition-colors cursor-pointer ${
                      meeting.myVote === 'SKIP'
                        ? 'bg-[#00D2FF] text-[#060A14]'
                        : 'border border-white/15 bg-[#060A14] text-slate-200 hover:border-white/30 disabled:opacity-45'
                    }`}
                  >
                    {meeting.myVote === 'SKIP' ? 'VOTED SKIP' : 'SKIP VOTE'}
                  </button>
                </div>
              )}
            </div>

            {/* Discussion Chat (Right 5 cols) */}
            <div className="flex h-[250px] flex-col bg-[#080E1B] lg:col-span-5 lg:h-auto lg:min-h-[360px]">
              <div className="flex items-center justify-between gap-2 border-b border-white/10 px-4 py-2.5 text-xs font-semibold text-slate-300">
                <span className="inline-flex items-center gap-2">
                  <MessageSquare className="h-3.5 w-3.5 text-[#00D2FF]" />
                  <span>Emergency Comms</span>
                </span>
                <span className="text-[10px] text-slate-500">All living players</span>
              </div>

              <div className="flex-1 space-y-2 overflow-y-auto p-3 text-xs">
                {meeting.messages.map((m) => (
                  <div
                    key={m.id}
                    className={`rounded-lg px-3 py-2 ${
                      m.senderId === 'SYSTEM'
                        ? 'border border-[#00D2FF]/25 bg-[#00D2FF]/10 text-[#9CEFFF]'
                        : 'bg-[#0C1322] text-slate-200'
                    }`}
                  >
                    <div className="text-[10px] font-semibold text-slate-400">
                      {m.senderName}
                    </div>
                    <div className="mt-0.5 break-words">{m.text}</div>
                  </div>
                ))}
                <div ref={chatEndRef} />
              </div>

              <form
                onSubmit={handleChatSubmit}
                className="flex items-center gap-2 border-t border-white/10 p-3"
              >
                <input
                  type="text"
                  maxLength={180}
                  disabled={!isActiveParticipant}
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder={
                    isActiveParticipant
                      ? 'Share suspicion or alibi...'
                      : isHost
                        ? 'Host spectator cannot chat'
                        : 'Read-only comms'
                  }
                  className="flex-1 rounded-lg border border-slate-700 bg-[#060A14] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-[#00D2FF] focus:outline-none disabled:opacity-50"
                />
                <button
                  type="submit"
                  disabled={!isActiveParticipant || !chatInput.trim()}
                  aria-label="Send message"
                  className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#00D2FF] text-[#060A14] hover:bg-[#38DCFF] disabled:opacity-40 cursor-pointer"
                >
                  <Send className="h-4 w-4" />
                </button>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
