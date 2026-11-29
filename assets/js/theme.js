// 初期描画前のテーマ即時適用（フラッシュ防止）
(function () {
  try {
    var m = /^#wine-(\d+)$/.exec(location.hash);
    if (m && location.pathname.indexOf('/wine/') === -1) {
      location.replace('./wine/' + m[1] + '/');
      return;
    }
  } catch (_) {}

  try {
    var saved = localStorage.getItem('shizuku_theme');
    var dark = saved
      ? saved === 'dark'
      : (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
    if (dark) document.documentElement.setAttribute('data-theme', 'dark');
  } catch (_) {}
})();
