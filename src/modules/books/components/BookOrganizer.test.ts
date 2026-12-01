import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { describe, expect, it, vi } from 'vitest'
import BookOrganizer from './BookOrganizer.vue'
import { en } from '../../../i18n/messages/en'
import { es } from '../../../i18n/messages/es'
import type { LibraryBook } from '../../../types/books'

const mocks = vi.hoisted(() => ({ updateBookMetadata: vi.fn(), success: vi.fn(), error: vi.fn(), info: vi.fn() }))
vi.mock('../../../stores/books', () => ({ useBooksStore: () => ({
  library: [], metadataUpdatingIds: [], errorKey: null, syncQueuedMessageKey: null, updateBookMetadata: mocks.updateBookMetadata,
}) }))
vi.mock('../../../stores/notifications', () => ({ useNotificationsStore: () => mocks }))

describe('book organizer', () => {
  it('saves series, order, priority and reflection', async () => {
    const book: LibraryBook = { id: 'b', source: 'manual', externalId: '1', title: 'Book', authors: [],
      coverUrl: null, totalPages: 300, currentPage: 20, status: 'wishlist', favorite: false, rating: null, note: null, readingPlan: null }
    const wrapper = mount(BookOrganizer, { props: { book }, global: { plugins: [createI18n({ legacy: false, locale: 'en', messages: { en, es } })] } })
    await wrapper.findAll('input')[0]!.setValue('Trilogy')
    await wrapper.findAll('input')[1]!.setValue('2')
    await wrapper.find('select').setValue('1')
    await wrapper.find('textarea').setValue('Recommended by a friend')
    await wrapper.get('button').trigger('click')
    await flushPromises()
    expect(mocks.updateBookMetadata).toHaveBeenCalledWith('b', expect.objectContaining({ seriesName: 'Trilogy', seriesOrder: 2, priority: 1, note: 'Recommended by a friend' }), { trackStreak: false })
  })
})
