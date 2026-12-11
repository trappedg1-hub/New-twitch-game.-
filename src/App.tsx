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
  muted?: boolean;
  savedAt?: number;
}

const OFFLINE_CAP_SECONDS = 8 * 60 * 60;
const OFFLINE_EFFICIENCY = 0.5;

function loadSavedState(): SavedState | null {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
    if (!parsed || typeof parsed !== 'object') return null;
    const data = parsed as Partial<SavedState>;
    const finite = (value: unknown, fallback: number) =>
      typeof value === 'number' && Number.isFinite(value) ? Math.max(0, value) : fallback;
    const levels = data.upgradeLevels && typeof data.upgradeLevels === 'object'
      ? Object.fromEntries(Object.entries(data.upgradeLevels).map(([id, value]) => [
          id,
          typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0,
        ]))
      : {};
    return {
      bits: finite(data.bits, 0),
      subs: finite(data.subs, 0),
      currentDay: Math.min(10, Math.max(1, Math.floor(finite(data.currentDay, 1)))),
      maxUnlockedDay: Math.min(10, Math.max(1, Math.floor(finite(data.maxUnlockedDay, 1)))),
      corruption: Math.min(100, finite(data.corruption, 0)),
      prestigeMult: Math.max(1, finite(data.prestigeMult, 1)),
      upgradeLevels: levels,
      lang: data.lang === 'en' ? 'en' : 'ru',
      muted: data.muted === true,
      savedAt: finite(data.savedAt, 0),
    };
  } catch {
    return null;
  }
}

function getOfflineEarnings(saved: SavedState | null) {
  if (!saved?.savedAt || saved.savedAt > Date.now()) return { seconds: 0, bits: 0, subs: 0 };
  const seconds = Math.min(OFFLINE_CAP_SECONDS, Math.floor((Date.now() - saved.savedAt) / 1000));
  if (seconds < 60) return { seconds: 0, bits: 0, subs: 0 };

  let bitsPerSec = 0;
  let subsPerMin = 0.25 * saved.maxUnlockedDay;
  for (const upgrade of UPGRADES) {
    const level = saved.upgradeLevels[upgrade.id] || 0;
    bitsPerSec += (upgrade.bitsPerSec || 0) * level;
    subsPerMin += (upgrade.subsPerMin || 0) * level;
  }
  return {
    seconds,
    bits: Math.floor(bitsPerSec * seconds * OFFLINE_EFFICIENCY * saved.prestigeMult),
    subs: Math.floor(subsPerMin * seconds / 60 * OFFLINE_EFFICIENCY * saved.prestigeMult),
  };
}

