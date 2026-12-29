'use strict';
/* Motor de cálculo: funções puras, sem tela. Base: ficha técnica GWM Tank 300 PHEV Flex. */
const SPEC = { bat: 37.11, tank: 70, evkm: 74, kml: { g: { c: 7.5, r: 7.6 }, e: { c: 5.4, r: 5.7 } }, peso: 2630, ac: 6.6, dc: 46, v2l: 3300 };
const TER = { normal: ['Normal', 1, ['2H', '4H', '4L']], neve: ['Neve', 1.12, ['4H']], montanha: ['Montanha', 1.4, ['4L']], rocha: ['Rocha', 2, ['4L']], lama: ['Lama e areia', 1.7, ['4L']], acidentada: ['Estrada acidentada', 1.3, ['4L']], expert: ['Expert', 1, ['2H', '4H']] };
const TRA = { '2H': 1, '4H': 1.05, '4L': 1.25 };
const COND = { eco: .94, normal: 1, sport: 1.12 };
const REG = { baixo: { c: 1.06, r: 1.01, d: .45 }, padrao: { c: 1, r: 1, d: .58 }, alto: { c: .96, r: .99, d: .68 } };
const PNEU = { cal: 1, m20: 1.05, m40: 1.12 };
const TETO = { nada: 1, caixa: 1.12, barraca: 1.2 };
const TRAF = { livre: [35, .94], normal: [25, 1], pesado: [14, 1.14] };
const AR = { off: 0, on: 1.2, max: 2.6 };
const EQ = [['gel', 'Geladeira portátil', 45, 24], ['luz', 'Luzes de LED', 15, 5], ['cel', 'Celulares e notebook', 60, 3], ['ven', 'Ventilador', 40, 0], ['caf', 'Cafeteira', 900, 0], ['fog', 'Fogão por indução', 1800, 0]];
const NP = 80; // passos do perfil da rota

/* ---- ajustes: valores iniciais, limites e opções aceitas ---- */
const DEF = { modo: 'viagem', paint: 'laranja', soc: 90, lit: 50, et: 0, pot: 'int', res: 30, reg: 'padrao', cond: 'normal', tra: '2H', ter: 'normal', bloq: 0, carga: 180, reb: 0, teto: 'nada', pneu: 'cal', ar: 'on', chuva: 'nao', vento: 0,
  dist: 320, urb: 15, terra: 0, vel: 100, sobe: 1200, desce: 400, dcp: 'nao', volta: 'nao', rdest: 'nao', v2l: 0, kmd: 45, dias: 5, traf: 'normal', freq: 'dia', lim: 100, tom: '6.6', pg: 6.3, pe: 4.4, pk: .85, pd: 2.2, piso: 12,
  noites: 1, camin: 20, rede: 'nao', trava: 10, perfil: null, rota: '', vias: '', ...Object.fromEntries(EQ.map(e => ['q_' + e[0], e[3]])) };
