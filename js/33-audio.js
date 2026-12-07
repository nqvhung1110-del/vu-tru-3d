// ==================== ÂM THANH THỦ TỤC (Web Audio API, không cần file âm thanh) ====================
// Mặc định TẮT (tôn trọng chính sách autoplay trình duyệt & giữ sạch test). Bấm nút 🔊 trên thanh trên hoặc phím M để bật/tắt.
// Gồm: nền không gian trầm nhẹ, chấn động va chạm theo Q/Q*, vụ nổ siêu tân tinh, và tiếng "chirp" sóng hấp dẫn LIGO thật.
(function () {
  let ctx = null, master = null, enabled = false;
  let droneGain = null, gwOsc = null, gwGain = null;

  function ensureCtx() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.0;
    master.connect(ctx.destination);

    // Nền không gian trầm ấm (2 sóng sine + triangle lệch nhẹ qua bộ lọc thông thấp)
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 160; lp.Q.value = 1.2;
    droneGain = ctx.createGain(); droneGain.gain.value = 0.06;
    const o1 = ctx.createOscillator(), o2 = ctx.createOscillator();
    o1.type = 'sine'; o1.frequency.value = 46;
    o2.type = 'triangle'; o2.frequency.value = 69.2;
    o1.connect(lp); o2.connect(lp); lp.connect(droneGain); droneGain.connect(master);
    o1.start(); o2.start();

    // Bộ tổng hợp tiếng "chirp" sóng hấp dẫn (LIGO) đồng bộ trực tiếp với GWSIM.liveSignal()
    gwOsc = ctx.createOscillator(); gwOsc.type = 'sine'; gwOsc.frequency.value = 60;
    gwGain = ctx.createGain(); gwGain.gain.value = 0;
    gwOsc.connect(gwGain); gwGain.connect(master);
    gwOsc.start();
    return ctx;
  }

  function makeNoiseBuf(durSec) {
    const len = Math.floor(ctx.sampleRate * durSec);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
    return buf;
  }

  function playImpact(q) {
    if (!enabled || !ctx) return;
    const now = ctx.currentTime;
    const intensity = Math.min(1, 0.25 + Math.sqrt(Math.max(0, q || 0.2)) * 0.55);

    // Sóng trầm sub-bass
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(115 + intensity * 45, now);
    osc.frequency.exponentialRampToValueAtTime(26, now + 0.55 + intensity * 0.6);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.42 * intensity, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.7 + intensity * 0.8);
    osc.connect(g); g.connect(master);
    osc.start(now); osc.stop(now + 1.6);

    // Tiếng vỡ đá lọc thông dải
    const src = ctx.createBufferSource(); src.buffer = makeNoiseBuf(0.9);
    const flt = ctx.createBiquadFilter(); flt.type = 'bandpass';
    flt.frequency.setValueAtTime(650, now); flt.frequency.exponentialRampToValueAtTime(120, now + 0.8);
    flt.Q.value = 0.9;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.28 * intensity, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.85);
    src.connect(flt); flt.connect(ng); ng.connect(master);
    src.start(now); src.stop(now + 0.9);
  }

  function playSupernova() {
    if (!enabled || !ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(180, now);
    osc.frequency.exponentialRampToValueAtTime(22, now + 2.4);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass';
    lp.frequency.setValueAtTime(900, now); lp.frequency.exponentialRampToValueAtTime(75, now + 2.4);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.48, now + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 2.5);
    osc.connect(lp); lp.connect(g); g.connect(master);
    osc.start(now); osc.stop(now + 2.6);

    const src = ctx.createBufferSource(); src.buffer = makeNoiseBuf(2.2);
    const nlp = ctx.createBiquadFilter(); nlp.type = 'lowpass';
    nlp.frequency.setValueAtTime(1400, now); nlp.frequency.exponentialRampToValueAtTime(90, now + 2.2);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.32, now); ng.gain.exponentialRampToValueAtTime(0.0008, now + 2.2);
    src.connect(nlp); nlp.connect(ng); ng.connect(master);
    src.start(now); src.stop(now + 2.25);
  }

  function playMergerPulse() {
    if (!enabled || !ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(260, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.65);
    g.gain.setValueAtTime(0.32, now);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.7);
    osc.connect(g); g.connect(master);
    osc.start(now); osc.stop(now + 0.75);
  }

  // Cập nhật tiếng chirp sóng hấp dẫn theo thời gian thực
  HOOKS.step('audio', () => {
    if (!enabled || !ctx || !gwOsc || !gwGain) return;
    const now = ctx.currentTime;
    const sig = (window.GWSIM && GWSIM.liveSignal && !isPaused) ? GWSIM.liveSignal() : null;
    if (sig && sig.amp > 0.005) {
      const f = Math.min(1200, Math.max(35, sig.freqHz));
      gwOsc.frequency.setTargetAtTime(f, now, 0.025);
      gwGain.gain.setTargetAtTime(Math.min(0.32, 0.04 + sig.amp * 0.28), now, 0.03);
    } else {
      gwGain.gain.setTargetAtTime(0, now, 0.06);
    }
  }, 33);

  function playKilonova() {
    if (!enabled || !ctx) return;
    const now = ctx.currentTime;
    // Tiếng chirp vút lên nhanh rồi bùng nổ sGRB
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(980, now + 0.16);
    osc.frequency.exponentialRampToValueAtTime(34, now + 1.6);
    g.gain.setValueAtTime(0.01, now);
    g.gain.linearRampToValueAtTime(0.45, now + 0.14);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 1.7);
    osc.connect(g); g.connect(master);
    osc.start(now); osc.stop(now + 1.75);
    playSupernova();
  }
  HOOKS.on('impact-done', (ev) => playImpact(ev && ev.o ? ev.o.q : 0.4));
  HOOKS.on('supernova-boom', () => playSupernova());
  HOOKS.on('gw-merger', () => playMergerPulse());
  HOOKS.on('kilonova', () => playKilonova());
  let beamOsc = null, beamGain = null;
  function setBeamSound(active, cryo) {
    if (!enabled || !ctx) { if (beamGain && ctx) beamGain.gain.setTargetAtTime(0, ctx.currentTime, 0.04); return; }
    if (!beamOsc) {
      beamOsc = ctx.createOscillator(); beamOsc.type = 'sawtooth';
      const flt = ctx.createBiquadFilter(); flt.type = 'bandpass'; flt.frequency.value = 320; flt.Q.value = 1.6;
      beamGain = ctx.createGain(); beamGain.gain.value = 0;
      beamOsc.connect(flt); flt.connect(beamGain); beamGain.connect(master);
      beamOsc.start();
    }
    const now = ctx.currentTime;
    beamOsc.frequency.setTargetAtTime(cryo ? 520 : 125, now, 0.04);
    beamGain.gain.setTargetAtTime(active ? 0.14 : 0, now, 0.05);
  }
  function playChime(good = true) {
    if (!enabled || !ctx) return;
    const now = ctx.currentTime;
    const freqs = good ? [440, 554.37, 659.25, 880] : [320, 240, 180];
    freqs.forEach((f, idx) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = good ? 'triangle' : 'sawtooth';
      o.frequency.setValueAtTime(f, now + idx * 0.09);
      g.gain.setValueAtTime(0.001, now + idx * 0.09);
      g.gain.linearRampToValueAtTime(0.16, now + idx * 0.09 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0008, now + idx * 0.09 + 0.35);
      o.connect(g); g.connect(master);
      o.start(now + idx * 0.09); o.stop(now + idx * 0.09 + 0.38);
    });
  }
  HOOKS.on('tde-event', (ev) => { if (ev && ev.isStar) playMergerPulse(); });
  HOOKS.on('stellar-merger', () => playImpact(0.9));
  HOOKS.on('planet-shattered', () => playImpact(2.0));
  HOOKS.on('mission-win', () => playChime(true));
  HOOKS.on('mission-fail', () => playChime(false));

  // Nút bật/tắt âm thanh trên thanh trên
  const btn = document.createElement('button');
  btn.className = 'btn'; btn.id = 'btn-audio';
  btn.textContent = '🔇'; btn.title = 'Bật / tắt âm thanh tổng hợp (phím M)';
  btn.setAttribute('aria-label', 'Bật hoặc tắt âm thanh');
  btn.setAttribute('aria-pressed', 'false');
  const helpBtn = document.getElementById('btn-help');
  if (helpBtn) helpBtn.insertAdjacentElement('afterend', btn);

  function setEnabled(on) {
    enabled = !!on;
    if (enabled) {
      const c = ensureCtx();
      if (!c) { enabled = false; showToast('Trình duyệt không hỗ trợ Web Audio'); return; }
      if (c.state === 'suspended') c.resume();
      master.gain.setTargetAtTime(0.65, c.currentTime, 0.08);
    } else if (ctx && master) {
      master.gain.setTargetAtTime(0.0, ctx.currentTime, 0.06);
    }
    btn.textContent = enabled ? '🔊' : '🔇';
    btn.classList.toggle('active', enabled);
    btn.setAttribute('aria-pressed', enabled ? 'true' : 'false');
    showToast(enabled ? '🔊 Đã bật âm thanh thủ tục (Web Audio)' : '🔇 Đã tắt âm thanh');
  }

  btn.addEventListener('click', () => { btn.blur(); setEnabled(!enabled); });
  window.addEventListener('keydown', (e) => {
    const t = e.target;
    if (t && (/INPUT|SELECT|TEXTAREA/.test(t.tagName) || t.isContentEditable)) return;
    if (!e.ctrlKey && !e.metaKey && !e.altKey && (e.key === 'm' || e.key === 'M')) setEnabled(!enabled);
  });

  window.AUDIO_FX = { setEnabled, get on() { return enabled; }, playImpact, playSupernova, setBeamSound, playChime };
})();
