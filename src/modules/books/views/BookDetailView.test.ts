import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import BookDetailView from './BookDetailView.vue'
import { en } from '../../../i18n/messages/en'
import { es } from '../../../i18n/messages/es'
import type { LibraryBook } from '../../../types/books'
import type { ReadingSessionRecord } from '../../../types/reading'

vi.mock('pinia', async () => {
  const actual = await vi.importActual<typeof import('pinia')>('pinia')
  return {
    ...actual,
    storeToRefs: <T extends object>(store: T) => store,
  }
})

const mocks = vi.hoisted(() => {
  const activeBook = { value: null as LibraryBook | null }
  const sessionsByBook = { value: [] as ReadingSessionRecord[] }

  return {
    routeParams: { id: 'book-1' },
    routerPush: vi.fn(),
    ensureLibraryLoaded: vi.fn(),
    selectLibraryBook: vi.fn(),
    getLibraryBookById: vi.fn(() => activeBook.value),
    ensureBookSessionsLoaded: vi.fn(async () => sessionsByBook.value),
    getSessionsForBook: vi.fn(() => sessionsByBook.value),
    updateSession: vi.fn(),
    deleteSession: vi.fn(),
    recalculateBookProgressFromSessions: vi.fn(),
    ensureHistoryLoaded: vi.fn(),
    getRecordsForBook: vi.fn(() => []),
    syncBookDay: vi.fn(),
    ensureMemoriesLoaded: vi.fn(),
    getMemoriesForBook: vi.fn(() => []),
    addMemory: vi.fn(),
    updateBookMetadata: vi.fn(),
    removeFromLibrary: vi.fn(),
    toggleFavorite: vi.fn(),
    clearSyncQueuedMessage: vi.fn(),
    notificationsInfo: vi.fn(),
    notificationsSuccess: vi.fn(),
    notificationsError: vi.fn(),
    booksErrorKey: { value: null as string | null },
    activeBook,
    sessionsByBook,
    favoriteUpdatingIds: { value: [] as string[] },
    metadataUpdatingIds: { value: [] as string[] },
    deletingIds: { value: [] as string[] },
    syncQueuedMessageKey: { value: null as string | null },
  }
})

vi.mock('../../../stores/books', () => ({
  useBooksStore: () => ({
    favoriteUpdatingIds: mocks.favoriteUpdatingIds,
    metadataUpdatingIds: mocks.metadataUpdatingIds,
    deletingIds: mocks.deletingIds,
    syncQueuedMessageKey: mocks.syncQueuedMessageKey,
    getLibraryBookById: mocks.getLibraryBookById,
    ensureLibraryLoaded: mocks.ensureLibraryLoaded,
    selectLibraryBook: mocks.selectLibraryBook,
    toggleFavorite: mocks.toggleFavorite,
    updateBookMetadata: mocks.updateBookMetadata,
    removeFromLibrary: mocks.removeFromLibrary,
    recalculateBookProgressFromSessions: mocks.recalculateBookProgressFromSessions,
    clearSyncQueuedMessage: mocks.clearSyncQueuedMessage,
    get errorKey() {
      return mocks.booksErrorKey.value
    },
  }),
}))

vi.mock('../../../stores/auth', () => ({
  useAuthStore: () => ({
    user: { value: { uid: 'user-1' } },
  }),
}))

vi.mock('../../../stores/sessions', () => ({
  useSessionsStore: () => ({
    ensureBookSessionsLoaded: mocks.ensureBookSessionsLoaded,
    getSessionsForBook: mocks.getSessionsForBook,
    updateSession: mocks.updateSession,
    deleteSession: mocks.deleteSession,
  }),
}))

vi.mock('../../../stores/readingPlanHistory', () => ({
  useReadingPlanHistoryStore: () => ({
    ensureHistoryLoaded: mocks.ensureHistoryLoaded,
    getRecordsForBook: mocks.getRecordsForBook,
    syncBookDay: mocks.syncBookDay,
  }),
}))

vi.mock('../../../stores/notifications', () => ({
  useNotificationsStore: () => ({
    info: mocks.notificationsInfo,
    success: mocks.notificationsSuccess,
    error: mocks.notificationsError,
  }),
}))

