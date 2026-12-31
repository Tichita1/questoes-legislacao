import * as n from './nucleo.js';
import * as c from './comentarios.js';
import * as conta from './conta.js';
import { COMENTARIOS } from './config.js';

const tela = document.getElementById('tela');
const LETRAS = 'ABCDE';
const BLOCO = 10;
let armazenamento = null;
try { armazenamento = window.localStorage; } catch { /* bloqueado: carregar() avisa */ }
let { progresso, aviso } = n.carregar(armazenamento);
let catalogo;
let banco = []; // todas as questões
let questoes = []; // as do concurso atual
let concurso = null;
let nivel = 'Todos';
let leiDoNivel = null;

const hoje = () => n.diaLocal(new Date());
const padrao = () => catalogo.concursos[0].id;
const leisDe = (x) => x.materias.flatMap((m) => m.conjuntos);
const referencia = (q, artigo = q.artigo) => (artigo ? `${curto(q.lei)}, art. ${artigo}` : curto(q.lei));
const curto = (id) => catalogo.leis.find((l) => l.id === id)?.curto ?? id;
const plural = (q, um, varios) => `${q} ${q === 1 ? um : varios}`;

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
  e.append(...filhos.flat(Infinity).filter((f) => f != null && f !== false));
  return e;
}

function mostrar(...filhos) {
  tela.replaceChildren(...filhos.flat(Infinity).filter(Boolean));
  document.body.classList.toggle('foco', Boolean(tela.querySelector('.barra'))); // respondendo: no celular, o menu dá lugar ao botão da vez
  const titulo = tela.querySelector('h1')?.textContent;
  document.title = titulo ? `${titulo} | Questões de Legislação` : 'Questões de Legislação';
  window.scrollTo(0, 0);
  tela.focus({ preventScroll: true });
}

function avisar(texto) {
  const caixa = document.getElementById('aviso');
  caixa.textContent = texto ?? '';
  caixa.hidden = !texto;
}

function guardar(novo) {
  gravarAqui({ ...novo, alterado: Date.now() });
  if (conta.sessao(armazenamento)) agendarConta(3000);
}

// Conta a que pertence o `progresso` desta aba. Se outra aba trocou de conta, esta precisa recomeçar.
let donoAqui = conta.dono(armazenamento);
const trocouEmOutraAba = () => conta.dono(armazenamento) !== donoAqui;

// Deixa em `questoes` só o que cai no concurso escolhido, na ordem dele
function aplicarConcurso() {
  const atual = n.concursoAtual(catalogo.concursos, progresso);
  if (atual && progresso.concurso && progresso.concurso !== atual.id) progresso = n.trocarConcurso(progresso, atual.id, padrao());
  if (atual === concurso) return;
  concurso = atual;
  questoes = atual ? leisDe(atual).flatMap((id) => banco.filter((q) => q.lei === id)) : [];
  const nome = document.getElementById('concurso');
  nome.replaceChildren(!atual ? '' : catalogo.concursos.length === 1 ? atual.curto
    : el('a', { href: '#/concursos', 'aria-label': `${atual.nome}. Trocar de concurso` }, atual.curto, sinal('trocar')));
}

function gravarAqui(novo) {
  if (trocouEmOutraAba()) { if (donoAqui) conta.separar(armazenamento, donoAqui, novo); location.reload(); return; }
  progresso = novo;
  aplicarConcurso();
  if (!n.salvar(armazenamento, progresso)) avisar('Não foi possível salvar o progresso neste aparelho. Ele será perdido ao fechar a página.');
}

// Só para desenhos escritos aqui no código, nunca para texto de fora
function desenho(svg) {
  const molde = document.createElement('template');
  molde.innerHTML = svg;
  return molde.content.firstChild;
}

const TRACOS = { certa: 'm5 12.5 4.5 4.5L19 7.500', errada: 'M6.500 6.500l11 11M17.500 6.500l-11 11', trocar: 'm7 10 5 5 5-5' };
const sinal = (nome) => desenho(`<svg class="sinal" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${TRACOS[nome]}"/></svg>`);

// Piso de peças: 'certa', 'rever' ou 'nova'. O número escrito ao lado diz o mesmo, por isso fica fora da leitura de tela.
function desenharPiso(pecas, colunas = 20, ajuste = '', atual = -1) {
  const linhas = Math.ceil(pecas.length / colunas);
  const usos = pecas.map((peca, i) => {
    const x = i % colunas, y = Math.floor(i / colunas);
    const cor = peca !== 'certa' ? peca : (Math.floor(x / 2) + Math.floor(y / 2)) % 2 ? 'salva' : 'anil';
    const forma = peca !== 'certa' ? peca : (x + y) % 2 ? 'certa2' : 'certa';
    return `<use href="#p-${forma}" class="${cor}" x="${x * 16}" y="${y * 16}" style="--i:${i}"/>${i === atual ? `<rect class="atual" x="${x * 16 + .75}" y="${y * 16 + .75}" width="14" height="14" rx="1.5"/>` : ''}`;
  });
  return desenho(`<svg class="piso" viewBox="0 0 ${colunas * 16} ${linhas * 16}" ${ajuste && `preserveAspectRatio="${ajuste}"`} aria-hidden="true">${usos.join('')}</svg>`);
}

const botao = (texto, onclick, principal = false) => el(principal ? 'button.botao.principal' : 'button.botao', { type: 'button', onclick }, texto);
const link = (texto, href, principal = false) => el(principal ? 'a.botao.principal' : 'a.botao', { href }, texto);

function trechoDaLei(q) {
  return [q, ...(q.apoio ?? [])].filter((f) => f.trecho).map((f) => el('blockquote', {}, el('cite', {}, referencia(q, f.artigo)), f.trecho));
}

// Formulário de comentário; com `q`, vai ligado à questão
function comentar(q, aoGuardar) {
  const campo = `comentario-${q?.id ?? 'geral'}`;
  const estado = el('p', { role: 'status' });
  const texto = el('textarea', { id: campo, rows: 4, maxlength: c.LIMITE, required: true });
  const enviar = el(q ? 'button.botao' : 'button.botao.principal', { type: 'submit' }, 'Enviar comentário');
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
  el('label', { for: campo }, q ? `O que você quer dizer sobre esta questão (${referencia(q)})?` : 'Seu comentário'),
  texto, enviar, estado);
}

const comentarQuestao = (q) => el('details', {}, el('summary', {}, 'Comentar esta questão'), comentar(q));

function telaComentarios() {
  const lista = el('div', { id: 'meus-comentarios' });
  const listar = () => {
    const meus = c.ler(armazenamento).reverse();
    lista.replaceChildren(...(meus.length ? [el('h2', {}, 'Seus comentários'), el('ul.lista', {}, meus.map((m) => {
      const q = banco.find((x) => x.id === m.questao);
      return el('li.comentario', {},
        el('p.suave', {}, [m.dia?.split('-').reverse().join('/'), q && referencia(q), m.enviado ? 'Enviado' : 'Aguardando internet'].filter(Boolean).join(' · ')),
        el('p', {}, m.texto));
    }))] : []));
  };
  listar();
  mostrar(
    el('h1', {}, 'Comentários'),
    el('p', {}, 'Achou um erro, ficou com dúvida ou tem uma ideia? Escreva aqui. Para falar de uma questão, use “Comentar esta questão” depois de responder.'),
    comentar(null, listar),
    el('p.suave', {}, 'Quem mantém o app lê os comentários. Eles vão sem o seu nome. A resposta chega no envelope, no topo da tela, neste mesmo aparelho.'),
    lista,
  );
}