export function App() {
  const initial = useMemo(() => loadSavedState(), []);
  const offlineEarnings = useMemo(() => getOfflineEarnings(initial), [initial]);

  const [lang, setLang] = useState<Language>(initial?.lang || 'ru');
  const [muted, setMuted] = useState(initial?.muted ?? false);

  const [bits, setBits] = useState<number>((initial?.bits ?? 0) + offlineEarnings.bits);
  const [subs, setSubs] = useState<number>((initial?.subs ?? 0) + offlineEarnings.subs);
  const [offlineNotice, setOfflineNotice] = useState(
    offlineEarnings.seconds > 0 && (offlineEarnings.bits > 0 || offlineEarnings.subs > 0)
  );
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
  const [bonusDrop, setBonusDrop] = useState<{ id: number; x: number; y: number; timeLeft: number } | null>(null);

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
  const donationTimeoutRef = useRef<number | null>(null);
  const lastCollectedDropRef = useRef(0);
  const subFractionRef = useRef<number>(0);
  const hypeTrainSecRef = useRef(hypeTrainSec);
  hypeTrainSecRef.current = hypeTrainSec;
  const latestSaveRef = useRef<SavedState | null>(null);
  latestSaveRef.current = {
    bits, subs, currentDay, maxUnlockedDay, corruption, prestigeMult, upgradeLevels, lang, muted,
    savedAt: Date.now(),
  };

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

  useEffect(() => {
    soundEngine.setMuted(muted);
  }, [muted]);

  useEffect(() => () => {
    if (speechTimeoutRef.current) window.clearTimeout(speechTimeoutRef.current);
    if (donationTimeoutRef.current) window.clearTimeout(donationTimeoutRef.current);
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

  // Persist periodically and immediately when hidden/closed. A latest-value ref
  // keeps this timer stable while the fast game loop updates resource state.
  useEffect(() => {
    const save = () => {
      try {
        if (latestSaveRef.current) {
          localStorage.setItem(SAVE_KEY, JSON.stringify(latestSaveRef.current));
        }
      } catch {
        // Ignore quota errors; the game remains playable for this session.
      }
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') save();
    };
    const timer = window.setInterval(save, 2500);
    window.addEventListener('pagehide', save);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('pagehide', save);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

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

      // A short-lived collectible creates occasional high-value moments between taps.
      setBonusDrop((drop) => {
        if (drop) return drop.timeLeft <= 1 ? null : { ...drop, timeLeft: drop.timeLeft - 1 };
        if (Math.random() < 0.012) {
          return {
            id: Date.now(),
            x: 15 + Math.random() * 70,
            y: 24 + Math.random() * 42,
            timeLeft: 10,
          };
        }
        return null;
      });

      // Ambient Twitch chat messages (faster during Hype Train!). Read the ref so
      // the one-second event loop does not restart on every 200ms countdown tick.
      const hypeActive = hypeTrainSecRef.current > 0;
      const chatProb = hypeActive ? 0.92 : 0.58;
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
          text: hypeActive && Math.random() < 0.45 ? 'HYPE BOOBA HYPE 🔥🔥' : lineObj[lang],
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
        if (donationTimeoutRef.current) window.clearTimeout(donationTimeoutRef.current);
        donationTimeoutRef.current = window.setTimeout(() => {
          setDonationAlert(null);
          donationTimeoutRef.current = null;
        }, 3500);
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
  }, [stage, lang, prestigeMult, economy.bitsPerClick, pushChatMessage]);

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

  const handleCollectBonusDrop = useCallback(() => {
    if (!bonusDrop || lastCollectedDropRef.current === bonusDrop.id) return;
    lastCollectedDropRef.current = bonusDrop.id;
    const rewardBits = Math.max(50, Math.round(economy.bitsPerClick * 40));
    const rewardSubs = Math.max(1, Math.ceil(stage.subGoalTargetSubs * 0.01));
    setBits((value) => value + rewardBits);
    setSubs((value) => value + rewardSubs);
    setCorruption((value) => Math.min(100, value + 2));
    setBonusDrop(null);
    soundEngine.playCash();
    pushChatMessage({
      username: 'Alisha',
      color: '#ffcf70',
      badges: ['mod'],
      isSubEvent: true,
      text: lang === 'ru'
        ? `✨ Бонусный дроп пойман! +${formatCompact(rewardBits)} битсов и +${rewardSubs} саб.`
        : `✨ Bonus drop collected! +${formatCompact(rewardBits)} Bits and +${rewardSubs} Sub.`,
    });
  }, [bonusDrop, economy.bitsPerClick, stage.subGoalTargetSubs, lang, pushChatMessage]);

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
    (currentDay < maxUnlockedDay || corruption >= stage.corruptionRequired);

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

      {offlineNotice && (
        <div className="shrink-0 px-4 py-2 flex items-center justify-between gap-3 bg-[#24172d] border-b border-[#9147ff]/40 text-xs sm:text-sm">
          <p className="text-[#efeff1]">
            {lang === 'ru'
              ? `Пока тебя не было, канал заработал +${formatCompact(offlineEarnings.bits)} битсов и +${formatCompact(offlineEarnings.subs)} сабов (до 8 часов).`
              : `While you were away, your channel earned +${formatCompact(offlineEarnings.bits)} Bits and +${formatCompact(offlineEarnings.subs)} Subs (up to 8 hours).`}
          </p>
          <button
            type="button"
            onClick={() => setOfflineNotice(false)}
            className="shrink-0 rounded px-2 py-1 font-bold text-[#bf94ff] hover:bg-white/10"
          >
            {lang === 'ru' ? 'Понятно' : 'Got it'}
          </button>
        </div>
      )}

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
                bonusDrop={bonusDrop}
                onCollectBonusDrop={handleCollectBonusDrop}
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
