import { el } from './dom.js';

const DURATION_MS = 3800;

export function showToast(message, type = 'success') {
  const region = document.getElementById('toast-region');
  const toast = el('div', { class: `toast toast-${type}`, role: type === 'error' ? 'alert' : 'status' }, [
    el('span', { class: 'toast-dot', 'aria-hidden': 'true' }),
    el('span', { text: message }),
  ]);
  region.append(toast);
  requestAnimationFrame(() => toast.classList.add('is-visible'));
  setTimeout(() => {
    toast.classList.remove('is-visible');
    toast.addEventListener('transitionend', () => toast.remove(), { once: true });
  }, DURATION_MS);
}
