import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  ShieldAlert,
} from 'lucide-react';
import React, {useEffect, useState} from 'react';
import {OperativeAvatar} from '../components/OperativeAvatar';
import {
  joinLobbyApi,
  type LobbySession,
  pollJoinRequestStatusApi,
  validateLobbyCodeApi,
} from '../services/lobbyService';
import type {LobbyPreviewResponse, PlayerProfile} from '../shared/types';
import {soundFx} from '../utils/sound';

interface EnterLobbyScreenProps {
  initialCode?: string;
  profile: PlayerProfile;
  onUpdateProfile: (profile: PlayerProfile) => void;
  onSessionReady: (session: LobbySession) => void;
  onBack: () => void;
}

interface PendingRequestState {
  code: string;
  requestId: string;
  requestToken: string;
}

export const EnterLobbyScreen: React.FC<EnterLobbyScreenProps> = ({
  initialCode = '',
  profile,
  onUpdateProfile,
  onSessionReady,
  onBack,
}) => {
  const [code, setCode] = useState(initialCode.toUpperCase().slice(0, 6));
  const [preview, setPreview] = useState<LobbyPreviewResponse | null>(null);
  const [validating, setValidating] = useState(false);
  const [joining, setJoining] = useState(false);
  const [pendingRequest, setPendingRequest] = useState<PendingRequestState | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const cleaned = code.trim().toUpperCase();
    setError(null);
    if (cleaned.length !== 6) {
      setPreview(null);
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
  }, [code]);

  useEffect(() => {
    if (!pendingRequest) return;
    let cancelled = false;

    const checkStatus = async () => {
      try {
        const res = await pollJoinRequestStatusApi(
          pendingRequest.code,
          pendingRequest.requestId,
          pendingRequest.requestToken,
        );
        if (cancelled) return;
        if (res.status === 'APPROVED' && res.playerId && res.token && res.lobby) {
          setPendingRequest(null);
          setJoining(false);
          onSessionReady({
            code: res.code ?? pendingRequest.code,
            playerId: res.playerId,
            token: res.token,
            lobby: res.lobby,
          });
        } else if (res.status === 'REJECTED') {
          setPendingRequest(null);
          setJoining(false);
          setError(res.message || 'The host declined your entry request.');
        }
      } catch (err: unknown) {
        if (!cancelled) {
          setPendingRequest(null);
          setJoining(false);
          setError(err instanceof Error ? err.message : 'Join request failed.');
        }
      }
    };

    const interval = window.setInterval(() => {
      void checkStatus();
    }, 1200);
    void checkStatus();

    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [pendingRequest, onSessionReady]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedCode = code.trim().toUpperCase();
    const cleanName = profile.username.trim();

    if (!/^[A-Z0-9]{6}$/.test(cleanedCode)) {
      setError('Enter a valid 6-character alphanumeric lobby code.');
      return;
    }
    if (cleanName.length < 2 || cleanName.length > 18) {
      setError('Callsign must be between 2 and 18 characters.');
      return;
    }

    setJoining(true);
    setError(null);
    try {
      soundFx.playClick();
      const response = await joinLobbyApi(cleanedCode, {
        ...profile,
        username: cleanName,
      });

      if (
        response.status === 'JOINED' &&
        response.playerId &&
        response.token &&
        response.lobby
      ) {
        onSessionReady({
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
        setPendingRequest({
          code: response.code,
          requestId: response.requestId,
          requestToken: response.requestToken,
        });
        return;
      }

      throw new Error('Unexpected response from lobby server.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to join lobby.');
      setJoining(false);
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center bg-[#060A14] px-4 py-8">
      <div className="w-full max-w-md">
        <button
          type="button"
          onClick={() => {
            soundFx.playClick();
            setPendingRequest(null);
            onBack();
          }}
          className="mb-6 inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-white/10 bg-[#0C1322] px-3.5 py-2 text-xs font-medium text-slate-300 transition-colors hover:border-white/25 hover:text-white cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          Back
        </button>

        <div className="rounded-2xl border border-white/10 bg-[#0C1322] p-6 shadow-2xl sm:p-8">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h1 className="font-display text-2xl font-bold tracking-wide text-white">
                ENTER LOBBY
              </h1>
              <p className="mt-1 text-sm text-slate-400">
                Enter a 6-character code to join an open or active lobby.
              </p>
            </div>
            <OperativeAvatar color={profile.color} visor={profile.visor} size={52} />
          </div>

          {pendingRequest ? (
            <div className="mt-6 space-y-4 rounded-xl border border-[#00D2FF]/40 bg-[#00D2FF]/10 p-5 text-center">
              <Clock className="mx-auto h-9 w-9 text-[#00D2FF]" />
              <div>
                <h2 className="font-display text-lg font-bold text-white">
                  AWAITING HOST APPROVAL
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-300">
                  Lobby <span className="font-mono-tabular font-bold">{pendingRequest.code}</span>{' '}
                  has an active round in progress. Waiting for the Host to admit{' '}
                  <strong className="text-white">{profile.username}</strong>.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  setPendingRequest(null);
                  setJoining(false);
                }}
                className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-white/15 bg-[#060A14] px-4 py-2 text-xs font-semibold text-slate-200 hover:border-white/30 cursor-pointer"
              >
                Cancel Request
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="mt-6 space-y-5">
              <div>
                <label
                  htmlFor="lobby-code-input"
                  className="block text-xs font-semibold tracking-wider text-slate-300"
                >
                  Lobby Code
                </label>
                <input
                  id="lobby-code-input"
                  type="text"
                  maxLength={6}
                  autoFocus
                  value={code}
                  onChange={(e) =>
                    setCode(e.target.value.replace(/[^a-zA-Z0-9]/g, '').toUpperCase())
                  }
                  placeholder="E.G. HX94K2"
                  className="font-mono-tabular mt-2 w-full rounded-xl border border-slate-700 bg-[#060A14] px-4 py-3.5 text-center text-2xl font-bold tracking-[0.35em] text-white placeholder:text-base placeholder:tracking-normal placeholder:text-slate-600 focus:border-[#00D2FF] focus:outline-none"
                />

                <div className="mt-2 min-h-[20px] text-xs">
                  {validating && (
                    <span className="text-slate-400">Verifying lobby code...</span>
                  )}
                  {!validating && preview && (
                    <span className="inline-flex flex-wrap items-center gap-1.5 text-emerald-400">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                      <span>
                        {preview.mode === 'VIRTUAL_WORLD' ? 'Virtual World' : 'Real World'} ·{' '}
                        {preview.playerCount}/{preview.maxPlayers} operatives ·{' '}
                        {preview.requiresHostApproval
                          ? 'In progress (Host approval required)'
                          : 'Open'}
                      </span>
                    </span>
                  )}
                </div>
              </div>

              <div>
                <label
                  htmlFor="join-username-input"
                  className="block text-xs font-semibold tracking-wider text-slate-300"
                >
                  Your Callsign
                </label>
                <input
                  id="join-username-input"
                  type="text"
                  maxLength={18}
                  value={profile.username}
                  onChange={(e) =>
                    onUpdateProfile({...profile, username: e.target.value})
                  }
                  placeholder="Enter unique username"
                  className="mt-2 w-full rounded-xl border border-slate-700 bg-[#060A14] px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:border-[#00D2FF] focus:outline-none"
                />
              </div>

              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-xl border border-[#FF2A4B]/40 bg-[#FF2A4B]/10 p-3 text-xs text-rose-200"
                >
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#FF2A4B]" />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={joining || code.length !== 6 || !preview}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#00D2FF] px-5 py-3 font-display text-sm font-bold tracking-wider text-[#060A14] transition-colors hover:bg-[#38DCFF] disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
              >
                <span>
                  {joining
                    ? 'REQUESTING ENTRY...'
                    : preview?.requiresHostApproval
                      ? 'REQUEST ENTRY TO ACTIVE MATCH'
                      : 'JOIN WAITING ROOM'}
                </span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
