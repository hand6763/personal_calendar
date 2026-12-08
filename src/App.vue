<script setup>
import { computed, onMounted, reactive, ref } from 'vue';
import { addMonths, buildMonthDays, formatDayLabel, formatMonthLabel, toDateKey } from './date';
import { deleteEvent, getAllEvents, getAllTodos, restoreBackup, saveEvent } from './db';
import { getHolidayName } from './holidays';
import TodoPanel from './TodoPanel.vue';

const todayKey = toDateKey(new Date());
const currentMonth = ref(new Date(new Date().getFullYear(), new Date().getMonth(), 1));
const selectedDate = ref(todayKey);
const events = ref([]);
const todos = ref([]);
const isReady = ref(false);
const dataLoaded = ref(false);
const dbError = ref('');
const online = ref(navigator.onLine);
// スマホでは予定確認を優先するため、初期表示は一覧にする。
const viewMode = ref('list');
const isModalOpen = ref(false);
const isBackupModalOpen = ref(false);
const pendingDeleteEvent = ref(null);
const importMode = ref('merge');
const backupMessage = ref('');
const importing = ref(false);
const fileInput = ref(null);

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
// 一覧表示は直近の予定確認を優先し、現在日時以降の予定だけを近い順で見せる。
const sortedEvents = computed(() =>
  events.value
    .filter((event) => getEventDateTime(event) >= new Date())
    .sort((a, b) => getEventDateTime(a) - getEventDateTime(b))
);
const eventCountByDate = computed(() =>
  events.value.reduce((map, event) => {
    map[event.date] = (map[event.date] || 0) + 1;
    return map;
  }, {})
);

/**
 * 予定の日付と時刻をDateに変換する。
 * @param {object} event 予定レコード。
 * @returns {Date} 予定日時。
 */
function getEventDateTime(event) {
  return new Date(`${event.date}T${event.time || '23:59'}`);
}

/**
 * カレンダーセルに付ける状態クラスを返す。
 * @param {object} day buildMonthDaysで生成した日付情報。
 * @returns {object} Vueのclassバインディング用オブジェクト。
 */
function dayClass(day) {
  // 土日祝と選択状態の優先順位はCSS側で管理し、ここでは判定だけにする。
  return {
    muted: !day.inMonth,
    today: day.isToday,
    selected: selectedDate.value === day.key,
    saturday: day.date.getDay() === 6,
    sunday: day.date.getDay() === 0,
    holiday: Boolean(getHolidayName(day.key)),
  };
}

/**
 * 新規入力時に使う現在時刻の初期値を作る。
 * @returns {string} HH:00形式の時刻。
 */
function currentHourTime() {
  const now = new Date();
  // 新規入力の初期値は現在の「時」だけ使い、分は10分単位入力に合わせて00に寄せる。
  return `${String(now.getHours()).padStart(2, '0')}:00`;
}

/**
 * 入力フォームを指定日の新規予定状態に戻す。
 * @param {string} date 予定日としてセットする日付キー。
 */
function resetForm(date = selectedDate.value) {
  form.id = '';
  form.title = '';
  form.date = date;
  form.time = currentHourTime();
  form.memo = '';
}

/**
 * カレンダーで選択中の日付を変更する。
 * @param {string} dateKey 選択する日付キー。
 */
function selectDay(dateKey) {
  selectedDate.value = dateKey;
}

/**
 * 新規予定入力モーダルを開く。
 * @param {string} date 初期表示する予定日の日付キー。
 */
function openNewEvent(date = selectedDate.value) {
  resetForm(date);
  isModalOpen.value = true;
}

/**
 * 予定入力モーダルを閉じる。
 */
function closeModal() {
  isModalOpen.value = false;
}

/**
 * バックアップ操作モーダルを開く。
 */
function openBackupModal() {
  backupMessage.value = '';
  isBackupModalOpen.value = true;
}

/**
 * バックアップ操作モーダルを閉じる。
 */
function closeBackupModal() {
  if (!importing.value) isBackupModalOpen.value = false;
}

/**
 * 削除確認モーダルを開く。
 * @param {object} event 削除対象の予定レコード。
 */
function requestDeleteEvent(event) {
  pendingDeleteEvent.value = event;
}

