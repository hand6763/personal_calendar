<script setup>
import { computed, nextTick, ref } from 'vue';
import { deleteCompletedTodos, deleteTodo, getAllTodos, saveTodo } from './db';

const todos = defineModel({ type: Array, required: true });
defineProps({ disabled: Boolean });

const title = ref('');
const edit = ref(null);
const dialog = ref(null);
const busy = ref(false);
const error = ref('');
const confirmingDelete = ref(false);
const showCompleted = ref(false);
const lastAction = ref('');
const quickInput = ref(null);
const editTrigger = ref(null);
const active = computed(() => todos.value.filter((todo) => !todo.completedAt).sort(
  (a, b) => b.createdAt.localeCompare(a.createdAt)
));
const completed = computed(() => todos.value.filter((todo) => todo.completedAt).sort(
  (a, b) => b.completedAt.localeCompare(a.completedAt)
));

async function persist(operation, message) {
  if (busy.value) return false;
  busy.value = true;
  error.value = '';
  try {
    await operation();
    lastAction.value = message;
    return true;
  } catch (cause) {
    console.error(cause);
    error.value = 'ToDoを保存できませんでした。もう一度お試しください。';
    return false;
  } finally {
    busy.value = false;
  }
}

async function put(todo, message) {
  return persist(async () => {
    await saveTodo(todo);
    todos.value = [...todos.value.filter((item) => item.id !== todo.id), todo];
  }, message);
}

async function addTodo() {
  const trimmed = title.value.trim();
  if (!trimmed) return;
  const now = new Date().toISOString();
  const todo = { id: crypto.randomUUID(), title: trimmed, memo: '', completedAt: null, createdAt: now };
  if (await put(todo, 'ToDoを追加しました。')) title.value = '';
}

async function toggleTodo(todo, event) {
  const button = event.currentTarget;
  const restoreFocus = button === document.activeElement;
  const completedAt = todo.completedAt ? null : new Date().toISOString();
  if (await put({ ...todo, completedAt }, completedAt ? '完了しました。' : '未完了に戻しました。')) {
    await nextTick();
    if (restoreFocus && !button.isConnected) {
      (completedAt ? document.getElementById('toggle-completed') : quickInput.value)?.focus({ preventScroll: true });
    }
  }
}

async function openEdit(todo, event) {
  edit.value = { ...todo };
  editTrigger.value = event.currentTarget;
  confirmingDelete.value = false;
  error.value = '';
  await nextTick();
  dialog.value.showModal();
}

function closeEdit() {
  if (!busy.value) dialog.value.close();
}

function afterClose() {
  (editTrigger.value?.isConnected ? editTrigger.value : quickInput.value)?.focus({ preventScroll: true });
  edit.value = null;
  error.value = '';
}

async function saveEdit() {
  if (!edit.value.title.trim()) return;
  const todo = { ...edit.value, title: edit.value.title.trim(), memo: edit.value.memo.trim() };
  if (await put(todo, 'ToDoを更新しました。')) closeEdit();
}

async function removeTodo() {
  const { id } = edit.value;
  if (await persist(async () => {
    await deleteTodo(id);
    todos.value = todos.value.filter((todo) => todo.id !== id);
  }, 'ToDoを削除しました。')) closeEdit();
}

async function clearCompleted() {
  const ids = completed.value.map((todo) => todo.id);
  if (!ids.length || !window.confirm(`完了済みのToDo ${ids.length}件をすべて削除しますか？`)) return;
  await persist(async () => {
    await deleteCompletedTodos(ids);
    todos.value = await getAllTodos();
    showCompleted.value = false;
  }, '完了済みのToDoを削除しました。');
}
</script>

