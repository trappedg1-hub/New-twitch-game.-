import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import {
  CHAT_COLORS,
  CHAT_USERNAMES,
  DAY_STAGES,
  TEASE_ACTIONS,
  UPGRADES,
  WHALE_QUEST_TEMPLATES,
} from './data/gameContent';
import {
  ChatMessage,
  DayStage,
  FloatingTap,
  HitZone,
  Language,
  TeaseAction,
  UpgradeItem,
  WhaleQuest,
} from './types/game';
import { soundEngine } from './lib/soundEngine';
import { formatCompact } from './lib/format';
import { TwitchNavbar } from './components/TwitchNavbar';
import { StreamPlayer } from './components/StreamPlayer';
import { TwitchChat } from './components/TwitchChat';
import { ChannelBelowFold } from './components/ChannelBelowFold';
import { PoseGalleryModal, UnlockCelebrationModal } from './components/Modals';

const SAVE_KEY = 'alisha_twitch_clicker_save_v1';

interface SavedState {
  bits: number;
  subs: number;
  currentDay: number;
  maxUnlockedDay: number;
  corruption: number;
  prestigeMult: number;
  upgradeLevels: Record<string, number>;
  lang: Language;
}

function loadSavedState(): SavedState | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as SavedState;
  } catch {
    return null;
  }
}

