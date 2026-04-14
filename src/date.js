/**
 * Dateをローカル日付のキー文字列に変換する。
 * @param {Date} date 変換する日付。
 * @returns {string} YYYY-MM-DD形式の日付キー。
 */
export function toDateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * 日付キーをローカルタイムゾーンのDateに戻す。
 * "YYYY-MM-DD"はUTC変換すると日付がずれることがあるため、ローカル日付として組み立てる。
 * @param {string} dateKey YYYY-MM-DD形式の日付キー。
 * @returns {Date} ローカル日付として生成したDate。
 */
export function parseDateKey(dateKey) {
  const [year, month, day] = dateKey.split('-').map(Number);
  return new Date(year, month - 1, day);
}

/**
 * 指定した日付の月を増減し、移動先月の1日を返す。
 * @param {Date} date 基準日。
 * @param {number} amount 増減する月数。
 * @returns {Date} 移動先月の1日。
 */
export function addMonths(date, amount) {
  return new Date(date.getFullYear(), date.getMonth() + amount, 1);
}

/**
 * 月表示カレンダーに使う42日分の日付情報を作る。
 * @param {Date} monthDate 表示対象月を含むDate。
 * @returns {Array<object>} カレンダーセル用の日付情報。
 */
export function buildMonthDays(monthDate) {
  const year = monthDate.getFullYear();
  const month = monthDate.getMonth();
  const firstDay = new Date(year, month, 1);
  // 6週固定にして、月が変わってもカレンダーの高さが跳ねないようにする。
  const gridStart = new Date(year, month, 1 - firstDay.getDay());
  const days = [];

  for (let index = 0; index < 42; index += 1) {
    const date = new Date(gridStart);
    date.setDate(gridStart.getDate() + index);
    days.push({
      date,
      key: toDateKey(date),
      inMonth: date.getMonth() === month,
      isToday: toDateKey(date) === toDateKey(new Date()),
    });
  }

  return days;
}

/**
 * 月見出しに表示する年月ラベルを作る。
 * @param {Date} date 表示対象月を含むDate。
 * @returns {string} 日本語の年月ラベル。
 */
export function formatMonthLabel(date) {
  return new Intl.DateTimeFormat('ja-JP', { year: 'numeric', month: 'long' }).format(date);
}

/**
 * 予定一覧に表示する日付ラベルを作る。
 * @param {string} dateKey YYYY-MM-DD形式の日付キー。
 * @returns {string} 日本語の月日と曜日ラベル。
 */
export function formatDayLabel(dateKey) {
  return new Intl.DateTimeFormat('ja-JP', {
    month: 'long',
    day: 'numeric',
    weekday: 'short',
  }).format(parseDateKey(dateKey));
}
