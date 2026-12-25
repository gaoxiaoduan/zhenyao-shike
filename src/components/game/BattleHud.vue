<script setup lang="ts">
import { computed } from 'vue'
import { formatElapsedTime } from '../../game/domain/runProgress'
import type { BattleHudSnapshot } from '../../game/session/GameSession'
import type { KeyBindings } from '../../game/settings/gameSettings'
import { displayControlKey } from '../../game/settings/controlPresentation'
import ArtifactIcon from './ArtifactIcon.vue'

const props = defineProps<{
  snapshot: BattleHudSnapshot | null
  keyBindings: KeyBindings
  compact?: boolean
}>()

const spellKey = computed(() => displayControlKey(props.keyBindings.castSpell[0] ?? 'space'))
const spellCooldownRatio = computed(() => {
  const remaining = props.snapshot?.spellCooldownMs ?? 0
  return Math.max(0, Math.min(1, remaining / 10_000))
})
const spellReady = computed(() => (props.snapshot?.spellCooldownMs ?? 0) <= 0)
const spellStatusText = computed(() => spellReady.value ? '可施放' : '冷却中')
const healthRatio = computed(() => {
  const maxHealth = Math.max(1, props.snapshot?.maxHealth ?? 100)
  return Math.max(0, Math.min(1, (props.snapshot?.health ?? maxHealth) / maxHealth))
})
const healthIsCritical = computed(() => healthRatio.value <= 0.3)
const shieldRatio = computed(() => Math.max(0, Math.min(1, (props.snapshot?.spellShieldRemainingMs ?? 0) / 1_500)))
const eventProgress = computed(() => Math.max(0, Math.min(1, props.snapshot?.battlefieldEvent?.progress ?? 0)))
const battlefieldEventUrgent = computed(() => {
  const remainingMs = props.snapshot?.battlefieldEvent?.remainingMs
  return remainingMs !== undefined && remainingMs > 0 && remainingMs <= 10_000
})
const compactPhaseLabel = computed(() => {
  const boss = props.snapshot?.boss
  if (boss && boss.phase !== 'defeated') {
    return boss.phase === 'enraged' ? '狂月决战' : boss.phase === 'arrival' ? '妖王降临' : '妖王决战'
  }
  return props.snapshot?.stageLabel ?? '整备中'
})
const compactThreatLabel = computed(() => {
  const snapshot = props.snapshot
  const enemyCount = snapshot?.enemyCount ?? 0
  const eliteSuffix = snapshot?.eliteCount ? ' · 精英 ' + snapshot.eliteCount : ''
  return formatElapsedTime(snapshot?.elapsedMs ?? 0) + ' · 妖物 ' + enemyCount + eliteSuffix
})
const bossBreachActive = computed(() => (props.snapshot?.boss?.breachRemainingMs ?? 0) > 0)
const bossPhaseText = computed(() => {
  if (bossBreachActive.value) {
    return '破绽开启'
  }
  const phase = props.snapshot?.boss?.phase
  return phase === 'enraged' ? '狂月' : phase === 'arrival' ? '降临' : '决战'
})
const killStreakCount = computed(() => Math.max(0, Math.floor(props.snapshot?.killStreak ?? 0)))
const killStreakRemainingMs = computed(() => Math.max(0, props.snapshot?.killStreakRemainingMs ?? 0))
const killStreakActive = computed(() => killStreakCount.value > 0 && killStreakRemainingMs.value > 0)
const killStreakSeconds = computed(() => (killStreakRemainingMs.value / 1000).toFixed(1))
const buildFeedbackActive = computed(() => Boolean(props.snapshot?.buildFeedback && (props.snapshot.buildFeedbackRemainingMs ?? 0) > 0))
</script>

