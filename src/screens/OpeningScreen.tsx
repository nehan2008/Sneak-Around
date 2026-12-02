import {
  BookOpen,
  LogIn,
  Plus,
  Settings,
  UserCheck,
  Volume2,
  VolumeX,
} from 'lucide-react';
import React, {useState} from 'react';
import {
  OPERATIVE_PALETTES,
  OperativeAvatar,
} from '../components/OperativeAvatar';
import {PWAInstallButton} from '../components/PWAInstallButton';
import type {
  AvatarVisorStyle,
  OperativeColorId,
  PlayerProfile,
} from '../shared/types';
import {soundFx} from '../utils/sound';

const OPENING_KEY_ART_URL = '/src/assets/images/opening_key_art_1796214311990.jpg';

interface OpeningScreenProps {
  profile: PlayerProfile;
  onUpdateProfile: (profile: PlayerProfile) => void;
  onOpenEnterLobby: () => void;
  onCreateLobby: () => Promise<void>;
  onOpenSettings: () => void;
  onOpenHowToPlay: () => void;
  isCreating: boolean;
  errorMessage: string | null;
  muted: boolean;
  onToggleMute: () => void;
}

const COLOR_KEYS = Object.keys(OPERATIVE_PALETTES) as OperativeColorId[];
const VISOR_OPTIONS: {id: AvatarVisorStyle; label: string}[] = [
  {id: 'tactical', label: 'Tactical'},
  {id: 'stealth', label: 'Stealth'},
  {id: 'recon', label: 'Recon'},
  {id: 'vanguard', label: 'Vanguard'},
];

