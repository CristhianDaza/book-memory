import { describe, expect, it } from 'vitest'
import { isUnusualSession, recentFinishEstimate } from './readingInsights'
import type { ReadingSessionRecord } from '../types/reading'

describe('reading insights', () => {
  it('flags a very fast large session without requiring history', () => {
    const session = { id: '1', bookId: 'b', pagesRead: 330, durationSeconds: 47 * 60 }
    expect(isUnusualSession(session, [])).toBe(true)
    expect(isUnusualSession({ ...session, durationSeconds: 8 * 3600 }, [])).toBe(false)
  })

  it('compares with a median of at least three sessions from the same book', () => {
    const history: ReadingSessionRecord[] = [1, 2, 3].map((id) => ({
      id: String(id), bookId: 'b', pagesRead: 20, durationSeconds: 1800,
    }))
    const candidate = { id: '4', bookId: 'b', pagesRead: 40, durationSeconds: 600 }
    expect(isUnusualSession(candidate, history)).toBe(true)
    expect(isUnusualSession(candidate, history.slice(0, 2))).toBe(false)
  })

  it('projects from recent calendar days only with multiple active days and excludes outliers', () => {
    const now = new Date(2026, 10, 30, 12)
    const sessions: ReadingSessionRecord[] = [
      { id: '1', bookId: 'b', pagesRead: 14, durationSeconds: 1200, startedAt: new Date(2026, 10, 29) },
      { id: '2', bookId: 'b', pagesRead: 14, durationSeconds: 1200, startedAt: new Date(2026, 10, 30) },
      { id: '3', bookId: 'b', pagesRead: 330, durationSeconds: 1200, startedAt: new Date(2026, 10, 30) },
    ]
    expect(recentFinishEstimate(sessions, 28, now)).toEqual(new Date(2026, 11, 28))
    expect(recentFinishEstimate(sessions.slice(1), 28, now)).toBeNull()
    expect(recentFinishEstimate(sessions, 0, now)).toBeNull()
  })
})