function contarMensagens() {
  const novas = c.naoLidas(armazenamento);
  const selo = document.getElementById('novas');
  selo.textContent = novas;
  selo.hidden = !novas;
  document.getElementById('correio').setAttribute('aria-label', novas ? `Mensagens, ${plural(novas, 'nova', 'novas')}` : 'Mensagens');
}

function telaMensagens() {
  const meus = c.ler(armazenamento);
  const lista = c.respostas(armazenamento).reverse();
  mostrar(
    el('h1', {}, 'Mensagens'),
    lista.length ? el('ul.lista', {}, lista.map((r) => {
      const m = meus.find((x) => x.id === r.comentario);
      const q = banco.find((x) => x.id === m?.questao);
      return el('li.comentario', {},
        el('p.suave', {}, [r.dia?.split('-').reverse().join('/'), q && referencia(q), !r.lida && 'Nova'].filter(Boolean).join(' · ')),
        m && el('blockquote', {}, el('cite', {}, 'Você escreveu'), m.texto),
        el('p', {}, r.texto));
    })) : el('p', {}, 'Nenhuma mensagem por enquanto. As respostas aos seus comentários aparecem aqui.'),
  );
  c.marcarLidas(armazenamento);
  contarMensagens();
}

// Conta: o aparelho continua valendo sozinho; a conta é a cópia que não se perde
const ERROS_CONTA = {
  rede: 'Sem internet. O progresso está neste aparelho e será enviado depois.',
  espera: 'Muitas tentativas seguidas. Espere alguns minutos.',
  servidor: 'A conta não respondeu. O progresso está neste aparelho e será enviado depois.',
  sair: 'Sua sessão terminou. Entre de novo para voltar a guardar na conta.',
};
let relogioConta;
let ocupada = null;
// Antes de pedir a escolha do concurso, espera a conta dizer se ela já foi feita em outro aparelho.
// null: ainda não perguntou; true: esperando; false: já respondeu
let esperandoConta = null;
let estadoConta = '';

function agendarConta(ms) {
  clearTimeout(relogioConta);
  relogioConta = setTimeout(sincronizarConta, ms);
}

function dizerConta(texto) {
  estadoConta = texto;
  const e = document.getElementById('estado-conta');
  if (e) e.textContent = texto;
}

