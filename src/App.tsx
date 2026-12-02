import {Clock, LogOut} from 'lucide-react';
import React, {useEffect, useRef, useState} from 'react';
import {HowToPlayModal, SettingsModal} from './components/GameModals';
import {OfflineIndicator} from './components/PWAInstallButton';
import {ParticleField} from './components/ParticleField';
import {CreateLobbyModeScreen} from './screens/CreateLobbyModeScreen';
import {EliminatedScreen} from './screens/EliminatedScreen';
import {EnterLobbyScreen} from './screens/EnterLobbyScreen';
import {HostSpectatorScreen} from './screens/HostSpectatorScreen';
import {MatchResultsScreen} from './screens/MatchResultsScreen';
import {OpeningScreen} from './screens/OpeningScreen';
import {RealWorldGameplayScreen} from './screens/RealWorldGameplayScreen';
import {RoleRevealScreen} from './screens/RoleRevealScreen';
import {VirtualGameplayScreen} from './screens/VirtualGameplayScreen';
import {WaitingRoomScreen} from './screens/WaitingRoomScreen';
import {
  type LobbySession,
  LobbySocketClient,
  createLobbyApi,
  detachFromLobbyApi,
} from './services/lobbyService';
import type {
  GameMode,
  LobbyConfig,
  LobbySnapshot,
  PlayerProfile,
} from './shared/types';
import {soundFx} from './utils/sound';

type AppScreen = 'OPENING' | 'CREATE_LOBBY_MODE' | 'ENTER_LOBBY' | 'LOBBY_ACTIVE';

interface SessionCredentials {
  code: string;
  playerId: string;
  token: string;
}

function generateDefaultCallsign(): string {
  const num = 100 + Math.floor(Math.random() * 899);
  return `Operative-${num}`;
}

