import {
  AlertTriangle,
  Bell,
  Camera,
  Check,
  Clock,
  Copy,
  Crosshair,
  EyeOff,
  LogOut,
  MapPin,
  Megaphone,
  QrCode,
  Radar,
  Radio,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Swords,
  Users,
} from 'lucide-react';
import QRCode from 'qrcode';
import React, {useEffect, useRef, useState} from 'react';
import {MeetingModal} from '../components/MeetingModal';
import {OperativeAvatar} from '../components/OperativeAvatar';
import {TacticalMap} from '../components/TacticalMap';
import type {LobbySnapshot, Role} from '../shared/types';
import {soundFx} from '../utils/sound';

interface RealWorldGameplayScreenProps {
  lobby: LobbySnapshot;
  role: Role;
  errorMessage: string | null;
  onUpdateLocation: (lat: number, lng: number) => void;
  onClearLocation: () => void;
  onVerifyQrCapture: (qrToken: string) => void;
  onCallMeeting: () => void;
  onSendMeetingChat: (text: string) => void;
  onCastVote: (targetId: string) => void;
  onExitMatch: () => void;
}

function formatTimeRemaining(targetMs: number | null): string {
  if (!targetMs) return '00:00';
  const remainingSec = Math.max(0, Math.ceil((targetMs - Date.now()) / 1000));
  const mins = Math.floor(remainingSec / 60);
  const secs = remainingSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const RealWorldGameplayScreen: React.FC<RealWorldGameplayScreenProps> = ({
  lobby,
  role,
  errorMessage,
  onUpdateLocation,
  onClearLocation,
  onVerifyQrCapture,
  onCallMeeting,
  onSendMeetingChat,
  onCastVote,
  onExitMatch,
}) => {
  const [consentChoice, setConsentChoice] = useState<'pending' | 'granted' | 'declined'>(
    'pending',
  );
  const [timeDisplay, setTimeDisplay] = useState(() =>
    formatTimeRemaining(lobby.endsAt),
  );
  const [conflictCountdown, setConflictCountdown] = useState(5);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [copiedToken, setCopiedToken] = useState(false);
  const [manualQrToken, setManualQrToken] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const isHunter = role === 'HUNTER';
  const me = lobby.players.find((p) => p.id === lobby.myPlayerId);
  const isAlive = me?.status === 'ALIVE' && !me?.pendingNextRound;
  const trackingEnabled = consentChoice === 'granted' && isAlive && lobby.phase === 'PLAYING';
  const reveal = lobby.revealState;
  const latestNotification = lobby.notifications[lobby.notifications.length - 1] ?? null;
  const showLatestNotification =
    latestNotification && Date.now() - latestNotification.createdAt < 7500;

  useEffect(() => {
    setTimeDisplay(formatTimeRemaining(lobby.endsAt));
    const id = window.setInterval(() => {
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
    return () => window.clearInterval(id);
  }, [lobby.endsAt, lobby.phase, lobby.conflictWarning]);

  // Issue scannable rotating signed QR code for ALL living Real World players
  // (preserves role secrecy & enables Hunter-on-Hunter QR conflict detection)
  useEffect(() => {
    if (!lobby.mySignedQrToken || !isAlive) {
      setQrDataUrl(null);
      return;
    }
    let cancelled = false;
    QRCode.toDataURL(lobby.mySignedQrToken, {
      width: 210,
      margin: 2,
      color: {dark: '#060A14', light: '#FFFFFF'},
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl(null);
      });
    return () => {
      cancelled = true;
    };
  }, [isAlive, lobby.mySignedQrToken]);

  // Cleanup camera & location when leaving Real World gameplay
  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      onClearLocation();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const stopCameraScanner = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  const startCameraScanner = async () => {
    setCameraError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        'Camera access is unavailable on this browser. Paste the QR token below.',
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {facingMode: 'environment'},
      });
      streamRef.current = stream;
      setCameraActive(true);
      window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
      }, 60);

      type BarcodeDetectorCtor = new (opts: {formats: string[]}) => {
        detect: (source: HTMLVideoElement) => Promise<Array<{rawValue?: string}>>;
      };
      const Detector = (window as unknown as {BarcodeDetector?: BarcodeDetectorCtor})
        .BarcodeDetector;
      if (!Detector) {
        setCameraError(
          'Live camera preview started, but browser BarcodeDetector is unsupported here. Paste the signed token below.',
        );
        return;
      }

      const detector = new Detector({formats: ['qr_code']});
      const scanTick = async () => {
        if (!streamRef.current || !videoRef.current) return;
        try {
          const codes = await detector.detect(videoRef.current);
          const hit = codes.find((c) => c.rawValue && c.rawValue.startsWith('v1.'));
          if (hit?.rawValue) {
            soundFx.playCapture();
            onVerifyQrCapture(hit.rawValue);
            stopCameraScanner();
            return;
          }
        } catch {
          // Ignore single-frame scan errors
        }
        if (streamRef.current) {
          window.setTimeout(() => void scanTick(), 350);
        }
      };
      window.setTimeout(() => void scanTick(), 400);
    } catch {
      setCameraError(
        'Camera permission denied or unavailable. Enter the signed QR token manually below.',
      );
      stopCameraScanner();
    }
  };

  const handleCopyQrToken = async () => {
    if (!lobby.mySignedQrToken) return;
    try {
      await navigator.clipboard.writeText(lobby.mySignedQrToken);
      setCopiedToken(true);
      window.setTimeout(() => setCopiedToken(false), 1800);
    } catch {
      setCopiedToken(false);
    }
  };

  const handleVerifySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = manualQrToken.trim();
    if (!trimmed) return;
    soundFx.playCapture();
    onVerifyQrCapture(trimmed);
    setManualQrToken('');
  };

  const handleExit = () => {
    stopCameraScanner();
    onClearLocation();
    onExitMatch();
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#060A14]">
      {/* Top HUD */}
      <header
        className={`border-b bg-[#0C1322]/95 px-4 py-3 sm:px-6 ${
          isHunter ? 'border-[#FF2A4B]/35' : 'border-[#00D2FF]/35'
        }`}
      >
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className={`flex h-9 w-9 items-center justify-center rounded-lg ${
                isHunter
                  ? 'bg-[#FF2A4B]/20 text-[#FF2A4B]'
                  : 'bg-[#00D2FF]/15 text-[#00D2FF]'
              }`}
            >
              {isHunter ? (
                <Crosshair className="h-5 w-5" />
              ) : (
                <EyeOff className="h-5 w-5" />
              )}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`font-display text-sm font-bold tracking-wider ${
                    isHunter ? 'text-[#FF2A4B]' : 'text-[#00D2FF]'
                  }`}
                >
                  {isHunter
                    ? 'YOU ARE A HUNTER · REAL WORLD'
                    : 'YOU ARE A SHADOW · REAL WORLD'}
                </span>
                {lobby.config.noSecondChance && (
                  <span className="inline-flex items-center gap-1 rounded bg-[#FF2A4B]/15 px-2 py-0.5 text-[10px] font-bold text-[#FF8095]">
                    <AlertTriangle className="h-3 w-3" />
                    NO 2ND CHANCE
                  </span>
                )}
              </div>
              <div className="text-xs text-slate-300">
                {isHunter
                  ? 'Track reveal windows and verify signed QR tokens'
                  : 'Evade Hunters within safe boundary · Call meetings to vote'}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 sm:gap-4">
            <div className="text-right">
              <div className="text-[10px] font-medium text-slate-400">Hunters</div>
              <div className="font-mono-tabular text-sm font-bold text-[#FF2A4B]">
                {lobby.remainingHunters}
              </div>
            </div>

            <div className="text-right">
              <div className="text-[10px] font-medium text-slate-400">Shadows</div>
              <div className="font-mono-tabular text-sm font-bold text-[#00D2FF]">
                {lobby.remainingShadows}
              </div>
            </div>

            <div className="text-right">
              <div className="text-[10px] font-medium text-slate-400">Timer</div>
              <div className="font-mono-tabular flex items-center justify-end gap-1 text-sm font-bold text-white">
                <Clock className="h-3.5 w-3.5 text-slate-400" />
                <span>{timeDisplay}</span>
              </div>
            </div>

            {isAlive && (
              <button
                type="button"
                disabled={lobby.phase !== 'PLAYING' || lobby.myEmergencyMeetingsLeft <= 0}
                onClick={() => {
                  soundFx.playClick();
                  onCallMeeting();
                }}
                className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border px-3 py-1.5 font-display text-xs font-bold tracking-wider transition-colors cursor-pointer ${
                  lobby.phase === 'PLAYING' && lobby.myEmergencyMeetingsLeft > 0
                    ? 'border-[#00D2FF]/60 bg-[#00D2FF]/15 text-[#7CEBFF] hover:bg-[#00D2FF] hover:text-[#060A14]'
                    : 'border-white/10 bg-[#060A14] text-slate-500 cursor-not-allowed'
                }`}
              >
                <Megaphone className="h-3.5 w-3.5" />
                <span>MEETING ({lobby.myEmergencyMeetingsLeft})</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                handleExit();
              }}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-white/15 bg-[#060A14] px-3 py-1.5 text-xs font-medium text-slate-300 hover:border-white/30 hover:text-white cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Exit</span>
            </button>
          </div>
        </div>
      </header>

      {/* Immediate Location Exposure Warning Banner */}
      {reveal?.warningMessage && (
        <div
          role="alert"
          className="border-b border-[#FF2A4B] bg-[#FF2A4B]/20 px-4 py-3 text-center"
        >
          <div className="mx-auto flex max-w-4xl items-center justify-center gap-2 font-display text-sm font-bold tracking-wider text-white sm:text-base">
            <AlertTriangle className="h-5 w-5 shrink-0 text-[#FF2A4B]" />
            <span>{reveal.warningMessage}</span>
          </div>
        </div>
      )}

      {/* Generic Lobby Join Notification */}
      {showLatestNotification && (
        <div className="border-b border-[#00D2FF]/35 bg-[#081526] px-4 py-2 text-center">
          <div className="mx-auto flex max-w-4xl items-center justify-center gap-2 text-xs font-bold tracking-wider text-[#9CEFFF]">
            <Bell className="h-3.5 w-3.5 text-[#00D2FF]" />
            <span>{latestNotification.text}</span>
          </div>
        </div>
      )}

      {/* 5-Second Hunter Conflict Warning Overlay */}
      {lobby.phase === 'CONFLICT_WARNING' && lobby.conflictWarning && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs">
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

      {/* Main Content Grid */}
      <main className="mx-auto grid w-full max-w-7xl flex-1 grid-cols-1 gap-5 p-4 sm:p-6 lg:grid-cols-12">
        {/* Left: Google Maps Sector View + Two-Way Reveal Timers (7 cols) */}
        <section className="flex flex-col gap-4 lg:col-span-7">
          <div className="min-h-[340px] flex-1">
            <TacticalMap
              role={role}
              trackingEnabled={trackingEnabled}
              playZoneCenter={lobby.config.playZoneCenter}
              playZoneRadiusMeters={lobby.config.playZoneRadiusMeters}
              revealedTargets={reveal?.revealedTargets ?? []}
              onLocationUpdate={onUpdateLocation}
            />
          </div>

          {reveal && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div
                className={`rounded-xl border p-3.5 ${
                  reveal.shadowRevealActive
                    ? 'border-[#FF2A4B] bg-[#FF2A4B]/15'
                    : 'border-white/10 bg-[#0C1322]'
                }`}
              >
                <div className="flex items-center justify-between text-xs font-semibold text-slate-200">
                  <span className="inline-flex items-center gap-1.5">
                    <Radar className="h-4 w-4 text-[#FF2A4B]" />
                    <span>Hunter Advantage (Shadows Exposed)</span>
                  </span>
                  <span className="font-mono-tabular text-[#FF2A4B]">
                    {reveal.shadowRevealActive
                      ? `ACTIVE ${formatTimeRemaining(reveal.shadowRevealEndsAt)}`
                      : `Next in ${formatTimeRemaining(reveal.nextShadowRevealAt)}`}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-slate-400">
                  Every {lobby.config.shadowRevealIntervalSec}s for{' '}
                  {lobby.config.shadowRevealDurationSec}s
                </p>
              </div>

              <div
                className={`rounded-xl border p-3.5 ${
                  reveal.hunterRevealActive
                    ? 'border-[#00D2FF] bg-[#00D2FF]/15'
                    : 'border-white/10 bg-[#0C1322]'
                }`}
              >
                <div className="flex items-center justify-between text-xs font-semibold text-slate-200">
                  <span className="inline-flex items-center gap-1.5">
                    <Radar className="h-4 w-4 text-[#00D2FF]" />
                    <span>Shadow Advantage (Hunters Exposed)</span>
                  </span>
                  <span className="font-mono-tabular text-[#00D2FF]">
                    {reveal.hunterRevealActive
                      ? `ACTIVE ${formatTimeRemaining(reveal.hunterRevealEndsAt)}`
                      : `Next in ${formatTimeRemaining(reveal.nextHunterRevealAt)}`}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-slate-400">
                  Every {lobby.config.hunterRevealIntervalSec}s for{' '}
                  {lobby.config.hunterRevealDurationSec}s
                </p>
              </div>
            </div>
          )}
        </section>

        {/* Right: QR Capture / Identity Token + Privacy-Safe Roster (5 cols) */}
        <aside className="flex flex-col gap-5 lg:col-span-5">
          {errorMessage && (
            <div className="rounded-xl border border-[#FF2A4B]/50 bg-[#FF2A4B]/10 p-3 text-xs text-rose-200">
              {errorMessage}
            </div>
          )}

          {isHunter && (
            <div className="rounded-2xl border border-[#FF2A4B]/35 bg-[#0C1322] p-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display flex items-center gap-2 text-base font-bold text-white">
                  <QrCode className="h-4 w-4 text-[#FF2A4B]" />
                  <span>Signed QR Capture Verifier</span>
                </h2>
                <span className="text-[11px] font-medium text-emerald-400">
                  HMAC Anti-Replay
                </span>
              </div>

              <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                Scan a nearby operative&apos;s rotating signed QR token or paste the token
                below to verify elimination. (Careful: eliminating another Hunter triggers
                a Hunter Conflict meeting!)
              </p>

              {/* Honest BLE ~5m status */}
              <div className="mt-3 flex items-center gap-2.5 rounded-xl border border-amber-400/30 bg-amber-500/10 p-3 text-xs text-amber-200">
                <Radio className="h-4 w-4 shrink-0 text-amber-300" />
                <div>
                  <span className="font-semibold">
                    ~5m BLE Proximity: Pending Native Mobile Integration.
                  </span>{' '}
                  <span className="text-amber-100/80">
                    Browser PWAs cannot perform reliable background Bluetooth ranging.
                  </span>
                </div>
              </div>

              <div className="mt-4">
                {cameraActive ? (
                  <div className="space-y-2">
                    <video
                      ref={videoRef}
                      playsInline
                      muted
                      className="h-44 w-full rounded-xl border border-slate-700 bg-black object-cover"
                    />
                    <button
                      type="button"
                      onClick={stopCameraScanner}
                      className="w-full rounded-lg border border-white/15 bg-[#060A14] py-2 text-xs font-semibold text-slate-300 hover:text-white cursor-pointer"
                    >
                      Close Camera
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={!isAlive || lobby.phase !== 'PLAYING'}
                    onClick={() => void startCameraScanner()}
                    className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#FF2A4B]/50 bg-[#FF2A4B]/15 px-4 py-2.5 text-xs font-bold text-white hover:bg-[#FF2A4B]/25 disabled:opacity-45 cursor-pointer"
                  >
                    <Camera className="h-4 w-4 text-[#FF2A4B]" />
                    <span>Open Camera QR Scanner</span>
                  </button>
                )}
                {cameraError && (
                  <p className="mt-2 text-[11px] text-amber-300">{cameraError}</p>
                )}
              </div>

              <form
                onSubmit={handleVerifySubmit}
                className="mt-4 space-y-2 border-t border-white/10 pt-4"
              >
                <label
                  htmlFor="qr-token-input"
                  className="block text-xs font-medium text-slate-300"
                >
                  Signed QR Token Input
                </label>
                <div className="flex gap-2">
                  <input
                    id="qr-token-input"
                    type="text"
                    disabled={!isAlive || lobby.phase !== 'PLAYING'}
                    value={manualQrToken}
                    onChange={(e) => setManualQrToken(e.target.value)}
                    placeholder="Paste v1.<LOBBY>.<TOKEN>"
                    className="font-mono-tabular flex-1 rounded-lg border border-slate-700 bg-[#060A14] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-[#FF2A4B] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={
                      !isAlive || lobby.phase !== 'PLAYING' || !manualQrToken.trim()
                    }
                    className="rounded-lg bg-[#FF2A4B] px-4 py-2 text-xs font-bold text-white hover:bg-[#E11D48] disabled:opacity-45 cursor-pointer"
                  >
                    Verify
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* Rotating Signed Identity QR (Issued to ALL living Real World players) */}
          <div className="rounded-2xl border border-[#00D2FF]/35 bg-[#0C1322] p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display flex items-center gap-2 text-base font-bold text-white">
                <QrCode className="h-4 w-4 text-[#00D2FF]" />
                <span>Rotating Signed Identity QR</span>
              </h2>
              <span className="font-mono-tabular text-[11px] text-[#7CEBFF]">
                Rotates · {formatTimeRemaining(lobby.myQrExpiresAt)}
              </span>
            </div>

            <p className="mt-1.5 text-xs text-slate-400">
              All living operatives carry a rotating HMAC-signed token so screen glances
              never expose roles.
            </p>

            {isAlive && qrDataUrl ? (
              <div className="mt-4 flex flex-col items-center rounded-xl border border-slate-800 bg-[#060A14] p-4">
                <img
                  src={qrDataUrl}
                  alt="Operative signed verification QR code"
                  className="h-40 w-40 rounded-lg bg-white p-1.5"
                />
                <button
                  type="button"
                  onClick={() => void handleCopyQrToken()}
                  className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#0C1322] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-[#00D2FF]/50 cursor-pointer"
                >
                  {copiedToken ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                      <span>Token Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5 text-[#00D2FF]" />
                      <span>Copy Signed Token</span>
                    </>
                  )}
                </button>
              </div>
            ) : (
              <div className="mt-4 rounded-xl border border-slate-800 bg-[#060A14] p-4 text-center text-xs text-slate-400">
                Generating signed operative token...
              </div>
            )}
          </div>

          {/* Privacy-Safe Operative Roster (NEVER leaks Hunter identities to Shadows!) */}
          <div className="flex-1 rounded-2xl border border-white/10 bg-[#0C1322] p-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display flex items-center gap-2 text-base font-bold text-white">
                <Users className="h-4 w-4 text-[#00D2FF]" />
                <span>Operatives ({lobby.players.length})</span>
              </h2>
              <span className="text-[11px] text-slate-400">
                {isHunter ? 'Allies marked' : 'Hunters concealed'}
              </span>
            </div>

            <ul className="mt-3 max-h-[200px] space-y-2 overflow-y-auto pr-1">
              {lobby.players.map((p) => {
                const isMe = p.id === lobby.myPlayerId;
                const isDead = p.status === 'ELIMINATED';
                return (
                  <li
                    key={p.id}
                    className="flex items-center justify-between rounded-xl border border-white/5 bg-[#060A14]/80 px-3 py-2 text-xs"
                  >
                    <div className="flex items-center gap-2.5">
                      <OperativeAvatar
                        color={p.color}
                        visor={p.visor}
                        size={30}
                        eliminated={isDead}
                      />
                      <div>
                        <span
                          className={`font-semibold ${
                            isDead ? 'text-slate-500 line-through' : 'text-white'
                          }`}
                        >
                          {p.username}
                          {isMe ? ' (You)' : ''}
                        </span>
                        {!isMe &&
                          ((isHunter && p.role === 'HUNTER') ||
                            (!isHunter && p.role === 'SHADOW')) && (
                            <span
                              className={`ml-1.5 text-[10px] font-bold ${
                                p.role === 'HUNTER' ? 'text-[#FF8095]' : 'text-[#7CEBFF]'
                              }`}
                            >
                              [{p.role === 'HUNTER' ? 'Hunter' : 'Shadow'}]
                            </span>
                          )}
                      </div>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                        isDead ? 'text-[#FF2A4B]' : 'text-emerald-400'
                      }`}
                    >
                      {isDead ? (
                        <>
                          <ShieldAlert className="h-3 w-3" /> ELIMINATED
                        </>
                      ) : (
                        <>
                          <Shield className="h-3 w-3" /> ACTIVE
                        </>
                      )}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        </aside>
      </main>

      {(lobby.phase === 'MEETING' || lobby.phase === 'MEETING_RESULT') && (
        <MeetingModal
          lobby={lobby}
          onSendChat={onSendMeetingChat}
          onCastVote={onCastVote}
        />
      )}

      {/* Explicit Location Permission & Real World Safety Consent Modal */}
      {consentChoice === 'pending' && isAlive && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-[#FF2A4B]/40 bg-[#0C1322] p-6 shadow-2xl">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#FF2A4B]/15 text-[#FF2A4B]">
                <MapPin className="h-6 w-6" />
              </div>
              <div>
                <h2 className="font-display text-lg font-bold text-white">
                  Real World Safety & GPS Consent
                </h2>
                <p className="text-xs text-slate-400">
                  Required before sharing live coordinates
                </p>
              </div>
            </div>

            <ul className="mt-4 space-y-2.5 rounded-xl border border-white/10 bg-[#060A14] p-4 text-xs leading-relaxed text-slate-300">
              <li className="flex items-start gap-2">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#00D2FF]" />
                <span>
                  Location is tracked ONLY during this active match and cleared immediately
                  when you exit or the match ends.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                <span>
                  Stay within the {lobby.config.playZoneRadiusMeters}m safe play zone. No
                  unsafe chasing, traffic hazards, trespassing, or physical contact.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <Radar className="mt-0.5 h-4 w-4 shrink-0 text-[#FF2A4B]" />
                <span>
                  Approximate coordinates may be temporarily exposed during scheduled reveal
                  windows (you will receive an immediate warning).
                </span>
              </li>
            </ul>

            <div className="mt-5 flex flex-col gap-2.5 sm:flex-row">
              <button
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  setConsentChoice('declined');
                }}
                className="flex-1 rounded-xl border border-white/15 bg-[#060A14] py-3 text-xs font-semibold text-slate-300 hover:text-white cursor-pointer"
              >
                Play Without GPS
              </button>
              <button
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  setConsentChoice('granted');
                }}
                className="flex-1 rounded-xl bg-[#FF2A4B] py-3 font-display text-xs font-bold tracking-wider text-white hover:bg-[#E11D48] cursor-pointer"
              >
                ENABLE ACTIVE GPS
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
