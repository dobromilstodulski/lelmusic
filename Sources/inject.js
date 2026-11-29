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
  const player = () => document.getElementById('movie_player');
  const click = sel => document.querySelector(sel)?.click();
  const next = () => player()?.nextVideo ? player().nextVideo() : click('ytmusic-player-bar .next-button');
  const previous = () => player()?.previousVideo ? player().previousVideo() : click('ytmusic-player-bar .previous-button');
  const ms = navigator.mediaSession;
  if (ms) {
    const set = ms.setActionHandler.bind(ms);
    const ours = { seekbackward: null, seekforward: null, previoustrack: previous, nexttrack: next };
    const apply = () => {
      for (const [action, handler] of Object.entries(ours)) {
        try { set(action, handler); } catch (_) {}
      }
    };
    // Stop the site from replacing these four.
    ms.setActionHandler = (action, handler) => action in ours ? apply() : set(action, handler);
    // WebKit and the site can reset them on a track change, so keep reapplying.
    for (const type of ['playing', 'loadedmetadata', 'durationchange']) {
      document.addEventListener(type, apply, true);
    }
    setInterval(apply, 1000);
  }

  // --- SponsorBlock ---
  const segments = new Map();
  document.addEventListener('timeupdate', e => {
    const video = e.target;
    const id = player()?.getVideoData?.()?.video_id;
    if (!id || document.querySelector('.ad-showing')) return;
    if (!segments.has(id)) {
      segments.set(id, []);
      const retry = () => setTimeout(() => segments.delete(id), 30000);
      window.webkit?.messageHandlers?.sponsorblock?.postMessage(id)
        .then(list => Array.isArray(list) ? segments.set(id, list) : retry(), retry);
    }
    for (const item of segments.get(id)) {
      if (item.actionType && item.actionType !== 'skip') continue;
      const [start, end] = item.segment;
      if (video.currentTime >= start && video.currentTime < end - 0.5) {
        video.currentTime = Math.min(end, video.duration || end);
        break;
      }
    }
  }, true);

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

  // --- Audio only: cover the video with artwork and request the lowest quality ---
  document.addEventListener('DOMContentLoaded', () => {
    const style = document.createElement('style');
    style.textContent = `
      #movie_player video, #movie_player .ytp-iv-video-content { opacity: 0 !important; }
      #movie_player { background: #000 center / contain no-repeat var(--lel-art, none) !important; }
    `;
    document.head.appendChild(style);
  });
  setInterval(() => {
    const player = document.getElementById('movie_player');
    if (!player) return;
    const art = navigator.mediaSession?.metadata?.artwork;
    const src = art?.[art.length - 1]?.src;
    player.style.setProperty('--lel-art', src ? `url("${src}")` : 'none');
    try {
      player.setPlaybackQualityRange?.('tiny', 'tiny');
    } catch (_) {}
  }, 1000);
})();
