import React from 'react';
import type { HudSnapshot, RunSummary } from '../game/types';

interface StatusModalProps {
  mode: 'paused' | 'gameover';
  hud: HudSnapshot;
  summary: RunSummary | null;
  onResume: () => void;
  onRestart: () => void;
  onTitle: () => void;
}

function formatClock(totalSec: number): string {
  const m = Math.floor(totalSec / 60);
  const s = Math.floor(totalSec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const StatusModal: React.FC<StatusModalProps> = ({
  mode,
  hud,
  summary,
  onResume,
  onRestart,
  onTitle,
}) => {
  const isVictory = mode === 'gameover' && summary?.victory;
  const heading =
    mode === 'paused' ? 'SIMULATION PAUSED' : isVictory ? 'MALL SECTOR CLEARED' : 'AGENT DOWN';
  const subheading =
    mode === 'paused'
      ? `WAVE ${hud.wave} OF ${hud.maxWaves} · ${hud.zoneName}`
      : isVictory
        ? 'ALL HOSTILE WAVES NEUTRALIZED'
        : `ELIMINATED IN WAVE ${summary?.waveReached ?? hud.wave}`;

  const waveVal = mode === 'gameover' && summary ? `${summary.waveReached}/${summary.maxWaves}` : `${hud.wave}/${hud.maxWaves}`;
  const scoreVal = mode === 'gameover' && summary ? summary.score : hud.score;
  const bestVal = mode === 'gameover' && summary ? summary.bestScore : hud.bestScore;
  const killsVal = mode === 'gameover' && summary ? summary.kills : hud.kills;
  const headshotsVal = mode === 'gameover' && summary ? summary.headshots : hud.headshots;
  const accVal =
    mode === 'gameover' && summary
      ? `${summary.accuracyPct}%`
      : hud.shotsFired > 0
        ? `${Math.round((hud.shotsHit / hud.shotsFired) * 100)}%`
        : '0%';
  const timeVal = formatClock(mode === 'gameover' && summary ? summary.clearTimeSec : hud.elapsedSec);

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[rgba(10,14,20,0.78)] p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={heading}
        className="w-full max-w-md bg-[#12171f] border border-slate-700 shadow-2xl p-6 sm:p-8"
      >
        <div
          className={`h-1 w-16 mb-4 ${
            mode === 'paused' ? 'bg-amber-500' : isVictory ? 'bg-emerald-400' : 'bg-red-500'
          }`}
        />
        <h2 className="text-2xl sm:text-3xl font-black tracking-wide text-slate-50 uppercase">
          {heading}
        </h2>
        <p className="text-xs font-mono tracking-[0.18em] text-slate-400 uppercase mt-1 mb-6">
          {subheading}
        </p>

        {/* Stat Tiles */}
        <div className="grid grid-cols-3 gap-3 mb-7">
          <div className="p-3 bg-[#1a212d] border border-slate-800">
            <div className="text-[10px] font-mono tracking-[0.16em] text-slate-400 uppercase">SCORE</div>
            <div className="text-xl font-extrabold text-amber-400 tabular-nums mt-0.5">{scoreVal}</div>
            <div className="text-[10px] font-mono text-slate-500 tabular-nums">BEST {bestVal}</div>
          </div>
          <div className="p-3 bg-[#1a212d] border border-slate-800">
            <div className="text-[10px] font-mono tracking-[0.16em] text-slate-400 uppercase">WAVE</div>
            <div className="text-xl font-extrabold text-slate-50 tabular-nums mt-0.5">{waveVal}</div>
            <div className="text-[10px] font-mono text-slate-500 tabular-nums">TIME {timeVal}</div>
          </div>
          <div className="p-3 bg-[#1a212d] border border-slate-800">
            <div className="text-[10px] font-mono tracking-[0.16em] text-slate-400 uppercase">KILLS</div>
            <div className="text-xl font-extrabold text-slate-50 tabular-nums mt-0.5">{killsVal}</div>
            <div className="text-[10px] font-mono text-slate-500 tabular-nums">
              {headshotsVal} HS · {accVal}
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="flex flex-col gap-2.5">
          {mode === 'paused' ? (
            <button
              type="button"
              onClick={onResume}
              className="w-full py-3 bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs tracking-[0.2em] uppercase cursor-pointer"
            >
              RESUME [ESC]
            </button>
          ) : (
            <button
              type="button"
              data-start="true"
              onClick={onRestart}
              className="w-full py-3 bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs tracking-[0.2em] uppercase cursor-pointer"
            >
              {isVictory ? 'PLAY AGAIN' : 'TRY AGAIN'}
            </button>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            {mode === 'paused' && (
              <button
                type="button"
                onClick={onRestart}
                className="py-2.5 bg-[#1a212d] hover:bg-slate-800 border border-slate-700 text-slate-200 font-bold text-xs tracking-[0.16em] uppercase cursor-pointer"
              >
                RESTART
              </button>
            )}
            <button
              type="button"
              onClick={onTitle}
              className={`py-2.5 bg-[#1a212d] hover:bg-slate-800 border border-slate-700 text-slate-300 font-bold text-xs tracking-[0.16em] uppercase cursor-pointer ${
                mode === 'gameover' ? 'col-span-2' : ''
              }`}
            >
              RETURN TO TITLE
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
