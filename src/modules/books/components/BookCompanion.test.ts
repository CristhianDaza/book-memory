import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { describe, expect, it, vi } from 'vitest'
import BookCompanion from './BookCompanion.vue'
import { en } from '../../../i18n/messages/en'
import { es } from '../../../i18n/messages/es'
import type { LibraryBook } from '../../../types/books'

const mocks = vi.hoisted(() => ({ addMemory: vi.fn(), getMemoriesForBook: vi.fn(), success: vi.fn(), error: vi.fn() }))
vi.mock('../../../stores/memories', () => ({ useMemoriesStore: () => ({ ...mocks, errorKey: null, saving: false }) }))
vi.mock('../../../stores/notifications', () => ({ useNotificationsStore: () => mocks }))

describe('book companion', () => {
  it('hides future notes and saves character notes with their page', async () => {
    mocks.getMemoriesForBook.mockReturnValue([{ id: 'm', page: 40, content: 'Secret', tags: ['book:character'] }])
    const book: LibraryBook = { id: 'b', source: 'manual', externalId: '1', title: 'Book', authors: [],
      coverUrl: null, totalPages: 100, currentPage: 20, status: 'reading', favorite: false, rating: null, note: null, readingPlan: null }
    const wrapper = mount(BookCompanion, { props: { book }, global: { plugins: [createI18n({ legacy: false, locale: 'en', messages: { en, es } })] } })
    expect(wrapper.find('details').exists()).toBe(true)
    expect(wrapper.find('details').attributes('open')).toBeUndefined()
    await wrapper.find('input').setValue('25')
    await wrapper.find('textarea').setValue('Rin: protagonist')
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(mocks.addMemory).toHaveBeenCalledWith(expect.objectContaining({ content: 'Rin: protagonist', page: 25, tags: ['book:character'] }))
  })
})