/**
 * 削除確認モーダルを閉じる。
 */
function closeDeleteModal() {
  pendingDeleteEvent.value = null;
}

/**
 * 表示中のカレンダー月を前後に移動する。
 * @param {number} amount 増減する月数。
 */
function moveMonth(amount) {
  currentMonth.value = addMonths(currentMonth.value, amount);
}

/**
 * IndexedDBから予定を読み込み、画面表示用の配列に反映する。
 */
async function loadEvents() {
  dbError.value = '';
  try {
    [events.value, todos.value] = await Promise.all([getAllEvents(), getAllTodos()]);
    dataLoaded.value = true;
  } catch (error) {
    dbError.value = '予定とToDoを読み込めませんでした。他のタブを閉じて再読み込みしてください。';
    console.error(error);
  } finally {
    isReady.value = true;
  }
}

/**
 * 入力中の予定を保存し、一覧とカレンダー表示へ即時反映する。
 */
async function submitEvent() {
  if (!form.title.trim()) return;

  dbError.value = '';
  try {
    const saved = await saveEvent({ ...form });
    const index = events.value.findIndex((event) => event.id === saved.id);
    // IndexedDBへ保存後、画面側の配列も同じレコードで差し替えて再読込なしに反映する。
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

/**
 * 既存予定を入力フォームへ読み込み、編集モーダルを開く。
 * @param {object} event 編集対象の予定レコード。
 */
function editEvent(event) {
  form.id = event.id;
  form.title = event.title;
  form.date = event.date;
  form.time = event.time || '';
  form.memo = event.memo || '';
  isModalOpen.value = true;
}

/**
 * 指定した予定を削除し、画面表示からも取り除く。
 * @param {string} id 削除する予定ID。
 */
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

/**
 * 確認済みの予定削除を実行する。
 */
async function confirmDeleteEvent() {
  if (!pendingDeleteEvent.value) return;
  const targetId = pendingDeleteEvent.value.id;
  closeDeleteModal();
  await removeEvent(targetId);
}

/**
 * 保存済み予定をJSONファイルとして書き出す。
 */
function exportBackup() {
  const backup = {
    app: 'personal-calendar',
    version: 2,
    exportedAt: new Date().toISOString(),
    events: events.value,
    todos: todos.value,
  };
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `personal-calendar-backup-${toDateKey(new Date())}.json`;
  link.click();
  URL.revokeObjectURL(url);
  backupMessage.value = 'バックアップを書き出しました。';
}

/**
 * ファイル選択を開いて、バックアップJSONを読み込む準備をする。
 */
function openImportFile() {
  backupMessage.value = '';
  fileInput.value?.click();
}

/**
 * 選択されたバックアップJSONを読み込む。
 * @param {Event} event ファイル選択イベント。
 */
async function importBackup(event) {
  const file = event.target.files?.[0];
  if (!file || importing.value) return;

  const replace = importMode.value === 'replace';
  importing.value = true;
  backupMessage.value = '読み込み中です。';
  try {
    const text = await file.text();
    const backup = JSON.parse(text);
    const importedEvents = validateBackupEvents(backup);
    const importedTodos = validateBackupTodos(backup);

    if (replace) {
      const target = importedTodos === undefined ? '予定' : '予定とToDo';
      if (!window.confirm(`現在の${target}をバックアップ内容に置き換えます。よろしいですか？`)) {
        backupMessage.value = '';
        return;
      }
    }

    await restoreBackup(importedEvents, importedTodos, replace);
    [events.value, todos.value] = await Promise.all([getAllEvents(), getAllTodos()]);
    const count = importedTodos === undefined
      ? `予定${importedEvents.length}件`
      : `予定${importedEvents.length}件、ToDo${importedTodos.length}件`;
    backupMessage.value = `${count}を読み込みました。`;
  } catch (error) {
    backupMessage.value = 'バックアップを読み込めませんでした。JSONファイルの内容を確認してください。';
    console.error(error);
  } finally {
    importing.value = false;
    event.target.value = '';
  }
}

/**
 * バックアップJSONから予定配列を取り出し、保存可能な形だけに絞る。
 * @param {object} backup 読み込んだバックアップJSON。
 * @returns {Array<object>} 検証済みの予定配列。
 */
function validateBackupEvents(backup) {
  if (!Array.isArray(backup?.events)) {
    throw new Error('Invalid backup format');
  }

  return backup.events.map((event) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(event.date || '') || !event.title?.trim()) {
      throw new Error('Invalid event format');
    }

    return {
      id: event.id || crypto.randomUUID(),
      date: event.date,
      title: event.title.trim(),
      time: /^\d{2}:\d{2}$/.test(event.time || '') ? event.time : '',
      memo: event.memo || '',
      createdAt: event.createdAt,
      updatedAt: event.updatedAt,
    };
  });
}

