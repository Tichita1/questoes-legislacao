import * as n from './nucleo.js';
import * as c from './comentarios.js';
import { COMENTARIOS } from './config.js';

const tela = document.getElementById('tela');
const LETRAS = 'ABCDE';
const DIAS_ENTRE_COPIAS = 7;
let armazenamento = null;
try { armazenamento = window.localStorage; } catch { /* bloqueado: carregar() avisa */ }
let { progresso, aviso } = n.carregar(armazenamento);
let catalogo;
let questoes = [];
let nivel = 'Todos';
let sessao = null; // { titulo, fila, pos }

const hoje = () => n.diaLocal(new Date());
const curto = (id) => catalogo.leis.find((l) => l.id === id)?.curto ?? id;
const plural = (q, um, varios) => `${q} ${q === 1 ? um : varios}`;
const percentual = (g) => (g.percentual === null ? 'sem respostas' : `${g.percentual}% de acerto`);

// el('p.suave', { atributos }, ...filhos)
function el(nome, atributos = {}, ...filhos) {
  const [tag, ...classes] = nome.split('.');
  const e = document.createElement(tag);
  if (classes.length) e.className = classes.join(' ');
  for (const [k, v] of Object.entries(atributos)) {
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (v === true) e.setAttribute(k, '');
    else if (v !== false && v != null) e.setAttribute(k, v);
  }
  e.append(...filhos.flat().filter((f) => f != null && f !== false));
  return e;
}

function mostrar(...filhos) {
  tela.replaceChildren(...filhos.flat().filter(Boolean));
  window.scrollTo(0, 0);
  tela.focus({ preventScroll: true });
}

function avisar(texto) {
  const caixa = document.getElementById('aviso');
  caixa.textContent = texto ?? '';
  caixa.hidden = !texto;
}

function guardar(novo) {
  progresso = novo;
  if (!n.salvar(armazenamento, progresso)) avisar('Não foi possível salvar o progresso neste aparelho. Ele será perdido ao fechar a página.');
}

const botao = (texto, onclick, principal = false) => el(principal ? 'button.botao.principal' : 'button.botao', { type: 'button', onclick }, texto);
const link = (texto, href, principal = false) => el(principal ? 'a.botao.principal' : 'a.botao', { href }, texto);

function trechoDaLei(q) {
  return [q, ...(q.apoio ?? [])].map((f) => el('blockquote', {}, el('cite', {}, `${curto(q.lei)}, art. ${f.artigo}`), f.trecho));
}

// Formulário de comentário; com `q`, vai ligado à questão
function comentar(q, aoGuardar) {
  const campo = `comentario-${q?.id ?? 'geral'}`;
  const estado = el('p', { role: 'status' });
  const texto = el('textarea', { id: campo, rows: 4, maxlength: c.LIMITE, required: true });
  const enviar = el('button.botao', { type: 'submit' }, 'Enviar comentário');
  return el('form', {
    onsubmit: async (e) => {
      e.preventDefault();
      if (!texto.value.trim()) { estado.textContent = 'Escreva o comentário antes de enviar.'; texto.focus(); return; }
      const novo = c.acrescentar(armazenamento, { id: crypto.randomUUID(), texto: texto.value, questao: q?.id, dia: hoje() });
      if (!novo) { estado.textContent = 'Não foi possível guardar o comentário neste aparelho. Copie o texto e tente de novo.'; return; }
      texto.value = '';
      enviar.disabled = true;
      estado.textContent = 'Enviando…';
      await c.enviarPendentes(armazenamento, COMENTARIOS);
      const chegou = c.ler(armazenamento).find((x) => x.id === novo.id)?.enviado;
      estado.textContent = chegou ? 'Comentário enviado. Obrigado!' : 'Comentário guardado neste aparelho. Ele será enviado quando houver internet.';
      enviar.disabled = false;
      aoGuardar?.();
    },
  },
  el('label', { for: campo }, q ? `O que você quer dizer sobre esta questão (${curto(q.lei)}, art. ${q.artigo})?` : 'Seu comentário'),
  texto, enviar, estado);
}

const comentarQuestao = (q) => el('details.comentar', {}, el('summary', {}, 'Comentar esta questão'), comentar(q));

