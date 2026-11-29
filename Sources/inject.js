(() => {
  if (location.hostname !== 'music.youtube.com') return;

  // --- Background play: keep the page believing it is visible ---
  const fake = (name, value) => Object.defineProperty(document, name, { get: () => value, configurable: true });
  fake('hidden', false); fake('visibilityState', 'visible');
  fake('webkitHidden', false); fake('webkitVisibilityState', 'visible');
  for (const type of ['visibilitychange', 'webkitvisibilitychange']) {
    window.addEventListener(type, e => e.stopImmediatePropagation(), true);
  }

  // --- Adblock: strip ad data from player responses ---
  const AD_KEYS = ['adPlacements', 'adSlots', 'playerAds'];
  const strip = o => {
    if (o && typeof o === 'object') {
      for (const k of AD_KEYS) delete o[k];
      if (o.playerResponse) for (const k of AD_KEYS) delete o.playerResponse[k];
    }
    return o;
  };
  const parse = JSON.parse;
  JSON.parse = function (...args) { return strip(parse.apply(this, args)); };
  const json = Response.prototype.json;
  Response.prototype.json = function () { return json.call(this).then(strip); };
  let initial;
  Object.defineProperty(window, 'ytInitialPlayerResponse', {
    get: () => initial, set: v => { initial = strip(v); }, configurable: true
  });

  // --- Lock screen / CarPlay: previous and next instead of 10s skip ---
  const click = sel => document.querySelector('ytmusic-player-bar ' + sel)?.click();
  const ms = navigator.mediaSession;
  if (ms) {
    const set = ms.setActionHandler.bind(ms);
    const apply = () => {
      for (const [action, handler] of [
        ['seekbackward', null], ['seekforward', null],
        ['previoustrack', () => click('.previous-button')],
        ['nexttrack', () => click('.next-button')]
      ]) { try { set(action, handler); } catch (_) {} }
    };
    // Stop the site from putting the 10s buttons back.
    ms.setActionHandler = (action, handler) => {
      if (['seekbackward', 'seekforward', 'previoustrack', 'nexttrack'].includes(action)) return apply();
      set(action, handler);
    };
    document.addEventListener('playing', apply, true);
  }

  // --- Fallback: skip any ad that still gets through, hide promos ---
  setInterval(() => {
    const ad = document.querySelector('.html5-video-player.ad-showing video');
    if (ad && isFinite(ad.duration)) ad.currentTime = ad.duration;
    document.querySelector('.ytp-ad-skip-button, .ytp-skip-ad-button')?.click();
  }, 500);
  document.addEventListener('DOMContentLoaded', () => {
    const style = document.createElement('style');
    style.textContent = 'ytmusic-mealbar-promo-renderer, ytmusic-statement-banner-renderer { display: none !important; }';
    document.head.appendChild(style);
  });

  // --- Native glass tab bar ---
  window.lelTab = i => document.querySelectorAll('ytmusic-pivot-bar-item-renderer')[i]?.click();
  window.lelExpand = () => document.querySelector('ytmusic-player-bar .middle-controls')?.click();
  window.lelPrevious = () => click('.previous-button');
  window.lelNext = () => click('.next-button');
  window.lelToggle = () => {
    const video = document.querySelector('video');
    if (video) video.paused ? video.play() : video.pause();
  };
  let last = '';
  setInterval(() => {
    const open = document.querySelector('ytmusic-app-layout')?.getAttribute('player-ui-state') === 'PLAYER_PAGE_OPEN';
    const info = navigator.mediaSession?.metadata;
    const video = document.querySelector('video');
    const state = {
      open,
      title: info?.title || '',
      artist: info?.artist || '',
      artwork: info?.artwork?.[info.artwork.length - 1]?.src || '',
      playing: !!video && !video.paused
    };
    // Hide the site's mini player only while ours is replacing it
    document.documentElement?.classList.toggle('lel-mini', !open && !!state.title);
    const text = JSON.stringify(state);
    if (text !== last) window.webkit?.messageHandlers?.lel?.postMessage(state);
    last = text;
  }, 300);
  // Keep the site's bar in place for layout, but invisible
  document.addEventListener('DOMContentLoaded', () => {
    const style = document.createElement('style');
    style.textContent = 'ytmusic-pivot-bar-renderer, html.lel-mini ytmusic-player-bar { opacity: 0 !important; pointer-events: none !important; }';
    document.head.appendChild(style);
  });
})();
