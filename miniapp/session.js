// Capture Telegram's launch fragment before the external SDK can change it.
// Only the server authenticates this string. Never persist it or parse user data here.
(() => {
  const fragment = new URLSearchParams(location.hash.slice(1));
  const values = fragment.getAll('tgWebAppData');
  const raw = values.length === 1 && values[0].length <= 16384 ? values[0] : '';
  const params = new URLSearchParams(raw);
  const launch = /^[a-f0-9]{64}$/.test(params.get('hash') || '') &&
    params.has('auth_date') && params.has('user') ? raw : '';
  window.wadeTelegram = new Proxy({}, {
    get(_, key) {
      const sdk = window.Telegram?.WebApp;
      if (key === 'initData') return sdk?.initData || launch;
      if (!sdk && (key === 'ready' || key === 'expand')) return () => {
        window.addEventListener('load', () => window.Telegram?.WebApp?.[key]?.(), {once:true});
      };
      const value = sdk?.[key];
      return typeof value === 'function' ? value.bind(sdk) : value;
    }
  });
})();
