// Slabs: flat blocks that fill every edge and swell under your thumb.
{
  document.documentElement.style.setProperty('--spring', SPRING);
  const K = { fire: '#ff4b2e', love: '#ff8fc4', laugh: '#ffd800', cringe: '#17b890', nope: '#2347f5' };
  const FLAT = [['#ffd800', '#111'], ['#ff8fc4', '#111'], ['#2347f5', '#fff'], ['#17b890', '#111'], ['#ff4b2e', '#111']];
  const k = (i) => `--k:${FLAT[i % 5][0]};--t:${FLAT[i % 5][1]}`;
  const pen = document.createElement('canvas').getContext('2d');
  /** One word or number drawn as wide as its block. */
  const fit = (text) => {
    pen.font = `900 100px ${getComputedStyle(phone).getPropertyValue('--fat')}`;
    const m = pen.measureText(text);
    const up = m.actualBoundingBoxAscent;
    const down = m.actualBoundingBoxDescent;
    return `<svg class="fit" viewBox="${-m.actualBoundingBoxLeft} 0 ${m.actualBoundingBoxLeft + m.actualBoundingBoxRight} ${up + down}" preserveAspectRatio="xMinYMid meet" role="img" aria-label="${esc(text)}"><text x="0" y="${up}" font-size="100">${esc(text)}</text></svg>`;
  };
  const flood = (root, colour, text, ink = '#111') => {
    const el = document.createElement('div');
    el.className = 'flood';
    el.style.cssText = `background:${colour};color:${ink}`;
    el.innerHTML = fit(text);
    root.append(el);
    anim(el, [{ clipPath: 'inset(100% 0 0 0)' }, { clipPath: 'inset(0)' }], { duration: 260, easing: 'cubic-bezier(.2,.8,.2,1)' });
    anim(el.firstChild, [{ transform: 'scale(.3)' }, { transform: 'none' }], { duration: 520 });
    return el;
  };
  let open = null;

  function vote(root) {
    if (S.step === 3) {
      root.innerHTML = `<div class="askb" style="--q:#fff"><h2 class="f">All picked</h2><p>Tap one to change it. 5 of 6 done.</p></div>${STEPS.map((s, i) => { const x = songById(S.picks[s.kind]); return `<button class="sl rs" data-step="${i}" style="${k(i)};flex:1 1 150px"><span class="im">${art(x)}</span><span class="cl" style="display:block"><p>${s.title}</p><strong class="f">${esc(x.title)}</strong></span></button>`; }).join('')}<button class="go f" data-done style="font-size:44px;flex:0 0 96px">See the results</button>`;
      return;
    }
    const st = STEPS[S.step];
    root.innerHTML = `<div class="askb" style="--q:${['#ffd800', '#ff8fc4', '#17b890'][S.step]}"><h2 class="f">${st.title}</h2><p>${st.hint}.</p><div class="steps">${STEPS.map((s, i) => `<button data-step="${i}" aria-current="${i === S.step}">${S.picks[s.kind] ? 'Set: ' : ''}${['Favourite', 'Room pick', 'Number 1'][i]}</button>`).join('')}</div></div>
      ${songList().map((s, i) => `<button class="sl opt ${s.id === open ? 'open' : ''}" data-opt="${s.id}" style="${k(i + S.step)}"><span class="im">${art(s)}</span><span class="tx"><span class="n f">${s.n}</span><span><strong>${esc(s.title)}</strong><em>${esc(s.artist)}</em></span></span><span class="lk f">Lock it in</span></button>`).join('')}`;
    $$('.opt', root).forEach((o, i) => anim(o, [{ transform: 'translateX(100%)' }, { transform: 'none' }], { duration: 420, delay: i * 25, fill: 'backwards' }));
  }

  start({
    revealCaption: "TV at the reveal, the room's verdict",
    onCount(key) { const li = $(`.bars [data-k="${key}"]`); if (li) li.style.flexGrow = 1 + S.counts[key] * 0.18; },
    join(root) {
      root.style.setProperty('--mine', ME.colour);
      root.innerHTML = `<div class="sl face"><div></div><div class="c"><button class="sl a f" data-selfie></button><button class="sl b f" data-animal="${ME.avatar}">Use an animal</button></div></div>
        <div class="anim">${AVATARS.map((a) => `<button data-animal="${a}" aria-label="${a}">${a}</button>`).join('')}</div>
        <div class="nm"><label class="vh" for="name">Your name</label><input id="name" maxlength="16" autocomplete="off" value="${esc(ME.name)}"></div>
        ${[0, 4].map((at) => `<div class="cols">${COLOURS.slice(at, at + 4).map((c) => `<button class="sl" data-colour="${c}" style="background:${c}!important" aria-label="Colour ${c}"></button>`).join('')}</div>`).join('')}
        <button class="go" data-join>${fit('Join')}</button>`;
      const update = () => {
        root.style.setProperty('--mine', ME.colour);
        $('.face > div', root).innerHTML = pic(ME);
        $('[data-selfie]', root).textContent = ME.selfie ? 'Retake selfie' : 'Take a selfie';
        $('[data-selfie]', root).setAttribute('aria-pressed', ME.selfie);
        $('.face [data-animal]', root).setAttribute('aria-pressed', !ME.selfie);
        $$('.anim button', root).forEach((b) => b.setAttribute('aria-pressed', !ME.selfie && b.dataset.animal === ME.avatar));
        $$('.cols button', root).forEach((b) => b.setAttribute('aria-pressed', b.dataset.colour === ME.colour));
      };
      update();
      $('#name', root).addEventListener('input', (e) => { ME.name = e.target.value; });
      on(root, 'button', (b) => {
        const d = b.dataset;
        buzz(12);
        snd('thud');
        if ('join' in d) { refreshTv(); flood(root, ME.colour, "You're in"); return later(() => go('song'), REDUCED ? 250 : 750); }
        if (d.animal) { ME.avatar = d.animal; ME.selfie = false; }
        if ('selfie' in d) { ME.selfie = true; anim($('.face', root), [{ filter: 'brightness(4)' }, { filter: 'none' }], { duration: 350, easing: 'ease-out' }); }
        if (d.colour) ME.colour = d.colour;
        update();
        if (!d.colour) anim($('.face .pic', root), [{ transform: 'scale(1.35)' }, { transform: 'none' }], { duration: 500 });
      });
    },
    song(root) {
      const s = nowSong();
      const cell = (key) => { const r = REACTIONS.find((x) => x.k === key); return `<button class="sl rx" data-react="${key}" style="--k:${K[key]}"><em>${r.e}</em><b class="f">${r.name}</b><span class="lv f"></span></button>`; };
      root.innerHTML = `<div class="now"><div class="im f">${reveals(s.n, art(s))}</div><div class="tx"><p>1985, song ${s.n} of ${S.count}</p>${reveals('<h2 class="f">Listen</h2><p>Name in a moment</p>', `<h2 class="f">${esc(s.title)}</h2><p>${esc(s.artist)}</p>`)}</div></div>
        <div class="field"><div class="sl rw">${cell('fire')}${cell('love')}</div><div class="sl rw">${cell('laugh')}<span class="tip">Hold any slab to charge it</span></div><div class="sl rw">${cell('cringe')}${cell('nope')}</div></div>${hostButtons()}`;
      const field = $('.field', root);
      $$('.rx', root).forEach((b) => {
        const row = b.parentElement;
        let t0 = 0;
        let ch = 0;
        const level = () => (ch > 0.95 ? 3 : ch > 0.45 ? 2 : 1);
        const grow = () => {
          if (!t0 || !b.isConnected) return;
          ch = Math.min(1, (performance.now() - t0) / 1100);
          const lv = level();
          if (b.dataset.lv !== String(lv)) { b.dataset.lv = lv; buzz(lv * 12); if (lv > 1) snd('click'); $('.lv', b).textContent = ['', 'x1', 'x2', 'Full'][lv]; }
          b.style.setProperty('--ch', ch);
          b.style.flexGrow = 1.25 + ch * 3;
          row.style.flexGrow = 1.25 + ch * 3;
          requestAnimationFrame(grow);
        };
        const fire = () => {
          const lv = level();
          t0 = 0;
          field.classList.remove('held');
          b.classList.remove('held');
          b.removeAttribute('data-lv');
          b.style.setProperty('--ch', 0);
          b.style.flexGrow = row.style.flexGrow = 1;
          react(b.dataset.react, [1, 1, 1.7, 2.6][lv]);
          buzz([14, 30, 60][lv - 1]);
          snd(lv === 3 ? 'win' : 'pop');
          const box = b.getBoundingClientRect();
          const p = root.getBoundingClientRect();
          const el = document.createElement('span');
          el.className = 'shot';
          el.textContent = $('em', b).textContent;
          el.style.cssText = `left:${box.left - p.left + box.width / 2 - 45}px;top:${box.top - p.top + box.height / 2 - 45}px`;
          root.append(el);
          if (REDUCED) return el.remove();
          el.animate([{ transform: `scale(${0.7 + lv * 0.3})` }, { transform: `translateY(-${box.top - p.top + 260}px) scale(${lv * 0.75}) rotate(${rnd(-30, 30)}deg)` }], { duration: 480, easing: 'cubic-bezier(.5,0,.9,.6)' }).finished.finally(() => el.remove());
        };
        b.addEventListener('pointerdown', (e) => { b.setPointerCapture(e.pointerId); t0 = performance.now(); ch = 0; field.classList.add('held'); b.classList.add('held'); $('.tip', root)?.remove(); grow(); });
        b.addEventListener('pointerup', () => { if (t0) fire(); });
        b.addEventListener('pointercancel', () => { if (t0) fire(); });
        b.addEventListener('contextmenu', (e) => e.preventDefault());
        b.addEventListener('click', (e) => { if (e.detail === 0) { ch = 0; fire(); } });
      });
    },
    vote(root) {
      open = null;
      let busy = false;
      vote(root);
      on(root, 'button', (b) => {
        const d = b.dataset;
        if (busy) return;
        if (d.step) { S.step = +d.step; open = S.picks[STEPS[S.step].kind] ?? null; snd('flip'); vote(root); phone.scrollTop = 0; } else if ('done' in d) go('reveal');
        else if (d.opt && !b.classList.contains('open')) {
          open = +d.opt;
          buzz(12);
          snd('thud');
          $$('.opt', root).forEach((o) => o.classList.toggle('open', o === b));
          later(() => b.scrollIntoView({ block: 'nearest', behavior: REDUCED ? 'auto' : 'smooth' }), 200);
        } else if (d.opt) {
          busy = true;
          S.picks[STEPS[S.step].kind] = open;
          buzz([20, 30, 60]);
          snd('win');
          refreshTv();
          const st = getComputedStyle(b);
          const el = flood(root, st.getPropertyValue('--k'), 'Locked', st.getPropertyValue('--t'));
          el.style.position = 'absolute';
          el.style.top = `${phone.scrollTop}px`;
          el.style.height = `${phone.clientHeight}px`;
          later(() => { busy = false; open = null; const i = STEPS.findIndex((x) => !S.picks[x.kind]); S.step = i < 0 ? 3 : i; phone.scrollTop = 0; vote(root); }, REDUCED ? 300 : 620);
        }
      });
    },
    reveal(root) {
      const r = results();
      root.style.setProperty('--mine', ME.colour);
      const mini = `<div class="mini">${REACTIONS.map((x) => `<button data-react="${x.k}" style="--k:${K[x.k]}" aria-label="${x.name}">${x.e}</button>`).join('')}</div>`;
      root.innerHTML = `${r.cards.map((c, i) => `<button class="sl rs" data-card="${i}" style="--k:#fff"><span class="im">${art(c.song)}</span><span class="cl" style="display:block"><p>${c.label}</p><strong class="f">${esc(c.song.title)}</strong><span class="op">${fit(c.good ? c.short : i === 0 ? c.short : 'Nope')}<p>${esc(c.text)}</p></span>${i === 2 ? '<span class="pts f">See your points</span>' : ''}<span class="hint">Tap to open</span></span><span class="plus f">+${c.plus}</span></button>`).join('')}${mini}`;
      let at = -1;
      const paint = ['#ffd800', '#ff8fc4', '#17b890'];
      on(root, '[data-card]', (b) => {
        const i = +b.dataset.card;
        if (b.classList.contains('open')) return i === 2 ? points() : $(`[data-card="${i + 1}"]`, root)?.click();
        if (i !== at + 1) return;
        if (at >= 0) { const was = $(`[data-card="${at}"]`, root); was.classList.remove('open'); was.classList.add('done'); }
        at = i;
        const c = r.cards[i];
        b.style.cssText = c.good ? `--k:${paint[i]};--t:#111` : '--k:#111;--t:#fff';
        b.classList.add('open');
        buzz(c.good ? 80 : 20);
        snd(c.good ? 'win' : 'miss');
        anim($('.fit', b), [{ transform: 'scale(.2)' }, { transform: 'none' }], { duration: 650 });
        anim(root, [{ transform: 'translateY(8px)' }, { transform: 'none' }], { duration: 380 });
      });
      const points = () => {
        const cols = ['#ffd800', '#ff8fc4', '#17b890'];
        root.innerHTML = `<div class="ptot">${fit(`+${r.total}`)}</div>${r.scored.map((s, i) => `<div class="pb f" style="--n:${s.n * 0.1};--k:${cols[i]}"><span>${s.label}</span><span>+${s.n}</span></div>`).join('') || '<div class="pb f" style="--n:.3;--k:#fff">No points this time</div>'}${S.host ? '<button class="nexty f" data-next>Next year</button>' : ''}${mini}`;
        buzz([40, 60, 40]);
        snd('win');
        $$('.pb', root).reverse().forEach((el, i) => anim(el, [{ transform: 'translateY(-700px)' }, { transform: 'none' }], { duration: 420, delay: i * 130, easing: 'cubic-bezier(.5,0,.9,.7)', fill: 'backwards' }));
        anim($('.ptot .fit', root), [{ transform: 'scale(.1)' }, { transform: 'none' }], { duration: 800, delay: 420, fill: 'backwards' });
      };
      on(root, '[data-next]', () => go('song'));
      on(root, '[data-react]', (b) => { react(b.dataset.react); buzz(14); snd('pop'); anim(b, [{ fontSize: '54px' }, { fontSize: '28px' }], { duration: 420 }); });
    },
    tv: {
      song() {
        const s = nowSong();
        return `<div class="vid">${art(s)}</div><div class="tt">${reveals('<h3 class="f">Name in a moment</h3><p>Listen</p>', `<h3 class="f" style="font-size:${Math.min(82, 1950 / s.title.length)}px">${esc(s.title)}</h3><p>${esc(s.artist)}</p>`)}</div>
          <ul class="bars"><li class="y"><small>Song ${s.n}<br>of ${S.count}</small><span class="f">1985</span></li>${REACTIONS.map((r) => `<li data-k="${r.k}" style="--k:${K[r.k]};flex-grow:${1 + S.counts[r.k] * 0.18};${r.k === 'nope' ? 'color:#fff' : ''}">${r.e}<b class="f" data-count="${r.k}">${S.counts[r.k]}</b></li>`).join('')}</ul>`;
      },
      vote: () => `<div class="${S.count > 5 ? '' : 'few'}"><ul class="wall">${songList().map((s, i) => `<li style="${k(i + (i > 4 ? 2 : 0))}">${art(s)}<div class="cp"><b class="f">${s.n}</b><span>${esc(s.title)}</span></div></li>`).join('')}</ul></div>
        <div class="asktv f"><span>Pick on your phone</span><span>1985</span></div><ul class="crew">${PLAYERS.map((p, i) => `<li style="--c:${p.colour}">${pic(p)}<span>${esc(p.name)}<small>${i ? 'Done' : `${Object.keys(S.picks).length} of 3`}</small></span></li>`).join('')}</ul>`,
      reveal() {
        const r = results();
        const most = Math.max(...r.songs.map((s) => s.pickers.length));
        const list = [...r.songs].sort((a, b) => a.pickers.length - b.pickers.length);
        const all = S.count > 5 ? [...list.slice(-7)] : list;
        return `<div class="${S.count > 5 ? 'ten' : ''}"><ol class="cols2" style="right:0">${all.map((s, i) => `<li class="${r.favs.includes(s) ? 'win' : ''}" style="${k(i)};--h:${s.pickers.length ? 330 + 390 * (s.pickers.length - 1) / Math.max(1, most - 1) : 172}px">${s.pickers.length ? `<div class="im">${art(s)}</div>` : ''}<div class="fc">${s.pickers.map((p) => pic(p)).join('')}</div><div class="tx"><b class="f">${s.pickers.length || 'None'}</b>${esc(s.title)}</div></li>`).join('')}</ol><div class="ttl f" style="right:auto;left:28px;text-align:left">The room has voted<small>1985, votes for favourite${S.count > 5 ? ', top seven shown' : ''}</small></div></div>`;
      },
    },
  });
}
