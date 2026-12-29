'use strict';
/* Leitura de rota: link ou texto do Google Maps, arquivo GPX/KML e, com permissão, consulta aos mapas abertos.
   O link colado nunca é visitado: só o texto dele é lido. */
const HOST_OK = /^(www\.|maps\.)?google\.(com|com\.br|pt)$/;
const coord = (lat, lon) => fin(lat, -90, 90) && fin(lon, -180, 180) && (lat || lon) ? { lat, lon } : null;
const parCoord = s => { const m = /^\s*(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)\s*$/.exec(s); return m ? coord(+m[1], +m[2]) : null; };
const limpaNome = s => String(s).replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 140);

function lerLink(t) {
  let u; try { u = new URL(t); } catch { return null; }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
  if (u.hostname === 'maps.app.goo.gl' || u.hostname === 'goo.gl') return { curto: true };
  if (!HOST_OK.test(u.hostname)) return null;
  const dec = s => { try { return decodeURIComponent(s.replace(/\+/g, ' ')); } catch { return ''; } }, q = u.searchParams;
  const ponto = s => parCoord(s) || (limpaNome(s) ? { nome: limpaNome(s) } : null);
  if (q.get('destination') || q.get('daddr')) {
    const meio = (q.get('waypoints') || '').split('|'), ps = [q.get('origin') || q.get('saddr') || '', ...meio, q.get('destination') || q.get('daddr')].filter(Boolean).map(ponto).filter(Boolean);
    return { pontos: ps };
  }
  const p = u.pathname.split('/'), i = p.indexOf('dir');
  if (i >= 0) {
    const nomes = []; for (const s of p.slice(i + 1)) { if (s.startsWith('@') || s.startsWith('data=') || s.startsWith('am=')) break; if (s) nomes.push(dec(s)); }
    const cs = [...u.href.matchAll(/!1d(-?\d+\.\d+)!2d(-?\d+\.\d+)/g)].map(m => coord(+m[2], +m[1])).filter(Boolean);
    const diretos = nomes.map(ponto).filter(Boolean);
    if (cs.length >= 2 && cs.length >= diretos.length) return { pontos: cs.map((c, k) => cs.length === diretos.length ? { ...diretos[k], ...c } : c), nomes: diretos.map(d => d.nome).filter(Boolean) };
    return { pontos: diretos };
  }
  const m = /!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/.exec(u.href), j = p.indexOf('place');
  if (j >= 0) return { pontos: [{ nome: limpaNome(dec(p[j + 1] || '')), ...(m ? coord(+m[1], +m[2]) : {}) }] };
  return null;
}
/* "Rota mais rápida, 4 h 35 min, 312 km, por BR-101 e BR-282" → números */
function lerTexto(txt) {
  const t = String(txt).slice(0, 20000).replace(/\u00a0/g, ' '), km = /(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d+))?\s*km\b(?!\s*\/\s*h)/i.exec(t), o = {};
  if (km) o.dist = +(km[1].replace(/\./g, '') + '.' + (km[2] || 0));
  const d = /(\d+)\s*dias?\b/i.exec(t), a = /(\d+)\s*h(?:oras?|r?s?)?\b\s*(?:e\s*)?(?:(\d+)\s*min)?/i.exec(t), m = /(\d+)\s*min/i.exec(t);
  if (a) o.min = +a[1] * 60 + +(a[2] || 0) + (d ? d[1] * 1440 : 0); else if (m) o.min = +m[1];
  o.vias = [...new Set([...t.matchAll(/\b([A-Z]{2,3})[-\s]?(\d{2,3})\b/g)].filter(x => /^(BR|AC|AL|AP|AM|BA|CE|DF|ES|GO|MA|MT|MS|MG|PA|PB|PR|PRC|PE|PI|RJ|RN|RS|RSC|ERS|RO|RR|SC|SCT|SP|SE|TO)$/.test(x[1])).map(x => x[1] + '-' + x[2]))].slice(0, 8);
  o.terra = /n[ãa]o pavimentad|estrada de terra|vias? sem asfalto|estradas? de ch[ãa]o/i.test(t);
  const l = /https?:\/\/[^\s"'<>]+/i.exec(t); if (l) o.link = lerLink(l[0]);
  return o;
}
/* Sem mapa: a média de velocidade revela quanto do trajeto é urbano. */
function urbPorTempo(dist, min) { if (!(dist && min)) return null; const v = 95, c = 25, x = (min / 60 / dist - 1 / v) / (1 / c - 1 / v); return Math.round(Math.max(0, Math.min(1, x)) * 100); }

