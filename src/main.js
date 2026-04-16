import { createApp } from 'vue';
import App from './App.vue';
import './styles.css';

createApp(App).mount('#app');

if ('serviceWorker' in navigator && import.meta.env.DEV) {
  /**
   * 開発中は過去にlocalhostへ登録されたService Workerを解除する。
   * Viteの依存最適化ファイルを古いPWAキャッシュが返すと、504 Outdated Optimize Depの原因になる。
   */
  window.addEventListener('load', async () => {
    try {
      const registrations = await navigator.serviceWorker.getRegistrations();
      const hasController = Boolean(navigator.serviceWorker.controller);
      await Promise.all(registrations.map((registration) => registration.unregister()));

      let deletedAppCache = false;
      if ('caches' in window) {
        const cacheNames = await caches.keys();
        const appCaches = cacheNames.filter((name) => name.startsWith('personal-calendar-'));
        deletedAppCache = appCaches.length > 0;
        await Promise.all(appCaches.map((name) => caches.delete(name)));
      }

      if ((registrations.length > 0 || hasController || deletedAppCache) && !sessionStorage.getItem('dev-sw-cleaned')) {
        sessionStorage.setItem('dev-sw-cleaned', 'true');
        window.location.reload();
      }
    } catch (error) {
      console.info('Development service worker cleanup failed:', error);
    }
  });
}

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
