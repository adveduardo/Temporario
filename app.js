const CHAVE = 'cartoes-revisao.v1';
const $ = (id) => document.getElementById(id);
const LETRAS = 'ABCDEFGH';

const PEDIDO = `Leia a matéria que eu mandar e monte cartões de estudo. Responda SOMENTE com um bloco de código JSON neste formato:

{"titulo":"Nome da matéria","cartoes":[
  {"modulo":"Assunto","pergunta":"Enunciado da questão","alternativas":["primeira","segunda","terceira","quarta","quinta"],"correta":"B","explicacao":"Por que esta é a certa, em uma frase."},
  {"modulo":"Assunto","frente":"Pergunta curta","verso":"Resposta curta","explicacao":"Uma dica para lembrar."}
]}

Regras: use só o que está na matéria; "correta" é a letra da alternativa certa; misture questões e cartões de pergunta curta; frases curtas e em português simples.`;

/* ---------- estado (fica só neste aparelho) ---------- */
let base = { titulo: 'Cartões de revisão', cartoes: [] };
const padrao = () => ({ colados: [], titulo: '', notas: {}, filtro: { modulo: '', tipo: '', quantos: 20 }, sessao: null });
let estado = carregar();

function carregar() {
  try {
    const s = JSON.parse(localStorage.getItem(CHAVE));
    if (s && Array.isArray(s.colados)) return { ...padrao(), ...s };
  } catch { /* dado corrompido: começa de novo */ }
  return padrao();
}
function salvar() {
  try { localStorage.setItem(CHAVE, JSON.stringify(estado)); }
  catch { recado('Não consegui salvar neste aparelho: memória cheia ou bloqueada.'); }
}

/* ---------- cartões ---------- */
const texto = (v) => (typeof v === 'string' || typeof v === 'number' ? String(v).trim() : '');
const chaveDe = (t) => t.toLowerCase().normalize('NFC').replace(/\s+/g, ' ');

function lerJSON(bruto) {
  const i = bruto.search(/[[{]/);
  const f = Math.max(bruto.lastIndexOf('}'), bruto.lastIndexOf(']'));
  if (i < 0 || f < i) throw new Error('Não encontrei JSON no texto colado.');
  const corte = bruto.slice(i, f + 1);
  try { return JSON.parse(corte); }
  catch {
    try { return JSON.parse(corte.replace(/[“”]/g, '"').replace(/,\s*([}\]])/g, '$1')); }
    catch { throw new Error('O JSON está incompleto ou com erro. Copie de novo a resposta inteira.'); }
  }
}
/** Aceita a letra ("B"), o número (0 = primeira) ou o próprio texto da alternativa certa. */
function indiceCerto(v, alternativas) {
  if (Number.isInteger(v)) return v;
  const t = texto(v);
  if (/^[a-h][).]?$/i.test(t)) return LETRAS.indexOf(t[0].toUpperCase());
  if (/^\d$/.test(t)) return Number(t);
  return alternativas.findIndex((a) => chaveDe(a) === chaveDe(t));
}
function limpar(c) {
  const comum = { modulo: texto(c?.modulo) || 'Geral', explicacao: texto(c?.explicacao), obs: texto(c?.obs) };
  const pergunta = texto(c?.pergunta) || texto(c?.frente);
  if (!pergunta) return null;
  if (Array.isArray(c.alternativas)) {
    const alternativas = c.alternativas.map((a) => texto(a).replace(/^[a-h]\)\s*/i, '')).filter(Boolean).slice(0, 8);
    const correta = indiceCerto(c.correta, alternativas);
    if (alternativas.length < 2 || !alternativas[correta]) return null;
    return { ...comum, pergunta, alternativas, correta, ...(texto(c.numero) ? { numero: texto(c.numero) } : {}) };
  }
  const verso = texto(c.verso) || texto(c.resposta);
  return verso ? { ...comum, frente: pergunta, verso } : null;
}
const idDe = (c) => chaveDe(`${c.modulo}|${c.pergunta || c.frente}`);
function todos() { return [...base.cartoes, ...estado.colados]; }
function adicionar(lista, titulo) {
  const ja = new Set(todos().map(idDe));
  let novos = 0, repetidos = 0, ignorados = 0;
  for (const item of lista) {
    const c = limpar(item);
    if (!c) { ignorados++; continue; }
    if (ja.has(idDe(c))) { repetidos++; continue; }
    ja.add(idDe(c)); estado.colados.push(c); novos++;
  }
  if (novos && texto(titulo) && !base.cartoes.length) estado.titulo = texto(titulo);
  salvar();
  return { novos, repetidos, ignorados };
}

