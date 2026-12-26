// One small door to the game portals. Without a portal every call quietly does nothing.
// Pick the portal when building: VITE_PLATFORM=crazygames | playgama
const TARGET = import.meta.env?.VITE_PLATFORM || 'none';
const script = (src) => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
const within = (p, ms) => Promise.race([p, new Promise((r) => setTimeout(r, ms))]);
const quietly = (f) => { try { return f(); } catch { return undefined; } };

export const Platform = {
  cg: null, bridge: null, playing: false, onPause() {}, onResume() {},
  async init() {
    try {
      if (TARGET === 'crazygames') {
        await within(script('https://sdk.crazygames.com/crazygames-sdk-v3.js'), 6000);
        if (window.CrazyGames?.SDK) { await within(window.CrazyGames.SDK.init(), 6000); this.cg = window.CrazyGames.SDK; }
      } else if (TARGET === 'playgama') {
        await within(script('https://bridge.playgama.com/v1/stable/playgama-bridge.js'), 6000);
        if (window.bridge) {
          await within(window.bridge.initialize(), 6000);
          this.bridge = window.bridge;
          quietly(() => this.bridge.game.on(this.bridge.EVENT_NAME.VISIBILITY_STATE_CHANGED, (s) => (s === 'hidden' ? this.onPause() : this.onResume())));
        }
      }
    } catch (e) { console.warn('Portal SDK did not start', e); }
    quietly(() => this.cg?.game.loadingStart());
  },
  ready() { quietly(() => this.cg?.game.loadingStop()); quietly(() => this.bridge?.platform.sendMessage('game_ready')); },
  play(on) {
    if (on === this.playing) return;
    this.playing = on;
    quietly(() => this.cg?.game[on ? 'gameplayStart' : 'gameplayStop']());
    quietly(() => this.bridge?.platform.sendMessage(on ? 'gameplay_started' : 'gameplay_stopped'));
  },
  happy() { quietly(() => this.cg?.game.happytime()); },
  /** An advert between trips: never in the first minute, never more than one in three minutes. */
  advert() {
    const now = performance.now();
    if ((!this.cg && !this.bridge) || now < 60000 || now - (this.last ?? -1e9) < 180000) return Promise.resolve();
    this.last = now;
    return new Promise((done) => {
      let over = false;
      const end = () => { if (!over) { over = true; this.onResume(); done(); } };
      setTimeout(end, 45000);
      try {
        if (this.cg) this.cg.ad.requestAd('midgame', { adStarted: () => this.onPause(), adFinished: end, adError: end });
        else {
          const b = this.bridge, name = b.EVENT_NAME.INTERSTITIAL_STATE_CHANGED;
          const on = (s) => { if (s === 'opened') this.onPause(); if (s === 'closed' || s === 'failed') { quietly(() => b.advertisement.off(name, on)); end(); } };
          b.advertisement.on(name, on);
          b.advertisement.showInterstitial();
        }
      } catch { end(); }
    });
  },
};
