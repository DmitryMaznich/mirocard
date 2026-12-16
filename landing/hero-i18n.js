// Мини-переключатель языков для прототипов первого экрана.
// Страница задаёт window.HERO_I18N = { ru: {...}, en: {...}, sl: {...} } до подключения этого файла.
(function () {
  var dict = window.HERO_I18N || {};
  var KEY = 'mironium-hero-lang';
  var listeners = [];

  function read() {
    try { return localStorage.getItem(KEY); } catch (e) { return null; }
  }
  function write(v) {
    try { localStorage.setItem(KEY, v); } catch (e) { /* приватный режим — не страшно */ }
  }

  // Язык браузера, если человек ещё не выбирал сам (выбор кнопкой запоминается и главнее).
  // Только navigator.languages: никаких запросов наружу и ничего не сохраняем.
  var RU_LIKE = ['ru', 'uk', 'be', 'kk'];
  function detect() {
    var list = [];
    try { list = (navigator.languages && navigator.languages.length) ? navigator.languages : [navigator.language]; } catch (e) { /* нет navigator */ }
    for (var i = 0; i < list.length; i++) {
      var code = String(list[i] || '').toLowerCase().split('-')[0];
      if (dict[code]) return code;
      if (RU_LIKE.indexOf(code) >= 0 && dict.ru) return 'ru';
    }
    return dict.en ? 'en' : 'ru';
  }

  function apply(lang) {
    var base = dict[lang] || dict.ru;
    // «Сейчас бесплатно»: free-for-now texts over the subscription ones (page-a.i18n.js)
    var free = window.LANDING_FREE_NOW ? ((window.HERO_I18N_FREE || {})[lang] || {}) : {};
    var t = {};
    for (var k in base) t[k] = base[k];
    for (var f in free) t[f] = free[f];
    document.querySelectorAll('[data-paid-only]').forEach(function (el) { el.hidden = !!window.LANDING_FREE_NOW; });
    document.querySelectorAll('[data-free-only]').forEach(function (el) { el.hidden = !window.LANDING_FREE_NOW; });
    document.documentElement.lang = lang;
    document.querySelectorAll('[data-i18n]').forEach(function (el) {
      var v = t[el.getAttribute('data-i18n')];
      if (v != null) el.innerHTML = v;
    });
    document.querySelectorAll('[data-i18n-aria]').forEach(function (el) {
      var v = t[el.getAttribute('data-i18n-aria')];
      if (v != null) el.setAttribute('aria-label', v);
    });
    document.querySelectorAll('.lang button').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.dataset.lang === lang));
    });
    // блоки только для части языков, например data-lang-only="ru"
    document.querySelectorAll('[data-lang-only]').forEach(function (el) {
      el.hidden = el.getAttribute('data-lang-only').split(',').indexOf(lang) < 0;
    });
    // ссылки, у которых есть версия на языке страницы (юридические документы: ru и sl,
    // остальные языки открывают русскую версию, как в самом приложении)
    document.querySelectorAll('[data-href-ru]').forEach(function (el) {
      el.setAttribute('href', el.getAttribute('data-href-' + lang) || el.getAttribute('data-href-ru'));
    });
    if (t._title) document.title = t._title;
    if (t._desc) { var md = document.querySelector('meta[name="description"]'); if (md) md.setAttribute('content', t._desc); }
    window.HERO_LANG = lang;
    listeners.forEach(function (fn) { fn(lang, t); });
  }

  window.heroT = function (key) {
    var free = window.LANDING_FREE_NOW ? ((window.HERO_I18N_FREE || {})[window.HERO_LANG] || {}) : {};
    if (free[key] != null) return free[key];
    var t = dict[window.HERO_LANG] || dict.ru;
    return t[key] != null ? t[key] : key;
  };
  window.onHeroLang = function (fn) { listeners.push(fn); };

  document.addEventListener('DOMContentLoaded', function () {
    document.querySelectorAll('.lang button').forEach(function (b) {
      b.addEventListener('click', function () { write(b.dataset.lang); apply(b.dataset.lang); });
    });
    var saved = read();
    apply(dict[saved] ? saved : detect());
  });
})();
