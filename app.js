const CHAVE = 'cartoes-revisao.v1';
const $ = (id) => document.getElementById(id);
const LETRAS = 'ABCDEFGH';

/** Modelo do JSON: é ele que vai no pedido para a IA, então está sempre no formato que o "Colar" aceita. */
const MODELO = {
  titulo: 'Nome da matéria',
  mapas: [{ modulo: 'Assunto', titulo: 'Nome do mapa', centro: 'Ideia principal', ramos: [{ figura: '📌', nome: 'Primeira parte', itens: ['palavra-chave', 'palavra-chave'] }, { figura: '⏰', nome: 'Segunda parte', itens: ['palavra-chave', 'palavra-chave'] }] }],
  fluxogramas: [{ modulo: 'Assunto', titulo: 'O que fazer quando...', passos: ['Primeiro passo', { pergunta: 'Aconteceu tal coisa?', sim: ['Faça isto'], nao: ['Faça aquilo'] }, 'Último passo'] }],
  macetes: [{ modulo: 'Assunto', figura: '💡', titulo: 'Nome do macete', texto: 'Frase curta, rima ou sigla que ajuda a lembrar.' }],
  cartoes: [
    { modulo: 'Assunto', pergunta: 'Enunciado da questão', alternativas: ['primeira', 'segunda', 'terceira', 'quarta', 'quinta'], correta: 'B', explicacao: 'Por que esta é a certa, em uma frase.' },
    { modulo: 'Assunto', frente: 'Pergunta curta', verso: 'Resposta curta', explicacao: 'Detalhe que ajuda a entender.', macete: 'Jeito fácil de lembrar.', figura: '🚦' },
    { modulo: 'Assunto', lacuna: 'Frase importante com a {{palavra-chave}} escondida.', explicacao: 'Por que é assim.' },
    { modulo: 'Assunto', frente: 'O que mostra esta figura?', verso: 'Resposta curta', svg: "<svg viewBox='0 0 300 180'><rect x='30' y='40' width='240' height='100' rx='12' fill='#ffb703' stroke='#222' stroke-width='4'/><text x='150' y='102' font-size='34' text-anchor='middle' fill='#222'>Exemplo</text></svg>" },
  ],
};
/** Um item por linha: menor que o JSON todo aberto e ainda fácil de ler. */
const modeloTexto = () => `{\n"titulo": ${JSON.stringify(MODELO.titulo)},\n${['mapas', 'fluxogramas', 'macetes', 'cartoes'].map((k) => `"${k}": [\n${MODELO[k].map((x) => ` ${JSON.stringify(x)}`).join(',\n')}\n]`).join(',\n')}\n}`;
const PEDIDO = `Você é um professor que prepara material para memorizar. Leia a matéria que eu mandar (texto, foto ou PDF) e monte o material completo de estudo.

Responda SOMENTE com um bloco de código JSON, exatamente neste formato:

${modeloTexto()}

O que fazer para CADA assunto da matéria:
- 1 mapa mental: de 3 a 6 ramos, com 2 a 6 itens bem curtos em cada um (palavras-chave, não frases longas).
- 1 fluxograma, quando existir sequência, decisão ou "o que fazer se". Em "passos", misture frases e perguntas com "sim" e "nao". Se o "nao" for só seguir em frente, deixe sem ele.
- 2 ou 3 macetes: siglas, rimas, comparações ou frases engraçadas que ajudem a lembrar.
- No mínimo 8 questões de múltipla escolha, com 5 alternativas e só uma certa.
- No mínimo 8 cartões de pergunta curta.
- No mínimo 5 cartões de palavra escondida ("lacuna"): escreva a frase e ponha entre {{chaves duplas}} só a palavra que preciso lembrar.
- Figuras: use "figura" com um emoji sempre que ajudar. Quando um desenho explicar melhor (placa, símbolo, esquema, peça), faça o desenho em "svg".

Regras do desenho em "svg": simples e colorido, com viewBox, no máximo 1.500 letras, aspas simples por dentro, letras grandes, sem links e sem o sinal &. Não use links de imagem: eles vencem.

Regras gerais:
- Use só o que está na matéria. Se tiver dúvida, não invente.
- "correta" é a letra da alternativa certa; varie a letra.
- Português simples e frases curtas.
- O JSON precisa estar válido: aspas duplas nos campos, sem vírgula sobrando e sem comentários.
- Se não couber em uma resposta, termine o item em que está, feche o JSON certinho e pare. Quando eu escrever "continue", mande outro bloco no mesmo formato, só com o que falta.`;