async function sincronizarConta() {
  if (trocouEmOutraAba()) { location.reload(); return; }
  if (!conta.sessao(armazenamento)) return;
  if (ocupada) { await ocupada; agendarConta(500); return; }
  clearTimeout(relogioConta);
  ocupada = (async () => {
    try {
      const antes = progresso;
      const respondendo = /^#\/(questao|simulado)/.test(location.hash);
      const junto = await conta.sincronizar(armazenamento, COMENTARIOS, () => progresso);
      const mudou = !n.iguais(junto, progresso);
      if (mudou) {
        const novo = n.juntar(progresso, junto);
        // No meio de uma questão, não troca a lista que está na tela
        if (respondendo) Object.assign(novo, { lista: progresso.lista, simulado: progresso.simulado, resultado: progresso.resultado, concurso: progresso.concurso, guardados: progresso.guardados, alterado: progresso.alterado });
        gravarAqui(novo);
        if (progresso !== antes && /^(#\/?|#\/progresso|#\/erradas)?$/.test(location.hash)) rota();
      }
      dizerConta(`Progresso guardado na conta às ${new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}.`);
    } catch (e) {
      if (e.tipo === 'dono') return; // a troca de conta está sendo decidida em outra aba
      dizerConta(ERROS_CONTA[e.tipo] ?? ERROS_CONTA.servidor);
      if (e.tipo === 'sair') {
        // No meio de uma questão ou de um comentário só avisa: a entrada aparece quando a pessoa sair dali
        const escrevendo = [...tela.querySelectorAll('textarea')].some((t) => t.value.trim());
        if (escrevendo || tela.querySelector('.barra')) avisar(ERROS_CONTA.sair); else { avisar(null); pedirEntrada(ERROS_CONTA.sair); }
      } else if (!e.tipo) console.error(e);
    }
  })();
  await ocupada;
  ocupada = null;
  if (esperandoConta === true) { esperandoConta = false; if (conta.sessao(armazenamento)) rota(); }
}

const AVISO_VISIVEL = 'Quem mantém o app consegue ver o e-mail da conta e o progresso guardado nela, mas não a senha.';

// Descobre se esta conta tem painel; sem internet, vale o que já se sabia
async function conferirAdmin() {
  const antes = conta.ehAdmin(armazenamento);
  try { await conta.painel(armazenamento, COMENTARIOS); } catch { return; }
  if (conta.ehAdmin(armazenamento) !== antes && /^(#\/?|#\/conta)?$/.test(location.hash) && !tela.querySelector('details[open]')) rota();
}

const dataHora = (iso) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).replace(', ', ' às ');

function pessoaNoPainel(pessoa) {
  let p = null;
  try { p = pessoa.dados && n.importar(JSON.stringify(pessoa.dados)); } catch { /* mostrado abaixo */ }
  const feitas = p ? banco.filter((q) => p.respostas[q.id]) : [];
  const certas = feitas.filter((q) => p.respostas[q.id].certa).length;
  const resumo = !pessoa.dados ? 'nada guardado ainda' : !p ? 'progresso ilegível'
    : feitas.length ? `${feitas.length} de ${banco.length} feitas · ${Math.round((certas / feitas.length) * 100)}% de acerto` : 'nenhuma questão respondida';
  const linha = (g, nome) => el('li.linha', {}, nome, el('span.numero', {}, acertos(g)));
  const montar = () => {
    if (!feitas.length) return [];
    const leis = n.desempenho(p, banco, 'lei').filter((g) => g.respondidas);
    const erradas = n.erradas(p, banco);
    const simulados = (p.simulados ?? []).slice(-10).reverse();
    return [
      el('h3', {}, 'Por lei'), el('ul.lista', {}, leis.map((g) => linha(g, curto(g.chave)))),
      simulados.length > 0 && [el('h3', {}, 'Últimos simulados'), el('ul.assuntos', {}, simulados.map(linhaSimulado))],
      erradas.map((l) => [el('h3', {}, `Errou em ${curto(l.chave)}`), l.assuntos.map((g) => assuntoErrado(g, p))]),
    ].flat(Infinity).filter(Boolean);
  };
  const caixa = el('details.assunto', {
    ontoggle: (e) => { if (e.target === caixa && caixa.open && caixa.children.length === 1) caixa.append(el('p.suave', {}, `${pessoa.atualizado ? `Guardou por último em ${dataHora(pessoa.atualizado)}. ` : ''}Conta criada em ${dataHora(pessoa.criada)}.`), ...montar()); },
  }, el('summary', {}, el('span', {}, pessoa.email), el('span.numero', {}, resumo)));
  return caixa;
}

async function telaPainel() {
  mostrar(el('h1', {}, 'Painel'), el('p', { role: 'status' }, 'Carregando…'));
  let dados;
  try {
    dados = await conta.painel(armazenamento, COMENTARIOS);
  } catch (e) {
    if (location.hash !== '#/painel') return;
    if (e.tipo === 'sair') { avisar(null); pedirEntrada(ERROS_CONTA.sair); return; }
    mostrar(el('h1', {}, 'Painel'), el('p', {}, e.tipo === 'rede' ? 'Sem internet. O painel precisa de conexão.' : 'Não foi possível carregar o painel.'), botao('Tentar de novo', telaPainel, true));
    return;
  }
  if (location.hash !== '#/painel') return;
  if (!dados) { mostrar(el('h1', {}, 'Painel'), el('p', {}, 'Esta conta não tem acesso ao painel.'), link('Voltar ao início', '#/', true)); return; }
  mostrar(
    el('h1', {}, 'Painel'),
    botao('Atualizar', telaPainel),
    el('h2', {}, `Pessoas (${dados.pessoas.length})`),
    el('p.suave', {}, 'Toque em uma pessoa para ver os detalhes.'),
    dados.pessoas.map(pessoaNoPainel),
    el('h2', {}, `Comentários (${dados.comentarios.length})`),
    dados.comentarios.length ? dados.comentarios.map((x) => {
      const q = banco.find((y) => y.id === x.questao);
      return el('section.item', {}, el('p.suave', {}, `${dataHora(x.quando)}${x.questao ? ` · ${x.questao}` : ' · Sobre o app'}`), el('p.texto-livre', {}, x.texto),
        q && el('details', {}, el('summary', {}, 'Ver a questão'), alternativas(q, null, true)));
    }) : el('p', {}, 'Nenhum comentário ainda.'),
  );
}

function campo(id, rotulo, atributos) {
  const entrada = el('input.campo', { id, required: true, ...atributos });
  return [entrada, el('p', {}, el('label', { for: id }, rotulo), entrada)];
}

const TEMA = 'questoes-tema';
const TEMAS = { '': 'Automático', claro: 'Claro', escuro: 'Escuro' };

function escolhaDeTema() {
  const { dataset } = document.documentElement;
  const botoes = Object.entries(TEMAS).map(([valor, nome]) => el('button', {
    type: 'button',
    'aria-pressed': String((dataset.tema ?? '') === valor),
    onclick: (e) => {
      if (valor) dataset.tema = valor; else delete dataset.tema;
      try { if (valor) armazenamento.setItem(TEMA, valor); else armazenamento.removeItem(TEMA); } catch { /* vale até recarregar */ }
      for (const b of botoes) b.setAttribute('aria-pressed', String(b === e.currentTarget));
      pintarBarraDoAparelho();
    },
  }, nome));
  return [el('h2', { id: 'rotulo-tema' }, 'Tema'), el('div.niveis', { role: 'group', 'aria-labelledby': 'rotulo-tema' }, botoes)];
}

// A barra do navegador no celular acompanha o tema escolhido
function pintarBarraDoAparelho() {
  const { tema } = document.documentElement.dataset;
  const cores = { claro: '#fbfcfc', escuro: '#1f2a27' };
  for (const m of document.querySelectorAll('meta[name=theme-color]')) m.content = cores[tema] ?? cores[m.media.includes('dark') ? 'escuro' : 'claro'];
}

function telaConta() {
  const s = conta.sessao(armazenamento);
  const [senha, linha] = campo('senha-nova', 'Senha nova (8 letras ou números, no mínimo)', { type: 'password', autocomplete: 'new-password', minlength: 8 });
  const estado = el('p', { role: 'status' });
  const trocar = el('button.botao', { type: 'submit' }, 'Trocar senha');
  mostrar(
    el('h1', {}, 'Conta'),
    el('p', {}, 'Você entrou como ', el('strong', {}, s.email), '. O progresso é guardado sozinho a cada resposta e aparece em qualquer aparelho em que você entrar com esta conta.'),
    el('p.suave', { id: 'estado-conta', role: 'status' }, estadoConta),
    botao('Sair da conta', async () => {
      await conta.sair(armazenamento, COMENTARIOS);
      estadoConta = '';
      avisar(null);
      pedirEntrada();
    }),
    escolhaDeTema(),
    el('h2', {}, 'Mais'),
    conta.ehAdmin(armazenamento) && link('Abrir painel', '#/painel'),
    link('Enviar comentário', '#/comentarios'),
    botao('Guardar o progresso agora', () => { dizerConta('Guardando…'); sincronizarConta(); }),
    // Quem entrou pelo Google não tem senha no app
    s.senha !== false && el('details', {}, el('summary', {}, 'Trocar senha'), el('form', {
      onsubmit: async (e) => {
        e.preventDefault();
        trocar.disabled = true;
        try {
          await conta.trocarSenha(armazenamento, COMENTARIOS, senha.value);
          senha.value = '';
          estado.textContent = 'Senha trocada.';
        } catch (x) {
          estado.textContent = x.tipo === 'recusado' ? 'A senha não foi aceita. Use uma diferente da atual ou saia, entre de novo e repita.' : x.tipo === 'rede' ? 'Sem internet. Tente de novo.' : ERROS_CONTA[x.tipo] ?? 'Não foi possível trocar a senha.';
        }
        trocar.disabled = false;
      },
    }, linha, trocar, estado)),
    el('p.suave', {}, AVISO_VISIVEL),
  );
}

const ERROS_ENTRAR = {
  rede: 'Sem internet. Tente de novo.',
  espera: ERROS_CONTA.espera,
  fechado: 'A criação de contas está fechada. Fale com quem mantém o app.',
  desligado: 'A entrada pelo Google ainda não foi ativada. Use e-mail e senha.',
  cancelou: 'A entrada pelo Google foi cancelada.',
  vencido: 'A entrada pelo Google não foi concluída a tempo. Tente de novo.',
};

// Sem conta, nada além da tela de entrada aparece
function pedirEntrada(recado) {
  telaEntrar({ recado });
}

// Símbolo oficial do Google, com as cores exigidas pela marca
const G = '<svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>';

// Depois de entrar, por qualquer caminho. Devolve false se a pessoa não quis trocar o progresso do aparelho.
async function assumirConta(s) {
  if (conta.outroDono(armazenamento, s.id)) {
    if (!window.confirm('O progresso deste aparelho é de outra conta. Ele fica guardado aqui e volta quando ela entrar de novo. Continuar com a conta de agora?')) {
      await conta.sair(armazenamento, COMENTARIOS);
      return false;
    }
  }
  const meu = conta.trocarDono(armazenamento, s.id, progresso);
  donoAqui = s.id;
  if (meu !== progresso) gravarAqui(meu);
  avisar(null);
  estadoConta = 'Guardando…';
  esperandoConta = null;
  return true;
}

// Volta do Google: troca o código pela sessão. Devolve true se entrou.
async function voltarDoGoogle(volta) {
  mostrar(el('div.entrada', {}, el('div.entrada-texto', {}, el('h1', {}, 'Questões de Legislação'), el('p', { role: 'status' }, 'Entrando…')), pisoDaEntrada()));
  try {
    if (volta.erro) throw new conta.ErroConta(volta.erro);
    if (await assumirConta(await conta.concluirGoogle(armazenamento, COMENTARIOS, volta.codigo))) return true;
    telaEntrar();
  } catch (x) {
    if (!x.tipo) console.error(x);
    if (conta.sessao(armazenamento)) return true; // endereço antigo aberto por quem já está na conta
    telaEntrar({ recado: ERROS_ENTRAR[x.tipo] ?? NAO_ENTROU });
  }
  return false;
}

const NAO_ENTROU = 'Não foi possível entrar agora. Tente de novo mais tarde.';

// Um piso quase pronto: mostra, antes de entrar, o que as respostas constroem
const pisoDaEntrada = () => el('div.entrada-piso', {}, desenharPiso(
  Array.from({ length: 480 }, (_, i) => (i > 452 && i % 3 !== 1 ? 'nova' : [73, 128, 246, 331, 415].includes(i) ? 'rever' : 'certa')), 20, 'xMidYMid slice'));

// O app pode ter sido fechado entre entrar e decidir a troca de conta: pergunta de novo antes de abrir
async function conferirDono() {
  const s = conta.sessao(armazenamento);
  if (!s || !conta.outroDono(armazenamento, s.id) || await assumirConta(s)) return true;
  telaEntrar();
  return false;
}

function telaEntrar({ comSenha = false, recado = '' } = {}) {
  document.body.classList.add('sem-menu');
  const situacao = el('p', { role: 'status' }, recado);
  const google = el('button.botao.google', {
    type: 'button',
    onclick: async () => {
      google.disabled = true;
      situacao.textContent = 'Abrindo o Google…';
      try {
        location.assign(await conta.iniciarGoogle(armazenamento, COMENTARIOS, new URL('./', location.href).href));
      } catch (x) {
        if (!x.tipo) console.error(x);
        situacao.textContent = ERROS_ENTRAR[x.tipo] ?? NAO_ENTROU;
        google.disabled = false;
      }
    },
  }, el('span', {}), 'Continuar com o Google');
  google.firstChild.innerHTML = G;
  const [email, linhaEmail] = campo('email', 'E-mail', { type: 'email', autocomplete: 'username', inputmode: 'email' });
  const [senha, linhaSenha] = campo('senha', 'Senha', { type: 'password', autocomplete: 'current-password' });
  const estado = el('p', { role: 'status' });
  const enviar = el('button.botao', { type: 'submit' }, 'Entrar');
  const comEmail = el('form', {
    onsubmit: async (e) => {
      e.preventDefault();
      enviar.disabled = true;
      estado.textContent = 'Entrando…';
      try {
        const s = await conta.entrar(armazenamento, COMENTARIOS, email.value, senha.value);
        if (!await assumirConta(s)) { telaEntrar({ comSenha: true }); return; }
        rota();
        await Promise.all([sincronizarConta(), conferirAdmin()]);
      } catch (x) {
        estado.textContent = ERROS_ENTRAR[x.tipo] ?? (x.tipo === 'recusado' ? 'E-mail ou senha incorretos.' : NAO_ENTROU);
        enviar.disabled = false;
      }
    },
  }, linhaEmail, linhaSenha, enviar, estado);
  mostrar(el('div.entrada', {},
    el('div.entrada-texto', {},
      el('h1', {}, 'Questões de Legislação'),
      el('p', {}, 'Treine com questões no estilo da banca. A cada resposta, a explicação e o trecho da lei.'),
      google, situacao,
      el('p.suave', {}, 'Seu progresso fica guardado na conta e acompanha você em qualquer aparelho. ', AVISO_VISIVEL),
      el('details', { open: comSenha }, el('summary', {}, 'Entrar com e-mail e senha'), comEmail,
        el('p.suave', {}, 'Só para contas que já existem. Esqueceu a senha? Fale com quem mantém o app.'))),
    pisoDaEntrada()));
}

async function sincronizar() {
  sincronizarConta();
  c.enviarPendentes(armazenamento, COMENTARIOS);
  await c.buscarRespostas(armazenamento);
  if (location.hash === '#/mensagens' && c.naoLidas(armazenamento)) telaMensagens();
  else contarMensagens();
}

// Enunciado em blocos: uma linha por assertiva
function enunciado(q) {
  return q.enunciado.split('\n').flatMap((linha, i) => [i > 0 && '\n',
    el(/^[IVX]+\s*[-–.)]/.test(linha) ? 'span.linha-enunciado.assertiva' : 'span.linha-enunciado', {}, linha)]);
}

function opcao(q, letra, { marcada = false, certa = false, errada = false, selo = null, campo = null, grupo = '' } = {}) {
  return el(`${campo ? 'label' : 'div'}.opcao${certa ? '.certa' : ''}${errada ? '.errada' : ''}`, {},
    campo && el('input', { type: 'radio', name: grupo, value: letra, checked: marcada, onchange: () => campo.aoMarcar?.(letra) }),
    el('span', {}, selo && el('span.selo', {}, sinal(certa ? 'certa' : 'errada'), selo), el('strong', {}, `${letra}) `), q.alternativas[LETRAS.indexOf(letra)]));
}

// Alternativas; com `corrigir`, mostra a certa e a marcada
let grupos = 0;
function alternativas(q, marcada, corrigir, aoMarcar) {
  const grupo = `r-${++grupos}`; // na correção a mesma questão pode aparecer duas vezes na página
  return el('fieldset', { disabled: corrigir },
    el('legend', {}, enunciado(q)),
    [...LETRAS].map((letra) => {
      const certa = corrigir && letra === q.correta;
      const errada = corrigir && letra === marcada && !certa;
      return opcao(q, letra, { marcada: letra === marcada, certa, errada, selo: certa ? 'Resposta certa' : errada && 'Sua resposta', campo: { aoMarcar }, grupo });
    }));
}

const posicao = (texto) => el('h1.posicao', {}, texto);
const barra = (...filhos) => el('div.barra', {}, ...filhos);
const quando = (dia) => (dia === n.somarDias(hoje(), 1) ? 'amanhã' : `em ${dia.split('-').reverse().slice(0, 2).join('/')}`);
const naLei = (id) => questoes.filter((q) => q.lei === id);

// Lista em andamento, só com questões que ainda existem no banco
function listaAtual() {
  const l = progresso.lista;
  if (!Array.isArray(l?.ids)) return null;
  const fila = l.ids.map((id) => questoes.find((q) => q.id === id)).filter(Boolean);
  return fila.length ? { ...l, fila, erradas: l.erradas ?? [], feitas: l.feitas ?? 0, certas: l.certas ?? 0 } : null;
}
const emAndamento = (l) => l && !l.fim && l.pos < l.fila.length;

const LEGENDA = [['Certas', ['certa', 'certa', 'certa', 'certa']], ['Para rever', ['rever']], ['Novas', ['nova']]];

const legenda = () => el('ul.legenda', {}, LEGENDA.map(([nome, pecas]) => el('li', {}, desenharPiso(pecas, Math.min(2, pecas.length)), nome)));

// O que fazer agora, em ordem: terminar o que está aberto, revisar o que venceu, seguir com questões novas
function sugestoes() {
  const lista = listaAtual();
  const revisoes = n.revisoesDoDia(progresso, questoes, hoje());
  const lei = n.leiDaVez(progresso, questoes);
  const novas = lei ? escolher({ lei, nivel: 'Todos', tipo: 'novas' }).length : 0;
  const bloco = Math.min(BLOCO, novas);
  const { simulado } = progresso;
  return [
    emAndamento(lista) && { titulo: 'Continue de onde parou', texto: `${lista.titulo}, questão ${lista.pos + 1} de ${lista.fila.length}.`, acao: 'Continuar', curta: `Continuar ${lista.titulo}`, ir: () => { location.hash = '#/questao'; } },
    revisoes.length > 0 && { titulo: `${plural(revisoes.length, 'questão', 'questões')} para revisar hoje`, texto: 'Questões que você errou e que voltam no dia certo para fixar.', acao: 'Começar revisão', curta: `Revisar ${plural(revisoes.length, 'questão', 'questões')} de hoje`, ir: () => comecar('Revisão', revisoes) },
    simulado && { titulo: 'Você tem um simulado aberto', texto: 'As respostas marcadas estão guardadas.', acao: 'Continuar simulado', curta: 'Continuar simulado', ir: () => { location.hash = '#/simulado'; } },
    novas > 0 && { titulo: `${curto(lei)}: ${plural(bloco, 'questão nova', 'questões novas')}`, texto: novas > bloco ? `Ainda há ${novas} novas nesta lei.` : 'São as últimas novas desta lei.', acao: 'Começar', curta: `${curto(lei)}: ${plural(bloco, 'nova', 'novas')}`, ir: () => treinar({ titulo: curto(lei), lei, nivel: 'Todos', tipo: 'novas' }) },
    !simulado && { titulo: 'Você já respondeu a todas as questões', texto: 'Um simulado mostra como está o conjunto.', acao: 'Fazer simulado', curta: 'Fazer simulado', noMenu: true, ir: () => { location.hash = '#/simulado'; } },
  ].filter(Boolean);
}

function inicio() {
  const dias = n.diasAte(hoje(), concurso.dataProva);
  const [agora, ...outras] = sugestoes();
  const proxima = n.proximaRevisao(progresso, questoes, hoje());
  const emDia = proxima && !n.revisoesDoDia(progresso, questoes, hoje()).length;
  mostrar(el('div.duas', {},
    el('div', {},
      el('h1', {}, dias > 0 ? `${dias === 1 ? 'Falta' : 'Faltam'} ${plural(dias, 'dia', 'dias')} para a prova` : dias === 0 ? 'A prova é hoje' : concurso.nome),
      el('section.hoje', {}, el('h2', {}, agora.titulo), el('p', {}, agora.texto), botao(agora.acao, agora.ir, true)),
      // No celular o simulado já está no menu de baixo; sem o botão, o piso aparece mais cedo
      outras.map((o) => { const b = botao(o.curta, o.ir); if (o.noMenu) b.classList.add('so-pc'); return b; }),
      linkErradas(),
      emDia && el('p.suave', {}, `Revisão em dia. ${plural(proxima.quantas, 'questão volta', 'questões voltam')} ${quando(proxima.dia)}.`)),
    el('section', {},
      concurso.materias.map((m) => [el('h2', {}, m.nome), el('ul.leis', {}, m.conjuntos.map((id) => {
        const [g] = n.desempenho(progresso, naLei(id), 'lei');
        return leiComPiso(id, !g ? 'Sem questões' : g.respondidas ? `${g.respondidas} de ${g.total} feitas, ${plural(g.certas, 'certa', 'certas')}` : plural(g.total, 'questão nova', 'questões novas'));
      }))]),
      legenda()),
  ));
}

// filtro: { titulo, lei, assunto, nivel, tipo } com tipo novas, refazer ou todas
function escolher({ lei, assunto, nivel: x, tipo }) {
  return n.doNivel(naLei(lei), x).filter((q) => (!assunto || q.assunto === assunto)
    && (tipo === 'novas' ? !progresso.respostas[q.id] : tipo === 'refazer' ? progresso.respostas[q.id] : true));
}

const treinar = (filtro) => comecar(filtro.titulo, n.bloco(escolher(filtro), progresso, BLOCO, Math.random), filtro);

function telaLei(id) {
  const lei = leisDe(concurso).includes(id) && catalogo.leis.find((l) => l.id === id);
  if (!lei) return inicio();
  if (leiDoNivel !== id) { nivel = 'Todos'; leiDoNivel = id; }
  const todas = naLei(id);
  const daLei = n.doNivel(todas, nivel);
  const base = { titulo: lei.curto, lei: id, nivel };
  const novas = escolher({ ...base, tipo: 'novas' });
  const feitas = daLei.length - novas.length;
  const botoes = [
    novas.length > 0 && botao(`Responder ${plural(Math.min(BLOCO, novas.length), 'questão nova', 'questões novas')}`, () => treinar({ ...base, tipo: 'novas' }), true),
    feitas > 0 && botao(`Refazer ${plural(Math.min(BLOCO, feitas), 'questão', 'questões')}, erradas primeiro`, () => treinar({ ...base, tipo: 'refazer' }), !novas.length),
  ];
  const [g] = n.desempenho(progresso, todas, 'lei');
  mostrar(el('div.duas.lei', {},
    el('div', {},
      el('h1', {}, lei.nome),
      el('p', {}, g?.respondidas ? `${g.respondidas} de ${g.total} feitas, ${plural(g.certas, 'certa', 'certas')}.` : `${plural(todas.length, 'questão nova', 'questões novas')}.`),
      todas.length > 0 && desenharPiso(n.piso(progresso, todas)), legenda(),
      el('div.niveis', { role: 'group', 'aria-label': 'Nível das questões' }, ['Todos', ...n.NIVEIS].map((x) => el('button', {
        type: 'button',
        'aria-pressed': String(x === nivel),
        onclick: () => {
          nivel = x;
          telaLei(id);
          tela.querySelector('.niveis [aria-pressed=true]').focus();
        },
      }, x, el('span.numero', {}, String(n.doNivel(todas, x).length))))),
      botoes,
      lei.conferidoEm && el('p.suave', {}, `Texto da lei conferido em ${lei.conferidoEm.split('-').reverse().join('/')}.`)),
    el('section', {},
      el('h2', {}, 'Por assunto'),
      el('p.suave', {}, 'Toque em um assunto para treinar só ele.'),
      el('ul.assuntos', {}, [...new Set(daLei.map((q) => q.assunto))].map((a) => {
        const doAssunto = daLei.filter((q) => q.assunto === a);
        const falta = novas.filter((q) => q.assunto === a).length;
        return el('li', {}, el('button', { type: 'button', onclick: () => treinar({ ...base, titulo: a, assunto: a, tipo: 'todas' }) },
          el('span', {}, el('strong', {}, a), el('span.suave', {}, falta ? `${plural(falta, 'nova', 'novas')} de ${doAssunto.length}` : `Todas as ${doAssunto.length} feitas`)),
          desenharPiso(n.piso(progresso, doAssunto), 10)));
      }))),
  ));
}

function comecar(titulo, fila, filtro = null) {
  guardar({ ...progresso, lista: { titulo, ids: fila.map((q) => q.id), pos: 0, feitas: 0, certas: 0, erradas: [], corrigida: null, fim: false, filtro } });
  if (location.hash === '#/questao') telaQuestao();
  else location.hash = '#/questao';
}

// As peças do bloco, na ordem das questões
const pecasDoBloco = (l) => l.fila.map((q, i) => (i < l.pos || l.corrigida?.id === q.id ? (l.erradas.includes(q.id) ? 'rever' : 'certa') : 'nova'));

function telaQuestao() {
  const l = listaAtual();
  if (!l) { location.replace('#/'); return; }
  if (!emAndamento(l)) { telaFim(l); return; }
  const mudar = (campos) => { guardar({ ...progresso, lista: { ...progresso.lista, ...campos } }); telaQuestao(); };
  const q = l.fila[l.pos];
  const colunas = Math.min(l.fila.length, 15);
  const andamento = desenharPiso(pecasDoBloco(l), colunas, '', l.pos);
  andamento.style.width = `${colunas * 1.25}rem`;
  const cabeca = el('div.cabeca', {}, posicao(`${l.titulo === 'Revisão' ? 'Revisão · ' : ''}${curto(q.lei)} · Questão ${l.pos + 1} de ${l.fila.length}`),
    andamento);
  if (l.corrigida?.id === q.id) { telaCorrecao(l, q, cabeca, mudar); return; }
  let marcada = null;
  const responder = botao('Responder', () => {
    if (!marcada) return;
    const certa = marcada === q.correta;
    guardar(n.responder(progresso, q, marcada, hoje()));
    mudar({ feitas: l.feitas + 1, certas: l.certas + (certa ? 1 : 0), erradas: certa ? l.erradas : [...l.erradas, q.id], corrigida: { id: q.id, letra: marcada } });
    tela.querySelector('.resultado').focus({ preventScroll: true });
  }, true);
  responder.disabled = true;
  mostrar(cabeca, alternativas(q, null, false, (letra) => { marcada = letra; responder.disabled = false; }),
    el('p.suave.teclado', {}, 'Teclado: A a E para marcar, Enter para seguir.'), barra(responder));
}

function telaCorrecao(l, q, cabeca, mudar) {
  const { letra } = l.corrigida;
  const certa = letra === q.correta;
  const volta = progresso.respostas[q.id]?.volta;
  const ultima = l.pos + 1 >= l.fila.length;
  mostrar(cabeca, el('div.correcao', {},
    el('div.so-pc', {}, alternativas(q, letra, true)),
    el('div', {},
      el(`p.resultado.${certa ? 'sim' : 'nao'}`, { tabindex: '-1' }, sinal(certa ? 'certa' : 'errada'), certa ? 'Você acertou' : 'Você errou'),
      el('div.so-cel', {},
        !certa && opcao(q, letra, { errada: true, selo: 'Sua resposta' }),
        opcao(q, q.correta, { certa: true, selo: 'Resposta certa' })),
      el('p', {}, q.explicacao), trechoDaLei(q),
      el('p.suave', {}, `${q.assunto} · ${q.nivel}.${volta ? ` Esta questão volta na revisão ${quando(volta)}.` : ''}`),
      el('details.so-cel', {}, el('summary', {}, 'Ver a questão completa'), alternativas(q, letra, true)),
      comentarQuestao(q),
      !ultima && el('button.discreto', { type: 'button', onclick: () => mudar({ fim: true }) }, 'Encerrar e ver resultado'))),
  barra(botao(ultima ? 'Ver resultado' : 'Próxima questão', () => mudar({ pos: l.pos + 1, corrigida: null }), true)));
}

function telaFim(l) {
  const erradas = l.fila.filter((q) => l.erradas.includes(q.id));
  const mais = l.filtro && l.filtro.tipo !== 'refazer' ? escolher({ ...l.filtro, tipo: 'novas' }).length : 0;
  const daLei = l.filtro ? naLei(l.filtro.lei) : [];
  const [g] = n.desempenho(progresso, daLei, 'lei');
  const pecas = pecasDoBloco({ ...l, pos: l.feitas });
  const assentar = desenharPiso(pecas, Math.min(10, pecas.length));
  assentar.classList.add('assenta');
  assentar.style.maxWidth = `${Math.min(10, pecas.length) * 4}rem`;
  mostrar(
    el('h1', {}, `Você acertou ${l.certas} de ${l.feitas}`),
    assentar,
    el('p', {}, erradas.length ? `${erradas.length === 1 ? 'A que você errou volta' : 'As que você errou voltam'} amanhã na revisão.` : 'Nenhum erro nesta lista.'),
    mais > 0 && botao(`${l.filtro.titulo}: mais ${plural(Math.min(BLOCO, mais), 'questão nova', 'questões novas')}`, () => treinar({ ...l.filtro, tipo: 'novas' }), true),
    erradas.length > 0 && botao(erradas.length === 1 ? 'Refazer a que errei' : `Refazer as ${erradas.length} que errei`, () => comecar(l.titulo, erradas), !mais),
    link('Voltar ao início', '#/', !mais && !erradas.length),
    g && el('ul.leis.agora', {}, el('li', {}, el('a', { href: `#/lei/${l.filtro.lei}` },
      el('span', {}, el('strong', {}, curto(l.filtro.lei)), el('span.suave', {}, `Agora com ${g.respondidas} de ${g.total} feitas, ${plural(g.certas, 'certa', 'certas')}`)),
      desenharPiso(n.piso(progresso, daLei))))),
  );
}

const dataCurta = (dia) => dia.split('-').reverse().join('/');

function linhaSimulado(x) {
  const { notaMaxima } = catalogo.concursos.find((y) => y.id === (x.concurso ?? padrao())) ?? concurso;
  return el('li', {}, el('div', {},
    el('span', {}, el('strong', {}, `${notaDe(x.certas, x.total, notaMaxima)} de ${notaMaxima} pontos`), el('span.suave', {}, `${dataCurta(x.dia)}, ${x.certas} de ${x.total} certas`)),
    desenharPiso(Array.from({ length: x.total }, (_, i) => (i < x.certas ? 'certa' : 'rever')), 10)));
}

function historico() {
  const feitos = n.simuladosDe(progresso, concurso.id, padrao()).slice(-5).reverse();
  return feitos.length > 0 && [el('h2', {}, feitos.length === 1 ? 'Seu simulado' : 'Seus últimos simulados'),
    el('ul.assuntos', {}, feitos.map(linhaSimulado)),
    progresso.resultado && link('Ver a correção do último', '#/resultado')];
}

function novoSimulado() {
  const ids = n.sortearSimulado(questoes, concurso.questoesSimulado, Math.random).map((q) => q.id);
  guardar({ ...progresso, simulado: { ids, letras: {}, pos: 0 } });
  telaSimulado();
}

function telaSimulado() {
  const s = progresso.simulado;
  const fila = s?.ids?.map((id) => questoes.find((q) => q.id === id)).filter(Boolean) ?? [];
  if (!fila.length) {
    if (s) guardar({ ...progresso, simulado: null });
    const { questoesSimulado, notaMaxima } = concurso;
    mostrar(el('h1', {}, 'Simulado'),
      el('p', {}, `${plural(Math.min(questoesSimulado, questoes.length), 'questão', 'questões')} sorteadas entre tudo o que cai neste concurso, valendo ${notaMaxima} pontos. A correção aparece só no fim.`),
      botao('Começar simulado', novoSimulado, true),
      historico());
    return;
  }
  const pos = Math.min(s.pos, fila.length - 1);
  const q = fila[pos];
  const ir = (p) => { guardar({ ...progresso, simulado: { ...progresso.simulado, pos: p } }); telaSimulado(); };
  const feita = (x) => Boolean(progresso.simulado.letras[x.id]);
  const contagem = el('p.suave', {});
  const contar = () => { contagem.textContent = `${plural(fila.filter(feita).length, 'respondida', 'respondidas')} de ${fila.length}`; };
  contar();
  const nomear = (b, i) => {
    b.classList.toggle('feita', feita(fila[i]));
    b.setAttribute('aria-label', `Questão ${i + 1}, ${feita(fila[i]) ? 'respondida' : 'em branco'}`);
  };
  const numeros = fila.map((_, i) => {
    const b = el('button', { type: 'button', 'aria-current': i === pos && 'true', onclick: () => ir(i) }, String(i + 1));
    nomear(b, i);
    return b;
  });
  const aviso = el('div', { role: 'status' });
  const terminar = () => {
    const brancas = fila.map((x, i) => (feita(x) ? null : i)).filter((i) => i !== null);
    if (!brancas.length) { corrigir(fila); return; }
    aviso.replaceChildren(
      el('p', {}, `Sem resposta: ${plural(brancas.length, 'questão', 'questões')} (${brancas.map((i) => i + 1).join(', ')}). Em branco conta como erro.`),
      botao(`Ir para a questão ${brancas[0] + 1}`, () => ir(brancas[0])),
      botao('Terminar mesmo assim', () => corrigir(fila)));
    aviso.scrollIntoView({ block: 'center' });
  };
  mostrar(
    posicao(`Simulado · ${curto(q.lei)} · Questão ${pos + 1} de ${fila.length}`),
    el('div.prova', {},
      el('div', {}, el('nav.numeros', { 'aria-label': 'Questões do simulado' }, numeros), contagem),
      el('div', {},
        alternativas(q, s.letras[q.id], false, (letra) => {
          guardar({ ...progresso, simulado: { ...progresso.simulado, letras: { ...progresso.simulado.letras, [q.id]: letra } } });
          nomear(numeros[pos], pos);
          contar();
          aviso.replaceChildren();
        }),
        aviso,
        el('button.discreto', {
          type: 'button',
          onclick: () => {
            if (!window.confirm('Descartar este simulado? As respostas marcadas nele serão perdidas.')) return;
            guardar({ ...progresso, simulado: null });
            location.hash = '#/';
          },
        }, 'Descartar simulado'))),
    barra(pos > 0 && botao('Anterior', () => ir(pos - 1)),
      pos === fila.length - 1 ? botao('Terminar e corrigir', terminar, true) : botao('Próxima', () => ir(pos + 1), true)),
  );
}

function corrigir(fila) {
  const { letras } = progresso.simulado;
  const dia = hoje();
  let novo = progresso;
  for (const q of fila) novo = n.responder(novo, q, letras[q.id] ?? '', dia);
  const certas = fila.filter((q) => letras[q.id] === q.correta).length;
  guardar({
    ...novo, simulado: null, resultado: { ids: fila.map((q) => q.id), letras, dia },
    simulados: [...(novo.simulados ?? []), { dia, hora: Date.now(), certas, total: fila.length, concurso: concurso.id }],
  });
  location.hash = '#/resultado';
}

const notaDe = (certas, total, maxima = concurso.notaMaxima) => n.notaSimulado(certas, total, maxima).toLocaleString('pt-BR');

function telaResultado() {
  const r = progresso.resultado;
  const fila = r?.ids?.map((id) => questoes.find((q) => q.id === id)).filter(Boolean) ?? [];
  if (!fila.length) { location.replace('#/'); return; }
  const certas = fila.filter((q) => r.letras[q.id] === q.correta);
  const erradas = fila.filter((q) => r.letras[q.id] !== q.correta);
  const item = (q, i) => {
    const letra = r.letras[q.id];
    const certa = letra === q.correta;
    return el('details.assunto', { open: !certa && i === 0 },
      el('summary', {}, el('span', {}, `Questão ${fila.indexOf(q) + 1}: ${certa ? 'certa' : letra ? 'errada' : 'sem resposta'}`), el('span.numero', {}, curto(q.lei))),
      el('p.suave', {}, `${q.assunto} · ${q.nivel}`),
      alternativas(q, letra, true), el('p', {}, q.explicacao), trechoDaLei(q), comentarQuestao(q));
  };
  const pecas = desenharPiso(fila.map((q) => (certas.includes(q) ? 'certa' : 'rever')), Math.min(10, fila.length));
  pecas.classList.add('assenta');
  mostrar(
    el('h1', {}, `${notaDe(certas.length, fila.length)} de ${concurso.notaMaxima} pontos no simulado`),
    pecas,
    el('p', {}, `${certas.length} de ${fila.length} questões certas. ${erradas.length ? 'As que faltaram voltam na revisão a partir do dia seguinte.' : 'Nada para revisar.'}`),
    link('Voltar ao início', '#/', true),
    link('Fazer outro simulado', '#/simulado'),
    erradas.length > 0 && [el('h2', {}, 'Para rever'), erradas.map(item)],
    certas.length > 0 && [el('h2', {}, 'Certas'), certas.map(item)],
  );
}

const listaErradas = () => n.erradas(progresso, questoes);

function linkErradas() {
  const total = listaErradas().reduce((s, l) => s + l.questoes.length, 0);
  return total > 0 && link(total === 1 ? 'Ver a questão que errei' : `Ver as ${total} questões que errei`, '#/erradas');
}

// As questões só são montadas ao abrir o assunto: a lista pode ser longa
function assuntoErrado(g, p, refazer) {
  const item = (q) => el('section.item', {},
    el('p.suave', {}, q.nivel), alternativas(q, p.respostas[q.id].letra, true),
    el('p', {}, q.explicacao), trechoDaLei(q), refazer && comentarQuestao(q));
  const caixa = el('details.assunto', {
    ontoggle: () => { if (caixa.open && caixa.children.length === 1) caixa.append(...[refazer?.(g.questoes), ...g.questoes.map(item)].filter(Boolean)); },
  }, el('summary', {}, el('span', {}, g.chave), el('span.numero', {}, plural(g.questoes.length, 'errada', 'erradas'))));
  return caixa;
}

function telaErradas() {
  const leis = listaErradas();
  const todas = leis.flatMap((l) => l.questoes);
  const refazer = (qs, principal) => {
    const quantas = Math.min(BLOCO, qs.length);
    const texto = quantas < qs.length ? `Refazer ${quantas} das ${qs.length}` : quantas === 1 ? 'Refazer esta questão' : `Refazer estas ${quantas} questões`;
    return botao(texto, () => comecar('Questões que errei', n.bloco(qs, progresso, BLOCO, Math.random)), principal);
  };
  mostrar(
    el('h1', {}, 'Questões que errei'),
    todas.length
      ? [el('p', {}, `${plural(todas.length, 'questão', 'questões')}. Onde você mais errou vem primeiro. Ao acertar, a questão sai desta lista.`),
        refazer(todas, true),
        leis.map((l) => [el('h2', {}, `${curto(l.chave)} · ${plural(l.questoes.length, 'errada', 'erradas')}`), l.assuntos.map((g) => assuntoErrado(g, progresso, refazer))])]
      : [el('p', {}, 'Nenhuma questão errada no momento. As que você errar aparecem aqui.'), link('Voltar ao início', '#/', true)],
  );
}

// Com menos respostas que isto, a porcentagem de um assunto ainda não diz muito
const MINIMO_POR_ASSUNTO = 3;
const acertos = (g) => `${g.certas} de ${plural(g.respondidas, 'certa', 'certas')}, ${g.percentual}%`;

function leiComPiso(id, texto) {
  const daLei = naLei(id);
  return el('li', {}, el('a', { href: `#/lei/${id}` }, el('span', {}, el('strong', {}, curto(id)), el('span.suave', {}, texto)), daLei.length > 0 && desenharPiso(n.piso(progresso, daLei))));
}

function telaProgresso(secao) {
  const respondidos = (campo, lista = questoes) => n.desempenho(progresso, lista, campo).filter((g) => g.respondidas);
  const leis = respondidos('lei');
  const poucas = (g) => (g.respondidas < MINIMO_POR_ASSUNTO ? 1 : 0);
  const assuntos = leis.flatMap((l) => respondidos('assunto', naLei(l.chave)).map((g) => ({ ...g, lei: l.chave })))
    .sort((a, b) => poucas(a) - poucas(b) || a.percentual - b.percentual || b.respondidas - a.respondidas);
  const treino = (g) => el('li', {}, el('button', {
    type: 'button', onclick: () => treinar({ titulo: g.chave, lei: g.lei, assunto: g.chave, nivel: 'Todos', tipo: 'todas' }),
  }, el('span', {}, el('strong', {}, g.chave), el('span.suave', {}, `${curto(g.lei)}. ${acertos(g)}`)),
  desenharPiso(n.piso(progresso, naLei(g.lei).filter((q) => q.assunto === g.chave)), 10)));
  const feitas = leis.reduce((x, g) => x + g.respondidas, 0);
  const certas = leis.reduce((x, g) => x + g.certas, 0);
  const estado = el('p', { role: 'status' });
  const arquivo = el('input', {
    type: 'file', accept: '.json,application/json', hidden: true,
    onchange: async () => {
      const [f] = arquivo.files;
      arquivo.value = '';
      if (!f) return;
      try {
        const novo = n.importar(await f.text());
        if (!window.confirm(conta.sessao(armazenamento) ? 'A cópia vai ser juntada ao progresso da sua conta. Continuar?' : 'A cópia vai substituir o progresso deste aparelho. Continuar?')) return;
        guardar(conta.sessao(armazenamento) ? n.juntar(progresso, novo) : novo);
        telaProgresso();
        avisar(null);
      } catch (e) {
        estado.textContent = `${e.message} O progresso atual foi mantido.`;
      }
    },
  });
  mostrar(el('div.duas.progresso', {},
    el('div', {},
      el('h1', {}, 'Progresso'),
      feitas
        ? [el('p', {}, `${feitas} de ${plural(questoes.length, 'questão feita', 'questões feitas')}, ${plural(certas, 'certa', 'certas')}.`),
          linkErradas()]
        : [el('p', {}, 'Nenhuma questão respondida ainda. Seus acertos por lei e assunto aparecem aqui.'), link('Ir para o início', '#/', true)]),
    leis.length > 0 && el('section', {},
      concurso.materias.map((m) => {
        const estudadas = m.conjuntos.map((id) => leis.find((g) => g.chave === id)).filter(Boolean);
        return estudadas.length > 0 && [el('h2', {}, m.nome), el('ul.leis', {}, estudadas.map((g) => leiComPiso(g.chave, `${g.respondidas} de ${g.total} feitas, ${g.percentual}% certas`)))];
      }),
      el('h2', {}, 'Assuntos mais fracos'), el('p.suave', {}, 'Toque em um assunto para treinar.'),
      el('ul.assuntos', {}, assuntos.slice(0, 5).map(treino)),
      assuntos.length > 5 && el('details', {}, el('summary', {}, `Ver os outros ${assuntos.length - 5}`), el('ul.assuntos', {}, assuntos.slice(5).map(treino)))),
    el('div', {},
      feitas > 0 && [el('h2', {}, 'Por nível'),
        el('ul.lista', {}, n.NIVEIS.map((x) => respondidos('nivel').find((g) => g.chave === x)).filter(Boolean).map((g) => el('li.linha', {}, g.chave, el('span.numero', {}, acertos(g)))))],
      historico(),
      el('h2', { id: 'copia' }, 'Cópia do progresso'),
      el('p.suave', {}, 'Um arquivo com suas respostas, para guardar onde quiser.'),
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
      botao('Restaurar cópia', () => arquivo.click()), arquivo, estado),
  ));
  if (secao === 'copia') document.getElementById('copia').scrollIntoView();
}

// Teclado: letra marca a alternativa, Enter aciona o botão principal da questão
document.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || e.target.closest('textarea, a, button, summary')) return;
  const alvo = e.key === 'Enter' ? tela.querySelector('.barra .principal:enabled')
    : /^[a-e]$/i.test(e.key) ? tela.querySelector(`fieldset:enabled input[value=${e.key.toUpperCase()}]`) : null;
  if (!alvo) return;
  e.preventDefault();
  alvo.click();
  if (alvo.type === 'radio') alvo.focus();
});

