'use strict';
/* Casca: ações, cofre, bloqueio, arquivos e instalação. */
// GitHub Pages não envia frame-ancestors: dentro de outro site o app não abre (evita cliques enganosos).
if (CONFIG.app && top !== self) { document.body.replaceChildren('Abra o Autonomia Tank 300 direto no navegador.'); throw new Error('aberto dentro de outro site'); }
var instala = null; // evento de instalação do navegador
let ultUso = Date.now(), tToast = 0, luz = null, antiga = null;
const MSG = { segredo: 'Não abriu. Confira as letras, os espaços e o teclado.', corrompido: 'Os dados não puderam ser lidos. Nada foi alterado. Restaure um backup.', formato: 'Isto não é um backup do Autonomia Tank 300.', existe: 'Já existe um diário de bordo neste aparelho. Recarregue a página.', espaco: 'O aparelho não deixou gravar. Libere espaço ou saia da navegação privada.', sumiu: 'O diário de bordo foi trocado ou apagado em outra janela. Recarregue a página.' };
const msg = e => e?.msg || MSG[e?.code] || (console.error(e), 'Não deu certo. Tente de novo.');
const muda = () => Cofre.marcar();
const usaD = d => { D = d; S = D.S; };

function toast(t, desfaz) {
  const e = $('#toast'); e.textContent = t;
  if (desfaz) { const b = document.createElement('button'); b.textContent = 'Desfazer'; b.onclick = () => { e.hidden = true; desfaz(); muda(); pinta(); }; e.append(b); }
  e.hidden = false; clearTimeout(tToast); tToast = setTimeout(() => { e.hidden = true; e.textContent = ''; }, desfaz ? 8000 : 5000);
}
/* ---- diálogos ---- */
let resp = null;
const fecha = v => { const d = $('#dlg'), r = resp; resp = null; if (d.open) d.close(); d.replaceChildren(); r?.(v ?? null); };
$('#dlg').addEventListener('cancel', e => { e.preventDefault(); fecha(); });
const abreDlg = html => { fecha(); poe($('#dlg'), html); $('#dlg').showModal(); $('#dlg [data-foco]')?.focus(); return new Promise(ok => { resp = ok; }); };
const confirma = (t, x, b) => abreDlg(h`<form data-sub="sim"><h2 id="dlg-t">${t}</h2><p>${x}</p><div class="bar"><button class="pri" data-foco>${b}</button><button type="button" data-a="fecha">Cancelar</button></div></form>`);
/* campos: [id, rótulo, tipo, extra]; salvar devolve texto de erro ou nada */
let aoSalvar = null;
function formulario(t, x, campos, b, salvar) {
  aoSalvar = salvar;
  return abreDlg(h`<form data-sub="dialogo"><h2 id="dlg-t">${t}</h2>${x ? h`<p class="mut">${x}</p>` : ''}${campos.map(([id, r, tipo, o = {}], i) => h`<label class="campo" for="x-${id}">${r}${tipo === 'area' ? h`<textarea id="x-${id}" rows="3" spellcheck="false"></textarea>` : tipo === 'escolha' ? h`<select id="x-${id}">${o.op.map(([v, n]) => h`<option value="${v}">${n}</option>`)}</select>` : h`<input id="x-${id}" type="${tipo === 'num' ? 'text' : tipo}" ${tipo === 'num' ? cru('inputmode="decimal"') : ''} ${tipo === 'file' ? h`accept="${o.ac}"` : h`value="${o.v ?? ''}" maxlength="${o.max || 200}"`} autocomplete="${o.auto || 'off'}" ${i ? '' : cru('data-foco')}>`}</label>`)}<p class="warn" id="x-erro" role="alert" hidden></p><div class="bar"><button class="pri" id="x-ok">${b}</button><button type="button" data-a="fecha">Cancelar</button></div></form>`);
}
const erroEm = (id, t) => { const e = $(id); if (e) { e.textContent = t; e.hidden = !t; } };