/* ---------- estado (fica só neste aparelho) ---------- */
const VAZIA = { titulo: 'Cartões de revisão', cartoes: [], extras: [] };
let doSite = VAZIA;
/** Depois de "Limpar tudo", os cartões que vêm no site deixam de aparecer neste aparelho. */
const base = () => (estado.semBase ? VAZIA : doSite);
const padrao = () => ({ colados: [], extras: [], semBase: false, titulo: '', notas: {}, filtro: { modulo: '', tipo: '', quantos: 20 }, sessao: null });
let estado = carregar();

function carregar() {
  try {
    const s = JSON.parse(localStorage.getItem(CHAVE));
    if (s && Array.isArray(s.colados)) return { ...padrao(), ...s };
  } catch { /* dado corrompido: começa de novo */ }
  return padrao();
}
function salvar() {
  try { localStorage.setItem(CHAVE, JSON.stringify(estado)); return true; }
  catch { recado('Não consegui salvar neste aparelho: memória cheia ou bloqueada.'); return false; }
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
/** Palavra escondida: {{palavra}}; aceita também o jeito do Anki, {{c1::palavra::dica}}. */
const ESCONDIDA = () => /\{\{(?:c\d+::)?([^{}]+?)(?:::([^{}]*))?\}\}/g;
/** Desenho em SVG (vai dentro de <img>, onde nenhum programa roda) ou imagem por link ou guardada no aparelho. */
function desenhoDe(c) {
  const bruto = texto(c?.svg);
  if (/^<svg[\s>]/i.test(bruto) && bruto.length <= 40000) {
    let d = new DOMParser().parseFromString(bruto.replace(/^<svg(?![^>]*\sxmlns=)/i, '<svg xmlns="http://www.w3.org/2000/svg"'), 'image/svg+xml');
    let raiz = d.querySelector('parsererror') ? null : d.documentElement;
    if (!raiz) { d = new DOMParser().parseFromString(bruto, 'text/html'); raiz = d.querySelector('svg'); } // a IA errou um sinal: o navegador conserta
    if (raiz) return { svg: new XMLSerializer().serializeToString(raiz) };
  }
  const imagem = texto(c?.imagem);
  return /^https:\/\/\S+$/i.test(imagem) || /^data:image\/(png|jpe?g|webp|gif);base64,/i.test(imagem) ? { imagem } : {};
}
function limpar(c) {
  const comum = { modulo: texto(c?.modulo) || 'Geral', explicacao: texto(c?.explicacao), obs: texto(c?.obs), macete: texto(c?.macete), figura: texto(c?.figura).slice(0, 16), ...desenhoDe(c) };
  const lacuna = texto(c?.lacuna).replace(/\[\[([^[\]]+)\]\]/g, '{{$1}}');
  if (lacuna) return ESCONDIDA().test(lacuna) ? { ...comum, lacuna } : null;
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
const idDe = (c) => chaveDe(`${c.modulo}|${c.pergunta || c.frente || c.lacuna}`);
function todos() { return [...base().cartoes, ...estado.colados]; }

/* ---------- mapas, fluxogramas, macetes e imagens ---------- */
const lista = (v) => (Array.isArray(v) ? v : v ? [v] : []);
function limparPassos(v, nivel = 0) {
  return lista(v).slice(0, 40).map((p) => {
    if (typeof p !== 'object' || !p) return texto(p);
    const pergunta = texto(p.pergunta ?? p.decisao);
    if (!pergunta) return texto(p.texto ?? p.passo);
    if (nivel > 3) return pergunta;
    return { pergunta, sim: limparPassos(p.sim, nivel + 1), nao: limparPassos(p.nao ?? p['não'], nivel + 1) };
  }).filter(Boolean);
}
function limparExtra(tipo, x) {
  if (!x || typeof x !== 'object') return null;
  const comum = { tipo, modulo: texto(x.modulo) || 'Geral', titulo: texto(x.titulo) || texto(x.centro), figura: texto(x.figura).slice(0, 16), ...desenhoDe(x) };
  if (tipo === 'mapa') {
    const ramos = lista(x.ramos).map((r) => (typeof r === 'object' && r ? { figura: texto(r.figura).slice(0, 16), nome: texto(r.nome ?? r.titulo ?? r.ramo), itens: lista(r.itens ?? r.filhos).map((i) => texto(typeof i === 'object' && i ? i.nome ?? i.texto : i)).filter(Boolean) } : { figura: '', nome: texto(r), itens: [] })).filter((r) => r.nome || r.itens.length);
    return ramos.length && comum.titulo ? { ...comum, centro: texto(x.centro) || comum.titulo, ramos } : null;
  }
  if (tipo === 'fluxo') { const passos = limparPassos(x.passos ?? x.etapas); return passos.length && comum.titulo ? { ...comum, passos } : null; }
  if (tipo === 'macete') { const t = texto(x.texto); return t ? { ...comum, titulo: comum.titulo || t.slice(0, 60), texto: t } : null; }
  return (comum.svg || comum.imagem) ? { ...comum, titulo: comum.titulo || 'Imagem' } : null;
}
/** Junta as listas do JSON, com os nomes que as IAs costumam usar. */
function extrasDe(d) {
  if (Array.isArray(d) || !d) return [];
  const de = (tipo, ...nomes) => nomes.flatMap((n) => lista(d[n])).map((x) => limparExtra(tipo, x));
  return [...de('mapa', 'mapas', 'mapas_mentais', 'mapa'), ...de('fluxo', 'fluxogramas', 'fluxos', 'fluxograma'), ...de('macete', 'macetes'), ...de('imagem', 'imagens', 'figuras')].filter(Boolean);
}
const idExtra = (x) => chaveDe(`${x.tipo}|${x.modulo}|${x.titulo}`);
const extras = () => [...base().extras, ...estado.extras];
function adicionar(cartoes, novosExtras, titulo) {
  const antes = JSON.stringify(estado);
  const ja = new Set(todos().map(idDe)), jaExtra = new Set(extras().map(idExtra));
  let novos = 0, repetidos = 0, ignorados = 0, desenhos = 0;
  for (const item of cartoes) {
    const c = limpar(item);
    if (!c) { ignorados++; continue; }
    if (ja.has(idDe(c))) { repetidos++; continue; }
    ja.add(idDe(c)); estado.colados.push(c); novos++;
  }
  for (const x of novosExtras) {
    if (jaExtra.has(idExtra(x))) { repetidos++; continue; }
    jaExtra.add(idExtra(x)); estado.extras.push(x); desenhos++;
  }
  if ((novos || desenhos) && texto(titulo) && !base().cartoes.length) estado.titulo = texto(titulo);
  if (!salvar()) { estado = JSON.parse(antes); throw new Error('Não coube na memória deste aparelho. Apague algumas imagens e tente de novo.'); }
  return { novos, desenhos, repetidos, ignorados };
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
  $('ferramentas').hidden = $('capa').hidden = tela === 'estudar';
  if (tela === 'inicio') desenharInicio();
  scrollTo(0, 0);
}
/** O que ajuda a lembrar: aparece só depois da resposta, para não entregar antes. */
function ajuda(c) {
  const fonte = c.svg ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(c.svg)}` : c.imagem;
  let foto = null;
  if (fonte) { foto = el('img', { className: 'desenho', alt: c.titulo || 'Desenho do cartão', src: fonte }); foto.onerror = () => foto.replaceWith(c.imagem ? el('p', { className: 'suave', textContent: 'A imagem deste link não abre mais.' }) : ''); }
  return [c.figura && c.tipo === undefined && el('p', { className: 'figura', textContent: c.figura }), foto, c.macete && el('p', { className: 'macete' }, `💡 ${c.macete}`)].filter(Boolean);
}
/** Frase com a palavra escondida (ou já mostrada). */
function frase(t, aberta) {
  const nos = []; let i = 0;
  for (const m of t.matchAll(ESCONDIDA())) {
    nos.push(t.slice(i, m.index), aberta ? el('span', { className: 'lacuna aberta', textContent: m[1] }) : el('span', { className: 'lacuna', title: 'palavra escondida' }, m[2] ? el('small', { textContent: m[2] }) : '\u00a0'));
    i = m.index + m[0].length;
  }
  return [...nos, t.slice(i)].filter((x) => x !== '');
}
const semChaves = (t) => t.replace(ESCONDIDA(), '$1');
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

/* ---------- início ---------- */
function filtrados(f = estado.filtro) {
  return todos().filter((c) => (!f.modulo || c.modulo === f.modulo) && (!f.tipo || f.tipo === (c.alternativas ? 'questao' : c.lacuna ? 'lacuna' : 'cartao')));
}
function fichas(alvo, opcoes, valor, escolher) {
  $(alvo).replaceChildren(...opcoes.map(([v, nome]) => {
    const b = el('button', { type: 'button', textContent: nome, onclick: () => escolher(v) });
    b.setAttribute('aria-pressed', String(v === valor));
    return b;
  }));
}
const EXTRAS = { mapa: ['🧠', 'Mapas mentais'], fluxo: ['🔀', 'Fluxogramas'], macete: ['💡', 'Macetes'], imagem: ['🖼️', 'Imagens'] };
function desenharCapa() {
  const l = todos(), certas = l.filter((c) => estado.notas[idDe(c)]?.ultima === 1).length;
  $('titulo').textContent = document.title = estado.titulo || base().titulo;
  $('capa-resumo').textContent = l.length ? `${plural(l.length, 'item', 'itens')} para revisar · ${plural(certas, 'certo', 'certos')}` : 'Nenhum cartão ainda';
  $('capa-cheia').style.width = `${l.length ? (certas / l.length) * 100 : 0}%`;
}
function desenharInicio() {
  const f = estado.filtro, lista = todos();
  const modulos = [...new Set(lista.map((c) => c.modulo))];
  if (f.modulo && !modulos.includes(f.modulo)) f.modulo = '';
  const muda = (campo) => (v) => { f[campo] = v; salvar(); desenharInicio(); };
  desenharCapa();
  const nada = !lista.length, ext = extras();
  $('vazio').hidden = !nada || ext.length > 0;
  $('comecar').hidden = $('bloco-filtros').hidden = $('bloco-placar').hidden = nada;
  $('bloco-aprender').hidden = !ext.length;
  $('atalhos').classList.toggle('par', new Set(ext.map((e) => e.tipo)).size % 2 === 0);
  $('atalhos').replaceChildren(...Object.entries(EXTRAS).map(([tipo, [figura, nome]]) => [tipo, figura, nome, ext.filter((x) => x.tipo === tipo).length]).filter((x) => x[3]).map(([tipo, figura, nome, q]) => el('button', { type: 'button', onclick: () => abrirAprender(tipo) }, el('b', { textContent: figura }), el('span', {}, nome, el('small', { textContent: q === 1 ? '1 para ver' : `${q} para ver` })))));
  fichas('modulos', [['', 'Tudo'], ...modulos.map((m) => [m, m])], f.modulo, muda('modulo'));
  fichas('tipos', [['', 'Misturado'], ['questao', 'Questões'], ['cartao', 'Cartões'], ...(lista.some((c) => c.lacuna) ? [['lacuna', 'Palavra escondida']] : [])], f.tipo, muda('tipo'));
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

/* ---------- aprender: mapas, fluxogramas, macetes e imagens ---------- */
function abrirAprender(tipo) {
  const l = extras(), tipos = Object.entries(EXTRAS).filter(([k]) => l.some((x) => x.tipo === k));
  if (!tipos.length) return mostrar('inicio');
  if (!tipos.some(([k]) => k === tipo)) tipo = tipos[0][0];
  fichas('aprender-tipos', tipos.map(([k, [figura, nome]]) => [k, `${figura} ${nome}`]), tipo, abrirAprender);
  $('aprender-lista').replaceChildren(...l.filter((x) => x.tipo === tipo).map(desenharExtra));
  mostrar('aprender');
}
function desenharExtra(x) {
  const corpo = x.tipo === 'mapa' ? [el('div', { className: 'centro', textContent: x.centro }), el('ul', { className: 'ramos' }, x.ramos.map((r) => el('li', {}, el('strong', { textContent: [r.figura, r.nome].filter(Boolean).join(' ') || '•' }), r.itens.length > 0 && el('ul', { className: 'folhas' }, r.itens.map((i) => el('li', { className: 'tampa', textContent: i }))))))]
    : x.tipo === 'fluxo' ? [desenharFluxo(x.passos)]
      : x.tipo === 'macete' ? [el('p', { className: 'macete macete-grande', textContent: x.texto })] : [];
  const cartao = el('article', { className: 'painel' });
  const treina = ['mapa', 'fluxo'].includes(x.tipo) && el('button', { type: 'button', textContent: '🙈 Esconder', onclick: () => {
    const tampar = treina.textContent.startsWith('🙈');
    for (const n of cartao.querySelectorAll('.tampa')) n.classList.toggle('tampada', tampar);
    treina.textContent = tampar ? '👁 Mostrar' : '🙈 Esconder';
    if (tampar) recado('Diga em voz alta e toque para conferir');
  } });
  const tira = x.tipo === 'imagem' && estado.extras.includes(x) && el('button', { type: 'button', textContent: 'Apagar', onclick: () => { if (confirm('Apagar esta imagem?')) { estado.extras = estado.extras.filter((y) => y !== x); salvar(); abrirAprender('imagem'); } } });
  cartao.append(el('div', { className: 'ficha-topo' }, el('div', {}, el('p', { className: 'etiqueta', textContent: x.modulo }), el('h3', { textContent: [x.figura, x.titulo].filter(Boolean).join(' ') })), treina, tira), ...corpo, ...ajuda(x));
  cartao.onclick = (e) => e.target.closest('.tampada')?.classList.remove('tampada');
  return cartao;
}
function desenharFluxo(passos) {
  const nos = [];
  passos.forEach((p, i) => {
    const fim = i === passos.length - 1;
    if (typeof p === 'string') { nos.push(el('div', { className: 'caixa tampa', textContent: p })); if (!fim) nos.push(el('div', { className: 'seta', textContent: '↓' })); return; }
    nos.push(el('div', { className: 'pergunta-fluxo', textContent: p.pergunta }));
    const lado = (nome, classe, l) => el('div', { className: classe }, el('b', { className: 'rumo', textContent: nome }), desenharFluxo(l));
    const lados = [p.sim.length > 0 && lado('Sim', 'lado-sim', p.sim), p.nao.length > 0 && lado('Não', 'lado-nao', p.nao)].filter(Boolean);
    if (lados.length) nos.push(el('div', { className: `caminhos${lados.length === 1 ? ' um' : ''}` }, lados));
    if (!fim) nos.push(el('div', { className: 'seta' }, p.sim.length && !p.nao.length ? el('span', { className: 'rotulo-nao', textContent: 'Não ' }) : p.nao.length && !p.sim.length ? el('span', { className: 'rotulo-nao sim', textContent: 'Sim ' }) : null, '↓'));
  });
  return el('div', { className: 'fluxo' }, nos);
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
    c.obs && el('p', { className: 'nota', textContent: c.obs }), ajuda(c));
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
    c.lacuna ? el('p', { className: 'pergunta' }, frase(c.lacuna, virada)) : el('p', { className: 'pergunta', textContent: c.frente }),
    ...(virada ? [c.lacuna ? null : el('p', { className: 'resposta', textContent: c.verso }), c.explicacao ? el('p', { className: 'dica', textContent: c.explicacao }) : null, c.obs ? el('p', { className: 'nota', textContent: c.obs }) : null, ...ajuda(c)] : []),
  ].filter(Boolean));
  $('botoes').replaceChildren(...(virada
    ? [el('button', { className: 'errei', id: 'errei', textContent: '✗ Errei', onclick: () => responder(false) }), el('button', { className: 'acertei', id: 'acertei', textContent: '✓ Acertei', onclick: () => responder(true) })]
    : [el('button', { className: 'principal', id: 'virar', textContent: c.lacuna ? 'Mostrar a palavra' : 'Ver resposta', onclick: virar })]));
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
      return el('li', {}, el('p', { className: 'p', textContent: c.pergunta || c.frente || semChaves(c.lacuna) }),
        c.alternativas && x.marcou !== null && el('p', { className: 'nao', textContent: `✗ Você marcou: ${c.alternativas[x.marcou]}` }),
        !c.lacuna && el('p', { className: 'sim', textContent: `✓ ${c.alternativas ? c.alternativas[c.correta] : c.verso}` }),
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
/** Sai no mesmo formato que o "Colar" aceita. Foto guardada no aparelho não vai: é grande demais para copiar. */
function paraFora() {
  const so = (tipo) => extras().filter((x) => x.tipo === tipo && !/^data:/.test(x.imagem || '')).map(({ tipo: _t, ...x }) => x);
  return JSON.stringify({ titulo: estado.titulo || base().titulo, mapas: so('mapa'), fluxogramas: so('fluxo'), macetes: so('macete'), imagens: so('imagem'), cartoes: todos().map((c) => (c.alternativas ? { ...c, correta: LETRAS[c.correta] } : c)) }, (k, v) => (v === '' || (Array.isArray(v) && !v.length) ? undefined : v), 1);
}
const copiarTudo = () => copiar(paraFora(), `Copiado: ${plural(todos().length, 'cartão', 'cartões')} e ${plural(extras().filter((x) => x.tipo !== 'imagem').length, 'mapa ou macete', 'mapas e macetes')}`);

$('copiar-json').onclick = $('limpar-copiar').onclick = copiarTudo;
$('abrir-colar').onclick = () => { $('aviso-colar').textContent = ''; mostrar('colar'); };
$('abrir-modelo').onclick = () => { mostrar('modelo'); copiar(PEDIDO, 'Pedido copiado: agora cole na IA'); };
$('abrir-limpar').onclick = () => { $('trazer-base').hidden = !estado.semBase; $('apagar-colados').hidden = !estado.colados.length && !estado.extras.length; mostrar('limpar'); };
for (const b of document.querySelectorAll('[data-inicio]')) b.onclick = () => mostrar('inicio');
$('colar').onclick = async () => {
  try { $('entrada').value = await navigator.clipboard.readText(); }
  catch { $('entrada').focus(); $('aviso-colar').textContent = 'Toque e segure no campo e escolha Colar.'; }
};
$('adicionar').onclick = () => {
  try {
    const d = lerJSON($('entrada').value);
    const cartoes = Array.isArray(d) ? d : d.cartoes ?? d.questoes ?? (d.pergunta || d.frente || d.lacuna ? [d] : []);
    const novosExtras = extrasDe(d);
    if (!Array.isArray(cartoes) || (!cartoes.length && !novosExtras.length)) throw new Error('Não achei cartões nem mapas neste JSON. Peça de novo à IA com o texto do botão Modelo.');
    const r = adicionar(cartoes, novosExtras, d.titulo);
    $('aviso-colar').textContent = [`✅ ${plural(r.novos, 'cartão novo', 'cartões novos')}`, r.desenhos && plural(r.desenhos, 'mapa, fluxograma ou macete novo', 'mapas, fluxogramas e macetes novos'), r.repetidos && plural(r.repetidos, 'já existia', 'já existiam'), r.ignorados && `${plural(r.ignorados, 'ignorado', 'ignorados')} por falta de pergunta ou resposta`].filter(Boolean).join(' · ');
    if (r.novos || r.desenhos) { $('entrada').value = ''; desenharCapa(); }
  } catch (erro) { $('aviso-colar').textContent = `⚠️ ${erro.message}`; }
};
/** Diminui a foto antes de guardar: cabe na memória do navegador. */
async function encolher(arquivo) {
  const foto = await createImageBitmap(arquivo);
  const escala = Math.min(1, 1000 / Math.max(foto.width, foto.height));
  const tela = el('canvas', { width: Math.max(1, Math.round(foto.width * escala)), height: Math.max(1, Math.round(foto.height * escala)) });
  const p = tela.getContext('2d'); p.fillStyle = '#fff'; p.fillRect(0, 0, tela.width, tela.height); p.drawImage(foto, 0, 0, tela.width, tela.height);
  return tela.toDataURL('image/webp', 0.75);
}
$('por-imagem').onclick = () => $('arquivo').click();
$('arquivo').onchange = async (e) => {
  const novas = [];
  for (const a of e.target.files) {
    try { novas.push(limparExtra('imagem', { modulo: 'Minhas imagens', titulo: a.name.replace(/\.[a-z0-9]+$/i, '') || 'Imagem', imagem: await encolher(a) })); }
    catch { recado('Não consegui ler esta imagem.'); }
  }
  e.target.value = '';
  try { if (novas.length) { const r = adicionar([], novas); recado(r.desenhos ? 'Imagem guardada' : 'Já existe uma imagem com esse nome'); if (r.desenhos) abrirAprender('imagem'); } }
  catch (erro) { recado(erro.message); }
};
$('pedido').textContent = PEDIDO;
$('copiar-pedido').onclick = () => copiar(PEDIDO, 'Pedido copiado: agora cole na IA');
$('copiar-modelo').onclick = () => copiar(modeloTexto(), 'Modelo JSON copiado');
$('limpar-tudo').onclick = () => {
  if (!confirm('Apagar deste aparelho todos os cartões, mapas, imagens e o seu progresso?')) return;
  estado = { ...padrao(), semBase: true }; salvar(); mostrar('inicio'); recado('Tudo limpo');
};
$('zerar').onclick = () => { if (confirm('Zerar os acertos e erros deste aparelho?')) { estado.notas = {}; estado.sessao = null; salvar(); mostrar('inicio'); recado('Progresso zerado'); } };
$('apagar-colados').onclick = () => { if (confirm('Apagar tudo o que você colou neste aparelho?')) { estado.colados = []; estado.extras = []; estado.titulo = ''; estado.sessao = null; salvar(); mostrar('inicio'); recado('Apagados'); } };
$('trazer-base').onclick = () => { estado.semBase = false; salvar(); mostrar('inicio'); recado('Os cartões do site voltaram'); };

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
  const d = await (await fetch('dados/cartoes.json', { cache: 'no-cache' })).json();
  doSite = { titulo: texto(d.titulo) || VAZIA.titulo, cartoes: d.cartoes.map(limpar).filter(Boolean), extras: extrasDe(d) };
} catch { recado('Sem internet: usando só o que já está neste aparelho.'); }
mostrar('inicio');
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
