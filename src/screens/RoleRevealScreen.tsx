import {Crosshair, EyeOff} from 'lucide-react';
import {motion} from 'motion/react';
import React, {useEffect, useState} from 'react';
import {fetchTacticalBriefing} from '../services/briefingService';
import type {LobbySnapshot, Role} from '../shared/types';
import {soundFx} from '../utils/sound';

const HUNTER_EMBLEM_URL = '/src/assets/images/hunter_role_emblem_1796214314247.jpg';
const SHADOW_EMBLEM_URL = '/src/assets/images/shadow_role_emblem_1796214315924.jpg';

interface RoleRevealScreenProps {
  lobby: LobbySnapshot;
  role: Role;
}

export const RoleRevealScreen: React.FC<RoleRevealScreenProps> = ({lobby, role}) => {
  const [briefing, setBriefing] = useState<string | null>(null);
  const [briefingError, setBriefingError] = useState<string | null>(null);

  const isHunter = role === 'HUNTER';
  const myPlayer = lobby.players.find((p) => p.id === lobby.myPlayerId);

  useEffect(() => {
    soundFx.playRoleReveal(role);

    let cancelled = false;
    fetchTacticalBriefing({
      role,
      mode: lobby.mode,
      username: myPlayer?.username ?? 'Operative',
      playerCount: lobby.players.length,
      hunterCount: lobby.remainingHunters,
      shadowCount: lobby.remainingShadows,
    })
      .then((res) => {
        if (!cancelled) setBriefing(res.text);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setBriefingError(
            err instanceof Error ? err.message : 'Tactical dispatch unavailable.',
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [
    role,
    lobby.mode,
    lobby.players.length,
    lobby.remainingHunters,
    lobby.remainingShadows,
    myPlayer?.username,
  ]);

  return (
    <div
      className={`relative flex min-h-screen flex-col items-center justify-center overflow-hidden px-5 py-10 text-center ${
        isHunter
          ? 'bg-[radial-gradient(circle_at_center,#3B0A18_0%,#060A14_72%)]'
          : 'bg-[radial-gradient(circle_at_center,#082744_0%,#060A14_72%)]'
      }`}
    >
      <motion.div
        initial={{opacity: 0, scale: 0.9}}
        animate={{opacity: 1, scale: 1}}
        transition={{duration: 0.45, ease: [0.16, 1, 0.3, 1]}}
        className="relative z-10 flex w-full max-w-xl flex-col items-center"
      >
        <div
          className={`relative mb-6 h-40 w-40 overflow-hidden rounded-2xl border-2 shadow-2xl sm:h-48 sm:w-48 ${
            isHunter
              ? 'border-[#FF2A4B]/70 shadow-[0_0_48px_rgba(255,42,75,0.35)]'
              : 'border-[#00D2FF]/70 shadow-[0_0_48px_rgba(0,210,255,0.35)]'
          }`}
        >
          <img
            src={isHunter ? HUNTER_EMBLEM_URL : SHADOW_EMBLEM_URL}
            alt={isHunter ? 'Hunter tactical emblem' : 'Shadow stealth emblem'}
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
            onError={(e) => {
              e.currentTarget.style.display = 'none';
            }}
          />
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            {isHunter ? (
              <Crosshair className="h-12 w-12 text-[#FF2A4B]/20" />
            ) : (
              <EyeOff className="h-12 w-12 text-[#00D2FF]/20" />
            )}
          </div>
        </div>

        <p className="text-xs font-semibold tracking-[0.28em] text-slate-400">
          ASSIGNED ROLE
        </p>

        <h1
          className={`font-display mt-2 text-3xl font-bold tracking-wider text-balance sm:text-5xl ${
            isHunter ? 'text-[#FF2A4B]' : 'text-[#00D2FF]'
          }`}
        >
          {isHunter ? 'YOU ARE A HUNTER' : 'YOU ARE A SHADOW'}
        </h1>

        <p className="mt-4 max-w-md text-base font-medium text-slate-200 sm:text-lg">
          {isHunter
            ? 'Conceal your identity and eliminate all Shadows.'
            : 'Evade Hunters, collect power-ups, and vote out threats.'}
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3 text-xs text-slate-400">
          <span className="font-mono-tabular">
            {lobby.remainingHunters} Hunter{lobby.remainingHunters === 1 ? '' : 's'}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono-tabular">
            {lobby.remainingShadows} Shadow{lobby.remainingShadows === 1 ? '' : 's'}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            {lobby.mode === 'VIRTUAL_WORLD'
              ? 'Deploying together in Central Atrium'
              : 'Deploying to Real World sector'}
          </span>
        </div>

        {/* Low-latency Gemini Tactical Briefing */}
        <div
          className={`mt-7 w-full rounded-xl border bg-[#0C1322]/90 px-5 py-4 text-left ${
            isHunter ? 'border-[#FF2A4B]/30' : 'border-[#00D2FF]/30'
          }`}
        >
          <div className="text-[11px] font-semibold tracking-wider text-slate-400">
            Tactical Dispatch
          </div>
          {briefing ? (
            <p className="mt-1.5 text-sm leading-relaxed text-slate-200">{briefing}</p>
          ) : briefingError ? (
            <p className="mt-1.5 text-xs text-amber-300">{briefingError}</p>
          ) : (
            <p className="mt-1.5 text-xs text-slate-400">Receiving tactical briefing...</p>
          )}
        </div>
      </motion.div>
    </div>
  );
};
