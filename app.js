import { createEmptyCard, fsrs, generatorParameters, Rating, State } from './vendor/ts-fsrs.mjs';

const CHAVE = 'milpalavras.v1';
const META = 1000;
const agendador = fsrs(generatorParameters({ enable_fuzz: true }));
const $ = (id) => document.getElementById(id);

const PEDIDO = `Você é meu professor de espanhol. Converse comigo em espanhol, em nível iniciante, e corrija meus erros com explicações curtas em português.

Quando eu escrever "gerar JSON", responda SOMENTE com um bloco de código JSON com as palavras novas ou que errei na conversa, neste formato:

{"palavras":[{
  "es":"la manzana",
  "pt":"a maçã",
  "pronuncia":"la man-SSÁ-na",
  "emoji":"🍎",
  "categoria":"comida",
  "frases":[
    {"es":"Como una manzana al día.","pt":"Como uma maçã por dia."},
    {"es":"La tarta de manzana está rica.","pt":"A torta de maçã está gostosa."}
  ]
}]}

Regras: substantivos com artigo; "pronuncia" escrita para um brasileiro ler, com a sílaba forte em MAIÚSCULAS; sempre 2 frases curtas com tradução; um emoji que represente a palavra.`;

/* ---------- estado ---------- */
const padrao = () => ({ palavras: {}, cartas: {}, dia: { data: '', novas: 0, certas: 0, erradas: 0 }, ajustes: { porDia: 10, frente: 'es', sotaque: 'es-ES' } });
let estado = carregar();
let atual = null, virada = false;

function carregar() {
  try {
    const salvo = JSON.parse(localStorage.getItem(CHAVE));
    if (salvo?.palavras) return { ...padrao(), ...salvo };
  } catch { /* dado corrompido: começa de novo */ }
  return padrao();
}
function salvar() {
  try { localStorage.setItem(CHAVE, JSON.stringify(estado)); }
  catch { alert('Não foi possível salvar neste aparelho (armazenamento cheio ou bloqueado).'); }
}
function hoje() {
  const d = new Date().toLocaleDateString('sv-SE');
  if (estado.dia.data !== d) estado.dia = { data: d, novas: 0, certas: 0, erradas: 0 };
  return estado.dia;
}

/* ---------- importação ---------- */
const texto = (v) => (typeof v === 'string' ? v.trim() : '');
const chaveDe = (es) => es.toLowerCase().normalize('NFC').replace(/\s+/g, ' ');

function lerJSON(bruto) {
  const i = bruto.search(/[[{]/);
  const f = Math.max(bruto.lastIndexOf('}'), bruto.lastIndexOf(']'));
  if (i < 0 || f < i) throw new Error('Não encontrei JSON no texto.');
  const corte = bruto.slice(i, f + 1);
  try { return JSON.parse(corte); }
  catch {
    try { return JSON.parse(corte.replace(/[“”]/g, '"').replace(/,\s*([}\]])/g, '$1')); }
    catch { throw new Error('O JSON está incompleto ou com erro. Peça ao ChatGPT para gerar de novo.'); }
  }
}
function limpar(p) {
  const es = texto(p?.es), pt = texto(p?.pt);
  if (!es || !pt) return null;
  return {
    es, pt,
    pronuncia: texto(p.pronuncia),
    emoji: texto(p.emoji),
    categoria: texto(p.categoria),
    imagem: /^https:\/\//.test(texto(p.imagem)) ? texto(p.imagem) : '',
    frases: (Array.isArray(p.frases) ? p.frases : [])
      .map((f) => ({ es: texto(f?.es), pt: texto(f?.pt) })).filter((f) => f.es).slice(0, 2),
  };
}
function adicionar(lista, sobrescrever = true) {
  let novas = 0, atualizadas = 0, ignoradas = 0;
  for (const item of lista) {
    const p = limpar(item);
    if (!p) { ignoradas++; continue; }
    const k = chaveDe(p.es);
    if (estado.palavras[k]) { if (!sobrescrever) continue; atualizadas++; } else novas++;
    estado.palavras[k] = p;
  }
  salvar();
  return { novas, atualizadas, ignoradas };
}

