<script setup lang="ts">
import { computed } from 'vue'
import type { BattleRadarMarker } from '../../game/session/GameSession'

const props = defineProps<{
  markers: readonly BattleRadarMarker[]
  compact?: boolean
}>()

const radarSummary = computed(() => {
  let enemyCount = 0
  let eliteCount = 0
  let bossCount = 0

  for (const marker of props.markers) {
    if (marker.kind === 'enemy') {
      enemyCount += Math.max(1, Math.round(marker.strength ?? 1))
    } else if (marker.kind === 'elite') {
      eliteCount += 1
    } else if (marker.kind === 'boss') {
      bossCount += 1
    }
  }

  const threats = enemyCount + eliteCount
  if (bossCount > 0) {
    return threats > 0 ? `妖气 ${threats} · 妖王` : '妖王出现'
  }
  return threats > 0 ? `妖气 ${threats}` : '暂无妖气'
})

const radarAriaLabel = computed(() => `战场雷达，${radarSummary.value}`)

function markerStyle(marker: BattleRadarMarker) {
  const position = { left: `${marker.x * 100}%`, top: `${marker.y * 100}%` }
  const strength = marker.strength ?? 1
  if (marker.kind === 'enemy') {
    return {
      ...position,
      '--pin-size': `${Math.min(15, 4 + strength * 1.4)}px`,
      opacity: Math.min(0.85, 0.38 + strength * 0.06),
    }
  }
  if (marker.kind === 'spirit') {
    return { ...position, '--pin-size': `${Math.min(9, 3 + Math.sqrt(strength))}px` }
  }
  return position
}
</script>

<template>
  <aside class="battle-radar" :class="{ 'battle-radar--compact': props.compact }" :aria-label="radarAriaLabel">
    <header class="battle-radar__heading">
      <h2>战场雷达</h2>
      <span aria-hidden="true">{{ radarSummary }}</span>
    </header>
    <div class="battle-radar__map" aria-hidden="true">
      <div class="battle-radar__plots">
        <span
          v-for="marker in markers"
          :key="marker.id"
          class="battle-radar__pin"
          :class="`battle-radar__pin--${marker.kind}`"
          :style="markerStyle(marker)"
        />
      </div>
    </div>
    <div class="battle-radar__legend" aria-hidden="true">
      <span><i class="battle-radar__legend-dot battle-radar__legend-dot--player" />我方</span>
      <span><i class="battle-radar__legend-dot battle-radar__legend-dot--enemy" />妖气</span>
      <span><i class="battle-radar__legend-dot battle-radar__legend-dot--boss" />妖王</span>
    </div>
  </aside>
</template>

<style scoped>
.battle-radar {
  width: 10.5rem;
  overflow: hidden;
  border: 1px solid rgb(225 190 102 / 0.42);
  border-radius: 0.35rem;
  background: rgb(6 15 11 / 0.9);
  box-shadow: 0 0.7rem 1.4rem rgb(0 0 0 / 0.22);
}

.battle-radar--compact { width: 6rem; }

.battle-radar__heading {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.35rem;
  min-width: 0;
  padding: 0.28rem 0.48rem;
  border-bottom: 1px solid rgb(225 190 102 / 0.24);
  background: rgb(34 42 28 / 0.68);
}

.battle-radar__heading h2 {
  min-width: 0;
  overflow: hidden;
  margin: 0;
  color: #f5d88a;
  font-size: 0.68rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.battle-radar__heading span {
  flex: 0 0 auto;
  color: rgb(254 202 202 / 0.78);
  font-family: ui-monospace, monospace;
  font-size: 0.5rem;
  white-space: nowrap;
}

.battle-radar__map {
  position: relative;
  aspect-ratio: 1;
  background-image: linear-gradient(to right, rgb(167 243 208 / 0.09) 1px, transparent 1px),
    linear-gradient(to bottom, rgb(167 243 208 / 0.09) 1px, transparent 1px);
  background-size: 25% 25%;
  background-position: -1px -1px;
}

.battle-radar__plots { position: absolute; inset: 6px; }

.battle-radar__pin {
  position: absolute;
  width: var(--pin-size, 6px);
  height: var(--pin-size, 6px);
  border-radius: 50%;
  transform: translate(-50%, -50%);
}

.battle-radar__pin--enemy { background: #ec765e; }
.battle-radar__pin--spirit { background: #6ee7b7; opacity: 0.75; }
.battle-radar__pin--village, .battle-radar__pin--spring, .battle-radar__pin--boss {
  border-radius: 1px;
  transform: translate(-50%, -50%) rotate(45deg);
}
.battle-radar__pin--village { background: #d6b96d; }
.battle-radar__pin--spring { background: #38bdf8; }
.battle-radar__pin--elite { --pin-size: 8px; background: #f59e0b; border: 1px solid #fff0b5; }
.battle-radar__pin--boss { --pin-size: 9px; background: #d8b4fe; border: 1px solid #f3e8ff; }
.battle-radar__pin--lair { --pin-size: 9px; border-radius: 1px; background: #9f292a; border: 1px solid #fca5a5; }
.battle-radar__pin--fountain { --pin-size: 10px; background: #0e4050; border: 2px solid #a5f3fc; }
.battle-radar__pin--player {
  --pin-size: 9px;
  border: 1px solid white;
  background: #67e8f9;
  box-shadow: 0 0 5px rgb(103 232 249 / 0.6);
}

.battle-radar__legend {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.3rem;
  padding: 0.28rem 0.45rem 0.35rem;
  color: rgb(231 229 228 / 0.72);
  font-size: 0.5rem;
  letter-spacing: 0.02em;
}

.battle-radar__legend span { display: inline-flex; align-items: center; gap: 0.18rem; white-space: nowrap; }
.battle-radar__legend-dot { width: 0.34rem; height: 0.34rem; border-radius: 50%; box-shadow: 0 0 0.28rem currentColor; }
.battle-radar__legend-dot--player { background: #67e8f9; color: #67e8f9; }
.battle-radar__legend-dot--enemy { background: #ec765e; color: #ec765e; }
.battle-radar__legend-dot--boss { border-radius: 1px; background: #d8b4fe; color: #d8b4fe; transform: rotate(45deg); }

.battle-radar--compact .battle-radar__heading span,
.battle-radar--compact .battle-radar__legend { display: none; }
</style>
