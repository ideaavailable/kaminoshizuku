// 全ワイン多軸検索・プリセット・並び替えエンジン（URLクエリ双方向同期）
(function () {
  'use strict';

  var listEl = document.getElementById('wine-list');
  if (!listEl) return;

  var cards = Array.prototype.slice.call(listEl.querySelectorAll('[data-wine]'));
  var qInput = document.getElementById('f-q');
  var selSeries = document.getElementById('f-series');
  var selType = document.getElementById('f-type');
  var selRegion = document.getElementById('f-region');
  var selPrice = document.getElementById('f-price');
  var selSort = document.getElementById('f-sort');
  var countEl = document.getElementById('f-count');
  var emptyEl = document.getElementById('f-empty');
  var resetBtn = document.getElementById('f-reset');
  var emptyResetBtn = document.getElementById('f-empty-reset');
  var chips = Array.prototype.slice.call(document.querySelectorAll('[data-preset]'));

  var currentPreset = 'all';

  function setPresetUI(preset) {
    currentPreset = preset;
    chips.forEach(function (c) {
      c.classList.toggle('is-active', c.getAttribute('data-preset') === preset);
    });
  }

  function applyFromUrl() {
    var params = new URLSearchParams(location.search);
    if (qInput) qInput.value = params.get('q') || '';
    if (selSeries) selSeries.value = params.get('series') || '';
    if (selType) selType.value = params.get('type') || '';
    if (selRegion) selRegion.value = params.get('region') || '';
    if (selPrice) selPrice.value = params.get('price') || '';
    if (selSort && params.get('sort')) selSort.value = params.get('sort');
    var p = params.get('preset') || 'all';
    setPresetUI(p);
  }

  function syncUrl() {
    var params = new URLSearchParams();
    if (qInput && qInput.value.trim()) params.set('q', qInput.value.trim());
    if (selSeries && selSeries.value) params.set('series', selSeries.value);
    if (selType && selType.value) params.set('type', selType.value);
    if (selRegion && selRegion.value) params.set('region', selRegion.value);
    if (selPrice && selPrice.value) params.set('price', selPrice.value);
    if (selSort && selSort.value !== 'story') params.set('sort', selSort.value);
    if (currentPreset && currentPreset !== 'all') params.set('preset', currentPreset);

    var qs = params.toString();
    var nextUrl = location.pathname + (qs ? '?' + qs : '');
    try {
      history.replaceState(null, '', nextUrl);
    } catch (_) {}
  }

  function filterAndSort() {
    var rawQ = (qInput ? qInput.value : '').trim().toLowerCase();
    var terms = rawQ ? rawQ.split(/\s+/).filter(Boolean) : [];
    var seriesVal = selSeries ? selSeries.value : '';
    var typeVal = selType ? selType.value : '';
    var regionVal = selRegion ? selRegion.value : '';
    var priceVal = selPrice ? selPrice.value : '';
    var sortVal = selSort ? selSort.value : 'story';

    var favSet = new Set(window.SHIZUKU ? window.SHIZUKU.getFavs() : []);
    var tastedSet = new Set(window.SHIZUKU ? window.SHIZUKU.getTasted() : []);

    var visible = [];

    cards.forEach(function (card) {
      var id = Number(card.getAttribute('data-id'));
      var cType = card.getAttribute('data-type');
      var cRegion = card.getAttribute('data-region');
      var cPrice = card.getAttribute('data-price');
      var cSeries = (card.getAttribute('data-series') || '').split(',');
      var isApostle = card.getAttribute('data-apostle') === '1';
      var blob = card.getAttribute('data-search') || '';

      var ok = true;

      if (currentPreset === 'apostle' && !isApostle) ok = false;
      if (currentPreset === 'budget' && cPrice !== 'budget') ok = false;
      if (currentPreset === 'mariage' && cSeries.indexOf('mariage') === -1) ok = false;
      if (currentPreset === 'drama' && cSeries.indexOf('drops-of-god') === -1 && cSeries.indexOf('drama-2009') === -1) ok = false;
      if (currentPreset === 'japan' && cRegion !== 'japan') ok = false;
      if (currentPreset === 'fav' && !favSet.has(id)) ok = false;
      if (currentPreset === 'tasted' && !tastedSet.has(id)) ok = false;

      if (ok && seriesVal && cSeries.indexOf(seriesVal) === -1) ok = false;
      if (ok && typeVal && cType !== typeVal) ok = false;
      if (ok && regionVal && cRegion !== regionVal) ok = false;
      if (ok && priceVal && cPrice !== priceVal) ok = false;

      if (ok && terms.length) {
        for (var i = 0; i < terms.length; i++) {
          if (blob.indexOf(terms[i]) === -1) {
            ok = false;
            break;
          }
        }
      }

      card.hidden = !ok;
      if (ok) visible.push(card);
    });

    visible.sort(function (a, b) {
      var idA = Number(a.getAttribute('data-id'));
      var idB = Number(b.getAttribute('data-id'));
      if (sortVal === 'vol-asc') {
        return Number(a.getAttribute('data-vol')) - Number(b.getAttribute('data-vol')) || idA - idB;
      }
      if (sortVal === 'price-asc') {
        return Number(a.getAttribute('data-price-rank')) - Number(b.getAttribute('data-price-rank')) || idA - idB;
      }
      if (sortVal === 'price-desc') {
        return Number(b.getAttribute('data-price-rank')) - Number(a.getAttribute('data-price-rank')) || idA - idB;
      }
      if (sortVal === 'vintage-asc') {
        return Number(a.getAttribute('data-vintage')) - Number(b.getAttribute('data-vintage')) || idA - idB;
      }
      if (sortVal === 'name') {
        return (a.getAttribute('data-name') || '').localeCompare(b.getAttribute('data-name') || '', 'ja');
      }
      return idA - idB;
    });

    var frag = document.createDocumentFragment();
    visible.forEach(function (c) { frag.appendChild(c); });
    cards.forEach(function (c) { if (c.hidden) frag.appendChild(c); });
    listEl.appendChild(frag);

    if (countEl) countEl.textContent = String(visible.length);
    if (emptyEl) emptyEl.hidden = visible.length > 0;

    syncUrl();
  }

  function resetAll() {
    if (qInput) qInput.value = '';
    if (selSeries) selSeries.value = '';
    if (selType) selType.value = '';
    if (selRegion) selRegion.value = '';
    if (selPrice) selPrice.value = '';
    if (selSort) selSort.value = 'story';
    setPresetUI('all');
    filterAndSort();
  }

  if (qInput) qInput.addEventListener('input', filterAndSort);
  [selSeries, selType, selRegion, selPrice, selSort].forEach(function (el) {
    if (el) el.addEventListener('change', filterAndSort);
  });

  chips.forEach(function (chip) {
    chip.addEventListener('click', function () {
      var p = chip.getAttribute('data-preset') || 'all';
      setPresetUI(p);
      filterAndSort();
    });
  });

  if (resetBtn) resetBtn.addEventListener('click', resetAll);
  if (emptyResetBtn) emptyResetBtn.addEventListener('click', resetAll);

  document.addEventListener('shizuku:store-change', function () {
    if (currentPreset === 'fav' || currentPreset === 'tasted') filterAndSort();
  });

  applyFromUrl();
  filterAndSort();
})();