function telaComentarios() {
  const lista = el('div', { id: 'meus-comentarios' });
  const listar = () => {
    const meus = c.ler(armazenamento).reverse();
    lista.replaceChildren(...(meus.length ? [el('h2', {}, 'Seus comentários'), el('ul.lista', {}, meus.map((m) => {
      const q = questoes.find((x) => x.id === m.questao);
      return el('li.comentario', {},
        el('p.suave', {}, [m.dia?.split('-').reverse().join('/'), q && `${curto(q.lei)}, art. ${q.artigo}`, m.enviado ? 'Enviado' : 'Aguardando internet'].filter(Boolean).join(' · ')),
        el('p', {}, m.texto));
    }))] : []));
  };
  listar();
  mostrar(
    el('h1', {}, 'Comentários'),
    el('p', {}, 'Achou um erro, ficou com dúvida ou tem uma ideia? Escreva aqui. Para falar de uma questão, use “Comentar esta questão” depois de responder.'),
    comentar(null, listar),
    el('p.suave', {}, 'Quem mantém o app lê os comentários. Eles vão sem o seu nome; se quiser resposta, diga quem é.'),
    lista,
  );
}

function enviarComentarios() {
  c.enviarPendentes(armazenamento, COMENTARIOS);
}

// Alternativas; com `corrigir`, mostra a certa e a marcada
function alternativas(q, marcada, corrigir, aoMarcar) {
  return el('fieldset', { disabled: corrigir },
    el('legend', {}, q.enunciado),
    q.alternativas.map((texto, i) => {
      const letra = LETRAS[i];
      const certa = corrigir && letra === q.correta;
      const errada = corrigir && letra === marcada && !certa;
      return el(`label.opcao${certa ? '.certa' : ''}${errada ? '.errada' : ''}`, {},
        el('input', { type: 'radio', name: `r-${q.id}`, value: letra, checked: letra === marcada, onchange: () => aoMarcar?.(letra) }),
        el('span', {},
          certa && el('span.selo', {}, 'Resposta certa'),
          errada && el('span.selo', {}, 'Sua resposta'),
          el('strong', {}, `${letra}) `), texto));
    }));
}

function inicio() {
  const { concurso, leis } = catalogo;
  const dias = n.diasAte(hoje(), concurso.dataProva);
  const revisoes = n.revisoesDoDia(progresso, questoes, hoje());
  const respondidas = Object.keys(progresso.respostas).length;
  const referencia = progresso.ultimaCopia ?? Object.values(progresso.respostas).map((r) => r.dia).sort()[0];
  const lembrar = respondidas > 0 && n.diasAte(referencia, hoje()) >= DIAS_ENTRE_COPIAS;
  const instalado = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  mostrar(
    el('h1', {}, dias > 0 ? `${dias === 1 ? 'Falta' : 'Faltam'} ${plural(dias, 'dia', 'dias')} para a prova` : dias === 0 ? 'A prova é hoje' : 'Legislação Municipal'),
    el('p.suave', {}, concurso.nome),
    revisoes.length > 0 && botao(`Revisar ${plural(revisoes.length, 'questão', 'questões')} de hoje`, () => comecar('Revisão', revisoes), true),
    progresso.simulado
      ? link('Continuar simulado', '#/simulado', !revisoes.length)
      : botao(`Fazer simulado de ${Math.min(concurso.questoesSimulado, questoes.length)} questões`, novoSimulado, !revisoes.length),
    el('h2', {}, 'Estudar por lei'),
    el('ul.lista', {}, leis.map((l) => {
      const [g] = n.desempenho(progresso, questoes.filter((q) => q.lei === l.id), 'lei');
      return el('li', {}, el('a', { href: `#/lei/${l.id}` }, l.curto, el('span.numero', {}, g ? percentual(g) : 'sem questões')));
    })),
    lembrar && el('p', {}, 'Faz uma semana ou mais sem cópia do progresso. ', el('a', { href: '#/progresso' }, 'Salvar uma cópia')),
    !instalado && el('p.suave', {}, 'Para não perder o progresso, instale o app: no menu do navegador, escolha “Adicionar à tela de início”. Faça isso antes de começar a estudar.'),
  );
}

function telaLei(id) {
  const lei = catalogo.leis.find((l) => l.id === id);
  if (!lei) return inicio();
  const todas = questoes.filter((q) => q.lei === id);
  const daLei = n.doNivel(todas, nivel);
  const novas = daLei.filter((q) => !progresso.respostas[q.id]);
  const estudar = (titulo, lista) => comecar(titulo, n.embaralhar(lista, Math.random));
  const grupos = new Map(n.desempenho(progresso, daLei, 'assunto').map((g) => [g.chave, g]));
  mostrar(
    el('h1', {}, lei.nome),
    el('p.suave', {}, `Texto conferido em ${lei.conferidoEm.split('-').reverse().join('/')}. ${daLei.length - novas.length} de ${daLei.length} questões respondidas.`),
    el('div.niveis', { role: 'group', 'aria-label': 'Nível das questões' }, ['Todos', ...n.NIVEIS].map((x) => el('button', {
      type: 'button',
      'aria-pressed': String(x === nivel),
      onclick: () => {
        nivel = x;
        telaLei(id);
        tela.querySelector('.niveis [aria-pressed=true]').focus();
      },
    }, x, el('span.numero', {}, String(n.doNivel(todas, x).length))))),
    novas.length > 0 && botao(`Responder ${plural(novas.length, 'questão nova', 'questões novas')}`, () => estudar(lei.curto, novas), true),
    botao('Praticar todas', () => estudar(lei.curto, daLei), !novas.length),
    el('h2', {}, 'Por assunto'),
    el('ul.lista', {}, [...new Set(daLei.map((q) => q.assunto))].map((a) => el('li', {}, el('a', {
      href: `#/lei/${id}`,
      onclick: (e) => { e.preventDefault(); estudar(a, daLei.filter((q) => q.assunto === a)); },
    }, a, el('span.numero', {}, percentual(grupos.get(a))))))),
  );
}