export default function App() {
  const [screen, setScreen] = useState<AppScreen>('OPENING');
  const [profile, setProfile] = useState<PlayerProfile>(() => ({
    username: generateDefaultCallsign(),
    color: 'cobalt',
    visor: 'tactical',
  }));
  const [inviteCode, setInviteCode] = useState<string>('');
  const [lobby, setLobby] = useState<LobbySnapshot | null>(null);
  const [wsConnected, setWsConnected] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showHowToPlay, setShowHowToPlay] = useState(false);
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);

  const socketRef = useRef<LobbySocketClient | null>(null);
  const sessionCredsRef = useRef<SessionCredentials | null>(null);
  const prevPlayerCountRef = useRef<number>(0);

  // Listen for Google Maps Platform quota exhaustion events
  useEffect(() => {
    const handleQuotaExceeded = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuotaExceeded);
    return () => {
      window.removeEventListener('gmp-quota-exceeded', handleQuotaExceeded);
    };
  }, []);

  // Support share-invite URLs like /?code=HX94K2
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const codeParam = params.get('code');
    if (codeParam && /^[a-zA-Z0-9]{6}$/.test(codeParam.trim())) {
      setInviteCode(codeParam.trim().toUpperCase());
      setScreen('ENTER_LOBBY');
    }
  }, []);

  useEffect(() => {
    return () => {
      socketRef.current?.disconnect();
    };
  }, []);

  const connectLobbySocket = (code: string, playerId: string, token: string) => {
    socketRef.current?.disconnect();
    sessionCredsRef.current = {code, playerId, token};

    const client = new LobbySocketClient(code, playerId, token, {
      onState: (nextLobby) => {
        if (
          prevPlayerCountRef.current > 0 &&
          nextLobby.players.length > prevPlayerCountRef.current
        ) {
          soundFx.playJoin();
        }
        prevPlayerCountRef.current = nextLobby.players.length;
        setLobby(nextLobby);
      },
      onClosed: (reason) => {
        sessionCredsRef.current = null;
        setLobby(null);
        setScreen('OPENING');
        setBannerError(reason);
        socketRef.current?.disconnect();
        socketRef.current = null;
      },
      onKicked: (reason) => {
        sessionCredsRef.current = null;
        setLobby(null);
        setScreen('OPENING');
        setBannerError(reason);
        socketRef.current?.disconnect();
        socketRef.current = null;
      },
      onError: (message) => {
        setBannerError(message);
      },
      onConnectionChange: (connected) => {
        setWsConnected(connected);
      },
    });

    socketRef.current = client;
    client.connect();
  };

  const detachCurrentLobbyIfAny = () => {
    socketRef.current?.clearRealLocation();
    socketRef.current?.disconnect();
    socketRef.current = null;
    const creds = sessionCredsRef.current;
    sessionCredsRef.current = null;
    if (creds) {
      void detachFromLobbyApi(creds.code, creds.playerId, creds.token);
    }
  };

  const handleActivateSession = (session: LobbySession) => {
    // If transitioning out of an eliminated lobby, cleanly detach first
    if (sessionCredsRef.current && sessionCredsRef.current.code !== session.code) {
      detachCurrentLobbyIfAny();
    }
    prevPlayerCountRef.current = session.lobby.players.length;
    setLobby(session.lobby);
    setScreen('LOBBY_ACTIVE');
    setBannerError(null);
    connectLobbySocket(session.code, session.playerId, session.token);
  };

  const handleOpenCreateMode = async () => {
    const cleanName = profile.username.trim();
    if (cleanName.length < 2 || cleanName.length > 18) {
      setBannerError(
        'Callsign must be between 2 and 18 characters before creating a lobby.',
      );
      return;
    }
    setBannerError(null);
    setScreen('CREATE_LOBBY_MODE');
  };

  const handleCreateLobbyWithMode = async (
    mode: GameMode,
    config: Partial<LobbyConfig>,
  ) => {
    const cleanName = profile.username.trim();
    if (cleanName.length < 2 || cleanName.length > 18) {
      setBannerError('Callsign must be between 2 and 18 characters.');
      return;
    }

    setIsCreating(true);
    setBannerError(null);
    try {
      const session = await createLobbyApi(
        {...profile, username: cleanName},
        mode,
        config,
      );
      handleActivateSession(session);
    } catch (err: unknown) {
      setBannerError(err instanceof Error ? err.message : 'Unable to create lobby.');
    } finally {
      setIsCreating(false);
    }
  };

  const handleLeaveLobby = () => {
    detachCurrentLobbyIfAny();
    setLobby(null);
    setScreen('OPENING');
    setBannerError(null);
  };

  const handleCloseLobby = () => {
    socketRef.current?.closeLobby();
    socketRef.current?.disconnect();
    socketRef.current = null;
    sessionCredsRef.current = null;
    setLobby(null);
    setScreen('OPENING');
    setBannerError(null);
  };

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    soundFx.setMuted(next);
  };

  const particleAccent =
    lobby?.phase === 'PLAYING' ||
    lobby?.phase === 'ROLE_REVEAL' ||
    lobby?.phase === 'CONFLICT_WARNING' ||
    lobby?.phase === 'MEETING' ||
    lobby?.phase === 'MEETING_RESULT'
      ? lobby.myRole === 'HUNTER'
        ? 'hunter'
        : 'shadow'
      : 'dual';

  const renderScreen = () => {
    if (screen === 'CREATE_LOBBY_MODE') {
      return (
        <CreateLobbyModeScreen
          isCreating={isCreating}
          errorMessage={bannerError}
          onCreateLobby={handleCreateLobbyWithMode}
          onBack={() => {
            setBannerError(null);
            setScreen('OPENING');
          }}
        />
      );
    }

    if (screen === 'ENTER_LOBBY') {
      return (
        <EnterLobbyScreen
          initialCode={inviteCode}
          profile={profile}
          onUpdateProfile={setProfile}
          onSessionReady={handleActivateSession}
          onBack={() => {
            setBannerError(null);
            setScreen('OPENING');
          }}
        />
      );
    }

    if (screen === 'LOBBY_ACTIVE' && lobby) {
      if (lobby.phase === 'WAITING') {
        return (
          <WaitingRoomScreen
            lobby={lobby}
            wsConnected={wsConnected}
            errorMessage={bannerError}
            onAddSimulatedBot={() => socketRef.current?.addSimulatedBot()}
            onKickPlayer={(targetId) => socketRef.current?.kickPlayer(targetId)}
            onCloseLobby={handleCloseLobby}
            onLeaveLobby={handleLeaveLobby}
            onUpdateConfig={(cfg) => socketRef.current?.updateLobbyConfig(cfg)}
            onStartGame={() => {
              setBannerError(null);
              socketRef.current?.startGame();
            }}
          />
        );
      }

      if (lobby.phase === 'ENDED') {
        return (
          <MatchResultsScreen
            lobby={lobby}
            onReturnToLobby={() => {
              setBannerError(null);
              socketRef.current?.returnToLobby();
            }}
            onExitToMenu={handleLeaveLobby}
          />
        );
      }

      // Non-Playing Host Administrator always enters Spectator Mode during active matches
      if (lobby.isViewerHost) {
        return (
          <HostSpectatorScreen
            lobby={lobby}
            errorMessage={bannerError}
            onResolveJoinRequest={(reqId, approve) =>
              socketRef.current?.resolveJoinRequest(reqId, approve)
            }
            onKickPlayer={(targetId) => socketRef.current?.kickPlayer(targetId)}
            onEndMatchEarly={() => socketRef.current?.endMatchEarly()}
            onCloseLobby={handleCloseLobby}
          />
        );
      }

      // Mid-match joiner admitted while a meeting/conflict/reveal is concluding waits cleanly
      const me = lobby.players.find((p) => p.id === lobby.myPlayerId);
      if (me?.pendingNextRound) {
        return (
          <div className="flex min-h-screen flex-col items-center justify-center bg-[#060A14] px-4 py-8 text-center">
            <div className="w-full max-w-md rounded-2xl border border-[#00D2FF]/35 bg-[#0C1322] p-6 shadow-2xl">
              <Clock className="mx-auto h-10 w-10 text-[#00D2FF]" />
              <h1 className="font-display mt-4 text-2xl font-bold text-white">
                ADMITTED TO LOBBY {lobby.code}
              </h1>
              <p className="mt-2 text-sm text-slate-300">
                The host approved your entry! A meeting or round transition is finishing
                up — you will deploy automatically when the next round starts.
              </p>
              <button
                type="button"
                onClick={handleLeaveLobby}
                className="mt-6 inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-white/15 bg-[#060A14] px-5 py-2.5 text-xs font-semibold text-slate-200 hover:border-white/30 cursor-pointer"
              >
                <LogOut className="h-4 w-4" />
                <span>Leave Lobby</span>
              </button>
            </div>
          </div>
        );
      }

      // Strictly ZERO Ghost Mode: Eliminated players exit active gameplay immediately
      if (lobby.myStatus === 'ELIMINATED') {
        return (
          <EliminatedScreen
            lobby={lobby}
            profile={profile}
            onReturnToMainMenu={handleLeaveLobby}
            onCreateNewLobby={() => {
              detachCurrentLobbyIfAny();
              setLobby(null);
              setBannerError(null);
              setScreen('CREATE_LOBBY_MODE');
            }}
            onSwitchSession={handleActivateSession}
          />
        );
      }

      if (lobby.phase === 'ROLE_REVEAL' && lobby.myRole) {
        return <RoleRevealScreen lobby={lobby} role={lobby.myRole} />;
      }

      if (
        (lobby.phase === 'PLAYING' ||
          lobby.phase === 'CONFLICT_WARNING' ||
          lobby.phase === 'MEETING' ||
          lobby.phase === 'MEETING_RESULT') &&
        lobby.myRole
      ) {
        if (lobby.mode === 'VIRTUAL_WORLD') {
          return (
            <VirtualGameplayScreen
              lobby={lobby}
              role={lobby.myRole}
              onMoveInput={(dx, dy) => socketRef.current?.sendMoveInput(dx, dy)}
              onEliminateTarget={(targetId) => {
                setBannerError(null);
                socketRef.current?.eliminateVirtualTarget(targetId);
              }}
              onCallMeeting={() => {
                setBannerError(null);
                socketRef.current?.callMeeting();
              }}
              onSendMeetingChat={(text) => socketRef.current?.sendMeetingChat(text)}
              onCastVote={(targetId) => socketRef.current?.castVote(targetId)}
            />
          );
        }

        return (
          <RealWorldGameplayScreen
            lobby={lobby}
            role={lobby.myRole}
            errorMessage={bannerError}
            onUpdateLocation={(lat, lng) =>
              socketRef.current?.updateRealLocation(lat, lng)
            }
            onClearLocation={() => socketRef.current?.clearRealLocation()}
            onVerifyQrCapture={(qrToken) => {
              setBannerError(null);
              socketRef.current?.verifyRealQrCapture(qrToken);
            }}
            onCallMeeting={() => {
              setBannerError(null);
              socketRef.current?.callMeeting();
            }}
            onSendMeetingChat={(text) => socketRef.current?.sendMeetingChat(text)}
            onCastVote={(targetId) => socketRef.current?.castVote(targetId)}
            onExitMatch={handleLeaveLobby}
          />
        );
      }
    }

    return (
      <OpeningScreen
        profile={profile}
        onUpdateProfile={setProfile}
        onOpenEnterLobby={() => {
          setBannerError(null);
          setScreen('ENTER_LOBBY');
        }}
        onCreateLobby={handleOpenCreateMode}
        onOpenSettings={() => setShowSettings(true)}
        onOpenHowToPlay={() => setShowHowToPlay(true)}
        isCreating={isCreating}
        errorMessage={bannerError}
        muted={muted}
        onToggleMute={handleToggleMute}
      />
    );
  };

  return (
    <div className="relative min-h-screen bg-[#060A14] text-slate-100">
      {gmpQuotaExceeded && (
        <div className="sticky top-0 z-50 border-b border-amber-200 bg-amber-50 px-4 py-2.5 text-center text-xs text-amber-900 shadow-sm md:text-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-amber-950 underline hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      <ParticleField accent={particleAccent} />

      <div className="relative z-10">{renderScreen()}</div>

      <SettingsModal
        open={showSettings}
        muted={muted}
        onToggleMute={handleToggleMute}
        onClose={() => setShowSettings(false)}
      />

      <HowToPlayModal
        open={showHowToPlay}
        onClose={() => setShowHowToPlay(false)}
      />

      <OfflineIndicator />
    </div>
  );
}
