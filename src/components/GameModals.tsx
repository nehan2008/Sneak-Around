import {
  AlertTriangle,
  Crosshair,
  Crown,
  EyeOff,
  Megaphone,
  QrCode,
  Radio,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import React from 'react';
import {PWAInstallButton} from './PWAInstallButton';

interface SettingsModalProps {
  open: boolean;
  muted: boolean;
  onToggleMute: () => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  muted,
  onToggleMute,
  onClose,
}) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-md rounded-2xl border border-white/12 bg-[#0C1322] p-6 shadow-2xl">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-bold text-white">Settings</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-5 space-y-4">
          <div className="flex items-center justify-between rounded-xl border border-white/10 bg-[#060A14] px-4 py-3">
            <div>
              <div className="text-sm font-semibold text-white">Sound Effects</div>
              <div className="text-xs text-slate-400">
                Synthesized UI chimes and role reveal audio
              </div>
            </div>
            <button
              type="button"
              onClick={onToggleMute}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer ${
                muted
                  ? 'bg-slate-800 text-slate-300'
                  : 'bg-[#00D2FF]/20 text-[#7CEBFF]'
              }`}
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              <span>{muted ? 'Muted' : 'Enabled'}</span>
            </button>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-white/10 bg-[#060A14] px-4 py-3">
            <div>
              <div className="text-sm font-semibold text-white">Install App (PWA)</div>
              <div className="text-xs text-slate-400">
                Add Hunters vs Shadows to your home screen
              </div>
            </div>
            <PWAInstallButton compact />
          </div>

          <div className="rounded-xl border border-white/5 bg-[#060A14]/70 p-3.5 text-xs text-slate-400">
            Map views integrate Google Maps Platform and follow the Google Maps End User
            Terms of Service. Location access is optional and revocable in your browser.
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-6 w-full rounded-xl bg-slate-800 py-2.5 text-sm font-semibold text-white hover:bg-slate-700 cursor-pointer"
        >
          Close
        </button>
      </div>
    </div>
  );
};

interface HowToPlayModalProps {
  open: boolean;
  onClose: () => void;
}

export const HowToPlayModal: React.FC<HowToPlayModalProps> = ({open, onClose}) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-white/12 bg-[#0C1322] p-6 shadow-2xl">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-bold text-white">How to Play</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close guide"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-5 space-y-3.5 text-sm text-slate-300">
          <div className="rounded-xl border border-[#FF2A4B]/30 bg-[#FF2A4B]/10 p-3.5">
            <div className="flex items-center gap-2 font-display font-bold text-[#FF2A4B]">
              <Crosshair className="h-4 w-4" />
              <span>HUNTERS</span>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-slate-200">
              Eliminate all Shadows before the timer runs out. Your identity is strictly
              concealed from Shadows — blend in, vote during meetings, and avoid
              eliminating fellow Hunters (doing so triggers a Hunter Conflict meeting!).
            </p>
          </div>

          <div className="rounded-xl border border-[#00D2FF]/30 bg-[#00D2FF]/10 p-3.5">
            <div className="flex items-center gap-2 font-display font-bold text-[#00D2FF]">
              <EyeOff className="h-4 w-4" />
              <span>SHADOWS</span>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-slate-200">
              Survive until the timer expires or vote out all Hunters in Emergency
              Meetings. Collect power-ups in Virtual World mode for speed, cloaking,
              shields, or Hunter detection.
            </p>
          </div>

          <div className="rounded-xl border border-amber-400/25 bg-amber-500/5 p-3.5 text-xs">
            <div className="flex items-center gap-2 font-semibold text-amber-200">
              <Crown className="h-4 w-4 text-amber-300" />
              <span>Host Spectator & Active Admissions</span>
            </div>
            <p className="mt-1 leading-relaxed text-slate-400">
              The Lobby Host observes the entire arena or map silently as Match
              Administrator, approves or declines mid-match join requests, and never
              participates as a player.
            </p>
          </div>

          <div className="rounded-xl border border-white/10 bg-[#060A14] p-3.5 text-xs">
            <div className="flex items-center gap-2 font-semibold text-[#00D2FF]">
              <Megaphone className="h-4 w-4" />
              <span>Emergency Meetings & No Second Chance</span>
            </div>
            <p className="mt-1 leading-relaxed text-slate-400">
              Every living player gets 1 Emergency Meeting per match. Discussion is
              followed by secret voting by all living players requiring a strict
              &gt;50% majority. If <strong className="text-[#FF8095]">No Second Chance</strong>{' '}
              is enabled and an innocent Shadow is voted out, BOTH the accused Shadow and
              the meeting caller are eliminated.
            </p>
          </div>

          <div className="space-y-1.5 rounded-xl border border-[#FF2A4B]/25 bg-[#060A14] p-3.5 text-xs text-slate-300">
            <div className="flex items-center gap-2 font-semibold text-[#FF2A4B]">
              <Radio className="h-3.5 w-3.5" />
              <QrCode className="h-3.5 w-3.5" />
              <span>Real World GPS & QR Rules</span>
            </div>
            <p className="leading-relaxed text-slate-400">
              Play outdoors inside the safe zone using consented active-match GPS. Shadows
              are exposed for 5s every 5 minutes and Hunters for 10s every 10 minutes with
              instant alerts. Hunters verify signed rotating QR tokens to eliminate
              targets. Native ~5m BLE proximity detection requires native mobile support.
            </p>
          </div>

          <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-[#060A14]/70 px-3.5 py-2.5 text-[11px] text-slate-400">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
            <span>
              Eliminated players leave active gameplay immediately (no ghost spectating)
              and can return to the menu or join another lobby.
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-6 w-full rounded-xl bg-[#00D2FF] py-2.5 font-display text-sm font-bold text-[#060A14] hover:bg-[#38DCFF] cursor-pointer"
        >
          Ready to Deploy
        </button>
      </div>
    </div>
  );
};