const LIM = { soc: [0, 100], lit: [0, 70], et: [0, 100], res: [30, 80], bloq: [0, 3], carga: [0, 440], reb: [0, 2500], vento: [-40, 40], dist: [1, 6000], urb: [0, 100], terra: [0, 100], vel: [40, 140], sobe: [0, 30000], desce: [0, 30000], v2l: [0, 35], kmd: [5, 300], dias: [1, 7], lim: [50, 100], pg: [0, 100], pe: [0, 100], pk: [0, 50], pd: [0, 50], piso: [5, 30], noites: [1, 14], camin: [5, 60], trava: [5, 60], ...Object.fromEntries(EQ.map(e => ['q_' + e[0], [0, 24]])) };
const OPC = { modo: ['viagem', 'cidade'], paint: ['laranja', 'cinza', 'preto', 'vermelho', 'branco'], pot: ['ev', 'hev', 'int'], reg: Object.keys(REG), cond: Object.keys(COND), tra: Object.keys(TRA), ter: Object.keys(TER), teto: Object.keys(TETO), pneu: Object.keys(PNEU), ar: Object.keys(AR), chuva: ['nao', 'sim'], dcp: ['nao', 'sim'], volta: ['nao', 'sim'], rdest: ['nao', '80', '100'], traf: Object.keys(TRAF), freq: ['dia', 'dois', 'fds', 'nunca'], tom: ['6.6', '2.2'], rede: ['nao', 'sim'] };
/* Tudo que vem de fora (backup, importação, versão antiga) passa por aqui: chave desconhecida ou valor fora do limite é descartado. */
const fin = (v, a, b) => typeof v === 'number' && isFinite(v) && v >= a && v <= b;
function limpaPerfil(p) {
  if (!obj(p)) return null; const o = {};
  for (const [k, a, b, n] of [['u', 0, 1, NP], ['t', 0, 1, NP], ['v', 10, 140, NP], ['up', 0, 6000, NP], ['dn', 0, 6000, NP], ['z', -500, 9000, NP + 1]]) { if (!Array.isArray(p[k]) || p[k].length !== n || !p[k].every(x => fin(x, a, b))) return null; o[k] = p[k].slice(); }
  return o;
}
function limpaS(s) {
  const o = { ...DEF }; if (!obj(s)) return o;
  for (const k in LIM) if (fin(s[k], ...LIM[k])) o[k] = s[k];
  for (const k in OPC) if (OPC[k].includes(s[k])) o[k] = s[k];
  o.bloq = Math.round(o.bloq); if (!TER[o.ter][2].includes(o.tra)) o.tra = TER[o.ter][2][0]; if (o.tra === '2H') o.bloq = 0;
  o.perfil = limpaPerfil(s.perfil); for (const k of ['rota', 'vias']) o[k] = typeof s[k] === 'string' ? s[k].slice(0, 160) : '';
  return o;
}
const CTX = ['carga', 'reb', 'traf', 'vel', 'tra', 'ter', 'vento', 'teto', 'cond', 'pneu', 'bloq', 'chuva', 'ar', 'reg'];
function limpaLeitura(x) {
  if (!obj(x)) return null; const y = { d: String(x.d), km: x.km, cy: x.cy === 'c' ? 'c' : 'r', s0: x.s0, s1: x.s1, lit: x.lit, et: x.et ?? 0 };
  if (!(dataOk(y.d) && fin(y.km, .1, 5000) && fin(y.s0, 0, 100) && fin(y.s1, 0, 100) && fin(y.lit, 0, 500) && fin(y.et, 0, 100))) return null;
  if (obj(x.c)) { const s = limpaS(x.c); y.c = Object.fromEntries(CTX.map(k => [k, s[k]])); }
  return y;
}
const ROTA = ['dist', 'urb', 'terra', 'sobe', 'desce', 'perfil', 'vias'];
function limpaRota(t) { if (!obj(t) || typeof t.nome !== 'string' || !t.nome.trim()) return null; const s = limpaS(t); return { nome: t.nome.trim().slice(0, 60), ...Object.fromEntries(ROTA.map(k => [k, s[k]])) }; }
const mapa = (o, f, max) => Object.fromEntries(Object.entries(obj(o) ? o : {}).slice(0, max).filter(([k]) => /^[\w-]{1,24}$/.test(k) && k !== '__proto__').map(([k, v]) => [k, f(v)]).filter(e => e[1]));
const limpaD = d => ({ v: 1, S: limpaS(d?.S), R: mapa(d?.R, limpaLeitura, 5000), T: mapa(d?.T, limpaRota, 300) });

