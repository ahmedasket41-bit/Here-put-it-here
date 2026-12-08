// Boot sequence: Three.js loader with CDN fallback, WebGL capability check,
// error screen handling, main menu wiring, and game start (single-shot guard).

const CDNS = [
  'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.min.js',
  'https://unpkg.com/three@0.160.0/build/three.module.min.js',
];

// Fetch Three.js from the first reachable CDN and register it under the bare
// specifier 'three' via a dynamically injected import map. main.js is a
// classic script precisely so the import map can still be installed here.
async function installThree() {
  let lastErr = null;
  for (const url of CDNS) {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const src = await res.text();
      const blob = new Blob([src], { type: 'text/javascript' });
      const map = { imports: { three: URL.createObjectURL(blob) } };
      const s = document.createElement('script');
      s.type = 'importmap';
      s.textContent = JSON.stringify(map);
      document.head.appendChild(s);
      return;
    } catch (e) {
      lastErr = e;
    }
  }
  throw new Error('تعذّر تحميل مكتبة Three.js من الشبكة. تأكد من الاتصال بالإنترنت ثم أعد المحاولة. (' + (lastErr?.message || 'network error') + ')');
}

function showError(message) {
  const screen = document.getElementById('error-screen');
  const msg = document.getElementById('error-message');
  if (msg) msg.textContent = message;
  if (screen) screen.classList.add('visible');
  document.body.dataset.state = 'error';
}

function hide(id) { document.getElementById(id)?.classList.add('hidden'); }
function show(id) { document.getElementById(id)?.classList.remove('hidden'); }

