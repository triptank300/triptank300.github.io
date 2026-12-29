'use strict';
/* Utilidades: todo HTML sai escapado; nada de texto externo vira marcação. Mesmo padrão do Livro-Caixa. */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"'`]/g, c => '&#' + c.charCodeAt() + ';');
class Html { constructor(s) { this.s = s; } toString() { return this.s; } }
const cru = s => new Html(String(s)); // só para trechos fixos do próprio código
const peca = v => v == null || v === false || v === true ? '' : v instanceof Html ? v.s : Array.isArray(v) ? v.map(peca).join('') : esc(v);
const h = (p, ...v) => new Html(p.reduce((a, s, i) => a + s + (i < v.length ? peca(v[i]) : ''), ''));
/* Trusted Types: só esta política cria HTML, e só a partir de h`` */
const POL = window.trustedTypes?.createPolicy ? window.trustedTypes.createPolicy('tank', { createHTML: s => s, createScriptURL: u => { if (u !== 'sw.js') throw new Error('URL recusada'); return u; } }) : { createHTML: s => s, createScriptURL: u => u };
function poe(el, html) {
  if (!(html instanceof Html)) throw new Error('poe() só aceita h``');
  el.innerHTML = POL.createHTML(html.s);
  for (const e of $$('[data-w]', el)) e.style.width = e.dataset.w + '%'; // medidas por script: a CSP proíbe style=""
  for (const e of $$('[data-h]', el)) e.style.height = e.dataset.h + '%';
}
const lerXml = t => new DOMParser().parseFromString(POL.createHTML(t), 'application/xml');

const nf = (n, c = 0) => Number(n).toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c });
const rs = (n, c = 0) => 'R$ ' + nf(n, c);
const num = s => { s = String(s ?? '').trim(); if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.'); return /^-?\d+(\.\d+)?$/.test(s) ? +s : NaN; };
const p2 = n => String(n).padStart(2, '0');
const hoje = (d = new Date()) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
const dBR = d => String(d).split('-').reverse().join('/');
const dataOk = d => { if (!/^20\d\d-\d\d-\d\d$/.test(d)) return false; const x = new Date(d + 'T12:00'); return !isNaN(x) && hoje(x) === d; };

const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); };
const deB64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const alea = n => crypto.getRandomValues(new Uint8Array(n));
const novoId = () => b64(alea(9)).replace(/\+/g, '-').replace(/\//g, '_');
const obj = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const igual = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);
const clona = x => x === undefined ? undefined : JSON.parse(JSON.stringify(x));
/* Junta cópias alteradas em duas janelas a partir da mesma base. Em conflito no mesmo campo, vale a local. */
function junta(base, loc, rem) {
  if (obj(loc) && obj(rem)) {
    const b = obj(base) ? base : {}, o = {};
    for (const k of new Set([...Object.keys(rem), ...Object.keys(loc)])) { const v = junta(b[k], loc[k], rem[k]); if (v !== undefined) o[k] = v; }
    return o;
  }
  return igual(loc, base) ? rem : loc;
}
