// Crate digger: a record deck while songs play, a crate of sleeves to vote from.
{
  document.documentElement.style.setProperty('--spring', SPRING);
  const SPINES = ['#ffd23f', '#ff9ab8', '#8fd8e8', '#ff9d5c', '#c8e06a', '#f4f0e6', '#d9b8ff', '#ffb199', '#9fe3c4', '#ffe58a'];
  const stick = (e) => `<span class="stick">${e}</span>`;
  const vinyl = (label, cls = '') => `<div class="vinyl ${cls}"><div class="lab">${label}</div><div class="hole"></div></div>`;
  const peel = () => `<div class="peel">${REACTIONS.map((r) => `<button data-react="${r.k}" aria-label="${r.name}">${stick(r.e)}</button>`).join('')}</div>`;
  let front = 0;

  /** Dealing with the crate: place every sleeve by how far it is from the front one. */
  function place(root) {
    const lps = $$('.lp', root);
    const box = $('.crate', root).clientHeight - 34 - lps[0].offsetHeight - 6;
    const step = Math.min(46, (box - (lps.length > 6 ? 16 : 0)) / Math.min(lps.length - 1, 5));
    $('.crate', root).style.setProperty('--st', `${step}px`);
    const lift = (d) => Math.min(d, 5) * step + Math.max(0, d - 5) * 4;
    lps.forEach((el, i) => {
      const d = (i - front + lps.length) % lps.length; // sleeves you flick past go to the back
      el.classList.toggle('front', !d);
      el.style.zIndex = 40 - d;
      el.style.transform = `translateY(${-lift(d) - d * 0.018 * lps[0].offsetHeight}px) scale(${1 - d * 0.018})`;
    });
    $$('.tabs button', root).forEach((b, i) => b.setAttribute('aria-pressed', i === front));
  }
  function flickTo(root, i) {
    const to = (i + S.count) % S.count;
    if (to === front) return;
    const old = $$('.lp', root)[front];
    const forward = to === (front + 1) % S.count;
    front = to;
    buzz(12);
    snd('flip');
    place(root);
    if (!forward || REDUCED) return;
    // The front sleeve tips towards you, then turns up at the back.
    const z = old.style.zIndex;
    old.style.zIndex = 50;
    anim(old, [{ transform: 'none', opacity: 1 }, { transform: 'translateY(70px) rotateX(-70deg)', opacity: 0 }], { duration: 200, easing: 'ease-in' });
    setTimeout(() => { old.style.zIndex = z; }, 200);
  }

  function vote(root) {
    root.classList.toggle('ten', S.count > 5);
    const slots = STEPS.map((s, i) => `<button class="slot ${S.picks[s.kind] ? 'full' : ''}" data-step="${i}" aria-current="${i === S.step}" aria-label="${s.title}">${S.picks[s.kind] ? art(songById(S.picks[s.kind])) : i + 1}</button>`).join('');
    if (S.step === 3) {
      root.innerHTML = `<div class="slots"><div><h2>All picked</h2><p>Tap one to change it. 5 of 6 done.</p></div></div>
        <div class="fan">${STEPS.map((s, i) => { const x = songById(S.picks[s.kind]); return `<button data-step="${i}"><span class="im">${art(x)}</span><span><p>${s.title}</p><strong>${esc(x.title)}</strong></span></button>`; }).join('')}</div><button class="btn" data-done>See the results</button>`;
      return;
    }
    const st = STEPS[S.step];
    root.innerHTML = `<div class="slots"><div><p>1985, pick ${S.step + 1} of 3</p><h2>${st.title}</h2></div>${slots}</div>
      <div class="crate">${songList().map((s, i) => `<button class="lp" data-lp="${i}" style="--k:${SPINES[i]}"><span class="strip"><span>${s.n}</span><span>${esc(s.title)}</span></span><span class="im">${art(s)}<b>${s.n}</b></span><span class="tx"><strong class="${s.title.length > 30 ? 'long' : ''}">${esc(s.title)}</strong><em>${esc(s.artist)}</em></span></button>`).join('')}<div class="ply">Flick left or right</div></div>
      <div class="tabs">${songList().map((s, i) => `<button data-tab="${i}" aria-label="Song ${s.n}, ${esc(s.title)}">${s.n}</button>`).join('')}</div>
      <button class="btn" data-pull>Pull this one out</button>`;
    place(root);
    const crate = $('.crate', root);
    let x0 = null;
    crate.addEventListener('pointerdown', (e) => { x0 = e.clientX; crate.moved = false; });
    crate.addEventListener('pointermove', (e) => {
      if (x0 === null) return;
      const dx = e.clientX - x0;
      if (Math.abs(dx) < 48) return;
      crate.moved = true;
      x0 = e.clientX;
      flickTo(root, front + (dx < 0 ? 1 : -1));
    });
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) crate.addEventListener(ev, () => { x0 = null; });
  }

  let shownCards = 0;
  function reveal(root) {
    const r = results();
    const small = `<div class="done3">${r.cards.map((c, i) => (i < shownCards ? `<div class="in">${art(c.song)}<b>+${c.plus}</b></div>` : '<div></div>')).join('')}</div>`;
    if (shownCards < 3) {
      const c = r.cards[shownCards];
      root.innerHTML = `<p>1985 results</p><div class="turn"><button class="flip" style="--mine:${ME.colour}"><div class="back">${pic(ME)}<span>${c.label}</span><small>Turn it over</small></div><div class="fr"><div class="im">${art(c.song)}</div><div class="tx"><strong>${esc(c.song.title)}</strong><p>${esc(c.text)}</p></div><span class="tagp ${c.plus ? '' : 'none'}">+${c.plus}</span></div></button></div>${small}${peel()}`;
      const f = $('.flip', root);
      anim(f, [{ transform: 'translateY(480px) rotate(12deg)' }, { transform: 'none' }], { duration: 600 });
    } else {
      root.innerHTML = `<p>1985 results</p><div class="turn"><div>
        <div class="vinyl gold"><div class="lab">+${r.total}</div></div><p class="bits">${r.scored.map((s) => `${s.label} +${s.n}`).join('<br>') || 'No points this time'}</p></div></div>${small}${S.host ? '<button class="btn" data-next style="margin-bottom:12px">Next year</button>' : ''}${peel()}`;
      anim($('.gold', root), [{ transform: 'translateX(-420px) rotate(-540deg)' }, { transform: 'none' }], { duration: 1100 });
      snd('win');
      buzz([40, 60, 40]);
    }
  }

  const slap = (root) => on(root, '[data-react]', (b) => {
    const k = b.dataset.react;
    react(k);
    buzz(14);
    const plate = $('.platter .vinyl', root);
    if (!plate) return anim(b, [{ transform: 'translateY(-40px) scale(1.5)' }, { transform: 'none' }], { duration: 500 });
    // Pick a spot on the vinyl clear of the label, in the record's own turning frame.
    const a = rnd(0, Math.PI * 2);
    const rad = rnd(33, 43);
    const st = document.createElement('span');
    st.className = 'stick';
    st.textContent = REACTIONS.find((r) => r.k === k).e;
    st.style.cssText = `left:${50 + Math.cos(a) * rad}%;top:${50 + Math.sin(a) * rad}%`;
    plate.append(st);
    const old = $$('.stick', plate);
    if (old.length > 26) old[0].remove();
    const from = b.getBoundingClientRect();
    const to = st.getBoundingClientRect();
    const turn = `rotate(${rnd(-40, 40)}deg)`;
    st.style.transform = turn;
    st.style.opacity = 0;
    const fly = document.createElement('span');
    fly.className = 'fly stick';
    fly.textContent = st.textContent;
    const p = phone.getBoundingClientRect();
    fly.style.left = `${from.left - p.left + from.width / 2 - 26}px`;
    fly.style.top = `${from.top - p.top + phone.scrollTop}px`;
    root.append(fly);
    anim(fly, [{ transform: 'none' }, { transform: `translate(${(to.left - from.left) / 2}px,${(to.top - from.top) / 2 - 60}px) scale(1.9)`, offset: 0.55 }, { transform: `translate(${to.left - from.left}px,${to.top - from.top}px) scale(1)` }], { duration: 230, easing: 'ease-in' }).finished.then(() => {
      fly.remove();
      st.style.opacity = 1;
      snd('thud');
      anim(st, [{ transform: `${turn} scale(1.5, .6)` }, { transform: turn }], { duration: 420 });
      anim($('.platter', root), [{ transform: 'scale(.975)' }, { transform: 'none' }], { duration: 350 });
    }).catch(() => {});
  });

  start({
    revealCaption: "TV at the reveal, the room's verdict",
    float: (k) => stick(REACTIONS.find((r) => r.k === k).e),
    join(root) {
      const draw = () => {
        const x = $('.animals', root)?.scrollLeft ?? 0;
        root.style.setProperty('--mine', ME.colour);
        root.innerHTML = `<h2 class="big">Make your record</h2>
          <div class="mysleeve">${vinyl('')}<div class="cover">${pic(ME)}<label><span class="vh">Your name</span><input id="name" maxlength="16" autocomplete="off" value="${esc(ME.name)}"></label></div></div>
          <div class="sheet"><div class="two"><button data-selfie aria-pressed="${ME.selfie}">${ME.selfie ? 'Retake selfie' : 'Take a selfie'}</button><button data-animal="${ME.avatar}" aria-pressed="${!ME.selfie}">Use an animal</button></div>
          <div class="animals">${AVATARS.map((a) => `<button data-animal="${a}" aria-pressed="${!ME.selfie && a === ME.avatar}" aria-label="${a}">${a}</button>`).join('')}</div></div>
          <div class="spines">${COLOURS.map((c) => `<button data-colour="${c}" style="--k:${c}" aria-pressed="${c === ME.colour}" aria-label="Colour ${c}"></button>`).join('')}</div>
          <button class="btn" data-join>Join</button>`;
        $('.animals', root).scrollLeft = x;
        $('#name', root).addEventListener('input', (e) => { ME.name = e.target.value; });
      };
      draw();
      on(root, 'button', (b) => {
        const d = b.dataset;
        buzz(10);
        snd('flip');
        if ('join' in d) {
          refreshTv();
          anim($('.mysleeve .vinyl', root), [{ transform: 'none' }, { transform: 'translateX(-32%)' }], { duration: 260, easing: 'ease-in', fill: 'forwards' });
          anim($('.mysleeve', root), [{ transform: 'none', offset: 0.4 }, { transform: 'translateY(-30px) rotate(-3deg)', offset: 0.6 }, { transform: 'translateY(900px) rotate(4deg)' }], { duration: 750, easing: 'ease-in', fill: 'forwards' });
          return later(() => go('song'), REDUCED ? 0 : 700);
        }
        if (d.animal) { ME.avatar = d.animal; ME.selfie = false; }
        if ('selfie' in d) ME.selfie = true;
        if (d.colour) ME.colour = d.colour;
        draw();
        anim($('.cover', root), [{ transform: 'scale(.94) rotate(-2deg)' }, { transform: 'none' }], { duration: 450 });
      });
    },
    song(root) {
      const s = nowSong();
      root.innerHTML = `<div class="nowp"><div><p>1985, song ${s.n} of ${S.count}</p>${reveals('<h2 class="big">Listen</h2><p>Name in a moment</p>', `<h2 class="big">${esc(s.title)}</h2><p>${esc(s.artist)}</p>`)}</div><span class="num">${s.n}</span></div>
        <div class="deck"><div class="platter">${vinyl(reveals('<span class="q">?</span>', art(s)))}</div>
        <svg class="arm" viewBox="0 0 76 300" aria-hidden="true"><circle cx="56" cy="32" r="19" fill="#8f999c"/><circle cx="56" cy="32" r="11" fill="#e9ecec"/><path d="M56 6V190L34 262" fill="none" stroke="#e9ecec" stroke-width="7" stroke-linejoin="round"/><path d="M41 250l-16 34 11 6 16-34Z" fill="#17161a"/><path d="M49 0h14v14H49Z" fill="#17161a"/></svg></div>
        ${peel()}${hostButtons()}`;
      slap(root);
      const plate = $('.platter', root);
      const disc = $('.vinyl', plate);
      let angle = 0;
      let last = performance.now();
      let grab = null;
      const at = (e) => { const b = plate.getBoundingClientRect(); return Math.atan2(e.clientY - b.top - b.height / 2, e.clientX - b.left - b.width / 2) * 57.2958; };
      const turn = (now) => {
        if (!plate.isConnected) return;
        if (grab === null && !S.paused && !REDUCED) angle += (now - last) * 0.1;
        last = now;
        disc.style.transform = `rotate(${angle}deg)`;
        requestAnimationFrame(turn);
      };
      requestAnimationFrame(turn);
      plate.addEventListener('pointerdown', (e) => { grab = at(e); plate.setPointerCapture(e.pointerId); buzz(8); });
      plate.addEventListener('pointermove', (e) => { if (grab === null) return; const a = at(e); let d = a - grab; if (d > 180) d -= 360; if (d < -180) d += 360; if (Math.abs(d) > 7) snd('flip'); angle += d; grab = a; });
      for (const ev of ['pointerup', 'pointercancel']) plate.addEventListener(ev, () => { grab = null; });
    },
    vote(root) {
      front = 0;
      vote(root);
      let busy = false;
      on(root, 'button', (b) => {
        const d = b.dataset;
        if (busy || $('.crate', root)?.moved && d.lp) { if ($('.crate', root)) $('.crate', root).moved = false; return; }
        if (d.lp) return flickTo(root, +d.lp);
        if (d.tab) return flickTo(root, +d.tab);
        if (d.step) { S.step = +d.step; const i = songList().findIndex((s) => s.id === S.picks[STEPS[S.step].kind]); front = Math.max(0, i); snd('flip'); return vote(root); }
        if ('done' in d) return go('reveal');
        if ('pull' in d) {
          busy = true;
          const lp = $('.lp.front', root);
          S.picks[STEPS[S.step].kind] = songList()[front].id;
          buzz([20, 30, 40]);
          snd('pop');
          $('.crate', root).style.overflow = 'visible';
          lp.style.zIndex = 99;
          const slot = $(`.slot[data-step="${S.step}"]`, root).getBoundingClientRect();
          const me = lp.getBoundingClientRect();
          anim(lp, [{ transform: 'none' }, { transform: 'translateY(-90px) scale(1.06) rotate(-3deg)', offset: 0.45, easing: 'ease-in' }, { transform: `translate(${slot.left + slot.width / 2 - me.left - me.width / 2}px,${slot.top - me.top - me.height + slot.height}px) scale(.16)` }], { duration: 620, easing: 'ease-out', fill: 'forwards' });
          refreshTv();
          later(() => { busy = false; const i = STEPS.findIndex((x) => !S.picks[x.kind]); S.step = i < 0 ? 3 : i; front = 0; vote(root); anim($(`.slot.full:nth-of-type(${S.step})`, root), [{ scale: 1.5 }, { scale: 1 }]); }, REDUCED ? 100 : 620);
        }
      });
    },
    reveal(root) {
      shownCards = 0;
      reveal(root);
      let busy = false;
      on(root, '.flip', (f) => {
        if (busy) return;
        const c = results().cards[shownCards];
        if (!f.classList.contains('open')) {
          f.classList.add('open');
          snd('flip');
          buzz(c.good ? 80 : 20);
          setTimeout(() => snd(c.good ? 'win' : 'miss'), 250);
          anim($('.tagp', f), [{ transform: 'scale(0) rotate(-90deg)', offset: 0 }, { transform: 'scale(0) rotate(-90deg)', offset: 0.35 }, { transform: 'none' }], { duration: 1000 });
          return;
        }
        busy = true;
        anim(f, [{ transform: 'rotateY(180deg)' }, { transform: `rotateY(180deg) translate(${(1 - shownCards) * 120}px, 330px) scale(.3)` }], { duration: 260, easing: 'ease-in', fill: 'forwards' });
        later(() => { busy = false; shownCards++; reveal(root); }, REDUCED ? 0 : 250);
      });
      on(root, '[data-next]', () => go('song'));
      slap(root);
    },
    tv: {
      song() {
        const s = nowSong();
        return `<div class="vin">${vinyl(reveals('', art(s)), 'spinner').replace('spinner"', 'spinner" style="position:relative"')}</div><div class="vid">${art(s)}</div>
          <ul class="counts">${REACTIONS.map((r) => `<li>${stick(r.e)}<b data-count="${r.k}">${S.counts[r.k]}</b></li>`).join('')}</ul>
          <div class="tt">${reveals('<h3>Name in a moment</h3><p>Listen</p>', `<h3>${esc(s.title)}</h3><p>${esc(s.artist)}</p>`)}</div><div class="yr"><small>Song ${s.n} of ${S.count}</small>1985</div>`;
      },
      vote: () => `<div class="${S.count > 5 ? '' : 'few'}"><h3>Dig through the crate on your phone</h3><ul class="wall">${songList().map((s) => `<li><div class="im">${art(s)}</div><b>${s.n}</b><span>${esc(s.title)}</span></li>`).join('')}</ul></div>
        <ul class="crew">${PLAYERS.map((p, i) => `<li>${pic(p)}<span>${esc(p.name)}<small>${i ? 'Done' : `${Object.keys(S.picks).length} of 3`}</small></span></li>`).join('')}</ul>`,
      reveal() {
        const r = results();
        const fav = r.favs[0];
        const rest = r.songs.filter((s) => s !== fav).sort((a, b) => b.pickers.length - a.pickers.length);
        return `<div class="${S.count > 5 ? 'ten' : ''}"><h3>${r.favs.length > 1 ? "It's a tie for the room favourite" : 'The room favourite'}</h3>
          <div class="shelf" style="top:634px"></div><div class="gd"><div class="vinyl gold" style="width:100%"><div class="lab"></div></div></div>
          <div class="hero"><div class="im">${art(fav)}</div><div class="n"><strong>${esc(fav.title)}</strong><em>${esc(fav.artist)}${r.favs.length > 1 ? `, tied on ${fav.pickers.length}` : ''}</em></div></div><div class="pk">${fav.pickers.map((p) => pic(p)).join('')}</div>
          <ul class="rest">${rest.map((s) => `<li class="${r.favs.includes(s) ? 'tied' : ''}"><div class="im">${art(s)}</div><div><strong>${esc(s.title)}</strong>${S.count > 5 ? '' : s.pickers.map((p) => pic(p)).join('') || '<small>No votes</small>'}</div>${S.count > 5 ? `<div>${s.pickers.map((p) => pic(p)).join('') || '<small>No votes</small>'}</div>` : ''}</li>`).join('')}</ul></div>`;
      },
    },
  });
}
