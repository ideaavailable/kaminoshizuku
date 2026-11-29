// 共通UI制御: テーマ切替 / モバイルメニュー / お気に入り / 「飲んだ」記録 / ランダム遷移 / 共有 / SW登録
(function () {
  'use strict';

  var FAV_KEY = 'shizuku_favorites';
  var TASTED_KEY = 'shizuku_tasted';
  var base = document.body.getAttribute('data-base') || './';

  function readIds(key) {
    try {
      var raw = JSON.parse(localStorage.getItem(key) || '[]');
      return Array.isArray(raw) ? raw.filter(function (n) { return Number.isInteger(n) && n > 0; }) : [];
    } catch (_) {
      return [];
    }
  }

  function writeIds(key, list) {
    try {
      localStorage.setItem(key, JSON.stringify(list));
    } catch (_) {}
  }

  var favs = readIds(FAV_KEY);
  var tasted = readIds(TASTED_KEY);

  var toastTimer = null;
  function toast(msg) {
    var el = document.querySelector('[data-toast]');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('is-visible'); }, 2200);
  }

  function syncStoreUI() {
    var favSet = new Set(favs);
    var tastedSet = new Set(tasted);

    document.querySelectorAll('[data-fav]').forEach(function (btn) {
      var id = Number(btn.getAttribute('data-fav'));
      var on = favSet.has(id);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      var span = btn.querySelector('span');
      if (span && btn.classList.contains('btn-action')) {
        span.textContent = on ? 'お気に入り登録済み' : 'お気に入りに追加';
      }
    });

    document.querySelectorAll('[data-fav-count]').forEach(function (badge) {
      badge.textContent = String(favs.length);
      badge.hidden = favs.length === 0;
    });

    document.querySelectorAll('[data-tasted]').forEach(function (btn) {
      var id = Number(btn.getAttribute('data-tasted'));
      var on = tastedSet.has(id);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      var span = btn.querySelector('span');
      if (span) span.textContent = on ? '「飲んだ！」記録済み' : '「飲んだ！」に記録する';
    });

    document.querySelectorAll('[data-wine]').forEach(function (card) {
      var id = Number(card.getAttribute('data-id'));
      var mark = card.querySelector('[data-tasted-mark]');
      if (mark) mark.hidden = !tastedSet.has(id);
    });
  }

  function toggleId(list, key, id) {
    var idx = list.indexOf(id);
    var added = idx === -1;
    if (added) list.push(id);
    else list.splice(idx, 1);
    writeIds(key, list);
    syncStoreUI();
    document.dispatchEvent(new CustomEvent('shizuku:store-change'));
    return added;
  }

  document.addEventListener('click', function (e) {
    var favBtn = e.target.closest('[data-fav]');
    if (favBtn) {
      e.preventDefault();
      var id = Number(favBtn.getAttribute('data-fav'));
      if (id > 0) {
        var added = toggleId(favs, FAV_KEY, id);
        toast(added ? 'お気に入りに追加しました' : 'お気に入りから解除しました');
      }
      return;
    }

    var tastedBtn = e.target.closest('[data-tasted]');
    if (tastedBtn) {
      e.preventDefault();
      var tid = Number(tastedBtn.getAttribute('data-tasted'));
      if (tid > 0) {
        var marked = toggleId(tasted, TASTED_KEY, tid);
        toast(marked ? '「飲んだ！」に記録しました' : '「飲んだ！」記録を解除しました');
      }
      return;
    }

    var rndBtn = e.target.closest('[data-random]');
    if (rndBtn) {
      var pool = (rndBtn.getAttribute('data-random') || '').split(',').filter(Boolean);
      if (pool.length) {
        var pick = pool[Math.floor(Math.random() * pool.length)];
        location.href = base + 'wine/' + encodeURIComponent(pick) + '/';
      }
      return;
    }

    var shareBtn = e.target.closest('[data-share]');
    if (shareBtn) {
      var url = shareBtn.getAttribute('data-url') || location.href;
      var title = shareBtn.getAttribute('data-title') || document.title;
      if (navigator.share) {
        navigator.share({ title: title, url: url }).catch(function () {});
      } else if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(function () {
          toast('ページのURLをコピーしました');
        }).catch(function () {});
      }
      return;
    }

    var themeBtn = e.target.closest('[data-theme-toggle]');
    if (themeBtn) {
      var isDark = document.documentElement.getAttribute('data-theme') === 'dark';
      var next = isDark ? 'light' : 'dark';
      if (next === 'dark') document.documentElement.setAttribute('data-theme', 'dark');
      else document.documentElement.removeAttribute('data-theme');
      try { localStorage.setItem('shizuku_theme', next); } catch (_) {}
      toast(next === 'dark' ? 'ダークモード（地下カーヴ）に切り替えました' : 'ライトモードに切り替えました');
      return;
    }

    var menuBtn = e.target.closest('[data-menu-toggle]');
    if (menuBtn) {
      var open = document.body.classList.toggle('menu-open');
      menuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      return;
    }

    if (document.body.classList.contains('menu-open') && !e.target.closest('.site-header')) {
      document.body.classList.remove('menu-open');
      var mb = document.querySelector('[data-menu-toggle]');
      if (mb) mb.setAttribute('aria-expanded', 'false');
    }
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && document.body.classList.contains('menu-open')) {
      document.body.classList.remove('menu-open');
      var mb = document.querySelector('[data-menu-toggle]');
      if (mb) mb.setAttribute('aria-expanded', 'false');
    }
  });

  syncStoreUI();

  window.SHIZUKU = {
    toast: toast,
    getFavs: function () { return favs.slice(); },
    getTasted: function () { return tasted.slice(); },
  };

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register(base + 'sw.js').catch(function () {});
    });
  }
})();
