// Gig night: tickets to tear, posters to stamp, cards to scratch.
{
  document.documentElement.style.setProperty('--spring', SPRING);
  const INK = { fire: '#d6152b', love: '#d6152b', laugh: '#1b39c9', cringe: '#0a7a4b', nope: '#1b39c9' };
  const PAPER = ['#fff04a', '#ffffff', '#a9e4ff', '#ffb27a', '#ffffff'];
  const rx = (k) => REACTIONS.find((r) => r.k === k);
  const mark = (k) => `<span class="mark" style="--i:${INK[k]}"><em>${rx(k).e}</em><b>${rx(k).name}</b></span>`;
  const stamps = () => `<div class="stamps">${REACTIONS.map((r) => `<button data-react="${r.k}" style="--i:${INK[r.k]}" aria-label="${r.name}"><span class="kn"></span><span class="bs">${r.e}</span></button>`).join('')}</div>`;
  /** A type size that fits a line of wood type into a width. */
  const size = (text, width, most) => Math.min(most, Math.floor(width / (text.length * 0.69)));
  let last = 'fire';

  function stampAt(root, k, x, y) {
    last = k;
    react(k);
    const poster = $('.poster', root);
    const holder = document.createElement('div');
    holder.innerHTML = mark(k);
    const m = holder.firstChild;
    m.style.left = `${x}px`;
    m.style.top = `${y}px`;
    const turn = `rotate(${rnd(-28, 28)}deg)`;
    m.style.transform = turn;
    poster.append(m);
    const all = $$('.mark', poster);
    if (all.length > 34) all[0].remove();
    anim(m, [{ transform: `${turn} scale(2.6)`, opacity: 0 }, { transform: `${turn} scale(.92)`, opacity: 1, offset: 0.55 }, { transform: turn }], { duration: 210, easing: 'ease-in' });
    setTimeout(() => {
      buzz(22);
      snd('thud');
      anim(poster, [{ transform: 'translateY(6px) scale(.985)' }, { transform: 'none' }], { duration: 320 });
    }, REDUCED ? 0 : 110);
  }
  const drawPocket = () => `<div class="pocket">${STEPS.map((s, i) => { const x = S.picks[s.kind] && songById(S.picks[s.kind]); return `<button class="${x ? 'full' : ''}" data-step="${i}" aria-current="${i === S.step}" aria-label="${s.title}${x ? `, ${esc(x.title)}` : ''}">${x ? art(x) : ''}<span>${['Favourite', 'Room pick', 'Number 1'][i]}</span></button>`; }).join('')}</div>`;

  function vote(root) {
    root.classList.toggle('ten', S.count > 5);
    if (S.step === 3) {
      root.innerHTML = `<div class="ask"><h2 class="w">All picked</h2><p>Tap one to change it. 5 of 6 done.</p></div><div class="sum">${STEPS.map((s, i) => { const x = songById(S.picks[s.kind]); return `<button data-step="${i}"><span class="im">${art(x)}</span><span><span>${s.title}</span><strong>${esc(x.title)}</strong></span></button>`; }).join('')}</div><button class="pbtn big w" data-done>See the results</button>`;
      return;
    }
    const st = STEPS[S.step];
    root.innerHTML = `<div class="ask">${drawPocket()}<h2 class="w">${st.title}</h2><p>${st.hint}. Tear one off.</p></div>
      <ul class="strip">${songList().map((s, i) => `<li><button class="tix" data-tear="${s.id}" style="--p:${PAPER[(i + S.step) % 5]}"><span class="l"><span class="im">${art(s)}</span><span class="n w">${s.n}</span><span class="t"><strong>${esc(s.title)}</strong><em>${esc(s.artist)}</em></span></span><span class="r">Tear</span></button></li>`).join('')}</ul>`;
    // Dragging a stub sideways lifts it. Past 50px it rips.
    $$('.tix', root).forEach((b) => {
      let x0 = null;
      const r = $('.r', b);
      b.addEventListener('pointerdown', (e) => { x0 = e.clientX; });
      b.addEventListener('pointermove', (e) => {
        if (x0 === null) return;
        const dx = Math.max(0, e.clientX - x0);
        r.style.transform = `translateX(${dx * 0.3}px) rotate(${dx * 0.35}deg)`;
        if (dx > 50) { x0 = null; tear(root, b); }
      });
      for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(ev, () => { if (x0 !== null) { x0 = null; r.style.transform = ''; } });
    });
  }
  let tearing = false;
  function tear(root, b) {
    if (tearing) return;
    tearing = true;
    const id = +b.dataset.tear;
    S.picks[STEPS[S.step].kind] = id;
    buzz([15, 25, 30]);
    snd('tear');
    refreshTv();
    const r = $('.r', b);
    const from = r.getBoundingClientRect();
    const to = $(`.pocket button:nth-child(${S.step + 1})`, root).getBoundingClientRect();
    r.style.transform = '';
    r.style.zIndex = 9;
    b.parentElement.style.zIndex = 9;
    anim(r, [{ transform: 'none' }, { transform: 'translateX(14px) rotate(24deg)', offset: 0.35 }, { transform: `translate(${to.left - from.left + 30}px,${to.top - from.top}px) rotate(-330deg) scale(.5)` }], { duration: 560, easing: 'ease-in-out', fill: 'forwards' });
    anim($('.l', b), [{ transform: 'none' }, { transform: 'translateX(-10px) rotate(-1.5deg)', offset: 0.4 }, { transform: 'none' }], { duration: 420 });
    later(() => {
      tearing = false;
      const i = STEPS.findIndex((x) => !S.picks[x.kind]);
      const was = S.step;
      S.step = i < 0 ? 3 : i;
      vote(root);
      phone.scrollTop = 0;
      anim($(`.pocket button:nth-child(${was + 1})`, root), [{ transform: 'scale(1.3)' }, { transform: 'none' }]);
      anim($('.strip', root), [{ transform: 'translateX(60px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 380 });
    }, REDUCED ? 80 : 570);
  }

  function foil(canvas, done) {
    const w = (canvas.width = canvas.clientWidth * 2);
    const h = (canvas.height = canvas.clientHeight * 2);
    const g = canvas.getContext('2d', { willReadFrequently: true });
    const grad = g.createLinearGradient(0, 0, w, h);
    [[0, '#aeb3bd'], [0.35, '#e9ecf0'], [0.55, '#b9bec8'], [0.8, '#dfe3e8'], [1, '#a4a9b4']].forEach(([o, c]) => grad.addColorStop(o, c));
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#2b2630';
    g.font = '700 34px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('Scratch here', w / 2, h / 2);
    g.globalCompositeOperation = 'destination-out';
    g.lineWidth = 46;
    g.lineCap = 'round';
    let p = null;
    let moved = 0;
    let over = false;
    const line = (a, b) => { g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); };
    const check = () => {
      const d = g.getImageData(0, 0, w, h).data;
      let clear = 0;
      let all = 0;
      for (let i = 3; i < d.length; i += 4 * 97) { all++; if (d[i] < 40) clear++; }
      if (clear / all > 0.5) finish();
    };
    const finish = () => { if (over) return; over = true; canvas.style.opacity = 0; canvas.style.pointerEvents = 'none'; canvas.tabIndex = -1; done(); };
    const pos = (e) => { const b = canvas.getBoundingClientRect(); return [(e.clientX - b.left) / b.width * w, (e.clientY - b.top) / b.height * h]; };
    /** A tap scratches the card for you. */
    const auto = () => {
      if (REDUCED) return finish();
      const pts = Array.from({ length: 12 }, (_, i) => [i / 11 * w, i % 2 ? h * 0.9 : h * 0.1]);
      let i = 0;
      const go1 = () => { if (over || !canvas.isConnected) return; if (++i >= pts.length) return finish(); line(pts[i - 1], pts[i]); buzz(6); snd('flip'); setTimeout(go1, 32); };
      go1();
    };
    canvas.addEventListener('pointerdown', (e) => { p = pos(e); moved = 0; canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener('pointermove', (e) => { if (!p || over) return; const n = pos(e); moved += Math.hypot(n[0] - p[0], n[1] - p[1]); line(p, n); p = n; if (Math.random() < 0.3) { buzz(4); snd('flip'); } });
    canvas.addEventListener('pointerup', () => { if (!p) return; p = null; if (moved < 20) auto(); else check(); });
    canvas.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); auto(); } });
  }

  start({
    float: mark,
    revealCaption: 'TV at the reveal, the real chart',
    join(root) {
      const draw = () => {
        const x = $('.animals', root)?.scrollLeft ?? 0;
        root.innerHTML = `<div class="ticket"><div class="main"><h2 class="w">Admit one</h2><div class="tk">${pic(ME)}<div><label for="name">Your name</label><input id="name" maxlength="16" autocomplete="off" value="${esc(ME.name)}"><p>1970 to 2025<br>5 songs a year</p></div></div></div><button class="stub w" data-join><span>Tear to join</span><span class="bars"></span></button></div>
          <div class="two"><button data-selfie aria-pressed="${ME.selfie}">${ME.selfie ? 'Retake selfie' : 'Take a selfie'}</button><button data-animal="${ME.avatar}" aria-pressed="${!ME.selfie}">Use an animal</button></div>
          <div class="animals">${AVATARS.map((a) => `<button data-animal="${a}" aria-pressed="${!ME.selfie && a === ME.avatar}" aria-label="${a}">${a}</button>`).join('')}</div>
          <div class="inks">${COLOURS.map((c) => `<button data-colour="${c}" style="--k:${c}" aria-pressed="${c === ME.colour}" aria-label="Ink colour ${c}"></button>`).join('')}</div>`;
        $('.animals', root).scrollLeft = x;
        $('#name', root).addEventListener('input', (e) => { ME.name = e.target.value; });
        const stub = $('.stub', root);
        let y0 = null;
        stub.addEventListener('pointerdown', (e) => { y0 = [e.clientX, e.clientY]; });
        stub.addEventListener('pointermove', (e) => { if (!y0) return; const d = Math.hypot(e.clientX - y0[0], e.clientY - y0[1]); stub.style.transform = `rotate(${Math.min(14, d * 0.12)}deg)`; if (d > 90) { y0 = null; rip(); } });
        for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) stub.addEventListener(ev, () => { if (y0) { y0 = null; stub.style.transform = ''; } });
      };
      let gone = false;
      const rip = () => {
        if (gone) return;
        gone = true;
        buzz([20, 20, 40]);
        snd('tear');
        refreshTv();
        const stub = $('.stub', root);
        stub.parentElement.style.zIndex = 5;
        anim(stub, [{ transform: 'rotate(0)' }, { transform: 'rotate(13deg)', offset: 0.35 }, { transform: 'translate(60px, 620px) rotate(70deg)' }], { duration: 620, easing: 'ease-in', fill: 'forwards' });
        anim($('.main', root), [{ transform: 'none' }, { transform: 'translateY(-8px) rotate(-1.5deg)' }], { duration: 420, fill: 'forwards' });
        later(() => go('song'), REDUCED ? 0 : 640);
      };
      draw();
      on(root, 'button', (b) => {
        const d = b.dataset;
        if ('join' in d) return rip();
        buzz(10);
        snd('click');
        if (d.animal) { ME.avatar = d.animal; ME.selfie = false; }
        if ('selfie' in d) ME.selfie = true;
        if (d.colour) ME.colour = d.colour;
        draw();
        anim($('.tk .pic', root), [{ transform: 'scale(1.12) rotate(3deg)' }, { transform: 'none' }], { duration: 380 });
      });
    },
    song(root) {
      const s = nowSong();
      root.innerHTML = `<div class="poster"><div class="up"><span>1985</span><span>Song ${s.n} of ${S.count}</span></div><div class="im">${reveals('<span class="q w">?</span>', art(s))}</div><div class="tape"></div>
        ${reveals('<h2 class="w" style="font-size:44px">Listen</h2><p>Name in a moment</p>', `<h2 class="w" style="font-size:${Math.max(28, size(s.title, 640, 46))}px">${esc(s.title)}</h2><p>${esc(s.artist)}</p>`)}</div>${stamps()}${hostButtons()}`;
      const poster = $('.poster', root);
      on(root, '[data-react]', (b) => stampAt(root, b.dataset.react, rnd(50, poster.clientWidth - 50), rnd(80, poster.clientHeight - 60)));
      poster.addEventListener('click', (e) => { const r = poster.getBoundingClientRect(); stampAt(root, last, e.clientX - r.left, e.clientY - r.top); });
    },
    vote(root) {
      tearing = false;
      vote(root);
      on(root, 'button', (b) => {
        if (b.dataset.tear) tear(root, b);
        else if (b.dataset.step) { S.step = +b.dataset.step; snd('flip'); vote(root); phone.scrollTop = 0; } else if ('done' in b.dataset) go('reveal');
      });
    },
    reveal(root) {
      const r = results();
      let open = 0;
      root.innerHTML = `${r.cards.map((c) => `<div class="sc"><div class="im">${art(c.song)}</div><div class="bd"><p>${c.label}</p><strong>${esc(c.song.title)}</strong><div class="win"><div class="res"><b class="w">+${c.plus}</b><span>${esc(c.text)}</span></div><canvas tabindex="0" role="button" aria-label="Scratch to see: ${c.label}"></canvas></div></div></div>`).join('')}
        <div class="tally wait">Scratch all three for your points</div>${stamps()}${S.host ? '<button class="pbtn" data-next>Next year</button>' : ''}`;
      $$('canvas', root).forEach((c, i) => foil(c, () => {
        const card = r.cards[i];
        snd(card.good ? 'win' : 'miss');
        buzz(card.good ? 80 : 20);
        anim($$('.res b', root)[i], [{ transform: 'scale(2.4) rotate(-20deg)' }, { transform: 'none' }], { duration: 500 });
        if (++open < 3) return;
        later(() => {
          const t = $('.tally', root);
          t.className = 'tally';
          t.innerHTML = `<span class="tot w">+${r.total}</span><ul>${r.scored.map((s) => `<li>${s.label} +${s.n}</li>`).join('') || '<li>No points this time</li>'}</ul>`;
          t.scrollIntoView({ block: 'nearest', behavior: REDUCED ? 'auto' : 'smooth' });
          anim($('.tot', t), [{ transform: 'scale(4)', opacity: 0 }, { transform: 'scale(.9)', opacity: 1, offset: 0.6 }, { transform: 'none' }], { duration: 340, easing: 'ease-in' });
          setTimeout(() => { snd('thud'); buzz([40, 60, 40]); anim(root, [{ transform: 'translateY(9px)' }, { transform: 'none' }], { duration: 420 }); }, 210);
        }, 450);
      }));
      on(root, '[data-next]', () => go('song'));
      on(root, '[data-react]', (b) => { react(b.dataset.react); buzz(14); snd('thud'); });
    },
    tv: {
      song() {
        const s = nowSong();
        return `<div class="big"><div class="im">${art(s)}</div><div class="tape"></div>${reveals('<h3 class="w" style="font-size:62px">Name in a moment</h3><p>Listen</p>', `<h3 class="w" style="font-size:${size(s.title, 850, 64)}px">${esc(s.title)}</h3><p>${esc(s.artist)}</p>`)}</div>
          <div class="sd"><div><p class="yr w">1985</p><p class="so">Song ${s.n} of ${S.count}</p></div><ul>${REACTIONS.map((r) => `<li style="--i:${INK[r.k]}">${r.e}<b class="w" data-count="${r.k}">${S.counts[r.k]}</b></li>`).join('')}</ul></div>`;
      },
      vote: () => `<div class="${S.count > 5 ? '' : 'few'}"><h3 class="w">Tear off your picks</h3><ul class="wall">${songList().map((s) => `<li><div class="im">${art(s)}</div><b class="w">${s.n}</b><span>${esc(s.title)}</span></li>`).join('')}</ul></div>
        <ul class="crew">${PLAYERS.map((p, i) => `<li>${pic(p)}<span>${esc(p.name)}<small>${i ? 'Done' : `${Object.keys(S.picks).length} of 3`}</small></span></li>`).join('')}</ul>`,
      reveal() {
        const r = results();
        const [one, ...rest] = r.byRank;
        const many = S.count > 5;
        return `<div class="hdr"><span>1985</span><span>The real chart</span><span>Number one</span></div><h3 class="w" style="font-size:${size(one.title, 1190, 112)}px">${esc(one.title)}</h3><p class="by">${esc(one.artist)}</p>
          <div class="called"><span>${one.guessers.length ? 'Called by' : 'Nobody called it'}</span>${one.guessers.map((p) => pic(p)).join('')}</div>
          <ol class="bill">${rest.map((s, i) => { const f = many ? 27 : size(s.title, 700, 50 - i * 5); return `<li class="w" style="--h:${many ? 52 : 92 - i * 8}px;font-size:${f}px"><span class="r">${s.rank}</span><span class="im">${art(s)}</span><span>${esc(s.title)}${many ? '' : `<small>${esc(s.artist)}</small>`}</span></li>`; }).join('')}</ol>`;
      },
    },
  });
}
