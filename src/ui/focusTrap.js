/**
 * @fileoverview Accessible modal dialog focus trap and Escape / focus-return manager.
 */

const FOCUSABLE_SELECTOR = [
     'a[href]',
     'button:not([disabled])',
     'input:not([disabled]):not([type="hidden"])',
     'select:not([disabled])',
     'textarea:not([disabled])',
     '[tabindex]:not([tabindex="-1"])'
].join(', ');

function getVisibleFocusable(root) {
     if (!root) return [];
     return [...root.querySelectorAll(FOCUSABLE_SELECTOR)].filter(el => {
          if (el.hidden || el.getAttribute('aria-hidden') === 'true') return false;
          const style = typeof getComputedStyle === 'function' ? getComputedStyle(el) : null;
          if (style && (style.display === 'none' || style.visibility === 'hidden')) return false;
          return true;
     });
}

/**
 * Creates a lightweight focus trap for modal dialogs with Escape closing and previous-focus restoration.
 * @param {HTMLElement} container
 * @param {{ initialFocusEl?: HTMLElement | null, onEscape?: () => void }} [opts]
 */
export function createFocusTrap(container, { initialFocusEl = null, onEscape = null } = {}) {
     let active = false;
     let lastFocus = null;

     const onKeyDown = e => {
          if (!active) return;
          if (e.key === 'Escape') {
               if (onEscape) {
                    e.preventDefault();
                    e.stopPropagation();
                    onEscape();
               }
               return;
          }
          if (e.key !== 'Tab') return;
          const items = getVisibleFocusable(container);
          if (!items.length) return;
          const first = items[0];
          const last = items[items.length - 1];
          const current = document.activeElement;
          if (e.shiftKey) {
               if (current === first || !container.contains(current)) {
                    e.preventDefault();
                    last.focus({ preventScroll: true });
               }
          } else if (current === last || !container.contains(current)) {
               e.preventDefault();
               first.focus({ preventScroll: true });
          }
     };

     return {
          isActive: () => active,
          activate(triggerEl = null) {
               if (!container) return;
               if (!active) {
                    lastFocus = triggerEl || (typeof document !== 'undefined' ? document.activeElement : null);
                    document.addEventListener('keydown', onKeyDown, true);
               }
               active = true;
               const focusTarget = (initialFocusEl && !initialFocusEl.disabled)
                    ? initialFocusEl
                    : getVisibleFocusable(container)[0];
               if (focusTarget && typeof focusTarget.focus === 'function') {
                    focusTarget.focus({ preventScroll: true });
               }
          },
          deactivate({ restore = true } = {}) {
               if (!active) return;
               active = false;
               document.removeEventListener('keydown', onKeyDown, true);
               if (restore && lastFocus && lastFocus.isConnected && typeof lastFocus.focus === 'function') {
                    lastFocus.focus({ preventScroll: true });
               }
               lastFocus = null;
          }
     };
}
