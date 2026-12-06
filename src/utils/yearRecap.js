import { allowsHours } from '../constants.js'

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/**
 * Aggregates library games that have PSN `lastPlayedAt` dates into per-year recaps.
 */
export function buildYearRecaps(library) {
  if (!library || typeof library !== 'object') {
    return { years: [], recapsByYear: {} }
  }

  const byYear = new Map()
  const startedByYear = new Map()

  for (const [sectionKey, section] of Object.entries(library)) {
    if (sectionKey.startsWith('_') || !Array.isArray(section?.games)) continue

    const games = section.games
    for (let idx = 0; idx < games.length; idx++) {
      const game = games[idx]
      if (!game) continue

      if (game.firstPlayedAt) {
        const fd = new Date(game.firstPlayedAt)
        if (!Number.isNaN(fd.getTime())) {
          const sy = fd.getFullYear()
          startedByYear.set(sy, (startedByYear.get(sy) || 0) + 1)
        }
      }

      if (!game.lastPlayedAt) continue
      const ld = new Date(game.lastPlayedAt)
      if (Number.isNaN(ld.getTime())) continue

      const year = ld.getFullYear()
      const month = ld.getMonth()
      const hours = allowsHours(sectionKey) && game.hoursPlayed > 0 ? Number(game.hoursPlayed) : 0

      if (!byYear.has(year)) byYear.set(year, [])
      byYear.get(year).push({
        game,
        sectionKey,
        sectionLabel: section.label || sectionKey,
        sectionIcon: section.icon || '🎮',
        idx,
        hours,
        lastPlayedMs: ld.getTime(),
        lastPlayedAt: game.lastPlayedAt,
        firstPlayedAt: game.firstPlayedAt || null,
        month,
      })
    }
  }

  const years = [...byYear.keys()].sort((a, b) => b - a)
  const recapsByYear = {}

  for (const year of years) {
    const entries = [...byYear.get(year)]
    entries.sort((a, b) => (b.hours - a.hours) || (b.lastPlayedMs - a.lastPlayedMs))

    const totalHours = Math.round(entries.reduce((sum, e) => sum + e.hours, 0) * 10) / 10
    const mostRecent = entries.reduce((best, cur) => (cur.lastPlayedMs > best.lastPlayedMs ? cur : best), entries[0])
    const topGame = entries[0]?.hours > 0 ? entries[0] : mostRecent

    const months = MONTH_NAMES.map((label, monthIdx) => ({
      monthIdx,
      label,
      count: 0,
      hours: 0,
    }))
    const sectionCounts = new Map()

    for (const item of entries) {
      const m = months[item.month]
      if (m) {
        m.count += 1
        m.hours = Math.round((m.hours + item.hours) * 10) / 10
      }

      if (!sectionCounts.has(item.sectionKey)) {
        sectionCounts.set(item.sectionKey, {
          key: item.sectionKey,
          label: item.sectionLabel,
          icon: item.sectionIcon,
          count: 0,
        })
      }
      sectionCounts.get(item.sectionKey).count += 1
    }

    const maxMonthCount = Math.max(1, ...months.map((m) => m.count))
    const activeMonths = months.filter((m) => m.count > 0).length
    const sections = [...sectionCounts.values()].map((s) => ({
      ...s,
      percent: entries.length > 0 ? (s.count / entries.length) * 100 : 0,
    }))

    recapsByYear[year] = {
      year,
      gamesCount: entries.length,
      startedCount: startedByYear.get(year) || 0,
      totalHours,
      activeMonths,
      topGame,
      mostRecent,
      months,
      maxMonthCount,
      sections,
      games: entries,
    }
  }

  return { years, recapsByYear }
}