/* ---------- repetição espaçada (FSRS) ---------- */
function reviver(c) {
  return { ...c, due: new Date(c.due), last_review: c.last_review ? new Date(c.last_review) : undefined };
}
function fila() {
  const agora = Date.now();
  const fimDoDia = new Date().setHours(23, 59, 59, 999);
  const aprendendo = [], revisoes = [], novas = [], depois = [];
  for (const k of Object.keys(estado.palavras)) {
    const c = estado.cartas[k];
    if (!c) { novas.push(k); continue; }
    const due = Date.parse(c.due);
    if (c.state === State.Review) { if (due <= fimDoDia) revisoes.push(k); }
    else if (due <= agora) aprendendo.push(k);
    else if (due <= fimDoDia) depois.push(k);
  }
  const porData = (a, b) => Date.parse(estado.cartas[a].due) - Date.parse(estado.cartas[b].due);
  aprendendo.sort(porData); revisoes.sort(porData); depois.sort(porData);
  const vagas = Math.max(0, estado.ajustes.porDia - hoje().novas);
  return { aprendendo, revisoes, novas: novas.slice(0, vagas), depois, novasRestantes: novas.length };
}
function responder(acertou) {
  if (!atual || !virada) return;
  const agora = new Date();
  const antiga = estado.cartas[atual.k];
  const { card } = agendador.next(antiga ? reviver(antiga) : createEmptyCard(agora), agora, acertou ? Rating.Good : Rating.Again);
  estado.cartas[atual.k] = card;
  const d = hoje();
  if (!antiga) d.novas++;
  acertou ? d.certas++ : d.erradas++;
  salvar();
  estado.cartas[atual.k] = JSON.parse(JSON.stringify(card));
  proxima();
}

/* ---------- áudio ---------- */
function falar(frase) {
  if (!('speechSynthesis' in window)) return alert('Este navegador não tem voz.');
  speechSynthesis.cancel();
  const fala = new SpeechSynthesisUtterance(frase);
  fala.lang = estado.ajustes.sotaque;
  const vozes = speechSynthesis.getVoices();
  const voz = vozes.find((v) => v.lang.replace('_', '-') === fala.lang) || vozes.find((v) => v.lang.startsWith('es'));
  if (voz) fala.voice = voz;
  fala.rate = 0.85;
  speechSynthesis.speak(fala);
}

/* ---------- tela ---------- */
function el(tag, props = {}, ...filhos) {
  const n = Object.assign(document.createElement(tag), props);
  n.append(...filhos.filter(Boolean));
  return n;
}
const botaoSom = (frase) => el('button', { className: 'som', textContent: '🔊', title: 'Ouvir', ariaLabel: `Ouvir: ${frase}`, onclick: (e) => { e.stopPropagation(); falar(frase); } });
function figura(p) {
  if (!p.imagem) return el('div', { className: 'figura', textContent: p.emoji || '💬' });
  const img = el('img', { className: 'figura', src: p.imagem, alt: '' });
  img.onerror = () => img.replaceWith(el('div', { className: 'figura', textContent: p.emoji || '💬' }));
  return img;
}
function desenharCarta() {
  const p = estado.palavras[atual.k];
  const carta = $('carta');
  if (!virada) {
    carta.replaceChildren(
      figura(p),
      el('p', { className: 'palavra', textContent: atual.emPt ? p.pt : p.es }),
      atual.emPt ? el('p', { className: 'suave', textContent: 'Como se diz em espanhol?' }) : botaoSom(p.es),
    );
  } else {
    carta.replaceChildren(
      figura(p),
      el('p', { className: 'palavra', textContent: p.es }),
      botaoSom(p.es),
      p.pronuncia && el('p', { className: 'pronuncia', textContent: `[ ${p.pronuncia} ]` }),
      el('p', { className: 'traducao', textContent: p.pt }),
      ...p.frases.map((f) => el('div', { className: 'frase' }, botaoSom(f.es), el('p', { textContent: f.es }, el('small', { textContent: f.pt })))),
    );
  }
  $('botoes-virar').hidden = virada;
  $('botoes-nota').hidden = !virada;
}
function proxima() {
  const f = fila();
  // cartas em aprendizado primeiro; depois revisões, novas e, por fim, as que voltam ainda hoje
  const k = f.aprendendo[0] ?? f.revisoes[0] ?? f.novas[0] ?? f.depois[0];
  virada = false;
  if (k) {
    const lado = estado.ajustes.frente;
    atual = { k, emPt: lado === 'pt' || (lado === 'mix' && Math.random() < 0.5) };
    desenharCarta();
  } else {
    atual = null;
    $('carta').replaceChildren(
      el('div', { className: 'figura', textContent: '🎉' }),
      el('p', { className: 'palavra', textContent: '¡Muy bien!' }),
      el('p', { textContent: f.novasRestantes ? 'Você terminou por hoje. Volte amanhã ou aumente o limite de novas em Ajustes.' : 'Nada para revisar. Adicione palavras novas na aba Adicionar.' }),
    );
    $('botoes-virar').hidden = $('botoes-nota').hidden = true;
  }
  $('fila').textContent = `Revisar: ${f.revisoes.length + f.aprendendo.length + f.depois.length} · Novas: ${f.novas.length}`;
  resumo();
}
function virar() {
  if (!atual || virada) return;
  virada = true;
  desenharCarta();
  falar(estado.palavras[atual.k].es);
}
function resumo() {
  const total = Object.keys(estado.palavras).length;
  const aprendidas = Object.entries(estado.cartas).filter(([k, c]) => estado.palavras[k] && c.state === State.Review).length;
  const d = hoje();
  $('meta-texto').textContent = `${aprendidas} / ${META}`;
  $('barra-cheia').style.width = `${Math.min(100, (aprendidas / META) * 100)}%`;
  $('barra').setAttribute('aria-valuenow', aprendidas);
  $('resumo').textContent = `${aprendidas} aprendidas · ${total} no baralho · hoje: ✓ ${d.certas}  ✗ ${d.erradas}`;
}
function listar() {
  const q = $('busca').value.trim().toLowerCase();
  const itens = Object.entries(estado.palavras)
    .filter(([, p]) => `${p.es} ${p.pt}`.toLowerCase().includes(q))
    .sort(([, a], [, b]) => a.es.localeCompare(b.es, 'es'));
  $('lista').replaceChildren(...itens.map(([k, p]) => {
    const c = estado.cartas[k];
    const situacao = !c ? '🆕 nova' : c.state === State.Review ? '✅ aprendida' : '🔁 aprendendo';
    return el('li', {},
      el('span', { textContent: p.emoji || '💬' }),
      el('div', {}, el('b', { textContent: p.es }), el('div', { className: 'suave', textContent: `${p.pt} · ${situacao}` })),
      botaoSom(p.es));
  }));
}
function mostrar(tela) {
  for (const s of document.querySelectorAll('main > section')) s.hidden = s.id !== `tela-${tela}`;
  for (const b of document.querySelectorAll('nav button')) {
    if (b.dataset.tela === tela) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  }
  if (tela === 'estudar') proxima();
  if (tela === 'palavras') listar();
}

