<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useBooksStore } from '../../../stores/books'
import type { BookSearchResult } from '../../../types/books'

const { t } = useI18n()
const books = useBooksStore()
const candidates = ref<BookSearchResult[]>([])
const invalidCount = ref(0)
const error = ref('')
const result = ref('')
const saving = ref(false)
function fingerprint(title: string, authors: string[]) {
  return `${title.trim().toLocaleLowerCase()}|${authors.map((name) => name.trim().toLocaleLowerCase()).sort().join('|')}`
}
const preview = computed(() => {
  const known = new Set(books.library.map((book) => fingerprint(book.title, book.authors)))
  const ids = new Set(books.library.map((book) => book.id))
  return candidates.value.map((book) => {
    const key = fingerprint(book.title, book.authors)
    const id = book.id.replace(':', '_')
    const duplicate = known.has(key) || ids.has(id)
    known.add(key)
    ids.add(id)
    return { book, duplicate }
  })
})
const readyCount = computed(() => preview.value.filter((entry) => !entry.duplicate).length)

async function onFile(event: Event) {
  candidates.value = []
  invalidCount.value = 0
  error.value = ''
  result.value = ''
  const file = (event.target as HTMLInputElement).files?.[0]
  if (!file) return
  if (file.size > 5 * 1024 * 1024) { error.value = t('extras.importTooLarge'); return }
  try {
    const parsed: unknown = JSON.parse(await file.text())
    const values = Array.isArray(parsed) ? parsed : parsed && typeof parsed === 'object' && 'library' in parsed ? parsed.library : null
    if (!Array.isArray(values) || values.length > 1000) throw new Error('invalid')
    for (const entry of values) {
      if (!entry || typeof entry !== 'object') { invalidCount.value++; continue }
      const value = entry as Record<string, unknown>
      const source = value.source
      const externalId = value.externalId
      if (!['openlibrary', 'google', 'manual'].includes(String(source)) || typeof externalId !== 'string' || !externalId.trim() || externalId.includes('/') || externalId.includes(':') ||
        typeof value.title !== 'string' || !value.title.trim() || !Array.isArray(value.authors) ||
        !value.authors.every((author) => typeof author === 'string')) { invalidCount.value++; continue }
      candidates.value.push({
        id: `${source}:${externalId}`,
        source: source as BookSearchResult['source'],
        title: value.title.trim(),
        authors: value.authors,
        coverUrl: typeof value.coverUrl === 'string' ? value.coverUrl : null,
        totalPages: typeof value.totalPages === 'number' && Number.isInteger(value.totalPages) && value.totalPages > 0 ? value.totalPages : null,
        publishedYear: null,
      })
    }
    await books.ensureLibraryLoaded()
    if (books.errorKey) throw new Error('library')
  } catch {
    candidates.value = []
    error.value = t('extras.importInvalid')
  } finally {
    ;(event.target as HTMLInputElement).value = ''
  }
}
async function importBooks() {
  saving.value = true
  result.value = ''
  let count = 0
  for (const entry of preview.value.filter((item) => !item.duplicate)) {
    await books.addSearchResultToLibrary(entry.book)
    if (books.errorKey) {
      result.value = t('extras.importPartial', { count })
      break
    }
    count++
  }
  if (!result.value) result.value = t('extras.importDone', { count })
  saving.value = false
}
</script>

<template>
  <section class="bm-subtle-panel">
    <h2 class="bm-section-title">{{ t('extras.importTitle') }}</h2>
    <p class="bm-muted mt-1 text-sm">{{ t('extras.importHint') }}</p>
    <input type="file" accept="application/json,.json" class="mt-3 block w-full text-sm" :disabled="saving" @change="onFile">
    <p v-if="error" role="alert" class="mt-2 text-sm text-(--app-danger)">{{ error }}</p>
    <p v-if="result" role="status" class="bm-muted mt-2 text-sm">{{ result }}</p>
    <template v-if="preview.length || invalidCount">
      <p class="bm-muted mt-3 text-sm">{{ t('extras.importPreview', { ready: readyCount, duplicate: preview.length - readyCount, invalid: invalidCount }) }}</p>
      <ul class="mt-2 max-h-48 space-y-1 overflow-y-auto text-sm">
        <li v-for="entry in preview" :key="entry.book.id">{{ entry.book.title }} · {{ entry.book.authors.join(', ') }} <span v-if="entry.duplicate" class="bm-muted">({{ t('extras.importDuplicate') }})</span></li>
      </ul>
      <button type="button" class="bm-button bm-button-primary mt-3" :disabled="saving || !readyCount" @click="importBooks">{{ t('extras.importAction') }}</button>
    </template>
  </section>
</template>
