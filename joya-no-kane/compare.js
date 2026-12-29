'use strict';
// Four independent shells. Only the strike fixture is shared; neither the
// laboratory's settings nor its pendulum, counters or measurements are changed.
window.BellCompare = (() => {
  const panel = document.getElementById('comparePanel');
  const presets = [[1.20,30], [.97,38], [1.71,23], [1.30,53]];
  const slot = 4000, release = 400;
  const keys = 'ABCD';
  const playIcon = '<svg aria-hidden="true" viewBox="0 0 20 20"><path fill="currentColor" d="M5 3.5 16 10 5 16.5Z"/></svg>';
  const stopIcon = '<svg aria-hidden="true" viewBox="0 0 20 20"><rect x="4" y="4" width="12" height="12" rx="1" fill="currentColor"/></svg>';
  const field = (key,name,min,max,step,letter) => `
    <label>
      <span>${name}</span><output for="cmp-${key}-${letter}"></output>
      <input type="range" id="cmp-${key}-${letter}" aria-label="${letter} の${name}" data-key="${key}"
             min="${min}" max="${max}" step="${step}">
    </label>`;

  panel.innerHTML = `
    <div class="cmp-shell">
      <div class="cmp-tools">
        <div>
          <h2 id="cmpStatus" role="status" aria-live="polite" aria-atomic="true">鐘の聴き比べ</h2>
          <p>撞木 75 kg　衝突速度 1.50 m/s　4 秒ずつ</p>
        </div>
        <div class="cmp-actions">
          <button type="button" id="cmpReset" aria-label="4つの鐘を初期値に戻す">初期値に戻す</button>
          <button type="button" id="cmpPlay">${playIcon}A → D を順に鳴らす</button>
          <button type="button" id="cmpStop" disabled>${stopIcon}停止</button>
        </div>
      </div>
      <div class="cmp-grid">
        ${presets.map((_,i) => `
          <article class="cmp-card" data-bell="${keys[i]}" aria-label="鐘 ${keys[i]}">
            <div class="cmp-art" aria-hidden="true"><img src="bell.webp" alt="" draggable="false"></div>
            <h3>
              <span class="cmp-letter">${keys[i]}</span>
              <span class="cmp-root">基音</span>
              <span class="cmp-reading"><span class="cmp-hz"></span> Hz</span>
            </h3>
            ${field('diameter','外径',.90,1.80,.01,keys[i])}
            ${field('thickness','肉厚',20,60,1,keys[i])}
            <button type="button" class="cmp-one"></button>
          </article>`).join('')}
      </div>
    </div>`;
  const find = q => panel.querySelector(q);
  const status = find('#cmpStatus'), sequence = find('#cmpPlay'), stopButton = find('#cmpStop');
  const cards = [...panel.querySelectorAll('.cmp-card')].map((el,i) => ({
    el, letter: keys[i], hz: el.querySelector('.cmp-hz'),
    play: el.querySelector('.cmp-one'), fields: [...el.querySelectorAll('input')]
  }));
  let engine = null, active = -1, quiet = false, pending = false, timer = 0, nextTime = 0;
  panel.style.setProperty('--cmp-duration', (slot-release) + 'ms');

  function profile(card) {
    const [diameter,thickness] = card.fields.map(input => input.valueAsNumber);
    return {diameter, thickness, toneMode: 'size', mass: 75};
  }
  function refresh(card) {
    const p = profile(card);
    card.hz.textContent = tuning(p).root.toFixed(1);
    card.el.style.setProperty('--cmp-size', (p.diameter / 1.8).toFixed(3));
    card.fields.forEach(input => {
      const text = input.dataset.key === 'diameter' ? p.diameter.toFixed(2) + ' m' : p.thickness + ' mm';
      input.previousElementSibling.textContent = text;
      input.setAttribute('aria-valuetext',text);
    });
  }
  function reset() {
    stop();
    cards.forEach((card,i) => {
      card.fields.forEach((input,j) => { input.value = presets[i][j]; });
      refresh(card);
    });
  }
  function display(message) {
    status.textContent = quiet ? '消音中　上部で音をオンに' : message || '鐘の聴き比べ';
    sequence.disabled = quiet || pending;
    stopButton.disabled = !pending;
    cards.forEach((card,i) => {
      const current = active === i;
      card.el.classList.toggle('is-playing',current);
      card.play.disabled = quiet;
      card.play.innerHTML = (current ? stopIcon : playIcon) + card.letter + (current ? ' を停止' : ' を鳴らす');
    });
  }
  function silence() {
    if (active === -1) return;
    // Foundry retires oscillators over 180 ms. Reserve a longer gap before
    // the next attack, even if the user immediately selects a different card.
    engine.audio.stop();
    nextTime = engine.audio.ctx.currentTime + release / 1000;
    active = -1;
  }
  function stop() {
    clearTimeout(timer);
    silence();
    pending = false;
    display();
  }
  function reveal(card) {
    // In short viewports keep the active shell below the sticky transport.
    const box = card.el.getBoundingClientRect();
    const top = find('.cmp-tools').getBoundingClientRect().bottom;
    const bottom = panel.getBoundingClientRect().bottom;
    if (box.top < top || box.height > bottom - top) panel.scrollTop += box.top - top;
    else if (box.bottom > bottom) panel.scrollTop += box.bottom - bottom + 2;
  }
  function play(index,goOn) {
    if (!engine || !pending || document.hidden || quiet) return stop();
    const {audio,cfg} = engine;
    const remaining = (nextTime - audio.ctx.currentTime) * 1000;
    if (remaining > 0) {
      timer = setTimeout(() => play(index,goOn),Math.max(20,remaining));
      return;
    }
    const card = cards[index];
    const p = {...cfg,...profile(card)};
    const hit = referenceImpact(p,1.50);
    const result = radiation(hit,p);
    audio.strike(hit,p,result);
    active = index;
    display(card.letter + '　' + result.tune.root.toFixed(1) + ' Hz　再生中');
    reveal(card);
    timer = setTimeout(() => {
      silence();
      if (goOn && index < cards.length - 1) {
        display('次の鐘　' + keys[index+1]);
        timer = setTimeout(() => play(index+1,true),release);
      } else {
        pending = false;
        display(goOn ? '聴き比べ終了' : '');
      }
    },slot - release);
  }
  function start(index,goOn) {
    if (!engine || quiet || document.hidden) return;
    stop();
    engine.enable();
    if (!engine.audio.ctx) return display('音声を開始できません');
    pending = true;
    display('再生準備中');
    play(index,goOn);
  }
  for (const [i,card] of cards.entries()) {
    card.play.onclick = () => active === i ? stop() : start(i,false);
    card.fields.forEach(input => input.oninput = () => {
      if (pending) stop();
      refresh(card);
    });
  }
  sequence.onclick = () => start(0,true);
  stopButton.onclick = stop;
  find('#cmpReset').onclick = reset;
  document.addEventListener('visibilitychange', () => { if (document.hidden && engine) stop(); });
  panel.addEventListener('keydown',e => { if (e.key === 'Escape' && pending) stop(); });
  reset();

  return {
    enter(bindings) {
      if (engine) stop();
      engine = bindings;
      quiet = engine.muted() || !engine.cfg.vol;
      panel.scrollTop = 0;
      display();
    },
    leave() {
      stop();
      engine = null;
    },
    mute(value) {
      if (!engine || quiet === value) return;
      quiet = value;
      stop();
    },
    stop,
    get playing() { return active < 0 ? null : keys[active]; }
  };
})();
