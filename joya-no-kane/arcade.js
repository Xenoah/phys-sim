'use strict';
(() => {
  const host = document.getElementById('arcadePanel');
  const scene = document.getElementById('scene');
  const goal = 108, minInterval = 150, chainWindow = 750;
  const media = matchMedia('(prefers-reduced-motion: reduce)');
  let game = null, quiet = false, light = media.matches, originalReduction;
  let state = 'ready', total = 0, combo = 0, best = 0, start = 0, elapsed = 0;
  let lastTap = -Infinity, lastAudio = -Infinity, timer = 0, finishTimer = 0;

  host.innerHTML = `
    <canvas class="rushFX" aria-hidden="true"></canvas>
    <div class="rushHUD">
      <div class="rushBoard">
        <div class="rushHeading">
          <strong>煩悩ラッシュ</strong><span>連打ゲーム</span>
        </div>
        <div class="rushReadout">
          <span class="rushNumber"><b id="rushCount">0</b><small> / 108</small></span>
          <span class="rushTime"><b id="rushClock">0.0</b> 秒</span>
        </div>
        <div class="rushTrack" aria-hidden="true"><i></i></div>
        <div class="rushStreak"><strong id="rushRank">開幕</strong>
          <span><b id="rushCombo">0</b> <span id="rushSuffix">コンボ</span></span>
        </div>
      </div>
      <div class="rushControls">
        <div class="rushPlay">
          <button id="rushTap" type="button" aria-keyshortcuts="F J Space">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path stroke="none" fill="currentColor" d="M14 1 3 14h8l-1 9 11-14h-8z"/></svg>
            <span>撞く！</span>
          </button>
          <span id="rushPrompt">連打で百八打！</span>
        </div>
        <div class="rushTools">
          <button type="button" id="rushStop">通常へ戻る</button>
          <button type="button" id="rushReduce" aria-pressed="false">刺激軽減 <span>OFF</span></button>
        </div>
        <div class="rushNote">打撃を早めるゲーム演出<span>　F・J・空白キーで連打</span></div>
      </div>
    </div>
    <div id="rushAnnouncement" role="status" aria-live="polite" aria-atomic="true"></div>
  `;
  const get = selector => host.querySelector(selector);
  const button = get('#rushTap'), label = button.querySelector('span');
  const stop = get('#rushStop'), reduce = get('#rushReduce'), status = get('#rushAnnouncement');
  const caption = get('#rushPrompt'), track = get('.rushTrack i');
  const comboText = get('#rushCombo'), rank = get('#rushRank'), clock = get('#rushClock');
  const fx = get('.rushFX'), ctx = fx.getContext('2d');
  let stamp = null;
  let width = 0, height = 0, particles = [], frame = 0;

  // A small burst of paper streamers on the bell side. The striking face and
  // the moving timber to its right stay clear. This is separate from EchoView.
  function resize() {
    if (!game) return;
    width = host.clientWidth;
    height = host.clientHeight;
    const scale = Math.min(devicePixelRatio || 1, 1.5, 1440 / Math.max(width, height, 1));
    fx.width = Math.round(width * scale);
    fx.height = Math.round(height * scale);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    host.classList.toggle('rushTall', width <= height);
    host.classList.toggle('rushLow', width > height && height < 460);
    host.classList.toggle('rushTiny', width > height && height < 290);
    host.classList.toggle('rushSmall', width <= height && height < 550);
    clearFX();
  }
  function clearFX() {
    stamp = null;
    particles.length = 0;
    cancelAnimationFrame(frame);
    frame = 0;
    ctx.clearRect(0, 0, width, height);
    for (const node of [comboText, rank, button]) node.getAnimations().forEach(a => a.cancel());
  }
  // A comic impact caption occupies the upper half of the bell. The
  // numeral follows the real input count; only its pose is animated.
  function drawStamp(now) {
    const {at, text, won, big, x, y, size} = stamp;
    const t = Math.max(0, (now - at) / (won ? 2600 : big ? 700 : 445));
    if (t >= 1) { stamp = null; return; }
    ctx.save();
    ctx.globalAlpha = Math.min(1, (1 - t) * 3);
    ctx.translate(x, y - size * t * .26);
    ctx.rotate(-.116);
    const pop = 1 + .065 * Math.sin(Math.PI * Math.min(1, 5 * t));
    ctx.scale(pop, pop);
    ctx.transform(1, 0, -.16, 1, 0, 0);
    ctx.font = '1000 ' + size + 'px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    const limit = size * 4.6;
    const paint = ctx.createLinearGradient(0, -size * .51, 0, size * .40);
    paint.addColorStop(0, '#fff');
    paint.addColorStop(.47, '#fff4bd');
    paint.addColorStop(.51, won || big ? '#ffee40' : '#b5ffef');
    paint.addColorStop(1, won || big ? '#ff9741' : '#54ecf9');
    for (const [tint, dx, dy, line] of [
      ['#21edff', -.045, -.048, .155], ['#fa377f', .053, .085, .16],
      ['#100c24', 0, 0, .154]
    ]) {
      ctx.strokeStyle = tint;
      ctx.lineWidth = size * line;
      ctx.strokeText(text, size * dx, size * dy, limit);
    }
    ctx.fillStyle = paint;
    ctx.lineWidth = size * .026;
    ctx.strokeStyle = paint;
    ctx.strokeText(text, 0, 0, limit);
    ctx.fillText(text, 0, 0, limit);
    ctx.restore();
  }
  function drawFX(now) {
    ctx.clearRect(0, 0, width, height);
    for (let i = particles.length - 1; i >= 0; i--) {
      const dot = particles[i];
      const t = Math.max(0, (now - dot.at) / dot.life);
      if (t >= 1) { particles.splice(i, 1); continue; }
      const ease = t * (2 - t);
      const x = dot.x + dot.vx * ease;
      const y = dot.y + dot.vy * ease + t * t * dot.gravity;
      const angle = dot.angle + dot.spin * t;
      const r = dot.size * (1 - t * .6);
      ctx.globalAlpha = Math.min(1, (1 - t) * 2);
      ctx.strokeStyle = dot.color;
      ctx.lineWidth = dot.line;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(angle) * r, y + Math.sin(angle) * r);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    if (stamp) drawStamp(now);
    frame = particles.length || stamp ? requestAnimationFrame(drawFX) : 0;
  }
  function celebrate(now, big) {
    if (light) return;
    const {bx, by, s} = game.world;
    const won = total === goal;
    comboText.animate([{transform:'scale(1.16)'},{transform:'scale(1)'}], {duration:135});
    if (big) rank.animate([{transform:'translateY(-5px) scale(1.12)'},{transform:'none'}], {duration:330});
    if (!Number.isFinite(s) || !width || !height) return;
    if (!stamp?.big || big || now - stamp.at > 420) {
      const text = won ? '満願達成!' : big ? rank.textContent + '!' :
        combo > 2 ? combo + ' 連打!' : 'ドォン!';
      const tall = width <= height;
      const size = Math.min(s * (won ? .56 : .42), width * (tall ? .108 : .066));
      const x = tall ? width * .38 : width * .636;
      const y = tall ? Math.max(by + .12 * s, height * .32) : height * .268;
      stamp = {at:now, text, won, big, x, y, size};
    }
    const colors = ['#fff6a7', '#ffffff', '#48fff2', '#ff558a', '#ffd25b'];
    const amount = won ? 100 : big ? 42 : 14;
    for (let i = 0; i < amount; i++) {
      const angle = Math.PI * (1.04 + Math.random() * .49);
      const confetti = won || (big && i % 2);
      const run = s * (.36 + Math.random() * 1.66);
      const centerX = bx + s * .8;
      particles.push({
        x: confetti ? Math.random() * width : centerX,
        y: confetti ? -Math.random() * 55 : by + s * .89,
        at: now, life: confetti ? (won ? 1700 : 780) + Math.random() * 400 : 260 + Math.random() * 200,
        vx: confetti ? (Math.random() - .5) * 130 : Math.cos(angle) * run,
        vy: confetti ? 0 : Math.sin(angle) * run,
        gravity: confetti ? height * (won ? .95 : .27) : s * .09,
        color: colors[i % colors.length], angle, spin: confetti ? 15 : .1,
        size: confetti ? 8 + Math.random() * 8 : s * (.045 + Math.random() * .29),
        line: confetti ? 4 : 1 + Math.random() * 2
      });
    }
    if (particles.length > 128) particles.splice(0, particles.length - 128);
    if (!frame) frame = requestAnimationFrame(drawFX);
  }

  function syncMotion() {
    host.classList.toggle('rushReduced', light);
    reduce.setAttribute('aria-pressed', String(light));
    reduce.querySelector('span').textContent = light ? 'ON' : 'OFF';
    if (game) game.world.reduced = light || originalReduction;
    if (light) clearFX();
  }
  reduce.onclick = () => { light = !light; syncMotion(); };
  media.addEventListener?.('change', e => { light = e.matches; syncMotion(); });

  function mark() {
    const won = state === 'finished';
    host.dataset.rush = state;
    host.dataset.heat = total >= 81 ? 3 : total >= 54 ? 2 : total >= 27 ? 1 : 0;
    get('#rushCount').textContent = total;
    track.style.transform = 'scaleX(' + total / goal + ')';
    comboText.textContent = won ? best : combo;
    get('#rushSuffix').textContent = won ? '最高コンボ' : 'コンボ';
    rank.textContent = won ? '満願達成！' : state === 'paused' ? '一時停止' :
      !total ? '百八打に挑戦' : !combo ? 'もう一打！' :
      combo >= 81 ? '極楽浄土' : combo >= 54 ? '無双' : combo >= 27 ? '覚醒' :
      combo >= 9 ? '加速' : '開眼';
    button.disabled = won;
    label.textContent = won ? (elapsed / 1000).toFixed(1) + ' 秒' : state === 'paused' ? '再開' : '撞く！';
    caption.textContent = won ? '平均 ' + (goal * 1000 / elapsed).toFixed(1) + ' 打 / 秒' : state === 'paused' ? '記録を保持中' :
      total ? '0.75 秒以内に次の一打' : '画面かボタンを連打';
    stop.textContent = won ? '再挑戦' : state === 'playing' ? '一時停止' : '通常へ戻る';
  }
  function timerUpdate() {
    const now = performance.now();
    clock.textContent = ((elapsed + (state === 'playing' ? now - start : 0)) / 1000).toFixed(1);
    if (state === 'playing' && combo && now - lastTap > chainWindow) {
      combo = 0;
      mark();
    }
  }
  function stopAudio() {
    clearTimeout(finishTimer);
    if (!game) return;
    game.audio.stop();
    game.hush();
    game.world.impacts.length = 0;
    game.b.clear();
  }
  function pause() {
    if (!game) return;
    clearInterval(timer);
    stopAudio();
    clearFX();
    if (state !== 'playing') return;
    elapsed += performance.now() - start;
    state = 'paused';
    combo = 0;
    mark();
    timerUpdate();
    status.textContent = total + '打で一時停止';
  }
  function reset() {
    clearInterval(timer);
    stopAudio();
    clearFX();
    state = 'ready';
    total = combo = best = elapsed = 0;
    status.textContent = '';
    mark();
    timerUpdate();
  }
  function run(now) {
    state = 'playing';
    start = now;
    timer = setInterval(timerUpdate, 100);
  }

  // Real contact solver and modal synthesis. Only the return to the next
  // contact is accelerated. Limit simultaneous voices and retain the existing
  // Foundry compressor, room model, ridge delays, pitch and mute controls.
  function strike(now) {
    const {b, world, audio, config, enable} = game;
    const p = config();
    b.testStrike(p, 1.5);
    const hit = b.impact, tone = radiation(hit, p);
    if (!quiet && p.vol > 0) {
      enable();
      const audioTime = audio.ctx?.currentTime;
      if (audioTime !== undefined && audioTime - lastAudio >= .10) {
        lastAudio = audioTime;
        while (audio.voices.length >= 3) audio.retire(audio.voices.shift());
        audio.strike(hit, p, tone);
        const group = audio.voices.at(-1);
        if (group) group.out.gain.value = .62;
      }
    }
    const strength = clamp(.11 + Math.sqrt(tone.stored / 3.8), .12, 1);
    world.ring(now / 1000, strength, tone.tune.beat, tone.tune.tail, b.contactTime, p);
  }
  function tap() {
    if (!game || document.hidden || document.querySelector('dialog[open]')) return;
    const now = performance.now();
    if (state === 'paused' || state === 'finished' || now - lastTap < minInterval) return;
    if (state === 'ready') run(now);
    combo = now - lastTap <= chainWindow ? combo + 1 : 1;
    best = Math.max(best, combo);
    lastTap = now;
    total++;
    strike(now);
    if (total === goal) {
      state = 'finished';
      clearInterval(timer);
      elapsed += now - start;
      finishTimer = setTimeout(stopAudio, 3200);
      status.textContent = '百八打達成！ ' + (elapsed / 1000).toFixed(1) + '秒、最高' + best + 'コンボ';
    } else if (total % 9 === 0) status.textContent = total + '打、' + combo + 'コンボ';
    timerUpdate();
    mark();
    celebrate(now, total % 9 === 0);
  }
  button.onclick = () => {
    if (!game) return;
    if (state === 'finished') return;
    if (state === 'paused') { run(performance.now()); mark(); return; }
    tap();
  };
  stop.onclick = () => {
    if (state === 'playing') { pause(); button.focus({preventScroll:true}); }
    else if (state === 'finished') { reset(); button.focus({preventScroll:true}); }
    else document.querySelector('[data-mode="joya"]').click();
  };
  scene.addEventListener('pointerdown', e => {
    if (!game || e.button !== 0 || !e.isPrimary) return;
    e.preventDefault();
    button.focus({preventScroll:true});
    tap();
  });
  scene.addEventListener('pointerup', e => {
    // Some mobile browsers only allow audio to resume on touch release.
    if (game && !quiet && state === 'playing' && e.pointerType === 'touch' &&
        game.audio.ctx?.state === 'suspended') game.enable();
  });
  document.addEventListener('keydown', e => {
    if (!game || e.altKey || e.metaKey || e.ctrlKey || e.isComposing ||
        document.querySelector('dialog[open]') || e.target.closest?.('input,textarea,select')) return;
    if (e.code === 'Escape') { pause(); return; }
    if (e.code === 'Enter' && e.repeat && e.target === button) { e.preventDefault(); return; }
    const space = e.code === 'Space';
    if (!space && e.code !== 'KeyF' && e.code !== 'KeyJ') return;
    if (space && e.target.closest?.('button') && e.target !== button && e.target.dataset.mode !== 'arcade') return;
    e.preventDefault();
    if (e.repeat) return;
    if (space && e.target === button && state === 'paused') button.click();
    else tap();
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  window.addEventListener('blur', pause);
  window.addEventListener('resize', resize);
  if (window.ResizeObserver) new ResizeObserver(resize).observe(host);

  window.BellArcade = {
    enter(options) {
      game = options;
      originalReduction = game.world.reduced;
      lastTap = lastAudio = -Infinity;
      quiet = game.audio.muted;
      host.hidden = false;
      reset();
      resize();
      syncMotion();
    },
    pause,
    resize,
    mute(value) {
      quiet = value;
      if (game && quiet) game.audio.stop();
    },
    leave() {
      if (!game) return;
      pause();
      game.world.reduced = originalReduction;
      game = null;
      host.hidden = true;
    }
  };
})();