<template>
  <div class="battle-hud pointer-events-none absolute inset-0 z-20" :class="{ 'battle-hud--compact': props.compact }" aria-label="战斗信息">
    <div class="battle-hud__status">
      <section
        class="battle-hud__vitals"
        :class="{ 'battle-hud__vitals--critical': healthIsCritical }"
        :aria-label="healthIsCritical ? '主角状态，生命危急' : '主角状态'"
      >
        <div class="battle-hud__vitals-heading">
          <strong>陈砺安 · Lv.{{ snapshot?.level ?? 1 }}</strong>
          <span aria-label="当前生命">
            <b v-if="healthIsCritical" class="battle-hud__critical-label">危急</b>
            {{ snapshot?.health ?? 100 }} <em>/</em> {{ snapshot?.maxHealth ?? 100 }}
          </span>
        </div>
        <div
          class="battle-hud__bar battle-hud__bar--health"
          role="progressbar"
          aria-label="生命"
          :aria-valuenow="snapshot?.health ?? 100"
          :aria-valuemax="snapshot?.maxHealth ?? 100"
        >
          <i :style="{ width: `${Math.max(0, Math.min(100, ((snapshot?.health ?? 100) / (snapshot?.maxHealth ?? 100)) * 100))}%` }" />
        </div>
        <div
          class="battle-hud__bar battle-hud__bar--experience"
          role="progressbar"
          aria-label="灵蕴"
          :aria-valuenow="snapshot?.experience ?? 0"
          :aria-valuemax="snapshot?.experienceToNextLevel ?? 1"
        >
          <i :style="{ width: `${Math.max(0, Math.min(100, ((snapshot?.experience ?? 0) / (snapshot?.experienceToNextLevel ?? 1)) * 100))}%` }" />
        </div>
        <div class="battle-hud__bar-labels"><span>生命</span><span>灵蕴</span></div>
      </section>
      <aside v-if="buildFeedbackActive" class="battle-hud__build-feedback" role="status" aria-live="polite"><span aria-hidden="true">✦</span>{{ snapshot?.buildFeedback }}</aside>

      <section v-if="snapshot?.boss && snapshot.boss.phase !== 'defeated'" class="battle-hud__boss" :class="{ 'battle-hud__boss--enraged': snapshot.boss.phase === 'enraged', 'battle-hud__boss--breach': bossBreachActive }" :aria-label="bossBreachActive ? '妖王生命，破绽开启' : '妖王生命'">
        <div class="battle-hud__boss-heading">
          <strong><span class="battle-hud__boss-mark" aria-hidden="true">月</span>{{ snapshot.boss.name }}</strong>
          <span class="battle-hud__boss-meta">
            <span class="battle-hud__boss-phase" :class="{ 'battle-hud__boss-phase--breach': bossBreachActive }">{{ bossPhaseText }}</span>
            <span class="battle-hud__boss-hp">{{ Math.ceil(snapshot.boss.health) }}/{{ snapshot.boss.maxHealth }}</span>
          </span>
        </div>
        <div class="battle-hud__boss-bar" role="progressbar" aria-label="啸月狼王生命" :aria-valuenow="snapshot.boss.health" :aria-valuemax="snapshot.boss.maxHealth">
          <i :style="{ width: `${Math.max(0, Math.min(100, (snapshot.boss.health / snapshot.boss.maxHealth) * 100))}%` }" />
          <b :style="{ left: `${(snapshot.boss.enragedThreshold / snapshot.boss.maxHealth) * 100}%` }" />
        </div>
        <small v-if="snapshot.boss.breachRemainingMs" class="battle-hud__boss-breach" role="status"><span aria-hidden="true">◆</span>破绽窗口 · {{ (snapshot.boss.breachRemainingMs / 1000).toFixed(1) }} 秒 · 伤害提升</small>
      </section>
    </div>

    <aside v-if="!props.compact" class="battle-hud__wing battle-hud__wing--left">
      <div class="battle-hud__eyebrow-row">
        <p class="battle-hud__eyebrow"><span class="battle-hud__eyebrow-mark" aria-hidden="true">◆</span>本局构筑</p>
        <span class="battle-hud__slot-count">{{ snapshot?.artifacts.length ?? 0 }} <em>/</em> 4</span>
      </div>
      <div v-if="snapshot?.artifacts.length" class="battle-hud__artifacts">
        <div v-for="artifact in snapshot.artifacts" :key="artifact.id" class="battle-hud__artifact">
          <ArtifactIcon :id="artifact.id" :label="artifact.name" />
          <span>
            <strong>{{ artifact.name }}</strong>
            <small>Lv.{{ artifact.level }}</small>
          </span>
        </div>
      </div>
      <p v-else class="battle-hud__muted">择定法器后，构筑将在此显现。</p>
    </aside>

    <aside v-if="!props.compact" class="battle-hud__wing battle-hud__wing--right">
      <strong v-if="!snapshot?.boss" class="battle-hud__stage">{{ snapshot?.stageLabel ?? '整备中' }}</strong>
      <dl class="battle-hud__stats">
        <div><dt>时间</dt><dd>{{ formatElapsedTime(snapshot?.elapsedMs ?? 0) }}</dd></div>
        <div><dt>妖物</dt><dd>{{ snapshot?.enemyCount ?? 0 }}</dd></div>
      </dl>
      <div v-if="snapshot?.eliteCount" class="battle-hud__elite" aria-live="polite">
        <span><strong>精英威胁 × {{ snapshot.eliteCount }}</strong><small>场内生命条</small></span>
        <div
          class="battle-hud__elite-bar"
          role="progressbar"
          aria-label="精英妖物生命"
          :aria-valuenow="snapshot.weakestEliteHealthPercent ?? 0"
          aria-valuemin="0"
          aria-valuemax="100"
        ><i :style="{ width: `${snapshot.weakestEliteHealthPercent ?? 0}%` }" /></div>
      </div>
      <div class="battle-hud__spell" :class="{ 'battle-hud__spell--ready': !snapshot?.spellCooldownMs, 'battle-hud__spell--shielded': !!snapshot?.spellShieldRemainingMs }">
        <div class="battle-hud__spell-icon" :class="{ 'battle-hud__spell-icon--ready': !snapshot?.spellCooldownMs }" :style="{ '--spell-cooldown': `${spellCooldownRatio * 100}%`, '--shield-progress': `${shieldRatio * 100}%` }">
          <ArtifactIcon id="protective-spell" label="玄光护身诀" />
          <span v-if="snapshot?.spellCooldownMs" class="battle-hud__spell-mask" aria-hidden="true" />
          <span v-if="snapshot?.spellShieldRemainingMs" class="battle-hud__shield-ring" aria-hidden="true" />
        </div>
        <span class="battle-hud__spell-copy">
          <strong>玄光护身诀</strong>
          <small :class="{ 'battle-hud__spell-status--ready': !snapshot?.spellShieldRemainingMs && !snapshot?.spellCooldownMs }">{{ snapshot?.spellShieldRemainingMs ? `护盾 ${Math.ceil(snapshot.spellShieldRemainingMs / 100) / 10}s` : snapshot?.spellCooldownMs ? `${Math.ceil(snapshot.spellCooldownMs / 1000)} 秒` : '可施放' }}</small>
        </span>
        <kbd aria-label="术法快捷键">{{ spellKey }}</kbd>
      </div>
      <div v-if="snapshot?.hitProtectionRemainingMs" class="battle-hud__protection">受击保护 · {{ (snapshot.hitProtectionRemainingMs / 1000).toFixed(1) }} 秒</div>
      <aside v-if="killStreakActive" class="battle-hud__streak" aria-label="连斩状态" aria-live="polite"><strong>连斩 ×{{ killStreakCount }}</strong><span>窗口 {{ killStreakSeconds }} 秒</span></aside>
    </aside>

    <aside v-if="props.compact" class="battle-hud__compact-spell" aria-label="术法状态">
      <div class="battle-hud__compact-spell-icon" :class="{ 'battle-hud__spell-icon--ready': spellReady }" :style="{ '--spell-cooldown': spellCooldownRatio * 100 + '%', '--shield-progress': shieldRatio * 100 + '%' }">
        <ArtifactIcon id="protective-spell" label="玄光护身诀" />
        <span v-if="snapshot?.spellCooldownMs" class="battle-hud__spell-mask" aria-hidden="true" />
        <span v-if="snapshot?.spellShieldRemainingMs" class="battle-hud__shield-ring" aria-hidden="true" />
      </div>
      <span class="battle-hud__compact-spell-copy">
        <strong>玄光护身诀</strong>
        <small :class="{ 'battle-hud__spell-status--ready': spellReady }">{{ snapshot?.spellShieldRemainingMs ? '护盾 ' + (Math.ceil(snapshot.spellShieldRemainingMs / 100) / 10) + 's' : spellStatusText }}</small>
      </span>
      <kbd aria-label="术法快捷键">{{ spellKey }}</kbd>
    </aside>

    <aside v-if="props.compact" class="battle-hud__compact-meta" aria-label="战斗进度">
      <strong>{{ compactPhaseLabel }}</strong>
      <span>{{ compactThreatLabel }}</span>
    </aside>

    <aside v-if="props.compact && killStreakActive" class="battle-hud__compact-streak" aria-label="连斩状态" aria-live="polite"><strong>连斩 ×{{ killStreakCount }}</strong><span>{{ killStreakSeconds }} 秒</span></aside>

    <aside v-if="snapshot?.battlefieldEvent" class="battle-hud__event" :class="{ 'battle-hud__event--fountain': snapshot.battlefieldEvent.kind === 'lingquan', 'battle-hud__event--travel': snapshot.battlefieldEvent.phase === 'travel', 'battle-hud__event--urgent': battlefieldEventUrgent }" aria-label="战场事件" aria-live="polite">
      <div class="battle-hud__event-heading"><strong>{{ snapshot.battlefieldEvent.name }}</strong><span>{{ battlefieldEventUrgent ? '紧迫 · ' : '' }}{{ snapshot.battlefieldEvent.phase === 'travel' ? '前往' : snapshot.battlefieldEvent.phase === 'guiding' ? '引导中' : '战斗中' }}</span></div>
      <p>{{ snapshot.battlefieldEvent.objective }}</p>
      <div class="battle-hud__event-bar"><i :style="{ width: `${eventProgress * 100}%` }" /></div>
      <small>{{ Math.ceil(snapshot.battlefieldEvent.remainingMs / 1000) }} 秒 · {{ snapshot.battlefieldEvent.reward }}</small>
    </aside>
  </div>
