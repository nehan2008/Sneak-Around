import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Home,
  PlusCircle,
  ShieldAlert,
  Skull,
} from 'lucide-react';
import React, {useEffect, useState} from 'react';
import {
  joinLobbyApi,
  type LobbySession,
  pollJoinRequestStatusApi,
  validateLobbyCodeApi,
} from '../services/lobbyService';
import type {
  LobbyPreviewResponse,
  LobbySnapshot,
  PlayerProfile,
} from '../shared/types';
import {soundFx} from '../utils/sound';

interface EliminatedScreenProps {
  lobby: LobbySnapshot;
  profile: PlayerProfile;
  onReturnToMainMenu: () => void;
  onCreateNewLobby: () => void;
  onSwitchSession: (session: LobbySession) => void;
}

interface PendingJoinState {
  code: string;
  requestId: string;
  requestToken: string;
}

export const EliminatedScreen: React.FC<EliminatedScreenProps> = ({
  lobby,
  profile,
  onReturnToMainMenu,
  onCreateNewLobby,
  onSwitchSession,
}) => {
  const [targetCode, setTargetCode] = useState('');
  const [preview, setPreview] = useState<LobbyPreviewResponse | null>(null);
  const [validating, setValidating] = useState(false);
  const [joining, setJoining] = useState(false);
  const [pending, setPending] = useState<PendingJoinState | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const cleaned = targetCode.trim().toUpperCase();
    setError(null);
    if (cleaned.length !== 6) {
      setPreview(null);
      return;
    }
    if (cleaned === lobby.code) {
      setPreview(null);
      setError('You are already eliminated from this lobby.');
      return;
    }

    let cancelled = false;
    setValidating(true);
    validateLobbyCodeApi(cleaned)
      .then((res) => {
        if (!cancelled) {
          setPreview(res);
          setValidating(false);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setPreview(null);
          setValidating(false);
          setError(err instanceof Error ? err.message : 'Lobby not found.');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [targetCode, lobby.code]);

  useEffect(() => {
    if (!pending) return;
    let cancelled = false;

    const check = async () => {
      try {
        const res = await pollJoinRequestStatusApi(
          pending.code,
          pending.requestId,
          pending.requestToken,
        );
        if (cancelled) return;
        if (res.status === 'APPROVED' && res.playerId && res.token && res.lobby) {
          setPending(null);
          setJoining(false);
          onSwitchSession({
            code: res.code ?? pending.code,
            playerId: res.playerId,
            token: res.token,
            lobby: res.lobby,
          });
        } else if (res.status === 'REJECTED') {
          setPending(null);
          setJoining(false);
          setError(res.message || 'The host declined your join request.');
        }
      } catch (err: unknown) {
        if (!cancelled) {
          setPending(null);
          setJoining(false);
          setError(err instanceof Error ? err.message : 'Join check failed.');
        }
      }
    };

    const id = window.setInterval(() => {
      void check();
    }, 1200);
    void check();

    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [pending, onSwitchSession]);

  const handleJoinAnother = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = targetCode.trim().toUpperCase();
    if (!/^[A-Z0-9]{6}$/.test(cleaned) || cleaned === lobby.code) {
      setError('Enter a valid 6-character code for a different lobby.');
      return;
    }

    setJoining(true);
    setError(null);
    try {
      soundFx.playClick();
      const response = await joinLobbyApi(cleaned, profile);
      if (
        response.status === 'JOINED' &&
        response.playerId &&
        response.token &&
        response.lobby
      ) {
        onSwitchSession({
          code: response.code,
          playerId: response.playerId,
          token: response.token,
          lobby: response.lobby,
        });
        return;
      }
      if (
        response.status === 'PENDING_APPROVAL' &&
        response.requestId &&
        response.requestToken
      ) {
        setPending({
          code: response.code,
          requestId: response.requestId,
          requestToken: response.requestToken,
        });
        return;
      }
      throw new Error('Unexpected response from target lobby.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to join target lobby.');
      setJoining(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[radial-gradient(ellipse_at_top,#2D0914_0%,#060A14_65%)] px-4 py-8">
      <div className="w-full max-w-lg rounded-2xl border border-[#FF2A4B]/35 bg-[#0C1322]/95 p-6 shadow-2xl sm:p-8">
        <div className="text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#FF2A4B]/20 text-[#FF2A4B]">
            <Skull className="h-7 w-7" />
          </div>
          <h1 className="font-display mt-4 text-3xl font-bold tracking-wider text-[#FF2A4B]">
            YOU WERE ELIMINATED
          </h1>
          <p className="mt-2 text-sm text-slate-200">
            {lobby.myEliminationReason || 'Removed from active match play.'}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Spectating is restricted to the Host to prevent information leaks. Choose
            your next deployment below.
          </p>
        </div>

        {/* Join Another Lobby Directly */}
        <div className="mt-6 rounded-xl border border-white/10 bg-[#060A14] p-4">
          <h2 className="font-display text-sm font-bold tracking-wider text-white">
            JOIN ANOTHER LOBBY
          </h2>

          {pending ? (
            <div className="mt-3 space-y-3 rounded-lg border border-[#00D2FF]/40 bg-[#00D2FF]/10 p-4 text-center">
              <Clock className="mx-auto h-7 w-7 text-[#00D2FF]" />
              <p className="text-xs text-slate-200">
                Waiting for Host of lobby{' '}
                <strong className="font-mono-tabular text-white">{pending.code}</strong> to
                approve your entry...
              </p>
              <button
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  setPending(null);
                  setJoining(false);
                }}
                className="rounded-lg border border-white/15 bg-[#060A14] px-3 py-1.5 text-xs font-semibold text-slate-300 hover:text-white cursor-pointer"
              >
                Cancel Request
              </button>
            </div>
          ) : (
            <form onSubmit={handleJoinAnother} className="mt-3 space-y-3">
              <div className="flex gap-2">
                <input
                  type="text"
                  maxLength={6}
                  value={targetCode}
                  onChange={(e) =>
                    setTargetCode(
                      e.target.value.replace(/[^a-zA-Z0-9]/g, '').toUpperCase(),
                    )
                  }
                  placeholder="6-CHAR CODE"
                  className="font-mono-tabular flex-1 rounded-lg border border-slate-700 bg-[#0C1322] px-3 py-2.5 text-center text-base font-bold tracking-[0.25em] text-white placeholder:text-xs placeholder:tracking-normal placeholder:text-slate-500 focus:border-[#00D2FF] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={joining || targetCode.length !== 6 || !preview}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-[#00D2FF] px-4 py-2 font-display text-xs font-bold tracking-wider text-[#060A14] hover:bg-[#38DCFF] disabled:opacity-45 cursor-pointer"
                >
                  <span>{joining ? 'SENDING...' : 'ENTER'}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>

              {validating && (
                <p className="text-[11px] text-slate-400">Checking target lobby...</p>
              )}
              {!validating && preview && (
                <p className="inline-flex items-center gap-1.5 text-[11px] text-emerald-400">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>
                    {preview.mode === 'VIRTUAL_WORLD' ? 'Virtual World' : 'Real World'} ·{' '}
                    {preview.playerCount}/{preview.maxPlayers} ·{' '}
                    {preview.requiresHostApproval
                      ? 'Active match (Host approval required)'
                      : 'Waiting room open'}
                  </span>
                </p>
              )}
              {error && (
                <p className="flex items-center gap-1.5 text-[11px] text-rose-300">
                  <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-[#FF2A4B]" />
                  <span>{error}</span>
                </p>
              )}
            </form>
          )}
        </div>

        {/* Navigation Actions */}
        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => {
              soundFx.playClick();
              onCreateNewLobby();
            }}
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-[#FF2A4B]/45 bg-[#FF2A4B]/10 px-4 py-3 font-display text-xs font-bold tracking-wider text-white hover:bg-[#FF2A4B]/20 cursor-pointer"
          >
            <PlusCircle className="h-4 w-4 text-[#FF2A4B]" />
            <span>CREATE NEW LOBBY</span>
          </button>

          <button
            type="button"
            onClick={() => {
              soundFx.playClick();
              onReturnToMainMenu();
            }}
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#060A14] px-4 py-3 font-display text-xs font-bold tracking-wider text-slate-200 hover:border-white/30 hover:text-white cursor-pointer"
          >
            <Home className="h-4 w-4" />
            <span>MAIN MENU</span>
          </button>
        </div>
      </div>
    </div>
  );
};