/* ---------- desenho ---------- */
function el(tag, props = {}, ...filhos) {
  const n = Object.assign(document.createElement(tag), props);
  n.append(...filhos.flat().filter((f) => f !== null && f !== undefined && f !== false && f !== ''));
  return n;
}
let relogio;
function recado(t) {
  $('recado').textContent = t; $('recado').hidden = false;
  clearTimeout(relogio); relogio = setTimeout(() => { $('recado').hidden = true; }, 2500);
}
function mostrar(tela) {
  for (const s of document.querySelectorAll('main > section')) s.hidden = s.id !== `tela-${tela}`;
  $('andamento').hidden = tela !== 'estudar';
  if (tela === 'inicio') desenharInicio();
  scrollTo(0, 0);
}
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

/* ---------- início ---------- */
function filtrados(f = estado.filtro) {
  return todos().filter((c) => (!f.modulo || c.modulo === f.modulo) && (!f.tipo || (f.tipo === 'questao') === !!c.alternativas));
}
function fichas(alvo, opcoes, valor, escolher) {
  $(alvo).replaceChildren(...opcoes.map(([v, nome]) => {
    const b = el('button', { type: 'button', textContent: nome, onclick: () => escolher(v) });
    b.setAttribute('aria-pressed', String(v === valor));
    return b;
  }));
}
function desenharInicio() {
  const f = estado.filtro, lista = todos();
  const modulos = [...new Set(lista.map((c) => c.modulo))];
  if (f.modulo && !modulos.includes(f.modulo)) f.modulo = '';
  const muda = (campo) => (v) => { f[campo] = v; salvar(); desenharInicio(); };
  $('titulo').textContent = estado.titulo || base.titulo;
  fichas('modulos', [['', 'Tudo'], ...modulos.map((m) => [m, m])], f.modulo, muda('modulo'));
  fichas('tipos', [['', 'Misturado'], ['questao', 'Questões'], ['cartao', 'Cartões']], f.tipo, muda('tipo'));
  const n = filtrados().length;
  fichas('quantos', [[10, '10'], [20, '20'], [40, '40'], [0, `Todos (${n})`]], f.quantos, muda('quantos'));

  const vai = f.quantos ? Math.min(f.quantos, n) : n;
  $('comecar').disabled = !n;
  $('comecar').textContent = n ? `Começar (${vai})` : 'Nenhum cartão com esse filtro';
  const erradas = filtrados().filter((c) => estado.notas[idDe(c)]?.ultima === 0).length;
  $('so-erradas').hidden = !erradas;
  $('so-erradas').textContent = `Refazer só o que errei (${erradas})`;
  const s = estado.sessao;
  $('continuar').hidden = !s;
  if (s) $('continuar').textContent = `Continuar de onde parei (${s.i} de ${s.itens.length})`;

  $('placar').replaceChildren(...modulos.map((m) => {
    const doModulo = lista.filter((c) => c.modulo === m);
    const certas = doModulo.filter((c) => estado.notas[idDe(c)]?.ultima === 1).length;
    const cheio = el('i'); cheio.style.width = `${(certas / doModulo.length) * 100}%`;
    return el('li', {}, el('div', {}, el('span', { textContent: m }), el('span', { className: 'suave', textContent: `${certas} de ${doModulo.length} certas` })), el('div', { className: 'barra' }, cheio));
  }));
}