export const OpeningScreen: React.FC<OpeningScreenProps> = ({
  profile,
  onUpdateProfile,
  onOpenEnterLobby,
  onCreateLobby,
  onOpenSettings,
  onOpenHowToPlay,
  isCreating,
  errorMessage,
  muted,
  onToggleMute,
}) => {
  const [editingProfile, setEditingProfile] = useState(false);

  return (
    <div className="relative flex min-h-screen flex-col justify-between overflow-hidden bg-[#060A14]">
      {/* Key art atmospheric backdrop with zero-broken-image fallback */}
      <div className="pointer-events-none absolute inset-0 z-0">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,#131F3A_0%,#060A14_70%)]" />
        <img
          src={OPENING_KEY_ART_URL}
          alt="Orbital staging deck backdrop"
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover opacity-35"
          onError={(e) => {
            e.currentTarget.style.display = 'none';
          }}
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#060A14]/70 via-[#060A14]/55 to-[#060A14]" />
      </div>

      {/* Top game utility bar */}
      <header className="relative z-10 mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-5 py-4 sm:px-8">
        <button
          type="button"
          onClick={() => {
            soundFx.playClick();
            setEditingProfile((prev) => !prev);
          }}
          className="inline-flex items-center gap-3 rounded-xl border border-white/10 bg-[#0C1322]/90 px-3 py-2 text-left transition-colors hover:border-[#00D2FF]/50 cursor-pointer"
        >
          <OperativeAvatar
            color={profile.color}
            visor={profile.visor}
            size={36}
          />
          <div className="min-w-0">
            <div className="text-[11px] font-medium text-slate-400">Operative Profile</div>
            <div className="truncate text-sm font-semibold text-white max-w-[130px] sm:max-w-[180px]">
              {profile.username || 'Unnamed'}
            </div>
          </div>
        </button>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <PWAInstallButton compact />
          <button
            type="button"
            onClick={() => {
              soundFx.playClick();
              onOpenHowToPlay();
            }}
            className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-[#0C1322]/90 px-3.5 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-white/25 hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            <BookOpen className="h-3.5 w-3.5 text-[#00D2FF]" />
            <span>How to Play</span>
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            className="inline-flex items-center justify-center rounded-lg border border-white/10 bg-[#0C1322]/90 p-2 text-slate-300 transition-colors hover:border-white/25 hover:text-white cursor-pointer"
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={() => {
              soundFx.playClick();
              onOpenSettings();
            }}
            aria-label="Open settings"
            className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-[#0C1322]/90 px-3.5 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-white/25 hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Settings className="h-3.5 w-3.5 text-slate-300" />
            <span className="hidden sm:inline">Settings</span>
          </button>
        </div>
      </header>

      {/* Main focal title lockup & action deck */}
      <main className="relative z-10 mx-auto flex w-full max-w-5xl flex-1 flex-col items-center justify-center px-5 py-6 text-center sm:px-8">
        <div className="flex flex-col items-center">
          {/* Bespoke Game Emblem Lockup */}
          <h1 className="font-display select-none tracking-wider text-white text-balance">
            <span className="block text-5xl font-bold tracking-[0.12em] text-white drop-shadow-[0_0_24px_rgba(255,42,75,0.35)] sm:text-7xl">
              HUNTERS
            </span>
            <span className="my-1.5 flex items-center justify-center gap-4 text-sm font-bold tracking-[0.35em] text-slate-400 sm:text-base">
              <span className="h-px w-12 bg-gradient-to-r from-transparent to-[#FF2A4B]" />
              <span>VS</span>
              <span className="h-px w-12 bg-gradient-to-l from-transparent to-[#00D2FF]" />
            </span>
            <span className="block text-5xl font-bold tracking-[0.12em] text-white drop-shadow-[0_0_24px_rgba(0,210,255,0.35)] sm:text-7xl">
              SHADOWS
            </span>
          </h1>

          <p className="mt-4 text-base font-medium tracking-wide text-slate-300 sm:text-lg">
            Hunt or Be Hunted.
          </p>
        </div>

        {/* Profile quick-customizer drawer */}
        {editingProfile && (
          <div className="mt-6 w-full max-w-lg rounded-2xl border border-white/12 bg-[#0C1322]/95 p-5 text-left shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-white">
                Customize Operative
              </h2>
              <button
                type="button"
                onClick={() => setEditingProfile(false)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#00D2FF]/15 px-3 py-1.5 text-xs font-semibold text-[#7CEBFF] hover:bg-[#00D2FF]/25 cursor-pointer"
              >
                <UserCheck className="h-3.5 w-3.5" />
                Done
              </button>
            </div>

            <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-center">
              <div className="flex justify-center sm:shrink-0">
                <OperativeAvatar
                  color={profile.color}
                  visor={profile.visor}
                  size={84}
                  animateIdle
                />
              </div>

              <div className="flex-1 space-y-3">
                <div>
                  <label
                    htmlFor="profile-callsign"
                    className="block text-xs font-medium text-slate-400"
                  >
                    Callsign (2–18 characters)
                  </label>
                  <input
                    id="profile-callsign"
                    type="text"
                    maxLength={18}
                    value={profile.username}
                    onChange={(e) =>
                      onUpdateProfile({...profile, username: e.target.value})
                    }
                    placeholder="Enter your callsign"
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-[#060A14] px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-[#00D2FF] focus:outline-none"
                  />
                </div>

                <div>
                  <div className="text-xs font-medium text-slate-400">Suit Color</div>
                  <div className="mt-1.5 flex flex-wrap gap-2">
                    {COLOR_KEYS.map((colorKey) => {
                      const pal = OPERATIVE_PALETTES[colorKey];
                      const active = profile.color === colorKey;
                      return (
                        <button
                          key={colorKey}
                          type="button"
                          onClick={() => {
                            soundFx.playClick();
                            onUpdateProfile({...profile, color: colorKey});
                          }}
                          aria-label={pal.label}
                          title={pal.label}
                          className={`h-7 w-7 rounded-full border-2 transition-transform cursor-pointer ${
                            active
                              ? 'scale-110 border-white ring-2 ring-white/30'
                              : 'border-slate-800 hover:scale-105'
                          }`}
                          style={{backgroundColor: pal.suitPrimary}}
                        />
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div className="text-xs font-medium text-slate-400">Visor Pattern</div>
                  <div className="mt-1.5 grid grid-cols-4 gap-1.5">
                    {VISOR_OPTIONS.map((v) => (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => {
                          soundFx.playClick();
                          onUpdateProfile({...profile, visor: v.id});
                        }}
                        className={`rounded-lg px-2 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                          profile.visor === v.id
                            ? 'bg-slate-700 text-white'
                            : 'bg-[#060A14] text-slate-400 hover:text-white'
                        }`}
                      >
                        {v.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {errorMessage && (
          <div className="mt-5 w-full max-w-md rounded-xl border border-[#FF2A4B]/50 bg-[#FF2A4B]/10 px-4 py-3 text-sm text-rose-200">
            {errorMessage}
          </div>
        )}

        {/* Two Prominent Primary Actions */}
        <div className="mt-8 grid w-full max-w-lg grid-cols-1 gap-4 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => {
              soundFx.playClick();
              onOpenEnterLobby();
            }}
            className="group flex min-h-[56px] items-center justify-center gap-3 rounded-xl border border-[#00D2FF]/60 bg-[#00D2FF]/15 px-6 py-4 font-display text-base font-bold tracking-wider text-white transition-all hover:bg-[#00D2FF]/25 hover:border-[#00D2FF] active:scale-[0.98] whitespace-nowrap cursor-pointer"
          >
            <LogIn className="h-5 w-5 text-[#00D2FF] transition-transform group-hover:translate-x-0.5" />
            <span>ENTER LOBBY</span>
          </button>

          <button
            type="button"
            disabled={isCreating}
            onClick={() => {
              soundFx.playClick();
              void onCreateLobby();
            }}
            className="group flex min-h-[56px] items-center justify-center gap-3 rounded-xl border border-[#FF2A4B]/70 bg-[#FF2A4B] px-6 py-4 font-display text-base font-bold tracking-wider text-white shadow-[0_0_24px_rgba(255,42,75,0.3)] transition-all hover:bg-[#E11D48] active:scale-[0.98] disabled:opacity-60 whitespace-nowrap cursor-pointer"
          >
            <Plus className="h-5 w-5" />
            <span>{isCreating ? 'CREATING...' : 'CREATE LOBBY'}</span>
          </button>
        </div>

        {/* Operative callsign quick-edit hint */}
        {!editingProfile && (
          <div className="mt-6 flex items-center gap-3 text-xs text-slate-400">
            <span>Deploying as</span>
            <button
              type="button"
              onClick={() => setEditingProfile(true)}
              className="font-semibold text-slate-200 underline decoration-slate-600 underline-offset-4 hover:text-white cursor-pointer"
            >
              {profile.username || 'Set Callsign'}
            </button>
            <span aria-hidden="true">·</span>
            <span>2–10 Operatives per Match</span>
          </div>
        )}
      </main>

      <footer className="relative z-10 mx-auto w-full max-w-6xl px-5 py-4 text-center text-xs text-slate-500 sm:px-8">
        <span>Real-time multiplayer lobbies</span>
        <span className="mx-2" aria-hidden="true">·</span>
        <span>Random role assignment</span>
        <span className="mx-2" aria-hidden="true">·</span>
        <span>Installable PWA</span>
      </footer>
    </div>
  );
};
