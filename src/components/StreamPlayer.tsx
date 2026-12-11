import React, { useState } from 'react';
import { Diamond, Eye, Flame, Gift, Heart, Sparkles, Trophy, Zap } from 'lucide-react';
import { DayStage, FloatingTap, HitZone, Language, WhaleQuest } from '../types/game';
import { formatCompact, formatDuration } from '../lib/format';

interface StreamPlayerProps {
  stage: DayStage;
  lang: Language;
  viewers: number;
  subs: number;
  corruption: number;
  combo: number;
  hypeTrainSec: number;
  streamUptimeSec: number;
  speechBubble: string | null;
  donationAlert: { user: string; amount: number; msg: string } | null;
  whaleQuest: (WhaleQuest & { progress: number; timeLeft: number }) | null;
  bonusDrop: { id: number; x: number; y: number; timeLeft: number } | null;
  onCollectBonusDrop: () => void;
  floatingTaps: FloatingTap[];
  ownedPropIds: string[];
  showHitboxes: boolean;
  setShowHitboxes: (v: boolean) => void;
  canUnlockNextDay: boolean;
  isMaxDay: boolean;
  onTapStage: (clientX: number, clientY: number, rect: DOMRect, zone: HitZone | null) => void;
  onTriggerSubGoal: () => void;
  giftSubCost: number;
  canAffordGiftSub: boolean;
  onGiftSub: (count: number) => void;
}