/* ---- consumo por km: kWh se elétrico, litros se combustão ---- */
const CAL0 = { e: { c: 1, r: 1 }, f: { c: 1, r: 1 }, x: { g: 1, e: 1 } };
const lhv = S => 8.9 - (8.9 - 6.1) * S.et / 100;
function rates(S, cy, cal = CAL0, chao) {
  const M = SPEC.peso + 75 + S.carga + S.reb, M0 = SPEC.peso + 75, x = S.et / 100, kE = SPEC.bat / SPEC.evkm * (cy === 'c' ? 1.012 : .985), rg = REG[S.reg][cy];
  const l = (1 - x) / SPEC.kml.g[cy] * cal.x.g + x / SPEC.kml.e[cy] * cal.x.e; let k, v;
  if (cy === 'c') { v = TRAF[S.traf][0]; k = TRAF[S.traf][1] * (.45 + .55 * M / M0); }
  else {
    v = S.tra === '4L' ? Math.min(S.vel, 40) : S.vel;
    const F = (kmh, m, vento, area) => .012 * m * 9.81 + .897 * area * (Math.max(0, kmh + vento) / 3.6) ** 2;
    k = .25 + .75 * F(v, M, S.vento, TETO[S.teto] * (S.reb ? 1.25 : 1)) / F(100, M0, 0, 1);
  }
  k *= TRA[S.tra] * TER[S.ter][1] * COND[S.cond] * PNEU[S.pneu] * (1 + .03 * S.bloq) * (S.chuva === 'sim' ? 1.05 : 1) * (chao ? 1.3 : 1);
  const aux = AR[S.ar] / v;
  return { e: (kE * k * rg + aux) * cal.e[cy], l: (l * k * (1 + (rg - 1) * .5) + aux / (.28 * lhv(S))) * cal.f[cy], v };
}
const preco = S => S.pg * (1 - S.et / 100) + S.pe * S.et / 100;
const piso = S => S.pot === 'ev' ? S.piso : S.res;

