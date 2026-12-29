'use strict';
/* Cofre local: os dados são cifrados (AES-256-GCM) antes de ir para o armazenamento do aparelho.
   Uma chave aleatória cifra os dados e fica guardada duas vezes, embrulhada pela frase secreta e pelo
   código de recuperação (PBKDF2-SHA-256). Nenhum dos dois é gravado. Mesmo desenho do Livro-Caixa. */
const IT_FRASE = 2000000, IT_CODIGO = 200000, LUGAR = 'tank300.cofre';
const te = new TextEncoder(), td = new TextDecoder();

async function derivar(segredo, sal, it) {
  const k = await crypto.subtle.importKey('raw', te.encode(segredo.normalize('NFKC').trim()), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: sal, iterations: it, hash: 'SHA-256' }, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
async function embrulhar(bruta, segredo, it, vid, papel) {
  const sal = alea(16), iv = alea(12), k = await derivar(segredo, sal, it);
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: te.encode(`tk1|${vid}|chave|${papel}`) }, k, bruta);
  return { sal: b64(sal), iv: b64(iv), it, ct: b64(new Uint8Array(ct)) };
}
async function desembrulhar(e, segredo, vid, papel) {
  if (!(e?.it >= 100000 && e.it <= 1e7)) throw { code: 'formato' };
  const k = await derivar(segredo, deB64(e.sal), e.it);
  try { return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: deB64(e.iv), additionalData: te.encode(`tk1|${vid}|chave|${papel}`) }, k, deB64(e.ct))); }
  catch { throw { code: 'segredo' }; }
}
const chaveDados = bruta => crypto.subtle.importKey('raw', bruta, 'AES-GCM', false, ['encrypt', 'decrypt']);
async function cifrar(dek, vid, dado) {
  const iv = alea(12), ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: te.encode(`tk1|${vid}|dados`) }, dek, te.encode(JSON.stringify(dado)));
  return { iv: b64(iv), ct: b64(new Uint8Array(ct)) };
}
async function decifrar(dek, vid, c) {
  try { return JSON.parse(td.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: deB64(c.iv), additionalData: te.encode(`tk1|${vid}|dados`) }, dek, deB64(c.ct)))); }
  catch { throw { code: 'corrompido' }; }
}
/* Código de recuperação: 25 caracteres sem letras ambíguas (125 bits). */
const ALF = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const novoCodigo = () => [...alea(25)].map(b => ALF[b & 31]).join('').replace(/(.{5})(?=.)/g, '$1-');
const limpaCodigo = c => c.toUpperCase().replace(/O/g, '0').replace(/[IL]/g, '1').replace(/[^0-9A-Z]/g, '');
const seg = (papel, s) => papel === 'codigo' ? limpaCodigo(s) : s;
function forcaFrase(f) {
  const s = f.trim(), pal = s.split(/\s+/).filter(p => p.length > 2).length, dist = new Set(s).size;
  if (s.length < 12 || dist < 6) return { ok: false, t: 'Use pelo menos 12 caracteres. Quatro palavras sem relação entre si funcionam bem.' };
  if (/^(.+?)\1+$/.test(s) || /^(0?123456789|abcdef|qwerty)/i.test(s)) return { ok: false, t: 'Essa sequência é fácil de adivinhar. Escolha outra.' };
  return pal >= 4 || s.length >= 20 ? { ok: true, t: 'Frase forte.' } : { ok: true, t: 'Aceitável. Com quatro palavras ou mais fica forte.' };
}
const cofreOk = b => obj(b) && b.app === 'tank300' && b.v === 1 && typeof b.chave?.vid === 'string' && obj(b.chave.frase) && obj(b.chave.codigo) && typeof b.doc?.iv === 'string' && typeof b.doc?.ct === 'string';