vi.mock('../../../stores/memories', () => ({
  useMemoriesStore: () => ({
    saving: false,
    errorKey: null,
    ensureMemoriesLoaded: mocks.ensureMemoriesLoaded,
    getMemoriesForBook: mocks.getMemoriesForBook,
    addMemory: mocks.addMemory,
  }),
}))

vi.mock('vue-router', () => ({
  useRoute: () => ({ params: mocks.routeParams }),
  useRouter: () => ({ push: mocks.routerPush }),
  RouterLink: {
    props: ['to'],
    template: '<a href="#"><slot /></a>',
  },
}))

function makeI18n() {
  return createI18n({
    legacy: false,
    locale: 'en',
    fallbackLocale: 'en',
    messages: { en, es },
  })
}

function mountView() {
  return mount(BookDetailView, {
    global: {
      plugins: [makeI18n()],
      stubs: {
        ConfirmModal: {
          name: 'ConfirmModal',
          props: ['open', 'title', 'message', 'confirmLabel', 'cancelLabel', 'loading', 'danger'],
          emits: ['cancel', 'confirm'],
          template: `
            <div v-if="open" class="confirm-modal-stub">
              <p>{{ title }}</p>
              <p>{{ message }}</p>
              <button type="button" @click="$emit('cancel')">{{ cancelLabel }}</button>
              <button type="button" @click="$emit('confirm')">{{ confirmLabel }}</button>
            </div>
          `,
        },
        IconButton: {
          props: ['label'],
          template: '<button type="button" @click="$emit(\'click\')">{{ label }}</button>',
        },
        ReadingPlanCard: {
          name: 'ReadingPlanCard',
          template: '<div data-test="reading-plan-card">Reading plan card</div>',
        },
        BookOrganizer: true,
        BookCompanion: true,
        ManualReadingSession: true,
        BookReadingRecap: true,
        QuickMemoryForm: true,
        StatusBadge: true,
        StarRating: {
          name: 'StarRating',
          props: {
            modelValue: Number,
            readonly: Boolean,
            size: Number,
          },
          emits: ['update:modelValue'],
          template: '<span class="star-rating-stub">{{ modelValue }}</span>',
        },
        RouterLink: true,
      },
    },
  })
}

async function openActivityTab(wrapper: ReturnType<typeof mountView>) {
  await wrapper.find('#book-tab-activity').trigger('click')
}

async function openMetadataModal(wrapper: ReturnType<typeof mountView>) {
  await wrapper.find('[aria-label="More book actions"]').trigger('click')
  const editButton = wrapper.findAll('button').find((button) => button.text().includes('Edit metadata'))
  expect(editButton).toBeDefined()
  await editButton!.trigger('click')
}