</template>

<style scoped>
.battle-hud {
  --hud-panel: rgb(6 14 10 / 0.84);
  --hud-panel-bright: rgb(19 34 25 / 0.78);
  --hud-gold: #f5d88a;
  --hud-jade: #a7f3d0;
  --hud-line: rgb(225 190 102 / 0.28);
}

.battle-hud::before {
  position: absolute;
  inset: max(0.55rem, env(safe-area-inset-top)) max(0.55rem, env(safe-area-inset-right)) max(0.55rem, env(safe-area-inset-bottom)) max(0.55rem, env(safe-area-inset-left));
  z-index: 50;
  border: 1px solid rgb(245 216 138 / 0.08);
  border-radius: 0.45rem;
  content: "";
  pointer-events: none;
}

.battle-hud__status {
  position: absolute;
  top: max(0.8rem, env(safe-area-inset-top));
  left: 50%;
  display: grid;
  justify-items: center;
  gap: 0.45rem;
  width: min(27rem, 62%);
  transform: translateX(-50%);
}

.battle-hud__vitals {
  width: min(22rem, 100%);
  border: 1px solid var(--hud-line);
  border-top-color: rgb(245 216 138 / 0.52);
  border-radius: 0.35rem;
  background: linear-gradient(135deg, var(--hud-panel-bright), var(--hud-panel));
  padding: 0.55rem 0.7rem;
  color: #f5f5f4;
  box-shadow: var(--ui-shadow), inset 0 1px rgb(255 255 255 / 0.06);
  backdrop-filter: blur(10px);
}

