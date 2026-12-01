<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useMemoriesStore } from '../../../stores/memories'
import { useNotificationsStore } from '../../../stores/notifications'
import type { LibraryBook } from '../../../types/books'

const props = defineProps<{ book: LibraryBook }>()
const { t } = useI18n()
const memories = useMemoriesStore()
const notifications = useNotificationsStore()
const kind = ref('character')
const text = ref('')
const page = ref('')
const entries = computed(() => memories.getMemoriesForBook(props.book.id).filter((entry) =>
  entry.tags.some((tag) => ['book:character', 'book:place', 'book:concept'].includes(tag)),
))

async function save() {
  if (!text.value.trim()) return
  const parsedPage = String(page.value).trim() ? Number(page.value) : null
  if (parsedPage !== null && (!Number.isInteger(parsedPage) || parsedPage < 0)) return
  await memories.addMemory({
    bookId: props.book.id,
    kind: 'idea',
    content: text.value.trim(),
    page: parsedPage,
    tags: [`book:${kind.value}`],
  })
  if (memories.errorKey) notifications.error(t(memories.errorKey))
  else {
    text.value = ''
    page.value = ''
    notifications.success(t('memories.saved'))
  }
}
</script>

<template>
  <section class="bm-disclosure">
    <h2 class="bm-eyebrow">{{ t('extras.companion') }}</h2>
    <div class="bm-disclosure-body">
      <p class="bm-muted text-sm">{{ t('extras.companionHint') }}</p>
      <form class="mt-3 grid gap-2" @submit.prevent="save">
        <div class="grid gap-2 sm:grid-cols-2">
          <label class="bm-label">{{ t('extras.companionType') }}
            <select v-model="kind" class="bm-select mt-1 text-sm">
              <option value="character">{{ t('extras.character') }}</option>
              <option value="place">{{ t('extras.place') }}</option>
              <option value="concept">{{ t('extras.concept') }}</option>
            </select>
          </label>
          <label class="bm-label">{{ t('memories.pageLabel') }}<input v-model="page" type="number" min="0" step="1" class="bm-input mt-1 text-sm"></label>
        </div>
        <label class="bm-label">{{ t('extras.companionContent') }}<textarea v-model="text" maxlength="5000" required class="bm-input mt-1 text-sm" /></label>
        <button type="submit" class="bm-button bm-button-primary" :disabled="memories.saving">{{ t('memories.saveAction') }}</button>
      </form>
      <ul class="mt-3 space-y-2">
        <li v-for="entry in entries" :key="entry.id" class="bm-subtle-panel text-sm">
          <p class="bm-muted text-xs">{{ t(`extras.${entry.tags.includes('book:character') ? 'character' : entry.tags.includes('book:place') ? 'place' : 'concept'}`) }} · {{ t('memories.pageLabel') }}: {{ entry.page ?? '—' }}</p>
          <details v-if="entry.page !== null && entry.page > book.currentPage" class="mt-1"><summary>{{ t('extras.revealSpoiler') }}</summary><p class="mt-1 whitespace-pre-line">{{ entry.content }}</p></details>
          <p v-else class="mt-1 whitespace-pre-line">{{ entry.content }}</p>
        </li>
      </ul>
    </div>
  </section>
</template>