/* ---- porta do cofre ---- */
const porta = html => { $('#trava').hidden = false; poe($('#trava'), h`<div class="porta">${html}</div>`); $('#trava [data-foco]')?.focus(); };
const fechaPorta = () => { $('#trava').hidden = true; $('#trava').replaceChildren(); };
const usuario = h`<input type="text" name="usuario" autocomplete="username" value="Autonomia Tank 300" class="so" tabindex="-1" aria-hidden="true" readonly>`;
const erroP = h`<p class="warn" id="p-erro" role="alert" hidden></p>`, senha = (id, r, auto, foco) => h`<label class="campo" for="${id}">${r}<input type="password" id="${id}" autocomplete="${auto}" maxlength="200" required ${foco ? cru('data-foco') : ''}></label>`;
function telaAbrir(t) { porta(h`<h2>Autonomia Tank 300</h2>${t ? h`<p>${t}</p>` : ''}<form data-sub="abrir">${usuario}${senha('p-frase', 'Frase secreta', 'current-password', 1)}${erroP}<button class="pri" id="p-ok">Abrir diário de bordo</button></form><div class="bar"><button data-a="visita">Simular sem meus dados</button><button data-a="esqueci">Esqueci a frase</button></div>`); }
function telaCriar() { porta(h`<h2>Criar diário de bordo</h2><p>Ele guarda as leituras, as rotas e os ajustes do seu Tank. A frase secreta cifra tudo neste aparelho. Ela não é gravada nem enviada.</p><form data-sub="criar">${usuario}${senha('p-frase', 'Frase secreta', 'new-password', 1)}<p class="mut" id="p-forca">Quatro palavras sem relação entre si funcionam bem.</p>${senha('p-frase2', 'Repita a frase', 'new-password')}${erroP}<button class="pri" id="p-ok">Criar diário de bordo</button></form><div class="bar"><button data-a="visita">Agora não</button><button data-a="restaurar">Tenho um backup</button></div>`); }
function telaCodigo(cod) { porta(h`<h2>Guarde o código de recuperação</h2><p>Se esquecer a frase, só este código abre seus dados. Ele não será mostrado de novo.</p><p class="codigo" id="p-cod" tabindex="0">${cod}</p><div class="bar"><button data-a="copiaCod">Copiar</button></div><p class="mut">Guarde fora deste aparelho, em papel ou no gerenciador de senhas.</p><label class="chk"><input type="checkbox" id="p-guardei" data-ch="guardei"> Guardei o código</label><button class="pri" id="p-segue" data-a="visita" disabled>Continuar</button>`); }
async function ocupado(id, t, f, erro = '#p-erro') { const b = $(id), v = b.textContent; erroEm(erro, ''); b.disabled = true; b.textContent = t; await new Promise(r => setTimeout(r, 30)); try { await f(); } catch (e) { erroEm(erro, msg(e)); } finally { if (b.isConnected) { b.disabled = false; b.textContent = v; } } }
const frases = () => { const f = $('#p-frase').value, k = forcaFrase(f); if (!k.ok) throw { msg: k.t }; if (f !== $('#p-frase2').value) throw { msg: 'As duas frases estão diferentes.' }; return f; };
function entrar(r) { Cofre.assumir(r); usaD(limpaD(r.dados)); ultUso = Date.now(); edit = null; pinta(); }
async function travar(t) {
  if (!Cofre.aberto) return;
  try { await Cofre.salvar(); } catch (e) { return toast(msg(e) + ' O diário de bordo continua aberto para não perder o que falta gravar.'); }
  fecha(); $('#toast').hidden = true; $('#toast').textContent = ''; Cofre.fechar(); const cor = S.paint; usaD(limpaD({ S: { paint: cor } })); G.txt = G.de = G.para = ''; edit = null; pinta(); telaAbrir(t);
}

