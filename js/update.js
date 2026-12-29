// Recharge la page toute seule quand une nouvelle version du site est en ligne (plus besoin de Ctrl+Maj+R).
// Le serveur inscrit sa version dans la page ; on la compare régulièrement à /version.json.
const current = document.querySelector('meta[name="app-version"]')?.content;
const KEY = 'tsedaka.reloaded';
const EVERY = 30e3;

export function autoUpdate({ canReload, beforeReload }) {
  if (!current) return; // fichiers servis sans version : rien à comparer
  let next = '';
  let last = 0;

  const apply = () => {
    if (!next || !canReload()) return;
    try {
      if (sessionStorage.getItem(KEY) === next) return; // déjà rechargé pour cette version : jamais de boucle
      sessionStorage.setItem(KEY, next);
    } catch { return; }
    beforeReload?.();
    location.reload();
  };
  const check = async () => {
    if (document.visibilityState !== 'visible' || Date.now() - last < 2000) return;
    last = Date.now();
    try {
      const r = await fetch('/version.json', { cache: 'no-store' });
      const { v } = r.ok ? await r.json() : {};
      next = v && v !== current ? v : '';
    } catch { return; } // hors-ligne : on réessaiera
    apply();
  };

  check();
  setInterval(check, EVERY);
  setInterval(apply, 2000); // version prête mais saisie en cours : on attend la fin
  document.addEventListener('visibilitychange', check);
  window.addEventListener('focus', check);
  window.addEventListener('online', check);
}