/* ---------- eventos ---------- */
document.querySelector('nav').onclick = (e) => { const b = e.target.closest('button'); if (b) mostrar(b.dataset.tela); };
$('virar').onclick = virar;
$('carta').onclick = virar;
$('errei').onclick = () => responder(false);
$('acertei').onclick = () => responder(true);
document.addEventListener('keydown', (e) => {
  if ($('tela-estudar').hidden || e.target.closest('button, input, textarea, select')) return;
  if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); virar(); }
  if (e.key === '1') responder(false);
  if (e.key === '2') responder(true);
});
$('pedido').textContent = PEDIDO;
$('copiar-pedido').onclick = async () => {
  try { await navigator.clipboard.writeText(PEDIDO); $('copiar-pedido').textContent = '✅ Copiado'; }
  catch { $('pedido').parentElement.open = true; }
};
$('importar').onclick = () => {
  try {
    const dados = lerJSON($('entrada').value);
    const r = adicionar(Array.isArray(dados) ? dados : dados.palavras ?? [dados]);
    $('aviso-importar').textContent = `✅ ${r.novas} novas, ${r.atualizadas} atualizadas${r.ignoradas ? `, ${r.ignoradas} ignoradas (sem "es" ou "pt")` : ''}.`;
    if (r.novas || r.atualizadas) $('entrada').value = '';
    resumo();
  } catch (erro) { $('aviso-importar').textContent = `⚠️ ${erro.message}`; }
};
$('busca').oninput = listar;
for (const [id, campo] of [['por-dia', 'porDia'], ['frente', 'frente'], ['sotaque', 'sotaque']]) {
  $(id).value = estado.ajustes[campo];
  $(id).onchange = () => {
    estado.ajustes[campo] = campo === 'porDia' ? Math.min(100, Math.max(1, parseInt($(id).value, 10) || 10)) : $(id).value;
    $(id).value = estado.ajustes[campo];
    salvar();
  };
}
$('exportar').onclick = () => {
  const a = el('a', { href: URL.createObjectURL(new Blob([JSON.stringify(estado)], { type: 'application/json' })), download: `mil-palavras-${hoje().data}.json` });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
$('restaurar').onchange = async (e) => {
  try {
    const copia = JSON.parse(await e.target.files[0].text());
    if (!copia?.palavras || !copia?.cartas) throw new Error();
    if (!confirm('Substituir o progresso deste aparelho pela cópia?')) return;
    estado = { ...padrao(), ...copia };
    salvar();
    location.reload();
  } catch { $('aviso-copia').textContent = '⚠️ Este arquivo não é uma cópia válida.'; }
  finally { e.target.value = ''; }
};

/* ---------- início ---------- */
try {
  const r = await fetch('dados/inicial.json');
  adicionar((await r.json()).palavras, false); // só acrescenta o que ainda não existe
} catch { /* sem rede na primeira visita: segue com o que houver */ }
proxima();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