function validateBackupTodos(backup) {
  if (!Object.hasOwn(backup, 'todos') && backup.version !== 2) return undefined;
  if (!Array.isArray(backup.todos)) throw new Error('Invalid ToDo backup format');
  return backup.todos.map((todo) => {
    if (typeof todo?.id !== 'string' || !todo.id || typeof todo.title !== 'string' ||
      !todo.title.trim() || todo.title.length > 80 || typeof todo.memo !== 'string' ||
      todo.memo.length > 500 || !Number.isFinite(Date.parse(todo.createdAt)) ||
      (todo.completedAt !== null && !Number.isFinite(Date.parse(todo.completedAt)))) {
      throw new Error('Invalid ToDo format');
    }
    return {
      id: todo.id,
      title: todo.title.trim(),
      memo: todo.memo.trim(),
      createdAt: new Date(todo.createdAt).toISOString(),
      completedAt: todo.completedAt === null ? null : new Date(todo.completedAt).toISOString(),
    };
  });
}

onMounted(() => {
  loadEvents();
  // オフライン時も保存済み予定は使えるので、状態表示だけを切り替える。
  window.addEventListener('online', () => {
    online.value = true;
  });
  window.addEventListener('offline', () => {
    online.value = false;
  });
  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      closeModal();
      closeBackupModal();
      closeDeleteModal();
    }
  });
});
</script>