export function App() {
  const initial = useMemo(() => loadSavedState(), []);

  const [lang, setLang] = useState<Language>(initial?.lang || 'ru');
  const [muted, setMuted] = useState(false);

  const [bits, setBits] = useState<number>(initial?.bits ?? 0);
  const [subs, setSubs] = useState<number>(initial?.subs ?? 0);
  const [currentDay, setCurrentDay] = useState<number>(initial?.currentDay ?? 1);
  const [maxUnlockedDay, setMaxUnlockedDay] = useState<number>(initial?.maxUnlockedDay ?? 1);
  const [corruption, setCorruption] = useState<number>(initial?.corruption ?? 0);
  const [prestigeMult, setPrestigeMult] = useState<number>(initial?.prestigeMult ?? 1);
  const [upgradeLevels, setUpgradeLevels] = useState<Record<string, number>>(
    initial?.upgradeLevels ?? {}
  );

  // Dynamic Transient Gameplay States
  const [combo, setCombo] = useState(0);
  const [hypeTrainSec, setHypeTrainSec] = useState(0);
  const [streamUptimeSec, setStreamUptimeSec] = useState(142);
  const [viewerJitter, setViewerJitter] = useState(0);
  const [showHitboxes, setShowHitboxes] = useState(false);

  const [speechBubble, setSpeechBubble] = useState<string | null>(null);
  const [donationAlert, setDonationAlert] = useState<{
    user: string;
    amount: number;
    msg: string;
  } | null>(null);

  const [whaleQuest, setWhaleQuest] = useState<
    (WhaleQuest & { progress: number; timeLeft: number }) | null
  >(null);

  const [floatingTaps, setFloatingTaps] = useState<FloatingTap[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [cooldowns, setCooldowns] = useState<Record<string, number>>({});

  const [galleryOpen, setGalleryOpen] = useState(false);
  const [celebrationStage, setCelebrationStage] = useState<DayStage | null>(null);

  const lastTapAtRef = useRef<number>(0);
  const speechTimeoutRef = useRef<number | null>(null);
  const subFractionRef = useRef<number>(0);

  const stage: DayStage = useMemo(
    () => DAY_STAGES.find((d) => d.day === currentDay) || DAY_STAGES[0],
    [currentDay]
  );

  // Derived economy stats
  const economy = useMemo(() => {
    let clickBase = 2 + (maxUnlockedDay - 1) * 4;
    let passiveBits = 0;
    let subsPerMin = 0.25 * maxUnlockedDay;
    let critBonus = 0.08;
    let corruptionMult = 1;

    for (const up of UPGRADES) {
      const lvl = upgradeLevels[up.id] || 0;
      if (lvl <= 0) continue;
      if (up.bitsPerClick) clickBase += up.bitsPerClick * lvl;
      if (up.bitsPerSec) passiveBits += up.bitsPerSec * lvl;
      if (up.subsPerMin) subsPerMin += up.subsPerMin * lvl;
      if (up.critChanceBonus) critBonus += up.critChanceBonus * lvl;
      if (up.corruptionMult) corruptionMult += up.corruptionMult * lvl;
    }

    const hypeMult = hypeTrainSec > 0 ? 4 : 1;
    const comboMult = combo >= 25 ? 2.5 : combo >= 12 ? 1.75 : combo >= 5 ? 1.3 : 1;
    const totalMult = prestigeMult * hypeMult;

    return {
      bitsPerClick: Math.max(1, Math.round(clickBase * totalMult * comboMult)),
      bitsPerSec: Math.round(passiveBits * totalMult),
      subsPerMin: subsPerMin * (hypeTrainSec > 0 ? 2.5 : 1) * prestigeMult,
      critChance: Math.min(0.65, critBonus),
      corruptionMult,
    };
  }, [upgradeLevels, maxUnlockedDay, hypeTrainSec, combo, prestigeMult]);

  const ownedPropIds = useMemo(
    () => UPGRADES.filter((u) => u.propImage && (upgradeLevels[u.id] || 0) > 0).map((u) => u.id),
    [upgradeLevels]
  );

  const showStreamerLine = useCallback((text: string, duration = 3600) => {
    setSpeechBubble(text);
    if (speechTimeoutRef.current) {
      window.clearTimeout(speechTimeoutRef.current);
    }
    speechTimeoutRef.current = window.setTimeout(() => {
      setSpeechBubble(null);
    }, duration);
  }, []);

  const pushChatMessage = useCallback((msg: Omit<ChatMessage, 'id'>) => {
    setMessages((prev) => {
      const next = [
        ...prev,
        { ...msg, id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}` },
      ];
      return next.length > 55 ? next.slice(next.length - 55) : next;
    });
  }, []);

  // Show intro bubble when day changes
  useEffect(() => {
    showStreamerLine(stage.streamerIntro[lang], 4800);
  }, [stage, lang, showStreamerLine]);

  // Preload next day's scene image for zero-latency Sub-Goal transition
  useEffect(() => {
    const nextStage = DAY_STAGES.find((d) => d.day === currentDay + 1);
    if (nextStage) {
      const img = new Image();
      img.src = nextStage.image;
    }
  }, [currentDay]);

  // Persist save to localStorage every 2.5s
  useEffect(() => {
    const timer = window.setInterval(() => {
      const savePayload: SavedState = {
        bits,
        subs,
        currentDay,
        maxUnlockedDay,
        corruption,
        prestigeMult,
        upgradeLevels,
        lang,
      };
      try {
        localStorage.setItem(SAVE_KEY, JSON.stringify(savePayload));
      } catch {
        // ignore quota errors
      }
    }, 2500);
    return () => window.clearInterval(timer);
  }, [bits, subs, currentDay, maxUnlockedDay, corruption, prestigeMult, upgradeLevels, lang]);

  // Main 200ms Game Loop (Passive income, Hype Train, Combo decay, Cooldowns, Whale Quest timer)
  useEffect(() => {
    const tickMs = 200;
    const dt = tickMs / 1000;

    const interval = window.setInterval(() => {
      // Passive bits
      if (economy.bitsPerSec > 0) {
        setBits((b) => b + economy.bitsPerSec * dt);
      }

      // Passive subs accumulation
      if (economy.subsPerMin > 0) {
        subFractionRef.current += (economy.subsPerMin / 60) * dt;
        if (subFractionRef.current >= 1) {
          const whole = Math.floor(subFractionRef.current);
          subFractionRef.current -= whole;
          setSubs((s) => s + whole);
        }
      }

      // Combo decay after 1.9s of inactivity
      if (Date.now() - lastTapAtRef.current > 1900) {
        setCombo((c) => (c > 0 ? Math.max(0, c - 1) : 0));
      }

      // Hype Train countdown
      setHypeTrainSec((h) => (h > 0 ? Math.max(0, h - dt) : 0));

      // Action cooldowns
      setCooldowns((prev) => {
        let changed = false;
        const next: Record<string, number> = {};
        for (const k of Object.keys(prev)) {
          if (prev[k] > 0) {
            changed = true;
            const v = Math.max(0, prev[k] - dt);
            if (v > 0) next[k] = v;
          }
        }
        return changed ? next : prev;
      });

      // Whale Quest countdown
      setWhaleQuest((q) => {
        if (!q) return null;
        const nextTime = q.timeLeft - dt;
        if (nextTime <= 0) {
          return null;
        }
        return { ...q, timeLeft: nextTime };
      });
    }, tickMs);

    return () => window.clearInterval(interval);
  }, [economy.bitsPerSec, economy.subsPerMin]);

  // 1s Uptime + Viewer Jitter + Ambient Chat Simulator + Random Donations + Whale Quests
  useEffect(() => {
    const timer = window.setInterval(() => {
      setStreamUptimeSec((s) => s + 1);
      setViewerJitter(Math.floor((Math.random() - 0.45) * Math.max(4, stage.viewerBase * 0.06)));

      // Ambient Twitch chat messages (faster during Hype Train!)
      const chatProb = hypeTrainSec > 0 ? 0.92 : 0.58;
      if (Math.random() < chatProb) {
        const lineObj = stage.chatPool[Math.floor(Math.random() * stage.chatPool.length)];
        const user = CHAT_USERNAMES[Math.floor(Math.random() * CHAT_USERNAMES.length)];
        const color = CHAT_COLORS[Math.floor(Math.random() * CHAT_COLORS.length)];
        const badges: ChatMessage['badges'] = [];
        if (Math.random() < 0.25) badges.push('sub');
        if (Math.random() < 0.08) badges.push('vip');

        pushChatMessage({
          username: user,
          color,
          badges,
          text: hypeTrainSec > 0 && Math.random() < 0.45 ? 'HYPE BOOBA HYPE 🔥🔥' : lineObj[lang],
        });
      }

      // Occasional organic viewer donation
      if (Math.random() < 0.065) {
        const don = stage.donatePool[Math.floor(Math.random() * stage.donatePool.length)];
        const scaledAmt = Math.max(20, Math.round(don.amount * 0.35 * prestigeMult));
        setBits((b) => b + scaledAmt);
        soundEngine.playCash();
        setDonationAlert({
          user: don.user,
          amount: scaledAmt,
          msg: don.msg[lang],
        });
        setTimeout(() => setDonationAlert(null), 3500);
        pushChatMessage({
          username: don.user,
          color: '#ffcf70',
          badges: ['whale'],
          text: don.msg[lang],
          isDonation: true,
          donationAmount: scaledAmt,
        });
      }

      // Spawn Whale Speed-Tap Mini-Challenge ~every 35-45 seconds if none active
      setWhaleQuest((curr) => {
        if (curr || Math.random() > 0.032) return curr;
        const tpl =
          WHALE_QUEST_TEMPLATES[Math.floor(Math.random() * WHALE_QUEST_TEMPLATES.length)];
        const rewardSubs = Math.max(3, Math.ceil(stage.subGoalTargetSubs * 0.16));
        const rewardBits = Math.max(80, economy.bitsPerClick * 35);
        soundEngine.playHeartbeat();
        return {
          ...tpl,
          id: `wq-${Date.now()}`,
          rewardSubs,
          rewardBits,
          progress: 0,
          timeLeft: tpl.durationSec,
        };
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [stage, lang, hypeTrainSec, prestigeMult, economy.bitsPerClick, pushChatMessage]);

  // Handle Tapping Streamer / Specific Physics Zone
  const handleTapStage = useCallback(
    (clientX: number, clientY: number, rect: DOMRect, zone: HitZone | null) => {
      lastTapAtRef.current = Date.now();

      const nextCombo = combo + 1;
      setCombo(nextCombo);

      // Trigger Twitch Hype Train at 25x Combo!
      if (nextCombo === 25 && hypeTrainSec <= 0) {
        setHypeTrainSec(14);
        soundEngine.playHypeTrainStart();
        pushChatMessage({
          username: 'StreamElements',
          color: '#ff388c',
          badges: ['mod'],
          isSubEvent: true,
          text:
            lang === 'ru'
              ? '🚂 ПАРОВОЗИК ХАЙПА ЗАПУЩЕН! ДОХОД x4 НА 14 СЕКУНД!'
              : '🚂 HYPE TRAIN STARTED! x4 INCOME FOR 14 SECONDS!',
        });
      }

      const zoneCrit = zone ? zone.critBonus : 0;
      const roll = Math.random();
      const isMegaCrit = roll < 0.015;
      const isCrit = !isMegaCrit && roll < economy.critChance + zoneCrit;

      const mult = isMegaCrit ? 12 : isCrit ? 3.5 : 1;
      const earnedBits = Math.max(1, Math.round(economy.bitsPerClick * mult));

      // Corruption / Shyness melting gain
      const baseCorr = (zone ? zone.corruptionGain : 1.5) * economy.corruptionMult;
      const nextCorruption = Math.min(100, corruption + baseCorr * 0.45);

      setBits((b) => b + earnedBits);
      setCorruption(nextCorruption);

      // Small chance on crit to inspire a viewer in chat to subscribe organically!
      let bonusSub = 0;
      if (isMegaCrit || (isCrit && Math.random() < 0.28)) {
        bonusSub = Math.max(1, Math.ceil(stage.subGoalTargetSubs * 0.025));
        setSubs((s) => s + bonusSub);
      }

      // Sound: crisp synth pop + non-verbal anime sigh/gasp on zone crits
      soundEngine.playTapSynth(isCrit, isMegaCrit, stage.day);
      if (isMegaCrit || (zone && (isCrit || Math.random() < 0.22))) {
        soundEngine.playVocalReaction(stage.day, isMegaCrit);
      }

      // Streamer speech reaction
      if (zone && (isCrit || Math.random() < 0.16)) {
        const reactPool = zone.reactions;
        const chosen = reactPool[Math.floor(Math.random() * reactPool.length)];
        showStreamerLine(chosen[lang], 2800);
      } else if (Math.random() < 0.08) {
        const q = stage.tapQuotes[Math.floor(Math.random() * stage.tapQuotes.length)];
        showStreamerLine(q[lang], 2800);
      }

      // Whale Quest Progress Check
      setWhaleQuest((wq) => {
        if (!wq) return null;
        const matchesZone = wq.targetZone === 'any' || (zone && zone.id === wq.targetZone);
        if (!matchesZone) return wq;
        const newProg = wq.progress + 1;
        if (newProg >= wq.targetTaps) {
          // Quest Completed!
          setBits((b) => b + wq.rewardBits);
          setSubs((s) => s + wq.rewardSubs);
          setCorruption((c) => Math.min(100, c + wq.rewardCorruption));
          soundEngine.playSubGoalUnlock();
          confetti({ particleCount: 55, spread: 65, origin: { y: 0.6 } });
          pushChatMessage({
            username: wq.donorName,
            color: '#ff9f0a',
            badges: ['whale'],
            isDonation: true,
            donationAmount: wq.rewardBits,
            text:
              lang === 'ru'
                ? `ЧЕЛЛЕНДЖ ВЫПОЛНЕН! Закидываю +${wq.rewardSubs} подарочных сабок! 🔥👑`
                : `CHALLENGE COMPLETED! Dropping +${wq.rewardSubs} Gift Subs! 🔥👑`,
          });
          return null;
        }
        return { ...wq, progress: newProg };
      });

      // Floating Tap Particle
      const x = clientX - rect.left + (Math.random() * 24 - 12);
      const y = clientY - rect.top - 10;
      const tapId = Date.now() + Math.random();

      const particle: FloatingTap = {
        id: tapId,
        x,
        y,
        valueText: `+${formatCompact(earnedBits)}`,
        subText: bonusSub > 0 ? `+${bonusSub} SUB!` : isMegaCrit ? 'MEGA CRIT!' : undefined,
        emoji: isMegaCrit ? '💎' : zone ? zone.emoji : '💜',
        isCrit,
        isMegaCrit,
      };

      setFloatingTaps((prev) => [...prev.slice(-18), particle]);
      window.setTimeout(() => {
        setFloatingTaps((prev) => prev.filter((p) => p.id !== tapId));
      }, 950);
    },
    [
      combo,
      hypeTrainSec,
      economy,
      corruption,
      stage,
      lang,
      pushChatMessage,
      showStreamerLine,
    ]
  );

  // Gift Subs directly with Bits
  const handleGiftSubs = (count: number) => {
    const totalCost = stage.giftSubCostBits * count;
    if (bits < totalCost) return;
    setBits((b) => b - totalCost);
    setSubs((s) => s + count);
    setCorruption((c) => Math.min(100, c + count * 4.5));
    soundEngine.playCash();

    pushChatMessage({
      username: lang === 'ru' ? 'Вы (Топ-Симп)' : 'You (Top Simp)',
      color: '#ff388c',
      badges: ['player', 'vip'],
      isSubEvent: true,
      text:
        lang === 'ru'
          ? `подарил(а) ${count} подписок каналу ради Саб-Гола! 🎁`
          : `gifted ${count} Tier-1 Subs toward the Sub-Goal! 🎁`,
    });
  };

  // Tease / Provoke Action from Chat
  const handleUseTease = (action: TeaseAction) => {
    if (bits < action.costBits || (cooldowns[action.id] || 0) > 0) return;
    setBits((b) => b - action.costBits);
    setCorruption((c) => Math.min(100, c + action.corruptionGain));
    setSubs((s) => s + action.subsBonus);
    setCooldowns((prev) => ({ ...prev, [action.id]: action.cooldownSec }));

    soundEngine.playSpecificClip(action.sfx, 0.52);
    showStreamerLine(action.streamerReaction[lang], 4200);

    pushChatMessage({
      username: lang === 'ru' ? 'Вы' : 'You',
      color: '#ff2a7a',
      badges: ['player', 'whale'],
      text: action.chatSpamText[lang],
    });
  };

  // Unlock Next Day / Execute Sub-Goal!
  const canUnlockNextDay =
    subs >= stage.subGoalTargetSubs &&
    (currentDay < maxUnlockedDay || corruption >= 50 || currentDay === 10);

  const handleTriggerSubGoal = () => {
    if (subs < stage.subGoalTargetSubs) return;

    soundEngine.playSubGoalUnlock();
    confetti({
      particleCount: 110,
      spread: 85,
      origin: { y: 0.55 },
    });

    if (currentDay < 10) {
      const nextDay = currentDay + 1;
      const unlockedStage = DAY_STAGES.find((d) => d.day === nextDay)!;
      setCurrentDay(nextDay);
      setMaxUnlockedDay((m) => Math.max(m, nextDay));
      setCorruption(0);
      setCelebrationStage(unlockedStage);

      pushChatMessage({
        username: 'Twitch_Alerts',
        color: '#00f593',
        badges: ['mod'],
        isSubEvent: true,
        text:
          lang === 'ru'
            ? `🔥 САБ-ГОЛ ВЫПОЛНЕН! ОТКРЫТ ДЕНЬ ${nextDay}: ${unlockedStage.moodBadge.ru}!`
            : `🔥 SUB-GOAL REACHED! UNLOCKED DAY ${nextDay}: ${unlockedStage.moodBadge.en}!`,
      });
    } else {
      // Day 10 Overdrive Prestige!
      setSubs((s) => Math.max(0, s - stage.subGoalTargetSubs));
      setPrestigeMult((p) => p * 2);
      showStreamerLine(stage.unlockPopupQuote[lang], 5000);
    }
  };

  // Shop Upgrade Purchase
  const getUpgradeCost = useCallback(
    (item: UpgradeItem) => {
      const lvl = upgradeLevels[item.id] || 0;
      return Math.round(item.baseCost * Math.pow(item.costScale, lvl));
    },
    [upgradeLevels]
  );

  const handleBuyUpgrade = (item: UpgradeItem) => {
    const cost = getUpgradeCost(item);
    if (bits < cost || maxUnlockedDay < item.unlockDay) return;
    setBits((b) => b - cost);
    setUpgradeLevels((prev) => ({
      ...prev,
      [item.id]: (prev[item.id] || 0) + 1,
    }));
    soundEngine.playCash();
  };

  const handleSendUserMessage = (text: string) => {
    pushChatMessage({
      username: lang === 'ru' ? 'Вы' : 'You',
      color: '#ff4a8d',
      badges: ['player'],
      text,
    });
    // Small interactive bonus for chatting!
    setCorruption((c) => Math.min(100, c + 2));
    if (text.includes('BOOBA') || text.includes('🔥')) {
      soundEngine.playVocalReaction(stage.day);
    }
  };

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    soundEngine.setMuted(next);
  };

  const handleResetSave = () => {
    const confirmMsg =
      lang === 'ru'
        ? 'Сбросить весь прогресс стримерши и начать с Дня 1 (в серой худи)?'
        : 'Reset all progress back to Day 1 (shy hoodie)?';
    if (!window.confirm(confirmMsg)) return;
    localStorage.removeItem(SAVE_KEY);
    setBits(0);
    setSubs(0);
    setCurrentDay(1);
    setMaxUnlockedDay(1);
    setCorruption(0);
    setPrestigeMult(1);
    setUpgradeLevels({});
    setCombo(0);
    setHypeTrainSec(0);
  };

  const liveViewers = Math.max(
    1,
    Math.round(
      (stage.viewerBase + subs * 2.2 + viewerJitter) * (hypeTrainSec > 0 ? 1.65 : 1)
    )
  );

  return (
    <div className="h-screen w-screen flex flex-col bg-[#0e0e10] text-[#efeff1] overflow-hidden">
      <TwitchNavbar
        lang={lang}
        setLang={setLang}
        muted={muted}
        onToggleMute={handleToggleMute}
        bits={bits}
        subs={subs}
        maxUnlockedDay={maxUnlockedDay}
        vipMode={Boolean(stage.vipMode)}
        onOpenGallery={() => setGalleryOpen(true)}
        onResetSave={handleResetSave}
      />

      {/* Main Twitch Layout: Left = Video Stage + Below-Fold Shop | Right = Live Stream Chat */}
      <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden">
        {/* Center Stream Column */}
        <main className="flex-1 overflow-y-auto min-h-0 bg-[#0e0e10]">
          <div className="max-w-[1400px] mx-auto">
            <div className="px-2 pt-2 sm:px-4 sm:pt-3">
              <StreamPlayer
                stage={stage}
                lang={lang}
                viewers={liveViewers}
                subs={subs}
                corruption={corruption}
                combo={combo}
                hypeTrainSec={hypeTrainSec}
                streamUptimeSec={streamUptimeSec}
                speechBubble={speechBubble}
                donationAlert={donationAlert}
                whaleQuest={whaleQuest}
                floatingTaps={floatingTaps}
                ownedPropIds={ownedPropIds}
                showHitboxes={showHitboxes}
                setShowHitboxes={setShowHitboxes}
                canUnlockNextDay={canUnlockNextDay}
                isMaxDay={currentDay === 10}
                onTapStage={handleTapStage}
                onTriggerSubGoal={handleTriggerSubGoal}
                giftSubCost={stage.giftSubCostBits}
                canAffordGiftSub={bits >= stage.giftSubCostBits}
                onGiftSub={handleGiftSubs}
              />
            </div>

            <ChannelBelowFold
              stage={stage}
              lang={lang}
              bits={bits}
              bitsPerClick={economy.bitsPerClick}
              bitsPerSec={economy.bitsPerSec}
              subsPerMin={economy.subsPerMin}
              prestigeMult={prestigeMult}
              upgrades={UPGRADES}
              upgradeLevels={upgradeLevels}
              maxUnlockedDay={maxUnlockedDay}
              onBuyUpgrade={handleBuyUpgrade}
              getUpgradeCost={getUpgradeCost}
              onSelectDay={(d) => {
                if (d <= maxUnlockedDay) setCurrentDay(d);
              }}
            />
          </div>
        </main>

        {/* Right Twitch Chat Sidebar */}
        <div className="h-[38vh] lg:h-full shrink-0">
          <TwitchChat
            lang={lang}
            messages={messages}
            teaseActions={TEASE_ACTIONS}
            cooldowns={cooldowns}
            currentDay={maxUnlockedDay}
            bits={bits}
            vipMode={Boolean(stage.vipMode)}
            onUseTease={handleUseTease}
            onSendUserMessage={handleSendUserMessage}
            onGiftSubPack={handleGiftSubs}
            giftSubCost={stage.giftSubCostBits}
          />
        </div>
      </div>

      {/* Gallery & Celebration Modals */}
      <PoseGalleryModal
        open={galleryOpen}
        onClose={() => setGalleryOpen(false)}
        lang={lang}
        maxUnlockedDay={maxUnlockedDay}
        currentDay={currentDay}
        onSelectDay={(d) => setCurrentDay(d)}
      />

      <UnlockCelebrationModal
        stage={celebrationStage}
        lang={lang}
        onClose={() => setCelebrationStage(null)}
      />
    </div>
  );
}

export default App;
