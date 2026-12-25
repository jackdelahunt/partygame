// Zapper: the phone is a rubber-key TV remote with a teletext screen on it.
{
  // A 5x7 pixel alphabet, one byte per column, so the lettering looks the same on every phone.
  const FONT = { 0: '3E5149453E', 1: '00427F4000', 2: '4261514946', 3: '2141454B31', 4: '1814127F10', 5: '2745454539', 6: '3C4A494930', 7: '0171090503', 8: '3649494936', 9: '064949291E', A: '7E1111117E', B: '7F49494936', C: '3E41414122', D: '7F4141221C', E: '7F49494941', F: '7F09090901', G: '3E4149497A', H: '7F0808087F', I: '00417F4100', J: '2040413F01', K: '7F08142241', L: '7F40404040', M: '7F020C027F', N: '7F0408107F', O: '3E4141413E', P: '7F09090906', Q: '3E4151215E', R: '7F09192946', S: '4649494931', T: '01017F0101', U: '3F4040403F', V: '1F2040201F', W: '3F4038403F', X: '6314081463', Y: '0708700807', Z: '6151494543', '+': '08083E0808', '?': '0201510906', ' ': '0000000000' };
  const px = (text) => {
    let d = '';
    [...String(text)].forEach((ch, i) => (FONT[ch] ?? FONT['?']).match(/../g).forEach((h, x) => { for (let y = 0; y < 7; y++) if (parseInt(h, 16) >> y & 1) d += `M${i * 6 + x} ${y}h1.03v1.03h-1.03z`; }));
    return `<svg class="px" viewBox="0 0 ${String(text).length * 6 - 1} 7" role="img" aria-label="${esc(text)}"><path d="${d}"/></svg>`;
  };
  $('.about h1').innerHTML = px('ZAPPER');

  // TV snow, drawn once.
  const n = Object.assign(document.createElement('canvas'), { width: 64, height: 64 });
  const nc = n.getContext('2d');
  for (let i = 0; i < 4096; i++) { const v = Math.random() * 255; nc.fillStyle = `rgb(${v},${v},${v})`; nc.fillRect(i % 64, i >> 6, 1, 1); }
  document.documentElement.style.setProperty('--noise', `url(${n.toDataURL()})`);
  document.documentElement.style.setProperty('--spring', SPRING);

  // Players as teletext portraits: the selfie or emoji drawn very small, then blown up.
  const pix = (p) => `<canvas class="pix" width="30" height="30" data-pix="${p.id}" role="img" aria-label="${esc(p.name)}"></canvas>`;
  function drawPix(c) {
    const p = PLAYERS.find((x) => x.id === c.dataset.pix);
    const g = c.getContext('2d');
    g.fillStyle = p.colour;
    g.fillRect(0, 0, 30, 30);
    if (!p.selfie) { g.font = '22px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(p.avatar, 15, 16.5); return; }
    const img = new Image();
    img.onload = () => g.drawImage(img, 0, 0, 30, 30);
    img.src = p.photo ?? `data:image/svg+xml,${encodeURIComponent(faceSvg(p.face).replace('<svg ', '<svg width="100" height="100" '))}`;
  }

  const shell = (page, right, crt, keys) => `<div class="ir"><span>Zapper</span><i></i><span>${S.host ? 'Host' : 'Player'}</span></div><div class="crt"><div class="head"><span>P${page} <b>partygame</b></span><span>${right}</span></div>${crt}</div>${keys}`;
  const zap = (el, ms = 10) => {
    buzz(ms);
    snd('click');
    const led = $('.ir i', phone);
    led.classList.add('on');
    setTimeout(() => led.classList.remove('on'), 130);
    if (el) { el.classList.add('down'); setTimeout(() => el.classList.remove('down'), 90); }
  };
  const snow = () => {
    if (REDUCED) return;
    const s = document.createElement('div');
    s.className = 'snow';
    $('.crt', phone).append(s);
    s.animate([{ backgroundPosition: '0 0' }, { backgroundPosition: '37px 51px' }, { backgroundPosition: '11px 90px' }, { backgroundPosition: '60px 20px' }], { duration: 170, easing: 'steps(4)' });
    setTimeout(() => s.remove(), 170);
  };
  const KEY = { fire: 'red', love: 'pale', laugh: 'yel', cringe: 'green', nope: 'cyan' };
  let tuned = null;
  let shownCards = 0;

  function vote(root) {
    const list = songList();
    root.classList.toggle('ten', S.count > 5);
    const fast = `<div class="fast">${STEPS.map((s, i) => `<button class="key ${['red', 'yel', 'cyan'][i]}" data-step="${i}" aria-current="${i === S.step}">${S.picks[s.kind] ? 'Set: ' : ''}${['Favourite', 'Room pick', 'Number 1'][i]}</button>`).join('')}</div>`;
    if (S.step === 3) {
      root.innerHTML = shell(205, '5 of 6 done', `<div class="band">All picked</div><div class="sum">${STEPS.map((s) => `<p><span>${s.title}</span><b>${esc(songById(S.picks[s.kind]).title)}</b></p>`).join('')}</div>`, `<div class="keys" style="grid-template-columns:1fr"><button class="key green" data-done style="font-size:22px">See the results<small style="font-size:14px">In the game, the TV decides when</small></button></div>${fast}`);
      return;
    }
    const st = STEPS[S.step];
    const cur = tuned && songById(tuned);
    const crt = cur
      ? `<button class="chan" data-index aria-label="Back to the song list">${art(cur)}${px(cur.n)}<span class="cap"><b>${esc(cur.title)}</b><span>${esc(cur.artist)}</span></span></button>`
      : `<div class="band">${st.title}</div><div class="index">${list.map((s) => `<p><b>${s.n}</b><span>${esc(s.title)}</span></p>`).join('')}</div>`;
    root.innerHTML = shell(201 + S.step, `Pick ${S.step + 1} of 3`, crt, `<div class="keys">${list.map((s) => `<button class="key song" data-tune="${s.id}" aria-pressed="${s.id === tuned}" aria-label="${s.n}, ${esc(s.title)}">${art(s)}<b>${s.n}</b></button>`).join('')}${S.count > 5 ? '<button class="key pale" data-index>List</button>' : ''}<button class="key green ok ${cur ? 'ready' : ''}" data-ok ${cur ? '' : 'disabled'}>OK</button></div>${fast}`);
  }

  function reveal(root) {
    const r = results();
    const cards = r.cards;
    const crt = shownCards < 4
      ? `<div class="band">Your year</div><div class="qa">${cards.map((c, i) => `<div><p class="l">${c.label}</p><p class="s">${esc(c.song.title)}</p><p class="v ${i < shownCards ? (c.good ? 'good' : 'bad') : 'wait'}">${i < shownCards ? esc(c.text) : '? ? ? ?'}</p></div>`).join('')}</div>`
      : `<div class="tot">${px(`+${r.total}`)}<p>${r.scored.map((s) => `${s.label} +${s.n}`).join('<br>') || 'No points this time'}</p></div>`;
    root.innerHTML = shell(1985, 'Results', crt, `<div class="keys"><button class="key red reveal" data-reveal>${shownCards < 3 ? 'Reveal' : shownCards < 4 ? 'Points' : S.host ? 'Next year' : 'Done'}<small>${shownCards < 3 ? cards[shownCards].label : shownCards < 4 ? 'Add them up' : 'That was 1985'}</small></button>${REACTIONS.map((x) => `<button class="key ${KEY[x.k]}" data-react="${x.k}" aria-label="${x.name}"><em>${x.e}</em></button>`).join('')}</div>`);
  }

  const reacts = (root) => on(root, '[data-react]', (b) => {
    zap(b);
    react(b.dataset.react);
    const e = document.createElement('span');
    e.className = 'burst';
    e.textContent = REACTIONS.find((r) => r.k === b.dataset.react).e;
    e.style.cssText = `left:${rnd(2, 58)}%;top:${rnd(15, 45)}%`;
    $('.crt', root).append(e);
    anim(e, [{ transform: 'scale(.2)' }, { transform: `scale(1) rotate(${rnd(-14, 14)}deg)` }], { duration: 420 });
    setTimeout(() => e.remove(), 600);
  });

  start({
    after: (el) => $$('[data-pix]', el).forEach(drawPix),
    join(root) {
      const draw = () => {
        const name = $('#name', root)?.value ?? ME.name;
        root.innerHTML = shell(100, '1970 to 2025', `<div class="band">Join the game</div><div class="id" style="--mine:${ME.colour}">${pix(ME)}<label for="name">Your name<input id="name" maxlength="16" autocomplete="off" value="${esc(name)}"></label></div>`, `
          <div class="keys">
            <button class="key cyan span2" data-selfie>${ME.selfie ? 'Retake selfie' : 'Take a selfie'}</button><button class="key pale span2" data-animal><em style="font-size:30px">${AVATARS[(AVATARS.indexOf(ME.avatar) + 1) % 16]}</em>${ME.selfie ? 'Use an animal' : 'Next animal'}</button>
            ${COLOURS.map((c) => `<button class="key" data-colour="${c}" style="--k:${c};--d:color-mix(in srgb, ${c} 55%, #000)" aria-pressed="${c === ME.colour}" aria-label="Colour ${c}"></button>`).join('')}
            <button class="key green span4" data-join style="font-size:26px">Join</button>
          </div>`);
        $$('[data-pix]', root).forEach(drawPix);
        $('#name', root).addEventListener('input', (e) => { ME.name = e.target.value; });
      };
      draw();
      on(root, '.key', (b) => {
        zap();
        if ('selfie' in b.dataset) { ME.selfie = true; draw(); snow(); } else if ('animal' in b.dataset) { ME.avatar = AVATARS[(AVATARS.indexOf(ME.avatar) + 1) % 16]; ME.selfie = false; draw(); snow(); } else if (b.dataset.colour) { ME.colour = b.dataset.colour; draw(); } else { snow(); later(() => { refreshTv(); go('song'); }, 180); }
      });
    },
    song(root) {
      const s = nowSong();
      root.innerHTML = shell(100 + s.n, `Song ${s.n} of ${S.count}`, `
        <div class="tune">${reveals(`<div class="q">${px('?')}</div>`, art(s))}<div>${reveals('<h2>Listen</h2><p>Name in a moment</p>', `<h2>${esc(s.title)}</h2><p>${esc(s.artist)}</p>`)}</div></div>
        <div class="blocks" role="img" aria-label="Time left in the clip"><i></i></div>`, `
        <div class="keys">${REACTIONS.map((r) => `<button class="key ${KEY[r.k]}" data-react="${r.k}"><em>${r.e}</em>${r.name}</button>`).join('')}</div>${hostButtons()}`);
      snow();
      reacts(root);
      on(root, '[data-host]', () => zap());
    },
    onNamed: () => { if (S.screen === 'song') snow(); },
    vote(root) {
      tuned = null;
      vote(root);
      on(root, 'button', (b) => {
        zap();
        const d = b.dataset;
        if (d.tune) { tuned = +d.tune; vote(root); snow(); snd('static'); } else if ('index' in d) { tuned = null; vote(root); snow(); } else if (d.step) { S.step = +d.step; tuned = S.picks[STEPS[S.step].kind] ?? null; vote(root); snow(); } else if ('done' in d) go('reveal');
        else if ('ok' in d) {
          S.picks[STEPS[S.step].kind] = tuned;
          buzz([20, 40, 20]);
          snd('pop');
          refreshTv();
          const stored = document.createElement('div');
          stored.className = 'chan';
          stored.style.cssText = 'background:#19e34a;color:#000;display:grid;place-items:center;z-index:4';
          stored.innerHTML = px('STORED').replace('class="px"', 'class="px" style="position:static;background:none;color:#000;height:48px;padding:0"');
          $('.crt', root).append(stored);
          $$('.key', root).forEach((k) => (k.disabled = true));
          later(() => { const i = STEPS.findIndex((x) => !S.picks[x.kind]); S.step = i < 0 ? 3 : i; tuned = null; vote(root); snow(); }, 520);
        }
      });
    },
    reveal(root) {
      shownCards = 0;
      reveal(root);
      on(root, '[data-reveal]', () => {
        zap(null, 30);
        if (shownCards === 4) return go('song');
        shownCards++;
        reveal(root);
        const c = results().cards[shownCards - 1];
        snd(shownCards === 4 || c?.good ? 'win' : 'miss');
        const target = shownCards === 4 ? $('.tot .px', root) : $$('.v', root)[shownCards - 1];
        anim(target, [{ opacity: 0 }, { opacity: 1 }, { opacity: 0 }, { opacity: 1 }], { duration: 420, easing: 'steps(2)' });
        if (shownCards === 4) anim($('.crt', root), [{ background: ME.colour }, { background: '#000' }], { duration: 700, easing: 'steps(6)' });
        $('[data-reveal]', root).focus({ preventScroll: true });
      });
      reacts(root);
    },
    tv: {
      song() {
        const s = nowSong();
        return `<div class="head"><span>P${100 + s.n} <b>partygame</b></span><span>Song ${s.n} of ${S.count}</span></div>
          <div class="row"><div class="yr">${px(1985)}<ul class="cnt">${REACTIONS.map((r) => `<li>${r.e}<b data-count="${r.k}">${S.counts[r.k]}</b></li>`).join('')}</ul></div>
          <div><div class="vid">${art(s)}</div><div class="blocks"><i></i></div>${reveals('<h3>Name in a moment</h3><p class="ar">Listen</p>', `<h3>${esc(s.title)}</h3><p class="ar">${esc(s.artist)}</p>`)}</div></div>`;
      },
      vote: () => `<div class="${S.count > 5 ? '' : 'few'}"><div class="head"><span>P201 <b>partygame</b></span><span>1985</span></div><div class="band">Press your picks on your phone</div>
        <ul class="wall">${songList().map((s) => `<li><div class="im">${art(s)}<b>${s.n}</b></div><span>${esc(s.title)}</span></li>`).join('')}</ul></div>
        <ul class="crew">${PLAYERS.map((p, i) => `<li>${pix(p)}<span>${esc(p.name)}<br><span class="d">${i ? 'Done' : `${Object.keys(S.picks).length} of 3`}</span></span></li>`).join('')}</ul>`,
      reveal: () => `<div class="${S.count > 5 ? 'ten' : ''}"><div class="head"><span>P1985 <b>partygame</b></span><span>The real chart</span></div>
        <ol class="lines">${results().byRank.map((s) => `<li class="${s.rank === 1 ? 'top1' : ''}">${px(s.rank)}${art(s)}<div><p class="t">${esc(s.title)}</p><p class="a">${esc(s.artist)}</p></div><div class="p">${s.rank === 1 && S.count <= 5 ? '<span>Called by</span>' : ''}${(s.rank === 1 ? s.guessers : s.pickers).map(pix).join('')}</div></li>`).join('')}</ol></div>`,
    },
  });
}
