import type { ReadingSessionRecord } from '../types/reading'
import { toDate } from './memories'

function validSession(session: ReadingSessionRecord): boolean {
  return Number.isFinite(session.pagesRead) && (session.pagesRead ?? 0) > 0 &&
    Number.isFinite(session.durationSeconds) && (session.durationSeconds ?? 0) > 0
}

export function isUnusualSession(session: ReadingSessionRecord, history: ReadingSessionRecord[]): boolean {
  if (!validSession(session)) return false
  const pages = session.pagesRead ?? 0
  const rate = pages * 60 / (session.durationSeconds ?? 1)
  if (pages >= 100 && rate >= 4) return true
  const rates = history.filter((entry) => entry.id !== session.id && entry.bookId === session.bookId && validSession(entry))
    .map((entry) => (entry.pagesRead ?? 0) * 60 / (entry.durationSeconds ?? 1))
    .sort((a, b) => a - b)
  if (rates.length < 3 || pages < 30) return false
  const middle = Math.floor(rates.length / 2)
  const median = rates.length % 2 ? rates[middle]! : (rates[middle - 1]! + rates[middle]!) / 2
  return rate >= 2 && rate > median * 4
}

export function recentFinishEstimate(sessions: ReadingSessionRecord[], remainingPages: number | null, now = new Date()): Date | null {
  if (remainingPages === null || remainingPages <= 0) return null
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const start = new Date(today)
  start.setDate(start.getDate() - 27)
  const recent = sessions.filter((session) => {
    const date = toDate(session.startedAt)
    return date && date >= start && date < new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1) &&
      validSession(session) && !isUnusualSession(session, sessions)
  })
  const days = new Set(recent.map((session) => {
    const date = toDate(session.startedAt)!
    return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`
  }))
  if (days.size < 2) return null
  const total = recent.reduce((sum, session) => sum + (session.pagesRead ?? 0), 0)
  const elapsedDays = Math.max(1, Math.ceil(remainingPages / (total / 28)))
  if (!Number.isFinite(elapsedDays) || elapsedDays > 3650) return null
  const result = new Date(today)
  result.setDate(result.getDate() + elapsedDays)
  return result
}
