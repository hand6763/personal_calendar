import { createApp } from 'vue';
import App from './App.vue';
import './styles.css';

createApp(App).mount('#app');

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  let refreshing = false;

  /**
   * 新しいService Workerが有効になったとき、古いJS/CSSを掴んだ画面を一度だけ更新する。
   */
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (refreshing) return;
    refreshing = true;
    window.location.reload();
  });

  /**
   * Service Workerを登録し、起動時に更新確認する。
   */
  window.addEventListener('load', async () => {
    try {
      const registration = await navigator.serviceWorker.register('./sw.js', {
        // sw.js自体がブラウザキャッシュに残ると更新検知が遅れるため、毎回確認する。
        updateViaCache: 'none',
      });

      // PWAは開きっぱなしになりやすいので、起動時に明示的に更新を確認する。
      await registration.update();

      if (registration.waiting) {
        registration.waiting.postMessage({ type: 'SKIP_WAITING' });
      }
    } catch (error) {
      console.info('Service worker registration failed:', error);
    }
  });
}