/* ---- arquivos ---- */
async function guarda(nome, texto) {
  if (!CONFIG.app) { const dl = await window.claude?.use?.('downloads').catch(() => null); if (!dl) { toast('Aqui não dá para guardar arquivo. Use Copiar backup.'); return false; } try { await dl.save({ filename: nome, data: texto }); return true; } catch { return false; } }
  const u = URL.createObjectURL(new Blob([texto], { type: 'application/json' })), a = document.createElement('a'); a.href = u; a.download = nome; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); return true;
}
const copiar = async (t, ok) => { try { await navigator.clipboard.writeText(t); toast(ok); } catch { toast('O navegador não deixou copiar.'); } };
const leArq = async (f, max) => { if (f.size > max) throw { msg: 'Arquivo grande demais.' }; return f.text(); };
function importa(txt) {
  let ok = 0, ruim = 0; const antes = clona(D.R);
  for (const ln of txt.split(/\r?\n/).slice(0, 5000)) {
    if (!ln.trim()) continue; const c = ln.split(/[;\t]/).map(s => s.trim()), m = /^(\d\d)\/(\d\d)\/(\d{4})$/.exec(c[0]);
    const x = /^[ce]/i.test(c[2] || '') && limpaLeitura({ d: m ? `${m[3]}-${m[2]}-${m[1]}` : c[0], km: num(c[1]), cy: /^c/i.test(c[2]) ? 'c' : 'r', s0: num(c[3]), s1: num(c[4]), lit: num(c[5]), et: num(c[6] || '0') });
    if (x) { D.R[novoId()] = x; ok++; } else ruim++;
  }
  muda(); pinta(); toast(`${ok} leitura(s) importada(s)${ruim ? `, ${ruim} linha(s) ignorada(s)` : ''}.`, ok ? () => { D.R = antes; } : null);
}
const validaL = x => !x ? 'Confira os números: km maior que zero e porcentagens de 0 a 100.' : x.s1 >= x.s0 && !x.lit ? 'Sem queda de bateria nem combustível gasto, não há consumo para aprender.' : '';
const contexto = () => Object.fromEntries(CTX.map(k => [k, S[k]]));

/* ---- rota ---- */
function aplicaRota(r, nome, aviso) {
  const antes = clona(S); Object.assign(S, limpaS({ ...S, ...Object.fromEntries(ROTA.map(k => [k, r[k] ?? DEF[k]])), sobe: r.sobe ?? 0, desce: r.desce ?? 0, perfil: r.perfil || null, vias: r.vias || '', rota: nome })); G.txt = '';
  muda(); pinta(); toast(aviso, () => usaD({ ...D, S: antes }));
}
async function lerRota() {
  const t = lerTexto(G.txt), nomes = [G.de, G.para].map(s => s.trim()); let ps = t.link?.pontos || [];
  if (nomes[0] && nomes[1]) ps = nomes.map(n => parCoord(n) || { nome: limpaNome(n) });
  if (ps.length < 2 && !t.dist) throw { msg: t.link?.curto ? 'O link curto não traz a rota dentro dele. Preencha origem e destino, ou abra o link no navegador e copie o endereço completo.' : t.link?.pontos?.length ? 'Esse link só tem o destino. No Google Maps, toque em Rotas e copie de novo.' : 'Não achei uma rota aqui. Cole o texto com km e tempo, ou o link de Rotas do Google Maps.' };
  const titulo = r => limpaNome(r?.de && r?.para ? `${r.de} a ${r.para}` : ps.length > 1 && ps[0].nome && ps.at(-1).nome ? `${ps[0].nome} a ${ps.at(-1).nome}` : 'Rota do Google Maps');
  const doTexto = extra => aplicaRota({ dist: t.dist, urb: urbPorTempo(t.dist, t.min) ?? 15, terra: t.terra ? 10 : 0, vias: t.vias.join(', ') }, titulo(), `${extra}Li ${nf(t.dist)} km${t.min ? ' e estimei o trecho urbano pelo tempo' : ''}. Confira subida, descida e terra.`);
  if (CONFIG.app && ps.length > 1) {
    if (S.rede !== 'sim') { if (!await confirma('Consultar os mapas?', 'Origem e destino serão enviados aos serviços abertos Photon (Komoot) e Valhalla (FOSSGIS), que usam o OpenStreetMap. Leituras e outros dados não saem do aparelho.', 'Permitir')) { if (t.dist) return doTexto(''); throw { msg: 'Sem a consulta, cole o texto do trajeto com km e tempo.' }; } S.rede = 'sim'; muda(); }
    try { const r = await buscaRota(ps, t.dist); return aplicaRota(r, titulo(r), `Rota lida: ${nf(r.dist)} km, ${nf(r.urb)}% urbano.${r.detalhe ? '' : ' O tipo de estrada foi estimado pelo tempo.'}`); }
    catch (e) { if (t.dist) return doTexto(msg(e) + ' '); throw e; }
  }
  if (t.dist) return doTexto('');
  if (ps.every(p => p.lat !== undefined)) { const d = Math.max(1, Math.round(ps.slice(1).reduce((a, p, i) => a + metros(ps[i], p), 0) / 1000 * 1.3)); return aplicaRota({ dist: d, urb: 15 }, titulo(), `O link não traz a distância. Estimei ${nf(d)} km pela linha reta: corrija com o valor do Google Maps.`); }
  throw { msg: 'O link não traz a distância. Cole também o texto do trajeto, com km e tempo.' };
}

