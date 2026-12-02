import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Compass,
  Eye,
  Gamepad2,
  MapPin,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import React, {useState} from 'react';
import type {GameMode, HunterCountMode, LobbyConfig} from '../shared/types';
import {soundFx} from '../utils/sound';

interface CreateLobbyModeScreenProps {
  isCreating: boolean;
  errorMessage: string | null;
  onCreateLobby: (mode: GameMode, config: Partial<LobbyConfig>) => Promise<void>;
  onBack: () => void;
}

export const CreateLobbyModeScreen: React.FC<CreateLobbyModeScreenProps> = ({
  isCreating,
  errorMessage,
  onCreateLobby,
  onBack,
}) => {
  const [selectedMode, setSelectedMode] = useState<GameMode>('VIRTUAL_WORLD');
  const [noSecondChance, setNoSecondChance] = useState(false);
  const [hunterCountMode, setHunterCountMode] = useState<HunterCountMode>('AUTO');
  const [shadowsKnowAllies, setShadowsKnowAllies] = useState(false);
  const [powerUpsEnabled, setPowerUpsEnabled] = useState(true);

  const handleSubmit = () => {
    soundFx.playClick();
    void onCreateLobby(selectedMode, {
      noSecondChance,
      hunterCountMode,
      shadowsKnowAllies,
      powerUpsEnabled,
    });
  };

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center bg-[#060A14] px-4 py-8 sm:px-6">
      <div className="w-full max-w-4xl">
        <button
          type="button"
          onClick={() => {
            soundFx.playClick();
            onBack();
          }}
          className="mb-6 inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-white/10 bg-[#0C1322] px-3.5 py-2 text-xs font-medium text-slate-300 transition-colors hover:border-white/25 hover:text-white cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          Back
        </button>

        <div className="text-center">
          <h1 className="font-display text-3xl font-bold tracking-wider text-white sm:text-4xl">
            CONFIGURE & CREATE LOBBY
          </h1>
          <p className="mt-2 text-sm text-slate-400">
            Select the game environment and core match rules. As Host, you serve as the
            non-playing Spectator & Match Administrator.
          </p>
        </div>

        {/* Mode Selection */}
        <div className="mt-7 grid grid-cols-1 gap-5 md:grid-cols-2">
          {/* VIRTUAL WORLD CARD */}
          <button
            type="button"
            onClick={() => {
              soundFx.playClick();
              setSelectedMode('VIRTUAL_WORLD');
            }}
            className={`group flex flex-col justify-between rounded-2xl border p-6 text-left transition-all cursor-pointer ${
              selectedMode === 'VIRTUAL_WORLD'
                ? 'border-[#00D2FF] bg-[#0C1322] shadow-[0_0_32px_rgba(0,210,255,0.2)]'
                : 'border-white/10 bg-[#0C1322]/75 hover:border-white/25'
            }`}
          >
            <div>
              <div className="flex items-center justify-between gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#00D2FF]/15 text-[#00D2FF]">
                  <Gamepad2 className="h-6 w-6" />
                </div>
                <span
                  className={`text-xs font-semibold ${
                    selectedMode === 'VIRTUAL_WORLD'
                      ? 'text-[#00D2FF]'
                      : 'text-slate-500'
                  }`}
                >
                  {selectedMode === 'VIRTUAL_WORLD' ? 'Selected' : 'Select'}
                </span>
              </div>

              <h2 className="font-display mt-4 text-2xl font-bold tracking-wide text-white">
                VIRTUAL WORLD
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-300">
                2D top-down sci-fi arena. Move with WASD or mobile touch joystick, grab
                tactical power-ups, hold Emergency Meetings, and vote out Hunters.
              </p>

              <ul className="mt-4 space-y-1.5 border-t border-white/10 pt-3.5 text-xs text-slate-300">
                <li className="flex items-center gap-2">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#00D2FF]" />
                  <span>Multi-room facility with Central Atrium starting hub</span>
                </li>
                <li className="flex items-center gap-2">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#00D2FF]" />
                  <span>Responsive mobile virtual joystick & desktop controls</span>
                </li>
                <li className="flex items-center gap-2">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#00D2FF]" />
                  <span>Optional collectible power-ups & proximity elimination</span>
                </li>
              </ul>
            </div>
          </button>

          {/* REAL WORLD CARD */}
          <button
            type="button"
            onClick={() => {
              soundFx.playClick();
              setSelectedMode('REAL_WORLD');
            }}
            className={`group flex flex-col justify-between rounded-2xl border p-6 text-left transition-all cursor-pointer ${
              selectedMode === 'REAL_WORLD'
                ? 'border-[#FF2A4B] bg-[#0C1322] shadow-[0_0_32px_rgba(255,42,75,0.2)]'
                : 'border-white/10 bg-[#0C1322]/75 hover:border-white/25'
            }`}
          >
            <div>
              <div className="flex items-center justify-between gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#FF2A4B]/15 text-[#FF2A4B]">
                  <MapPin className="h-6 w-6" />
                </div>
                <span
                  className={`text-xs font-semibold ${
                    selectedMode === 'REAL_WORLD' ? 'text-[#FF2A4B]' : 'text-slate-500'
                  }`}
                >
                  {selectedMode === 'REAL_WORLD' ? 'Selected' : 'Select'}
                </span>
              </div>

              <h2 className="font-display mt-4 text-2xl font-bold tracking-wide text-white">
                REAL WORLD
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-300">
                Physical location-based stealth hunt using consented GPS, safe play
                boundaries, two-way location reveals, and signed QR capture tokens.
              </p>

              <ul className="mt-4 space-y-1.5 border-t border-white/10 pt-3.5 text-xs text-slate-300">
                <li className="flex items-center gap-2">
                  <Compass className="h-3.5 w-3.5 text-[#FF2A4B]" />
                  <span>Live Google Maps play boundary & active-match GPS</span>
                </li>
                <li className="flex items-center gap-2">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#FF2A4B]" />
                  <span>Independent 5m/5s & 10m/10s two-way reveal windows</span>
                </li>
                <li className="flex items-center gap-2">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#FF2A4B]" />
                  <span>Emergency Meetings, voting & signed QR eliminations</span>
                </li>
              </ul>
            </div>
          </button>
        </div>

        {/* Lobby Rules Configuration */}
        <section className="mt-6 rounded-2xl border border-white/10 bg-[#0C1322] p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
            <h3 className="font-display text-base font-bold tracking-wide text-white">
              MATCH RULESET
            </h3>
            <span className="text-xs text-slate-400">
              You can also adjust these in the waiting room before launch
            </span>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
            {/* No Second Chance */}
            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                setNoSecondChance((v) => !v);
              }}
              className={`flex items-start justify-between gap-3 rounded-xl border p-4 text-left transition-colors cursor-pointer ${
                noSecondChance
                  ? 'border-[#FF2A4B]/70 bg-[#FF2A4B]/10'
                  : 'border-white/10 bg-[#060A14]/70 hover:border-white/25'
              }`}
            >
              <div className="flex items-start gap-3">
                <AlertTriangle
                  className={`mt-0.5 h-5 w-5 shrink-0 ${
                    noSecondChance ? 'text-[#FF2A4B]' : 'text-slate-400'
                  }`}
                />
                <div>
                  <div className="text-sm font-semibold text-white">
                    No Second Chance Mode
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-400">
                    If an innocent Shadow is voted out during an Emergency Meeting, BOTH
                    the accused Shadow and the Shadow who called the meeting are eliminated.
                  </p>
                </div>
              </div>
              <span
                className={`shrink-0 rounded-md px-2.5 py-1 text-[11px] font-bold ${
                  noSecondChance
                    ? 'bg-[#FF2A4B] text-white'
                    : 'bg-slate-800 text-slate-300'
                }`}
              >
                {noSecondChance ? 'ON' : 'OFF'}
              </span>
            </button>

            {/* Shadows Know Each Other */}
            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                setShadowsKnowAllies((v) => !v);
              }}
              className={`flex items-start justify-between gap-3 rounded-xl border p-4 text-left transition-colors cursor-pointer ${
                shadowsKnowAllies
                  ? 'border-[#00D2FF]/60 bg-[#00D2FF]/10'
                  : 'border-white/10 bg-[#060A14]/70 hover:border-white/25'
              }`}
            >
              <div className="flex items-start gap-3">
                <Eye
                  className={`mt-0.5 h-5 w-5 shrink-0 ${
                    shadowsKnowAllies ? 'text-[#00D2FF]' : 'text-slate-400'
                  }`}
                />
                <div>
                  <div className="text-sm font-semibold text-white">
                    Shadows Know Fellow Shadows
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-400">
                    When enabled, Shadows can identify other Shadows (Hunters always stay
                    hidden from Shadows).
                  </p>
                </div>
              </div>
              <span
                className={`shrink-0 rounded-md px-2.5 py-1 text-[11px] font-bold ${
                  shadowsKnowAllies
                    ? 'bg-[#00D2FF] text-[#060A14]'
                    : 'bg-slate-800 text-slate-300'
                }`}
              >
                {shadowsKnowAllies ? 'ON' : 'OFF'}
              </span>
            </button>

            {/* Hunter Count */}
            <div className="rounded-xl border border-white/10 bg-[#060A14]/70 p-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <Users className="h-4 w-4 text-[#FF2A4B]" />
                <span>Hunter Count</span>
              </div>
              <p className="mt-1 text-xs text-slate-400">
                Shadows always form the majority of participating operatives.
              </p>
              <div className="mt-3 grid grid-cols-3 gap-2">
                {(
                  [
                    {id: 'AUTO', label: 'Auto'},
                    {id: 'ONE', label: '1 Hunter'},
                    {id: 'TWO', label: '2 Hunters'},
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      soundFx.playClick();
                      setHunterCountMode(opt.id);
                    }}
                    className={`min-h-[38px] rounded-lg px-2 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                      hunterCountMode === opt.id
                        ? 'bg-[#FF2A4B] text-white'
                        : 'bg-[#0C1322] text-slate-300 hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Virtual Power-Ups */}
            <button
              type="button"
              disabled={selectedMode !== 'VIRTUAL_WORLD'}
              onClick={() => {
                soundFx.playClick();
                setPowerUpsEnabled((v) => !v);
              }}
              className={`flex items-start justify-between gap-3 rounded-xl border p-4 text-left transition-colors ${
                selectedMode !== 'VIRTUAL_WORLD'
                  ? 'cursor-not-allowed border-white/5 bg-[#060A14]/40 opacity-50'
                  : powerUpsEnabled
                    ? 'cursor-pointer border-emerald-400/50 bg-emerald-500/10'
                    : 'cursor-pointer border-white/10 bg-[#060A14]/70 hover:border-white/25'
              }`}
            >
              <div className="flex items-start gap-3">
                <Sparkles
                  className={`mt-0.5 h-5 w-5 shrink-0 ${
                    powerUpsEnabled && selectedMode === 'VIRTUAL_WORLD'
                      ? 'text-emerald-400'
                      : 'text-slate-400'
                  }`}
                />
                <div>
                  <div className="text-sm font-semibold text-white">
                    Virtual Arena Power-Ups
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-400">
                    Spawn Speed Boost, Hunter Detector, Shadow Cloak, Shield, and Mystery
                    Supply pickups inside the arena.
                  </p>
                </div>
              </div>
              <span
                className={`shrink-0 rounded-md px-2.5 py-1 text-[11px] font-bold ${
                  selectedMode !== 'VIRTUAL_WORLD'
                    ? 'bg-slate-800 text-slate-500'
                    : powerUpsEnabled
                      ? 'bg-emerald-500 text-[#060A14]'
                      : 'bg-slate-800 text-slate-300'
                }`}
              >
                {selectedMode !== 'VIRTUAL_WORLD'
                  ? 'N/A'
                  : powerUpsEnabled
                    ? 'ON'
                    : 'OFF'}
              </span>
            </button>
          </div>
        </section>

        {errorMessage && (
          <div className="mx-auto mt-5 max-w-xl rounded-xl border border-[#FF2A4B]/50 bg-[#FF2A4B]/10 px-4 py-3 text-center text-sm text-rose-200">
            {errorMessage}
          </div>
        )}

        <div className="mt-7 flex justify-center">
          <button
            type="button"
            disabled={isCreating}
            onClick={handleSubmit}
            className={`inline-flex min-h-[54px] min-w-[270px] items-center justify-center gap-3 rounded-xl px-8 py-3.5 font-display text-base font-bold tracking-wider transition-all active:scale-[0.98] disabled:opacity-60 cursor-pointer ${
              selectedMode === 'VIRTUAL_WORLD'
                ? 'bg-[#00D2FF] text-[#060A14] hover:bg-[#38DCFF]'
                : 'bg-[#FF2A4B] text-white hover:bg-[#E11D48] shadow-[0_0_24px_rgba(255,42,75,0.3)]'
            }`}
          >
            <span>
              {isCreating
                ? 'CREATING LOBBY...'
                : selectedMode === 'VIRTUAL_WORLD'
                  ? 'CREATE VIRTUAL LOBBY'
                  : 'CREATE REAL WORLD LOBBY'}
            </span>
            <ArrowRight className="h-5 w-5" />
          </button>
        </div>
      </div>
    </div>
  );
};
