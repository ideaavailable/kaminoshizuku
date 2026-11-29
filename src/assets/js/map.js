// インタラクティブ世界＆欧州ワイン産地マップ制御（innerHTML不使用・DOM APIのみ）
(function () {
  'use strict';

  var root = document.querySelector('[data-terroir-root]');
  var dataEl = document.getElementById('terroir-map-data');
  if (!root || !dataEl) return;

  var base = document.body.getAttribute('data-base') || './';
  var regions = [];
  try {
    regions = JSON.parse(dataEl.textContent || '[]');
  } catch (_) {
    return;
  }
  var bySlug = new Map(regions.map(function (r) { return [r.slug, r]; }));

  var tabs = root.querySelectorAll('[data-map-tab]');
  var svgs = root.querySelectorAll('[data-map-svg]');
  var nodes = root.querySelectorAll('[data-map-region]');

  var elCountry = root.querySelector('[data-rp-country]');
  var elName = root.querySelector('[data-rp-name]');
  var elClimate = root.querySelector('[data-rp-climate] span');
  var elGrapes = root.querySelector('[data-rp-grapes]');
  var elSummary = root.querySelector('[data-rp-summary]');
  var elRole = root.querySelector('[data-rp-role]');
  var elLink = root.querySelector('[data-rp-link]');
  var elLinkText = elLink ? elLink.querySelector('span') : null;

  function selectRegion(slug) {
    var r = bySlug.get(slug);
    if (!r) return;

    nodes.forEach(function (n) {
      var match = n.getAttribute('data-map-region') === slug;
      n.classList.toggle('is-active', match);
    });

    if (elCountry) elCountry.textContent = r.country + ' — ' + r.en;
    if (elName) elName.textContent = r.name;
    if (elClimate) elClimate.textContent = r.climate;
    if (elSummary) elSummary.textContent = r.summary;
    if (elRole) elRole.textContent = r.storyRole;

    if (elGrapes) {
      while (elGrapes.firstChild) elGrapes.removeChild(elGrapes.firstChild);
      r.grapes.forEach(function (g) {
        var sp = document.createElement('span');
        sp.className = 'pill pill-series';
        sp.textContent = g;
        elGrapes.appendChild(sp);
      });
    }

    if (elLink) {
      elLink.setAttribute('href', base + 'region/' + encodeURIComponent(r.slug) + '/');
      if (elLinkText) elLinkText.textContent = r.name + 'の登場ワインを見る（' + r.count + '本）';
    }
  }

  function switchTab(mode) {
    tabs.forEach(function (t) {
      t.setAttribute('aria-selected', t.getAttribute('data-map-tab') === mode ? 'true' : 'false');
    });
    svgs.forEach(function (s) {
      s.hidden = s.getAttribute('data-map-svg') !== mode;
    });
    if (mode === 'world') {
      selectRegion('california');
    } else {
      selectRegion('bordeaux');
    }
  }

  tabs.forEach(function (t) {
    t.addEventListener('click', function () {
      switchTab(t.getAttribute('data-map-tab'));
    });
  });

  nodes.forEach(function (n) {
    var slug = n.getAttribute('data-map-region');
    n.addEventListener('click', function () { selectRegion(slug); });
    n.addEventListener('mouseenter', function () { selectRegion(slug); });
    n.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        selectRegion(slug);
      }
    });
  });
})();
