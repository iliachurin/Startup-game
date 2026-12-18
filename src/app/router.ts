import { useSyncExternalStore } from 'react';

// Hash-роутер без зависимостей: работает на любом статическом хостинге и в PWA.
function subscribe(cb: () => void) {
  window.addEventListener('hashchange', cb);
  return () => window.removeEventListener('hashchange', cb);
}
const read = () => window.location.hash.replace(/^#/, '') || '/';

export function usePath(): string {
  return useSyncExternalStore(subscribe, read);
}

// Во встроенном предпросмотре (iframe srcdoc) обычный переход по ссылке «#/…» перезагружает
// рамку и ломает игру, поэтому меняем hash сами.
document.addEventListener('click', (e) => {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const href = (e.target as Element).closest?.('a[href^="#"]')?.getAttribute('href');
  if (!href) return;
  e.preventDefault();
  window.location.hash = href.slice(1);
}, true); // capture: меню «Ещё» останавливает всплытие клика