/* ---- geometria ---- */
const metros = (a, b) => { const r = Math.PI / 180, x = Math.sin((b.lat - a.lat) * r / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lon - a.lon) * r / 2) ** 2; return 12742000 * Math.asin(Math.min(1, Math.sqrt(x))); };
/* segs: [{km, u, t, v}] em ordem; alt: [{d (km), z}] → perfil de NP passos + totais. Descarta ondulação menor que 10 m (ruído do mapa). */
function montaPerfil(segs, alt) {
  const total = segs.reduce((a, s) => a + s.km, 0), dx = total / NP, z0 = () => new Array(NP).fill(0), P = { u: z0(), t: z0(), v: z0(), up: z0(), dn: z0(), z: [] }, pv = z0();
  if (!(total > 0)) return null;
  const espalha = (a, b, f) => { for (let k = Math.max(0, Math.floor(a / dx)); k < NP && k * dx < b; k++) { const o = Math.min(b, (k + 1) * dx) - Math.max(a, k * dx); if (o > 0) f(k, o); } };
  let d = 0; for (const s of segs) { espalha(d, d + s.km, (k, o) => { P.u[k] += o * s.u; P.t[k] += o * s.t * (1 - s.u); if (!s.u) { P.v[k] += o * s.v; pv[k] += o; } }); d += s.km; }
  let km = { u: 0, t: 0 };
  for (let k = 0; k < NP; k++) { km.u += P.u[k]; km.t += P.t[k]; const est = Math.max(dx - P.u[k], 1e-9); P.t[k] = Math.min(1, P.t[k] / est); P.u[k] = Math.min(1, P.u[k] / dx); P.v[k] = pv[k] ? Math.max(10, Math.min(140, Math.round(P.v[k] / pv[k]))) : 60; }
  const pv2 = []; for (const a of alt) if (!pv2.length || Math.abs(a.z - pv2.at(-1).z) >= 10) pv2.push(a); if (alt.length && pv2.at(-1) !== alt.at(-1)) pv2.push({ d: alt.at(-1).d, z: pv2.at(-1).z });
  for (let i = 1; i < pv2.length; i++) { const a = pv2[i - 1], b = pv2[i], L = b.d - a.d, dz = b.z - a.z; if (L > 0 && dz) espalha(a.d, b.d, (k, o) => { P[dz > 0 ? 'up' : 'dn'][k] += Math.abs(dz) * o / L; }); }
  for (let k = 0, i = 0; k <= NP; k++) { const x = k * dx; while (i < alt.length - 1 && alt[i + 1].d < x) i++; const a = alt[i], b = alt[i + 1] || a; P.z.push(a ? Math.round(a.z + (b.d > a.d ? (b.z - a.z) * Math.min(1, (x - a.d) / (b.d - a.d)) : 0)) : 0); }
  for (const k of ['u', 't', 'up', 'dn']) P[k] = P[k].map(x => Math.round(x * 1000) / 1000);
  const s = k => Math.round(P[k].reduce((a, b) => a + b, 0));
  return { dist: Math.round(total), urb: Math.round(km.u / total * 100), terra: Math.round(km.t / Math.max(total - km.u, 1e-9) * 100), sobe: s('up'), desce: s('dn'), perfil: limpaPerfil(P) };
}
/* GPX ou KML (o Google My Maps exporta KML) → pontos com altitude e hora quando houver */
function lerArquivo(txt) {
  if (txt.length > 15e6) throw { msg: 'Arquivo grande demais. O limite é 15 MB.' };
  if (/<!(DOCTYPE|ENTITY)/i.test(txt)) throw { msg: 'Este arquivo tem definições que não são aceitas por segurança.' };
  const x = lerXml(txt); if (x.querySelector('parsererror')) throw { msg: 'Não consegui ler. Use um arquivo GPX ou KML.' };
  const tag = n => [...x.getElementsByTagNameNS('*', n)], pts = [];
  let el = tag('trkpt'); if (!el.length) el = tag('rtept');
  for (const p of el.slice(0, 200000)) { const c = coord(parseFloat(p.getAttribute('lat')), parseFloat(p.getAttribute('lon'))); if (!c) continue; const e = p.getElementsByTagNameNS('*', 'ele')[0], t = p.getElementsByTagNameNS('*', 'time')[0]; pts.push({ ...c, z: e ? parseFloat(e.textContent) : NaN, t: t ? Date.parse(t.textContent) : NaN }); }
  if (!pts.length) for (const l of tag('LineString')) for (const c of (l.getElementsByTagNameNS('*', 'coordinates')[0]?.textContent || '').trim().split(/\s+/)) { if (pts.length > 200000) break; const [lon, lat, z] = c.split(',').map(Number), q = coord(lat, lon); if (q) pts.push({ ...q, z: z || NaN, t: NaN }); }
  if (pts.length < 2) throw { msg: 'O arquivo não tem um trajeto. Exporte a rota como GPX ou KML.' };
  return pts;
}
function perfilArquivo(pts) {
  const alt = [], temT = pts.every(p => isFinite(p.t)), segs = []; let d = 0, ult = 0, ref = pts[0];
  if (isFinite(ref.z)) alt.push({ d: 0, z: ref.z });
  for (let i = 1; i < pts.length; i++) {
    const km = metros(pts[i - 1], pts[i]) / 1000; d += km; if (isFinite(pts[i].z) && d - ult >= .1) { alt.push({ d, z: pts[i].z }); ult = d; }
    const kk = metros(ref, pts[i]) / 1000; if (kk >= .5 || i === pts.length - 1) { const vel = temT ? kk / Math.max((pts[i].t - ref.t) / 36e5, 1e-6) : NaN, ja = segs.reduce((a, s) => a + s.km, 0); segs.push({ km: Math.max(d - ja, 1e-6), u: temT && vel < 42 ? 1 : 0, t: 0, v: temT ? Math.max(45, Math.min(120, vel)) : 100 }); ref = pts[i]; }
  }
  const r = montaPerfil(segs, alt); return r && { ...r, semAlt: alt.length < 2, semTempo: !temT };
}