<template>
  <div class="page-shell">
  <main class="app-shell" :class="{ 'todo-view': viewMode === 'todo' }">
    <header class="topbar">
      <div>
        <h1>予定表</h1>
      </div>
      <div class="topbar-actions">
        <button type="button" class="backup-icon-button" aria-label="バックアップ" :disabled="!dataLoaded" @click="openBackupModal">
          <svg aria-hidden="true" viewBox="0 0 24 24">
            <path d="M12 4v10m0 0 4-4m-4 4-4-4" />
            <path d="M5 15v3a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-3" />
          </svg>
        </button>
        <span class="status" :class="{ offline: !online }">{{ online ? 'オンライン' : 'オフライン' }}</span>
      </div>
    </header>

    <section class="view-toggle" aria-label="表示の切り替え">
      <button type="button" :class="{ active: viewMode === 'calendar' }" :aria-pressed="viewMode === 'calendar'" @click="viewMode = 'calendar'">
        カレンダー
      </button>
      <button type="button" :class="{ active: viewMode === 'list' }" :aria-pressed="viewMode === 'list'" @click="viewMode = 'list'">
        予定リスト
      </button>
      <button type="button" :class="{ active: viewMode === 'todo' }" :aria-pressed="viewMode === 'todo'" @click="viewMode = 'todo'">
        ToDo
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
    <p v-else-if="!isReady" class="notice">読み込み中です。</p>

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
            <button type="button" class="danger" @click="requestDeleteEvent(event)">削除</button>
          </div>
        </article>
      </div>
      <p v-else class="empty">この日の予定はありません。</p>
    </section>

    <section v-else-if="viewMode === 'list'" class="list-panel" aria-label="入力済みの予定リスト">
      <div class="section-heading">
        <h2>これからの予定</h2>
        <button type="button" class="text-button" @click="openNewEvent(todayKey)">新規入力</button>
      </div>

      <div v-if="sortedEvents.length" class="event-list">
        <article v-for="event in sortedEvents" :key="event.id" class="event-card compact">
          <div>
            <time>{{ formatDayLabel(event.date) }}{{ event.time ? ` ${event.time}` : '' }}</time>
            <h3>{{ event.title }}</h3>
          </div>
          <div class="event-actions">
            <button type="button" @click="editEvent(event)">編集</button>
            <button type="button" class="danger" @click="requestDeleteEvent(event)">削除</button>
          </div>
        </article>
      </div>
      <p v-else class="empty">これからの予定はありません。</p>
    </section>

    <TodoPanel v-show="viewMode === 'todo'" v-model="todos" :disabled="!dataLoaded || importing" />

  </main>

  <aside class="portfolio-panel" aria-label="アプリの使い方と特徴">
    <p class="eyebrow">Note</p>
    <h2>使いやすさと保守性を大切にした個人予定表</h2>
    <p>
      スマホで予定をすぐ確認できることを優先し、日々の操作が迷わないシンプルな画面にしました。
      ログインやサーバーを使わず、個人利用で始めやすい構成です。
    </p>

    <section>
      <h3>使いやすさ</h3>
      <ol>
        <li>最初に「これからの予定」を近い順で表示し、確認にかかる時間を減らしました。</li>
        <li>予定の追加や編集はモーダルにまとめ、画面移動なしで操作できます。</li>
        <li>土日祝、今日、選択中の日付を見分けやすくし、予定を立てやすくしました。</li>
      </ol>
    </section>

    <section>
      <h3>メンテナンス性</h3>
      <ul>
        <li>画面、日付処理、保存処理を分け、変更箇所を追いやすくしています。</li>
        <li>予定データはシンプルなJSON形式で、バックアップや将来の拡張に備えています。</li>
        <li>色や余白はCSS変数で管理し、デザイン変更を小さな修正で行えるようにしました。</li>
      </ul>
    </section>

    <section>
      <h3>実用面</h3>
      <p>
        予定は端末内に保存し、オフラインでも保存済みデータを確認できます。
        JSONバックアップにより、機種変更やブラウザデータ削除にも備えられます。
      </p>
    </section>
  </aside>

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
              <span class="ios-native-input">
                <input v-model="form.date" type="date" required />
              </span>
            </label>
            <label>
              時刻
              <span class="ios-native-input">
                <input v-model="form.time" type="time" step="600" />
              </span>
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

    <teleport to="body">
      <div v-if="pendingDeleteEvent" class="modal-backdrop" role="presentation" @click.self="closeDeleteModal">
        <section class="modal delete-modal" role="dialog" aria-modal="true" aria-label="予定の削除確認">
          <div class="delete-icon" aria-hidden="true">!</div>
          <h2>予定を削除しますか？</h2>
          <p>
            「{{ pendingDeleteEvent.title }}」を削除します。この操作は元に戻せません。
          </p>
          <div class="delete-actions">
            <button type="button" class="secondary" @click="closeDeleteModal">キャンセル</button>
            <button type="button" class="danger-solid" @click="confirmDeleteEvent">削除する</button>
          </div>
        </section>
      </div>
    </teleport>

    <teleport to="body">
      <div v-if="isBackupModalOpen" class="modal-backdrop" role="presentation" @click.self="closeBackupModal">
        <section class="modal backup-modal" role="dialog" aria-modal="true" aria-label="バックアップ">
          <div class="modal-heading">
            <h2>バックアップ</h2>
            <button type="button" class="icon-button" aria-label="閉じる" @click="closeBackupModal">×</button>
          </div>

          <p class="backup-copy">
            予定とToDoをJSONファイルとして保存できます。機種変更やブラウザデータ削除に備えて、定期的に保管してください。
          </p>

          <div class="backup-actions">
            <button type="button" :disabled="importing" @click="exportBackup">JSONを書き出す</button>
            <button type="button" class="secondary" :disabled="importing" @click="openImportFile">JSONを読み込む</button>
          </div>

          <fieldset class="import-mode">
            <legend>読み込み方法</legend>
            <label>
              <input v-model="importMode" type="radio" value="merge" />
              追加・更新する
            </label>
            <label>
              <input v-model="importMode" type="radio" value="replace" />
              すべて置き換える
            </label>
          </fieldset>

          <p v-if="backupMessage" class="notice">{{ backupMessage }}</p>
          <input ref="fileInput" class="file-input" type="file" accept="application/json,.json" @change="importBackup" />
        </section>
      </div>
    </teleport>
  </div>
</template>