/* ---- rota em passos, com o perfil do mapa quando existe ---- */
function passos(S, cal, inv) {
  const P = S.perfil, dx = S.dist / NP, c = rates(S, 'c', cal), H = lhv(S), W = (SPEC.peso + 75 + S.carga + S.reb) * 9.81 / 3.6e6, rec = REG[S.reg].d, pu = S.urb / 100, mem = {};
  const r = v => mem[v] ??= rates({ ...S, vel: v }, 'r', cal), d = v => mem['t' + v] ??= rates({ ...S, vel: v }, 'r', cal, true);
  const ov = (a, b, p, q) => Math.max(0, Math.min(b, q) - Math.max(a, p)), st = [];
  for (let k = 0; k < NP; k++) {
    const a = k / NP, b = (k + 1) / NP, u = P ? P.u[k] : (ov(a, b, 0, pu / 2) + ov(a, b, 1 - pu / 2, 1)) * NP, t = P ? P.t[k] : S.terra / 100, v = P ? Math.min(S.vel, P.v[k]) : S.vel;
    const R = r(v), T = d(Math.min(v, 45)), mix = q => c[q] * u + (1 - u) * (R[q] * (1 - t) + T[q] * t), e0 = mix('e') * dx, l0 = mix('l') * dx, up = P ? P.up[k] : S.sobe / NP, dn = P ? P.dn[k] : S.desce / NP, [s, q] = inv ? [dn, up] : [up, dn];
    st.push({ u, e: Math.max(.1 * e0, e0 + W * (s / .85 - q * rec)), l: Math.max(.15 * l0, l0 + W * (s - q * rec * .7) / .3 / H), h: dx * (u / c.v + (1 - u) * ((1 - t) / R.v + t / T.v)) });
  }
  return inv ? st.reverse() : st;
}
function range(S, cal, cidade) {
  let e, l;
  if (cidade) { const c = rates(S, 'c', cal); e = c.e; l = c.l; }
  else { const st = passos({ ...S, sobe: 0, desce: 0, perfil: S.perfil && { ...S.perfil, up: S.perfil.up.map(() => 0), dn: S.perfil.dn.map(() => 0) } }, cal); e = st.reduce((a, q) => a + q.e, 0) / S.dist; l = st.reduce((a, q) => a + q.l, 0) / S.dist; }
  const el = Math.max(0, S.soc - piso(S)) / 100 * SPEC.bat / e;
  return { el, co: S.lit / l, tot: el + S.lit / l, kml: 1 / l, kwh: e * 100 };
}
function trip(S, cal, tank = S.lit) {
  const fl = piso(S), H = lhv(S), dx = S.dist / NP, r = { soc: S.soc, L: tank, lit: 0, kwh: 0, kmE: 0, seco: null, falha: null, dc: 0, tDC: 0, ac: 0, h: 0, pts: [[0, S.soc, tank]], ida: null, faltaV2l: 0 };
  let km = 0;
  const leg = s => {
    const Eb = Math.max(0, r.soc - fl) / 100 * SPEC.bat, tot = s.reduce((t, q) => t + q.e, 0), Eu = s.reduce((t, q) => t + q.e * q.u, 0), su = Eu ? Math.min(1, Eb / Eu) : 0, sr = tot - Eu > 1e-9 ? Math.min(1, Math.max(0, Eb - Eu) / (tot - Eu)) : 0;
    for (const q of s) {
      if (r.falha !== null) return;
      let f = S.pot === 'ev' ? Math.min(1, Math.max(0, r.soc - fl) / 100 * SPEC.bat / q.e) : S.pot === 'hev' ? Math.min(1, Eb / tot) : q.u * su + (1 - q.u) * sr, l = q.l * (1 - f);
      if (S.pot !== 'ev' && r.soc < fl - .05) { const g = Math.min((fl - r.soc) / 100 * SPEC.bat, 8 * q.h); if (r.L > g / (.3 * H) + l) { l += g / (.3 * H); r.soc += g / SPEC.bat * 100; } }
      if (l > r.L) { const falta = 1 - r.L / l; r.seco ??= km; f += (1 - f) * falta; l = r.L; }
      const e = q.e * f; r.soc -= e / SPEC.bat * 100; r.L -= l; r.lit += l; r.kwh += e; r.kmE += dx * f; r.h += q.h;
      if (r.soc < -1e-9) { r.soc = 0; r.falha = km; }
      km += dx; r.pts.push([km, Math.max(0, r.soc), r.L]);
    }
  };
  const recarga = (ate, rapida) => { if (r.falha !== null || r.soc >= ate) return; const g = (ate - r.soc) / 100 * SPEC.bat; if (rapida) { r.dc += g; r.tDC += g / SPEC.dc * 60; } else r.ac += g; r.soc = ate; r.pts.push([km, ate, r.L]); };
  const trecho = st => { if (S.dcp === 'sim') { leg(st.slice(0, NP / 2)); recarga(80, true); leg(st.slice(NP / 2)); } else leg(st); };
  trecho(passos(S, cal, false)); r.ida = { soc: r.soc, L: r.L };
  if (r.falha === null && S.v2l) { const s = r.soc - S.v2l / SPEC.bat * 100; r.faltaV2l = Math.max(0, -s) / 100 * SPEC.bat; r.kwh += S.v2l - r.faltaV2l; r.soc = Math.max(0, s); r.pts.push([km, r.soc, r.L]); }
  if (S.volta === 'sim' && r.falha === null) { if (S.rdest !== 'nao') recarga(+S.rdest, false); trecho(passos(S, cal, true)); }
  r.custo = r.lit * preco(S) + Math.max(0, r.kwh - r.dc) / .9 * S.pk + r.dc / .92 * S.pd; r.km = S.dist * (S.volta === 'sim' ? 2 : 1);
  return r;
}
function city(S, cal) {
  const c = rates(S, 'c', cal), fl = piso(S), sh = { ev: 1, hev: .6, int: .85 }[S.pot], carr = i => ({ dia: true, dois: i % 2 === 0, fds: i > 4, nunca: false })[S.freq]; let soc = S.soc, W = [];
  for (let w = 0; w < 6; w++) { W = []; for (let i = 0; i < 7; i++) {
    const km = i < S.dias ? S.kmd : 0, ini = soc, disp = Math.max(0, soc - fl) / 100 * SPEC.bat, kE = Math.min(km * sh, disp / c.e), l = (km - kE) * c.l;
    soc -= kE * c.e / SPEC.bat * 100; const fim = soc; let g = 0;
    if (carr(i) && soc < S.lim) { g = Math.min((S.lim - soc) / 100 * SPEC.bat, S.tom * 8 * .9); soc += g / SPEC.bat * 100; }
    W.push({ ini, fim, km, kE, l, g }); } }
  const t = k => W.reduce((a, b) => a + b[k], 0), m = 30.4 / 7, km = t('km') * m, lit = t('l') * m, kwh = t('g') / .9 * m;
  return { W, km, lit, kwh, pe: t('kE') / t('km') * 100, custo: lit * preco(S) + kwh * S.pk, horas: Math.max(...W.map(d => d.g)) / .9 / S.tom, tanque: lit ? S.lit / lit * 30.4 : Infinity, so: km * c.l * preco(S) };
}
/* melhor ajuste de cada par modo de potência x combustível */
function combos(S, cal, modo) {
  const out = []; let n = 0;
  for (const pot of OPC.pot) for (const et of [0, 100]) { let best = null;
    for (const res of pot === 'ev' ? [S.res] : [30, 40, 50, 60, 70, 80]) for (const reg of OPC.reg) for (const cond of OPC.cond) {
      n++; const q = { ...S, pot, et, res, reg, cond }, r = modo === 'cidade' ? city(q, cal) : trip(q, cal, 9999);
      if (!best || r.custo < best.custo - 1e-6) best = { pot, et, res, reg, cond, custo: r.custo, lit: r.lit }; }
    out.push(best); }
  return { n, list: out.sort((a, b) => a.custo - b.custo) };
}
/* até que preço o etanol compensa, com o consumo ajustado deste carro */
function etanol(S, cal, modo) {
  const L = et => { if (modo === 'cidade') return rates({ ...S, et }, 'c', cal).l; return passos({ ...S, et }, cal).reduce((a, q) => a + q.l, 0); };
  const razao = L(0) / L(100), limite = S.pg * razao; return { razao, limite, sim: S.pe <= limite, dif: Math.abs(1 - S.pe / limite) };
}
/* acampamento: consumo por dia na tomada do carro e quantos dias a bateria aguenta */
function camping(S) {
  const dia = EQ.reduce((a, [k, , w]) => a + w * S['q_' + k], 0) / 1000 / .9, pico = EQ.reduce((a, [k, , w]) => a + (S['q_' + k] ? w : 0), 0), tem = Math.max(0, S.soc - S.camin) / 100 * SPEC.bat;
  return { dia, pico, tem, dias: dia ? tem / dia : Infinity, total: dia * S.noites };
}
/* ---- aprendizado: compara cada leitura com a previsão; pesa por km e por recência ---- */
const BASE = { carga: 75, reb: 0, traf: 'normal', vel: 100, tra: '2H', ter: 'normal', vento: 0, teto: 'nada', cond: 'normal', pneu: 'cal', bloq: 0, chuva: 'nao', ar: 'on', reg: 'padrao' };
function ler(x, cal = CAL0) {
  const r = rates({ ...BASE, ...x.c, et: x.et }, x.cy, cal), e = Math.max(0, x.s0 - x.s1) / 100 * SPEC.bat / r.e, l = x.lit / r.l;
  return { razao: (e + l) / x.km, pe: e + l ? e / (e + l) : 0 };
}
function calibrar(R, agora = Date.now()) {
  const cal = clona(CAL0), L = [];
  for (const x of R) { const q = ler(x); if (q.razao > .4 && q.razao < 2.5) L.push({ x, q, w: x.km * .5 ** (Math.max(0, (agora - new Date(x.d + 'T12:00')) / 864e5) / 120) }); }
  for (const t of ['e', 'f']) for (const cy of ['c', 'r']) { let a = 60, b = 60; for (const { x, q, w } of L) if (x.cy === cy) { const p = w * (t === 'e' ? q.pe : 1 - q.pe); a += p * q.razao; b += p; } cal[t][cy] = a / b; }
  for (const c of ['g', 'e']) { let a = 60, b = 60; for (const { x, q, w } of L) { const p = w * (1 - q.pe) * (c === 'e' ? x.et : 100 - x.et) / 100; a += p * q.razao / cal.f[x.cy]; b += p; } cal.x[c] = a / b; }
  return { cal, usadas: L.length };
}