.battle-hud__vitals--critical {
  border-color: rgb(248 113 113 / 0.62);
  border-top-color: rgb(254 202 202 / 0.84);
  background: linear-gradient(135deg, rgb(67 26 24 / 0.92), rgb(25 14 13 / 0.9));
  box-shadow: var(--ui-shadow), 0 0 1.6rem rgb(239 68 68 / 0.16), inset 0 1px rgb(255 255 255 / 0.08);
}

.battle-hud__vitals--critical .battle-hud__bar--health {
  box-shadow: 0 0 0.6rem rgb(248 113 113 / 0.34);
}

.battle-hud__vitals--critical .battle-hud__bar--health i {
  background: linear-gradient(90deg, #ef4444, #fb7185);
}

.battle-hud__critical-label {
  margin-right: 0.35rem;
  color: #fecaca;
  font-size: 0.6rem;
  letter-spacing: 0.12em;
  text-shadow: 0 0 0.7rem rgb(248 113 113 / 0.6);
}

.battle-hud__vitals-heading { display: flex; justify-content: space-between; gap: 1rem; margin-bottom: 0.4rem; font-size: 0.68rem; }
.battle-hud__vitals-heading span { color: #fdba74; font-family: ui-monospace, monospace; }
.battle-hud__vitals-heading em,
.battle-hud__slot-count em { color: rgb(245 216 138 / 0.42); font-style: normal; }
.battle-hud__bar-labels { display: flex; justify-content: space-between; margin-top: 0.28rem; color: rgb(231 229 228 / 0.74); font-size: 0.57rem; }
.battle-hud__bar { position: relative; height: 0.36rem; overflow: hidden; border: 1px solid rgb(255 255 255 / 0.05); background: rgb(0 0 0 / 0.55); }
.battle-hud__bar + .battle-hud__bar { margin-top: 0.22rem; }
.battle-hud__bar i { display: block; height: 100%; transition: width 120ms linear; }
.battle-hud__bar--health i { background: linear-gradient(90deg, #dc6c51, #fb923c); }
.battle-hud__bar--experience i { background: linear-gradient(90deg, #3f8c68, #6ee7b7); }

.battle-hud__boss {
  width: 100%;
  border: 1px solid rgb(216 180 254 / 0.42);
  border-radius: 0.35rem;
  background: linear-gradient(135deg, rgb(31 16 43 / 0.9), rgb(19 10 28 / 0.86));
  padding: 0.55rem 0.7rem;
  color: #fef3c7;
  box-shadow: 0 1rem 3rem rgb(0 0 0 / 0.38), inset 0 1px rgb(255 255 255 / 0.05);
}

.battle-hud__boss-heading { display: flex; justify-content: space-between; align-items: center; gap: 0.5rem; font-size: 0.78rem; }
.battle-hud__boss-heading strong { display: flex; align-items: center; gap: 0.4rem; }
.battle-hud__boss-meta { display: flex; align-items: center; gap: 0.55rem; white-space: nowrap; }
.battle-hud__boss-phase { color: #fda4af; font-size: 0.68rem; }
.battle-hud__boss-hp { color: #e9d5ff; font-family: ui-monospace, monospace; font-size: 0.62rem; }
.battle-hud__boss-mark { display: grid; width: 1rem; height: 1rem; place-items: center; border: 1px solid rgb(216 180 254 / 0.5); border-radius: 50%; color: #e9d5ff; font-size: 0.58rem; letter-spacing: 0; }
.battle-hud__boss--enraged { border-color: rgb(248 113 113 / 0.68); box-shadow: 0 1rem 3rem rgb(0 0 0 / 0.38), 0 0 1.4rem rgb(239 68 68 / 0.16), inset 0 1px rgb(255 255 255 / 0.05); }
.battle-hud__boss--breach { border-color: rgb(254 240 138 / 0.9); background: linear-gradient(135deg, rgb(62 39 18 / 0.94), rgb(25 16 15 / 0.9)); box-shadow: 0 1rem 3rem rgb(0 0 0 / 0.38), 0 0 1.5rem rgb(250 204 21 / 0.28), inset 0 1px rgb(255 255 255 / 0.08); }
.battle-hud__boss-phase--breach { color: #fef08a; font-weight: 800; letter-spacing: 0.08em; text-shadow: 0 0 0.65rem rgb(250 204 21 / 0.65); }
.battle-hud__boss-bar { position: relative; height: 0.6rem; margin-top: 0.35rem; overflow: hidden; background: rgb(0 0 0 / 0.65); }
.battle-hud__boss-bar i { display: block; height: 100%; background: linear-gradient(90deg, #c084fc, #f87171); transition: width 120ms linear; }
.battle-hud__boss--breach .battle-hud__boss-bar i { background: linear-gradient(90deg, #fef08a, #fb923c); }
.battle-hud__boss-bar b { position: absolute; top: 0; bottom: 0; width: 2px; background: #fef08a; box-shadow: 0 0 0.4rem #fef08a; }
.battle-hud__boss small { display: block; margin-top: 0.3rem; color: #fef08a; font-size: 0.6rem; }
.battle-hud__boss-breach { text-shadow: 0 0 0.65rem rgb(254 240 138 / 0.45); }
.battle-hud__boss-breach span { margin-right: 0.25rem; color: #fde68a; }
.battle-hud__build-feedback { display: flex; align-items: center; justify-content: center; gap: 0.4rem; width: min(22rem, 100%); border: 1px solid rgb(167 243 208 / 0.5); border-radius: 0.3rem; background: linear-gradient(90deg, rgb(9 45 32 / 0.9), rgb(14 31 24 / 0.84)); padding: 0.4rem 0.65rem; color: #d1fae5; box-shadow: 0 0 1.2rem rgb(16 185 129 / 0.14); font-size: 0.67rem; font-weight: 800; letter-spacing: 0.06em; }
.battle-hud__build-feedback span { color: #fde68a; font-size: 0.8rem; }

.battle-hud__wing {
  position: absolute;
  top: 50%;
  width: clamp(11rem, 12vw, 14rem);
  overflow: hidden;
  border: 1px solid rgb(225 190 102 / 0.24);
  border-radius: 0.35rem;
  background: linear-gradient(145deg, rgb(20 36 27 / 0.84), rgb(7 14 11 / 0.88));
  padding: 1rem;
  color: #eee9db;
  box-shadow: var(--ui-shadow), inset 0 1px rgb(255 255 255 / 0.05);
  transform: translateY(-50%);
  backdrop-filter: blur(12px);
}

.battle-hud__wing::before {
  position: absolute;
  top: 0;
  width: 3rem;
  height: 1px;
  background: linear-gradient(90deg, var(--hud-gold), transparent);
  content: "";
  opacity: 0.7;
}

.battle-hud__wing--left::before { left: 0; }
.battle-hud__wing--right::before { right: 0; transform: rotate(180deg); }

.battle-hud__wing--left {
  left: max(0.75rem, env(safe-area-inset-left));
  border-left: 2px solid rgb(127 174 126 / 0.6);
}

.battle-hud__wing--right {
  right: max(0.75rem, env(safe-area-inset-right));
  width: clamp(12.5rem, 16vw, 14rem);
  border-right: 2px solid rgb(225 190 102 / 0.6);
}

.battle-hud__eyebrow {
  margin: 0;
  color: rgb(253 230 138 / 0.65);
  font-size: 0.65rem;
  font-weight: 800;
  letter-spacing: 0.24em;
}
.battle-hud__eyebrow-mark { display: inline-block; margin-right: 0.32rem; color: #f5d88a; font-size: 0.55rem; letter-spacing: 0; }
.battle-hud__slot-count { font-family: ui-monospace, monospace; }

.battle-hud__eyebrow-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.5rem;
  margin-bottom: 0.85rem;
}

.battle-hud__eyebrow-row > span {
  color: rgb(167 243 208 / 0.58);
  font-family: ui-monospace, monospace;
  font-size: 0.58rem;
}

.battle-hud__artifacts {
  display: grid;
  gap: 0.55rem;
}

.battle-hud__artifact,
.battle-hud__spell {
  display: flex;
  align-items: center;
  gap: 0.65rem;
}

.battle-hud__spell-icon { position: relative; display: grid; place-items: center; flex: 0 0 2.4rem; width: 2.4rem; height: 2.4rem; border-radius: 0.4rem; }
.battle-hud__spell-icon--ready { filter: drop-shadow(0 0 0.5rem rgb(125 211 252 / 0.6)); }
.battle-hud__spell--ready { border-top-color: rgb(167 243 208 / 0.25); }
.battle-hud__spell--shielded { background: linear-gradient(90deg, rgb(125 211 252 / 0.08), transparent); }
.battle-hud__spell-copy { min-width: 0; }
.battle-hud__spell-mask { position: absolute; inset: 0; border-radius: 0.4rem; background: conic-gradient(rgb(8 16 13 / 0.78) var(--spell-cooldown), transparent 0); pointer-events: none; }
.battle-hud__shield-ring { position: absolute; inset: -0.25rem; border: 2px solid #bae6fd; border-radius: 0.55rem; opacity: 0.9; transform: rotate(-90deg); clip-path: polygon(0 0, var(--shield-progress) 0, var(--shield-progress) 100%, 0 100%); pointer-events: none; }
.battle-hud__protection { margin-top: 0.45rem; color: #bae6fd; font-size: 0.6rem; text-align: right; }
.battle-hud__streak { display: flex; align-items: baseline; justify-content: space-between; gap: 0.65rem; margin-top: 0.55rem; border: 1px solid rgb(251 191 36 / 0.55); border-radius: 0.28rem; background: linear-gradient(90deg, rgb(92 54 12 / 0.72), rgb(38 24 11 / 0.66)); padding: 0.38rem 0.45rem; color: #fef3c7; box-shadow: 0 0 1rem rgb(245 158 11 / 0.14); }
.battle-hud__streak strong { color: #fde68a; font-size: 0.68rem; letter-spacing: 0.08em; }
.battle-hud__streak span { color: rgb(254 243 199 / 0.72); font-family: ui-monospace, monospace; font-size: 0.56rem; }

.battle-hud__event {
  position: absolute;
  left: 50%;
  bottom: max(1rem, env(safe-area-inset-bottom));
  width: min(29rem, calc(100% - 2rem));
  border: 1px solid rgb(239 68 68 / 0.4);
  border-radius: 0.35rem;
  background: linear-gradient(135deg, rgb(54 18 24 / 0.92), rgb(28 12 16 / 0.9));
  padding: 0.65rem 0.8rem;
  color: #fee2e2;
  transform: translateX(-50%);
  backdrop-filter: blur(8px);
  box-shadow: 0 1rem 3rem rgb(0 0 0 / 0.32), inset 0 1px rgb(255 255 255 / 0.04);
}
.battle-hud__event--travel { border-style: dashed; }
.battle-hud__event--fountain { border-color: rgb(103 232 249 / 0.35); background: rgb(7 30 34 / 0.9); color: #cffafe; }
.battle-hud__event--urgent { border-color: rgb(251 146 60 / 0.8); background: linear-gradient(135deg, rgb(67 29 18 / 0.95), rgb(30 14 12 / 0.94)); box-shadow: 0 1rem 3rem rgb(0 0 0 / 0.36), 0 0 1.4rem rgb(249 115 22 / 0.22), inset 0 1px rgb(255 255 255 / 0.06); }
.battle-hud__event-heading { display: flex; justify-content: space-between; gap: 0.5rem; font-size: 0.7rem; }
.battle-hud__event-heading span { color: #fda4af; font-size: 0.6rem; }
.battle-hud__event--urgent .battle-hud__event-heading span { color: #fed7aa; font-weight: 800; letter-spacing: 0.06em; }
.battle-hud__event--fountain .battle-hud__event-heading span { color: #67e8f9; }
.battle-hud__event p { margin: 0.25rem 0 0.4rem; font-size: 0.62rem; opacity: 0.8; }
.battle-hud__event-bar { height: 0.28rem; overflow: hidden; background: rgb(0 0 0 / 0.5); }
.battle-hud__event-bar i { display: block; height: 100%; background: linear-gradient(90deg, #ef4444, #fbbf24); transition: width 120ms linear; }
.battle-hud__event--fountain .battle-hud__event-bar i { background: linear-gradient(90deg, #22d3ee, #a7f3d0); }
.battle-hud__event small { display: block; margin-top: 0.3rem; color: rgb(254 226 226 / 0.7); font-size: 0.57rem; }

.battle-hud--compact .battle-hud__status {
  top: max(0.6rem, env(safe-area-inset-top));
  left: max(0.6rem, env(safe-area-inset-left));
  width: min(15rem, calc(100% - 9rem));
  transform: none;
}

.battle-hud--compact .battle-hud__vitals-heading { margin-bottom: 0.28rem; font-size: 0.62rem; }
.battle-hud--compact .battle-hud__vitals,
.battle-hud--compact .battle-hud__boss { padding: 0.42rem 0.55rem; }
.battle-hud--compact .battle-hud__event { bottom: max(0.6rem, env(safe-area-inset-bottom)); width: min(22rem, calc(100% - 1.2rem)); }

.battle-hud__compact-spell {
  position: absolute;
  top: max(10rem, calc(env(safe-area-inset-top) + 9rem));
  right: max(0.6rem, env(safe-area-inset-right));
  display: flex;
  align-items: center;
  gap: 0.45rem;
  width: min(12rem, calc(100% - 17rem));
  min-width: 9.5rem;
  border: 1px solid rgb(125 211 252 / 0.32);
  border-radius: 0.35rem;
  background: linear-gradient(135deg, rgb(9 29 38 / 0.9), rgb(8 16 13 / 0.88));
  padding: 0.38rem 0.45rem;
  color: #e0f2fe;
  box-shadow: var(--ui-shadow), inset 0 1px rgb(255 255 255 / 0.06);
  backdrop-filter: blur(10px);
}

.battle-hud__compact-spell-icon { position: relative; display: grid; place-items: center; flex: 0 0 1.85rem; width: 1.85rem; height: 1.85rem; border-radius: 0.32rem; }
.battle-hud__compact-spell-icon :deep(.artifact-icon) { width: 1.85rem; height: 1.85rem; }
.battle-hud__compact-spell-copy { min-width: 0; }
.battle-hud__compact-spell-copy strong,
.battle-hud__compact-spell-copy small { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.battle-hud__compact-spell-copy strong { font-size: 0.62rem; }
.battle-hud__compact-spell-copy small { color: rgb(224 242 254 / 0.7); font-size: 0.55rem; }
.battle-hud__compact-spell kbd { margin-left: auto; border: 1px solid rgb(125 211 252 / 0.35); border-bottom-width: 2px; border-radius: 0.25rem; background: rgb(14 116 144 / 0.18); padding: 0.14rem 0.25rem; color: #bae6fd; font-size: 0.5rem; }

.battle-hud__compact-meta {
  position: absolute;
  top: max(5.15rem, calc(env(safe-area-inset-top) + 4.55rem));
  left: max(0.6rem, env(safe-area-inset-left));
  display: grid;
  gap: 0.15rem;
  width: min(15rem, calc(100% - 9rem));
  border-left: 2px solid rgb(167 243 208 / 0.44);
  border-radius: 0.25rem;
  background: linear-gradient(90deg, rgb(8 23 16 / 0.84), rgb(8 16 13 / 0.5));
  padding: 0.34rem 0.55rem;
  color: #d1fae5;
  box-shadow: inset 0 1px rgb(255 255 255 / 0.04);
  backdrop-filter: blur(8px);
}

.battle-hud__compact-meta strong { color: #fde68a; font-size: 0.62rem; letter-spacing: 0.08em; }
.battle-hud__compact-meta span { color: rgb(209 250 229 / 0.72); font-family: ui-monospace, monospace; font-size: 0.55rem; }
.battle-hud__compact-streak { position: absolute; top: max(8.15rem, calc(env(safe-area-inset-top) + 7.55rem)); left: max(0.6rem, env(safe-area-inset-left)); display: flex; align-items: center; gap: 0.5rem; border: 1px solid rgb(251 191 36 / 0.6); border-radius: 0.25rem; background: linear-gradient(90deg, rgb(70 43 12 / 0.9), rgb(20 16 10 / 0.76)); padding: 0.34rem 0.55rem; color: #fef3c7; box-shadow: 0 0 1rem rgb(245 158 11 / 0.16); backdrop-filter: blur(8px); }
.battle-hud__compact-streak strong { color: #fde68a; font-size: 0.64rem; letter-spacing: 0.08em; }
.battle-hud__compact-streak span { color: rgb(254 243 199 / 0.72); font-family: ui-monospace, monospace; font-size: 0.55rem; }

@media (max-width: 28rem) {
  .battle-hud__compact-spell { width: auto; min-width: 0; }
  .battle-hud__compact-spell-copy { display: none; }
  .battle-hud__compact-meta { width: min(13rem, calc(100% - 8rem)); }
}

.battle-hud__artifact strong,
.battle-hud__artifact small,
.battle-hud__spell strong,
.battle-hud__spell small {
  display: block;
}

.battle-hud__artifact strong,
.battle-hud__spell strong {
  font-size: 0.75rem;
}

.battle-hud__artifact small,
.battle-hud__spell small,
.battle-hud__muted {
  color: rgb(214 211 209 / 0.65);
  font-size: 0.65rem;
}

.battle-hud__spell-status--ready {
  color: var(--hud-jade);
  text-shadow: 0 0 0.8rem rgb(110 231 183 / 0.35);
}

.battle-hud__stage {
  display: block;
  color: #fef3c7;
  font-family: ui-serif, "Songti SC", serif;
  font-size: 1rem;
}

.battle-hud__stats {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 0.35rem;
  margin: 0.8rem 0;
}

.battle-hud__stats div {
  border: 1px solid rgb(255 255 255 / 0.1);
  border-top-color: rgb(245 216 138 / 0.18);
  background: linear-gradient(180deg, rgb(255 255 255 / 0.055), rgb(255 255 255 / 0.018));
  padding: 0.45rem 0.25rem;
  text-align: center;
}

.battle-hud__stats dt {
  color: rgb(214 211 209 / 0.55);
  font-size: 0.55rem;
}

.battle-hud__stats dd {
  margin: 0.15rem 0 0;
  font-family: ui-monospace, monospace;
  font-size: 0.7rem;
}

.battle-hud__elite { margin: 0.2rem 0 0.8rem; color: #fde68a; font-size: 0.65rem; }
.battle-hud__elite span { display: flex; justify-content: space-between; gap: 0.5rem; }
.battle-hud__elite small { color: rgb(253 230 138 / 0.65); }
.battle-hud__elite-bar { height: 0.3rem; margin-top: 0.3rem; overflow: hidden; background: rgb(0 0 0 / 0.55); }
.battle-hud__elite-bar i { display: block; height: 100%; background: linear-gradient(90deg, #dc6c51, #f59e0b); transition: width 120ms linear; }

.battle-hud__spell {
  border-top: 1px solid rgb(255 255 255 / 0.08);
  padding-top: 0.8rem;
}

.battle-hud__spell kbd {
  margin-left: auto;
  border: 1px solid rgb(125 211 252 / 0.35);
  border-bottom-width: 2px;
  border-radius: 0.25rem;
  background: rgb(14 116 144 / 0.18);
  padding: 0.2rem 0.35rem;
  color: #bae6fd;
  font-size: 0.55rem;
}

@media (max-aspect-ratio: 19/9) {
  .battle-hud__wing {
    top: auto;
    bottom: max(0.75rem, env(safe-area-inset-bottom));
    transform: none;
  }

  .battle-hud__wing--left {
    display: none;
  }
}

@media (hover: none), (pointer: coarse) {
  .battle-hud__wing {
    display: none;
  }

  .battle-hud__status {
    left: max(0.75rem, env(safe-area-inset-left));
    width: min(16rem, calc(100% - 10rem));
    transform: none;
  }

  .battle-hud__event { bottom: 7rem; }
}
</style>
