// Spielen ohne Server: Der Gastgeber fuehrt die Spielleitung im eigenen Browser aus,
// die anderen verbinden sich per WebRTC direkt. PeerJS vermittelt nur den Verbindungsaufbau.
import * as hub from '../shared/room.js';
const PREFIX = 'kurvenkracher-cart2000-', ABC = 'ABCDEFGHKLMNPRSTUVWXYZ';
const newCode = () => Array.from({ length: 4 }, () => ABC[Math.random() * ABC.length | 0]).join('');
const FAST = new Set(['s', 'snap', 'ping', 'pong']); // duerfen einander ueberholen, kein Warten auf verlorene Pakete
// Wege durch Mobilfunknetze: STUN findet die oeffentliche Adresse, TURN reicht Daten weiter, wenn es direkt nicht geht.
// Der Zugang (ExpressTURN, Gratistarif) ist ohne eigenen Server zwangslaeufig oeffentlich; bei Missbrauch dort neu erzeugen.
const TURN = 'turn:free.expressturn.com:3478';
export const NET = { config: { iceServers: [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: [TURN, TURN + '?transport=tcp'], username: '000000002113828372', credential: 'yaOkb+3FWxYZgTamlDrgeFgP7cE=' },
  { urls: 'turn:eu-0.turn.peerjs.com:3478', username: 'peerjs', credential: 'peerjsp' },
], sdpSemantics: 'unified-plan' } };
const HOTSPOT = 'Die Verbindung klappt in diesem Netz nicht. Tipp: Ein Handy schaltet den Hotspot ein, die anderen gehen in dieses WLAN.';
const full = c => (c.dataChannel?.bufferedAmount || 0) > 12000; // Leitung verstopft: alte Positionen weglassen statt stauen
let lib; const loadPeer = () => lib ||= new Promise((ok, no) => { const s = document.createElement('script'); s.src = new URL('../vendor/peerjs.js', import.meta.url); s.onload = () => ok(window.Peer); s.onerror = () => { lib = null; no(new Error('peerjs')); }; document.head.append(s); });
const make = async id => { const Peer = await loadPeer(), o = window.KK_PEER || NET; return id ? new Peer(id, o) : new Peer(o); }; // KK_PEER: nur fuer Tests
const flag = v => { try { v === undefined || (v ? sessionStorage.kk_host = '1' : delete sessionStorage.kk_host); return sessionStorage.kk_host === '1'; } catch { return false; } };

export class P2P {
  constructor(cb) { this.cb = cb; this.open = false; this.gen = 0; this.wasHost = flag(); flag(false); }
  send(m) { const s = JSON.stringify(m); if (this.local) { const g = this.gen; queueMicrotask(() => { if (g === this.gen) this.local.receive(s); }); } else { const c = FAST.has(m.t) && this.fast?.open ? this.fast : this.main; if (c?.open && !(m.t === 's' && full(c))) c.send(s); } }
  // Mitspieler: laeuft die Verbindung direkt oder ueber einen Vermittler?
  async route() {
    try { const st = await this.main.peerConnection.getStats(); let pair; st.forEach(r => { if (r.type === 'candidate-pair' && r.state === 'succeeded' && (r.nominated || r.selected)) pair = r; }); if (!pair) return ''; return [pair.localCandidateId, pair.remoteCandidateId].some(i => st.get(i)?.candidateType === 'relay') ? 'über Vermittler' : 'direkt'; } catch { return ''; }
  }