/* ---- consulta aos mapas abertos (só na versão instalada e com permissão) ---- */
const FONTES = { busca: 'https://photon.komoot.io/api/', mapa: 'https://valhalla1.openstreetmap.de/' };
async function pede(url, corpo) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), 30000);
  try {
    const r = await fetch(url, { method: corpo ? 'POST' : 'GET', body: corpo ? JSON.stringify(corpo) : undefined, signal: c.signal, credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', redirect: 'error' });
    if (r.status === 429) throw { msg: 'O serviço de mapas está ocupado. Espere um minuto e tente de novo.' };
    const j = await r.json().catch(() => null); if (!r.ok) throw { msg: j?.error_code === 154 ? 'Rota longa demais para o serviço de mapas. Divida em duas.' : 'O mapa não encontrou caminho de carro entre esses pontos.' }; return j;
  } catch (e) { throw e?.msg ? e : { msg: navigator.onLine === false ? 'Sem internet. Cole o texto do trajeto ou use uma rota salva.' : 'O serviço de mapas não respondeu. Tente de novo em instantes.' }; } finally { clearTimeout(t); }
}
async function acha(nome) {
  const j = await pede(`${FONTES.busca}?limit=1&lat=-15&lon=-50&zoom=4&q=${encodeURIComponent(nome)}`), f = j?.features?.[0], c = f && coord(f.geometry?.coordinates?.[1], f.geometry?.coordinates?.[0]);
  if (!c) throw { msg: `Não achei “${nome}”. Escreva com cidade e estado.` }; const p = f.properties || {}; return { ...c, nome: limpaNome([...new Set([p.name, p.city, p.state])].filter(x => typeof x === 'string').join(', ')) || nome };
}
const TETO_VIA = { motorway: 140, trunk: 140, primary: 90, secondary: 80, tertiary: 60, unclassified: 50 };
function segDaVia(e) {
  const cl = String(e.road_class), dens = +e.density || 0, vel = +e.speed || 50, rua = ['residential', 'service_other', 'living_street'].includes(cl);
  return { km: fin(e.length, 0, 6000) ? e.length : 0, u: !e.unpaved && (rua || (dens >= 6 && cl !== 'motorway' && vel <= 60)) ? 1 : 0, t: e.unpaved ? 1 : 0, v: Math.min(TETO_VIA[cl] || 50, dens >= 10 ? 80 : 140) };
}
async function buscaRota(pontos, kmGoogle) {
  if (pontos.length < 2) throw { msg: 'Faltou a origem ou o destino.' }; if (pontos.length > 20) throw { msg: 'São paradas demais. Use até 20.' };
  const ps = []; for (const p of pontos) ps.push(p.lat !== undefined ? p : await acha(p.nome));
  const j = await pede(FONTES.mapa + 'route', { locations: ps.map((p, i) => ({ lat: p.lat, lon: p.lon, type: i && i < ps.length - 1 ? 'through' : 'break' })), costing: 'auto', units: 'kilometers', elevation_interval: 300, directions_type: 'none' });
  const legs = j?.trip?.legs; if (!Array.isArray(legs) || !legs.length || typeof legs[0].shape !== 'string') throw { msg: 'O mapa devolveu uma resposta que não entendi.' };
  const segs = [], alt = [], vias = {}; let d = 0, detalhe = true;
  for (const l of legs) {
    const km = +l.summary?.length || 0, el = Array.isArray(l.elevation) ? l.elevation : [], iv = (+l.elevation_interval || 300) / 1000;
    el.forEach((z, i) => { if (fin(z, -500, 9000)) alt.push({ d: d + Math.min(km, i * iv), z }); });
    let t = null; try { t = await pede(FONTES.mapa + 'trace_attributes', { encoded_polyline: l.shape, costing: 'auto', shape_match: 'edge_walk', units: 'kilometers', filters: { attributes: ['edge.length', 'edge.road_class', 'edge.density', 'edge.speed', 'edge.unpaved', 'edge.names'], action: 'include' } }); } catch { }
    if (Array.isArray(t?.edges) && t.edges.length) for (const e of t.edges) { segs.push(segDaVia(e)); for (const n of Array.isArray(e.names) ? e.names : []) if (/^[A-Z]{2,3}-\d{2,3}$/.test(n)) vias[n] = (vias[n] || 0) + (+e.length || 0); }
    else { detalhe = false; const u = (urbPorTempo(km, l.summary?.time / 60) ?? 15) / 100; segs.push({ km: km * u / 2, u: 1, t: 0, v: 50 }, { km: km * (1 - u), u: 0, t: 0, v: 100 }, { km: km * u / 2, u: 1, t: 0, v: 50 }); }
    d += km;
  }
  const r = montaPerfil(segs.filter(s => s.km > 0), alt); if (!r?.perfil) throw { msg: 'O mapa devolveu uma resposta que não entendi.' };
  if (kmGoogle) r.dist = Math.max(1, Math.round(kmGoogle));
  return { ...r, vias: Object.entries(vias).sort((a, b) => b[1] - a[1]).slice(0, 4).map(x => x[0]).join(', '), detalhe, de: ps[0].nome, para: ps.at(-1).nome };
}
const linkGoogle = (de, para) => `https://www.google.com/maps/dir/?api=1&travelmode=driving&origin=${encodeURIComponent(de)}&destination=${encodeURIComponent(para)}`;
