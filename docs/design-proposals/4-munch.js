// Munch: a monster in your colour lives on your phone and eats reactions, songs and results.
{
  document.documentElement.style.setProperty('--spring', SPRING);
  const K = { fire: '#ff9f5a', love: '#ffc2d8', laugh: '#8fdcff', cringe: '#b5e48c', nope: '#d7c4ff' };
  const heart = (x) => `<path d="M${x} 112C${x - 34} 92 ${x - 20} 62 ${x} 78C${x + 20} 62 ${x + 34} 92 ${x} 112Z" fill="#e5173f"/>`;
  /** The one drawing everything shares. Its colour comes from --mine, its face from data-mood. */
  const beast = (p, cls = '') => `<div class="beast ${cls}" style="--mine:${p.colour}"><svg viewBox="0 0 300 300" aria-hidden="true">
    <clipPath id="eyes"><circle cx="112" cy="94" r="32"/><circle cx="188" cy="94" r="26"/></clipPath><ellipse cx="150" cy="291" rx="108" ry="9" fill="#2b1030" opacity=".2"/>
    <path d="M80 62Q52 34 62 6Q92 18 108 48ZM220 62Q248 34 238 6Q208 18 192 48Z" fill="var(--dark)"/>
    <path d="M36 176Q2 166 4 206Q22 216 42 206ZM264 176Q298 166 296 206Q278 216 258 206Z" fill="var(--dark)"/>
    <path d="M84 262h46v26q-24 8-46 0ZM170 262h46v26q-24 8-46 0Z" fill="var(--dark)"/>
    <path d="M150 34C232 34 268 100 268 180C268 250 224 280 150 280C76 280 32 250 32 180C32 100 68 34 150 34Z" fill="var(--body)"/>
    <path d="M268 180C268 250 224 280 150 280C76 280 32 250 32 180Q60 262 150 262T268 180Z" fill="var(--dark)" opacity=".55"/>
    <path d="M66 128Q76 78 112 60" fill="none" stroke="var(--lite)" stroke-width="11" stroke-linecap="round"/>
    <g fill="var(--dark)"><circle cx="58" cy="172" r="7"/><circle cx="72" cy="192" r="5"/><circle cx="242" cy="172" r="7"/><circle cx="228" cy="192" r="5"/></g>
    <g class="eye"><circle cx="112" cy="94" r="31" fill="#fff"/><circle cx="188" cy="94" r="25" fill="#fff"/><g class="pupil"><circle cx="114" cy="97" r="13" fill="#2b1030"/><circle cx="187" cy="97" r="11" fill="#2b1030"/><circle cx="119" cy="91" r="4" fill="#fff"/><circle cx="191" cy="92" r="3.500" fill="#fff"/></g><g clip-path="url(#eyes)"><path class="lid" d="M79 62h66v64H79ZM161 67h54v54h-54Z" fill="var(--body)"/></g></g>
    <g class="mouth"><path d="M96 142Q150 124 204 142Q214 196 150 198Q86 196 96 142Z" fill="#5a0f33"/><path d="M120 184Q150 162 180 184Q168 197 150 198Q132 197 120 184Z" fill="#ff6d8d"/><path d="M104 140l9 18 11-21ZM136 135l10 17 11-17ZM172 136l12 21 10-17Z" fill="#fff"/></g>
    <g class="x xf"><path d="M80 58l54 20M220 62l-50 18" stroke="#2b1030" stroke-width="10" stroke-linecap="round"/><path d="M20 90q-18-16-2-34 4 12 14 14-4-18 10-28 0 18 12 30 8 20-8 30-16 6-26-12ZM280 90q18-16 2-34-4 12-14 14 4-18-10-28 0 18-12 30-8 20 8 30 16 6 26-12Z" fill="#ff5a1f"/></g>
    <g class="x xl">${heart(112)}${heart(188)}</g>
    <g class="x xh" fill="none" stroke="#2b1030" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"><path d="M90 82l34 14-34 14M210 82l-34 14 34 14"/><path d="M80 122q-10 20 0 26 12-6 0-26M220 122q10 20 0 26-12-6 0-26" stroke="none" fill="#5cc8ff"/></g>
    <g class="x xc"><rect x="96" y="144" width="108" height="42" rx="18" fill="#fff" stroke="#5a0f33" stroke-width="8"/><path d="M96 165h108M118 146v38M139 146v38M161 146v38M182 146v38" stroke="#5a0f33" stroke-width="5"/></g>
    <g class="x xn"><path d="M132 166h36v30q-18 26-36 0Z" fill="#ff6d8d"/></g>
    <g class="x xk"><path d="M104 40l-10-46 30 20 26-32 26 32 30-20-10 46Q150 26 104 40Z" fill="#fff" stroke="#2b1030" stroke-width="6" stroke-linejoin="round"/></g>
  </svg>${pic(p)}</div>`;

  const steer = (root) => root.addEventListener('pointermove', (e) => {
    const b = $('.beast', root)?.getBoundingClientRect();
    if (!b) return;
    const a = Math.atan2(e.clientY - b.top - b.height * 0.33, e.clientX - b.left - b.width / 2);
    root.style.setProperty('--px', `${Math.cos(a) * 11}px`);
    root.style.setProperty('--py', `${Math.sin(a) * 11}px`);
  });
  const blink = (root) => { const b = $('.beast', root); if (!b) return; b.classList.add('blink'); later(() => b.classList.remove('blink'), 140); later(() => blink(root), rnd(1800, 4500)); };
  const mouthAt = (root) => { const r = $('.beast', root).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height * 0.55]; };
  let moodTimer;

  /** Send a snack or song to the mouth, chew, then call back. */
  function feed(root, html, box, size, mood, done) {
    const b = $('.beast', root);
    const p = root.getBoundingClientRect();
    const [mx, my] = mouthAt(root);
    const f = document.createElement('div');
    f.className = 'fly';
    f.innerHTML = html;
    f.style.cssText = `left:${box[0] - p.left - size / 2}px;top:${box[1] - p.top - size / 2}px;width:${size}px;height:${size}px;display:grid;place-items:center;font-size:${size * 0.6}px`;
    root.append(f);
    b.classList.remove('chew');
    b.classList.add('open');
    const dx = mx - box[0];
    const dy = my - box[1];
    anim(f, [{ transform: 'none' }, { transform: `translate(${dx * 0.6}px,${dy * 1.15 - 40}px) scale(1.2) rotate(160deg)`, offset: 0.6, easing: 'ease-in' }, { transform: `translate(${dx}px,${dy}px) scale(.35) rotate(300deg)` }], { duration: 330, easing: 'ease-out' }).finished.then(() => {
      f.remove();
      buzz([20, 40, 14, 40, 14]);
      snd('gulp');
      b.classList.remove('open');
      b.classList.add('chew');
      if (mood) b.dataset.mood = mood;
      anim(b, [{ transform: 'none' }, { transform: 'scale(1.14, .84)', offset: 0.25 }, { transform: 'none' }], { duration: 520 });
      clearTimeout(moodTimer);
      moodTimer = setTimeout(() => { b.classList.remove('chew'); b.removeAttribute('data-mood'); }, mood ? 1300 : 750);
      done?.();
    }).catch(() => {});
  }

  /** Let something be tapped, or dragged and thrown upwards at the monster. */
  function throwable(el, tap, thrown) {
    let s = null;
    el.addEventListener('pointerdown', (e) => { s = [e.clientX, e.clientY, 0]; el.setPointerCapture(e.pointerId); });
    el.addEventListener('pointermove', (e) => { if (!s) return; const dx = e.clientX - s[0]; const dy = e.clientY - s[1]; s[2] = Math.max(s[2], Math.hypot(dx, dy)); if (s[2] > 8) { el.style.transition = 'none'; el.style.transform = `translate(${dx}px,${dy}px) scale(1.1)`; el.style.zIndex = 30; $('.beast', phone).classList.toggle('open', dy < -50); } });
    const end = (e) => {
      if (!s) return;
      const up = s[1] - e.clientY;
      const far = s[2];
      s = null;
      el.style.transition = el.style.transform = el.style.zIndex = '';
      $('.beast', phone).classList.remove('open');
      if (far <= 8) tap([e.clientX, e.clientY]);
      else if (up > 50) thrown([e.clientX, e.clientY]);
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', () => { s = null; el.style.transition = el.style.transform = el.style.zIndex = ''; });
    el.addEventListener('click', (e) => { if (e.detail === 0) { const r = el.getBoundingClientRect(); tap([r.left + r.width / 2, r.top + r.height / 2]); } });
  }
  const tray = () => `<div class="tray">${REACTIONS.map((r) => `<button class="snack" data-snack="${r.k}" style="--k:${K[r.k]}" aria-label="${r.name}">${r.e}</button>`).join('')}</div>`;
  const wireTray = (root) => $$('.snack', root).forEach((el) => {
    const r = REACTIONS.find((x) => x.k === el.dataset.snack);
    const go1 = (at) => { snd('pop'); react(r.k); feed(root, r.e, at, 58, r.k); };
    throwable(el, () => { const b = el.getBoundingClientRect(); go1([b.left + b.width / 2, b.top + b.height / 2]); }, go1);
  });

  let held = null;
  function vote(root) {
    root.classList.toggle('ten', S.count > 5);
    root.style.setProperty('--mine', ME.colour);
    if (S.step === 3) {
      root.innerHTML = `<div class="say"><div><h2>All picked</h2><p>Tap one to change it. 5 of 6 done.</p></div></div><div class="stagey">${beast(ME, 'bob')}</div><div class="sum">${STEPS.map((s, i) => { const x = songById(S.picks[s.kind]); return `<button data-step="${i}"><span class="ball">${art(x)}</span><span><span>${s.title}</span><strong>${esc(x.title)}</strong></span></button>`; }).join('')}</div><button class="big" data-done>See the results</button>`;
      return;
    }
    const st = STEPS[S.step];
    root.innerHTML = `<div class="say"><div><h2>${st.title}</h2><p>${st.hint}</p></div><div class="steps">${STEPS.map((s, i) => `<button data-step="${i}" aria-current="${i === S.step}" aria-label="${s.title}">${S.picks[s.kind] ? art(songById(S.picks[s.kind])) : i + 1}</button>`).join('')}</div></div>
      <div class="peek">${beast(ME)}</div>
      <div class="plate">${songList().map((s) => `<button class="food" data-food="${s.id}" aria-pressed="false" aria-label="${s.n}, ${esc(s.title)}, ${esc(s.artist)}"><span class="wrapb"><span class="ball">${art(s)}</span><b>${s.n}</b></span><span class="nm">${esc(s.title)}</span></button>`).join('')}</div>
      <button class="big" data-feed disabled>Tap a song, or throw it</button>`;
    held = null;
    const eat = (el, at) => {
      if (root.dataset.busy) return;
      root.dataset.busy = 1;
      const id = +el.dataset.food;
      S.picks[st.kind] = id;
      refreshTv();
      $('.wrapb', el).style.visibility = 'hidden';
      feed(root, `<span class="ball" style="width:84px;height:84px">${art(songById(id))}</span>`, at, 84, 'love', () => later(() => {
        delete root.dataset.busy;
        const i = STEPS.findIndex((x) => !S.picks[x.kind]);
        S.step = i < 0 ? 3 : i;
        vote(root);
        $$('.food', root).forEach((f, n) => anim(f, [{ transform: 'translateY(300px)' }, { transform: 'none' }], { duration: 550, delay: n * 35, fill: 'backwards' }));
      }, 850));
    };
    $$('.food', root).forEach((el) => throwable(el, () => {
      held = el;
      buzz(10);
      snd('pop');
      $$('.food', root).forEach((f) => f.setAttribute('aria-pressed', f === el));
      const s = songById(+el.dataset.food);
      const b = $('[data-feed]', root);
      b.disabled = false;
      b.textContent = `Feed it number ${s.n}`;
      $('.say h2', root).textContent = s.title;
      $('.say p', root).textContent = s.artist;
      $('.beast', root).classList.add('open');
    }, (at) => eat(el, at)));
    $('[data-feed]', root).onclick = () => { if (!held) return; const r = $('.ball', held).getBoundingClientRect(); eat(held, [r.left + r.width / 2, r.top + r.height / 2]); };
  }

  start({
    revealCaption: "TV at the reveal, the room's verdict",
    join(root) {
      const draw = () => {
        const x = $('.animals', root)?.scrollLeft ?? 0;
        root.style.setProperty('--mine', ME.colour);
        root.innerHTML = `<div class="say"><h2>Make your monster</h2></div><div class="stagey">${beast(ME, 'bob')}</div>
          <div class="jn"><label class="vh" for="name">Your name</label><input id="name" maxlength="16" autocomplete="off" value="${esc(ME.name)}">
          <div class="two"><button data-selfie aria-pressed="${ME.selfie}">${ME.selfie ? 'Retake selfie' : 'Take a selfie'}</button><button data-animal="${ME.avatar}" aria-pressed="${!ME.selfie}">Use an animal</button></div>
          <div class="animals">${AVATARS.map((a) => `<button data-animal="${a}" aria-pressed="${!ME.selfie && a === ME.avatar}" aria-label="${a}">${a}</button>`).join('')}</div>
          <div class="cols">${COLOURS.map((c) => `<button data-colour="${c}" style="--k:${c}" aria-pressed="${c === ME.colour}" aria-label="Colour ${c}"></button>`).join('')}</div></div>
          <button class="big" data-join>Join</button>`;
        $('.animals', root).scrollLeft = x;
        $('#name', root).addEventListener('input', (e) => { ME.name = e.target.value; });
      };
      draw();
      steer(root);
      blink(root);
      on(root, 'button', (b) => {
        const d = b.dataset;
        buzz(12);
        snd('pop');
        if ('join' in d) {
          refreshTv();
          const bst = $('.beast', root);
          bst.classList.add('open');
          bst.dataset.mood = 'laugh';
          anim(bst, [{ transform: 'none' }, { transform: 'scale(1.2,.75)', offset: 0.25 }, { transform: 'translateY(-90px) scale(.92,1.12)', offset: 0.6 }, { transform: 'none' }], { duration: 650, easing: 'ease-in-out' });
          return later(() => go('song'), REDUCED ? 100 : 680);
        }
        if (d.animal) { ME.avatar = d.animal; ME.selfie = false; }
        if ('selfie' in d) ME.selfie = true;
        if (d.colour) ME.colour = d.colour;
        draw();
        anim($('.beast', root), [{ transform: 'scale(1.15,.82)' }, { transform: 'none' }], { duration: 600 });
      });
    },
    song(root) {
      const s = nowSong();
      root.style.setProperty('--mine', ME.colour);
      root.innerHTML = `<div class="juice"><i></i></div><div class="say"><span class="ball">${reveals(s.n, art(s))}</span><div>${reveals('<h2>Listen</h2><p>Name in a moment</p>', `<h2>${esc(s.title)}</h2><p>${esc(s.artist)}</p>`)}</div></div>
        <div class="stagey">${beast(ME, 'bob')}</div>${tray()}${hostButtons()}`;
      wireTray(root);
      steer(root);
      blink(root);
    },
    vote(root) {
      vote(root);
      steer(root);
      blink(root);
      on(root, 'button', (b) => { if (b.dataset.step) { S.step = +b.dataset.step; vote(root); } else if ('done' in b.dataset) go('reveal'); });
    },
    reveal(root) {
      const r = results();
      root.style.setProperty('--mine', ME.colour);
      root.innerHTML = `<ul class="got"></ul><div class="stagey">${beast(ME, 'bob')}</div><div class="nx"></div>${tray()}`;
      wireTray(root);
      steer(root);
      blink(root);
      const st = $('.stagey', root);
      const burp = (i) => {
        const c = r.cards[i];
        const b = document.createElement('button');
        b.className = 'bub';
        b.innerHTML = `<p>${c.label}</p><span class="ball">${art(c.song)}</span><strong>${esc(c.song.title)}</strong><small>Pop it</small>`;
        const m = $('.beast', root);
        m.classList.add('open');
        snd('gulp');
        anim(m, [{ transform: 'scale(1.12,.86)' }, { transform: 'none' }], { duration: 500 });
        st.append(b);
        anim(b, [{ transform: 'translateY(60px) scale(.08)' }, { transform: 'none' }], { duration: 800 });
        b.addEventListener('click', () => {
          const box = b.getBoundingClientRect();
          const p = root.getBoundingClientRect();
          b.remove();
          m.classList.remove('open');
          buzz(c.good ? 80 : 20);
          snd('pop');
          setTimeout(() => snd(c.good ? 'win' : 'miss'), 90);
          if (!REDUCED) for (let n = 0; n < 16; n++) {
            const a = n / 16 * Math.PI * 2;
            const d = document.createElement('i');
            d.className = 'drop';
            d.style.cssText = `left:${box.left - p.left + box.width / 2 + Math.cos(a) * box.width * 0.42}px;top:${box.top - p.top + box.height / 2 + Math.sin(a) * box.height * 0.42}px`;
            root.append(d);
            d.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${Math.cos(a) * 90}px,${Math.sin(a) * 90 + 60}px) scale(.3)`, opacity: 0 }], { duration: 520, easing: 'ease-out' }).finished.finally(() => d.remove());
          }
          m.dataset.mood = c.good ? 'love' : 'nope';
          const li = document.createElement('li');
          li.className = c.good ? '' : 'no';
          li.innerHTML = `<span class="ball">${art(c.song)}</span><span><strong>${esc(c.song.title)}</strong>${esc(c.text)}</span><b>+${c.plus}</b>`;
          $('.got', root).append(li);
          anim(li, [{ transform: 'scale(.3)' }, { transform: 'none' }], { duration: 600 });
          later(() => { m.removeAttribute('data-mood'); if (i < 2) burp(i + 1); else total(); }, 1100);
        });
      };
      const total = () => {
        st.classList.add('crowned');
        const m = $('.beast', root);
        m.classList.add('crown');
        m.dataset.mood = r.total ? 'laugh' : 'nope';
        const t = document.createElement('div');
        t.className = 'sumtot';
        t.innerHTML = `+${r.total}<p>${r.scored.map((s) => `${s.label} +${s.n}`).join(', ') || 'No points this time'}</p>`;
        st.append(t);
        if (S.host) { $('.nx', root).innerHTML = '<button class="big" data-next style="margin-bottom:14px;min-height:54px">Next year</button>'; $('[data-next]', root).onclick = () => go('song'); }
        snd('win');
        buzz([40, 60, 40]);
        anim(t, [{ transform: 'translateY(160px) scale(.1)' }, { transform: 'none' }], { duration: 850 });
        anim(m, [{ transform: 'scale(1.25,.7)' }, { transform: 'translateY(-50px) scale(.9,1.15)', offset: 0.4 }, { transform: 'none' }], { duration: 700, easing: 'ease-in-out' });
      };
      later(() => burp(0), 500);
    },
    tv: {
      song() {
        const s = nowSong();
        return `<div class="bodytv"><div class="vid">${art(s)}</div><div class="juice"><i></i></div></div><div class="eyetv" style="left:250px"></div><div class="eyetv" style="left:590px;width:130px;height:130px"></div>
          <div class="name-tv">${reveals('<h3 style="font-size:52px">Name in a moment</h3><p>Listen</p>', `<h3 style="font-size:${Math.min(54, 1330 / s.title.length)}px">${esc(s.title)}</h3><p>${esc(s.artist)}</p>`)}</div>
          <div class="right-tv"><div><p class="y">1985</p><p class="s">Song ${s.n} of ${S.count}</p></div><ul>${REACTIONS.map((r) => `<li><span style="--k:${K[r.k]}">${r.e}</span><b data-count="${r.k}">${S.counts[r.k]}</b></li>`).join('')}</ul></div>`;
      },
      vote: () => `<div class="${S.count > 5 ? '' : 'few'}"><p class="hd">Feed your monster your picks</p><ul class="wall">${songList().map((s) => `<li><span class="wrapb"><span class="ball">${art(s)}</span><b>${s.n}</b></span><span class="nm">${esc(s.title)}</span></li>`).join('')}</ul></div>
        <ul class="crew">${PLAYERS.map((p, i) => `<li>${beast(p, i ? 'bob' : 'open')}${esc(p.name)} <small>${i ? 'full' : `${Object.keys(S.picks).length} of 3`}</small></li>`).join('')}</ul>`,
      reveal() {
        const r = results();
        const fav = r.favs[0];
        const rest = r.songs.filter((s) => s !== fav).sort((a, b) => b.pickers.length - a.pickers.length);
        return `<div class="${S.count > 5 ? 'ten' : ''}"><p class="hd">${r.favs.length > 1 ? "It's a tie for the room favourite" : 'The room favourite'}</p>
          <div class="champ"><span class="ball">${art(fav)}</span><h3 style="font-size:${fav.title.length > 24 ? 34 : 46}px">${esc(fav.title)}</h3><p>${esc(fav.artist)}${r.favs.length > 1 ? `, tied on ${fav.pickers.length}` : ''}</p></div><div class="pals">${fav.pickers.map((p) => beast(p, 'bob crown')).join('')}</div>
          <ul class="fans">${rest.map((s) => `<li class="${r.favs.includes(s) ? 'tied' : ''}"><span class="ball">${art(s)}</span><span>${esc(s.title)}</span><span class="e">${s.pickers.map((p) => pic(p)).join('') || 'No votes'}</span></li>`).join('')}</ul></div>`;
      },
    },
  });
}
