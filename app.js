{
  const SRC_ROOT = document.documentElement.cloneNode(true);
  let S = JSON.parse(JSON.stringify(window.MOCHILAO_DADOS));
  const $ = id => document.getElementById(id);
  const esc = v =>
    String(v ?? '').replace(
      /[&<>"']/g,
      c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
    );
  const dn = s =>
    s ? Math.floor(Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) / 864e5) : NaN;
  const ds = n => new Date(n * 864e5).toISOString().slice(0, 10);
  const NOW = new Date();
  const TODAY = Math.floor(Date.UTC(NOW.getFullYear(), NOW.getMonth(), NOW.getDate()) / 864e5);
  const YEAR = NOW.getFullYear();
  const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'],
    MESL = [
      'Janeiro',
      'Fevereiro',
      'Março',
      'Abril',
      'Maio',
      'Junho',
      'Julho',
      'Agosto',
      'Setembro',
      'Outubro',
      'Novembro',
      'Dezembro'
    ],
    SEM = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'],
    SEMc = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
  const fd = s => {
    if (!s) return '—';
    const d = new Date(dn(s) * 864e5);
    return (
      d.getUTCDate() +
      ' ' +
      MES[d.getUTCMonth()] +
      (d.getUTCFullYear() !== YEAR ? ' ' + String(d.getUTCFullYear()).slice(2) : '')
    );
  };
  const fr = (a, b) => {
    const A = new Date(dn(a) * 864e5),
      B = new Date(dn(b) * 864e5);
    return A.getUTCMonth() === B.getUTCMonth() && A.getUTCFullYear() === B.getUTCFullYear()
      ? A.getUTCDate() + ' – ' + fd(b)
      : fd(a) + ' – ' + fd(b);
  };
  const wd = n => SEMc[new Date(n * 864e5).getUTCDay()] + ', ' + fd(ds(n));
  const rel = n =>
    n === TODAY ? 'Hoje' : n === TODAY + 1 ? 'Amanhã' : n === TODAY - 1 ? 'Ontem' : wd(n);
  const nf = (n, d = 0) =>
    (+n || 0).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
  const brl = n => 'R$ ' + nf(n);
  const SYM = { EUR: '€', USD: 'US$', GBP: '£', BRL: 'R$' };
  const money = (n, c, d = 0) => SYM[c] + ' ' + nf(n, d);
  const uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  const sum = (a, f) => a.reduce((t, x) => t + (+f(x) || 0), 0);
  const sortBy = (a, f) => [...a].sort((x, y) => f(x) - f(y));
  const safeUrl = u => (/^https:\/\//i.test(String(u || '')) ? String(u) : '');
  const norm = s =>
    String(s || '')
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .trim();
  const same = (a, b) => {
    a = norm(a);
    b = norm(b);
    return (
      !!a &&
      !!b &&
      (a === b ||
        a.includes(b) ||
        b.includes(a) ||
        (a.length > 4 && b.length > 4 && a.slice(0, 5) === b.slice(0, 5)))
    );
  };
  const nights = (a, b) => Math.max(0, dn(b) - dn(a));
  let BRIDGE = window.mochilao || null;
  let DESK = null,
    deskNeeds = false;
  /* ---------- app nativo (iPhone, Capacitor) ---------- */
  const CAP =
    window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()
      ? window.Capacitor
      : null;
  const CAPP = CAP ? CAP.Plugins || {} : {};
  if (CAP) {
    document.documentElement.classList.add('native');
    BRIDGE = {
      isApp: true,
      getRates: null,
      addCalendar: null,
      notify: async (t, b) => {
        const LN = CAPP.LocalNotifications;
        if (!LN) return;
        await LN.requestPermissions();
        await LN.schedule({
          notifications: [
            {
              id: (Date.now() % 2000000000) | 0,
              title: t,
              body: b,
              schedule: { at: new Date(Date.now() + 1500) }
            }
          ]
        });
      }
    };
  }
  async function scheduleNative() {
    const LN = CAPP.LocalNotifications;
    if (!LN || !S.plan) return;
    try {
      await LN.cancel({ notifications: [{ id: 1001 }] });
      const R = S.plan.rem;
      if (!R.on || !S.plan.goal) return;
      const c = planCalc(),
        C = S.plan.cur;
      const [hh, mm] = String(R.time || '09:00')
        .split(':')
        .map(Number);
      await LN.schedule({
        notifications: [
          {
            id: 1001,
            title: 'Mochilão · meta da viagem',
            body: `Hora de guardar ${money(c.monthly, C)}${C !== 'BRL' && rateOf(C) ? ' (≈ ' + brl(conv(c.monthly, C, 'BRL')) + ')' : ''}. Faltam ${money(c.remaining, C)}.`,
            schedule: { on: { day: +R.day, hour: hh, minute: mm }, allowWhileIdle: true }
          }
        ]
      });
    } catch (e) {}
  }

  /* ---------- state defaults ---------- */
  const TRIP_KEYS = ['stops', 'legs', 'stays', 'mala', 'plan', 'expenses'];
  const trip = () => S.trips.find(t => t.id === S.tripId) || S.trips[0];
  function ensure() {
    S.passport = S.passport || 'BR';
    S.budget = S.budget ?? 60;
    if (!Array.isArray(S.trips)) {
      const t = { id: 't1', name: 'Mochilão Europa', start: '', end: '' };
      TRIP_KEYS.forEach(k => {
        t[k] = S[k];
        delete S[k];
      });
      S.trips = [t];
      S.tripId = 't1';
    }
    if (!S.trips.length) S.trips.push({ id: uid('t'), name: 'Minha viagem', start: '', end: '' });
    if (!S.trips.some(t => t.id === S.tripId)) S.tripId = S.trips[0].id;
    if (!(Object.getOwnPropertyDescriptor(S, 'stops') || {}).get)
      TRIP_KEYS.forEach(k =>
        Object.defineProperty(S, k, {
          get() {
            return trip()[k];
          },
          set(v) {
            trip()[k] = v;
          },
          enumerable: false,
          configurable: true
        })
      );
    S.stops = S.stops || [];
    S.legs = S.legs || [];
    S.stays = S.stays || [];
    S.expenses = S.expenses || [];
    S.plan = Object.assign(
      {
        cur: 'EUR',
        goal: 0,
        base: 0,
        target: '',
        deposits: [],
        rem: { on: false, day: 5, time: '09:00' },
        rates: { USD: 0, EUR: 0, GBP: 0 },
        ratesAt: '',
        chg: {},
        lastNotified: ''
      },
      S.plan || {}
    );
    S.stops.forEach(s => {
      if (s.obs == null) s.obs = '';
    });
    ensureMala();
    delete S.lists;
  }

  /* ---------- mala ---------- */
  const MCATS = ['Roupas', 'Calçados', 'Documentos', 'Eletrônicos', 'Higiene', 'Saúde', 'Outros'];
  const COLD = [
    'EE',
    'FI',
    'SE',
    'NO',
    'DK',
    'IS',
    'LV',
    'LT',
    'PL',
    'DE',
    'NL',
    'BE',
    'LU',
    'AT',
    'CZ',
    'SK',
    'HU',
    'CH',
    'FR',
    'GB',
    'IE',
    'RU',
    'BY',
    'UA',
    'CA',
    'KR',
    'JP',
    'CN',
    'MN',
    'KZ'
  ];
  const SUG_COLD = ['Gorro', 'Luvas', 'Cachecol', 'Segunda pele', 'Bota impermeável'],
    SUG_BASE = [
      'Adaptador de tomada',
      'Power bank',
      'Cadeado',
      'Toalha de microfibra',
      'Garrafa reutilizável'
    ];
  function ensureMala() {
    if (S.mala && !Array.isArray(S.mala)) return;
    const it = [];
    (Array.isArray(S.lists) ? S.lists : []).forEach(L => {
      const n = norm(L.name);
      const catOf = n.includes('mala')
        ? 'Roupas'
        : n.includes('doc') || n.includes('essen')
          ? 'Documentos'
          : null;
      if (n.includes('tarefa')) return;
      L.items.forEach(i => {
        const tx = norm(i.text);
        if (/^assinatura/.test(tx)) return;
        const c = /tenis|chinelo|bota|sapato/.test(tx)
          ? 'Calçados'
          : /airtag|carregador|power|adaptador|fone/.test(tx)
            ? 'Eletrônicos'
            : catOf || 'Outros';
        it.push({
          id: i.id || uid('m'),
          who: 0,
          cat: c,
          text: i.text,
          qty: +i.qty || 1,
          done: !!i.done
        });
      });
    });
    S.mala = { people: ['Minha', 'Dela', 'Juntos'], items: it };
  }
  let malaWho = 0;
  const malaClosed = new Set();

  /* ---------- foto da cidade no card do próximo deslocamento ----------
           Busca a imagem principal da cidade no Wikidata (propriedade P18), a partir do artigo
           da Wikipédia. Sem internet ou sem foto, o card fica com o fundo de sempre. */
  const IMGC = (() => {
    try {
      return JSON.parse(localStorage.getItem('mochilaoImg') || '{}');
    } catch (e) {
      return {};
    }
  })();
  const imgKey = st => norm(st.name) + '|' + String(st.cc || '').toUpperCase();
  const imgBad = u =>
    !u || /\.svg|flag|bandeira|map|mapa|locator|coat|bras[aã]o|montage|collage|mosaic/i.test(u);
  const IMGP = {};
  function cityImage(st) {
    const k = imgKey(st);
    const c = IMGC[k];
    if (c && Date.now() - c.at < (c.url ? 90 : 3) * 864e5) return Promise.resolve(c.url);
    if (IMGP[k]) return IMGP[k];
    return (IMGP[k] = (async () => {
      let url = '';
      for (const lang of ['pt', 'en']) {
        const sum = await getJSON(
          `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(st.name)}`
        ).catch(() => null);
        if (!sum || sum.type === 'disambiguation') continue;
        if (sum.wikibase_item) {
          const r = await getJSON(
            `https://www.wikidata.org/w/api.php?action=wbgetclaims&format=json&origin=*&property=P18&entity=${sum.wikibase_item}`
          ).catch(() => null);
          const files = ((r && r.claims && r.claims.P18) || [])
            .map(x => x.mainsnak && x.mainsnak.datavalue && x.mainsnak.datavalue.value)
            .filter(x => x && !imgBad(x));
          if (files.length)
            url = `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(files[0])}?width=1000`;
        }
        if (!url) {
          const u = (sum.originalimage || sum.thumbnail || {}).source;
          if (!imgBad(u)) url = u;
        }
        if (url) break;
      }
      IMGC[k] = { url, at: Date.now() };
      try {
        localStorage.setItem('mochilaoImg', JSON.stringify(IMGC));
      } catch (e) {}
      return url;
    })().finally(() => delete IMGP[k]));
  }
  function paintNext(st) {
    const box = document.querySelector('#nextBox .next');
    if (!box || !st) return;
    const k = imgKey(st);
    box.dataset.city = k;
    const apply = url => {
      const b = document.querySelector('#nextBox .next');
      if (!url || !b || b.dataset.city !== k || b.classList.contains('photo')) return;
      const img = new Image();
      img.onload = () => {
        const b2 = document.querySelector('#nextBox .next');
        if (!b2 || b2.dataset.city !== k) return;
        b2.style.setProperty('--img', `url("${url.replace(/"/g, '%22')}")`);
        b2.classList.add('photo');
      };
      img.src = url;
    };
    const c = IMGC[k];
    if (c && c.url) apply(c.url);
    cityImage(st)
      .then(apply)
      .catch(() => {});
  }

  /* ---------- lista de transportes e hospedagens (aba Custos) ---------- */
  function openCostList(kind) {
    const isLeg = kind === 'legs';
    const list = sortBy(isLeg ? S.legs : S.stays, x => dn(isLeg ? x.date : x.start));
    const total = sum(list, x => x.price);
    const totNights = isLeg ? 0 : sum(list, x => nights(x.start, x.end));
    const toPay = sum(
      list.filter(x => x.booked === false),
      x => x.price
    );
    const rows = list
      .map(x => {
        const past = dn(isLeg ? x.date : x.end) < TODAY;
        if (isLeg)
          return `<button type="button" class="crow${past ? ' old' : ''}" data-xleg="${esc(x.id)}"><span class="cl"><b>${esc(x.from)} → ${esc(x.to)}</b><small>${esc(x.type)}${x.co ? ' · ' + esc(x.co) : ''} · ${esc(fd(x.date))}${x.time ? ', ' + esc(x.time) : ''}${x.booked === false ? ' · a comprar' : ''}</small></span><span class="cr">${x.price ? brl(x.price) : '—'}</span></button>`;
        const n = nights(x.start, x.end);
        return `<button type="button" class="crow${past ? ' old' : ''}" data-xstay="${esc(x.id)}"><span class="cl"><b>${esc(x.city)}</b><small>${esc(x.name || 'Hospedagem')} · ${esc(fr(x.start, x.end))} · ${n} noite${n === 1 ? '' : 's'}${x.booked === false ? ' · a reservar' : ''}</small></span><span class="cr">${x.price ? brl(x.price) : '—'}${x.price && n ? `<small>${brl(x.price / n)}/noite</small>` : ''}</span></button>`;
      })
      .join('');
    openDlg({
      sub: 'Custos',
      title: isLeg ? 'Transportes' : 'Hospedagens',
      cancel: 'Fechar',
      view: true,
      body:
        `<div class="schsum"><div><small>Total</small><b>${brl(total)}</b><small>${list.length} ${isLeg ? (list.length === 1 ? 'trecho' : 'trechos') : list.length === 1 ? 'reserva' : 'reservas'}</small></div><div><small>${toPay ? 'Ainda a pagar' : 'Média'}</small><b>${toPay ? brl(toPay) : isLeg ? (list.length ? brl(total / Math.max(1, list.filter(x => +x.price > 0).length)) : '—') : totNights ? brl(total / totNights) : '—'}</b><small>${toPay ? 'não comprado' : isLeg ? 'por trecho' : 'por noite'}</small></div></div>` +
        (rows
          ? `<div class="clist">${rows}</div><p class="mute" style="font-size:13px">Toque num item para editar. Os que já passaram ficam mais claros.</p>`
          : `<p class="empty">Nenhum${isLeg ? ' deslocamento' : 'a hospedagem'} cadastrad${isLeg ? 'o' : 'a'} ainda.</p>`)
    });
    if (document.activeElement) document.activeElement.blur();
  }
  /* ---------- calculadora Schengen (regra 90/180) ----------
     Em qualquer dia, a soma dos dias passados no Schengen nos 180 dias até ele
     (contando o próprio dia) não pode passar de 90. Entrada e saída contam como dias. */
  function schLastDay(set, from) {
    const s = new Set(set);
    for (let d = from; d < from + 400; d++) {
      s.add(d);
      if (used(s, d) > 90) return d - 1;
    }
    return null;
  }
  function schRuns(set) {
    const days = [...set].sort((a, b) => a - b);
    const runs = [];
    for (const d of days) {
      const r = runs[runs.length - 1];
      if (r && d === r[1] + 1) r[1] = d;
      else runs.push([d, d]);
    }
    return runs;
  }
  function openSchengen() {
    const set = schDays();
    const st = stopsSorted();
    const lastEnd = st.length ? Math.max(...st.map(x => dn(x.end))) : TODAY;
    const now = used(set, TODAY);
    let peak = now,
      peakDay = TODAY,
      over = null;
    for (let d = TODAY; d <= lastEnd; d++) {
      const u = used(set, d);
      if (u > peak) {
        peak = u;
        peakDay = d;
      }
      if (u > 90 && over == null) over = d;
    }
    const inNow = set.has(TODAY);
    const limitNow = schLastDay(set, TODAY);
    const runs = schRuns(set).filter(r => r[1] >= TODAY - 179);
    const runsHTML = runs.length
      ? runs
          .map(
            ([a, b]) =>
              `<div class="row"><span>${esc(fr(ds(a), ds(b)))}${a <= TODAY && TODAY <= b ? ' · agora' : b < TODAY ? '' : ' · planejado'}</span><span class="r">${b - a + 1} dias</span></div>`
          )
          .join('')
      : '<p class="empty">Nenhum período no Schengen nos últimos 180 dias nem no roteiro.</p>';
    openDlg({
      sub: 'Regra 90/180',
      title: 'Calculadora Schengen',
      cancel: 'Fechar',
      view: true,
      body:
        `<div class="schsum"><div><small>Usados hoje</small><b>${now}<span>/90</span></b><small>nos últimos 180 dias</small></div><div><small>Restam hoje</small><b>${Math.max(0, 90 - now)}</b><small>dias</small></div></div>` +
        `<div class="dbox ${over != null ? 'w' : 'ok'}"><b>${over != null ? 'Seu roteiro passa do limite' : 'Seu roteiro está dentro do limite'}</b><p>${over != null ? `Em ${esc(fd(ds(over)))} você chega a mais de 90 dias. O pico é de ${peak} dias em ${esc(fd(ds(peakDay)))}.` : `O pico é de ${peak} dias, em ${esc(fd(ds(peakDay)))}.`}</p></div>` +
        (limitNow != null && limitNow >= TODAY
          ? `<div class="dbox"><b>${inNow ? 'Se você continuar no Schengen' : 'Se você entrar no Schengen hoje'}</b><p>Sem sair, pode ficar até ${esc(fd(ds(limitNow)))} (${limitNow - TODAY + 1} dias, contando hoje), considerando também o que já está no roteiro.</p></div>`
          : '') +
        `<div><b style="font-size:15px">Simular uma estadia</b><p class="mute" style="font-size:13px;margin-top:2px">Teste uma entrada e uma saída que ainda não estão no roteiro.</p></div><div class="grid">${fld('sa', 'Entrada', '', { t: 'date' })}${fld('sb', 'Saída', '', { t: 'date' })}</div><div id="schSim"></div>` +
        `<div><b style="font-size:15px">Períodos no Schengen</b><p class="mute" style="font-size:13px;margin-top:2px">Paradas marcadas como Schengen, nos últimos 180 dias e no roteiro.</p>${runsHTML}</div>`,
      live: () => {
        const a = $('dlgBody').querySelector('[data-k=sa]').value,
          b = $('dlgBody').querySelector('[data-k=sb]').value,
          out = $('schSim');
        if (!out) return;
        if (!a) {
          out.innerHTML = '';
          return;
        }
        const A = dn(a),
          lim = schLastDay(set, A);
        if (!b || dn(b) < A) {
          out.innerHTML =
            lim == null || lim < A
              ? `<div class="dbox w"><b>Não dá para entrar em ${esc(fd(a))}</b><p>Nesse dia você já teria 90 dias usados nos últimos 180.</p></div>`
              : `<div class="dbox"><b>Entrando em ${esc(fd(a))}</b><p>Pode ficar até ${esc(fd(ds(lim)))} sem sair (${lim - A + 1} dias).</p></div>`;
          return;
        }
        const B = dn(b);
        const s2 = new Set(set);
        for (let d = A; d <= B; d++) s2.add(d);
        let pk = 0,
          bad = null;
        for (let d = A; d <= Math.max(B, lastEnd); d++) {
          const u = used(s2, d);
          pk = Math.max(pk, u);
          if (u > 90 && bad == null) bad = d;
        }
        out.innerHTML =
          bad == null
            ? `<div class="dbox ok"><b>Cabe no limite</b><p>${B - A + 1} dias no Schengen, com pico de ${pk} dias. ${lim != null && lim > B ? `Dá para ficar até ${esc(fd(ds(lim)))} entrando nessa data.` : ''}</p></div>`
            : `<div class="dbox w"><b>Passa do limite em ${esc(fd(ds(bad)))}</b><p>O pico chega a ${pk} dias. ${lim != null && lim >= A ? `Entrando em ${esc(fd(a))}, o máximo é ficar até ${esc(fd(ds(lim)))}.` : 'Nessa data você já não pode entrar.'}</p></div>`;
      }
    });
    if (document.activeElement) document.activeElement.blur();
  }
  /* ---------- documentos da viagem (aba Mala) ---------- */
  const docsOf = tr => {
    tr.docs = tr.docs || {};
    const D = tr.docs;
    D.done = D.done || {};
    D.where = D.where || {};
    D.hide = D.hide || [];
    D.custom = D.custom || [];
    return D;
  };
  function docList() {
    const tr = trip(),
      D = docsOf(tr),
      st = stopsSorted();
    const L = [];
    const schStops = st.filter(x => x.sch);
    const lastSch = schStops.length ? Math.max(...schStops.map(x => dn(x.end))) : null;
    L.push({
      key: 'passaporte',
      name: 'Passaporte',
      sub: lastSch
        ? 'Precisa valer até pelo menos ' + fd(ds(lastSch + 92))
        : 'Confira a validade antes de sair',
      why: 'É o documento principal da viagem e o que é conferido na entrada e na saída de cada país.',
      tip: lastSch
        ? `No Schengen, ele precisa valer pelo menos 3 meses depois da saída do bloco (sua última data no Schengen é ${fd(ds(lastSch))}) e ter sido emitido há menos de 10 anos. Leve também uma foto da página de dados salva no celular.`
        : 'Leve também uma foto da página de dados salva no celular, separada do passaporte.'
    });
    if (schStops.length)
      L.push({
        key: 'seguro',
        name: 'Seguro viagem',
        sub: 'Cobertura mínima de € 30 mil · Schengen',
        why: 'Os países do Espaço Schengen exigem seguro com cobertura médica de pelo menos € 30 mil, e ele pode ser pedido na imigração.',
        tip: 'Confira se cobre todos os dias e todos os países do roteiro, e guarde a apólice em PDF no celular.'
      });
    const seen = new Set();
    st.forEach(x => {
      const v = visaOf(x.cc);
      if (!v || !'AEV'.includes(v.cat) || seen.has(v.cc)) return;
      seen.add(v.cc);
      const c = countryName(v.cc);
      L.push({
        key: 'visa:' + v.cc,
        visa: v.cc,
        name: v.cat === 'A' ? 'Autorização eletrônica' : v.cat === 'E' ? 'Visto online' : 'Visto',
        sub: c + ' · até ' + fd(x.start),
        why:
          (v.cat === 'A'
            ? `${c}: brasileiros precisam de autorização eletrônica para entrar.`
            : v.cat === 'E'
              ? `${c} pede visto para brasileiros, e o pedido é feito online.`
              : `${c} exige visto tirado antes da viagem.`) + (v.note ? ' ' + v.note + '.' : ''),
        tip:
          v.cat === 'V'
            ? 'O pedido costuma ser feito no consulado e pode levar semanas. Comece com antecedência.'
            : 'Faça pelo site ou app oficial do governo e use o mesmo passaporte da viagem. Evite sites intermediários que cobram taxas a mais.'
      });
    });
    const rgC = [
      ...new Set(
        st
          .map(x => visaOf(x.cc))
          .filter(v => v && v.cat === 'R')
          .map(v => countryName(v.cc))
      )
    ];
    if (rgC.length)
      L.push({
        key: 'rg',
        name: 'RG',
        sub: 'Emitido há menos de 10 anos',
        why: `${rgC.join(', ')} ${rgC.length > 1 ? 'aceitam' : 'aceita'} a entrada de brasileiros só com o RG.`,
        tip: 'O passaporte também serve. Se for usar o RG, leve o documento físico e em bom estado.'
      });
    if (S.stays.length)
      L.push({
        key: 'hosp',
        name: 'Comprovantes de hospedagem',
        sub: S.stays.length + (S.stays.length === 1 ? ' reserva' : ' reservas') + ' no roteiro',
        why: 'A imigração pode perguntar onde você vai ficar, principalmente na entrada do Schengen e do Reino Unido.',
        tip: 'Salve as confirmações em PDF ou print no celular, com nome, endereço e datas visíveis.'
      });
    const lastLeg = [...S.legs].sort((a, b) => dn(b.date) - dn(a.date))[0];
    if (lastLeg)
      L.push({
        key: 'volta',
        name: 'Passagem de volta',
        sub: lastLeg.to + ' · ' + fd(lastLeg.date),
        why: 'Comprova que você vai sair dos países que visita dentro do prazo permitido.',
        tip: 'Deixe o bilhete salvo offline no celular.'
      });
    if (schStops.length)
      L.push({
        key: 'renda',
        name: 'Comprovante financeiro',
        sub: 'Extrato ou cartões',
        why: 'Na entrada do Schengen podem pedir comprovação de que você tem dinheiro para se manter durante a viagem.',
        tip: 'Leve um extrato recente e os cartões internacionais. O valor exigido varia de país para país.'
      });
    D.custom.forEach(c =>
      L.push({
        key: 'c:' + c.id,
        custom: c,
        name: c.name,
        sub: c.note || '',
        why: '',
        tip: c.note || ''
      })
    );
    return L.filter(d => !D.hide.includes(d.key));
  }
  const docDone = d => (d.visa ? visaDone(d.visa) : !!docsOf(trip()).done[d.key]);
  function setDocDone(key, on) {
    const tr = trip(),
      D = docsOf(tr);
    if (key.startsWith('visa:')) {
      const cc = key.slice(5);
      tr.visaOk = tr.visaOk || {};
      if (on) tr.visaOk[cc] = true;
      else delete tr.visaOk[cc];
    } else if (on) D.done[key] = true;
    else delete D.done[key];
  }
  function renderDocs() {
    const D = docsOf(trip()),
      L = docList();
    const n = L.filter(docDone).length;
    $('mProg').innerHTML =
      `<div class="d" style="font-size:30px">${n} <span style="font-size:16px;color:var(--mute);font-family:Inter,sans-serif;font-weight:500">de ${L.length} documentos prontos</span></div><div class="bar" style="height:6px"><i style="height:6px;width:${L.length ? (n / L.length) * 100 : 0}%"></i></div>`;
    $('mSum').innerHTML =
      '<p class="mute" style="font-size:14px">A lista se monta pelo seu roteiro. Toque num documento para ver por que levar e anotar onde ele está.</p>';
    $('mSug').innerHTML = D.hide.length
      ? `<button class="lnk" id="dShow" style="color:var(--mute);align-self:flex-start">Mostrar ${D.hide.length} removido${D.hide.length > 1 ? 's' : ''}</button>`
      : '';
    $('mCats').innerHTML = `<div class="docs">${L.map(d => {
      const ok = docDone(d),
        where = D.where[d.key];
      return `<div class="doc ${ok ? 'done' : ''}"><input type="checkbox" data-dtog="${esc(d.key)}" ${ok ? 'checked' : ''} aria-label="${esc(d.name)} pronto"><button class="dbody" data-dopen="${esc(d.key)}"><span class="dn">${esc(d.name)}</span>${d.sub ? `<span class="ds${!ok && d.visa ? ' w' : ''}">${esc(d.sub)}</span>` : ''}${where ? `<span class="ds">Onde: ${esc(where)}</span>` : ''}</button><button class="dgo" data-dopen="${esc(d.key)}" aria-label="Detalhes de ${esc(d.name)}">›</button></div>`;
    }).join('')}</div><button class="madd" id="dAdd">+ Adicionar documento</button>`;
  }
  function openDoc(key) {
    const d = docList().find(x => x.key === key);
    if (!d) return;
    const tr = trip(),
      D = docsOf(tr);
    openDlg({
      sub: 'Documentos',
      title: d.name,
      body:
        (d.sub ? `<p class="mute" style="margin:-6px 0 0">${esc(d.sub)}</p>` : '') +
        (d.why ? `<div class="dbox w"><b>Por que levar</b><p>${esc(d.why)}</p></div>` : '') +
        (d.tip && !d.custom ? `<div class="dbox"><b>Dica</b><p>${esc(d.tip)}</p></div>` : '') +
        (d.custom
          ? `<div class="grid">${fld('name', 'Documento', d.custom.name, { req: 1, full: 1 })}${fld('note', 'Observação', d.custom.note || '', { full: 1, ph: 'Opcional' })}</div>`
          : '') +
        `<div class="grid">${fld('where', 'Onde está', D.where[key] || '', { full: 1, ph: 'Ex.: Arquivos do iPhone, pasta azul na mochila' })}</div>` +
        sw('done', 'Pronto', docDone(d)),
      onSave: () => {
        const w = String(val('where') || '').trim();
        if (w) D.where[key] = w;
        else delete D.where[key];
        if (d.custom) {
          d.custom.name = val('name');
          d.custom.note = val('note');
        }
        setDocDone(key, val('done'));
      },
      onDel: () => {
        if (d.custom) D.custom.splice(D.custom.indexOf(d.custom), 1);
        else D.hide.push(key);
        delete D.where[key];
      }
    });
  }
  function addDoc() {
    const D = docsOf(trip());
    openDlg({
      sub: 'Documentos',
      title: 'Novo documento',
      body: `<div class="grid">${fld('name', 'Documento', '', { req: 1, full: 1, ph: 'Ex.: Carteira de vacinação' })}${fld('note', 'Observação', '', { full: 1, ph: 'Opcional' })}${fld('where', 'Onde está', '', { full: 1, ph: 'Opcional' })}</div>`,
      ok: 'Adicionar',
      onSave: () => {
        const c = { id: uid('d'), name: val('name'), note: val('note') };
        D.custom.push(c);
        const w = String(val('where') || '').trim();
        if (w) D.where['c:' + c.id] = w;
      }
    });
  }
  function renderMala() {
    const M = S.mala;
    if (malaWho >= M.people.length) malaWho = 0;
    const its = M.items.filter(i => i.who === malaWho);
    const done = its.filter(i => i.done).length;
    $('mWho').style.gridTemplateColumns = `repeat(${M.people.length + 1},minmax(0,1fr))`;
    $('mWho').innerHTML =
      `<button data-mwho="-1" aria-pressed="${malaWho === -1}">Documentos</button>` +
      M.people
        .map(
          (p, i) => `<button data-mwho="${i}" aria-pressed="${i === malaWho}">${esc(p)}</button>`
        )
        .join('');
    $('mWhoD').innerHTML =
      `<button class="chip" data-mwho="-1" aria-pressed="${malaWho === -1}">Documentos</button>` +
      M.people
        .map(
          (p, i) =>
            `<button class="chip" data-mwho="${i}" aria-pressed="${i === malaWho}">${esc(p)}</button>`
        )
        .join('') +
      '<button class="chip" id="mAddP" style="border-style:dashed">+ Mala</button>';
    $('mAdd').textContent = malaWho === -1 ? 'Novo documento' : 'Novo item';
    if (malaWho === -1) {
      renderDocs();
      return;
    }
    $('mProg').innerHTML =
      `<div class="d" style="font-size:30px">${done} <span style="font-size:16px;color:var(--mute);font-family:Inter,sans-serif;font-weight:500">de ${its.length} ${its.length === 1 ? 'item' : 'itens'} na mala</span></div><div class="bar" style="height:6px"><i style="height:6px;width:${its.length ? (done / its.length) * 100 : 0}%"></i></div>`;
    const cats = [
      ...MCATS,
      ...new Set(its.map(i => i.cat).filter(c => c && !MCATS.includes(c)))
    ].filter(c => its.some(i => i.cat === c));
    $('mSum').innerHTML = cats
      .map(c => {
        const ci = its.filter(i => i.cat === c);
        return `<div class="row"><span>${c}</span><span class="r">${ci.filter(i => i.done).length} de ${ci.length}</span></div>`;
      })
      .join('');
    const have = new Set(its.map(i => norm(i.text)));
    const coldStops = stopsSorted().filter(
      s =>
        dn(s.end) > TODAY &&
        COLD.includes(String(s.cc).toUpperCase()) &&
        [10, 11, 0, 1, 2].includes(new Date(dn(s.start) * 864e5).getUTCMonth())
    );
    const sc = coldStops.length ? SUG_COLD.filter(x => !have.has(norm(x))) : [],
      sb = SUG_BASE.filter(x => !have.has(norm(x)));
    const names = [...new Set(coldStops.map(s => s.name))];
    $('mSug').innerHTML =
      (sc.length
        ? `<div class="sug"><div class="h">Para o frio de ${esc(
            names
              .slice(0, 3)
              .join(' e ')
              .replace(/ e (?=.* e )/, ', ')
          )}</div><div class="chips">${sc.map(x => `<button class="sg" data-sug="${esc(x)}" data-scat="__${x === 'Bota impermeável' ? 'Calçados' : 'Roupas'}">+ ${esc(x)}</button>`).join('')}</div></div>`
        : '') +
      (sb.length
        ? `<div class="sug n"><div class="h">Costuma fazer falta</div><div class="chips">${sb.map(x => `<button class="sg" data-sug="${esc(x)}" data-scat="__${/adaptador|power/i.test(x) ? 'Eletrônicos' : 'Outros'}">+ ${esc(x)}</button>`).join('')}</div></div>`
        : '');
    const sec = c => {
      const ci = its.filter(i => i.cat === c);
      const open = !malaClosed.has(c);
      return `<div class="msec"><button class="mh" data-mcat="${esc(c)}" aria-expanded="${open}"><span class="d" style="font-size:19px">${esc(c)}</span><span class="r">${ci.filter(i => i.done).length} de ${ci.length} ${open ? '⌃' : '⌄'}</span></button>${open ? ci.map(i => `<div class="it ${i.done ? 'done' : ''}"><label><input type="checkbox" data-mtog="${esc(i.id)}" ${i.done ? 'checked' : ''}><span>${esc(i.text)}</span></label><span class="stp"><button data-mq="${esc(i.id)}:-1" aria-label="Menos ${esc(i.text)}">−</button><b>${nf(i.qty || 1)}</b><button data-mq="${esc(i.id)}:1" aria-label="Mais ${esc(i.text)}">+</button></span><button class="x" data-mdel="${esc(i.id)}" aria-label="Apagar ${esc(i.text)}">×</button></div>`).join('') : ''}</div>`;
    };
    const half = Math.ceil(cats.length / 2);
    $('mCats').innerHTML = cats.length
      ? `<div class="mcol">${cats.slice(0, half).map(sec).join('')}</div><div class="mcol">${cats.slice(half).map(sec).join('')}</div>`
      : `<p class="empty">A mala ${malaWho === 2 ? 'compartilhada' : 'de ' + esc(M.people[malaWho])} está vazia. Use "Novo item" ou as sugestões.</p>`;
  }
  function editMalaItem() {
    const M = S.mala;
    openDlg({
      sub: 'Mala',
      title: 'Novo item',
      body:
        `<div class="grid">${fld('text', 'Item', '', { req: 1, full: 1, ph: 'Ex.: Camisetas' })}${fld('qty', 'Quantidade', 1, { t: 'number' })}</div>` +
        picker('cat', MCATS, 'Roupas') +
        '<div class="mute" style="font-size:12px">De quem</div>' +
        picker('who', M.people, M.people[malaWho]),
      ok: 'Adicionar',
      onSave: () => {
        M.items.push({
          id: uid('m'),
          who: Math.max(0, M.people.indexOf(val('who'))),
          cat: val('cat'),
          text: val('text'),
          qty: Math.max(1, val('qty') || 1),
          done: false
        });
      }
    });
  }

  /* ---------- vistos data (passaporte brasileiro) ---------- */
  const SCH = '90 dias a cada 180 · Schengen';
  const VISA_BR = [
    ['AF', 'Afeganistão', 'E', '30 dias', 'Chegada pelo aeroporto de Cabul'],
    ['ZA', 'África do Sul', 'L', '90 dias', ''],
    ['AL', 'Albânia', 'L', '90 dias', ''],
    ['DE', 'Alemanha', 'L', SCH, ''],
    ['AD', 'Andorra', 'L', '90 dias', ''],
    ['AO', 'Angola', 'L', '30 dias', 'Passagem de volta, hospedagem e vacina'],
    ['AG', 'Antígua e Barbuda', 'L', '6 meses', ''],
    ['SA', 'Arábia Saudita', 'V', '', ''],
    ['DZ', 'Argélia', 'V', '', 'Exige certificado de hospedagem'],
    ['AR', 'Argentina', 'R', '', 'Entra só com RG (emitido há menos de 10 anos)'],
    ['AM', 'Armênia', 'L', '180 dias', ''],
    ['AU', 'Austrália', 'E', '', 'Visto de visitante pedido online'],
    ['AT', 'Áustria', 'L', SCH, ''],
    ['AZ', 'Azerbaijão', 'E', '30 dias', ''],
    ['BS', 'Bahamas', 'L', '90 dias', ''],
    ['BH', 'Bahrein', 'C', '14 dias', 'Também por e-visa'],
    ['BD', 'Bangladesh', 'V', '', ''],
    ['BB', 'Barbados', 'L', '6 meses', ''],
    ['BY', 'Belarus', 'L', '90 dias', 'Por ano'],
    ['BE', 'Bélgica', 'L', SCH, ''],
    ['BZ', 'Belize', 'L', '90 dias', ''],
    ['BJ', 'Benin', 'E', '30 dias', 'Vacina obrigatória'],
    ['BO', 'Bolívia', 'R', '', 'Entra só com RG (emitido há menos de 10 anos)'],
    ['BA', 'Bósnia e Herzegovina', 'L', '90 dias', ''],
    ['BW', 'Botsuana', 'L', '90 dias', ''],
    ['BN', 'Brunei', 'V', '', ''],
    ['BG', 'Bulgária', 'L', SCH, ''],
    ['BF', 'Burkina Faso', 'E', '', ''],
    ['BI', 'Burundi', 'C', '30 dias', 'Também por e-visa'],
    ['BT', 'Butão', 'E', '90 dias', 'Taxa diária de turismo'],
    ['CV', 'Cabo Verde', 'L', '30 dias', 'Registro online e taxa aeroportuária'],
    ['KH', 'Camboja', 'C', '30 dias', 'Também por e-visa'],
    ['CM', 'Camarões', 'E', '', 'Vacina obrigatória'],
    [
      'CA',
      'Canadá',
      'V',
      '',
      'eTA só para quem já teve visto canadense ou tem visto americano válido, por via aérea'
    ],
    ['QA', 'Catar', 'L', '90 dias', ''],
    ['KZ', 'Cazaquistão', 'L', '30 dias', ''],
    ['TD', 'Chade', 'E', '', ''],
    ['CL', 'Chile', 'R', '', 'Entra só com RG (emitido há menos de 10 anos)'],
    ['CN', 'China', 'L', '30 dias', 'Isenção temporária até 31/12/2026'],
    ['CY', 'Chipre', 'L', '90 dias', ''],
    ['CO', 'Colômbia', 'R', '', 'Entra só com RG (emitido há menos de 10 anos)'],
    ['KM', 'Comores', 'C', '45 dias', ''],
    ['CG', 'Congo', 'V', '', ''],
    ['KP', 'Coreia do Norte', 'V', '', ''],
    ['KR', 'Coreia do Sul', 'A', '90 dias', 'K-ETA, válido por 3 anos'],
    ['CI', 'Costa do Marfim', 'E', '90 dias', 'Chegada pelo aeroporto de Abidjan'],
    ['CR', 'Costa Rica', 'L', '90 dias', ''],
    ['HR', 'Croácia', 'L', SCH, ''],
    ['CU', 'Cuba', 'E', '90 dias', ''],
    ['DK', 'Dinamarca', 'L', SCH, ''],
    ['DJ', 'Djibuti', 'E', '90 dias', ''],
    ['DM', 'Dominica', 'L', '90 dias', ''],
    ['EG', 'Egito', 'C', '30 dias', 'Também por e-visa'],
    ['SV', 'El Salvador', 'L', '90 dias', ''],
    ['AE', 'Emirados Árabes', 'L', '90 dias', 'Por ano'],
    ['EC', 'Equador', 'R', '', 'Entra só com RG (emitido há menos de 10 anos)'],
    ['ER', 'Eritreia', 'V', '', ''],
    ['SK', 'Eslováquia', 'L', SCH, ''],
    ['SI', 'Eslovênia', 'L', SCH, ''],
    ['ES', 'Espanha', 'L', SCH, ''],
    ['SZ', 'Essuatíni', 'L', '30 dias', ''],
    ['US', 'Estados Unidos', 'V', '', 'Visto de turista pode valer até 10 anos'],
    ['EE', 'Estônia', 'L', SCH, ''],
    ['ET', 'Etiópia', 'C', '90 dias', 'Na chegada só em Adis Abeba; também por e-visa'],
    ['FJ', 'Fiji', 'L', '4 meses', ''],
    ['PH', 'Filipinas', 'L', '59 dias', ''],
    ['FI', 'Finlândia', 'L', SCH, ''],
    ['FR', 'França', 'L', SCH, 'Guiana Francesa tem regra própria'],
    ['GA', 'Gabão', 'E', '90 dias', ''],
    ['GM', 'Gâmbia', 'V', '', ''],
    ['GH', 'Gana', 'E', '', ''],
    ['GE', 'Geórgia', 'L', '1 ano', ''],
    ['GD', 'Granada', 'L', '90 dias', ''],
    ['GR', 'Grécia', 'L', SCH, ''],
    ['GT', 'Guatemala', 'L', '90 dias', ''],
    ['GY', 'Guiana', 'L', '90 dias', ''],
    ['GN', 'Guiné', 'E', '90 dias', ''],
    ['GQ', 'Guiné Equatorial', 'E', '', ''],
    ['GW', 'Guiné-Bissau', 'C', '90 dias', ''],
    ['HT', 'Haiti', 'L', '90 dias', ''],
    ['NL', 'Holanda', 'L', SCH, ''],
    ['HN', 'Honduras', 'L', '90 dias', ''],
    ['HU', 'Hungria', 'L', SCH, ''],
    ['YE', 'Iêmen', 'V', '', ''],
    ['MH', 'Ilhas Marshall', 'C', '90 dias', ''],
    ['SB', 'Ilhas Salomão', 'C', '90 dias', ''],
    ['IN', 'Índia', 'E', '30 dias', ''],
    ['ID', 'Indonésia', 'C', '30 dias', 'Visto na chegada eletrônico (e-VOA)'],
    ['IR', 'Irã', 'L', '15 dias', ''],
    ['IQ', 'Iraque', 'E', '30 dias', ''],
    ['IE', 'Irlanda', 'L', '90 dias', 'Fora do Schengen'],
    ['IS', 'Islândia', 'L', SCH, ''],
    ['IL', 'Israel', 'A', '90 dias', 'ETA-IL'],
    ['IT', 'Itália', 'L', SCH, ''],
    ['JM', 'Jamaica', 'L', '6 meses', ''],
    ['JP', 'Japão', 'L', '90 dias', 'Passaporte biométrico'],
    ['JO', 'Jordânia', 'C', '', 'Também por e-visa'],
    ['KI', 'Kiribati', 'L', '90 dias', ''],
    ['KW', 'Kuwait', 'V', '', ''],
    ['LA', 'Laos', 'C', '30 dias', 'Também por e-visa'],
    ['LS', 'Lesoto', 'E', '', ''],
    ['LV', 'Letônia', 'L', SCH, ''],
    ['LB', 'Líbano', 'C', '30 dias', 'Gratuito'],
    ['LR', 'Libéria', 'C', '90 dias', 'e-VOA'],
    ['LY', 'Líbia', 'E', '', ''],
    ['LI', 'Liechtenstein', 'L', SCH, ''],
    ['LT', 'Lituânia', 'L', SCH, ''],
    ['LU', 'Luxemburgo', 'L', SCH, ''],
    ['MK', 'Macedônia do Norte', 'L', '90 dias', ''],
    ['MG', 'Madagascar', 'C', '90 dias', 'Também por e-visa'],
    ['MY', 'Malásia', 'L', '90 dias', ''],
    ['MW', 'Malawi', 'C', '90 dias', 'Também por e-visa'],
    ['MV', 'Maldivas', 'C', '30 dias', 'Gratuito'],
    ['ML', 'Mali', 'V', '', ''],
    ['MT', 'Malta', 'L', SCH, ''],
    ['MA', 'Marrocos', 'L', '90 dias', ''],
    ['MU', 'Maurício', 'L', '90 dias', ''],
    ['MR', 'Mauritânia', 'E', '30 dias', ''],
    ['MX', 'México', 'E', '180 dias', 'Autorização eletrônica ou visto'],
    ['MM', 'Mianmar', 'E', '28 dias', ''],
    ['FM', 'Micronésia', 'L', '30 dias', ''],
    ['MZ', 'Moçambique', 'C', '30 dias', 'Também por e-visa'],
    ['MD', 'Moldávia', 'L', '90 dias', ''],
    ['MC', 'Mônaco', 'L', SCH, ''],
    ['MN', 'Mongólia', 'L', '90 dias', ''],
    ['ME', 'Montenegro', 'L', '90 dias', ''],
    ['NA', 'Namíbia', 'L', '90 dias', ''],
    ['NR', 'Nauru', 'V', '', ''],
    ['NP', 'Nepal', 'C', '90 dias', 'Também por e-visa'],
    ['NI', 'Nicarágua', 'L', '90 dias', ''],
    ['NE', 'Níger', 'V', '', ''],
    ['NG', 'Nigéria', 'E', '30 dias', ''],
    ['NO', 'Noruega', 'L', SCH, ''],
    ['NZ', 'Nova Zelândia', 'A', '90 dias', 'NZeTA e taxa de turismo'],
    ['OM', 'Omã', 'L', '14 dias', '30 dias com e-visa'],
    ['PW', 'Palau', 'C', '30 dias', 'Gratuito'],
    ['PA', 'Panamá', 'L', '90 dias', ''],
    ['PG', 'Papua-Nova Guiné', 'E', '60 dias', ''],
    ['PK', 'Paquistão', 'E', '90 dias', ''],
    ['PY', 'Paraguai', 'R', '', 'Entra só com RG (emitido há menos de 10 anos)'],
    ['PE', 'Peru', 'R', '', 'Entra só com RG (emitido há menos de 10 anos)'],
    ['PL', 'Polônia', 'L', SCH, ''],
    ['PT', 'Portugal', 'L', SCH, ''],
    ['KE', 'Quênia', 'A', '90 dias', 'eTA com taxa'],
    ['KG', 'Quirguistão', 'L', '30 dias', ''],
    ['GB', 'Reino Unido', 'A', '6 meses', 'ETA pedido online antes da viagem'],
    ['CF', 'República Centro-Africana', 'V', '', ''],
    ['CZ', 'República Tcheca', 'L', SCH, ''],
    ['DO', 'República Dominicana', 'L', '90 dias', ''],
    ['CD', 'RD Congo', 'E', '7 dias', ''],
    ['RO', 'Romênia', 'L', SCH, ''],
    ['RW', 'Ruanda', 'C', '30 dias', 'Também por e-visa'],
    ['RU', 'Rússia', 'L', '90 dias', 'A cada 180 dias'],
    ['WS', 'Samoa', 'C', '90 dias', 'Permissão de entrada na chegada'],
    ['LC', 'Santa Lúcia', 'L', '6 semanas', ''],
    ['KN', 'São Cristóvão e Névis', 'A', '90 dias', ''],
    ['SM', 'San Marino', 'L', SCH, ''],
    ['ST', 'São Tomé e Príncipe', 'L', '15 dias', ''],
    ['VC', 'São Vicente e Granadinas', 'L', '90 dias', ''],
    ['SC', 'Seicheles', 'L', '90 dias', ''],
    ['SN', 'Senegal', 'L', '90 dias', ''],
    ['SL', 'Serra Leoa', 'C', '30 dias', 'Também por e-visa'],
    ['RS', 'Sérvia', 'L', '90 dias', ''],
    ['SG', 'Singapura', 'L', '30 dias', ''],
    ['SY', 'Síria', 'E', '', ''],
    ['SO', 'Somália', 'E', '30 dias', ''],
    ['LK', 'Sri Lanka', 'A', '30 dias', 'ETA online ou visto na chegada'],
    ['SD', 'Sudão', 'V', '', ''],
    ['SS', 'Sudão do Sul', 'E', '', ''],
    ['SE', 'Suécia', 'L', SCH, ''],
    ['CH', 'Suíça', 'L', SCH, ''],
    ['SR', 'Suriname', 'L', '90 dias', 'Taxa de entrada paga online'],
    ['TH', 'Tailândia', 'L', '90 dias', ''],
    ['TJ', 'Tajiquistão', 'L', '30 dias', ''],
    ['TZ', 'Tanzânia', 'C', '90 dias', 'Também por e-visa'],
    ['TL', 'Timor-Leste', 'C', '30 dias', ''],
    ['TG', 'Togo', 'E', '15 dias', ''],
    ['TO', 'Tonga', 'C', '31 dias', ''],
    ['TT', 'Trinidad e Tobago', 'L', '90 dias', ''],
    ['TN', 'Tunísia', 'L', '90 dias', ''],
    ['TM', 'Turcomenistão', 'V', '', 'Exige carta-convite'],
    ['TR', 'Turquia', 'L', '90 dias', ''],
    ['TV', 'Tuvalu', 'C', '30 dias', ''],
    ['UA', 'Ucrânia', 'L', '90 dias', ''],
    ['UG', 'Uganda', 'E', '90 dias', ''],
    ['UY', 'Uruguai', 'R', '', 'Entra só com RG (emitido há menos de 10 anos)'],
    ['UZ', 'Uzbequistão', 'L', '30 dias', ''],
    ['VU', 'Vanuatu', 'L', '120 dias', ''],
    ['VA', 'Vaticano', 'L', SCH, ''],
    ['VE', 'Venezuela', 'L', '90 dias', ''],
    ['VN', 'Vietnã', 'E', '90 dias', 'Ilha de Phu Quoc: 30 dias sem visto'],
    ['ZM', 'Zâmbia', 'C', '90 dias', 'Também por e-visa'],
    ['ZW', 'Zimbábue', 'C', '30 dias', 'Também por e-visa']
  ].map(([cc, name, cat, stay, note]) => ({ cc, name, cat, stay, note }));
  const VCAT = {
    L: 'sem visto',
    R: 'sem visto · só RG',
    C: 'visto na chegada',
    A: 'autorização eletrônica',
    E: 'visto online',
    V: 'visto obrigatório'
  };
  const VGROUPS = [
    ['all', 'Todos', () => true],
    ['free', 'Sem visto', v => 'LR'.includes(v.cat)],
    ['arr', 'Visto na chegada', v => v.cat === 'C'],
    ['eta', 'Autorização eletrônica', v => v.cat === 'A'],
    ['ev', 'Visto online', v => v.cat === 'E'],
    ['req', 'Visto obrigatório', v => v.cat === 'V']
  ];
  const PASSPORTS = [['BR', 'Brasil']];
  const visaDone = cc => {
    const t = trip();
    return !!(t && t.visaOk && t.visaOk[String(cc || '').toUpperCase()]);
  };
  const visaOf = cc =>
    S.passport === 'BR' ? VISA_BR.find(v => v.cc === String(cc || '').toUpperCase()) || null : null;
  const vKind = c => (c === 'V' ? 'w' : 'LR'.includes(c) ? 'ok' : 'mid');
  const vShort = v =>
    v
      ? VCAT[v.cat] + (v.stay ? ' · ' + (v.stay === SCH ? 'Schengen' : v.stay) : '')
      : 'sem informação';
  let vFilter = 'all',
    vQuery = '';

  /* ---------- navigation ---------- */
  const ICON = {
    home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>',
    roteiro:
      '<circle cx="6" cy="5" r="2"/><circle cx="18" cy="19" r="2"/><path d="M6 7v4a4 4 0 0 0 4 4h4a4 4 0 0 1 4 4"/>',
    vistos:
      '<rect x="5" y="3" width="14" height="18" rx="2"/><circle cx="12" cy="10" r="3"/><path d="M9 17h6"/>',
    mala: '<rect x="4" y="7" width="16" height="13" rx="2"/><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2"/><path d="M4 12h16"/>',
    plano: '<path d="M12 3v18"/><path d="M17 7H9.5a3 3 0 0 0 0 6h5a3 3 0 0 1 0 6H6"/>',
    custos: '<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18M16 15h2"/>'
  };
  const VIEWS = [
    ['home', 'Home'],
    ['roteiro', 'Roteiro'],
    ['vistos', 'Vistos'],
    ['plano', 'Plano'],
    ['custos', 'Custos'],
    ['mala', 'Mala']
  ];
  const svg = (k, s) =>
    `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[k]}</svg>`;
  $('side').innerHTML =
    '<button class="tripbtn" id="tripSide"></button>' +
    VIEWS.map(([k, l]) => `<a class="nav" href="#${k}">${svg(k, 20)}${l}</a>`).join('') +
    '<div class="grow"></div><button class="btn" id="install" hidden>Instalar no Mac</button><p class="saved" id="saved"></p>';
  $('tabs').innerHTML = VIEWS.map(([k, l]) => `<a href="#${k}">${svg(k, 22)}${l}</a>`).join('');
  function route() {
    let h = location.hash.slice(1);
    if (h === 'hoje') h = 'home';
    if (h === 'listas') h = 'mala';
    if (h === 'gastos') h = 'custos';
    const v = VIEWS.some(x => x[0] === h) ? h : 'home';
    VIEWS.forEach(([k]) => ($('v-' + k).hidden = k !== v));
    document.querySelectorAll('.nav,.tabs a').forEach(a => {
      if (a.getAttribute('href') === '#' + v) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
  }
  addEventListener('hashchange', () => {
    route();
    scrollTo(0, 0);
  });

  /* ---------- model ---------- */
  const COUNTRY = {
    ES: 'Espanha',
    AL: 'Albânia',
    TR: 'Turquia',
    HU: 'Hungria',
    AT: 'Áustria',
    EE: 'Estônia',
    FI: 'Finlândia',
    FR: 'França',
    MA: 'Marrocos',
    PT: 'Portugal',
    DE: 'Alemanha',
    IT: 'Itália',
    NL: 'Holanda',
    BR: 'Brasil',
    GB: 'Reino Unido'
  };
  const countryName = cc => {
    const v = VISA_BR.find(x => x.cc === String(cc).toUpperCase());
    return v ? v.name : COUNTRY[String(cc).toUpperCase()] || String(cc).toUpperCase();
  };
  const stopsSorted = () => sortBy(S.stops, s => dn(s.start) * 10 + (s.sub ? 1 : 0));
  function stopAt(d) {
    const c = S.stops.filter(s => dn(s.start) <= d && d < dn(s.end));
    return sortBy(c, s => dn(s.end) - dn(s.start))[0] || null;
  }
  const legIn = s =>
    S.legs.find(l => same(l.to, s.name) && Math.abs(dn(l.date) - dn(s.start)) <= 1);
  const legOut = s =>
    S.legs.find(l => same(l.from, s.name) && Math.abs(dn(l.date) - dn(s.end)) <= 1);
  function stayStop(h) {
    const m = S.stops.filter(s => same(s.name, h.city));
    if (m.length) return sortBy(m, s => Math.abs(dn(s.start) - dn(h.start)))[0];
    return stopAt(dn(h.start));
  }
  const staysOf = s =>
    sortBy(
      S.stays.filter(h => stayStop(h) === s),
      h => dn(h.start)
    );
  function schDays() {
    const set = new Set();
    for (const s of S.stops) if (s.sch) for (let d = dn(s.start); d <= dn(s.end); d++) set.add(d);
    return set;
  }
  function used(set, day) {
    let c = 0;
    for (let d = day - 179; d <= day; d++) if (set.has(d)) c++;
    return c;
  }
  function missOf(s) {
    const st = stopsSorted();
    const m = [];
    if (dn(s.end) <= TODAY) return m;
    if (dn(s.start) >= TODAY && st[0] !== s && !legIn(s)) m.push('chegada');
    if (!staysOf(s).length) m.push('hospedagem');
    if (!legOut(s)) m.push('saída');
    const i = legIn(s);
    if (i && !i.time && dn(i.date) >= TODAY) m.push('horário');
    return m;
  }
  function pendencias() {
    const A = [];
    const st = stopsSorted();
    if (!st.length) return A;
    const first = dn(st[0].start),
      last = Math.max(...st.map(s => dn(s.end)));
    let run = null;
    const flush = () => {
      if (run) {
        const s = stopAt(run.a);
        A.push({
          d: run.a,
          t: `Hospedagem${s ? ' em ' + s.name : ''}`,
          r: run.a === run.b ? fd(ds(run.a)) : fr(ds(run.a), ds(run.b + 1)),
          act: 'stay',
          p: { city: s ? s.name : '', start: ds(run.a), end: ds(run.b + 1) }
        });
        run = null;
      }
    };
    for (let d = Math.max(TODAY, first); d < last; d++) {
      const ok = S.stays.some(h => dn(h.start) <= d && d < dn(h.end));
      if (!ok) {
        if (run && run.b === d - 1) run.b = d;
        else {
          flush();
          run = { a: d, b: d };
        }
      } else flush();
    }
    flush();
    st.forEach((s, i) => {
      if (i > 0 && dn(s.start) >= TODAY && !legIn(s)) {
        const prev = stopAt(dn(s.start) - 1);
        A.push({
          d: dn(s.start),
          t: `Chegada em ${s.name}`,
          r: fd(s.start),
          act: 'leg',
          p: { from: prev && prev !== s ? prev.name : '', to: s.name, date: s.start }
        });
      }
      if (dn(s.end) >= TODAY && !legOut(s)) {
        const nx = s.sub
          ? stopAt(dn(s.end))
          : S.stops.find(x => x !== s && !x.sub && dn(x.start) === dn(s.end));
        A.push({
          d: dn(s.end),
          t: s.sub && nx && nx !== s ? `Volta de ${s.name}` : `Saída de ${s.name}`,
          r: fd(s.end),
          act: 'leg',
          p: { from: s.name, to: nx && nx !== s ? nx.name : '', date: s.end }
        });
      }
    });
    S.legs
      .filter(l => dn(l.date) >= TODAY && !l.time)
      .forEach(l =>
        A.push({
          d: dn(l.date),
          t: `Horário: ${String(l.type).toLowerCase()} para ${l.to}`,
          r: fd(l.date),
          act: 'editLeg',
          id: l.id
        })
      );
    S.legs
      .filter(l => dn(l.date) >= TODAY && l.booked === false)
      .forEach(l =>
        A.push({
          d: dn(l.date),
          t: `Comprar ${String(l.type).toLowerCase()} para ${l.to}`,
          r: fd(l.date),
          act: 'editLeg',
          id: l.id
        })
      );
    S.stays
      .filter(h => dn(h.end) > TODAY && h.booked === false)
      .forEach(h =>
        A.push({
          d: dn(h.start),
          t: `Reservar hospedagem em ${h.city}`,
          r: fd(h.start),
          act: 'editStay',
          id: h.id
        })
      );
    const seen = new Set();
    st.filter(s => dn(s.end) > TODAY).forEach(s => {
      const v = visaOf(s.cc);
      if (!v || seen.has(v.cc)) return;
      seen.add(v.cc);
      if ('AEV'.includes(v.cat) && !visaDone(v.cc))
        A.push({
          d: dn(s.start),
          t: `${v.cat === 'A' ? 'Autorização eletrônica' : 'Visto'} para ${v.name}`,
          r: fd(s.start),
          act: 'go',
          to: 'vistos'
        });
    });
    const set = schDays();
    let peak = 0;
    for (let d = TODAY; d <= last; d++) peak = Math.max(peak, used(set, d));
    if (peak > 90)
      A.push({
        d: TODAY,
        t: `Schengen passa de 90 dias (${peak})`,
        r: 'roteiro',
        act: 'go',
        to: 'roteiro'
      });
    return sortBy(A, a => a.d);
  }
  const pendAttrs = a =>
    a.act === 'stay' || a.act === 'leg'
      ? `data-act="${a.act}" data-p="${esc(JSON.stringify(a.p))}"`
      : a.act === 'editLeg'
        ? `data-leg="${esc(a.id)}"`
        : a.act === 'editStay'
          ? `data-stay="${esc(a.id)}"`
          : `data-go="${a.to}"`;

  /* ---------- money ---------- */
  const rateOf = c => (c === 'BRL' ? 1 : +S.plan.rates[c] || 0);
  const conv = (a, f, t) => {
    const rf = rateOf(f),
      rt = rateOf(t);
    return rf && rt ? (a * rf) / rt : NaN;
  };
  function planCalc() {
    const P = S.plan;
    const saved = (+P.base || 0) + sum(P.deposits, d => d.amt);
    const remaining = Math.max(0, (+P.goal || 0) - saved);
    let months = 1;
    if (P.target) {
      const t = new Date(dn(P.target) * 864e5);
      months = Math.max(
        1,
        t.getUTCFullYear() * 12 + t.getUTCMonth() - (NOW.getFullYear() * 12 + NOW.getMonth())
      );
    }
    return {
      saved,
      remaining,
      months,
      monthly: remaining / months,
      pct: P.goal ? Math.min(100, (saved / P.goal) * 100) : 0
    };
  }
  const ym = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');

  /* ---------- dialog ---------- */
  let dlgSave = null,
    dlgDel = null,
    dlgLive = null;
  function openDlg({
    sub = '',
    title,
    body,
    onSave,
    onDel,
    ok = 'Salvar',
    cancel = 'Cancelar',
    view = false,
    live
  }) {
    $('dlgForm').classList.toggle('viewonly', !!view);
    $('dCancel').textContent = cancel;
    $('dlgSub').textContent = sub;
    $('dlgBar').textContent = sub;
    $('dlgTitle').textContent = title;
    $('dlgBody').innerHTML = body;
    $('dDel').hidden = !onDel;
    $('dOk').hidden = !onSave;
    $('dOk').textContent = ok;
    dlgSave = onSave;
    dlgDel = onDel;
    dlgLive = live || null;
    $('dlg').showModal();
    dlgLive && dlgLive();
  }
  const val = k => {
    const i = $('dlgBody').querySelector(`[data-k="${k}"]`);
    if (!i) return undefined;
    if (i.getAttribute('role') === 'switch') return i.getAttribute('aria-checked') === 'true';
    if (i.dataset.pick != null) return i.dataset.pick;
    return i.type === 'number' ? (i.value === '' ? 0 : +i.value) : i.value.trim();
  };
  const fld = (k, l, v, o = {}) =>
    `<label class="${o.full ? 'full' : ''}">${esc(l)}<input data-k="${k}" type="${o.t || 'text'}" ${o.t === 'number' ? 'step="any" min="0" inputmode="decimal"' : ''} ${o.req ? 'required' : ''} placeholder="${esc(o.ph || '')}" value="${esc(v ?? '')}"></label>`;
  const picker = (k, opts, cur) =>
    `<div class="chips" data-k="${k}" data-pick="${esc(cur)}">${opts.map(o => `<button type="button" class="chip" data-opt="${esc(o)}" aria-pressed="${o === cur}">${esc(o)}</button>`).join('')}</div>`;
  const sw = (k, l, on) =>
    `<div class="tg"><span>${esc(l)}</span><button type="button" class="sw" role="switch" data-k="${k}" aria-checked="${!!on}" aria-label="${esc(l)}"></button></div>`;
  $('dlgBody').addEventListener('click', e => {
    if (e.target.closest('#dataExp')) {
      $('dlg').close();
      setTimeout(exportData, 0);
      return;
    }
    if (e.target.closest('#dataImp')) {
      $('dlg').close();
      setTimeout(importData, 0);
      return;
    }
    const rm = e.target.closest('[data-mrm]');
    if (rm) {
      $('dlg').close();
      setTimeout(() => delMala(+rm.dataset.mrm), 0);
      return;
    }
    if (e.target.closest('#mAddP3')) {
      $('dlg').close();
      setTimeout(addMala, 0);
      return;
    }
    const xl = e.target.closest('[data-xleg],[data-xstay]');
    if (xl) {
      $('dlg').close();
      setTimeout(
        () => (xl.dataset.xleg ? editLeg(xl.dataset.xleg) : editStay(xl.dataset.xstay)),
        0
      );
      return;
    }
    const tc = e.target.closest('[data-trip]');
    if (tc) {
      S.tripId = tc.dataset.trip;
      sel = null;
      malaWho = 0;
      $('dlg').close();
      save();
      render();
      return;
    }
    if (e.target.closest('#newTrip')) {
      $('dlg').close();
      setTimeout(newTrip, 0);
      return;
    }
    const et = e.target.closest('[data-tripedit]');
    if (et) {
      $('dlg').close();
      setTimeout(() => editTrip(et.dataset.tripedit), 0);
      return;
    }
    const o = e.target.closest('[data-opt]');
    if (o) {
      const g = o.closest('[data-pick]');
      g.dataset.pick = o.dataset.opt;
      g.querySelectorAll('[data-opt]').forEach(b => b.setAttribute('aria-pressed', b === o));
      const other = $('dlgBody').querySelector('[data-k=name]');
      if (g.dataset.k === 'plat' && other && o.dataset.opt !== 'Outro') other.value = o.dataset.opt;
      dlgLive && dlgLive();
      return;
    }
    const s = e.target.closest('.sw');
    if (s) {
      s.setAttribute('aria-checked', s.getAttribute('aria-checked') !== 'true');
    }
  });
  $('dlgBody').addEventListener('input', () => dlgLive && dlgLive());
  $('dlgForm').addEventListener('submit', e => {
    e.preventDefault();
    if (!dlgSave) return;
    const st = $('dlgBody').querySelector('[data-k=start]'),
      en = $('dlgBody').querySelector('[data-k=end]');
    if (st && en && st.value && en.value && dn(en.value) < dn(st.value)) {
      en.setCustomValidity('Precisa ser depois da data de início');
      en.reportValidity();
      en.oninput = () => en.setCustomValidity('');
      return;
    }
    if (dlgSave() === false) return;
    $('dlg').close();
    save();
    render();
  });
  $('dCancel').onclick = () => $('dlg').close();
  $('dBack').onclick = () => $('dlg').close();
  $('dDel').onclick = () => {
    $('dlg').close();
    dlgDel && dlgDel();
    save();
    render();
  };

  const TYPES = ['Voo', 'Trem', 'Ônibus', 'Barco', 'Carro', 'Outro'],
    PLATS = ['Airbnb', 'Booking', 'Hostel', 'Worldpackers', 'Outro'];
  function editLeg(id, preset = {}) {
    const o = id ? S.legs.find(x => x.id === id) : null;
    const v = o || {
      type: 'Voo',
      from: '',
      to: '',
      date: ds(TODAY),
      time: '',
      co: '',
      ref: '',
      price: 0,
      booked: true,
      ...preset
    };
    const ctx =
      v.to && !v.from
        ? `Chegada em ${v.to}`
        : v.from && !v.to
          ? `Saída de ${v.from}`
          : v.from && v.to
            ? `${v.from} → ${v.to}`
            : '';
    openDlg({
      sub: ctx,
      title: o ? 'Editar deslocamento' : 'Como você vai?',
      body:
        picker('type', TYPES, v.type || 'Voo') +
        `<div class="grid">${fld('from', 'De', v.from, { req: 1, ph: 'Cidade' })}${fld('to', 'Para', v.to, { req: 1, ph: 'Para onde?' })}${fld('date', 'Data', v.date, { t: 'date', req: 1 })}${fld('time', 'Horário', v.time, { t: 'time' })}${fld('co', 'Empresa', v.co, { full: 1, ph: 'Ex.: Ryanair' })}${fld('ref', 'Código da reserva', v.ref, { ph: 'Opcional' })}${fld('price', 'Valor (R$)', v.price || '', { t: 'number', ph: '0' })}</div>` +
        sw('booked', 'Já comprado', v.booked !== false) +
        '<p class="mute" style="font-size:13px">Se ainda não comprou, ele fica nas pendências até você marcar.</p>',
      onSave: () => {
        const n = {
          type: val('type'),
          from: val('from'),
          to: val('to'),
          date: val('date'),
          time: val('time'),
          co: val('co'),
          ref: val('ref'),
          price: val('price'),
          booked: val('booked')
        };
        if (o) Object.assign(o, n);
        else S.legs.push({ id: uid('l'), ...n });
      },
      onDel: o ? () => S.legs.splice(S.legs.indexOf(o), 1) : null
    });
  }
  function editStay(id, preset = {}) {
    const o = id ? S.stays.find(x => x.id === id) : null;
    const v = o || {
      city: '',
      name: 'Airbnb',
      start: ds(TODAY),
      end: ds(TODAY + 3),
      address: '',
      link: '',
      price: 0,
      booked: true,
      ...preset
    };
    const pl = PLATS.includes(v.name) ? v.name : v.name ? 'Outro' : 'Airbnb';
    openDlg({
      sub: v.city,
      title: o ? 'Editar hospedagem' : 'Onde você vai ficar?',
      body:
        picker('plat', PLATS, pl) +
        `<div class="grid">${fld('city', 'Cidade', v.city, { req: 1 })}${fld('name', 'Nome do lugar', v.name, { ph: 'Ex.: Riad Dar Zaman' })}${fld('start', 'Check-in', v.start, { t: 'date', req: 1 })}${fld('end', 'Check-out', v.end, { t: 'date', req: 1 })}</div><div class="info" id="nInfo"></div><div class="grid">${fld('address', 'Endereço', v.address, { full: 1, ph: 'Rua, bairro' })}${fld('link', 'Link da reserva', v.link, { full: 1, ph: 'https://' })}${fld('price', 'Valor total (R$)', v.price || '', { t: 'number', ph: '0' })}<label>Por noite<input id="perN" disabled></label></div>` +
        sw('booked', 'Já reservado', v.booked !== false),
      live: () => {
        const a = val('start'),
          b = val('end'),
          n = a && b ? nights(a, b) : 0;
        const stp = S.stops.find(s => same(s.name, val('city')));
        const cover = stp && dn(a) <= dn(stp.start) && dn(b) >= dn(stp.end);
        $('nInfo').className = 'info' + (cover || !stp ? '' : ' w');
        $('nInfo').innerHTML =
          `<span>${n} noite${n === 1 ? '' : 's'}</span><span>${stp ? (cover ? 'cobre toda a estadia' : `a parada vai de ${fr(stp.start, stp.end)}`) : ''}</span>`;
        const p = +($('dlgBody').querySelector('[data-k=price]').value || 0);
        $('perN').value = n && p ? brl(p / n) : '—';
      },
      onSave: () => {
        const lk = val('link');
        if (lk && !safeUrl(lk)) {
          const i = $('dlgBody').querySelector('[data-k=link]');
          i.setCustomValidity('Use um endereço que comece com https://');
          i.reportValidity();
          i.oninput = () => i.setCustomValidity('');
          return false;
        }
        const n = {
          city: val('city'),
          name: val('name') || val('plat'),
          start: val('start'),
          end: val('end'),
          address: val('address'),
          link: lk,
          price: val('price'),
          booked: val('booked')
        };
        if (o) Object.assign(o, n);
        else S.stays.push({ id: uid('h'), ...n });
      },
      onDel: o ? () => S.stays.splice(S.stays.indexOf(o), 1) : null
    });
  }
  /* Cidade → país automático: busca na Open-Meteo Geocoding (GeoNames, sem chave). Sem internet ou sem
   resultado, reaproveita paradas antigas com o mesmo nome ou deixa escolher o país numa lista. */
  const SCHCC = new Set(VISA_BR.filter(v => v.stay === SCH).map(v => v.cc));
  const ALLC = (() => {
    const m = new Map();
    VISA_BR.forEach(v => m.set(v.cc, v.name));
    for (const k in COUNTRY) if (!m.has(k)) m.set(k, COUNTRY[k]);
    return [...m].sort((a, b) => a[1].localeCompare(b[1], 'pt'));
  })();
  const flag = cc =>
    /^[A-Z]{2}$/.test(cc)
      ? String.fromCodePoint(...[...cc].map(c => 127397 + c.charCodeAt(0)))
      : '';
  async function geoSearch(q) {
    const out = [],
      seen = new Set();
    const add = o => {
      const k = norm(o.name) + '|' + o.cc;
      if (o.cc && !seen.has(k)) {
        seen.add(k);
        out.push(o);
      }
    };
    S.trips
      .flatMap(t => t.stops || [])
      .filter(s => s.cc && norm(s.name).startsWith(norm(q)))
      .forEach(s => add({ name: s.name, cc: String(s.cc).toUpperCase(), admin: '' }));
    try {
      const r = await getJSON(
        'https://geocoding-api.open-meteo.com/v1/search?count=6&format=json&language=pt&name=' +
          encodeURIComponent(q)
      );
      ((r && r.results) || []).forEach(x =>
        add({
          name: x.name,
          cc: String(x.country_code || '').toUpperCase(),
          admin: x.admin1 || '',
          country: x.country || ''
        })
      );
    } catch (e) {}
    return out.slice(0, 6);
  }
  function editStop(id) {
    const o = id ? S.stops.find(x => x.id === id) : null;
    const l = sortBy(S.stops, s => dn(s.end)).pop();
    const v = o || {
      name: '',
      cc: '',
      start: l ? l.end : ds(TODAY),
      end: ds((l ? dn(l.end) : TODAY) + 7),
      sch: true,
      sub: false,
      note: '',
      obs: ''
    };
    openDlg({
      title: o ? 'Editar parada' : 'Nova parada',
      body:
        `<div class="grid"><div class="full cfield"><label>Cidade<input data-k="name" required autocomplete="off" autocapitalize="words" spellcheck="false" placeholder="Ex.: Lisboa" value="${esc(v.name)}"></label><div class="csug" id="cSug" hidden></div><input type="hidden" data-k="cc" value="${esc(String(v.cc || '').toUpperCase())}"><div class="cinfo" id="cInfo"></div></div>${fld('start', 'Chegada', v.start, { t: 'date', req: 1 })}${fld('end', 'Saída', v.end, { t: 'date', req: 1 })}${fld('note', 'Destaque', v.note, { full: 1, ph: 'Ex.: Réveillon' })}</div>` +
        sw('sch', 'Conta para o Schengen', v.sch) +
        sw('sub', 'Bate-volta dentro de outra parada', v.sub),
      onSave: () => {
        const cc = val('cc');
        if (!cc) {
          cityInfo(true);
          return false;
        }
        const n = {
          name: val('name'),
          cc,
          start: val('start'),
          end: val('end'),
          note: val('note'),
          sch: val('sch'),
          sub: val('sub')
        };
        if (o) Object.assign(o, n);
        else {
          const s = { id: uid('s'), obs: '', ...n };
          S.stops.push(s);
          sel = s.id;
        }
      },
      onDel: o
        ? () => {
            S.stops.splice(S.stops.indexOf(o), 1);
            sel = null;
          }
        : null
    });
    cityWire();
  }
  function setCC(cc, keepSch) {
    const h = $('dlgBody').querySelector('[data-k=cc]');
    h.value = cc || '';
    if (cc && !keepSch) {
      const s = $('dlgBody').querySelector('[data-k=sch]');
      s && s.setAttribute('aria-checked', SCHCC.has(cc));
    }
    cityInfo(false);
  }
  function cityInfo(ask) {
    const cc = val('cc'),
      box = $('cInfo');
    if (!box) return;
    if (cc && !ask) {
      box.innerHTML = `<span>${flag(cc)} <b>${esc(countryName(cc))}</b>${SCHCC.has(cc) ? ' · Schengen' : ''}</span><button type="button" class="lnk" id="cChange">trocar país</button>`;
      return;
    }
    box.innerHTML = `<span${ask ? ' style="color:var(--warn)"' : ''}>${ask ? 'Escolha o país desta cidade' : 'País'}</span><select id="cSel" aria-label="País"><option value="">Selecionar…</option>${ALLC.map(([k, n]) => `<option value="${k}"${k === cc ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select>`;
  }
  function cityWire() {
    const inp = $('dlgBody').querySelector('[data-k=name]'),
      sug = $('cSug');
    let t = 0,
      seq = 0;
    cityInfo(!val('cc') && !!inp.value);
    if (!val('cc') && !inp.value)
      $('cInfo').innerHTML =
        '<span>O país é preenchido sozinho quando você escolhe a cidade.</span>';
    const show = list => {
      if (!list.length) {
        sug.hidden = true;
        return;
      }
      sug.innerHTML = list
        .map(
          (x, i) =>
            `<button type="button" data-geo="${i}"><span>${esc(x.name)}<small>${esc(
              [x.admin, countryName(x.cc)]
                .filter(Boolean)
                .filter((a, j, arr) => arr.indexOf(a) === j)
                .join(' · ')
            )}</small></span><span>${flag(x.cc)}</span></button>`
        )
        .join('');
      sug.hidden = false;
      sug._l = list;
    };
    inp.addEventListener('input', () => {
      clearTimeout(t);
      setCC('', true);
      const q = inp.value.trim();
      if (q.length < 2) {
        sug.hidden = true;
        $('cInfo').innerHTML =
          '<span>O país é preenchido sozinho quando você escolhe a cidade.</span>';
        return;
      }
      $('cInfo').innerHTML = '<span>Procurando…</span>';
      t = setTimeout(async () => {
        const my = ++seq;
        const list = await geoSearch(q);
        if (my !== seq) return;
        show(list);
        const ex = list.find(x => norm(x.name) === norm(inp.value));
        if (ex) setCC(ex.cc);
        else if (!list.length) cityInfo(true);
        else $('cInfo').innerHTML = '<span>Escolha a cidade na lista.</span>';
      }, 350);
    });
    sug.addEventListener('click', e => {
      const b = e.target.closest('[data-geo]');
      if (!b) return;
      const x = sug._l[+b.dataset.geo];
      inp.value = x.name;
      sug.hidden = true;
      setCC(x.cc);
    });
    $('cInfo').addEventListener('click', e => {
      if (e.target.closest('#cChange')) cityInfo(true);
    });
    $('cInfo').addEventListener('change', e => {
      if (e.target.id === 'cSel' && e.target.value) setCC(e.target.value);
    });
  }

  /* ---------- render ---------- */
  let sel = null,
    showPast = false,
    detMobile = false,
    gScope = 'cur',
    cat = 'Comida';
  function render() {
    ensure();
    const st = stopsSorted(),
      first = st[0],
      cur = stopAt(TODAY);
    const legs = sortBy(
      S.legs,
      l => dn(l.date) * 1e4 + (parseInt(String(l.time).replace(':', '')) || 0)
    );
    const next = legs.find(l => dn(l.date) >= TODAY);
    const nye = S.stops.find(s => /r[ée]veillon/i.test(s.note));
    const P = pendencias();

    /* HOME */
    const td = new Date(TODAY * 864e5);
    $('today').textContent =
      SEM[td.getUTCDay()] +
      ', ' +
      fd(ds(TODAY)) +
      (first && TODAY >= dn(first.start)
        ? ' · dia ' + (TODAY - dn(first.start) + 1) + ' da viagem'
        : '');
    $('ppChip').innerHTML =
      svg('vistos', 16) +
      '<span class="ppl">Passaporte: </span>' +
      esc((PASSPORTS.find(p => p[0] === S.passport) || ['', '—'])[1]);
    $('hereLbl').textContent = cur ? 'Você está em' : 'Sua viagem';
    $('city').textContent = cur
      ? cur.name
      : first && TODAY < dn(first.start)
        ? 'Quase lá'
        : trip().name;
    $('cityInfo').textContent = cur
      ? [
          countryName(cur.cc),
          'até ' + fd(cur.end),
          'faltam ' + (dn(cur.end) - TODAY) + ' noites'
        ].join(' · ')
      : '';
    if (!st.length) {
      $('nextBox').innerHTML =
        `<div class="next"><div style="display:flex;flex-direction:column;gap:6px"><span class="l">Viagem nova</span><span class="big">Comece pelo roteiro</span><span style="font-size:16px;opacity:.85">Adicione a primeira parada para o app montar o resto.</span></div><button class="btn acc" id="firstStop">Adicionar parada</button></div>`;
    } else if (next) {
      const days = dn(next.date) - TODAY;
      $('nextBox').innerHTML =
        `<div class="next"><div style="display:flex;flex-direction:column;gap:6px"><span class="l">Próximo deslocamento</span><span class="big">${esc(next.to)}</span><span style="font-size:16px;opacity:.85">${esc(next.type)} · ${esc(wd(dn(next.date)))}${next.time ? ', ' + esc(next.time) : ' · horário a confirmar'}</span></div><div class="nr"><span class="big">${days === 0 ? 'hoje' : days === 1 ? 'amanhã' : days + ' dias'}</span><button class="btn ${next.time && next.booked !== false ? '' : 'acc'}" data-leg="${esc(next.id)}">${!next.time ? 'Confirmar horário' : next.booked === false ? 'Marcar como comprado' : 'Ver detalhes'}</button></div></div>`;
    } else $('nextBox').innerHTML = '';
    if (next) {
      const destSt = st
        .filter(x => norm(x.name) === norm(next.to))
        .sort(
          (a, b) => Math.abs(dn(a.start) - dn(next.date)) - Math.abs(dn(b.start) - dn(next.date))
        )[0] || { name: next.to, cc: '' };
      paintNext(destSt);
    }
    const set = schDays();
    const now = used(set, TODAY);
    const lastEnd = st.length ? Math.max(...st.map(s => dn(s.end))) : TODAY;
    let peak = now;
    for (let d = TODAY; d <= lastEnd; d++) peak = Math.max(peak, used(set, d));
    const spentCur = cur
      ? sum(
          S.expenses.filter(e => e.stop === cur.id),
          e => e.amt
        )
      : 0;
    const target =
      nye && dn(nye.start) >= TODAY
        ? nye
        : sortBy(
            S.stops.filter(s => !s.sub && dn(s.start) > TODAY),
            s => dn(s.start)
          )[0];
    $('stats').innerHTML =
      (target
        ? `<div class="stat"><b>${dn(target.start) - TODAY}</b><span>dias até ${esc(target.name)}</span></div>`
        : '') +
      `<button class="stat statbtn" id="schCalc" aria-label="Abrir calculadora Schengen"><b>${now}<small>/90</small></b><span>dias Schengen · pico ${peak}</span><div class="bar"><i class="${peak > 90 ? 'hot' : ''}" style="width:${Math.min(100, (now / 90) * 100)}%"></i></div></button><div class="stat"><b>${brl(sum(S.legs, l => l.price) + sum(S.stays, h => h.price))}</b><span>custo da viagem · <a href="#custos" style="color:inherit">ver</a></span></div>`;
    $('pDot').hidden = !P.length;
    $('pend').innerHTML = P.length
      ? P.map(
          a =>
            `<button class="row" ${pendAttrs(a)}><span>${esc(a.t)}</span><span class="r">${esc(a.r)}</span></button>`
        ).join('') +
        (P.length > 2
          ? `<button class="row pend-more" id="pendMore"><span class="r">Ver as ${P.length}</span></button>`
          : '')
      : '<div class="ok">Nenhuma pendência. Tudo cadastrado.</div>';
    const nextCC = [];
    st.filter(s => dn(s.end) > TODAY && s !== cur).forEach(s => {
      const c = String(s.cc).toUpperCase();
      if (!nextCC.includes(c)) nextCC.push(c);
    });
    $('destHome').innerHTML = nextCC.length
      ? nextCC
          .map(c => {
            const v = visaOf(c),
              ok = v && visaDone(c);
            return `<a class="dest ${v && !ok ? { ok: '', w: 'w', mid: 'm' }[vKind(v.cat)] : ''}" href="#vistos" style="text-decoration:none;color:inherit"><span>${esc(countryName(c))}</span><span style="font-size:13px;font-weight:600">${esc(ok ? VCAT[v.cat] + ' · já tenho' : vShort(v))}</span></a>`;
          })
          .join('')
      : '<p class="empty">Sem destinos pela frente.</p>';

    /* ROTEIRO */
    const fut = st.filter(s => dn(s.end) > TODAY),
      past = st.filter(s => dn(s.end) <= TODAY && !s.sub);
    const mainsF = fut.filter(s => !s.sub);
    $('rSub').textContent =
      `${mainsF.length} parada${mainsF.length === 1 ? '' : 's'} pela frente${lastEnd ? ' · até ' + fd(ds(lastEnd)) : ''}`;
    $('pastBox').innerHTML = past.length
      ? `<button class="past" id="pastT" aria-expanded="${showPast}"><span>${past.length} paradas visitadas</span><span>${esc(past[0].name)} → ${esc(past.at(-1).name)} ${showPast ? '⌃' : '⌄'}</span></button>${showPast ? `<div class="pastlist">${past.map(s => `<a href="#roteiro" data-sel="${esc(s.id)}" style="color:inherit">${esc(s.name)}</a> · ${esc(fr(s.start, s.end))}`).join('<br>')}</div>` : ''}`
      : '<div style="height:20px"></div>';
    if (!S.stops.find(s => s.id === sel))
      sel = ((cur && (cur.sub ? cur : cur)) || fut[0] || st.at(-1) || {}).id;
    $('tl').innerHTML =
      mainsF
        .map((s, i) => {
          const subs = fut.filter(
            x => x.sub && dn(s.start) <= dn(x.start) && dn(x.start) < dn(s.end)
          );
          const isNow = s === cur || subs.includes(cur);
          const m = missOf(s);
          const last = i === mainsF.length - 1;
          const out = legOut(s);
          return `<div class="tl"><div class="rail"><span class="pin ${isNow ? 'now' : ''}"></span><span class="line ${last ? 'dash' : ''}"></span></div><div style="flex:1;min-width:0"><button class="card ${s.id === sel ? 'on' : ''}" data-sel="${esc(s.id)}"><span class="top"><span class="n">${esc(s.name)}</span><span class="pill ${isNow ? 'now' : m.length ? 'w' : 'ok'}">${isNow ? 'agora' : m.length ? m.length + ' pendente' + (m.length > 1 ? 's' : '') : 'tudo certo'}</span></span><span class="s" style="display:block">${esc(fr(s.start, s.end))} · ${nights(s.start, s.end)} noites${s.note ? ' · ' + esc(s.note) : ''}</span></button>
      ${subs
        .map(x => {
          const mx = missOf(x);
          return `<button class="sub ${mx.length ? '' : 'ok2'} ${x.id === sel ? 'on' : ''}" data-sel="${esc(x.id)}"><span style="display:flex;justify-content:space-between;gap:8px"><b style="font-size:14px">${esc(x.name)}</b><span style="font-size:12px;font-weight:600;color:${mx.length ? 'var(--warn)' : 'var(--mute)'}">${mx.length ? mx.length + ' pendente' + (mx.length > 1 ? 's' : '') : ''}</span></span><span style="font-size:13px;color:var(--mute)">bate-volta · ${esc(fr(x.start, x.end))}</span></button>`;
        })
        .join('')}
      ${!last && out ? `<div class="leg">${esc(out.type)}${out.co ? ' ' + esc(out.co) : ''} · ${esc(fd(out.date))}${out.time ? ', ' + esc(out.time) : ''}</div>` : ''}
      ${last ? `<div style="padding:10px 12px 0"><button class="btn" id="addNext" style="border-style:dashed">+ Próxima parada</button></div>` : ''}</div></div>`;
        })
        .join('') || '<p class="empty">Nenhuma parada pela frente.</p>';
    $('rgrid').classList.toggle('det', detMobile);
    const s = S.stops.find(x => x.id === sel);
    if (s) {
      const inn = legIn(s),
        out = legOut(s),
        hs = staysOf(s),
        v = visaOf(s.cc);
      const spent = sum(
        S.expenses.filter(e => e.stop === s.id),
        e => e.amt
      );
      const slot = (ok, k, vv, sub, btn) =>
        `<div class="slot ${ok ? '' : 'miss'}"><span class="ic">${ok ? '✓' : ''}</span><div class="body"><div class="k">${k}</div><div class="v">${vv}</div>${sub ? `<div class="s">${sub}</div>` : ''}</div>${btn}</div>`;
      $('rdet').innerHTML =
        `<button class="btn backbtn" id="back" style="margin-bottom:14px">‹ Roteiro</button><div class="dh"><div><div class="mute" style="font-size:14px">${esc(countryName(s.cc))}${s.sub ? ' · bate-volta' : ''}</div><h2>${esc(s.name)}</h2><p class="mute" style="margin-top:10px">${esc(wd(dn(s.start)))} – ${esc(wd(dn(s.end)))} · ${nights(s.start, s.end)} noites</p><div class="chips" style="margin-top:12px">${v ? `<span class="pill ${vKind(v.cat)}">${esc(VCAT[v.cat] + (v.stay && v.stay !== SCH ? ' · ' + v.stay : ''))}</span>` : ''}<span class="pill">${s.sch ? 'Schengen' : 'fora do Schengen'}</span></div>${v && 'AEV'.includes(v.cat) ? `<label class="vchk"><input type="checkbox" data-visaok="${esc(v.cc)}" ${visaDone(v.cc) ? 'checked' : ''}><span>Já tenho ${v.cat === 'A' ? 'a autorização eletrônica' : 'o visto'} para ${esc(countryName(v.cc))}</span></label>` : ''}</div><button class="btn" data-stop="${esc(s.id)}">Editar parada</button></div>
    <div class="slots">
      ${inn ? slot(1, 'Chegada', `${esc(inn.type)}${inn.co ? ' ' + esc(inn.co) : ''}, de ${esc(inn.from)}`, `${esc(wd(dn(inn.date)))}${inn.time ? ' · ' + esc(inn.time) : ' · horário a confirmar'}${inn.ref ? ' · ' + esc(inn.ref) : ''}${inn.price ? ' · ' + brl(inn.price) : ''}${inn.booked === false ? ' · a comprar' : ''}`, `<button class="lnk" data-leg="${esc(inn.id)}" style="color:var(--mute)">Editar</button>`) : slot(0, 'Chegada · ' + fd(s.start), 'Ainda sem deslocamento', '', `<button class="btn acc" data-act="leg" data-p="${esc(JSON.stringify({ to: s.name, date: s.start }))}">Adicionar</button>`)}
      ${
        hs.length
          ? hs
              .map(h => {
                const u = safeUrl(h.link);
                return slot(
                  h.booked !== false,
                  'Hospedagem',
                  `${esc(h.name || 'Hospedagem')}`,
                  `${esc(fr(h.start, h.end))} · ${nights(h.start, h.end)} noites${h.price ? ' · ' + brl(h.price) : ''}${h.address ? ' · ' + esc(h.address) : ''}${h.booked === false ? ' · a reservar' : ''}`,
                  `<span style="display:flex;gap:12px;align-items:center">${u ? `<a class="lnk" href="${esc(u)}" target="_blank" rel="noopener" style="color:var(--mute)">Reserva</a>` : ''}<button class="lnk" data-stay="${esc(h.id)}" style="color:var(--mute)">Editar</button></span>`
                );
              })
              .join('')
          : slot(
              0,
              'Hospedagem',
              `${nights(s.start, s.end)} noites sem reserva`,
              '',
              `<button class="btn acc" data-act="stay" data-p="${esc(JSON.stringify({ city: s.name, start: s.start, end: s.end }))}">Adicionar</button>`
            )
      }
      ${out ? slot(1, 'Saída', `${esc(out.type)}${out.co ? ' ' + esc(out.co) : ''}, para ${esc(out.to)}`, `${esc(wd(dn(out.date)))}${out.time ? ' · ' + esc(out.time) : ' · horário a confirmar'}${out.ref ? ' · ' + esc(out.ref) : ''}${out.price ? ' · ' + brl(out.price) : ''}${out.booked === false ? ' · a comprar' : ''}`, `<button class="lnk" data-leg="${esc(out.id)}" style="color:var(--mute)">Editar</button>`) : slot(0, 'Saída · ' + fd(s.end), 'Ainda sem destino', '', `<button class="btn acc" data-act="leg" data-p="${esc(JSON.stringify({ from: s.name, date: s.end }))}">Adicionar</button>`)}
    </div>
    <div class="two"><div><div class="mute" style="font-size:13px;margin-bottom:6px">Observações</div><textarea class="obs" id="obs" data-id="${esc(s.id)}" placeholder="Ideias, endereços, o que não esquecer…">${esc(s.obs || '')}</textarea></div>
      <div><div class="mute" style="font-size:13px;margin-bottom:6px">Custo desta parada</div><div class="tile" style="min-height:100px"><b>${brl(sum(hs, h => h.price) + (inn ? +inn.price || 0 : 0))}</b><a class="lnk" href="#custos" style="color:var(--mute)">Ver em Custos</a></div></div></div>`;
    } else $('rdet').innerHTML = '';

    /* VISTOS */
    $('ppSel').innerHTML =
      PASSPORTS.map(
        ([c, n]) => `<option value="${c}" ${S.passport === c ? 'selected' : ''}>${n}</option>`
      ).join('') + '<option disabled>Outras em breve</option>';
    $('mine').innerHTML = nextCC
      .map(c => {
        const v = visaOf(c),
          ok = v && visaDone(c);
        return `<div class="${v && !ok ? { ok: '', w: 'w', mid: 'm' }[vKind(v.cat)] : ''}"><small>No seu roteiro</small><b>${esc(countryName(c))}</b><small>${esc(ok ? VCAT[v.cat] + ' · já tenho' : vShort(v))}</small></div>`;
      })
      .join('');
    $('vf').innerHTML =
      VGROUPS.map(
        ([k, l, f]) =>
          `<button data-vf="${k}" aria-pressed="${vFilter === k}"><span>${l}</span><small>${VISA_BR.filter(f).length}</small></button>`
      ).join('') +
      '<p class="note"><b style="color:var(--ink)">ETIAS</b> ainda não é exigido para a Europa. Previsão: 2027, pedido só em europa.eu/etias.</p>';
    const fg = VGROUPS.find(g => g[0] === vFilter)[2],
      q = norm(vQuery);
    const vl = VISA_BR.filter(v => fg(v) && (!q || norm(v.name).includes(q))).sort((a, b) =>
      a.name.localeCompare(b.name, 'pt')
    );
    $('vList').innerHTML = vl.length
      ? vl
          .map(
            v =>
              `<div class="vc"><div style="min-width:0"><div class="n">${esc(v.name)}</div><div class="s">${[v.stay === SCH ? 'Schengen' : v.stay, v.note].filter(Boolean).map(esc).join(' · ') || 'consulado'}</div></div><span class="pill ${vKind(v.cat)}">${esc(VCAT[v.cat])}</span></div>`
          )
          .join('')
      : '<p class="empty">Nenhum país encontrado.</p>';

    /* PLANO */
    const PL = S.plan,
      c = planCalc(),
      C = PL.cur;
    $('curChips').innerHTML = ['EUR', 'USD', 'GBP', 'BRL']
      .map(x => `<button class="chip" data-cur="${x}" aria-pressed="${C === x}">${x}</button>`)
      .join('');
    const inBRL = a => (C === 'BRL' ? a : conv(a, C, 'BRL'));
    if (!PL.goal) {
      $('planA').innerHTML =
        `<div class="goal"><span class="t"><span>Meta para levar</span></span><div class="big">Defina sua meta</div><p style="margin:0;opacity:.75">Quanto você quer ter em ${esc(C)}, quanto já guardou e até quando.</p><div><button class="btn acc" id="editGoal">Definir meta</button></div></div>`;
    } else {
      const hist = [];
      for (let i = 0; i < 6; i++) {
        const d = new Date(NOW.getFullYear(), NOW.getMonth() - i, 1);
        const k = ym(d);
        const a = sum(
          PL.deposits.filter(x => x.month === k),
          x => x.amt
        );
        if (i > 0 && !a && !PL.deposits.some(x => x.month < k)) break;
        hist.push([d, k, a]);
      }
      $('planA').innerHTML =
        `<div class="goal"><span class="t"><span>Meta para levar</span><span>${PL.target ? 'até ' + MES[new Date(dn(PL.target) * 864e5).getUTCMonth()] + ' ' + new Date(dn(PL.target) * 864e5).getUTCFullYear() : ''}</span></span><div class="big">${money(c.saved, C)} <small>de ${money(PL.goal, C)}</small></div><div class="gb"><i style="width:${c.pct}%"></i></div><div class="f"><span>${nf(c.pct)}% guardado</span><span>${c.remaining ? 'faltam ' + money(c.remaining, C) : 'meta atingida'}</span></div><div><button class="lnk" id="editGoal" style="color:inherit;opacity:.8">Editar meta</button></div></div>
    <div class="two"><div class="tile"><small>Guardar por mês</small><b>${money(c.monthly, C)}</b><small>${C !== 'BRL' && rateOf(C) ? '≈ ' + brl(inBRL(c.monthly)) + ' · ' : ''}${c.months} ${c.months === 1 ? 'mês' : 'meses'}</small></div><div class="tile"><small>${C === 'BRL' ? 'Falta guardar' : 'Meta em reais hoje'}</small><b>${C === 'BRL' ? brl(c.remaining) : rateOf(C) ? brl(inBRL(PL.goal)) : '—'}</b><small>${C === 'BRL' ? 'até a data da meta' : 'pela cotação atual'}</small></div></div>
    <div><div style="display:flex;justify-content:space-between;align-items:center;gap:10px"><h2 class="t" style="margin:0">Depósitos</h2><button class="btn acc" id="addDep">Registrar depósito</button></div>
    ${hist
      .map(([d, k, a], i) => {
        const okm = a >= c.monthly * 0.95 && a > 0;
        const status =
          i === 0 && !a
            ? ['n', 'dia ' + PL.rem.day]
            : a
              ? okm
                ? ['ok', 'guardado']
                : ['w', 'abaixo']
              : ['w', 'sem depósito'];
        return `<div class="row"><span>${MESL[d.getMonth()]}${d.getFullYear() !== YEAR ? ' ' + d.getFullYear() : ''}</span><span style="display:flex;gap:10px;align-items:center"><b>${a ? money(a, C) : '—'}</b><span class="pill ${status[0] === 'n' ? '' : status[0]}">${status[1]}</span></span></div>`;
      })
      .join('')}</div>`;
    }
    const RT = [
      ['USD', 'Dólar'],
      ['EUR', 'Euro'],
      ['GBP', 'Libra']
    ];
    $('rates').innerHTML = RT.map(([k, l]) => {
      const ch = +PL.chg?.[k];
      return `<div class="rate"><small>${l}</small><b>${PL.rates[k] ? 'R$ ' + nf(PL.rates[k], 2) : '—'}</b>${isFinite(ch) && PL.chg?.[k] != null ? `<span class="${ch >= 0 ? 'up' : 'dn'}">${ch >= 0 ? '▲' : '▼'} ${nf(Math.abs(ch), 2)}% hoje</span>` : ''}</div>`;
    }).join('');
    $('ratesAt').textContent = PL.ratesAt
      ? 'atualizado ' + String(PL.ratesAt).split(' · ')[0]
      : BRIDGE && BRIDGE.getRates
        ? 'buscando…'
        : 'cotação salva';
    $('deskAsk').hidden = !(DESK && deskNeeds);
    const msg = `Hora de guardar ${money(c.monthly, C)}${C !== 'BRL' && rateOf(C) ? ' (≈ ' + brl(inBRL(c.monthly)) + ')' : ''} para a viagem`;
    $('rem').innerHTML =
      `<div style="display:flex;justify-content:space-between;align-items:center;gap:12px"><div><div style="font-weight:600">Lembrete mensal</div><div class="mute" style="font-size:13px">${PL.rem.on ? `Todo dia ${PL.rem.day}, às ${esc(PL.rem.time)}` : 'Desligado'}</div></div><button class="sw" role="switch" id="remOn" aria-checked="${!!PL.rem.on}" aria-label="Lembrete mensal"></button></div>
    <div class="inl"><label>Dia <input id="remDay" type="number" inputmode="numeric" min="1" max="28" value="${esc(PL.rem.day)}" style="width:70px"></label><label>Hora <input id="remTime" type="time" value="${esc(PL.rem.time)}"></label></div>
    <div style="display:flex;gap:14px;flex-wrap:wrap">${CAP ? (PL.rem.on ? '' : '<span class="mute" style="font-size:13px">Ative para receber o lembrete.</span>') : '<button class="lnk" id="remCal">Adicionar ao calendário</button>'}</div>`;
    if (!$('cvF').options.length)
      $('cvF').innerHTML = ['EUR', 'USD', 'GBP'].map(x => `<option>${x}</option>`).join('');
    convUpd();

    /* CUSTOS */
    const lt = sum(S.legs, l => l.price),
      stt = sum(S.stays, h => h.price),
      tt = lt + stt;
    const tripDays = st.length ? Math.max(1, lastEnd - dn(first.start)) : 0;
    const nNights = sum(S.stays, h => nights(h.start, h.end));
    const mainsAll = st.filter(x => !x.sub);
    $('cTotal').innerHTML =
      `<div class="mute" style="font-size:14px">Total da viagem</div><div class="total">${brl(tt)}</div><div class="mute" style="font-size:15px;margin-top:4px">${tripDays ? brl(tt / tripDays) + ' por dia · ' + tripDays + ' dias · ' + mainsAll.length + ' paradas' : 'Adicione paradas, deslocamentos e hospedagens no Roteiro.'}</div>${tt ? `<div class="split"><i style="width:${(lt / tt) * 100}%;background:var(--acc)"></i><i style="width:${(stt / tt) * 100}%;background:var(--ink)"></i></div><div class="leg2"><span style="--c:var(--acc)">Transporte ${nf((lt / tt) * 100)}%</span><span style="--c:var(--ink)">Hospedagem ${nf((stt / tt) * 100)}%</span></div>` : ''}`;
    $('cTiles').innerHTML =
      `<button class="tile statbtn" id="cLegs" aria-label="Ver os transportes"><small>Transporte</small><b>${brl(lt)}</b><small>${S.legs.length} trecho${S.legs.length === 1 ? '' : 's'} · ver lista ›</small></button><button class="tile statbtn" id="cStays" aria-label="Ver as hospedagens"><small>Hospedagem</small><b>${brl(stt)}</b><small>${nNights} noites · ver lista ›</small></button>`;
    const pricedLegs = S.legs.filter(l => +l.price > 0).length;
    const avgCol = (label, color, main, unit) =>
      `<div><span class="lb" style="--c:${color}"><i></i>${label}</span><b>${main}</b><small>${unit}</small></div>`;
    $('cAvg').innerHTML = tt
      ? `<div class="avg"><div class="mute" style="font-size:14px;text-align:center">Média de gastos</div><div class="avg2">${avgCol(
          'Transporte',
          'var(--acc)',
          pricedLegs ? brl(lt / pricedLegs) : '—',
          'por trecho'
        )}${avgCol(
          'Hospedagem',
          'var(--ink)',
          nNights ? brl(stt / nNights) : '—',
          'por noite'
        )}</div></div>`
      : '';
    const noStay = st.filter(x => dn(x.end) > TODAY && !staysOf(x).length);
    const unpaid =
      sum(
        S.legs.filter(l => l.booked === false),
        l => l.price
      ) +
      sum(
        S.stays.filter(h => h.booked === false),
        h => h.price
      );
    $('cWarn').innerHTML =
      noStay
        .map(
          x =>
            `<button class="warnrow" data-act="stay" data-p="${esc(JSON.stringify({ city: x.name, start: x.start, end: x.end }))}"><span>${esc(x.name)} ainda sem hospedagem</span><span class="r">não entra no total</span></button>`
        )
        .join('') +
      (unpaid
        ? `<div class="warnrow" style="background:var(--soft)"><span>Ainda a pagar</span><span class="r" style="color:var(--ink)">${brl(unpaid)}</span></div>`
        : '');
    const costOf = m => {
      const subs = st.filter(x => x.sub && dn(m.start) <= dn(x.start) && dn(x.start) < dn(m.end));
      const xs = [m, ...subs];
      return (
        sum(
          S.stays.filter(h => xs.includes(stayStop(h))),
          h => h.price
        ) + sum(xs.map(legIn).filter(Boolean), l => l.price)
      );
    };
    const byS = mainsAll.map(m => [m, costOf(m)]).sort((a, b) => b[1] - a[1]);
    const mxS = Math.max(1, ...byS.map(x => x[1]));
    $('cBars').innerHTML = byS.length
      ? byS
          .map(
            ([m, v]) =>
              `<div class="r"><span>${esc(m.name)}</span><div style="width:${(v / mxS) * 100}%;${v ? '' : 'background:var(--line)'}"></div><span>${v ? nf(v) : '—'}</span></div>`
          )
          .join('')
      : '<p class="empty">Nenhuma parada ainda.</p>';
    const own = x =>
      sum(
        S.stays.filter(h => stayStop(h) === x),
        h => h.price
      ) + ((legIn(x) || {}).price || 0);
    const byC = new Map();
    const ccFix = c => ({ UK: 'GB', LON: 'GB', ENG: 'GB', EN: 'GB' })[c] || c;
    st.forEach(x => {
      const k = ccFix(String(x.cc || '').toUpperCase()) || '?';
      byC.set(k, (byC.get(k) || 0) + own(x));
    });
    const cs = [...byC].sort((a, b) => b[1] - a[1]);
    const mxC = Math.max(1, ...cs.map(x => x[1]));
    $('cBarsC').innerHTML = cs.length
      ? cs
          .map(
            ([k, v]) =>
              `<div class="r"><span>${esc(k === '?' ? 'Sem país' : countryName(k) === k ? 'Outro (' + k + ')' : countryName(k))}</span><div style="width:${(v / mxC) * 100}%;${v ? '' : 'background:var(--line)'}"></div><span>${v ? nf(v) : '—'}</span></div>`
          )
          .join('')
      : '<p class="empty">Nenhuma parada ainda.</p>';

    /* VIAGENS */
    const T = trip();
    const tr = st.length
      ? fr(st[0].start, ds(lastEnd))
      : T.start && T.end
        ? fr(T.start, T.end)
        : 'sem datas';
    $('tripSide').innerHTML =
      `<span style="min-width:0"><b>${esc(T.name)}</b><small>${esc(tr)}</small></span><span class="mute">⌄</span>`;
    $('tripChip').innerHTML =
      '<span class="tcn">' +
      esc(T.name) +
      '</span><svg class="tcv" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';

    /* MALA */
    renderMala();
  }

  /* ---------- dicas: clima das datas (Open-Meteo) + guia da cidade (Wikivoyage) ---------- */
  const TIPC = (() => {
    try {
      return JSON.parse(localStorage.getItem('mochilaoTips') || '{}');
    } catch (e) {
      return {};
    }
  })();
  const tipSave = () => {
    try {
      localStorage.setItem('mochilaoTips', JSON.stringify(TIPC));
    } catch (e) {}
  };
  const TIPP = {};
  const once = (k, f) =>
    TIPP[k] ||
    (TIPP[k] = f().finally(() => {
      delete TIPP[k];
    }));
  const fresh = (k, ttl) => {
    const c = TIPC[k];
    return c && Date.now() - c.at < ttl * 864e5 ? c : null;
  };
  function geoOf(s) {
    const k = 'g|' + norm(s.name) + '|' + s.cc;
    const c = fresh(k, 365);
    if (c) return Promise.resolve(c);
    return once(k, async () => {
      let x = null;
      for (const lang of ['en', 'pt']) {
        const r = await getJSON(
          'https://geocoding-api.open-meteo.com/v1/search?count=1&format=json&language=' +
            lang +
            '&name=' +
            encodeURIComponent(s.name) +
            (s.cc ? '&countryCode=' + String(s.cc).toUpperCase() : '')
        );
        x = r && r.results && r.results[0];
        if (x) break;
      }
      if (!x) throw new Error('cidade');
      const en = await getJSON(
        'https://geocoding-api.open-meteo.com/v1/search?count=1&format=json&language=en&name=' +
          encodeURIComponent(x.name) +
          '&countryCode=' +
          x.country_code
      ).catch(() => null);
      const g = {
        at: Date.now(),
        lat: +(+x.latitude).toFixed(3),
        lon: +(+x.longitude).toFixed(3),
        en: (en && en.results && en.results[0] && en.results[0].name) || x.name
      };
      TIPC[k] = g;
      tipSave();
      return g;
    });
  }
  function climateOf(s) {
    return geoOf(s).then(g => {
      const a0 = dn(s.start),
        b0 = Math.max(dn(s.end) - 1, a0);
      let kind, a, b, host;
      if (b0 < TODAY - 6) {
        kind = 'past';
        a = a0;
        b = b0;
        host = 'archive-api';
      } else if (a0 <= TODAY + 15) {
        kind = 'fc';
        a = Math.max(a0, TODAY);
        b = Math.min(b0, TODAY + 15);
        host = 'api';
      } else {
        kind = 'hist';
        a = a0 - 364;
        b = b0 - 364;
        while (b > TODAY - 6) {
          a -= 364;
          b -= 364;
        }
        host = 'archive-api';
      }
      const k = 'w|' + g.lat + ',' + g.lon + '|' + ds(a) + '|' + ds(b);
      const c = fresh(k, kind === 'fc' ? 0.25 : 60);
      if (c) return c;
      return once(k, async () => {
        const r = await getJSON(
          `https://${host}.open-meteo.com/v1/${host === 'api' ? 'forecast' : 'archive'}?latitude=${g.lat}&longitude=${g.lon}&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,daylight_duration&timezone=auto&start_date=${ds(a)}&end_date=${ds(b)}`
        );
        const d = r && r.daily;
        if (!d || !d.time || !d.time.length) throw new Error('clima');
        const nums = x => (x || []).filter(v => v != null && !isNaN(v));
        const avg = x => {
          x = nums(x);
          return x.length ? x.reduce((p, q) => p + q, 0) / x.length : null;
        };
        const o = {
          at: Date.now(),
          kind,
          year: +ds(a).slice(0, 4),
          days: d.time.length,
          tmax: avg(d.temperature_2m_max),
          tmin: avg(d.temperature_2m_min),
          low: Math.min(...nums(d.temperature_2m_min)),
          high: Math.max(...nums(d.temperature_2m_max)),
          wet: nums(d.precipitation_sum).filter(v => v >= 1).length,
          light: avg(d.daylight_duration)
        };
        if (o.tmax == null) throw new Error('clima');
        TIPC[k] = o;
        tipSave();
        return o;
      });
    });
  }
  const WV = {
    pt: [
      ['Chegar', 'Como chegar'],
      ['Circular', 'Como circular'],
      ['Ver', 'O que ver'],
      ['Segurança', 'Segurança'],
      ['Fique seguro', 'Segurança']
    ],
    en: [
      ['Get in', 'Como chegar'],
      ['Get around', 'Como circular'],
      ['See', 'O que ver'],
      ['Stay safe', 'Segurança']
    ]
  };
  function wvParse(t, lang) {
    const parts = t.split(/\n==\s*([^=\n]+?)\s*==\n/);
    const para = x => {
      const p =
        String(x || '')
          .replace(/\n=+[^\n]*=+\n/g, '\n')
          .split(/\n+/)
          .map(y => y.trim())
          .filter(y => y.length > 40)[0] || '';
      return p.length > 300 ? p.slice(0, p.lastIndexOf(' ', 290)) + '…' : p;
    };
    const secs = [],
      seen = new Set();
    for (let i = 1; i < parts.length; i += 2) {
      const m = WV[lang].find(([h]) => norm(parts[i]) === norm(h));
      if (m && !seen.has(m[1])) {
        const p = para(parts[i + 1]);
        if (p) {
          seen.add(m[1]);
          secs.push([m[1], p]);
        }
      }
    }
    return { intro: para(parts[0]), secs };
  }
  function guideOf(s) {
    const k = 'v|' + norm(s.name) + '|' + s.cc;
    const c = fresh(k, 30);
    if (c) return Promise.resolve(c);
    return once(k, async () => {
      const g = await geoOf(s).catch(() => null);
      let best = null;
      for (const [lang, title] of [
        ['pt', s.name],
        ['en', g ? g.en : s.name]
      ]) {
        const r = await getJSON(
          `https://${lang}.wikivoyage.org/w/api.php?action=query&format=json&origin=*&redirects=1&prop=extracts&explaintext=1&titles=${encodeURIComponent(title)}`
        ).catch(() => null);
        const p = r && r.query && r.query.pages && Object.values(r.query.pages)[0];
        if (!p || p.missing !== undefined || !p.extract) continue;
        const o = {
          lang,
          title: p.title,
          url: `https://${lang}.wikivoyage.org/wiki/${encodeURIComponent(p.title.replace(/ /g, '_'))}`,
          ...wvParse('\n' + p.extract, lang)
        };
        if (!best || o.secs.length > best.secs.length) best = o;
        if (o.intro.length >= 120 && o.secs.length >= 2) break;
      }
      if (!best || !best.intro) throw new Error('guia');
      best.at = Date.now();
      TIPC[k] = best;
      tipSave();
      return best;
    });
  }
  const deg = v => Math.round(v) + '°';
  const wxLine = c =>
    `${c.wet ? `chuva ou neve em ${c.wet} de ${c.days} dias` : 'pouca chuva'}${c.light != null ? ' · ' + Math.round(c.light / 3600) + ' h de luz' : ''}`;
  function wxPack(c) {
    const L = [];
    if (c.low <= 5) L.push(['Casaco quente', 'Roupas'], ['Gorro', 'Roupas'], ['Luvas', 'Roupas']);
    if (c.low <= -5) L.push(['Segunda pele térmica', 'Roupas']);
    if (c.wet >= 3) L.push(['Guarda-chuva', 'Outros']);
    if (c.tmax >= 26) L.push(['Protetor solar', 'Higiene'], ['Óculos de sol', 'Outros']);
    const have = new Set(S.mala.items.map(i => norm(i.text)));
    return L.filter(([t]) => !have.has(norm(t)));
  }
  function tipsHTML(s) {
    return `<div class="tips" id="tips" data-tipstop="${esc(s.id)}"><h3 class="tt">Dicas para essa época</h3><div class="wx" id="tipWx"><p class="mute">Buscando o clima…</p></div><div class="gd" id="tipGd"><p class="mute">Buscando o guia da cidade…</p></div></div>`;
  }
  function fillTips(s) {
    const live = () => {
      const b = $('tips');
      return b && b.dataset.tipstop === s.id;
    };
    climateOf(s)
      .then(c => {
        if (!live()) return;
        const pk = wxPack(c);
        $('tipWx').innerHTML =
          `<div class="wxk">${c.kind === 'fc' ? 'Previsão para os seus dias' : c.kind === 'past' ? 'Como foi nessas datas' : 'Nessas mesmas datas em ' + c.year}</div><div class="wxt">${deg(c.tmin)} a ${deg(c.tmax)}</div><div class="mute" style="font-size:14px">${wxLine(c)}${c.low < c.tmin - 2 ? ' · mínima de ' + deg(c.low) : ''}</div>${pk.length ? `<div class="wxp"><span class="mute" style="font-size:13px">Para a mala</span><div class="chips">${pk.map(([t, cat]) => `<button class="sg" data-sug="${esc(t)}" data-scat="__${cat}">+ ${esc(t)}</button>`).join('')}</div></div>` : ''}`;
      })
      .catch(() => {
        if (live())
          $('tipWx').innerHTML =
            '<p class="mute">Não deu para buscar o clima agora. Confira a conexão.</p>';
      });
    guideOf(s)
      .then(v => {
        if (!live()) return;
        $('tipGd').innerHTML =
          `<p class="gi">${esc(v.intro)}</p>${v.secs.map(([h, p]) => `<div class="gs"><b>${esc(h)}</b><span>${esc(p)}</span></div>`).join('')}<p class="gf">${v.lang === 'en' ? 'Guia em inglês · ' : ''}Fonte: Wikivoyage (CC BY-SA) · <a href="${esc(v.url)}" target="_blank" rel="noopener">Ler guia completo</a></p>`;
      })
      .catch(() => {
        if (live())
          $('tipGd').innerHTML = '<p class="mute">Guia não encontrado para esta cidade.</p>';
      });
  }
  function renderTips() {
    const s = S.stops.find(x => x.id === sel);
    if (s && $('tips')) fillTips(s);
    const st = stopsSorted();
    const nx = st.find(x => dn(x.start) > TODAY) || st.find(x => dn(x.end) > TODAY);
    const box = $('tipHome');
    if (!box) return;
    if (!nx) {
      box.innerHTML = '';
      return;
    }
    box.innerHTML = `<button class="tipcard" data-sel="${esc(nx.id)}"><span style="min-width:0"><b>Dicas para ${esc(nx.name)}</b><span id="tipHomeTx" class="mute">Clima e guia para ${esc(fr(nx.start, nx.end))}</span></span><span class="mute" aria-hidden="true">›</span></button>`;
    climateOf(nx)
      .then(c => {
        const t = $('tipHomeTx');
        if (t && box.firstChild && box.firstChild.dataset.sel === nx.id)
          t.textContent = `${fr(nx.start, nx.end)} · ${deg(c.tmin)} a ${deg(c.tmax)} · ${wxLine(c)}`;
      })
      .catch(() => {});
  }

  /* ---------- Wise: cotação real via API pública de cotação (sem login); se falhar, estimativa ---------- */
  const WISE_SPREAD = 0.008,
    IOF = 0.035,
    WQ = {};
  let wiseT = 0,
    wiseSeq = 0;
  const brlc = n => 'R$ ' + nf(n, Math.abs(n) < 1000 ? 2 : 0);
  async function wiseQuote(cur, amt) {
    const k = cur + '|' + amt;
    const c = WQ[k];
    if (c && Date.now() - c.at < 5 * 6e4) return c;
    const r = await fetch('https://api.wise.com/v3/quotes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sourceCurrency: 'BRL',
        targetCurrency: cur,
        sourceAmount: null,
        targetAmount: amt
      })
    });
    if (!r.ok) throw new Error('wise ' + r.status);
    const j = await r.json();
    const ok = (j.paymentOptions || []).filter(o => !o.disabled && +o.sourceAmount > 0);
    const o =
      ok.find(o => /PIX/i.test(o.payIn)) ||
      ok.find(o => o.payIn === 'BANK_TRANSFER') ||
      ok.sort((a, b) => a.sourceAmount - b.sourceAmount)[0];
    if (!o) throw new Error('wise sem opção');
    const tax = /iof|tax/i.test(JSON.stringify(o.price || o.fee || {}));
    const q = { brl: +o.sourceAmount * (tax ? 1 : 1 + IOF), addedIof: !tax, at: Date.now() };
    WQ[k] = q;
    return q;
  }
  /* Valor do conversor no formato brasileiro: 10.000,50 */
  const cvParse = v =>
    +String(v || '')
      .replace(/\./g, '')
      .replace(',', '.') || 0;
  function cvFormat(el) {
    const raw = el.value;
    const caret = el.selectionStart ?? raw.length;
    const digitsBefore = raw.slice(0, caret).replace(/[^\d,]/g, '').length;
    let [int, dec] = raw.replace(/[^\d,]/g, '').split(',');
    int = (int || '').replace(/^0+(?=\d)/, '');
    const fmt =
      int.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + (dec !== undefined ? ',' + dec.slice(0, 2) : '');
    el.value = fmt;
    let n = 0,
      pos = 0;
    while (pos < fmt.length && n < digitsBefore) {
      if (/[\d,]/.test(fmt[pos])) n++;
      pos++;
    }
    el.setSelectionRange(pos, pos);
  }
  function convUpd() {
    const cv = cvParse($('cvA').value),
      cf = $('cvF').value,
      r = rateOf(cf);
    $('cvOut').textContent = r ? brlc(conv(cv, cf, 'BRL')) : 'R$ —';
    const box = $('wise');
    if (!box) return;
    clearTimeout(wiseT);
    const sym = { EUR: '€', USD: 'US$', GBP: '£' }[cf] || cf;
    const est = () => (r ? cv * r * (1 + WISE_SPREAD) * (1 + IOF) : 0);
    const draw = (v, live, note) => {
      const base = r ? cv * r : 0;
      box.innerHTML = `<div class="wh"><small class="mute">Comprando na Wise</small><span class="wtag${live ? ' live' : ''}">${live ? 'cotação Wise' : 'estimativa'}</span></div><div class="wv">${v ? brlc(v) : 'R$ —'}</div><div class="mute wn">${cv ? esc(nf(cv, cv % 1 ? 2 : 0)) + ' ' + sym + ' · ' : ''}${note}${base && v ? ' · ' + nf((v / base - 1) * 100, 1) + '% acima do comercial' : ''}</div>`;
    };
    if (!cv || !r) {
      draw(0, false, 'Digite um valor');
      return;
    }
    draw(est(), false, 'spread 0,8% + IOF 3,5%');
    const my = ++wiseSeq;
    wiseT = setTimeout(() => {
      wiseQuote(cf, cv)
        .then(q => {
          if (my === wiseSeq)
            draw(q.brl, true, q.addedIof ? 'taxa Wise + IOF 3,5%' : 'taxa e IOF incluídos');
        })
        .catch(() => {});
    }, 500);
  }

  /* ---------- persistence ---------- */
  let art = null,
    timer = null;
  function status(t) {
    const e = $('saved');
    if (e) e.textContent = t;
  }
  function buildDoc() {
    const root = SRC_ROOT.cloneNode(true);
    root.querySelectorAll('script').forEach(s => {
      if (!['state', 'app', 'claude-artifacts-manifest'].includes(s.id)) s.remove();
    });
    root.querySelectorAll('style').forEach(s => {
      if (/artifact-sync|artifact-local/.test(s.textContent)) s.remove();
    });
    root.removeAttribute('data-theme');
    root.querySelector('#state').textContent = JSON.stringify(S).replace(/</g, '\\u003c');
    return '<!DOCTYPE html>\n' + root.outerHTML;
  }
  function save() {
    try {
      localStorage.setItem('mochilao4', JSON.stringify(S));
    } catch (e) {}
    if (CAP) {
      try {
        CAPP.Preferences && CAPP.Preferences.set({ key: 'mochilao', value: JSON.stringify(S) });
      } catch (e) {}
      scheduleNative();
      status('Salvo no iPhone');
      return;
    }
    if (!art) {
      status(BRIDGE ? 'Salvo no Mac' : 'Salvo neste navegador');
      return;
    }
    status('Salvando…');
    clearTimeout(timer);
    timer = setTimeout(async () => {
      try {
        await art.publish(buildDoc());
        status('Salvo');
      } catch (e) {
        status(
          /not_(granted|writer)/.test(String(e && (e.code || e.message)))
            ? 'Somente leitura'
            : 'Não foi possível salvar agora'
        );
      }
    }, 1500);
  }

  /* ---------- rates & reminder ---------- */
  /* Cotação em tempo real: AwesomeAPI (ao vivo, com variação do dia) → Frankfurter (BCE) → ExchangeRate-API.
   No app do Mac a busca passa pelo processo principal; no navegador, direto. Dentro do Claude os sites externos
   são bloqueados, então vale a cotação salva ou ajustada à mão. */
  const RATE_SRC = [
    [
      'AwesomeAPI',
      async f => {
        const r = await f('https://economia.awesomeapi.com.br/json/last/USD-BRL,EUR-BRL,GBP-BRL');
        const o = {};
        for (const k of ['USD', 'EUR', 'GBP']) {
          const q = r[k + 'BRL'];
          if (q && +q.bid) o[k] = { v: +q.bid, ch: +q.pctChange };
        }
        return o;
      }
    ],
    [
      'Frankfurter (BCE)',
      async f => {
        const o = {};
        for (const k of ['USD', 'EUR', 'GBP']) {
          const r = await f('https://api.frankfurter.app/latest?from=' + k + '&to=BRL');
          if (r && r.rates && +r.rates.BRL) o[k] = { v: +r.rates.BRL, ch: null };
        }
        return o;
      }
    ],
    [
      'ExchangeRate-API',
      async f => {
        const r = await f('https://open.er-api.com/v6/latest/BRL');
        const o = {};
        for (const k of ['USD', 'EUR', 'GBP'])
          if (r && r.rates && +r.rates[k]) o[k] = { v: 1 / r.rates[k], ch: null };
        return o;
      }
    ]
  ];
  const getJSON = async url => {
    const c = new AbortController();
    const t = setTimeout(() => c.abort(), 8000);
    try {
      const r = await fetch(url, { signal: c.signal, cache: 'no-store' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return await r.json();
    } finally {
      clearTimeout(t);
    }
  };
  let ratesBusy = false,
    ratesAgain = false;
  async function loadRates(manual) {
    if (ratesBusy) {
      ratesAgain = true;
      return;
    }
    ratesBusy = true;
    if (manual) $('ratesAt').textContent = 'atualizando…';
    try {
      let got = null,
        src = '';
      if (BRIDGE && BRIDGE.getRates) {
        try {
          const r = await BRIDGE.getRates();
          if (r && r.rates) {
            got = r.rates;
            src = r.src;
          }
        } catch (e) {}
      }
      if (!got)
        for (const [name, fn] of RATE_SRC) {
          try {
            const o = await fn(getJSON);
            if (Object.keys(o).length === 3) {
              got = o;
              src = name;
              break;
            }
          } catch (e) {}
        }
      if (got) {
        for (const k in got) {
          S.plan.rates[k] = +(+got[k].v).toFixed(4);
          S.plan.chg[k] = got[k].ch == null || isNaN(got[k].ch) ? null : +got[k].ch;
        }
        const d = new Date();
        S.plan.ratesAt =
          String(d.getHours()).padStart(2, '0') +
          ':' +
          String(d.getMinutes()).padStart(2, '0') +
          ' · ' +
          src;
        liveRates = true;
        try {
          localStorage.setItem('mochilao4', JSON.stringify(S));
        } catch (e) {}
        render();
      } else {
        liveRates = false;
        $('ratesAt').textContent = S.plan.rates.EUR ? 'cotação salva' : 'sem cotação';
      }
    } finally {
      ratesBusy = false;
      if (ratesAgain) {
        ratesAgain = false;
        loadRates();
      }
    }
  }
  let liveRates = false;
  function checkReminder() {
    if (CAP) return;
    const R = S.plan.rem;
    if (!R.on || !S.plan.goal || !BRIDGE || !BRIDGE.notify) return;
    const d = new Date();
    const k = ym(d);
    if (S.plan.lastNotified === k) return;
    const [hh, mm] = String(R.time || '09:00')
      .split(':')
      .map(Number);
    if (
      d.getDate() < R.day ||
      (d.getDate() === +R.day && d.getHours() * 60 + d.getMinutes() < hh * 60 + mm)
    )
      return;
    const c = planCalc(),
      C = S.plan.cur;
    BRIDGE.notify(
      'Mochilão · meta da viagem',
      `Hora de guardar ${money(c.monthly, C)}${C !== 'BRL' && rateOf(C) ? ' (≈ ' + brl(conv(c.monthly, C, 'BRL')) + ')' : ''}. Faltam ${money(c.remaining, C)}.`
    );
    S.plan.lastNotified = k;
    save();
  }
  function icsFor() {
    const R = S.plan.rem,
      c = planCalc(),
      C = S.plan.cur;
    const d = new Date();
    let y = d.getFullYear(),
      m = d.getMonth();
    const [hh, mm] = String(R.time || '09:00').split(':');
    if (d.getDate() > R.day) {
      m++;
      if (m > 11) {
        m = 0;
        y++;
      }
    }
    const p = n => String(n).padStart(2, '0');
    const st = `${y}${p(m + 1)}${p(R.day)}T${p(hh)}${p(mm)}00`;
    const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
    const desc =
      `Guardar ${money(c.monthly, C)} para a viagem. Faltam ${money(c.remaining, C)}.`.replace(
        /[,;]/g,
        '\\$&'
      );
    return [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Mochilao//PT-BR',
      'BEGIN:VEVENT',
      'UID:mochilao-meta-' + Date.now() + '@mochilao',
      'DTSTAMP:' + stamp,
      'DTSTART:' + st,
      'DURATION:PT15M',
      'RRULE:FREQ=MONTHLY;BYMONTHDAY=' + R.day,
      'SUMMARY:Guardar dinheiro para a viagem',
      'DESCRIPTION:' + desc,
      'BEGIN:VALARM',
      'TRIGGER:PT0M',
      'ACTION:DISPLAY',
      'DESCRIPTION:Guardar dinheiro para a viagem',
      'END:VALARM',
      'END:VEVENT',
      'END:VCALENDAR'
    ].join('\r\n');
  }

  /* ---------- events ---------- */
  const findItem = p => {
    const [l, i] = p.split(':');
    const L = S.lists.find(x => x.id === l);
    return [L, L && L.items.find(x => x.id === i)];
  };
  document.addEventListener('click', e => {
    const t = e.target;
    let el;
    if (t.closest('a[href^="https://"]') || t.closest('dialog')) return;
    if ((el = t.closest('[data-act]'))) {
      e.preventDefault();
      const p = JSON.parse(el.dataset.p || '{}');
      (el.dataset.act === 'stay' ? editStay : editLeg)(null, p);
    } else if ((el = t.closest('[data-sel]'))) {
      e.preventDefault();
      sel = el.dataset.sel;
      detMobile = true;
      if (location.hash !== '#roteiro') location.hash = 'roteiro';
      render();
    } else if (t.closest('#back')) {
      detMobile = false;
      render();
    } else if (t.closest('#pastT')) {
      showPast = !showPast;
      render();
    } else if (t.closest('#addNext') || t.closest('#addStop') || t.closest('#firstStop'))
      editStop(null);
    else if (t.closest('#tripSide') || t.closest('#tripChip')) openTrips();
    else if ((el = t.closest('[data-trip]'))) {
      S.tripId = el.dataset.trip;
      sel = null;
      malaWho = 0;
      $('dlg').close();
      save();
      render();
    } else if ((el = t.closest('[data-stop]'))) editStop(el.dataset.stop);
    else if ((el = t.closest('[data-leg]'))) editLeg(el.dataset.leg);
    else if ((el = t.closest('[data-stay]'))) editStay(el.dataset.stay);
    else if ((el = t.closest('[data-go]'))) location.hash = el.dataset.go;
    else if (t.closest('#pendMore')) $('pend').classList.add('all');
    else if (t.closest('#schCalc')) openSchengen();
    else if (t.closest('#cLegs')) openCostList('legs');
    else if (t.closest('#cStays')) openCostList('stays');
    else if ((el = t.closest('[data-vf]'))) {
      vFilter = el.dataset.vf;
      render();
    } else if ((el = t.closest('[data-cur]'))) {
      const nc = el.dataset.cur,
        oc = S.plan.cur;
      if (nc !== oc && S.plan.goal && rateOf(nc) && rateOf(oc)) {
        const f = x => Math.round(conv(x, oc, nc));
        S.plan.goal = f(S.plan.goal);
        S.plan.base = f(S.plan.base);
        S.plan.deposits.forEach(d => (d.amt = f(d.amt)));
      }
      S.plan.cur = nc;
      save();
      render();
    } else if (t.closest('#editGoal')) {
      const P = S.plan;
      openDlg({
        sub: 'Planejamento',
        title: 'Sua meta',
        body: `<div class="grid">${fld('goal', 'Quanto quer levar (' + P.cur + ')', P.goal || '', { t: 'number', req: 1 })}${fld('base', 'Quanto já tem guardado (' + P.cur + ')', P.base || '', { t: 'number' })}${fld('target', 'Até quando', P.target, { t: 'date', full: 1 })}</div><p class="mute" style="font-size:13px">Os depósitos que você registrar somam ao valor já guardado.</p>`,
        onSave: () => {
          P.goal = val('goal');
          P.base = val('base');
          P.target = val('target');
        }
      });
    } else if (t.closest('#addDep')) {
      const P = S.plan,
        c = planCalc();
      openDlg({
        sub: 'Planejamento',
        title: 'Registrar depósito',
        body: `<div class="grid">${fld('amt', 'Valor (' + P.cur + ')', Math.round(c.monthly) || '', { t: 'number', req: 1 })}${fld('month', 'Mês', ym(NOW), { t: 'month', req: 1 })}</div>`,
        onSave: () => {
          if (!(val('amt') > 0)) return false;
          P.deposits.push({ id: uid('d'), month: val('month'), amt: val('amt') });
        }
      });
    } else if ((el = t.closest('[data-rate]'))) {
      const k = el.dataset.rate;
      openDlg({
        sub: 'Cotação',
        title: `1 ${k} em reais`,
        body:
          fld('r', 'Valor em R$', S.plan.rates[k] || '', { t: 'number', req: 1 }) +
          '<p class="mute" style="font-size:13px">No app do Mac a cotação é atualizada sozinha. Aqui você pode ajustar à mão, por exemplo com a cotação do seu cartão.</p>',
        onSave: () => {
          S.plan.rates[k] = val('r');
          S.plan.chg[k] = null;
        }
      });
    } else if (t.closest('#ratesRefresh')) loadRates(true);
    else if (t.closest('#deskAsk')) askDeskPerms();
    else if (t.closest('#remOn')) {
      if (CAP && CAPP.LocalNotifications && !S.plan.rem.on)
        CAPP.LocalNotifications.requestPermissions().catch(() => {});
      S.plan.rem.on = !S.plan.rem.on;
      save();
      render();
      checkReminder();
    } else if (t.closest('#remCal')) {
      if (!S.plan.goal) {
        alertBox('Defina a meta primeiro.');
        return;
      }
      const ics = icsFor();
      if (BRIDGE && BRIDGE.addCalendar) BRIDGE.addCalendar(ics);
      else if (DESK) {
        askDeskPerms();
      } else {
        try {
          const a = document.createElement('a');
          a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
          a.download = 'lembrete-mochilao.ics';
          a.click();
        } catch (er) {}
      }
    } else if (t.closest('#remTest')) {
      const c = planCalc();
      BRIDGE.notify(
        'Mochilão · teste',
        `Assim chega o lembrete: guardar ${money(c.monthly, S.plan.cur)}.`
      );
    } else if ((el = t.closest('[data-mwho]'))) {
      malaWho = +el.dataset.mwho;
      render();
    } else if ((el = t.closest('[data-mcat]'))) {
      const c = el.dataset.mcat;
      malaClosed.has(c) ? malaClosed.delete(c) : malaClosed.add(c);
      render();
    } else if ((el = t.closest('[data-sug]'))) {
      S.mala.items.push({
        id: uid('m'),
        who: malaWho,
        cat: el.dataset.scat.slice(2),
        text: el.dataset.sug,
        qty: 1,
        done: false
      });
      save();
      render();
    } else if ((el = t.closest('[data-mq]'))) {
      const [id, d] = el.dataset.mq.split(':');
      const i = S.mala.items.find(x => x.id === id);
      if (i) {
        i.qty = Math.max(1, (+i.qty || 1) + +d);
        save();
        render();
      }
    } else if ((el = t.closest('[data-mdel]'))) {
      S.mala.items = S.mala.items.filter(x => x.id !== el.dataset.mdel);
      save();
      render();
    } else if ((el = t.closest('[data-dopen]'))) openDoc(el.dataset.dopen);
    else if (t.closest('#dAdd')) addDoc();
    else if (t.closest('#dShow')) {
      docsOf(trip()).hide = [];
      save();
      render();
    } else if (t.closest('#mAdd')) malaWho === -1 ? addDoc() : editMalaItem();
    else if (t.closest('#mNames')) manageMalas();
    else if (t.closest('#mAddP') || t.closest('#mAddP2')) addMala();
    else if ((el = t.closest('[data-delexp]'))) {
      S.expenses = S.expenses.filter(x => x.id !== el.dataset.delexp);
      save();
      render();
    }
  });
  function openTrips() {
    const cards = S.trips
      .map(t => {
        const ss = t.stops || [];
        const end = ss.length ? Math.max(...ss.map(x => dn(x.end))) : 0;
        const st0 = ss.length ? sortBy(ss, x => dn(x.start))[0] : null;
        const on = t.id === S.tripId;
        const stt = !ss.length
          ? 'rascunho'
          : end <= TODAY
            ? 'concluída'
            : st0 && dn(st0.start) <= TODAY
              ? 'em andamento'
              : 'planejada';
        return `<div style="display:flex;gap:6px;align-items:center"><button type="button" class="tcard ${on ? 'on' : ''}" data-trip="${esc(t.id)}"><span style="min-width:0"><b>${esc(t.name)}</b><small>${ss.length ? esc(fr(st0.start, ds(end))) + ' · ' + ss.filter(x => !x.sub).length + ' paradas' : (t.start && t.end ? esc(fr(t.start, t.end)) : 'sem datas') + ' · 0 paradas'}</small></span><span class="pill ${on ? 'now' : ''}">${on ? 'atual' : stt}</span></button><button type="button" class="x" data-tripedit="${esc(t.id)}" aria-label="Editar ${esc(t.name)}">⋯</button></div>`;
      })
      .join('');
    openDlg({
      title: 'Suas viagens',
      sub: S.trips.length + ' viage' + (S.trips.length === 1 ? 'm' : 'ns'),
      body: `<div style="display:flex;flex-direction:column;gap:10px">${cards}</div><button type="button" class="btn big" id="newTrip" style="border-style:dashed">+ Nova viagem</button><p class="mute" style="font-size:13px">Cada viagem tem o próprio roteiro, custos, mala e meta. O passaporte vale para todas.</p><div style="display:flex;gap:16px;flex-wrap:wrap"><button type="button" class="lnk" id="dataExp">Exportar dados</button><button type="button" class="lnk" id="dataImp">Importar dados</button></div>`
    });
  }
  function exportData() {
    const txt = JSON.stringify(S);
    const done = ok =>
      openDlg({
        sub: 'Dados',
        title: ok ? 'Dados copiados' : 'Copie os dados',
        body:
          `<p class="mute" style="font-size:14px">${ok ? 'Tudo foi copiado. No outro aparelho, abra Suas viagens → Importar dados e cole.' : 'Selecione o texto abaixo e copie.'}</p>` +
          (ok ? '' : `<textarea class="json" readonly>${esc(txt)}</textarea>`)
      });
    try {
      navigator.clipboard.writeText(txt).then(
        () => done(true),
        () => done(false)
      );
    } catch (e) {
      done(false);
    }
  }
  function importData() {
    openDlg({
      sub: 'Dados',
      title: 'Importar dados',
      ok: 'Importar',
      body: '<p class="mute" style="font-size:14px">Cole o texto copiado em "Exportar dados" no outro aparelho. Isso substitui os dados deste aparelho.</p><textarea class="json" data-k="json" required placeholder="Cole aqui"></textarea>',
      onSave: () => {
        try {
          const o = JSON.parse(val('json'));
          if (!o || !(o.trips || o.stops)) throw 0;
          S = o;
          ensure();
          sel = null;
          malaWho = 0;
        } catch (e) {
          const i = $('dlgBody').querySelector('[data-k=json]');
          i.setCustomValidity('Texto inválido: copie de novo em Exportar dados');
          i.reportValidity();
          i.oninput = () => i.setCustomValidity('');
          return false;
        }
      }
    });
  }
  function newTrip() {
    openDlg({
      sub: 'Nova viagem',
      title: 'Para onde vai a próxima?',
      ok: 'Criar',
      body:
        `<div class="grid">${fld('name', 'Nome da viagem', '', { req: 1, full: 1, ph: 'Ex.: Japão 2027' })}${fld('start', 'Início', '', { t: 'date' })}${fld('end', 'Fim', '', { t: 'date' })}</div>` +
        sw('copyMala', 'Copiar a mala da viagem atual', false) +
        sw('active', 'Deixar como viagem atual', true),
      onSave: () => {
        const cur = trip();
        const mala =
          val('copyMala') && cur.mala
            ? {
                people: [...cur.mala.people],
                items: cur.mala.items.map(i => ({ ...i, id: uid('m'), done: false }))
              }
            : { people: ['Minha', 'Dela', 'Juntos'], items: [] };
        const t = {
          id: uid('t'),
          name: val('name'),
          start: val('start'),
          end: val('end'),
          stops: [],
          legs: [],
          stays: [],
          expenses: [],
          mala,
          plan: {
            cur: cur.plan ? cur.plan.cur : 'EUR',
            goal: 0,
            base: 0,
            target: '',
            deposits: [],
            rem: { on: false, day: 5, time: '09:00' },
            rates: { ...(cur.plan ? cur.plan.rates : {}) },
            ratesAt: '',
            chg: {},
            lastNotified: ''
          }
        };
        S.trips.push(t);
        if (val('active')) {
          S.tripId = t.id;
          sel = null;
          malaWho = 0;
        }
      }
    });
  }
  function editTrip(id) {
    const t = S.trips.find(x => x.id === id);
    if (!t) return;
    openDlg({
      sub: 'Viagem',
      title: 'Editar viagem',
      body: `<div class="grid">${fld('name', 'Nome', t.name, { req: 1, full: 1 })}${fld('start', 'Início', t.start, { t: 'date' })}${fld('end', 'Fim', t.end, { t: 'date' })}</div><p class="mute" style="font-size:13px">Com paradas cadastradas, as datas vêm do roteiro.</p>`,
      onSave: () => {
        t.name = val('name');
        t.start = val('start');
        t.end = val('end');
      },
      onDel:
        S.trips.length > 1
          ? () => {
              S.trips.splice(S.trips.indexOf(t), 1);
              if (S.tripId === id) S.tripId = S.trips[0].id;
              sel = null;
            }
          : null
    });
  }
  function addMala() {
    const M = S.mala;
    openDlg({
      sub: 'Mala',
      title: 'Nova mala',
      ok: 'Criar',
      body: `<div class="grid">${fld('name', 'De quem é', '' + '', { req: 1, full: 1, ph: 'Ex.: Lucas' })}</div><p class="mute" style="font-size:13px">Cada pessoa tem a própria lista. A mala compartilhada continua valendo para todos.</p>`,
      onSave: () => {
        M.people.push(val('name'));
        malaWho = M.people.length - 1;
      }
    });
  }
  function manageMalas() {
    const M = S.mala;
    openDlg({
      sub: 'Mala',
      title: 'Gerenciar malas',
      body: `<div style="display:flex;flex-direction:column;gap:10px">${M.people.map((p, i) => `<div style="display:flex;gap:8px;align-items:flex-end"><label style="flex:1">${i === 0 ? 'Nome' : ''}<input data-k="p${i}" value="${esc(p)}" required></label><span class="mute" style="font-size:13px;padding-bottom:12px;white-space:nowrap">${M.items.filter(x => x.who === i).length} itens</span>${M.people.length > 1 ? `<button type="button" class="btn" data-mrm="${i}" style="min-height:46px">Excluir</button>` : ''}</div>`).join('')}</div><button type="button" class="btn big" id="mAddP3" style="border-style:dashed">+ Adicionar mala</button>`,
      onSave: () => {
        M.people = M.people.map((p, i) => val('p' + i) || p);
      }
    });
  }
  function delMala(i) {
    const M = S.mala;
    const n = M.items.filter(x => x.who === i).length;
    openDlg({
      sub: 'Mala',
      title: `Excluir a mala "${M.people[i]}"?`,
      body: `<p class="mute">${n ? `Os ${n} ${n === 1 ? 'item' : 'itens'} dessa mala também serão apagados.` : 'Essa mala está vazia.'}</p>`,
      onDel: () => {
        M.items = M.items
          .filter(x => x.who !== i)
          .map(x => (x.who > i ? { ...x, who: x.who - 1 } : x));
        M.people.splice(i, 1);
        if (malaWho >= i && malaWho > 0) malaWho--;
      }
    });
  }
  function alertBox(m) {
    openDlg({ title: m, body: '' });
  }
  document.addEventListener('change', e => {
    const t = e.target;
    if (t.matches('[data-dtog]')) {
      setDocDone(t.dataset.dtog, t.checked);
      save();
      render();
      return;
    }
    if (t.matches('[data-visaok]')) {
      const tr = trip();
      tr.visaOk = tr.visaOk || {};
      if (t.checked) tr.visaOk[t.dataset.visaok] = true;
      else delete tr.visaOk[t.dataset.visaok];
      save();
      render();
      return;
    }
    if (t.matches('[data-mtog]')) {
      const i = S.mala.items.find(x => x.id === t.dataset.mtog);
      if (i) {
        i.done = t.checked;
        save();
        render();
      }
    } else if (t.id === 'ppSel') {
      S.passport = t.value;
      save();
      render();
    } else if (t.id === 'budget') {
      S.budget = Math.max(0, +t.value || 0);
      save();
      render();
    } else if (t.id === 'remDay') {
      S.plan.rem.day = Math.min(28, Math.max(1, +t.value || 1));
      S.plan.lastNotified = '';
      save();
      render();
    } else if (t.id === 'remTime') {
      S.plan.rem.time = t.value || '09:00';
      S.plan.lastNotified = '';
      save();
      render();
    } else if (t.id === 'cvF') render();
  });
  let obsT = null;
  document.addEventListener('input', e => {
    const t = e.target;
    if (t.id === 'obs') {
      const s = S.stops.find(x => x.id === t.dataset.id);
      if (s) {
        s.obs = t.value;
        clearTimeout(obsT);
        obsT = setTimeout(save, 800);
      }
    } else if (t.id === 'vSearch') {
      vQuery = t.value;
      render();
    } else if (t.id === 'cvA') {
      cvFormat(t);
      convUpd();
    }
  });

  /* ---------- boot ---------- */
  try {
    const l = localStorage.getItem('mochilao4');
    if (l) {
      const o = JSON.parse(l);
      if (o && (o.stops || o.trips)) S = o;
    }
  } catch (e) {}
  ensure();
  route();
  render();
  if (CAP && CAPP.Preferences) {
    CAPP.Preferences.get({ key: 'mochilao' })
      .then(r => {
        if (r && r.value) {
          try {
            const o = JSON.parse(r.value);
            if (o && (o.trips || o.stops)) {
              S = o;
              ensure();
              render();
            }
          } catch (e) {}
        }
        status('Salvo no iPhone');
        scheduleNative();
      })
      .catch(() => {});
  }
  loadRates();
  setInterval(() => {
    if (!document.hidden) loadRates();
  }, 5 * 60e3);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) loadRates();
  });
  if (BRIDGE) {
    status('Salvo no Mac');
    setTimeout(checkReminder, 1500);
    setInterval(checkReminder, 10 * 60e3);
  }
  (async () => {
    try {
      art = await window.claude?.use?.('artifact');
    } catch (e) {
      art = null;
    }
    if (art) {
      try {
        const st = JSON.parse(JSON.stringify(window.MOCHILAO_DADOS));
        if (st && (st.stops || st.trips)) {
          S = st;
          ensure();
          render();
        }
      } catch (e) {}
    } else if (!BRIDGE) status('Salvo neste navegador');
    try {
      const desk = await window.claude?.use?.('desktop');
      if (desk?.fs) {
        DESK = desk;
        await setupDesktop();
      } else if (desk?.install) {
        const stI = await desk.install.state();
        const b = $('install');
        if (stI === 'available') {
          b.hidden = false;
          b.textContent = 'Instalar no Mac';
          b.onclick = () => desk.install.request().catch(() => {});
        } else if (stI === 'installed' && desk.install.open) {
          b.hidden = false;
          b.textContent = 'Abrir app do Mac';
          b.onclick = () => desk.install.open().catch(() => {});
        }
      }
    } catch (e) {}
  })();
  /* ---------- app instalado pelo Claude (Mac) ---------- */
  function drawIcon() {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const x = c.getContext('2d');
    x.fillStyle = '#111';
    x.beginPath();
    x.roundRect(16, 16, 224, 224, 48);
    x.fill();
    x.strokeStyle = '#fff';
    x.lineWidth = 7;
    x.setLineDash([12, 10]);
    x.beginPath();
    for (let i = 0; i <= 40; i++) {
      const px = 75 + (i / 40) * 106,
        py = 155 - 58 * Math.sin((i / 40) * Math.PI);
      i ? x.lineTo(px, py) : x.moveTo(px, py);
    }
    x.stroke();
    x.setLineDash([]);
    x.fillStyle = '#fff';
    x.beginPath();
    x.arc(75, 155, 15, 0, 7);
    x.fill();
    x.fillStyle = '#ff5a3c';
    x.beginPath();
    x.arc(181, 155, 18, 0, 7);
    x.fill();
    return c.toDataURL('image/png');
  }
  async function setupDesktop() {
    const D = DESK;
    D.app.dock.setIcon(drawIcon()).catch(() => {});
    const perm = await D.permissions.state().catch(() => ({}));
    const full = perm['full-access'] === 'granted',
      note = perm.notifications === 'granted';
    const fetchVia = async url => {
      const r = await D.childProcess.exec('curl -s --max-time 8 ' + JSON.stringify(url), {
        timeout: 10000
      });
      if (r.code !== 0 || !r.stdout) throw new Error('curl ' + r.code);
      return JSON.parse(r.stdout);
    };
    BRIDGE = {
      isApp: true,
      getRates: full
        ? async () => {
            for (const [src, fn] of RATE_SRC) {
              try {
                const o = await fn(fetchVia);
                if (Object.keys(o).length === 3) {
                  const rates = {};
                  for (const k in o) rates[k] = o[k];
                  return { src, rates };
                }
              } catch (e) {}
            }
            throw new Error('sem fonte');
          }
        : null,
      notify: note
        ? async (t, b) => D.notification.show({ body: (t + ' · ' + b).slice(0, 300) })
        : null,
      addCalendar: full
        ? async ics => {
            const tmp = (await D.os.tmpdir()) + '/lembrete-mochilao.ics';
            await D.fs.writeFile(tmp, ics, 'utf8');
            await D.shell.openPath(tmp);
          }
        : null
    };
    deskNeeds = !full || !note;
    if (full) loadRates(true);
    setTimeout(checkReminder, 1500);
    setInterval(checkReminder, 10 * 60e3);
    render();
  }
  async function askDeskPerms() {
    if (!DESK) return;
    try {
      await DESK.permissions.request(['full-access', 'notifications']);
    } catch (e) {}
    await setupDesktop();
  }
}