function telaConcursos() {
  const atual = concurso;
  document.body.classList.toggle('sem-menu', !atual); // na primeira vez, escolher é o único passo
  mostrar(
    el('h1', {}, atual ? 'Trocar de concurso' : 'Para qual concurso você vai estudar?'),
    el('p', {}, 'As respostas valem para todos os concursos em que a mesma lei ou matéria cai. Você pode trocar quando quiser.'),
    el('ul.assuntos.concursos', {}, catalogo.concursos.map((x) => {
      const dele = banco.filter((q) => leisDe(x).includes(q.lei));
      const feitas = dele.filter((q) => progresso.respostas[q.id]).length;
      const dias = n.diasAte(hoje(), x.dataProva);
      return el('li', {}, el('button', {
        type: 'button', 'aria-current': x === atual && 'true',
        onclick: () => { guardar(n.trocarConcurso(progresso, x.id, padrao())); if (/^(#\/?)?$/.test(location.hash)) rota(); else location.hash = '#/'; },
      }, el('span', {}, el('strong', {}, x.nome), el('span.suave', {}, x.materias.map((m) => m.nome).join(', ')),
        el('span.suave', {}, [dias > 0 ? `Prova em ${plural(dias, 'dia', 'dias')}` : dias === 0 ? 'A prova é hoje' : 'Prova já realizada', `${feitas} de ${plural(dele.length, 'questão feita', 'questões feitas')}`].join('. '))),
      x === atual && el('span.atual-agora', {}, sinal('certa'), 'Atual')));
    })),
    !atual && el('button.discreto', { type: 'button', onclick: async () => { await conta.sair(armazenamento, COMENTARIOS); esperandoConta = null; pedirEntrada(); } }, 'Sair da conta'),
  );
}

function rota() {
  if (!conta.sessao(armazenamento)) { pedirEntrada(); return; }
  if (!concurso) {
    if (esperandoConta === false) { telaConcursos(); return; }
    esperandoConta = true;
    mostrar(el('p', { role: 'status' }, 'Buscando seu progresso…'));
    if (!ocupada) sincronizarConta();
    return;
  }
  document.body.classList.remove('sem-menu');
  const [, nome, id] = location.hash.split('/');
  ({ lei: () => telaLei(id), questao: telaQuestao, simulado: telaSimulado, resultado: telaResultado, erradas: telaErradas, conta: telaConta, painel: telaPainel, progresso: () => telaProgresso(id), comentarios: telaComentarios, mensagens: telaMensagens, concursos: telaConcursos }[nome] ?? inicio)();
  for (const a of document.querySelectorAll('.menu a, .correio')) {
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
  banco = (await Promise.all(catalogo.leis.map((l) => ler(l.arquivo)))).flat();
  avisar(aviso);
  aplicarConcurso();
  pintarBarraDoAparelho();
  const volta = conta.lerVolta(location.href);
  if (volta) history.replaceState(null, '', location.pathname); // o código não fica no endereço nem no histórico
  if ((!volta || await voltarDoGoogle(volta)) && await conferirDono()) rota();
  window.addEventListener('hashchange', rota);
  // Voltou da tela do Google pelo botão "voltar" do navegador: solta o botão que ficou esperando
  window.addEventListener('pageshow', (e) => { if (e.persisted && tela.querySelector('.google:disabled')) rota(); });
  window.addEventListener('online', sincronizar);
  document.addEventListener('visibilitychange', () => agendarConta(0));
  contarMensagens();
  sincronizar();
  if (conta.sessao(armazenamento)) conferirAdmin();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { /* sem uso offline */ });
  navigator.storage?.persist?.().catch(() => {});
} catch (e) {
  console.error(e);
  mostrar(el('h1', {}, 'Não foi possível carregar as questões'), el('p', {}, 'Verifique a internet e tente de novo.'), botao('Tentar de novo', () => location.reload(), true));
}