/* ---------- estudo ---------- */
function embaralhar(v) {
  const a = [...v];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
/** Alternativa como "Todas as alternativas" precisa ficar no lugar: a questão não é embaralhada. */
const presa = (c) => c.alternativas.some((a) => /\b(alternativas?|afirmativas?|respostas?|opções|anteriores)\b/i.test(a));
/** Primeiro as erradas, depois as que nunca viu, por último as que já acertou. */
function peso(c) { const n = estado.notas[idDe(c)]; return !n ? 1 : n.ultima === 0 ? 0 : 2; }
function iniciar(lista) {
  estado.sessao = {
    i: 0,
    itens: lista.map((c) => ({ id: idDe(c), ordem: c.alternativas ? (presa(c) ? c.alternativas.map((_, k) => k) : embaralhar(c.alternativas.map((_, k) => k))) : null, marcou: null, certo: null })),
  };
  salvar(); mostrar('estudar'); desenharCartao();
}
function comecar() {
  const f = estado.filtro;
  let lista = embaralhar(filtrados()).sort((a, b) => peso(a) - peso(b));
  if (f.quantos) lista = lista.slice(0, f.quantos);
  if (lista.length) iniciar(embaralhar(lista));
}
function atual() {
  const s = estado.sessao; const item = s?.itens[s.i];
  return item ? { item, cartao: todos().find((c) => idDe(c) === item.id) } : null;
}
function anotar(item, certo) {
  item.certo = certo;
  const n = estado.notas[item.id] || { certas: 0, erradas: 0 };
  certo ? n.certas++ : n.erradas++;
  n.ultima = certo ? 1 : 0;
  estado.notas[item.id] = n;
  salvar();
}
let virada = false;
function desenharCartao() {
  const s = estado.sessao; let a = atual();
  while (a && !a.cartao) { s.itens.splice(s.i, 1); a = atual(); } // cartão apagado no meio do caminho
  if (!a) return terminar();
  virada = false;
  const { item, cartao } = a;
  const feitos = s.itens.filter((x) => x.certo !== null);
  $('barra-cheia').style.width = `${(s.i / s.itens.length) * 100}%`;
  $('barra').setAttribute('aria-valuemax', s.itens.length); $('barra').setAttribute('aria-valuenow', s.i);
  $('resumo').replaceChildren(el('span', { textContent: `${s.i + 1} de ${s.itens.length}` }), el('span', { textContent: `✓ ${feitos.filter((x) => x.certo).length}   ✗ ${feitos.filter((x) => !x.certo).length}` }));
  if (cartao.alternativas) desenharQuestao(item, cartao); else desenharVirar(item, cartao);
  scrollTo(0, 0);
}
function retorno(certo, c) {
  return el('div', { className: 'retorno', role: 'status' },
    certo !== null && el('p', { className: `veredito ${certo ? 'sim' : 'nao'}`, textContent: certo ? '✓ Acertou' : '✗ Errou' }),
    c.explicacao && el('p', { textContent: c.explicacao }),
    c.obs && el('p', { className: 'nota', textContent: c.obs }));
}
function desenharQuestao(item, c) {
  const feito = item.certo !== null;
  const opcoes = item.ordem.map((k, pos) => {
    const b = el('button', { type: 'button', disabled: feito, onclick: () => marcar(k) }, el('b', { textContent: LETRAS[pos] }), el('span', { textContent: c.alternativas[k] }));
    if (feito) b.className = k === c.correta ? 'certa' : k === item.marcou ? 'errada' : 'apagada';
    return b;
  });
  $('carta').className = 'carta';
  $('carta').replaceChildren(
    el('p', { className: 'etiqueta', textContent: c.numero ? `${c.modulo} · questão ${c.numero} da prova` : c.modulo }),
    el('p', { className: 'pergunta', textContent: c.pergunta }),
    el('div', { className: 'opcoes' }, opcoes),
    feito && retorno(item.certo, c));
  $('botoes').replaceChildren(...(feito ? [el('button', { className: 'principal', id: 'seguir', textContent: ultimo() ? 'Ver resultado' : 'Próxima', onclick: seguir })] : []));
}
function marcar(k) {
  const a = atual(); if (!a || a.item.certo !== null) return;
  a.item.marcou = k;
  anotar(a.item, k === a.cartao.correta);
  desenharQuestao(a.item, a.cartao);
  $('botoes').scrollIntoView({ block: 'nearest' });
}
function desenharVirar(item, c) {
  $('carta').className = 'carta virar';
  $('carta').replaceChildren(...[
    el('p', { className: 'etiqueta', textContent: c.modulo }),
    el('p', { className: 'pergunta', textContent: c.frente }),
    ...(virada ? [el('p', { className: 'resposta', textContent: c.verso }), c.explicacao ? el('p', { className: 'dica', textContent: c.explicacao }) : null, c.obs ? el('p', { className: 'nota', textContent: c.obs }) : null] : []),
  ].filter(Boolean));
  $('botoes').replaceChildren(...(virada
    ? [el('button', { className: 'errei', id: 'errei', textContent: '✗ Errei', onclick: () => responder(false) }), el('button', { className: 'acertei', id: 'acertei', textContent: '✓ Acertei', onclick: () => responder(true) })]
    : [el('button', { className: 'principal', id: 'virar', textContent: 'Ver resposta', onclick: virar })]));
}
function virar() {
  const a = atual(); if (!a || a.cartao.alternativas || virada) return;
  virada = true; desenharVirar(a.item, a.cartao);
}
function responder(certo) {
  const a = atual(); if (!a || a.cartao.alternativas || !virada) return;
  anotar(a.item, certo); seguir();
}
const ultimo = () => estado.sessao.i >= estado.sessao.itens.length - 1;
function seguir() {
  const a = atual(); if (!a || a.item.certo === null) return;
  estado.sessao.i++; salvar();
  if (atual()) desenharCartao(); else terminar();
}

/* ---------- resultado ---------- */
function terminar() {
  const s = estado.sessao; if (!s) return mostrar('inicio');
  const porId = new Map(todos().map((c) => [idDe(c), c]));
  const feitos = s.itens.filter((x) => x.certo !== null && porId.has(x.id));
  estado.sessao = null; salvar();
  if (!feitos.length) return mostrar('inicio');
  const certos = feitos.filter((x) => x.certo).length, nota = Math.round((certos / feitos.length) * 100);
  const erradas = feitos.filter((x) => !x.certo);
  const frase = nota === 100 ? 'Tudo certo. Muito bem!' : nota >= 80 ? 'Muito bem! Falta pouco.' : nota >= 60 ? 'Bom caminho. Revise as erradas abaixo.' : 'Ainda não. Leia as erradas e refaça só elas.';
  const modulos = [...new Set(feitos.map((x) => porId.get(x.id).modulo))];
  $('tela-fim').replaceChildren(...[
    el('div', { className: 'nota-final' }, el('strong', { className: nota >= 60 ? 'sim' : 'nao', textContent: `${nota}%` }), el('p', { textContent: `${certos} de ${plural(feitos.length, 'cartão certo', 'certos')}` }), el('p', { textContent: frase })),
    erradas.length ? el('button', { className: 'principal grande', id: 'refazer', textContent: `Refazer só as erradas (${erradas.length})`, onclick: () => iniciar(embaralhar(erradas.map((x) => porId.get(x.id)))) }) : null,
    el('button', { className: `grande ${erradas.length ? 'secundario' : 'principal'}`, id: 'ao-inicio', textContent: 'Voltar ao início', onclick: () => mostrar('inicio') }),
    modulos.length > 1 ? el('h2', { textContent: 'Por assunto' }) : null,
    modulos.length > 1 ? el('ul', { className: 'placar' }, modulos.map((m) => {
      const v = feitos.filter((x) => porId.get(x.id).modulo === m), ok = v.filter((x) => x.certo).length;
      const cheio = el('i'); cheio.style.width = `${(ok / v.length) * 100}%`;
      return el('li', {}, el('div', {}, el('span', { textContent: m }), el('span', { className: 'suave', textContent: `${ok} de ${v.length}` })), el('div', { className: 'barra' }, cheio));
    })) : null,
    erradas.length ? el('h2', { textContent: 'Para revisar' }) : null,
    erradas.length ? el('ul', { className: 'revisar' }, erradas.map((x) => {
      const c = porId.get(x.id);
      return el('li', {}, el('p', { className: 'p', textContent: c.pergunta || c.frente }),
        c.alternativas && x.marcou !== null && el('p', { className: 'nao', textContent: `✗ Você marcou: ${c.alternativas[x.marcou]}` }),
        el('p', { className: 'sim', textContent: `✓ ${c.alternativas ? c.alternativas[c.correta] : c.verso}` }),
        c.explicacao && el('p', { className: 'suave', textContent: c.explicacao }));
    })) : null,
  ].filter(Boolean));
  mostrar('fim');
}

/* ---------- copiar e colar ---------- */
async function copiar(t, aviso) {
  try { await navigator.clipboard.writeText(t); recado(aviso); return true; }
  catch {
    const c = el('textarea', { value: t }); c.style.cssText = 'position:fixed;opacity:0'; document.body.append(c); c.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch { /* sem cópia */ } c.remove();
    recado(ok ? aviso : 'O navegador não deixou copiar.'); return ok;
  }
}
/** Sai com a letra da certa, no mesmo formato que o "Colar" aceita. */
const paraFora = () => JSON.stringify({ titulo: estado.titulo || base.titulo, cartoes: todos().map((c) => (c.alternativas ? { ...c, correta: LETRAS[c.correta] } : c)) }, (k, v) => (v === '' ? undefined : v), 1);

$('copiar-json').onclick = () => copiar(paraFora(), `Copiado: ${plural(todos().length, 'cartão', 'cartões')}`);
$('abrir-colar').onclick = () => { $('aviso-colar').textContent = ''; mostrar('colar'); };
$('voltar').onclick = () => mostrar('inicio');
$('colar').onclick = async () => {
  try { $('entrada').value = await navigator.clipboard.readText(); }
  catch { $('entrada').focus(); $('aviso-colar').textContent = 'Toque e segure no campo e escolha Colar.'; }
};
$('adicionar').onclick = () => {
  try {
    const d = lerJSON($('entrada').value);
    const lista = Array.isArray(d) ? d : d.cartoes ?? d.questoes ?? [d];
    if (!Array.isArray(lista)) throw new Error('O JSON precisa ter uma lista chamada "cartoes".');
    const r = adicionar(lista, d.titulo);
    $('aviso-colar').textContent = [`✅ ${plural(r.novos, 'cartão novo', 'cartões novos')}`, r.repetidos && plural(r.repetidos, 'já existia', 'já existiam'), r.ignorados && `${plural(r.ignorados, 'ignorado', 'ignorados')} por falta de pergunta ou resposta`].filter(Boolean).join(' · ');
    if (r.novos) $('entrada').value = '';
  } catch (erro) { $('aviso-colar').textContent = `⚠️ ${erro.message}`; }
};
$('pedido').textContent = PEDIDO;
$('copiar-pedido').onclick = () => copiar(PEDIDO, 'Pedido copiado');
$('zerar').onclick = () => { if (confirm('Zerar os acertos e erros deste aparelho?')) { estado.notas = {}; estado.sessao = null; salvar(); recado('Progresso zerado'); } };
$('apagar-colados').onclick = () => {
  if (!estado.colados.length) return recado('Não há cartões colados.');
  if (confirm(`Apagar ${plural(estado.colados.length, 'cartão colado', 'cartões colados')}?`)) { estado.colados = []; estado.titulo = ''; estado.sessao = null; salvar(); recado('Apagados'); }
};

/* ---------- eventos ---------- */
$('comecar').onclick = comecar;
$('continuar').onclick = () => { mostrar('estudar'); desenharCartao(); };
$('so-erradas').onclick = () => iniciar(embaralhar(filtrados().filter((c) => estado.notas[idDe(c)]?.ultima === 0)));
$('sair').onclick = terminar;
$('carta').onclick = (e) => { if (!e.target.closest('button')) virar(); };
document.addEventListener('keydown', (e) => {
  if ($('tela-estudar').hidden || e.ctrlKey || e.metaKey || e.altKey || !atual()) return;
  const { item, cartao } = atual(); const t = e.key.toUpperCase();
  if (cartao.alternativas) {
    const pos = /^[1-8]$/.test(t) ? Number(t) - 1 : t.length === 1 ? LETRAS.indexOf(t) : -1;
    if (item.certo === null && pos >= 0 && item.ordem[pos] !== undefined) { e.preventDefault(); marcar(item.ordem[pos]); }
    else if (item.certo !== null && (t === 'ENTER' || t === ' ' || t === 'ARROWRIGHT')) { e.preventDefault(); seguir(); }
  } else if (!virada && (t === 'ENTER' || t === ' ')) { e.preventDefault(); virar(); }
  else if (virada && (t === '1' || t === 'ARROWLEFT')) { e.preventDefault(); responder(false); }
  else if (virada && (t === '2' || t === 'ARROWRIGHT')) { e.preventDefault(); responder(true); }
});
// Deslizar no cartão virado: direita acertei, esquerda errei.
let x0 = null, y0 = 0;
$('carta').addEventListener('touchstart', (e) => { x0 = e.touches.length === 1 ? e.touches[0].clientX : null; y0 = e.touches[0].clientY; }, { passive: true });
$('carta').addEventListener('touchend', (e) => {
  if (x0 === null) return;
  const dx = e.changedTouches[0].clientX - x0, dy = Math.abs(e.changedTouches[0].clientY - y0); x0 = null;
  if (virada && Math.abs(dx) > 70 && dy < 60) responder(dx > 0);
}, { passive: true });

/* ---------- início ---------- */
try {
  const d = await (await fetch('dados/cartoes.json')).json();
  base = { titulo: texto(d.titulo) || base.titulo, cartoes: d.cartoes.map(limpar).filter(Boolean) };
} catch { recado('Sem internet: usando só o que já está neste aparelho.'); }
document.title = estado.titulo || base.titulo;
mostrar('inicio');
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