<template>
  <section class="list-panel todo-panel" aria-labelledby="todo-heading">
    <div class="section-heading">
      <h2 id="todo-heading">ToDo</h2>
      <span>未完了 {{ active.length }}件</span>
    </div>

    <p v-if="!active.length" class="empty">未完了のToDoはありません。</p>
    <template v-for="group in [{ items: active, done: false }, { items: completed, done: true }]" :key="group.done">
      <button
        v-if="group.done && group.items.length"
        id="toggle-completed"
        type="button"
        class="todo-completed-toggle"
        :aria-expanded="showCompleted"
        aria-controls="completed-todos"
        @click="showCompleted = !showCompleted"
      >
        <span>完了済み {{ completed.length }}件</span>
        <span aria-hidden="true">{{ showCompleted ? '−' : '＋' }}</span>
      </button>
      <ul
        v-if="group.items.length"
        v-show="!group.done || showCompleted"
        :id="group.done ? 'completed-todos' : undefined"
        class="todo-list"
      >
        <li v-for="todo in group.items" :key="todo.id" class="todo-row" :class="{ 'is-completed': group.done }">
          <button
            type="button"
            class="todo-check"
            :aria-label="`${todo.title}の完了`"
            :aria-pressed="group.done"
            :disabled="busy || disabled"
            @click="toggleTodo(todo, $event)"
          >
            <span aria-hidden="true">{{ group.done ? '✓' : '' }}</span>
          </button>
          <button type="button" class="todo-detail" :disabled="busy || disabled" @click="openEdit(todo, $event)">
            <span class="todo-detail-title">{{ todo.title }}</span>
            <span v-if="todo.memo" class="todo-memo">{{ todo.memo }}</span>
          </button>
        </li>
      </ul>
      <button v-if="group.done && group.items.length && showCompleted" type="button"
        class="todo-clear" :disabled="busy || disabled" @click="clearCompleted">
        完了済みをすべて削除
      </button>
    </template>

    <p class="todo-status" role="status">{{ lastAction }}</p>
    <div class="todo-quick-add">
      <p v-if="error && !edit" class="notice" role="alert">{{ error }}</p>
      <form @submit.prevent="addTodo">
        <input
          ref="quickInput"
          v-model="title"
          aria-label="新しいToDoのタイトル"
          placeholder="新しいToDo"
          type="text"
          maxlength="80"
          enterkeyhint="done"
          :readonly="busy || disabled"
          required
        />
        <button type="submit" :disabled="busy || disabled || !title.trim()">＋ 追加</button>
      </form>
    </div>

    <dialog ref="dialog" class="modal todo-dialog" aria-labelledby="todo-edit-heading" @close="afterClose" @cancel.prevent="closeEdit">
      <template v-if="edit">
        <div class="modal-heading">
          <h2 id="todo-edit-heading">{{ confirmingDelete ? 'ToDoを削除しますか？' : 'ToDoを編集' }}</h2>
          <button type="button" class="icon-button" aria-label="閉じる" :disabled="busy" @click="closeEdit">×</button>
        </div>
        <p v-if="error" class="notice" role="alert">{{ error }}</p>
        <div v-if="confirmingDelete">
          <p class="todo-delete-copy">「{{ edit.title }}」を削除します。</p>
          <div class="form-actions">
            <button type="button" class="secondary" :disabled="busy" @click="confirmingDelete = false">戻る</button>
            <button type="button" class="danger-solid" :disabled="busy" @click="removeTodo">削除する</button>
          </div>
        </div>
        <form v-else @submit.prevent="saveEdit">
          <label class="wide">
            タイトル
            <input v-model="edit.title" type="text" maxlength="80" required :readonly="busy" />
          </label>
          <label class="wide">
            メモ（任意）
            <textarea v-model="edit.memo" rows="3" maxlength="500" :readonly="busy"></textarea>
          </label>
          <div class="form-actions">
            <button type="button" class="todo-delete" :disabled="busy" @click="confirmingDelete = true">削除</button>
            <button type="submit" :disabled="busy || !edit.title.trim()">保存する</button>
          </div>
        </form>
      </template>
    </dialog>
  </section>
</template>
