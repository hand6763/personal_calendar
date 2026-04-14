<script setup>
import { computed, onMounted, reactive, ref } from 'vue';
import { addMonths, buildMonthDays, formatDayLabel, formatMonthLabel, toDateKey } from './date';
import { deleteEvent, getAllEvents, saveEvent } from './db';
import { getHolidayName } from './holidays';

const todayKey = toDateKey(new Date());
const currentMonth = ref(new Date(new Date().getFullYear(), new Date().getMonth(), 1));
const selectedDate = ref(todayKey);
const events = ref([]);
const isReady = ref(false);
const dbError = ref('');
const online = ref(navigator.onLine);
const viewMode = ref('list');
const isModalOpen = ref(false);

const form = reactive({
  id: '',
  title: '',
  date: todayKey,
  time: currentHourTime(),
  memo: '',
});

const weekdays = ['日', '月', '火', '水', '木', '金', '土'];

const monthDays = computed(() => buildMonthDays(currentMonth.value));
const monthLabel = computed(() => formatMonthLabel(currentMonth.value));
const selectedLabel = computed(() => formatDayLabel(selectedDate.value));
const selectedEvents = computed(() => events.value.filter((event) => event.date === selectedDate.value));
const sortedEvents = computed(() =>
  [...events.value].sort((a, b) => `${a.date} ${a.time || ''}`.localeCompare(`${b.date} ${b.time || ''}`))
);
const eventCountByDate = computed(() =>
  events.value.reduce((map, event) => {
    map[event.date] = (map[event.date] || 0) + 1;
    return map;
  }, {})
);

function dayClass(day) {
  return {
    muted: !day.inMonth,
    today: day.isToday,
    selected: selectedDate === day.key,
    saturday: day.date.getDay() === 6,
    sunday: day.date.getDay() === 0,
    holiday: Boolean(getHolidayName(day.key)),
  };
}