/* ---- ações ---- */
const A = {
  fecha: () => fecha(), porta: () => Cofre.existe() ? telaAbrir() : telaCriar(), visita: () => fechaPorta(), travar: () => travar(),
  esqueci: () => porta(h`<h2>Entrar com o código</h2><p>Digite o código de recuperação e escolha uma frase nova. A antiga deixa de valer.</p><form data-sub="recuperar">${usuario}<label class="campo" for="p-codigo">Código de recuperação<input id="p-codigo" autocomplete="off" spellcheck="false" maxlength="60" required data-foco></label>${senha('p-frase', 'Nova frase secreta', 'new-password')}${senha('p-frase2', 'Repita a frase', 'new-password')}${erroP}<button class="pri" id="p-ok">Trocar a frase e abrir</button></form><div class="bar"><button data-a="porta">Voltar</button></div>`),
  copiaCod: () => copiar($('#p-cod').textContent, 'Código copiado. Cole no gerenciador de senhas.'),
  usa: b => { const { pot, et, res, reg, cond } = lista[+b.dataset.i], a = clona(S); Object.assign(S, { pot, et, res, reg, cond }); muda(); pinta(); toast('Combinação aplicada.', () => usaD({ ...D, S: a })); },
  pot: b => { if (OPC.pot.includes(b.dataset.v)) { S.pot = b.dataset.v; muda(); calc(); } },
  mais: b => { const k = b.dataset.k === 'soc' ? 'soc' : 'lit'; S[k] = Math.max(0, Math.min(LIM[k][1], S[k] + +b.dataset.v)); muda(); calc(); },
  cheia: async () => { try { await (document.fullscreenElement ? document.exitFullscreen() : $('#car').requestFullscreen()); } catch { toast('Este navegador não libera tela cheia aqui.'); } },
  lerRota: () => ocupado('#b-rota', 'Lendo…', lerRota, '#g-erro'),
  salvaRota: () => formulario('Salvar rota', `${nf(S.dist)} km, ${nf(S.urb)}% urbano.`, [['nome', 'Nome', 'text', { v: S.rota.slice(0, 60), max: 60 }]], 'Salvar', v => { const t = limpaRota({ ...S, nome: v.nome }); if (!t) return 'Dê um nome à rota.'; if (Object.keys(D.T).length >= 300) return 'O limite é de 300 rotas.'; D.T[novoId()] = t; muda(); pinta(); toast(Cofre.aberto ? 'Rota salva no diário de bordo.' : 'Rota guardada só até fechar. Crie um diário de bordo para gravar.'); }),
  usaRota: b => { const t = D.T[b.dataset.i]; if (t) aplicaRota(t, t.nome, 'Rota aplicada.'); },
  apagaRota: b => { const a = clona(D.T); delete D.T[b.dataset.i]; muda(); pinta(); toast('Rota apagada.', () => { D.T = a; }); },
  levaCamp: () => { S.v2l = Math.min(35, Math.ceil(camping(S).total)); muda(); pinta(); toast('Energia do acampamento somada à viagem.'); },
  rapido: () => formulario('Registrar trecho', `Saída com ${nf(S.soc)}% e ${nf(S.lit, S.lit % 1 ? 1 : 0)} L, ${S.modo === 'cidade' ? 'na cidade' : 'na estrada'}. Se recarregou antes, ajuste a bateria no app primeiro.`, [['km', 'Km rodados', 'num', { max: 8 }], ['s1', 'Bateria agora, %', 'num', { max: 6 }], ['lit', 'Combustível gasto, L', 'num', { max: 6, v: '0' }]], 'Salvar', v => {
    const x = limpaLeitura({ d: hoje(), km: num(v.km), cy: S.modo === 'cidade' ? 'c' : 'r', s0: S.soc, s1: num(v.s1), lit: num(v.lit), et: S.et, c: contexto() }), e = validaL(x); if (e) return e;
    const a = clona(D); D.R[novoId()] = x; S.soc = x.s1; S.lit = Math.max(0, S.lit - x.lit); muda(); pinta(); toast('Trecho registrado. Níveis e cálculos atualizados.', () => usaD(a)); }),
  edita: b => { edit = D.R[b.dataset.i] ? b.dataset.i : null; pinta(); scrollTo(0, 0); }, cancela: () => { edit = null; pinta(); },
  apaga: b => { const a = clona(D.R); delete D.R[b.dataset.i]; edit = null; muda(); pinta(); toast('Leitura apagada.', () => { D.R = a; }); },
  importa: () => importa($('#csv').value),
  zera: () => { const a = clona(S); Object.assign(S, limpaS({ paint: S.paint, trava: S.trava, rede: S.rede })); muda(); pinta(); toast('Ajustes no padrão. Leituras e rotas foram mantidas.', () => usaD({ ...D, S: a })); },
  backup: async () => { await Cofre.salvar(); if (await guarda(`tank300-${hoje()}.backup.json`, JSON.stringify(Cofre.ler()))) toast('Backup cifrado pronto.'); },
  copia: async () => { await Cofre.salvar(); copiar(JSON.stringify(Cofre.ler()), 'Backup cifrado copiado.'); },
  restaurar: () => formulario('Restaurar backup', Cofre.aberto ? 'Os dados do backup substituem os de agora. A frase deste aparelho continua a mesma.' : 'O diário de bordo volta com a frase e o código do dia do backup.', [['arq', 'Arquivo de backup', 'file', { ac: '.json,application/json' }], ['txt', 'Ou cole o backup copiado', 'area'], ['papel', 'Abrir com', 'escolha', { op: [['frase', 'Frase secreta da época'], ['codigo', 'Código de recuperação']] }], ['seg', 'Frase ou código', 'password']], 'Restaurar', async v => {
    const t = v.arq ? await leArq(v.arq, 20e6) : v.txt; if (!t) return 'Escolha o arquivo ou cole o backup.'; if (!v.seg) return 'Digite a frase ou o código.';
    const r = await Cofre.abrir(v.seg, v.papel === 'codigo' ? 'codigo' : 'frase', Cofre.lerBackup(t)), n = limpaD(r.dados);
    if (Cofre.aberto) { const a = clona(D); usaD(n); muda(); pinta(); toast('Backup restaurado.', () => usaD(a)); return; }
    if (Cofre.ler()) throw { code: 'existe' }; Cofre.gravar(r.b); entrar(r); fechaPorta(); toast('Backup restaurado.');
  }),
  trocarFrase: () => formulario('Trocar frase secreta', 'O código de recuperação continua valendo. Backups antigos só abrem com a frase da época.', [['at', 'Frase de agora', 'password', { auto: 'current-password' }], ['n1', 'Nova frase', 'password', { auto: 'new-password' }], ['n2', 'Repita a nova frase', 'password', { auto: 'new-password' }]], 'Trocar', async v => { const k = forcaFrase(v.n1); if (!k.ok) return k.t; if (v.n1 !== v.n2) return 'As duas frases estão diferentes.'; await Cofre.salvar(); await Cofre.trocar({ atual: v.at, frase: v.n1 }); toast('Frase trocada.'); }),
  novoCodigo: () => formulario('Novo código de recuperação', 'O código atual deixa de valer.', [['at', 'Frase secreta', 'password', { auto: 'current-password' }]], 'Gerar', async v => { await Cofre.salvar(); const c = await Cofre.trocar({ atual: v.at, codigo: true }); setTimeout(() => telaCodigo(c), 0); }),
  apagarTudo: async () => { if (!await confirma('Apagar tudo deste aparelho?', 'Leituras, rotas, ajustes e o diário de bordo serão apagados sem volta. Só um backup recupera.', 'Apagar tudo')) return; Cofre.apagar(); try { localStorage.removeItem('tank300'); } catch { } antiga = null; usaD(limpaD({})); pinta(); toast('Tudo apagado deste aparelho.'); },
  instalar: async () => { if (!instala) return; instala.prompt(); await instala.userChoice; instala = null; pinta(); }
};
const F = {
  sim: () => fecha(true),
  dialogo: () => ocupado('#x-ok', 'Um momento…', async () => { const v = {}; for (const e of $$('#dlg [id^="x-"]')) if ('value' in e && e.tagName !== 'BUTTON') v[e.id.slice(2)] = e.type === 'file' ? e.files[0] : e.type === 'password' ? e.value : e.value.trim(); const r = await aoSalvar(v); if (typeof r === 'string') throw { msg: r }; fecha(true); }, '#x-erro'),
  abrir: () => ocupado('#p-ok', 'Abrindo…', async () => { const r = await Cofre.abrir($('#p-frase').value); entrar(r); fechaPorta(); }),
  criar: () => ocupado('#p-ok', 'Criando…', async () => { const f = frases(), c = await Cofre.criar(f, D); try { localStorage.removeItem('tank300'); } catch { } antiga = null; navigator.storage?.persist?.().catch(() => { }); pinta(); telaCodigo(c); }),
  recuperar: () => ocupado('#p-ok', 'Abrindo…', async () => { const f = frases(); await Cofre.trocar({ atual: $('#p-codigo').value, papel: 'codigo', frase: f }); entrar(await Cofre.abrir(f)); fechaPorta(); toast('Frase trocada. O código continua valendo.'); }),
  leitura: () => { const g = i => $('#r-' + i).value, x = limpaLeitura({ d: g('d'), km: num(g('km')), cy: g('cy'), s0: num(g('s0')), s1: num(g('s1')), lit: num(g('lit')), et: num(g('et')), c: edit ? D.R[edit]?.c : undefined }), e = validaL(x); if (e) return erroEm('#f-erro', e); D.R[edit || novoId()] = x; edit = null; muda(); pinta(); toast('Leitura salva. Os cálculos já foram ajustados.'); }
};
const C = {
  arqCsv: async e => importa(await leArq(e.files[0], 2e6)), guardei: e => { $('#p-segue').disabled = !e.checked; },
  arqRota: async e => { erroEm('#g-erro', ''); try { const p = lerArquivo(await leArq(e.files[0], 15e6)), r = perfilArquivo(p); if (!r?.perfil) throw { msg: 'O trajeto do arquivo está vazio.' }; aplicaRota(r, limpaNome(e.files[0].name.replace(/\.\w+$/, '')) || 'Rota do arquivo', `Arquivo lido: ${nf(r.dist)} km.${r.semAlt ? ' Ele não traz altitude: ajuste subida e descida.' : ''}${r.semTempo ? ' Ajuste o trecho urbano.' : ''}`); } catch (x) { erroEm('#g-erro', msg(x)); } finally { e.value = ''; } }
};
const roda = (t, k, ...a) => Object.hasOwn(t, k) && Promise.resolve().then(() => t[k](...a)).catch(e => toast(msg(e)));
document.addEventListener('click', e => { const b = e.target.closest('button'); if (!b || b.disabled) return; if (b.dataset.aba) { vai(b.dataset.aba); try { history.replaceState(null, '', '#' + b.dataset.aba); } catch { } return; } if (b.dataset.a) roda(A, b.dataset.a, b); });
document.addEventListener('submit', e => { e.preventDefault(); roda(F, e.target.dataset.sub); });
document.addEventListener('change', e => { const k = e.target.dataset.ch; if (k && (e.target.type !== 'file' || e.target.files[0])) roda(C, k, e.target); });
document.addEventListener('toggle', e => { if (e.target.id?.startsWith('d-')) aberto[e.target.id.slice(2)] = e.target.open; }, true);
document.addEventListener('input', e => {
  const t = e.target, k = t.dataset.k, n = t.dataset.n;
  if (t.id === 'p-frase' && $('#p-forca')) $('#p-forca').textContent = forcaFrase(t.value).t;
  if (t.dataset.g) { G[t.dataset.g] = t.value; const a = $('#g-link'); if (a) { a.hidden = !(G.de.trim() && G.para.trim()); if (!a.hidden) a.href = linkGoogle(G.de.trim(), G.para.trim()); } return; }
  if (n) { const v = num(t.value); if (fin(v, ...LIM[n])) { S[n] = v; muda(); calc(true); } return; }
  if (!k) return;
  if (t.type === 'range') {
    S[k] = Math.max(LIM[k][0], Math.min(LIM[k][1], +t.value)); const o = $('#o-' + k); o.textContent = nf(S[k], +o.dataset.c) + o.dataset.u;
    if (ROTA.includes(k) && (S.perfil || S.rota)) { S.perfil = null; S.rota = S.vias = ''; toast('Você mudou a rota: agora valem os valores manuais.'); }
    muda(); calc(true); return;
  }
  const v = k === 'bloq' ? +t.value : t.value; if (k !== 'bloq' && !OPC[k]?.includes(v)) return; S[k] = v;
  if (k === 'ter' && !TER[S.ter][2].includes(S.tra)) S.tra = TER[S.ter][2][0]; if (S.tra === '2H') S.bloq = 0; muda();
  if (['ter', 'tra', 'pot', 'volta'].includes(k)) { const id = t.id, y = scrollY; pinta(); scrollTo(0, y); document.getElementById(id)?.focus({ preventScroll: true }); } else calc();
});
async function vai(a) {
  if (!Object.hasOwn(ABAS, a)) return; aba = a; if (a === 'viagem' || a === 'cidade') S.modo = a; edit = null; pinta(); scrollTo(0, 0);
  try { if (a === 'carro') luz ??= await navigator.wakeLock?.request('screen'); else { await luz?.release(); luz = null; } } catch { luz = null; }
}
addEventListener('hashchange', () => vai(location.hash.slice(1)));