export const StreamPlayer: React.FC<StreamPlayerProps> = ({
  stage,
  lang,
  viewers,
  subs,
  corruption,
  combo,
  hypeTrainSec,
  streamUptimeSec,
  speechBubble,
  donationAlert,
  whaleQuest,
  bonusDrop,
  onCollectBonusDrop,
  floatingTaps,
  ownedPropIds,
  showHitboxes,
  setShowHitboxes,
  canUnlockNextDay,
  isMaxDay,
  onTapStage,
  onTriggerSubGoal,
  giftSubCost,
  canAffordGiftSub,
  onGiftSub,
}) => {
  const [squishZone, setSquishZone] = useState<string | null>(null);
  const [tapOrigin, setTapOrigin] = useState<{ x: number; y: number }>({ x: 50, y: 50 });
  const [flashWhite, setFlashWhite] = useState(false);

  const subProgressPct = Math.min(100, (subs / stage.subGoalTargetSubs) * 100);
  const corruptionPct = Math.min(100, corruption);

  const handlePointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    zone: HitZone | null
  ) => {
    e.stopPropagation();
    const container = e.currentTarget.closest('[data-webcam-stage]') as HTMLDivElement | null;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * 100;
    const relY = ((e.clientY - rect.top) / rect.height) * 100;

    setTapOrigin({ x: relX, y: relY });
    setSquishZone(zone?.id || 'body');
    setTimeout(() => setSquishZone(null), 135);

    onTapStage(e.clientX, e.clientY, rect, zone);
  };

  const handleSubGoalClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    setFlashWhite(true);
    setTimeout(() => setFlashWhite(false), 450);
    onTriggerSubGoal();
  };

  // Dynamic spring/jiggle transform based on hit zone + combo frenzy
  const getSceneTransform = () => {
    if (!squishZone) return 'scale(1.012)';
    if (squishZone === 'chest') return 'scale(1.048, 0.975) translateY(2px)';
    if (squishZone === 'hips') return 'scale(0.98, 1.045) translateY(-3px)';
    if (squishZone === 'head') return 'scale(1.03) rotate(-0.6deg)';
    return 'scale(1.028)';
  };

  return (
    <div
      data-webcam-stage
      onPointerDown={(e) => handlePointerDown(e, null)}
      className={`relative w-full aspect-video max-h-[64vh] bg-black overflow-hidden select-none cursor-pointer rounded-md border transition-all duration-300 ${
        hypeTrainSec > 0
          ? 'border-[#ff388c] shadow-[0_0_35px_rgba(255,56,140,0.45)]'
          : stage.vipMode
          ? 'border-[#ff2a7a]/50 shadow-[0_0_25px_rgba(255,42,122,0.2)]'
          : 'border-[#2f2f35]'
      }`}
      style={{ touchAction: 'manipulation' }}
    >
      {/* LAYER 0: Room background — fixed webcam perspective */}
      <img
        src={stage.roomBg}
        alt=""
        draggable={false}
        className="absolute inset-0 w-full h-full object-cover pointer-events-none"
      />

      {bonusDrop && (
        <button
          type="button"
          aria-label={lang === 'ru' ? 'Собрать бонусный дроп' : 'Collect bonus drop'}
          title={lang === 'ru' ? `Бонус исчезнет через ${bonusDrop.timeLeft} сек.` : `Bonus expires in ${bonusDrop.timeLeft}s`}
          onPointerDown={(event) => event.stopPropagation()}
          onClick={onCollectBonusDrop}
          style={{ left: `${bonusDrop.x}%`, top: `${bonusDrop.y}%` }}
          className="absolute z-30 -translate-x-1/2 -translate-y-1/2 w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-gradient-to-br from-[#fff2a8] via-[#ffcf70] to-[#ff8a00] text-[#48220a] border-2 border-white/90 shadow-[0_0_35px_rgba(255,207,112,0.9)] flex items-center justify-center animate-bounce hover:scale-110 transition-transform focus-visible:outline-white"
        >
          <span className="flex flex-col items-center leading-none">
            <Diamond className="w-6 h-6 fill-current" />
            <span className="text-[8px] font-black uppercase tracking-tight">
              {lang === 'ru' ? 'БОНУС' : 'BONUS'}
            </span>
          </span>
          <span className="absolute -bottom-2 -right-2 min-w-5 rounded-full bg-[#18181b] border border-[#ffcf70] px-1 py-0.5 text-[9px] font-black text-[#ffcf70]">
            {bonusDrop.timeLeft}
          </span>
        </button>
      )}

      {/* LAYER 1: Alisha + chair as one cutout. Stage her behind the desk, with face/torso close to webcam. */}
      <div
        className="absolute inset-0 w-full h-full will-change-transform animate-breathe pointer-events-none"
        style={{ transformOrigin: `${tapOrigin.x}% ${tapOrigin.y}%` }}
      >
        {stage.day === 1 ? (
          <img
            src="/assets/heroine/day01_shy_style_cutout.webp"
            alt="Alisha, shy on her first stream"
            draggable={false}
            className="absolute left-1/2 bottom-0 h-[96%] w-auto max-w-none object-contain transition-transform duration-100 ease-out"
            style={{
              transform: `translateX(-50%) ${getSceneTransform()}`,
              transformOrigin: '50% 50%',
            }}
          />
        ) : (
          <picture>
            <source srcSet={stage.image} type="image/webp" />
            <img
              src={stage.fallbackImage}
              alt={`Day ${stage.day}`}
              draggable={false}
              className="w-full h-full object-cover transition-transform duration-100 ease-out"
              style={{
                transform: getSceneTransform(),
                transformOrigin: `${tapOrigin.x}% ${tapOrigin.y}%`,
                filter:
                  hypeTrainSec > 0
                    ? 'saturate(1.28) contrast(1.06) brightness(1.05)'
                    : corruptionPct > 75
                    ? 'saturate(1.14) brightness(1.02)'
                    : 'none',
              }}
            />
          </picture>
        )}
      </div>

      {/* LAYER 1.5: Foreground desk lip from the room plate; keeps Alisha's shoes/legs behind the desk edge */}
      {stage.day === 1 && (
        <img
          src="/assets/rooms/canon_desk_foreground.webp"
          alt=""
          draggable={false}
          className="absolute bottom-0 left-0 z-10 w-full h-auto pointer-events-none"
        />
      )}

      {/* LAYER 2: Foreground OBS ASMR Desk Rig (Studio Mic + RGB StreamDeck when bought/unlocked) */}
      {(ownedPropIds.includes('asmr_mic') && stage.day !== 6 && stage.day !== 9 && stage.day !== 7) && (
        <img
          src="/assets/furniture/desk_asmr_rig.webp"
          alt="ASMR Desk Rig"
          draggable={false}
          className="absolute bottom-8 right-0 w-[44%] max-w-[340px] object-contain pointer-events-none z-15 drop-shadow-[0_6px_18px_rgba(0,0,0,0.8)] opacity-95"
        />
      )}

      {/* Subtle Blush / Arousal Pink Vignette as Corruption grows */}
      <div
        className="absolute inset-0 pointer-events-none transition-opacity duration-500"
        style={{
          opacity: (corruptionPct / 100) * 0.42 + (hypeTrainSec > 0 ? 0.25 : 0),
          background:
            'radial-gradient(circle at 50% 45%, transparent 45%, rgba(255, 42, 122, 0.42) 100%)',
        }}
      />

      {/* Camera Flash on Sub-Goal Transition */}
      {flashWhite && (
        <div className="absolute inset-0 bg-white z-50 pointer-events-none animate-ping opacity-80" />
      )}

      {/* Interactive Physics Hit-Zones (Head / Chest / Hips) */}
      {stage.hitZones.map((zone) => {
        const isQuestTarget = whaleQuest && whaleQuest.targetZone === zone.id;
        return (
          <div
            key={zone.id}
            onPointerDown={(e) => handlePointerDown(e, zone)}
            style={{
              top: `${zone.bounds.top}%`,
              left: `${zone.bounds.left}%`,
              width: `${zone.bounds.width}%`,
              height: `${zone.bounds.height}%`,
            }}
            className={`absolute z-10 rounded-2xl transition-all duration-150 group ${
              showHitboxes || isQuestTarget
                ? 'border-2 border-dashed border-[#ff388c]/80 bg-[#ff388c]/15 animate-pulse'
                : 'hover:bg-white/[0.03]'
            }`}
          >
            {(showHitboxes || isQuestTarget) && (
              <span className="absolute -top-6 left-1/2 -translate-x-1/2 whitespace-nowrap bg-black/85 text-[#ff85b8] border border-[#ff388c]/60 px-2 py-0.5 rounded text-[10px] font-bold pointer-events-none">
                {zone.emoji} {zone.label[lang]}
              </span>
            )}
          </div>
        );
      })}

      {/* TOP LEFT: Authentic Twitch LIVE HUD + Day Indicator + Viewers */}
      <div className="absolute top-3 left-3 z-20 flex flex-wrap items-center gap-2 pointer-events-none">
        <span className="bg-[#eb0400] text-white text-[11px] font-extrabold px-2 py-0.5 rounded uppercase tracking-wider flex items-center gap-1.5 shadow">
          <span className="w-1.5 h-1.5 rounded-full bg-white animate-ping" />
          LIVE
        </span>

        <span className="bg-black/75 backdrop-blur-md text-white text-xs font-bold px-2.5 py-0.5 rounded border border-white/15">
          {lang === 'ru' ? `ДЕНЬ ${stage.day} / 10` : `DAY ${stage.day} / 10`}
        </span>

        <span className="bg-black/75 backdrop-blur-md text-[#ff85b8] text-xs font-semibold px-2.5 py-0.5 rounded border border-[#ff388c]/30 hidden sm:inline-block">
          {stage.moodBadge[lang]}
        </span>

        <span className="bg-black/75 backdrop-blur-md text-[#efeff1] text-xs font-semibold px-2 py-0.5 rounded flex items-center gap-1">
          <Eye className="w-3.5 h-3.5 text-[#ff4a4a]" />
          <span className="tabular-nums">{formatCompact(viewers)}</span>
        </span>

        <span className="bg-black/65 text-[#adadb8] text-[11px] font-mono px-2 py-0.5 rounded hidden md:inline-block">
          {formatDuration(streamUptimeSec)}
        </span>
      </div>

      {/* TOP RIGHT: Combo Counter + Hitbox Toggle */}
      <div className="absolute top-3 right-3 z-20 flex items-center gap-2">
        {combo >= 3 && (
          <div
            className={`px-2.5 py-1 rounded-full font-black text-xs flex items-center gap-1 shadow-lg pointer-events-none ${
              hypeTrainSec > 0
                ? 'bg-gradient-to-r from-[#ff2a7a] to-[#ff9f0a] text-white scale-110 animate-bounce'
                : 'bg-[#9147ff] text-white'
            }`}
          >
            <Zap className="w-3.5 h-3.5 fill-current" />
            <span>COMBO x{combo}</span>
          </div>
        )}

        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            setShowHitboxes(!showHitboxes);
          }}
          className={`px-2 py-1 rounded text-[11px] font-bold backdrop-blur-md border transition-colors ${
            showHitboxes
              ? 'bg-[#ff388c] text-white border-white/40'
              : 'bg-black/65 text-[#adadb8] hover:text-white border-white/15'
          }`}
        >
          {lang === 'ru' ? '🎯 Зоны' : '🎯 Zones'}
        </button>
      </div>

      {/* HYPE TRAIN BANNER */}
      {hypeTrainSec > 0 && (
        <div className="absolute top-12 left-1/2 -translate-x-1/2 z-30 bg-gradient-to-r from-[#9147ff] via-[#ff2a7a] to-[#ff9f0a] text-white px-4 py-1 rounded-full text-xs font-black tracking-wide shadow-[0_0_25px_rgba(255,42,122,0.8)] flex items-center gap-2 pointer-events-none animate-pulse">
          <Flame className="w-4 h-4 fill-yellow-300 text-yellow-200" />
          <span>
            {lang === 'ru'
              ? `ПАРОВОЗИК ХАЙПА x4 ДОХОД! (${hypeTrainSec.toFixed(0)}с)`
              : `TWITCH HYPE TRAIN x4 INCOME! (${hypeTrainSec.toFixed(0)}s)`}
          </span>
        </div>
      )}

      {/* WHALE CHALLENGE MINI-GAME OVERLAY */}
      {whaleQuest && (
        <div className="absolute top-12 right-3 z-30 w-64 bg-gradient-to-br from-[#1f1329]/95 to-[#120d18]/95 backdrop-blur-md border-2 border-[#ff9f0a] rounded-lg p-2.5 shadow-[0_0_24px_rgba(255,159,10,0.4)] pointer-events-none">
          <div className="flex items-center justify-between text-[11px] font-extrabold text-[#ffcf70] mb-1">
            <span className="flex items-center gap-1">
              <Trophy className="w-3.5 h-3.5 text-[#ff9f0a]" />
              {whaleQuest.donorName}
            </span>
            <span className="bg-[#ff9f0a]/20 px-1.5 py-0.5 rounded font-mono">
              {whaleQuest.timeLeft.toFixed(1)}s
            </span>
          </div>
          <p className="text-xs font-bold text-white leading-snug mb-1.5">
            {whaleQuest.title[lang]}
          </p>
          <div className="w-full h-2 bg-black/60 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-[#ff9f0a] to-[#ff2a7a] transition-all duration-100"
              style={{
                width: `${Math.min(100, (whaleQuest.progress / whaleQuest.targetTaps) * 100)}%`,
              }}
            />
          </div>
          <div className="flex justify-between text-[10px] text-[#adadb8] mt-1 font-semibold">
            <span>
              {whaleQuest.progress} / {whaleQuest.targetTaps}
            </span>
            <span className="text-[#00f593]">+{whaleQuest.rewardSubs} Subs!</span>
          </div>
        </div>
      )}

      {/* DONATION / SUB ALERT POPUP (OBS StreamElements style) */}
      {donationAlert && (
        <div className="absolute top-14 left-1/2 z-30 w-[88%] max-w-md bg-[#18181b]/90 backdrop-blur-md border-2 border-[#9147ff] rounded-xl px-4 py-2.5 text-center shadow-2xl pointer-events-none animate-alertPop">
          <div className="text-xs font-black text-[#ffcf70] flex items-center justify-center gap-1.5">
            <Gift className="w-4 h-4 text-[#ff388c]" />
            <span>{donationAlert.user}</span>
            <span className="text-[#bf94ff]">• {formatCompact(donationAlert.amount)} Bits!</span>
          </div>
          <p className="text-xs text-white mt-0.5 font-medium italic">«{donationAlert.msg}»</p>
        </div>
      )}

      {/* DIEGETIC OBS PROPS OVERLAYS (Bought in Shop: Ring Light,VIP Crown) */}
      <div className="absolute bottom-24 left-3 z-20 flex flex-col gap-1.5 pointer-events-none">
        {ownedPropIds.includes('ring_light') && (
          <img
            src="/assets/props/ring_light.png"
            alt="Ring Light"
            className="w-10 h-10 sm:w-12 sm:h-12 object-contain drop-shadow-[0_0_10px_rgba(255,56,140,0.7)]"
          />
        )}
        {ownedPropIds.includes('vip_telegram') && (
          <img
            src="/assets/props/whale_crown.png"
            alt="VIP Club"
            className="w-10 h-10 sm:w-12 sm:h-12 object-contain drop-shadow-[0_0_12px_rgba(255,159,10,0.85)]"
          />
        )}
      </div>

      {/* STREAMER LIVE SPEECH BUBBLE */}
      {speechBubble && (
        <div className="absolute bottom-24 left-1/2 -translate-x-1/2 z-30 max-w-[86%] sm:max-w-lg bg-black/85 backdrop-blur-md border border-[#ff388c]/70 text-white px-4 py-2 rounded-2xl shadow-[0_6px_28px_rgba(0,0,0,0.75)] pointer-events-none">
          <p className="text-xs sm:text-sm font-semibold text-center leading-snug">
            <span className="text-[#ff69b4] font-bold mr-1.5">Алиша:</span>
            {speechBubble}
          </p>
        </div>
      )}

      {/* FLOATING TAP PARTICLES (+Bits, Hearts, Crits) */}
      {floatingTaps.map((ft) => (
        <div
          key={ft.id}
          style={{ left: ft.x, top: ft.y }}
          className="absolute z-40 pointer-events-none animate-floatUp flex flex-col items-center"
        >
          <span
            className={`font-black drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)] whitespace-nowrap ${
              ft.isMegaCrit
                ? 'text-xl sm:text-2xl text-[#ffcf70] scale-125'
                : ft.isCrit
                ? 'text-base sm:text-lg text-[#ff4a8d]'
                : 'text-sm sm:text-base text-white'
            }`}
          >
            {ft.emoji} {ft.valueText}
          </span>
          {ft.subText && (
            <span className="text-[10px] font-extrabold text-[#bf94ff] bg-black/70 px-1.5 rounded">
              {ft.subText}
            </span>
          )}
        </div>
      ))}

      {/* BOTTOM OBS OVERLAY: SUB-GOAL + SHYNESS/CORRUPTION METER + GIFT SUB + UNLOCK BUTTON */}
      <div
        onPointerDown={(e) => e.stopPropagation()}
        className="absolute bottom-0 inset-x-0 z-30 bg-gradient-to-t from-black/95 via-black/80 to-transparent pt-6 pb-2.5 px-3 flex flex-col gap-2"
      >
        <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-end">
          {/* Sub-Goal Bar */}
          <div className="md:col-span-6">
            <div className="flex items-center justify-between text-[11px] font-bold mb-1">
              <span className="text-white truncate pr-2 flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5 text-[#ffcf70] shrink-0" />
                <span className="truncate">{stage.subGoalTitle[lang]}</span>
              </span>
              <span className="text-[#ffcf70] font-extrabold shrink-0 tabular-nums">
                {formatCompact(subs)} / {formatCompact(stage.subGoalTargetSubs)} Subs
              </span>
            </div>
            <div className="w-full h-2.5 bg-white/15 rounded-full overflow-hidden border border-white/15">
              <div
                className="h-full bg-gradient-to-r from-[#9147ff] via-[#ff388c] to-[#ff9f0a] transition-all duration-300"
                style={{ width: `${subProgressPct}%` }}
              />
            </div>
            {subs >= stage.subGoalTargetSubs && !canUnlockNextDay && (
              <p className="mt-1 text-[10px] font-semibold text-[#ffcf70]">
                {lang === 'ru'
                  ? `Саб-гол собран — нужно ещё ${Math.max(0, stage.corruptionRequired - Math.floor(corruptionPct))}% раскрепощения.`
                  : `Sub-goal reached — ${Math.max(0, stage.corruptionRequired - Math.floor(corruptionPct))}% more boldness needed.`}
              </p>
            )}
          </div>

          {/* Shyness -> Lust / Uninhibited Meter */}
          <div className="md:col-span-3">
            <div className="flex items-center justify-between text-[11px] font-bold mb-1">
              <span className="text-[#ff85b8] flex items-center gap-1">
                <Heart className="w-3 h-3 fill-[#ff388c] text-[#ff388c]" />
                {lang === 'ru'
                  ? stage.day <= 4
                    ? 'Раскрепощение'
                    : 'Азарт / Страсть'
                  : 'Boldness'}
              </span>
              <span className="text-white tabular-nums">{Math.floor(corruptionPct)}%</span>
            </div>
            <div className="w-full h-2.5 bg-white/15 rounded-full overflow-hidden border border-white/15">
              <div
                className="h-full bg-gradient-to-r from-[#ff69b4] to-[#ff0055] transition-all duration-200"
                style={{ width: `${corruptionPct}%` }}
              />
            </div>
          </div>

          {/* Right CTA: Gift Sub OR Execute Sub-Goal Pose! */}
          <div className="md:col-span-3 flex items-center justify-end gap-1.5">
            {canUnlockNextDay ? (
              <button
                onClick={handleSubGoalClick}
                className="w-full py-1.5 px-3 rounded-md font-black text-xs uppercase tracking-wide bg-gradient-to-r from-[#ff2a7a] via-[#ff9f0a] to-[#ff2a7a] text-white shadow-[0_0_22px_rgba(255,42,122,0.9)] animate-pulse hover:scale-[1.03] transition-transform"
              >
                {isMaxDay
                  ? lang === 'ru'
                    ? '👑 МЕГА-ПРЕСТИЖ x2!'
                    : '👑 OVERDRIVE x2!'
                  : lang === 'ru'
                  ? `🔥 САБ-ГОЛ! ДЕНЬ ${stage.day + 1} →`
                  : `🔥 UNLOCK DAY ${stage.day + 1} →`}
              </button>
            ) : (
              <button
                onClick={() => onGiftSub(1)}
                disabled={!canAffordGiftSub}
                className={`w-full py-1.5 px-2.5 rounded-md font-bold text-xs flex items-center justify-center gap-1.5 transition-all ${
                  canAffordGiftSub
                    ? 'bg-[#9147ff] hover:bg-[#772ce8] text-white shadow'
                    : 'bg-[#26262c] text-[#7a7a85] cursor-not-allowed'
                }`}
              >
                <Gift className="w-3.5 h-3.5" />
                <span>
                  {lang === 'ru' ? '+1 Сабка' : '+1 Gift Sub'} ({formatCompact(giftSubCost)})
                </span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