function currentHourTime() {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:00`;
}

function resetForm(date = selectedDate.value) {
  form.id = '';
  form.title = '';
  form.date = date;
  form.time = currentHourTime();
  form.memo = '';
}

function selectDay(dateKey) {
  selectedDate.value = dateKey;
}

function openNewEvent(date = selectedDate.value) {
  resetForm(date);
  isModalOpen.value = true;
}

function closeModal() {
  isModalOpen.value = false;
}

function moveMonth(amount) {
  currentMonth.value = addMonths(currentMonth.value, amount);
}

async function loadEvents() {
  dbError.value = '';
  try {
    events.value = await getAllEvents();
  } catch (error) {
    dbError.value = '予定の読み込みに失敗しました。Safariのプライベートブラウズでは保存できない場合があります。';
    console.error(error);
  } finally {
    isReady.value = true;
  }
}

async function submitEvent() {
  if (!form.title.trim()) return;

  dbError.value = '';
  try {
    const saved = await saveEvent({ ...form });
    const index = events.value.findIndex((event) => event.id === saved.id);
    if (index >= 0) {
      events.value.splice(index, 1, saved);
    } else {
      events.value.push(saved);
    }
    events.value.sort((a, b) => `${a.date} ${a.time || ''}`.localeCompare(`${b.date} ${b.time || ''}`));
    selectedDate.value = saved.date;
    resetForm(saved.date);
    closeModal();
  } catch (error) {
    dbError.value = '予定を保存できませんでした。端末の空き容量やブラウザ設定を確認してください。';
    console.error(error);
  }
}

function editEvent(event) {
  form.id = event.id;
  form.title = event.title;
  form.date = event.date;
  form.time = event.time || '';
  form.memo = event.memo || '';
  isModalOpen.value = true;
}

async function removeEvent(id) {
  dbError.value = '';
  try {
    await deleteEvent(id);
    events.value = events.value.filter((event) => event.id !== id);
    if (form.id === id) {
      resetForm();
      closeModal();
    }
  } catch (error) {
    dbError.value = '予定を削除できませんでした。';
    console.error(error);
  }
}

onMounted(() => {
  loadEvents();
  window.addEventListener('online', () => {
    online.value = true;
  });
  window.addEventListener('offline', () => {
    online.value = false;
  });
  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closeModal();
  });
});
</script>

<template>
  <main class="app-shell">
    <header class="topbar">
      <div>
        <p class="eyebrow">Personal Calendar</p>
        <h1>カレンダー</h1>
      </div>
      <span class="status" :class="{ offline: !online }">{{ online ? 'オンライン' : 'オフライン' }}</span>
    </header>

    <section class="view-toggle" aria-label="表示の切り替え">
      <button type="button" :class="{ active: viewMode === 'calendar' }" @click="viewMode = 'calendar'">
        カレンダー
      </button>
      <button type="button" :class="{ active: viewMode === 'list' }" @click="viewMode = 'list'">
        予定リスト
      </button>
    </section>

    <template v-if="viewMode === 'calendar'">
      <section class="month-nav" aria-label="月の切り替え">
        <button type="button" @click="moveMonth(-1)" aria-label="前の月">‹</button>
        <strong>{{ monthLabel }}</strong>
        <button type="button" @click="moveMonth(1)" aria-label="次の月">›</button>
      </section>

      <section class="calendar" aria-label="月表示カレンダー">
        <div v-for="day in weekdays" :key="day" class="weekday">{{ day }}</div>
        <button
          v-for="day in monthDays"
          :key="day.key"
          type="button"
          class="day"
          :class="dayClass(day)"
          @click="selectDay(day.key)"
        >
          <span>{{ day.date.getDate() }}</span>
          <em v-if="getHolidayName(day.key)">{{ getHolidayName(day.key) }}</em>
          <small v-if="eventCountByDate[day.key]">{{ eventCountByDate[day.key] }}</small>
        </button>
      </section>
    </template>

    <p v-if="dbError" class="notice">{{ dbError }}</p>
    <p v-else-if="!isReady" class="notice">予定を読み込み中です。</p>

    <section v-if="viewMode === 'calendar'" class="day-panel" aria-label="選択日の予定">
      <div class="section-heading">
        <h2>{{ selectedLabel }}</h2>
        <button type="button" class="text-button" @click="openNewEvent()">新規入力</button>
      </div>

      <div v-if="selectedEvents.length" class="event-list">
        <article v-for="event in selectedEvents" :key="event.id" class="event-card">
          <div>
            <time v-if="event.time">{{ event.time }}</time>
            <h3>{{ event.title }}</h3>
            <p v-if="event.memo">{{ event.memo }}</p>
          </div>
          <div class="event-actions">
            <button type="button" @click="editEvent(event)">編集</button>
            <button type="button" class="danger" @click="removeEvent(event.id)">削除</button>
          </div>
        </article>
      </div>
      <p v-else class="empty">この日の予定はありません。</p>
    </section>

    <section v-else class="list-panel" aria-label="入力済みの予定リスト">
      <div class="section-heading">
        <h2>入力済みの予定</h2>
        <button type="button" class="text-button" @click="openNewEvent(todayKey)">新規入力</button>
      </div>

      <div v-if="sortedEvents.length" class="event-list">
        <article v-for="event in sortedEvents" :key="event.id" class="event-card">
          <div>
            <time>{{ formatDayLabel(event.date) }}{{ event.time ? ` ${event.time}` : '' }}</time>
            <h3>{{ event.title }}</h3>
            <p v-if="event.memo">{{ event.memo }}</p>
          </div>
          <div class="event-actions">
            <button type="button" @click="editEvent(event)">編集</button>
            <button type="button" class="danger" @click="removeEvent(event.id)">削除</button>
          </div>
        </article>
      </div>
      <p v-else class="empty">入力済みの予定はありません。</p>
    </section>

    <button type="button" class="fab" aria-label="予定を追加" @click="openNewEvent()">＋</button>

    <teleport to="body">
      <div v-if="isModalOpen" class="modal-backdrop" role="presentation" @click.self="closeModal">
        <section class="modal" role="dialog" aria-modal="true" aria-label="予定の入力">
          <div class="modal-heading">
            <h2>{{ form.id ? '予定を編集' : '予定を追加' }}</h2>
            <button type="button" class="icon-button" aria-label="閉じる" @click="closeModal">×</button>
          </div>

          <form @submit.prevent="submitEvent">
            <label>
              日付
              <input v-model="form.date" type="date" required />
            </label>
            <label>
              時刻
              <input v-model="form.time" type="time" step="600" />
            </label>
            <label class="wide">
              タイトル
              <input v-model="form.title" type="text" required maxlength="80" placeholder="例: 買い物" />
            </label>
            <label class="wide">
              メモ
              <textarea v-model="form.memo" rows="3" maxlength="500" placeholder="必要なことだけメモ"></textarea>
            </label>
            <div class="form-actions">
              <button type="button" class="secondary" @click="closeModal">キャンセル</button>
              <button type="submit">{{ form.id ? '更新する' : '保存する' }}</button>
            </div>
          </form>
        </section>
      </div>
    </teleport>
  </main>
</template>