function comecar(titulo, fila) {
  sessao = { titulo, fila, pos: 0, certas: 0 };
  if (location.hash === '#/questao') telaQuestao();
  else location.hash = '#/questao';
}

function telaQuestao() {
  if (!sessao) { location.replace('#/'); return; }
  const { fila, pos, titulo } = sessao;
  if (pos >= fila.length) {
    const { certas } = sessao;
    sessao = null;
    mostrar(el('h1', {}, 'Fim desta lista'), el('p', {}, `Você acertou ${certas} de ${fila.length}.`), link('Voltar ao início', '#/', true));
    return;
  }
  const q = fila[pos];
  const cabeca = el('p.suave', {}, `${titulo} · ${q.assunto} · ${q.nivel} · ${pos + 1} de ${fila.length}`);
  let marcada = null;
  const responder = botao('Responder', () => {
    if (!marcada) return;
    const certa = marcada === q.correta;
    sessao.certas += certa ? 1 : 0;
    sessao.pos++; // recarregar ou voltar não repete a questão já corrigida
    guardar(n.responder(progresso, q, marcada, hoje()));
    mostrar(cabeca,
      el(`p.resultado.${certa ? 'sim' : 'nao'}`, { role: 'status' }, certa ? 'Você acertou' : `Você errou. A resposta certa é ${q.correta}.`),
      el('p', {}, q.explicacao), trechoDaLei(q),
      botao(sessao.pos < fila.length ? 'Próxima questão' : 'Ver resultado', telaQuestao, true),
      alternativas(q, marcada, true), comentarQuestao(q));
  }, true);
  responder.disabled = true;
  mostrar(cabeca, alternativas(q, null, false, (letra) => { marcada = letra; responder.disabled = false; }), responder);
}

function novoSimulado() {
  const ids = n.sortearSimulado(questoes, catalogo.concurso.questoesSimulado, Math.random).map((q) => q.id);
  guardar({ ...progresso, simulado: { ids, letras: {}, pos: 0 } });
  location.hash = '#/simulado';
}

function telaSimulado() {
  const s = progresso.simulado;
  const fila = s?.ids?.map((id) => questoes.find((q) => q.id === id)).filter(Boolean) ?? [];
  if (!fila.length) {
    if (s) guardar({ ...progresso, simulado: null });
    location.replace('#/');
    return;
  }
  const pos = Math.min(s.pos, fila.length - 1);
  const q = fila[pos];
  const ir = (p) => { guardar({ ...progresso, simulado: { ...progresso.simulado, pos: p } }); telaSimulado(); };
  const faltam = () => fila.filter((x) => !progresso.simulado.letras[x.id]).length;
  const ultima = pos === fila.length - 1;
  mostrar(
    el('p.suave', {}, `Simulado · ${curto(q.lei)} · ${pos + 1} de ${fila.length}`),
    alternativas(q, s.letras[q.id], false, (letra) => guardar({
      ...progresso, simulado: { ...progresso.simulado, letras: { ...progresso.simulado.letras, [q.id]: letra } },
    })),
    ultima
      ? botao('Terminar e corrigir', () => {
        const f = faltam();
        if (!f || window.confirm(`${plural(f, 'questão ficou', 'questões ficaram')} sem resposta e ${f === 1 ? 'contará' : 'contarão'} como erro. Terminar mesmo assim?`)) corrigir(fila);
      }, true)
      : botao('Próxima', () => ir(pos + 1), true),
    pos > 0 && botao('Anterior', () => ir(pos - 1)),
    el('button.discreto', {
      type: 'button',
      onclick: () => {
        if (!window.confirm('Descartar este simulado? As respostas marcadas nele serão perdidas.')) return;
        guardar({ ...progresso, simulado: null });
        location.hash = '#/';
      },
    }, 'Descartar simulado'),
  );
}

