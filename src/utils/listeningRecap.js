// 聽歌回顧：依期間統計播放記錄（本週、本月、上個月、今年、全部）

import { history, dateKey } from './playHistory'

export const recapPeriods = [
  { key: 'week', label: '本週' },
  { key: 'month', label: '本月' },
  { key: 'lastMonth', label: '上個月' },
  { key: 'year', label: '今年' },
  { key: 'all', label: '全部' }
]

export const periodRange = (period, now = new Date()) => {
  const start = new Date(now)
  start.setHours(0, 0, 0, 0)
  let end = now
  if (period === 'week') {
    // 週一開始
    start.setDate(start.getDate() - ((start.getDay() + 6) % 7))
  } else if (period === 'month') {
    start.setDate(1)
  } else if (period === 'lastMonth') {
    start.setDate(1)
    end = new Date(start)
    start.setMonth(start.getMonth() - 1)
  } else if (period === 'year') {
    start.setMonth(0, 1)
  } else {
    return { start: new Date(0), end: now }
  }
  return { start, end }
}

const DAY_MS = 86400000

export const buildRecap = (period) => {
  const { start, end } = periodRange(period)
  const startMs = start.getTime()
  const endMs = end.getTime()
  const startKey = dateKey(start)
  const endKey = dateKey(new Date(endMs - 1))

  const plays = history.plays.filter((play) => play.at >= startMs && play.at < endMs)

  const hours = new Array(24).fill(0)
  const weekdays = new Array(7).fill(0) // 週一到週日
  const activeDays = new Set()
  let totalSeconds = 0
  for (const [day, perHour] of Object.entries(history.listening)) {
    if (day < startKey || day > endKey) continue
    const daySeconds = perHour.reduce((sum, seconds) => sum + seconds, 0)
    if (daySeconds <= 0) continue
    activeDays.add(day)
    totalSeconds += daySeconds
    perHour.forEach((seconds, hour) => { hours[hour] += seconds })
    const [y, m, d] = day.split('-').map(Number)
    weekdays[(new Date(y, m - 1, d).getDay() + 6) % 7] += daySeconds
  }
  for (const play of plays) activeDays.add(dateKey(new Date(play.at)))

  // 最長連續天數
  const sortedDays = [...activeDays].sort()
  let longestStreak = 0
  let streak = 0
  let previous = null
  for (const day of sortedDays) {
    const [y, m, d] = day.split('-').map(Number)
    const time = new Date(y, m - 1, d).getTime()
    streak = previous !== null && Math.round((time - previous) / DAY_MS) === 1 ? streak + 1 : 1
    longestStreak = Math.max(longestStreak, streak)
    previous = time
  }

  const counts = new Map()
  for (const play of plays) {
    const entry = counts.get(play.videoId) || { videoId: play.videoId, title: play.title, count: 0 }
    entry.count += 1
    counts.set(play.videoId, entry)
  }
  const topSongs = [...counts.values()].sort((a, b) => b.count - a.count).slice(0, 5)

  const newSongs = Object.entries(history.stats)
    .filter(([, stats]) => stats.firstPlayedAt >= startMs && stats.firstPlayedAt < endMs)
    .sort((a, b) => b[1].firstPlayedAt - a[1].firstPlayedAt)
    .slice(0, 10)
    .map(([videoId, stats]) => ({ videoId, title: stats.title, firstPlayedAt: stats.firstPlayedAt }))

  const peakHour = hours.some((s) => s > 0) ? hours.indexOf(Math.max(...hours)) : -1
  const peakWeekday = weekdays.some((s) => s > 0) ? weekdays.indexOf(Math.max(...weekdays)) : -1

  return {
    totalSeconds,
    playCount: plays.length,
    distinctSongs: counts.size,
    daysListened: activeDays.size,
    longestStreak,
    topSongs,
    newSongs,
    hours,
    weekdays,
    peakHour,
    peakWeekday
  }
}

export const formatDuration = (seconds) => {
  const total = Math.round(seconds / 60)
  const h = Math.floor(total / 60)
  const m = total % 60
  if (h === 0) return `${m} 分鐘`
  return m === 0 ? `${h} 小時` : `${h} 小時 ${m} 分`
}
