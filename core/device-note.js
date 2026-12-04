// 手機上的小提示：電腦版還有更多互動（拖曳、滑鼠光線、物理）。只在觸控或窄螢幕出現一次，可關，6 秒後自己收起。
// 不想要時：刪掉這個檔，再刪 core/site.js 裡載入它的那一行。
const KEY = 'device-note-seen';
const TEXT = { zh: '在電腦上還有更多互動喔', en: 'More to play with on a computer' };

export function showDeviceNote(lang = 'zh') {
  const phone = matchMedia('(pointer: coarse)').matches || innerWidth < 760;
  if (!phone) return;
  try { if (localStorage.getItem(KEY)) return; localStorage.setItem(KEY, '1'); } catch { return; }

  const host = document.createElement('div');
  const root = host.attachShadow({ mode: 'open' }); // 跟各款的樣式互不影響
  root.innerHTML = `<style>
    :host { all: initial; }
    div { position: fixed; z-index: 99980; left: 0; right: 0; margin: 0 auto; width: max-content; top: max(10px, env(safe-area-inset-top)); transform: translateY(-140%);
      display: flex; align-items: center; gap: 10px; max-width: calc(100vw - 24px); box-sizing: border-box; padding: 8px 8px 8px 14px;
      border: 1px solid #ffffff30; border-radius: 999px; background: #17181ce8; color: #f1efe9; box-shadow: 0 8px 30px #0007;
      font: 14px/1.4 system-ui, "Noto Sans TC", sans-serif; transition: transform .35s ease; }
    div.on { transform: translateY(0); }
    button { flex: none; width: 32px; height: 32px; border: 0; border-radius: 50%; background: #ffffff1a; color: inherit; font-size: 18px; line-height: 1; cursor: pointer; }
    button:focus-visible { outline: 2px solid #f2b45c; outline-offset: 2px; }
    @media (prefers-reduced-motion: reduce) { div { transition: none; } }
  </style><div role="status"><span></span><button type="button" aria-label="${lang === 'zh' ? '關閉' : 'Close'}">×</button></div>`;
  const box = root.querySelector('div');
  root.querySelector('span').textContent = TEXT[lang] ?? TEXT.zh;
  const close = () => { box.classList.remove('on'); setTimeout(() => host.remove(), 400); };
  root.querySelector('button').addEventListener('click', close);
  document.body.append(host);
  requestAnimationFrame(() => requestAnimationFrame(() => box.classList.add('on')));
  setTimeout(close, 6000);
}
