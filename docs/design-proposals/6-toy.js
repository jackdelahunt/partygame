// The toy: a plastic gadget whose keys sink, swell, light up, latch and flip.
{
  document.documentElement.style.setProperty('--spring', SPRING);
  const K = { fire: '#ff5130', love: '#ff86c0', laugh: '#ffd21c', cringe: '#1fc79a', nope: '#3f63ff' };
  const SET = ['#ffd21c', '#ff86c0', '#3f63ff', '#1fc79a', '#ff5130'];
  const col = (i) => SET[i % 5];
  const pale = (c) => (c === '#3f63ff' ? 'light' : '');
  const odo = (n, size = 2) => `<span class="odo" role="img" aria-label="${n}">${String(n).padStart(size, '0').split('').map((d) => `<i style="--n:${d}"><span>${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((x) => `<b>${x}</b>`).join('')}</span></i>`).join('')}</span>`;
  const setOdo = (el, n) => { el.setAttribute('aria-label', n); String(n).padStart($$('i', el).length, '0').split('').forEach((d, i) => $$('i', el)[i].style.setProperty('--n', d)); };
  const sticker = (p) => pic(p, 'sticker');
  const grille = [[4, 3], [13, 8], [23, 12], [34, 14], [45, 14], [56, 12], [66, 8], [75, 3], [18, 1], [28, 5], [39.500, 6.500], [51, 5], [61, 1]].map(([x, y]) => `<circle cx="${x}" cy="${y + 2}" r="2.600"/>`).join('');
  const mug = `<div class="mug" aria-hidden="true"><div><u></u><u></u></div><svg viewBox="0 0 79 20">${grille}</svg></div>`;
  const top = () => `<div class="top3">${sticker(ME)}${mug}${odo(1985)}</div>`;
  const key = (cls, colour, attrs, inner) => `<button class="key ${pale(colour)} ${cls}" style="--k:${colour}" ${attrs}><span class="cap">${inner}</span></button>`;
  const minis = () => `<div class="minis">${REACTIONS.map((r) => key('', K[r.k], `data-mini="${r.k}" aria-label="${r.name}"`, `<span>${r.e}</span>`)).join('')}</div>`;

  const wear = (root, cls = '') => { root.className = `root body ${cls}`; root.style.setProperty('--mine', ME.colour); };
  const squint = () => { const m = $('.mug', phone); if (!m) return; m.classList.add('squint'); clearTimeout(squint.t); squint.t = setTimeout(() => m.classList.remove('squint'), 260); };
  /** Keys rattle up out of the well, one after another. */
  const rise = (root) => $$('.well .key .cap', root).forEach((c, i) => anim(c, [{ transform: 'translateY(26px)', filter: 'brightness(.35)' }, { transform: 'none', filter: 'none' }], { duration: 460, delay: 40 + i * 38, fill: 'backwards' }));
  /** Turn a cap over, swapping what is on it halfway. */
  function flip(cap, swap, delay = 0) {
    if (REDUCED) return swap();
    later(() => {
      cap.animate([{ transform: 'rotateX(0)' }, { transform: 'rotateX(90deg)' }], { duration: 130, easing: 'ease-in' }).finished.then(() => {
        swap();
        cap.animate([{ transform: 'rotateX(-90deg)' }, { transform: 'none' }], { duration: 480, easing: SPRING });
      }).catch(() => {});
    }, delay);
  }
  const wireMinis = (root) => on(root, '[data-mini]', (b) => { react(b.dataset.mini); buzz(14); snd('click'); squint(); });

  // ---- voting ----
  let popped = null;
  const window_ = (s) => `<span class="glass">${art(s)}</span>`;
  function askBar() {
    const st = STEPS[S.step];
    return `<div class="disp ask"><div class="lcd"><h2>${st ? st.title : 'All locked in'}</h2><p>${st ? st.hint : 'Press one to change it. 5 of 6 done'}</p></div>
      <div class="slots">${STEPS.map((s, i) => `<button data-step="${i}" class="${S.picks[s.kind] ? 'set' : ''}" aria-current="${i === S.step}" aria-label="${s.title}">${S.picks[s.kind] ? art(songById(S.picks[s.kind])) : i + 1}</button>`).join('')}</div></div>`;
  }
  function vote(root) {
    const many = S.count > 5;
    wear(root, many && S.step < 3 ? 'long' : '');
    popped = null;
    if (S.step === 3) {
      root.innerHTML = `${top()}${askBar()}<div class="well sum">${STEPS.map((s, i) => { const x = songById(S.picks[s.kind]); return key('opt latched', col(i + (i > 1 ? 1 : 0)), `data-step="${i}"`, `${window_(x)}<span class="tx"><small>${s.title}</small><strong>${esc(x.title)}</strong></span>`); }).join('')}${key('big', '#ffd21c', 'data-done', '<span>See results</span>')}</div>`;
      return;
    }
    root.innerHTML = `${top()}${askBar()}<div class="well ${many ? 'ten' : ''}">${songList().map((s, i) => key(`opt ${S.picks[STEPS[S.step].kind] === s.id ? 'latched' : ''}`, col(i + S.step), `data-opt="${s.id}"`, `${window_(s)}<span class="n">${s.n}</span><span class="tx"><strong>${esc(s.title)}</strong><em class="art-name">${esc(s.artist)}</em><em class="press">Press to lock it in</em></span>`)).join('')}</div>`;
    rise(root);
  }

  // ---- results ----
  const FACE = ['#ffd21c', '#ff86c0', '#1fc79a'];

  start({
    revealCaption: "TV at the reveal, the room's verdict",
    onCount(k) {
      const c = $(`.tv [data-tk="${k}"]`);
      if (!c) return;
      anim($('.cap', c), [{ transform: 'translateY(15px)', filter: 'brightness(1.35)' }, { transform: 'none', filter: 'none' }], { duration: 480 });
    },
    onNamed() { if (S.screen === 'song') { snd('click'); anim($('.disp .glass', phone), [{ filter: 'brightness(4)' }, { filter: 'none' }], { duration: 380, easing: 'ease-out' }); } },

    join(root) {
      wear(root, 'join');
      root.innerHTML = `<div class="shell">${mug}<div class="badge"></div><label class="dymo"><span class="vh">Your name</span><input id="name" maxlength="14" autocomplete="off" value="${esc(ME.name)}"></label></div>
        <div class="well"><div class="rowk">${key('', '#ffd21c', 'data-selfie', '<span></span>')}</div></div>
        <div class="sheet" role="group" aria-label="Or pick an emoji sticker">${AVATARS.map((a) => `<button data-animal="${a}" aria-label="${a}">${a}</button>`).join('')}</div>
        <div class="well"><div class="rowk chips">${COLOURS.map((c) => key('', c, `data-colour="${c}" aria-label="Plastic colour ${c}"`, '')).join('')}</div>${key('big', '#1fc79a', 'data-join', '<span>Join</span>')}</div>`;
      const update = () => {
        root.style.setProperty('--mine', ME.colour);
        $('.badge', root).innerHTML = sticker(ME);
        $('[data-selfie] span span', root).textContent = ME.selfie ? 'Retake selfie' : 'Take a selfie';
        $$('.sheet button', root).forEach((b) => b.setAttribute('aria-pressed', !ME.selfie && b.dataset.animal === ME.avatar));
        $$('[data-colour]', root).forEach((b) => { b.classList.toggle('latched', b.dataset.colour === ME.colour); b.setAttribute('aria-pressed', b.dataset.colour === ME.colour); });
      };
      update();
      const slap = () => { snd('thud'); anim($('.badge .sticker', root), [{ transform: 'scale(1.7) rotate(14deg)', opacity: 0 }, { transform: 'scale(.94) rotate(-6deg)', opacity: 1, offset: 0.5 }, { transform: 'rotate(-5deg)' }], { duration: 360, easing: 'ease-in' }); };
      $('#name', root).addEventListener('input', (e) => { ME.name = e.target.value; });
      on(root, 'button', (b) => {
        const d = b.dataset;
        buzz(14);
        if ('join' in d) {
          if (b.classList.contains('latched')) return;
          b.classList.add('latched');
          snd('win');
          refreshTv();
          $$('.key', root).forEach((k, i) => anim($('.cap', k), [{ filter: 'none' }, { filter: 'brightness(1.7)' }, { filter: 'none' }], { duration: 260, delay: i * 38, easing: 'ease' }));
          return later(() => go('song'), REDUCED ? 100 : 720);
        }
        if (d.animal) { ME.avatar = d.animal; ME.selfie = false; } else if ('selfie' in d) ME.selfie = true;
        else { ME.colour = d.colour; snd('click'); return update(); }
        update();
        slap();
      });
    },

    song(root) {
      wear(root);
      const s = nowSong();
      const pad = (k) => { const r = REACTIONS.find((x) => x.k === k); return key('rx hold', K[k], `data-react="${k}"`, `<em>${r.e}</em><b>${r.name}</b>${k === 'laugh' && !S.held ? '<span class="tip">Hold any key to charge it up</span>' : ''}`); };
      root.innerHTML = `${top()}<div class="disp"><div class="glass">${reveals(`<span class="q">${s.n}</span>`, art(s))}</div><div class="lcd"><p>Song ${s.n} of ${S.count}</p>${reveals('<h2>Listen</h2><p>Name in a moment</p>', `<h2>${esc(s.title)}</h2><p>${esc(s.artist)}</p>`)}</div></div>
        <div class="bulbs" role="img" aria-label="Time left in the clip"></div>
        <div class="well pads"><div class="rw">${pad('fire')}${pad('love')}</div><div class="rw">${pad('laugh')}</div><div class="rw">${pad('cringe')}${pad('nope')}</div></div>${hostButtons()}`;
      rise(root);
      $$('.rx', root).forEach((b) => {
        const row = b.parentElement;
        let t0 = 0;
        let ch = 0;
        let lv = 1;
        const grow = () => {
          if (!t0 || !b.isConnected) return;
          ch = Math.min(1, (performance.now() - t0) / 1000);
          const now = ch === 1 ? 3 : ch > 0.45 ? 2 : 1;
          if (now !== lv) { lv = now; buzz(lv * 12); snd('click'); }
          b.classList.toggle('full', lv === 3 && !REDUCED);
          b.style.setProperty('--ch', ch * 0.9);
          b.style.flexGrow = 1.12 + ch * 1.1;
          row.style.flexGrow = 1.08 + ch * 0.9;
          requestAnimationFrame(grow);
        };
        const fire = () => {
          t0 = 0;
          b.classList.remove('down', 'full');
          root.classList.remove('holding');
          b.style.setProperty('--ch', 0);
          b.style.flexGrow = row.style.flexGrow = '';
          react(b.dataset.react, [1, 1, 1.7, 2.6][lv]);
          buzz([14, 30, 60][lv - 1]);
          snd(lv === 3 ? 'win' : 'click');
          squint();
          if (REDUCED) return;
          const box = b.getBoundingClientRect();
          const p = root.getBoundingClientRect();
          const el = document.createElement('span');
          el.className = 'shot';
          el.textContent = $('em', b).textContent;
          el.style.cssText = `left:${box.left - p.left + box.width / 2 - 45}px;top:${box.top - p.top + box.height / 2 - 55}px`;
          root.append(el);
          el.animate([{ transform: `scale(${0.8 + lv * 0.25})` }, { transform: `translateY(-${box.top - p.top + 240}px) scale(${lv * 0.8}) rotate(${rnd(-30, 30)}deg)` }], { duration: 460, easing: 'cubic-bezier(.5,0,.9,.6)' }).finished.finally(() => el.remove());
        };
        b.addEventListener('pointerdown', (e) => { b.setPointerCapture(e.pointerId); t0 = performance.now(); ch = 0; lv = 1; b.classList.add('down'); root.classList.add('holding'); buzz(8); snd('thud'); grow(); });
        b.addEventListener('pointerup', () => { if (!t0) return; if (lv > 1) { S.held = true; $('.tip', root)?.remove(); } fire(); });
        b.addEventListener('pointercancel', () => { if (t0) { lv = 1; fire(); } });
        b.addEventListener('contextmenu', (e) => e.preventDefault());
        b.addEventListener('click', (e) => { if (e.detail === 0) { lv = 1; fire(); } });
      });
    },

    vote(root) {
      let busy = false;
      vote(root);
      on(root, 'button', (b) => {
        const d = b.dataset;
        if (busy) return;
        if (d.step) { S.step = +d.step; snd('click'); buzz(10); vote(root); phone.scrollTop = 0; return; }
        if ('done' in d) { snd('thud'); return go('reveal'); }
        if (!d.opt) return;
        if (popped !== b) {
          $$('.opt', root).forEach((o) => { o.classList.toggle('up', o === b); o.classList.remove('latched'); });
          popped = b;
          buzz(12);
          snd('pop');
          return;
        }
        busy = true;
        b.classList.remove('up');
        b.classList.add('latched');
        S.picks[STEPS[S.step].kind] = +d.opt;
        buzz([30, 30, 60]);
        snd('thud');
        squint();
        refreshTv();
        anim(root, [{ transform: 'translateY(5px)' }, { transform: 'none' }], { duration: 320 });
        const bar = document.createElement('div');
        bar.innerHTML = askBar();
        $('.ask .slots', root).replaceWith($('.slots', bar));
        anim($(`.slots button:nth-child(${S.step + 1})`, root), [{ transform: 'scale(1.5) translateY(14px)' }, { transform: 'none' }], { duration: 500 });
        $$('.opt', root).forEach((o, i) => { if (o !== b) anim($('.cap', o), [{ filter: 'none', transform: 'none' }, { filter: 'brightness(.3)', transform: 'translateY(12px)' }], { duration: 240, delay: 260 + i * 30, easing: 'ease-in', fill: 'forwards' }); });
        later(() => {
          busy = false;
          const i = STEPS.findIndex((x) => !S.picks[x.kind]);
          S.step = i < 0 ? 3 : i;
          phone.scrollTop = 0;
          vote(root);
        }, REDUCED ? 250 : 720);
      });
    },

    reveal(root) {
      wear(root, 'tall');
      const r = results();
      const opened = new Set();
      let sum = 0;
      root.innerHTML = `${top()}<div class="disp ask count"><div class="lcd"><h2>Your year</h2><p>Flip the keys over</p></div>${odo(0)}</div>
        <div class="well">${r.cards.map((c, i) => key('res', '#f4ede2', `data-res="${i}"`, `<span class="front"><b>?</b><span>${['Your favourite', 'Your room prediction', 'Your number one'][i]}</span></span>`)).join('')}</div>
        <div class="nx"></div>${minis()}`;
      rise(root);
      wireMinis(root);
      on(root, '[data-next]', () => { snd('thud'); go('song'); });
      on(root, '[data-res]', (b) => {
        const i = +b.dataset.res;
        if (opened.has(i)) return;
        opened.add(i);
        const c = r.cards[i];
        buzz(10);
        snd('flip');
        flip($('.cap', b), () => {
          b.style.setProperty('--k', c.good ? FACE[i] : '#5a4e48');
          b.classList.toggle('light', !c.good);
          $('.cap', b).innerHTML = `${window_(c.song)}<span class="tx"><small>${c.label}</small><strong>${esc(c.song.title)}</strong><p>${esc(c.text)}</p></span><span class="pl">+${c.plus}</span>`;
          if (c.good && !REDUCED) b.animate([{ filter: 'brightness(1.9)' }, { filter: 'none' }], { duration: 600 });
          snd(c.good ? 'win' : 'miss');
          buzz(c.good ? 80 : 20);
          sum += c.plus;
          setOdo($('.count .odo', root), sum);
          if (opened.size < 3) return;
          $('.count .lcd', root).innerHTML = `<h2>${r.total ? 'Points this year' : 'No points this time'}</h2><p>${r.scored.map((s) => s.label).join(', ')}</p>`;
          squint();
          anim($('.count .odo', root), [{ transform: 'scale(1.35) rotate(-4deg)' }, { transform: 'none' }], { duration: 700 });
          if (S.host) { $('.nx', root).innerHTML = key('big', '#ffd21c', 'data-next', '<span>Next year</span>'); }
        });
      });
    },

    tv: {
      song() {
        const s = nowSong();
        return `<div class="body tvsong"><div class="l"><div class="glass">${art(s)}</div><div class="bulbs"></div><div class="lcd">${reveals('<h3>Name in a moment</h3><p>Listen</p>', `<h3 style="font-size:${Math.min(50, 1420 / s.title.length)}px">${esc(s.title)}</h3><p>${esc(s.artist)}</p>`)}</div></div>
          <div class="r"><div class="yr"><span>Song ${s.n}<br>of ${S.count}</span>${odo(1985)}</div><div class="well">${REACTIONS.map((x) => `<div class="key tk ${pale(K[x.k])}" data-tk="${x.k}" style="--k:${K[x.k]}"><span class="cap"><span>${x.e}</span><b data-count="${x.k}">${S.counts[x.k]}</b></span></div>`).join('')}</div></div></div>`;
      },
      vote: () => `<div class="body"><div class="hd"><h3>Lock in your picks</h3>${odo(1985)}</div><div class="well wall ${S.count > 5 ? '' : 'few'}">${songList().map((s, i) => `<div class="key ${pale(col(i + (i > 4 ? 2 : 0)))}" style="--k:${col(i + (i > 4 ? 2 : 0))}"><span class="cap">${window_(s)}<span class="tl"><b>${s.n}</b><span>${esc(s.title)}</span></span></span></div>`).join('')}</div>
        <ul class="crew">${PLAYERS.map((p, i) => { const n = Object.keys(S.picks).length; return `<li class="${i || n === 3 ? 'ok' : ''}">${sticker(p)}<span>${esc(p.name)}<small>${i || n === 3 ? 'Done' : `${n} of 3`}</small></span></li>`; }).join('')}</ul></div>`,
      reveal() {
        const r = results();
        const most = Math.max(...r.songs.map((s) => s.pickers.length));
        const many = S.count > 5;
        const list = [...r.songs].sort((a, b) => a.pickers.length - b.pickers.length).slice(many ? -7 : 0);
        return `<div class="body"><div class="hd"><h3>The room has voted</h3>${odo(1985)}</div><div class="well cols ${many ? 'many' : ''}">${list.map((s, i) => { const n = s.pickers.length; return `<div class="key ${pale(col(i))} ${r.favs.includes(s) ? 'win' : ''}" style="--k:${col(i)};--h:${n ? 300 + 225 * (n - 1) / Math.max(1, most - 1) : 170}px"><span class="cap">${n ? window_(s) : ''}<span class="fc">${s.pickers.map(sticker).join('')}</span><span class="tt">${esc(s.title)}</span><span class="vt">${n ? `${n} ${n === 1 ? 'vote' : 'votes'}` : 'No votes'}</span></span></div>`; }).join('')}</div></div>`;
      },
    },
  });
}