/* ---- bloqueio por falta de uso ---- */
const prazo = () => S.trava * 60000;
for (const t of ['pointerdown', 'keydown', 'wheel', 'touchstart']) addEventListener(t, () => { if (Date.now() - ultUso < prazo()) ultUso = Date.now(); }, { passive: true, capture: true });
const confere = () => { if (!Cofre.aberto) return; if (Date.now() - ultUso >= prazo()) return travar('Bloqueado por falta de uso.'); if (aba === 'carro' && document.visibilityState === 'visible') ultUso = Date.now(); };
setInterval(confere, 5000); addEventListener('focus', confere);
document.addEventListener('visibilitychange', () => { confere(); if (document.visibilityState === 'hidden' && Cofre.sujo) Cofre.salvar().catch(() => { }); else if (aba === 'carro') { luz = null; vai('carro'); } });
addEventListener('beforeunload', e => { if (Cofre.sujo || Cofre.rodando) e.preventDefault(); });
Cofre.ao = { pega: () => D, recebe: d => { usaD(limpaD(d)); if (!$('#dlg').open) pinta(); }, estado: (s, e) => { if (s === 'falhou') toast('Não gravei: ' + msg(e)); } };

/* ---- partida ---- */
function inicio(q) {
  if (q?.D) usaD(limpaD(q.D));
  else try { const o = JSON.parse(localStorage.getItem('tank300')); if (o?.S) { antiga = o; usaD(limpaD({ S: o.S, R: Object.fromEntries((Array.isArray(o.R) ? o.R : []).filter(x => !x?.ex).map(x => [novoId(), x])) })); } } catch { } // amostra: sem as leituras fictícias
  const a = location.hash.slice(1); if (Object.hasOwn(ABAS, a)) aba = a; else if (Object.hasOwn(ABAS, q?.aba || '')) aba = q.aba; if (aba === 'viagem' || aba === 'cidade') S.modo = aba;
  if (!crypto?.subtle) { pinta(); return toast('Este navegador não cifra dados. Atualize-o para usar o diário de bordo.'); }
  const tem = Cofre.existe(); pinta(); if (tem) telaAbrir();
}
window.claude?.hot?.snapshot(() => Cofre.aberto ? { aba } : { aba, D });
if (window.claude?.hot?.ready) window.claude.hot.ready(inicio); else inicio(window.claude?.hot?.data);

/* ---- instalação e modo offline ---- */
if (CONFIG.app) {
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); instala = e; const b = $('#b-inst'); if (b) b.hidden = false; });
  if ('serviceWorker' in navigator) navigator.serviceWorker.register(POL.createScriptURL('sw.js')).then(r => {
    const nova = w => w?.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) { const e = $('#toast'); toast('Há uma versão nova.'); const b = document.createElement('button'); b.textContent = 'Atualizar'; b.onclick = async () => { await Cofre.salvar().catch(() => { }); navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true }); w.postMessage('atualizar'); }; e.append(b); } });
    r.addEventListener('updatefound', () => nova(r.installing));
  }).catch(e => console.error('offline indisponível', e));
}