describe('BookDetailView reading pace', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.activeBook.value = {
      id: 'book-1',
      source: 'manual',
      externalId: 'book-1',
      title: 'Deep Work',
      authors: ['Cal Newport'],
      coverUrl: null,
      totalPages: 300,
      favorite: false,
      currentPage: 120,
      status: 'reading',
      completedAt: null,
      rating: null,
      note: null,
      readingPlan: null,
    }
    mocks.sessionsByBook.value = []
    mocks.ensureLibraryLoaded.mockResolvedValue(undefined)
    mocks.ensureBookSessionsLoaded.mockResolvedValue([])
    mocks.recalculateBookProgressFromSessions.mockResolvedValue(undefined)
    mocks.updateBookMetadata.mockResolvedValue(undefined)
    mocks.removeFromLibrary.mockResolvedValue(undefined)
    mocks.toggleFavorite.mockResolvedValue(undefined)
    mocks.routerPush.mockResolvedValue(undefined)
    mocks.booksErrorKey.value = null
  })

  afterEach(() => {
    mocks.routeParams.id = 'book-1'
  })

  it('calculates pace using only valid sessions and shows remaining estimate', async () => {
    mocks.sessionsByBook.value = [
      { id: 's1', bookId: 'book-1', pagesRead: 20, durationSeconds: 1800 },
      { id: 's2', bookId: 'book-1', pagesRead: 10, durationSeconds: 600 },
      { id: 's3', bookId: 'book-1', pagesRead: 0, durationSeconds: 600 },
      { id: 's4', bookId: 'book-1', pagesRead: 5, durationSeconds: 0 },
    ]
    mocks.ensureBookSessionsLoaded.mockResolvedValue(mocks.sessionsByBook.value)

    const wrapper = mountView()
    await flushPromises()
    await openActivityTab(wrapper)

    const text = wrapper.text()
    expect(text).toContain('Reading pace')
    expect(text).toContain('Total reading time')
    expect(text).toContain('50 minutes')
    expect(text).toContain('1 minute 20 seconds')
    expect(text).toContain('Time per 10 pages: 13 minutes 20 seconds')
    expect(text).toContain('Based on 30 pages from 2 sessions')
    expect(text).toContain('4 hours')
  })

  it('saves normalized book tags through the existing metadata flow', async () => {
    const wrapper = mountView()
    await flushPromises()
    await wrapper.get('input[placeholder="Fantasy, reread, recommendations"]').setValue('Fantasía, Releer, fantasía')
    await wrapper.findAll('button').find((button) => button.text() === 'Save tags')!.trigger('click')
    await flushPromises()
    expect(mocks.updateBookMetadata).toHaveBeenCalledWith('book-1', expect.objectContaining({ tags: ['fantasía', 'releer'] }), { trackStreak: false })
  })

  it('shows fallback when there are no valid sessions', async () => {
    mocks.sessionsByBook.value = [{ id: 's1', bookId: 'book-1', pagesRead: 0, durationSeconds: 0 }]
    mocks.ensureBookSessionsLoaded.mockResolvedValue(mocks.sessionsByBook.value)

    const wrapper = mountView()
    await flushPromises()
    await openActivityTab(wrapper)

    expect(wrapper.text()).toContain('Record a session with time and pages to calculate your pace.')
  })

  it('hides estimated remaining time when total pages are unknown', async () => {
    mocks.activeBook.value = {
      ...mocks.activeBook.value!,
      totalPages: null,
    }
    mocks.sessionsByBook.value = [{ id: 's1', bookId: 'book-1', pagesRead: 20, durationSeconds: 1800 }]
    mocks.ensureBookSessionsLoaded.mockResolvedValue(mocks.sessionsByBook.value)

    const wrapper = mountView()
    await flushPromises()
    await openActivityTab(wrapper)

    const text = wrapper.text()
    expect(text).toContain('1 minute 30 seconds')
    expect(text).not.toContain('Estimated remaining time')
  })

  it('shows accumulated time, distinct reading days, and finished status clearly', async () => {
    mocks.activeBook.value = { ...mocks.activeBook.value!, status: 'finished', currentPage: 300 }
    mocks.sessionsByBook.value = [
      { id: 's1', bookId: 'book-1', pagesRead: 10, durationSeconds: 90000, startedAt: new Date(2026, 0, 2, 12) },
      { id: 's2', bookId: 'book-1', pagesRead: 5, durationSeconds: 60, startedAt: new Date(2026, 1, 3, 12) },
      { id: 's3', bookId: 'book-1', pagesRead: 0, durationSeconds: 30, startedAt: new Date(2026, 1, 3, 15) },
    ]
    mocks.ensureBookSessionsLoaded.mockResolvedValue(mocks.sessionsByBook.value)

    const wrapper = mountView()
    await flushPromises()
    await openActivityTab(wrapper)

    expect(wrapper.text()).toContain('1 day 1 hour')
    expect(wrapper.text()).toContain('Different days with reading: 2')
    expect(wrapper.text()).toContain('between 2026-01-02 and 2026-02-03')
    expect(wrapper.text()).toContain('No pages remaining')
  })

  it('retains seconds when calculating a pace below one minute', async () => {
    mocks.sessionsByBook.value = [{ id: 's1', bookId: 'book-1', pagesRead: 10, durationSeconds: 25 }]
    mocks.ensureBookSessionsLoaded.mockResolvedValue(mocks.sessionsByBook.value)
    const wrapper = mountView()
    await flushPromises()
    await openActivityTab(wrapper)

    expect(wrapper.text()).toContain('3 seconds')
    expect(wrapper.text()).toContain('Time per 10 pages: 25 seconds')
  })

  it('keeps start reading session action for books already in reading status', async () => {
    const wrapper = mountView()
    await flushPromises()

    expect(wrapper.text()).toContain('Start reading session')
    expect(wrapper.text()).not.toContain('Start Reading')
  })

  it('shows the summary first and switches sections through accessible tabs', async () => {
    const wrapper = mountView()
    await flushPromises()

    const startReadingButton = wrapper.findAll('button').find((button) => button.text().includes('Start reading session'))
    expect(startReadingButton).toBeDefined()
    expect(wrapper.find('[role="tablist"]').exists()).toBe(true)
    expect(wrapper.find('#book-tab-summary').attributes('aria-selected')).toBe('true')
    expect(wrapper.text()).toContain('Today')
    expect(wrapper.text()).not.toContain('Reading pace')

    await wrapper.find('#book-tab-memories').trigger('click')
    expect(wrapper.find('#book-tab-memories').attributes('aria-selected')).toBe('true')
    expect(wrapper.find('quick-memory-form-stub').exists()).toBe(true)

    await openActivityTab(wrapper)
    expect(wrapper.find('#book-tab-activity').attributes('aria-selected')).toBe('true')
    expect(wrapper.text()).toContain('Reading pace')
  })

  it('moves between tabs with arrow keys', async () => {
    const wrapper = mountView()
    await flushPromises()

    await wrapper.find('#book-tab-summary').trigger('keydown', { key: 'ArrowRight' })
    expect(wrapper.find('#book-tab-memories').attributes('aria-selected')).toBe('true')

    await wrapper.find('#book-tab-memories').trigger('keydown', { key: 'End' })
    expect(wrapper.find('#book-tab-activity').attributes('aria-selected')).toBe('true')
  })

  it('shows Start Reading and updates status for wishlist books before navigating', async () => {
    mocks.activeBook.value = {
      ...mocks.activeBook.value!,
      status: 'wishlist',
    }

    const wrapper = mountView()
    await flushPromises()

    const startReadingButton = wrapper.findAll('button').find((button) => button.text().includes('Start Reading'))
    expect(startReadingButton).toBeDefined()
    await startReadingButton!.trigger('click')

    expect(mocks.updateBookMetadata).toHaveBeenCalledWith('book-1', {
      coverUrl: null,
      totalPages: 300,
      currentPage: 120,
      status: 'reading',
      rating: null,
      note: null,
      abandonedReason: null,
    })
    expect(mocks.routerPush).toHaveBeenCalledWith({ name: 'reading', query: { bookId: 'book-1' } })
  })

  it('shows Start Reading and updates status for paused books before navigating', async () => {
    mocks.activeBook.value = {
      ...mocks.activeBook.value!,
      status: 'paused',
    }

    const wrapper = mountView()
    await flushPromises()

    const startReadingButton = wrapper.findAll('button').find((button) => button.text().includes('Start Reading'))
    expect(startReadingButton).toBeDefined()
    await startReadingButton!.trigger('click')

    expect(mocks.updateBookMetadata).toHaveBeenCalledWith('book-1', {
      coverUrl: null,
      totalPages: 300,
      currentPage: 120,
      status: 'reading',
      rating: null,
      note: null,
      abandonedReason: null,
    })
    expect(mocks.routerPush).toHaveBeenCalledWith({ name: 'reading', query: { bookId: 'book-1' } })
  })

  it('does not navigate and shows error when status update fails before Start Reading', async () => {
    mocks.activeBook.value = {
      ...mocks.activeBook.value!,
      status: 'wishlist',
    }
    mocks.updateBookMetadata.mockImplementation(async () => {
      mocks.booksErrorKey.value = 'books.updateBookError'
    })

    const wrapper = mountView()
    await flushPromises()

    const startReadingButton = wrapper.findAll('button').find((button) => button.text().includes('Start Reading'))
    expect(startReadingButton).toBeDefined()
    await startReadingButton!.trigger('click')

    expect(mocks.routerPush).not.toHaveBeenCalledWith({ name: 'reading', query: { bookId: 'book-1' } })
    expect(mocks.notificationsError).toHaveBeenCalled()
  })

  it('keeps completed date field hidden inline when transitioning to finished', async () => {
    const wrapper = mountView()
    await flushPromises()

    await openMetadataModal(wrapper)
    expect(wrapper.find('input[type="date"]').exists()).toBe(false)

    const statusSelect = wrapper.find('select')
    await statusSelect.setValue('finished')
    expect(wrapper.find('input[type="date"]').exists()).toBe(false)
  })

  it('shows completed metadata inline when editing an already finished book', async () => {
    mocks.activeBook.value = {
      ...mocks.activeBook.value!,
      status: 'finished',
      currentPage: 300,
      completedAt: '2026-01-01T12:00:00.000Z',
      rating: 4,
      note: 'great',
    }

    const wrapper = mountView()
    await flushPromises()

    await openMetadataModal(wrapper)

    expect(wrapper.find('input[type="date"]').exists()).toBe(true)
  })

  it('hides reading plan and shows reread action for finished books', async () => {
    mocks.activeBook.value = {
      ...mocks.activeBook.value!,
      status: 'finished',
      currentPage: 300,
      completedAt: '2026-01-01T12:00:00.000Z',
      rating: 4,
      readingPlan: {
        targetDate: null,
        dailyPagesGoal: 20,
        reminderEnabled: false,
        reminderTime: null,
        reminderDays: null,
        startDate: '2026-01-01',
        startPage: 0,
      },
    }

    const wrapper = mountView()
    await flushPromises()

    expect(wrapper.find('[data-test="reading-plan-card"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('Read again')
  })

  it('opens reread confirmation and does nothing when cancelled', async () => {
    mocks.activeBook.value = {
      ...mocks.activeBook.value!,
      status: 'finished',
      currentPage: 300,
      completedAt: '2026-01-01T12:00:00.000Z',
      rating: 4,
    }

    const wrapper = mountView()
    await flushPromises()

    const rereadButton = wrapper.findAll('button').find((button) => button.text().includes('Read again'))
    expect(rereadButton).toBeDefined()
    await rereadButton!.trigger('click')

    expect(wrapper.text()).toContain('Read this book again?')

    const cancelButton = wrapper.findAll('button').find((button) => button.text().includes('Cancel'))
    expect(cancelButton).toBeDefined()
    await cancelButton!.trigger('click')

    expect(mocks.updateBookMetadata).not.toHaveBeenCalled()
    expect(mocks.routerPush).not.toHaveBeenCalledWith({ name: 'reading', query: { bookId: 'book-1' } })
  })

  it('moves finished book back to reading and navigates when reread is confirmed', async () => {
    mocks.activeBook.value = {
      ...mocks.activeBook.value!,
      status: 'finished',
      currentPage: 300,
      completedAt: '2026-01-01T12:00:00.000Z',
      rating: 4.5,
      note: 'great',
      readingPlan: {
        targetDate: null,
        dailyPagesGoal: 20,
        reminderEnabled: false,
        reminderTime: null,
        reminderDays: null,
        startDate: '2026-01-01',
        startPage: 0,
      },
    }

    const wrapper = mountView()
    await flushPromises()

    const rereadButton = wrapper.findAll('button').find((button) => button.text().includes('Read again'))
    expect(rereadButton).toBeDefined()
    await rereadButton!.trigger('click')

    const confirmButton = wrapper.findAll('.confirm-modal-stub button').find((button) => button.text().includes('Read again'))
    expect(confirmButton).toBeDefined()
    await confirmButton!.trigger('click')

    expect(mocks.updateBookMetadata).toHaveBeenCalledWith('book-1', {
      coverUrl: null,
      totalPages: 300,
      currentPage: 0,
      status: 'reading',
      rating: 4.5,
      note: 'great',
      readingPlan: {
        targetDate: null,
        dailyPagesGoal: 20,
        reminderEnabled: false,
        reminderTime: null,
        reminderDays: null,
        startDate: '2026-01-01',
        startPage: 0,
      },
      abandonedReason: null,
    })
    expect(mocks.routerPush).toHaveBeenCalledWith({ name: 'reading', query: { bookId: 'book-1' } })
  })

  it('blocks completion modal save when completed date is in the future', async () => {
    mocks.activeBook.value = {
      ...mocks.activeBook.value!,
      rating: 4,
    }
    const wrapper = mountView()
    await flushPromises()

    await openMetadataModal(wrapper)
    await wrapper.find('select').setValue('finished')
    await wrapper.findAll('button').find((button) => button.text().includes('Save changes'))!.trigger('click')

    const modalDateInput = wrapper.find('input[type="date"]')
    expect(modalDateInput.exists()).toBe(true)

    const tomorrow = new Date()
    tomorrow.setDate(tomorrow.getDate() + 1)
    const month = String(tomorrow.getMonth() + 1).padStart(2, '0')
    const day = String(tomorrow.getDate()).padStart(2, '0')
    const futureDate = `${tomorrow.getFullYear()}-${month}-${day}`
    await modalDateInput.setValue(futureDate)
    await wrapper.findAll('button').find((button) => button.text().includes('Save rating'))!.trigger('click')

    expect(mocks.updateBookMetadata).not.toHaveBeenCalled()
    expect(mocks.notificationsError).toHaveBeenCalled()
  })

  it('uses today as default completed date in modal and saves valid completion metadata', async () => {
    mocks.activeBook.value = {
      ...mocks.activeBook.value!,
      rating: 4,
    }
    const wrapper = mountView()
    await flushPromises()

    await openMetadataModal(wrapper)
    await wrapper.find('select').setValue('finished')
    await wrapper.findAll('button').find((button) => button.text().includes('Save changes'))!.trigger('click')

    const modalDateInput = wrapper.find('input[type="date"]')
    expect(modalDateInput.exists()).toBe(true)

    const today = new Date()
    const month = String(today.getMonth() + 1).padStart(2, '0')
    const day = String(today.getDate()).padStart(2, '0')
    const todayDate = `${today.getFullYear()}-${month}-${day}`
    expect((modalDateInput.element as HTMLInputElement).value).toBe(todayDate)

    await wrapper.findAll('button').find((button) => button.text().includes('Save rating'))!.trigger('click')

    expect(mocks.updateBookMetadata).toHaveBeenCalledWith(
      'book-1',
      expect.objectContaining({
        status: 'finished',
        rating: expect.any(Number),
        completedAt: expect.any(Date),
      }),
    )
  })

  it('allows saving 0 stars when completing a book', async () => {
    const wrapper = mountView()
    await flushPromises()

    await openMetadataModal(wrapper)
    await wrapper.find('select').setValue('finished')
    await wrapper.findAll('button').find((button) => button.text().includes('Save changes'))!.trigger('click')

    const ratingInput = wrapper.findAllComponents({ name: 'StarRating' }).find((item) => !item.props('readonly'))
    expect(ratingInput).toBeDefined()
    ratingInput!.vm.$emit('update:modelValue', 0)
    await flushPromises()
    await wrapper.findAll('button').find((button) => button.text().includes('Save rating'))!.trigger('click')

    expect(mocks.notificationsError).not.toHaveBeenCalled()
    expect(mocks.updateBookMetadata).toHaveBeenCalledWith(
      'book-1',
      expect.objectContaining({
        status: 'finished',
        rating: 0,
      }),
    )
  })

  it('saves half-star rating when completing a book', async () => {
    const wrapper = mountView()
    await flushPromises()

    await openMetadataModal(wrapper)
    await wrapper.find('select').setValue('finished')
    await wrapper.findAll('button').find((button) => button.text().includes('Save changes'))!.trigger('click')

    const ratingInput = wrapper.findAllComponents({ name: 'StarRating' }).find((item) => !item.props('readonly'))
    expect(ratingInput).toBeDefined()
    ratingInput!.vm.$emit('update:modelValue', 4.5)
    await flushPromises()
    await wrapper.findAll('button').find((button) => button.text().includes('Save rating'))!.trigger('click')

    expect(mocks.updateBookMetadata).toHaveBeenCalledWith(
      'book-1',
      expect.objectContaining({
        status: 'finished',
        rating: 4.5,
      }),
    )
  })

  it('saves half-star rating when editing an already finished book', async () => {
    mocks.activeBook.value = {
      ...mocks.activeBook.value!,
      status: 'finished',
      currentPage: 300,
      completedAt: '2026-01-01T12:00:00.000Z',
      rating: 4,
    }

    const wrapper = mountView()
    await flushPromises()

    await openMetadataModal(wrapper)

    const ratingInput = wrapper.findAllComponents({ name: 'StarRating' }).find((item) => !item.props('readonly'))
    expect(ratingInput).toBeDefined()
    ratingInput!.vm.$emit('update:modelValue', 4.5)
    await flushPromises()
    await wrapper.findAll('button').find((button) => button.text().includes('Save changes'))!.trigger('click')

    expect(mocks.updateBookMetadata).toHaveBeenCalledWith(
      'book-1',
      expect.objectContaining({
        status: 'finished',
        rating: 4.5,
      }),
    )
  })
})