async function boot() {
  const loadingBar = document.getElementById('loading-bar');
  const loadingLabel = document.getElementById('loading-label');

  let game = null;
  let starting = false;   // guards double-start

  const openMenu = () => {
    hide('loading-screen');
    show('menu-screen');
    const hasSave = !!localStorage.getItem('ahmed6_ahmed6_save_v1');
    document.getElementById('btn-continue')?.classList.toggle('hidden', !hasSave);
  };

  const startGame = async () => {
    if (starting) return;
    starting = true;
    hide('menu-screen');
    show('loading-screen');
    if (loadingBar) loadingBar.style.width = '4%';

    // Start always loads a fresh world; saved progress (money, missions,
    // position) is restored from localStorage inside Game._loadSave().

    try {
      await installThree();
      const { Game } = await import('./core/game.js');

      game = new Game(document.getElementById('game-canvas'), {
        onProgress: (label, frac) => {
          if (loadingLabel) loadingLabel.textContent = label;
          if (loadingBar) loadingBar.style.width = `${8 + frac * 88}%`;
        },
        onReady: () => {
          hide('loading-screen');
          starting = false;
          game.start();
        },
      });
      window.__ahmed6game = game;

      game.settings.onChange((key, value) => {
        if (key === 'quality' || key === '*') game.applyQuality();
        if (key === 'musicVolume' || key === 'sfxVolume' || key === '*') game.audio.setVolumes(game.settings);
        if (key === 'showMinimap' || key === '*') game.hud.setMinimapVisible(game.settings.get('showMinimap'));
        if (key === 'showControls' || key === '*') game.input?.setControlsVisible(game.settings.get('showControls'));
        void value;
      });

      await game.load();
    } catch (err) {
      console.error('[AHMED-6] boot failed', err);
      hide('loading-screen');
      showError(err?.message || 'خطأ غير متوقع أثناء بدء اللعبة.');
      starting = false;
    }
  };

  // ---- WebGL capability check ----
  try {
    const test = document.createElement('canvas');
    if (!test.getContext('webgl2') && !test.getContext('webgl')) {
      throw new Error('متصفحك لا يدعم WebGL. جرّب Chrome أو Firefox حديث على هاتفك.');
    }
  } catch (e) {
    showError(e.message);
    return;
  }

  // ---- menu wiring ----
  document.getElementById('btn-controls-menu')?.addEventListener('click', () => show('controls-screen'));
  document.getElementById('btn-credits')?.addEventListener('click', () => show('credits-screen'));

  // generic modal close buttons
  for (const btn of document.querySelectorAll('[data-close]')) {
    btn.addEventListener('click', () => {
      document.getElementById(btn.dataset.close)?.classList.remove('visible', 'open');
    });
  }

  // ---- settings panel wiring ----
  // Works both from the main menu (before a Game exists, using a standalone
  // persisted model) and from the pause menu (using the live game settings).
  let menuSettings = null;
  let settingsBound = false;
  import('./settings.js').then((m) => { menuSettings = new m.Settings(); });

  const settingsModel = () => window.__ahmed6game?.settings || menuSettings;

  const bindSettingsUI = () => {
    const $ = (id) => document.getElementById(id);
    const model = settingsModel();
    if (!model || !$('settings-quality')) return;

    const qNames = ['منخفض', 'متوسط', 'عالي', 'تلقائي'];
    const sync = () => {
      const qVal = model.get('quality');
      $('settings-quality').value = String(qVal);
      $('settings-quality-label').textContent = qNames[qVal];
      $('settings-cam').value = String(model.get('camSensitivity'));
      $('settings-cam-label').textContent = model.get('camSensitivity').toFixed(1);
      $('settings-joy').value = String(model.get('joySensitivity'));
      $('settings-joy-label').textContent = model.get('joySensitivity').toFixed(1);
      $('settings-music').value = String(model.get('musicVolume'));
      $('settings-music-label').textContent = `${Math.round(model.get('musicVolume') * 100)}%`;
      $('settings-sfx').value = String(model.get('sfxVolume'));
      $('settings-sfx-label').textContent = `${Math.round(model.get('sfxVolume') * 100)}%`;
      $('settings-controls').checked = model.get('showControls');
      $('settings-minimap').checked = model.get('showMinimap');
    };
    sync();

    if (!settingsBound) {
      settingsBound = true;
      $('settings-quality').addEventListener('input', (e) => {
        const v = parseInt(e.target.value, 10);
        settingsModel().set('quality', v);
        $('settings-quality-label').textContent = qNames[v];
        window.__ahmed6game?.audio.uiClick();
      });
      const bindSlider = (id, key, fmt) => {
        const el = $(id);
        if (!el) return;
        el.addEventListener('input', () => {
          settingsModel().set(key, parseFloat(el.value));
          $(id + '-label').textContent = fmt(parseFloat(el.value));
        });
      };
      bindSlider('settings-cam', 'camSensitivity', (v) => v.toFixed(1));
      bindSlider('settings-joy', 'joySensitivity', (v) => v.toFixed(1));
      bindSlider('settings-music', 'musicVolume', (v) => `${Math.round(v * 100)}%`);
      bindSlider('settings-sfx', 'sfxVolume', (v) => `${Math.round(v * 100)}%`);

      const bindToggle = (id, key) => {
        const el = $(id);
        if (!el) return;
        el.addEventListener('change', () => settingsModel().set(key, el.checked));
      };
      bindToggle('settings-controls', 'showControls');
      bindToggle('settings-minimap', 'showMinimap');

      $('btn-fullscreen')?.addEventListener('click', async () => {
        try {
          if (!document.fullscreenElement) await document.documentElement.requestFullscreen();
          else await document.exitFullscreen();
        } catch (e) {
          window.__ahmed6game?.hud.notify('تعذّر تفعيل ملء الشاشة على هذا المتصفح', 'danger');
        }
      });

      $('btn-reset-settings')?.addEventListener('click', () => {
        if (confirm('إعادة جميع الإعدادات إلى الوضع الافتراضي؟')) {
          settingsModel().reset();
          bindSettingsUI();
          window.__ahmed6game?.hud.notify('تمت إعادة الإعدادات', 'success');
        }
      });

      $('btn-reset-save')?.addEventListener('click', () => {
        if (confirm('سيتم حذف كل التقدم (المال والمهام). هل أنت متأكد؟')) {
          window.__ahmed6game?.save.clear();
          localStorage.removeItem('ahmed6_ahmed6_save_v1');
          location.reload();
        }
      });
    }
  };

  const openSettings = () => {
    const panel = document.getElementById('settings-screen');
    panel.classList.add('visible');
    panel.dataset.from = window.__ahmed6game ? 'pause' : 'menu';
    bindSettingsUI();
  };

  document.getElementById('btn-settings-menu')?.addEventListener('click', openSettings);
  document.getElementById('btn-pause-settings')?.addEventListener('click', openSettings);

  document.getElementById('btn-pause-controls')?.addEventListener('click', () => {
    show('controls-screen');
  });

  document.getElementById('settings-close')?.addEventListener('click', () => {
    const panel = document.getElementById('settings-screen');
    panel.classList.remove('visible');
  });
  document.getElementById('controls-close')?.addEventListener('click', () => {
    document.getElementById('controls-screen').classList.remove('visible');
  });
  document.getElementById('credits-close')?.addEventListener('click', () => {
    document.getElementById('credits-screen').classList.remove('visible');
  });

  document.getElementById('btn-error-reload')?.addEventListener('click', () => location.reload());

  // first user gesture unlocks audio
  const unlockAudio = () => {
    if (window.__ahmed6game) {
      window.__ahmed6game.audio.init(window.__ahmed6game.settings);
      window.__ahmed6game.audio.resume();
    }
    document.removeEventListener('pointerdown', unlockAudio);
  };
  document.addEventListener('pointerdown', unlockAudio);

  // tab visibility auto-pause
  document.addEventListener('visibilitychange', () => {
    window.__ahmed6game?.onVisibility(document.hidden);
  });

  // global error screen
  window.addEventListener('error', (e) => {
    if (e?.message) console.error('[AHMED-6]', e.message);
  });

  document.getElementById('btn-start')?.addEventListener('click', startGame);
  document.getElementById('btn-continue')?.addEventListener('click', startGame);

  openMenu();
}

boot().catch((e) => {
  console.error(e);
  showError('فشل غير متوقع في بدء التشغيل: ' + (e?.message || e));
});