  // ---------- Gastgeber ----------
  host() {
    this.close(); const g = ++this.gen; let code = newCode(); flag(true);
    hub.closeAll(); hub.configure({ code }); this.stop = hub.run();
    this.local = hub.connect(s => queueMicrotask(() => { if (g === this.gen) this.cb.receive(s); }));
    this.open = true; this.cb.opened();
    this.guests = new Map();
    this.watch = setInterval(() => { for (const x of this.guests.values()) if (performance.now() - x.seen > 12000) x.end(); }, 2000);
    let tries = 0;
    const announce = async () => {
      if (g !== this.gen) return; let peer; const again = () => { if (g === this.gen && peer === this.peer) { peer?.destroy(); this.peer = null; setTimeout(announce, Math.min(15000, 2000 * ++tries)); } };
      try { peer = await make(PREFIX + code); } catch { if (!tries) this.cb.info('Einladen geht gerade nicht (kein Internet). Allein kannst du fahren.'); return again(); }
      if (g !== this.gen) return peer.destroy(); this.peer = peer;
      peer.on('open', () => { tries = 0; });
      peer.on('connection', c => this.guest(c));
      peer.on('disconnected', () => setTimeout(() => { if (g === this.gen && !peer.destroyed && peer.disconnected) peer.reconnect(); }, 2000)); // laufende Verbindungen bleiben bestehen
      peer.on('error', e => {
        if (e.type === 'unavailable-id' && !this.guests.size) { code = newCode(); hub.renameRoom(code); again(); }
        else if (['network', 'server-error', 'socket-error', 'socket-closed'].includes(e.type) && !peer.open && !this.guests.size) { if (!tries) this.cb.info('Einladen geht gerade nicht. Neuer Versuch läuft …'); again(); }
      });
    };
    announce();
  }
  guest(c) { // zwei Kanaele pro Mitspieler: main (sicher, geordnet) und fast (Positionen)
    c.on('open', () => {
      if (!this.guests) return c.close();
      if (c.label === 'main') {
        this.guests.get(c.peer)?.end();
        const x = { main: c, fast: this.early?.peer === c.peer ? this.early : null, seen: performance.now() }; this.early = null;
        x.link = hub.connect(s => { const f = x.fast?.open && (s.startsWith('{"t":"snap"') || s.startsWith('{"t":"pong"')); const c = f ? x.fast : x.main; if (s.startsWith('{"t":"snap"') && full(c)) return; try { c.send(s); } catch {} });
        x.end = () => { if (this.guests?.get(c.peer) === x) this.guests.delete(c.peer); x.link.close(); x.main.close(); x.fast?.close(); };
        this.guests.set(c.peer, x); c.on('close', x.end); c.on('error', x.end);
      } else { const x = this.guests.get(c.peer); if (x) x.fast = c; else this.early = c; }
    });
    c.on('data', d => { const x = this.guests?.get(c.peer); if (x && typeof d === 'string' && d.length < 4096) { x.seen = performance.now(); x.link.receive(d); } });
  }

  // ---------- Mitspieler ----------
  async join(raw, tries = 0) {
    const code = String(raw).toUpperCase().trim(); if (!tries) this.close(); const g = this.gen; this.cb.step?.(0, tries > 0);
    let done = false; const again = fatal => {
      if (done || g !== this.gen) return; done = true; clearTimeout(limit); clearTimeout(slow); clearInterval(this.watch); const was = this.open; this.open = false; this.peer?.destroy(); this.peer = null;
      if (was) { this.had = true; tries = 0; }
      if (tries >= (this.had ? 4 : 1)) { const m = this.had ? 'Der Gastgeber ist nicht mehr erreichbar.' : fatal || HOTSPOT; this.close(); return this.cb.failed(m); }
      if (this.had) this.cb.lostLink(); setTimeout(() => { if (g === this.gen) this.join(code, tries + 1); }, 1200);
    };
    const limit = setTimeout(() => again(), 20000); const slow = setTimeout(() => { if (!done && !this.open && g === this.gen) this.cb.step?.(3); }, 5000);
    let peer; try { peer = await make(); } catch { return again('Keine Internetverbindung.'); }
    if (g !== this.gen || done) return peer.destroy(); this.peer = peer;
    peer.on('error', e => { if (!this.open || done) again(e.type === 'peer-unavailable' ? `Raum ${code} gibt es nicht (mehr).` : 'Vermittlungsdienst nicht erreichbar.'); });
    peer.on('open', () => {
      if (this.main?.open && this.main.peerRef === peer) return;
      const m = this.main = peer.connect(PREFIX + code, { label: 'main', serialization: 'raw', reliable: true }); m.peerRef = peer; this.cb.step?.(1);
      const found = setInterval(() => { if (done || this.open || g !== this.gen) return clearInterval(found); if (m.peerConnection?.remoteDescription) { clearInterval(found); this.cb.step?.(2); } }, 150);
      m.on('open', () => {
        if (done || g !== this.gen) return; clearTimeout(limit); clearTimeout(slow); this.open = true; this.seen = performance.now();
        this.fast = peer.connect(PREFIX + code, { label: 'fast', serialization: 'raw', reliable: false }); this.fast.on('data', got);
        clearInterval(this.watch); this.watch = setInterval(() => { if (performance.now() - this.seen > 12000) again(); }, 2000);
        this.cb.opened();
      });
      const got = d => { if (done || g !== this.gen) return; this.seen = performance.now(); if (d === '{"t":"end"}') { done = true; this.close(); return this.cb.failed('Der Gastgeber hat den Raum geschlossen.'); } this.cb.receive(d); };
      m.on('data', got); m.on('close', () => again()); m.on('error', () => again());
    });
  }
  close() {
    if (this.local) for (const x of this.guests?.values() || []) try { x.main.send('{"t":"end"}'); } catch {}
    this.guests = null; this.gen++; this.open = false; this.had = false; flag(false); clearInterval(this.watch); this.stop?.(); this.stop = null;
    if (this.local) { this.local = null; hub.closeAll(); }
    const p = this.peer; this.peer = this.main = this.fast = null; if (p) setTimeout(() => p.destroy(), 400);
  }
}
