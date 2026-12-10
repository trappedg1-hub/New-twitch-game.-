import React, { useState } from 'react';
import { CheckCircle2, Crown, Heart, ShoppingBag, Sparkles, TrendingUp, Zap } from 'lucide-react';
import { DayStage, Language, UpgradeItem } from '../types/game';
import { STREAMER_HANDLE } from '../data/gameContent';
import { formatCompact } from '../lib/format';

interface ChannelBelowFoldProps {
  stage: DayStage;
  lang: Language;
  bits: number;
  bitsPerClick: number;
  bitsPerSec: number;
  subsPerMin: number;
  prestigeMult: number;
  upgrades: UpgradeItem[];
  upgradeLevels: Record<string, number>;
  maxUnlockedDay: number;
  onBuyUpgrade: (item: UpgradeItem) => void;
  getUpgradeCost: (item: UpgradeItem) => number;
  onSelectDay: (day: number) => void;
}

export const ChannelBelowFold: React.FC<ChannelBelowFoldProps> = ({
  stage,
  lang,
  bits,
  bitsPerClick,
  bitsPerSec,
  subsPerMin,
  prestigeMult,
  upgrades,
  upgradeLevels,
  maxUnlockedDay,
  onBuyUpgrade,
  getUpgradeCost,
  onSelectDay,
}) => {
  const [tab, setTab] = useState<'all' | 'room' | 'stream' | 'spice'>('all');

  const filteredUpgrades = upgrades.filter(
    (u) => tab === 'all' || u.category === tab
  );

  return (
    <div className="p-3 sm:p-4 space-y-4">
      {/* Authentic Twitch Streamer Profile Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#18181b] border border-[#2f2f35] rounded-lg p-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="relative shrink-0">
            <img
              src={stage.avatar}
              alt={STREAMER_HANDLE}
              className="w-14 h-14 rounded-full object-cover ring-2 ring-[#eb0400]"
            />
            <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 bg-[#eb0400] text-white text-[9px] font-black px-1.5 rounded uppercase">
              LIVE
            </span>
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <h1 className="font-extrabold text-base text-white">{STREAMER_HANDLE}</h1>
              <CheckCircle2 className="w-4 h-4 text-[#9147ff] fill-[#9147ff]/20" />
              {prestigeMult > 1 && (
                <span className="bg-gradient-to-r from-[#ff2a7a] to-[#ff9f0a] text-white text-[10px] font-black px-2 py-0.5 rounded-full">
                  VIP PRESTIGE x{prestigeMult}
                </span>
              )}
            </div>
            <p className="text-xs sm:text-sm text-[#efeff1] font-medium line-clamp-1 mt-0.5">
              {stage.streamTitle[lang]}
            </p>
            <div className="flex items-center gap-1.5 flex-wrap mt-1">
              <span className="text-xs font-bold text-[#bf94ff]">{stage.category[lang]}</span>
              {stage.tags.map((t, idx) => (
                <span
                  key={idx}
                  className="bg-[#26262c] text-[#adadb8] text-[10px] font-semibold px-2 py-0.5 rounded-full"
                >
                  #{t[lang]}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Live Economy Rates Readout */}
        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <div className="bg-[#0e0e10] border border-[#2f2f35] px-3 py-1.5 rounded-md text-xs">
            <div className="text-[#adadb8] text-[10px] uppercase font-bold">
              {lang === 'ru' ? 'За тап' : 'Per Tap'}
            </div>
            <div className="text-[#bf94ff] font-black tabular-nums">
              +{formatCompact(bitsPerClick)} Bits
            </div>
          </div>

          <div className="bg-[#0e0e10] border border-[#2f2f35] px-3 py-1.5 rounded-md text-xs">
            <div className="text-[#adadb8] text-[10px] uppercase font-bold">
              {lang === 'ru' ? 'Авто-донат' : 'Auto Bits'}
            </div>
            <div className="text-[#00f593] font-black tabular-nums">
              +{formatCompact(bitsPerSec)}/s
            </div>
          </div>

          <div className="bg-[#0e0e10] border border-[#2f2f35] px-3 py-1.5 rounded-md text-xs">
            <div className="text-[#adadb8] text-[10px] uppercase font-bold">
              {lang === 'ru' ? 'Поток сабов' : 'Auto Subs'}
            </div>
            <div className="text-[#ffcf70] font-black tabular-nums">
              +{subsPerMin.toFixed(1)}/min
            </div>
          </div>
        </div>
      </div>

      {/* Quick Day / Pose Selector Strip (Days 1..10) */}
      <div className="bg-[#18181b] border border-[#2f2f35] rounded-lg p-3">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-extrabold uppercase tracking-wider text-[#efeff1] flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-[#ff388c]" />
            {lang === 'ru'
              ? 'Прогрессия раскрепощения (10 Дней / 10 Саб-голов)'
              : '10-Day Sub-Goal Progression'}
          </span>
          <span className="text-[11px] text-[#adadb8]">
            {lang === 'ru'
              ? 'Можно свободно переключать открытые дни'
              : 'Click any unlocked day to switch pose'}
          </span>
        </div>

        <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5">
          {Array.from({ length: 10 }, (_, idx) => idx + 1).map((d) => {
            const unlocked = d <= maxUnlockedDay;
            const active = d === stage.day;
            return (
              <button
                key={d}
                disabled={!unlocked}
                onClick={() => onSelectDay(d)}
                className={`py-1.5 rounded text-xs font-extrabold transition-all border ${
                  active
                    ? 'bg-gradient-to-r from-[#9147ff] to-[#ff388c] text-white border-white/50 shadow'
                    : unlocked
                    ? 'bg-[#26262c] hover:bg-[#32323c] text-[#efeff1] border-[#3d3d47]'
                    : 'bg-[#121215] text-[#53535f] border-[#222228] cursor-not-allowed'
                }`}
              >
                {unlocked ? (lang === 'ru' ? `Д${d}` : `D${d}`) : '🔒'}
              </button>
            );
          })}
        </div>
      </div>

      {/* Upgrades Shop ("Channel Points & Setup Upgrades") */}
      <div className="bg-[#18181b] border border-[#2f2f35] rounded-lg p-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <ShoppingBag className="w-4 h-4 text-[#bf94ff]" />
            <h2 className="text-sm font-extrabold uppercase tracking-wide text-white">
              {lang === 'ru'
                ? 'Прокачка комнаты, оборудования и раскрепощения'
                : 'Room, Gear & Boldness Upgrades'}
            </h2>
          </div>

          <div className="flex items-center gap-1 bg-[#0e0e10] p-1 rounded-md text-xs font-bold">
            {(
              [
                ['all', lang === 'ru' ? 'Все' : 'All'],
                ['room', lang === 'ru' ? '🪑 Комната' : '🪑 Room'],
                ['stream', lang === 'ru' ? '🎙️ Стрим' : '🎙️ Gear'],
                ['spice', lang === 'ru' ? '🔥 Соблазн' : '🔥 Spice'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                onClick={() => setTab(key)}
                className={`px-2.5 py-1 rounded transition-colors ${
                  tab === key ? 'bg-[#9147ff] text-white' : 'text-[#adadb8] hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-2.5">
          {filteredUpgrades.map((item) => {
            const level = upgradeLevels[item.id] || 0;
            const cost = getUpgradeCost(item);
            const dayLocked = maxUnlockedDay < item.unlockDay;
            const canBuy = !dayLocked && bits >= cost;

            return (
              <button
                key={item.id}
                disabled={!canBuy}
                onClick={() => onBuyUpgrade(item)}
                className={`text-left p-3 rounded-lg border transition-all flex flex-col justify-between gap-2 ${
                  dayLocked
                    ? 'bg-[#121215] border-[#222228] opacity-55 cursor-not-allowed'
                    : canBuy
                    ? 'bg-[#1f1f24] hover:bg-[#282436] border-[#3c3c46] hover:border-[#9147ff]'
                    : 'bg-[#16161a] border-[#26262c] opacity-80 cursor-not-allowed'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {item.propImage ? (
                      <img
                        src={item.propImage}
                        alt={item.name[lang]}
                        className="w-9 h-9 rounded bg-black/50 p-0.5 object-contain shrink-0"
                      />
                    ) : (
                      <span className="w-9 h-9 rounded bg-[#26262c] flex items-center justify-center text-lg shrink-0">
                        {item.icon}
                      </span>
                    )}
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-white truncate">
                        {item.name[lang]}
                      </div>
                      <div className="text-[11px] text-[#adadb8] line-clamp-2 leading-tight mt-0.5">
                        {dayLocked
                          ? lang === 'ru'
                            ? `Откроется на Дне ${item.unlockDay}`
                            : `Unlocks on Day ${item.unlockDay}`
                          : item.description[lang]}
                      </div>
                    </div>
                  </div>
                  <span className="bg-[#26262c] text-[#bf94ff] text-[10px] font-black px-1.5 py-0.5 rounded shrink-0">
                    Lv.{level}
                  </span>
                </div>

                <div className="flex items-center justify-between pt-1 border-t border-white/5 text-xs">
                  <span className="text-[11px] text-[#00f593] font-semibold flex items-center gap-1">
                    <TrendingUp className="w-3 h-3" />
                    {item.bitsPerClick ? `+${item.bitsPerClick}/tap` : ''}
                    {item.bitsPerSec ? ` +${item.bitsPerSec}/s` : ''}
                    {item.subsPerMin ? ` +${item.subsPerMin} sub/m` : ''}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded font-extrabold flex items-center gap-1 ${
                      canBuy
                        ? 'bg-[#9147ff] text-white'
                        : 'bg-[#26262c] text-[#8a8a96]'
                    }`}
                  >
                    <Zap className="w-3 h-3 fill-current" />
                    {formatCompact(cost)}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