const Cofre = {
  guarda: null, dek: null, base: null, rev: null, timer: 0, rodando: null, sujo: false, ao: {},
  get aberto() { return !!this.dek; },
  ler() { try { const b = JSON.parse(localStorage.getItem(LUGAR)); return cofreOk(b) ? b : null; } catch { return null; } },
  gravar(b) { try { localStorage.setItem(LUGAR, JSON.stringify(b)); } catch { throw { code: 'espaco' }; } },
  existe() { this.guarda = this.ler(); return !!this.guarda; },
  async criar(frase, dados) {
    if (this.ler()) throw { code: 'existe' };
    const vid = novoId(), bruta = alea(32), codigo = novoCodigo();
    const chave = { vid, frase: await embrulhar(bruta, frase, IT_FRASE, vid, 'frase'), codigo: await embrulhar(bruta, limpaCodigo(codigo), IT_CODIGO, vid, 'codigo') };
    const dek = await chaveDados(bruta); bruta.fill(0);
    const b = { app: 'tank300', v: 1, chave, doc: { rev: novoId(), ...await cifrar(dek, vid, dados) } };
    this.gravar(b); this.guarda = b; this.dek = dek; this.rev = b.doc.rev; this.base = clona(dados);
    return codigo;
  },
  async abrir(segredo, papel = 'frase', b = this.ler()) {
    if (!b) throw { code: 'formato' };
    const bruta = await desembrulhar(b.chave[papel], seg(papel, segredo), b.chave.vid, papel), dek = await chaveDados(bruta); bruta.fill(0);
    return { dek, b, dados: await decifrar(dek, b.chave.vid, b.doc) };
  },
  assumir({ dek, b, dados }) { this.guarda = b; this.dek = dek; this.rev = b.doc.rev; this.base = clona(dados); this.sujo = false; },
  async trocar({ atual, papel = 'frase', frase, codigo }) {
    const b = this.ler(), bruta = await desembrulhar(b.chave[papel], seg(papel, atual), b.chave.vid, papel), vid = b.chave.vid; let cod = null;
    if (frase) b.chave.frase = await embrulhar(bruta, frase, IT_FRASE, vid, 'frase');
    if (codigo) { cod = novoCodigo(); b.chave.codigo = await embrulhar(bruta, limpaCodigo(cod), IT_CODIGO, vid, 'codigo'); }
    bruta.fill(0); b.doc = this.ler().doc; this.gravar(b); this.guarda = b; return cod;
  },
  marcar() { if (!this.aberto) return; this.sujo = true; this.ao.estado?.('salvando'); clearTimeout(this.timer); this.timer = setTimeout(() => this.salvar().catch(() => { }), 500); },
  salvar() { return this.rodando ||= this._salvar().finally(() => { this.rodando = null; }); },
  async _salvar() {
    clearTimeout(this.timer);
    try {
      while (this.sujo && this.dek) {
        this.sujo = false;
        let b = this.ler(); if (!b || b.chave.vid !== this.guarda.chave.vid) throw { code: 'sumiu' };
        if (b.doc.rev !== this.rev) { const rem = await decifrar(this.dek, b.chave.vid, b.doc); this.ao.recebe(junta(this.base, this.ao.pega(), rem)); }
        const dado = clona(this.ao.pega()), rev = novoId(), doc = { rev, ...await cifrar(this.dek, b.chave.vid, dado) }, agora = this.ler();
        if (agora && agora.doc.rev !== b.doc.rev) { this.sujo = true; this.rev = null; continue; } // outra janela gravou no meio
        b = { ...agora, doc }; this.gravar(b); this.guarda = b; this.rev = rev; this.base = dado;
      }
      this.ao.estado?.('salvo');
    } catch (e) { this.sujo = true; this.ao.estado?.('falhou', e); throw e; }
  },
  fechar() { clearTimeout(this.timer); this.dek = this.base = this.rev = null; this.sujo = false; },
  lerBackup(t) { let b; try { b = JSON.parse(t); } catch { throw { code: 'formato' }; } if (!cofreOk(b)) throw { code: 'formato' }; return { app: 'tank300', v: 1, chave: b.chave, doc: b.doc }; },
  apagar() { this.fechar(); this.guarda = null; localStorage.removeItem(LUGAR); }
};
