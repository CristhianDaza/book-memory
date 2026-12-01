import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import ManualReadingSession from './ManualReadingSession.vue'
import { en } from '../../../i18n/messages/en'
import { es } from '../../../i18n/messages/es'
import type { LibraryBook } from '../../../types/books'

const mocks = vi.hoisted(() => ({
  createSession: vi.fn(),
  updateBookMetadata: vi.fn(),
  getSessionsForBook: vi.fn(),
  syncBookDay: vi.fn(),
}))
vi.mock('../../../stores/sessions', () => ({ useSessionsStore: () => ({ ...mocks, allSessions: [] }) }))
vi.mock('../../../stores/books', () => ({ useBooksStore: () => ({
  updateBookMetadata: mocks.updateBookMetadata,
  getLibraryBookById: () => null,
  errorKey: null,
}) }))
vi.mock('../../../stores/readingPlanHistory', () => ({ useReadingPlanHistoryStore: () => ({ syncBookDay: mocks.syncBookDay }) }))

const book: LibraryBook = {
  id: 'book', source: 'manual', externalId: '1', title: 'Book', authors: [], coverUrl: null,
  totalPages: 300, currentPage: 100, status: 'reading', favorite: false, rating: null, note: null, readingPlan: null,
}

describe('manual reading session', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.getSessionsForBook.mockReturnValue([{ startedAt: new Date(2026, 1, 1) }])
    mocks.createSession.mockResolvedValue(undefined)
  })

  it('records an older session without overwriting current progress or marking today as read', async () => {
    const wrapper = mount(ManualReadingSession, {
      props: { book },
      global: { plugins: [createI18n({ legacy: false, locale: 'en', messages: { en, es } })] },
    })
    await wrapper.find('button').trigger('click')
    const inputs = wrapper.findAll('input')
    await inputs[0]!.setValue('2025-01-05')
    await inputs[1]!.setValue('20')
    await inputs[2]!.setValue('130')
    await inputs[3]!.setValue('45')
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(mocks.createSession).toHaveBeenCalledWith(expect.objectContaining({ pagesRead: 110 }), { trackStreak: false })
    expect(mocks.updateBookMetadata).not.toHaveBeenCalled()
    expect(wrapper.emitted('saved')).toHaveLength(1)
  })
})
