<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useBooksStore } from '../../../stores/books'
import { useNotificationsStore } from '../../../stores/notifications'
import type { LibraryBook } from '../../../types/books'

const props = defineProps<{ book: LibraryBook }>()
const { t } = useI18n()
const books = useBooksStore()
const notifications = useNotificationsStore()
const series = ref('')
const order = ref('')
const priority = ref('')
const note = ref('')
watch(() => props.book, (book) => {
  series.value = book.seriesName ?? ''
  order.value = book.seriesOrder ? String(book.seriesOrder) : ''
  priority.value = book.priority ? String(book.priority) : ''
  note.value = book.note ?? ''
}, { immediate: true })
const seriesBooks = computed(() => {
  const name = props.book.seriesName?.trim().toLocaleLowerCase()
  if (!name) return []
  return books.library.filter((book) => book.seriesName?.trim().toLocaleLowerCase() === name)
    .sort((a, b) => (a.seriesOrder ?? Infinity) - (b.seriesOrder ?? Infinity) || a.title.localeCompare(b.title))
})

async function save() {
  const parsedOrder = String(order.value).trim() ? Number(order.value) : null
  const parsedPriority = priority.value ? Number(priority.value) : null
  if (parsedOrder !== null && (!Number.isInteger(parsedOrder) || parsedOrder < 1)) return
  if (parsedPriority !== null && ![1, 2, 3].includes(parsedPriority)) return
  await books.updateBookMetadata(props.book.id, {
    totalPages: props.book.totalPages,
    currentPage: props.book.currentPage,
    status: props.book.status,
    seriesName: series.value.trim().slice(0, 120) || null,
    seriesOrder: parsedOrder,
    priority: parsedPriority,
    note: note.value.trim() || null,
  }, { trackStreak: false })
  if (books.errorKey) notifications.error(t(books.errorKey))
  else if (books.syncQueuedMessageKey) notifications.info(t(books.syncQueuedMessageKey))
  else notifications.success(t('extras.organizerSaved'))
}
</script>

<template>
  <section class="bm-subtle-panel">
    <h2 class="bm-section-title">{{ t('extras.organizer') }}</h2>
    <div class="mt-3 grid gap-2 sm:grid-cols-3">
      <label class="bm-label">{{ t('extras.series') }}<input v-model="series" maxlength="120" class="bm-input mt-1 text-sm"></label>
      <label class="bm-label">{{ t('extras.seriesOrder') }}<input v-model="order" type="number" min="1" step="1" class="bm-input mt-1 text-sm"></label>
      <label class="bm-label">{{ t('extras.priority') }}
        <select v-model="priority" class="bm-select mt-1 text-sm">
          <option value="">{{ t('extras.priorityNone') }}</option>
          <option value="1">{{ t('extras.priorityHigh') }}</option>
          <option value="2">{{ t('extras.priorityMedium') }}</option>
          <option value="3">{{ t('extras.priorityLow') }}</option>
        </select>
      </label>
    </div>
    <label class="bm-label mt-2 block">{{ t('extras.bookNote') }}<textarea v-model="note" maxlength="5000" class="bm-input mt-1 text-sm" /></label>
    <button type="button" class="bm-button mt-2" :disabled="books.metadataUpdatingIds.includes(book.id)" @click="save">{{ t('extras.saveOrganizer') }}</button>
    <div v-if="seriesBooks.length" class="mt-4">
      <h3 class="font-bold text-sm">{{ t('extras.seriesList', { series: book.seriesName }) }}</h3>
      <ul class="mt-2 space-y-1 text-sm">
        <li v-for="item in seriesBooks" :key="item.id">
          <RouterLink class="text-(--app-primary-strong) underline" :to="{ name: 'book-detail', params: { id: item.id } }">{{ item.seriesOrder ?? '—' }}. {{ item.title }}</RouterLink>
          <span class="bm-muted"> · {{ t(`books.status_${item.status}`) }} · {{ item.currentPage }}<template v-if="item.totalPages"> / {{ item.totalPages }}</template></span>
        </li>
      </ul>
    </div>
  </section>
</template>