function corrigir(fila) {
  const { letras } = progresso.simulado;
  let novo = { ...progresso, simulado: null };
  for (const q of fila) novo = n.responder(novo, q, letras[q.id] ?? '', hoje());
  guardar(novo);
  const certas = fila.filter((q) => letras[q.id] === q.correta).length;
  const { notaMaxima } = catalogo.concurso;
  const nota = n.notaSimulado(certas, fila.length, notaMaxima).toLocaleString('pt-BR');
  mostrar(
    el('h1', {}, 'Resultado do simulado'),
    el('p.nota', {}, `${nota} de ${notaMaxima}`),
    el('p', {}, `Você acertou ${certas} de ${fila.length}. As que errou voltam amanhã na revisão.`),
    link('Voltar ao início', '#/', true),
    fila.map((q, i) => el('section.item', {},
      el(`p.resultado.${letras[q.id] === q.correta ? 'sim' : 'nao'}`, {}, `${i + 1}. ${letras[q.id] === q.correta ? 'Certa' : letras[q.id] ? 'Errada' : 'Sem resposta'}`),
      alternativas(q, letras[q.id], true), el('p', {}, q.explicacao), trechoDaLei(q), comentarQuestao(q))),
  );
}

function telaProgresso() {
  const grupo = (g, nome) => el('li.linha', {}, nome, el('span.numero', {}, `${g.certas}/${g.respondidas} · ${percentual(g)}`));
  const respondidos = (campo) => n.desempenho(progresso, questoes, campo).filter((g) => g.respondidas);
  const leis = respondidos('lei');
  const estado = el('p', { role: 'status' });
  const arquivo = el('input', {
    type: 'file', accept: '.json,application/json', hidden: true,
    onchange: async () => {
      const [f] = arquivo.files;
      arquivo.value = '';
      if (!f) return;
      try {
        const novo = n.importar(await f.text());
        if (!window.confirm('A cópia vai substituir o progresso deste aparelho. Continuar?')) return;
        guardar(novo);
        telaProgresso();
        avisar(null);
      } catch (e) {
        estado.textContent = `${e.message} O progresso atual foi mantido.`;
      }
    },
  });
  mostrar(
    el('h1', {}, 'Meu progresso'),
    leis.length
      ? [el('p.suave', {}, 'Do mais fraco ao mais forte, pela última resposta de cada questão.'),
        el('h2', {}, 'Por assunto'), el('ul.lista', {}, respondidos('assunto').map((g) => grupo(g, g.chave))),
        el('h2', {}, 'Por nível'), el('ul.lista', {}, respondidos('nivel').map((g) => grupo(g, g.chave))),
        el('h2', {}, 'Por lei'), el('ul.lista', {}, leis.map((g) => grupo(g, curto(g.chave))))]
      : el('p', {}, 'Nenhuma questão respondida ainda. Seus acertos por assunto aparecem aqui.'),
    el('h2', {}, 'Cópia do progresso'),
    el('p.suave', {}, 'O progresso fica só neste aparelho. Salve uma cópia para não perder ou para levar a outro aparelho.'),
    botao('Salvar cópia', () => {
      guardar({ ...progresso, ultimaCopia: hoje() });
      const url = URL.createObjectURL(new Blob([n.exportar(progresso)], { type: 'application/json' }));
      const a = el('a', { href: url, download: `progresso-questoes-${hoje()}.json` });
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1e4);
      estado.textContent = 'Cópia gerada. Guarde o arquivo em local seguro.';
    }),
    botao('Restaurar cópia', () => arquivo.click()), arquivo, estado,
  );
}

function rota() {
  const [, nome, id] = location.hash.split('/');
  ({ lei: () => telaLei(id), questao: telaQuestao, simulado: telaSimulado, progresso: telaProgresso, comentarios: telaComentarios }[nome] ?? inicio)();
  for (const a of document.querySelectorAll('.topo a')) {
    if (a.hash === `#/${nome ?? ''}`) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
}

const ler = async (caminho) => {
  const r = await fetch(caminho);
  if (!r.ok) throw new Error(`${caminho}: ${r.status}`);
  return r.json();
};

try {
  catalogo = await ler('dados/catalogo.json');
  questoes = (await Promise.all(catalogo.leis.map((l) => ler(l.arquivo)))).flat();
  avisar(aviso);
  window.addEventListener('hashchange', rota);
  rota();
  window.addEventListener('online', enviarComentarios);
  enviarComentarios();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { /* sem uso offline */ });
  navigator.storage?.persist?.().catch(() => {});
} catch (e) {
  console.error(e);
  mostrar(el('h1', {}, 'Não foi possível carregar as questões'), el('p', {}, 'Verifique a internet e tente de novo.'), botao('Tentar de novo', () => location.reload(), true));
}
