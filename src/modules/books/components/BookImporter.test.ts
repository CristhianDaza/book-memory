import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import BookImporter from './BookImporter.vue'
import { en } from '../../../i18n/messages/en'
import { es } from '../../../i18n/messages/es'

const mocks = vi.hoisted(() => ({
  library: [{ id: 'manual_1', title: 'Existing', authors: ['Author'] }],
  ensureLibraryLoaded: vi.fn(),
  addSearchResultToLibrary: vi.fn(),
  errorKey: null,
}))
vi.mock('../../../stores/books', () => ({ useBooksStore: () => mocks }))

describe('book import preview', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.ensureLibraryLoaded.mockResolvedValue(undefined)
    mocks.addSearchResultToLibrary.mockResolvedValue(undefined)
  })
  it('skips existing and repeated books before importing', async () => {
    const wrapper = mount(BookImporter, { global: { plugins: [createI18n({ legacy: false, locale: 'en', messages: { en, es } })] } })
    const file = new File([''], 'books.json', { type: 'application/json' })
    Object.defineProperty(file, 'text', { value: async () => JSON.stringify({ library: [
      { source: 'manual', externalId: '1', title: 'Existing', authors: ['Author'] },
      { source: 'manual', externalId: '2', title: 'New', authors: ['Writer'] },
      { source: 'manual', externalId: '3', title: 'New', authors: ['Writer'] },
    ] }) })
    const input = wrapper.get('input[type="file"]')
    Object.defineProperty(input.element, 'files', { value: [file], configurable: true })
    await input.trigger('change')
    await flushPromises()
    expect(wrapper.text()).toContain('Ready: 1 · Possible duplicates: 2')
    await wrapper.get('button').trigger('click')
    await flushPromises()
    expect(mocks.addSearchResultToLibrary).toHaveBeenCalledTimes(1)
    expect(mocks.addSearchResultToLibrary).toHaveBeenCalledWith(expect.objectContaining({ title: 'New' }))
  })
})
