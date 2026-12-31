import * as n from './nucleo.js';
import * as c from './comentarios.js';
import * as conta from './conta.js';
import { COMENTARIOS } from './config.js';

const tela = document.getElementById('tela');
const LETRAS = 'ABCDE';
const DIAS_ENTRE_COPIAS = 7;
const BLOCO = 10;
let armazenamento = null;
try { armazenamento = window.localStorage; } catch { /* bloqueado: carregar() avisa */ }
let { progresso, aviso } = n.carregar(armazenamento);
let catalogo;
let questoes = [];
let nivel = 'Todos';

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
  e.append(...filhos.flat(Infinity).filter((f) => f != null && f !== false));
  return e;
}

function mostrar(...filhos) {
  tela.replaceChildren(...filhos.flat(Infinity).filter(Boolean));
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

function gravarAqui(novo) {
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

const comentarQuestao = (q) => el('details', {}, el('summary', {}, 'Comentar esta questão'), comentar(q));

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
      const q = questoes.find((x) => x.id === m?.questao);
      return el('li.comentario', {},
        el('p.suave', {}, [r.dia?.split('-').reverse().join('/'), q && `${curto(q.lei)}, art. ${q.artigo}`, !r.lida && 'Nova'].filter(Boolean).join(' · ')),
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
        if (respondendo) Object.assign(novo, { lista: progresso.lista, simulado: progresso.simulado, alterado: progresso.alterado });
        gravarAqui(novo);
        if (progresso !== antes && /^(#\/?|#\/progresso|#\/erradas)?$/.test(location.hash)) rota();
      }
      dizerConta(`Progresso guardado na conta às ${new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}.`);
    } catch (e) {
      dizerConta(ERROS_CONTA[e.tipo] ?? ERROS_CONTA.servidor);
      if (e.tipo === 'sair') { avisar(ERROS_CONTA.sair); if (location.hash === '#/conta') telaConta(); } else if (!e.tipo) console.error(e);
    }
  })();
  await ocupada;
  ocupada = null;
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
  const feitas = p ? questoes.filter((q) => p.respostas[q.id]) : [];
  const certas = feitas.filter((q) => p.respostas[q.id].certa).length;
  const resumo = !pessoa.dados ? 'nada guardado ainda' : !p ? 'progresso ilegível'
    : feitas.length ? `${feitas.length} de ${questoes.length} feitas · ${Math.round((certas / feitas.length) * 100)}% de acerto` : 'nenhuma questão respondida';
  const linha = (g, nome) => el('li.linha', {}, nome, el('span.numero', {}, `${g.certas}/${g.respondidas} · ${percentual(g)}`));
  const montar = () => {
    if (!feitas.length) return [];
    const leis = n.desempenho(p, questoes, 'lei').filter((g) => g.respondidas);
    const erradas = n.erradas(p, questoes);
    const simulados = (p.simulados ?? []).slice(-10).reverse();
    return [
      el('h3', {}, 'Por lei'), el('ul.lista', {}, leis.map((g) => linha(g, curto(g.chave)))),
      simulados.length > 0 && [el('h3', {}, 'Últimos simulados'), el('ul.lista', {}, simulados.map((x) => el('li.linha', {}, x.dia.split('-').reverse().join('/'), el('span.numero', {}, `${notaDe(x.certas, x.total)} pontos · ${x.certas} de ${x.total} certas`))))],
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
    if (e.tipo === 'sair') { avisar(null); telaEntrar(); return; }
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
      const q = questoes.find((y) => y.id === x.questao);
      return el('section.item', {}, el('p.suave', {}, `${dataHora(x.quando)}${x.questao ? ` · ${x.questao}` : ' · Sobre o app'}`), el('p.texto-livre', {}, x.texto),
        q && el('details', {}, el('summary', {}, 'Ver a questão'), alternativas(q, null, true)));
    }) : el('p', {}, 'Nenhum comentário ainda.'),
  );
}

function campo(id, rotulo, atributos) {
  const entrada = el('input.campo', { id, required: true, ...atributos });
  return [entrada, el('p', {}, el('label', { for: id }, rotulo), entrada)];
}

function telaConta() {
  const s = conta.sessao(armazenamento);
  if (!s) { telaEntrar(); return; }
  const [senha, linha] = campo('senha-nova', 'Senha nova (8 letras ou números, no mínimo)', { type: 'password', autocomplete: 'new-password', minlength: 8 });
  const estado = el('p', { role: 'status' });
  const trocar = el('button.botao', { type: 'submit' }, 'Trocar senha');
  mostrar(
    el('h1', {}, 'Minha conta'),
    conta.ehAdmin(armazenamento) && link('Abrir painel', '#/painel', true),
    el('p', {}, `Você entrou como ${s.email}. O progresso é guardado sozinho a cada resposta. Em outro aparelho, entre com a mesma conta para continuar.`),
    el('p.suave', { id: 'estado-conta', role: 'status' }, estadoConta),
    el('p.suave', {}, AVISO_VISIVEL),
    botao('Guardar agora', () => { dizerConta('Guardando…'); sincronizarConta(); }),
    el('details', {}, el('summary', {}, 'Trocar senha'), el('form', {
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
    botao('Sair da conta', async () => {
      await conta.sair(armazenamento, COMENTARIOS);
      estadoConta = '';
      semConta = false;
      try { sessionStorage.removeItem(SEM_CONTA); } catch { /* sem sessão */ }
      telaConta();
    }),
    el('p.suave', {}, 'Ao sair, o progresso continua neste aparelho, mas deixa de ser guardado na conta.'),
  );
}

const ERROS_ENTRAR = {
  rede: 'Sem internet. Tente de novo.',
  espera: ERROS_CONTA.espera,
  existe: 'Já existe uma conta com este e-mail. Use “Já tenho conta”.',
  fraca: 'Senha fraca. Use uma mais longa, com letras e números.',
  email: 'Confira o e-mail digitado.',
  fechado: 'A criação de contas está fechada. Fale com quem mantém o app.',
  confirmar: 'Não foi possível concluir a conta. Fale com quem mantém o app.',
  desligado: 'A entrada pelo Google ainda não foi ativada. Use e-mail e senha.',
  cancelou: 'A entrada pelo Google foi cancelada.',
  vencido: 'A entrada pelo Google não foi concluída a tempo. Tente de novo.',
};

// Tela de entrada: aparece ao abrir, até a pessoa entrar ou escolher seguir sem conta
const SEM_CONTA = 'questoes-sem-conta';
let semConta = !armazenamento;
try { semConta ||= Boolean(sessionStorage.getItem(SEM_CONTA)); } catch { /* vale só até recarregar */ }
const pedirEntrada = () => !semConta && !conta.sessao(armazenamento);

function seguirSemConta() {
  semConta = true;
  try { sessionStorage.setItem(SEM_CONTA, '1'); } catch { /* vale só até recarregar */ }
  rota();
}

// Símbolo oficial do Google, com as cores exigidas pela marca
const G = '<svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>';

// Depois de entrar, por qualquer caminho. Devolve false se a pessoa não quis trocar o progresso do aparelho.
async function assumirConta(s) {
  if (conta.outroDono(armazenamento, s.id)) {
    if (!window.confirm('O progresso deste aparelho é de outra conta e será trocado pelo desta. Continuar?')) {
      await conta.sair(armazenamento, COMENTARIOS);
      return false;
    }
    gravarAqui(n.novoProgresso());
  }
  conta.marcarDono(armazenamento, s.id);
  avisar(null);
  estadoConta = 'Guardando…';
  return true;
}

// Volta do Google: troca o código pela sessão. Devolve true se entrou.
async function voltarDoGoogle(volta) {
  mostrar(el('h1', {}, 'Entrar na conta'), el('p', { role: 'status' }, 'Entrando…'));
  try {
    if (volta.erro) throw new conta.ErroConta(volta.erro);
    if (await assumirConta(await conta.concluirGoogle(armazenamento, COMENTARIOS, volta.codigo))) return true;
    telaEntrar({ entrada: true });
  } catch (x) {
    if (!x.tipo) console.error(x);
    telaEntrar({ entrada: true, recado: ERROS_ENTRAR[x.tipo] ?? NAO_ENTROU });
  }
  return false;
}

const NAO_ENTROU = 'Não foi possível entrar agora. Tente de novo mais tarde.';

function telaEntrar({ criar = false, entrada = false, comSenha = false, recado = '' } = {}) {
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
  const [senha, linhaSenha] = campo('senha', criar ? 'Crie uma senha (8 letras ou números, no mínimo)' : 'Senha', { type: 'password', autocomplete: criar ? 'new-password' : 'current-password', minlength: criar && 8 });
  const estado = el('p', { role: 'status' });
  const enviar = el('button.botao', { type: 'submit' }, criar ? 'Criar conta' : 'Entrar');
  mostrar(
    el('h1', {}, criar ? 'Criar conta' : 'Entrar na conta'),
    el('p', {}, 'Com a conta, o progresso não se perde se você trocar de aparelho ou limpar o navegador. O que já respondeu aqui é levado junto.'),
    google, situacao,
    entrada && botao('Continuar sem conta', seguirSemConta),
    el('p.suave', {}, AVISO_VISIVEL),
    el('details', { open: comSenha }, el('summary', {}, 'Entrar com e-mail e senha'), el('form', {
      onsubmit: async (e) => {
        e.preventDefault();
        enviar.disabled = true;
        estado.textContent = criar ? 'Criando a conta…' : 'Entrando…';
        try {
          const s = await conta[criar ? 'criar' : 'entrar'](armazenamento, COMENTARIOS, email.value, senha.value);
          if (!await assumirConta(s)) { telaEntrar({ entrada, comSenha: true }); return; }
          if (entrada) rota(); else telaConta();
          await Promise.all([sincronizarConta(), conferirAdmin()]);
        } catch (x) {
          estado.textContent = ERROS_ENTRAR[x.tipo] ?? (x.tipo === 'recusado' && !criar ? 'E-mail ou senha incorretos.' : NAO_ENTROU);
          enviar.disabled = false;
        }
      },
    }, linhaEmail, linhaSenha, enviar, estado),
    botao(criar ? 'Já tenho conta' : 'Criar conta', () => telaEntrar({ criar: !criar, entrada, comSenha: true })),
    el('p.suave', {}, criar ? 'Confira o e-mail e anote a senha: o app não envia e-mail para recuperar.' : 'Esqueceu a senha? Fale com quem mantém o app.')),
  );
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

function opcao(q, letra, { marcada = false, certa = false, errada = false, selo = null, campo = null } = {}) {
  return el(`${campo ? 'label' : 'div'}.opcao${certa ? '.certa' : ''}${errada ? '.errada' : ''}`, {},
    campo && el('input', { type: 'radio', name: `r-${q.id}`, value: letra, checked: marcada, onchange: () => campo.aoMarcar?.(letra) }),
    el('span', {}, selo && el('span.selo', {}, selo), el('strong', {}, `${letra}) `), q.alternativas[LETRAS.indexOf(letra)]));
}

// Alternativas; com `corrigir`, mostra a certa e a marcada
function alternativas(q, marcada, corrigir, aoMarcar) {
  return el('fieldset', { disabled: corrigir },
    el('legend', {}, enunciado(q)),
    [...LETRAS].map((letra) => {
      const certa = corrigir && letra === q.correta;
      const errada = corrigir && letra === marcada && !certa;
      return opcao(q, letra, { marcada: letra === marcada, certa, errada, selo: certa ? 'Resposta certa' : errada && 'Sua resposta', campo: { aoMarcar } });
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

function inicio() {
  const { concurso, leis } = catalogo;
  const dias = n.diasAte(hoje(), concurso.dataProva);
  const revisoes = n.revisoesDoDia(progresso, questoes, hoje());
  const proxima = n.proximaRevisao(progresso, questoes, hoje());
  const lista = listaAtual();
  const continuar = emAndamento(lista);
  const respondidas = Object.keys(progresso.respostas).length;
  const referencia = progresso.ultimaCopia ?? Object.values(progresso.respostas).map((r) => r.dia).sort()[0];
  const naConta = conta.sessao(armazenamento);
  const lembrar = !naConta && respondidas > 0 && n.diasAte(referencia, hoje()) >= DIAS_ENTRE_COPIAS;
  const instalado = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  mostrar(
    el('h1', {}, dias > 0 ? `${dias === 1 ? 'Falta' : 'Faltam'} ${plural(dias, 'dia', 'dias')} para a prova` : dias === 0 ? 'A prova é hoje' : 'Legislação Municipal'),
    el('p.suave', {}, concurso.nome),
    conta.ehAdmin(armazenamento) && link('Abrir painel', '#/painel'),
    continuar && link(`Continuar ${lista.titulo} · ${lista.pos + 1} de ${lista.fila.length}`, '#/questao', true),
    revisoes.length > 0 && botao(`Revisar ${plural(revisoes.length, 'questão', 'questões')} de hoje`, () => comecar('Revisão', revisoes), !continuar),
    progresso.simulado
      ? link('Continuar simulado', '#/simulado', !continuar && !revisoes.length)
      : botao(`Fazer simulado de ${Math.min(concurso.questoesSimulado, questoes.length)} questões`, novoSimulado, !continuar && !revisoes.length),
    linkErradas(),
    !revisoes.length && proxima && el('p.suave', {}, `Revisão em dia. ${plural(proxima.quantas, 'questão volta', 'questões voltam')} ${quando(proxima.dia)}.`),
    el('h2', {}, 'Estudar por lei'),
    el('ul.lista', {}, leis.map((l) => {
      const [g] = n.desempenho(progresso, naLei(l.id), 'lei');
      return el('li', {}, el('a', { href: `#/lei/${l.id}` }, l.curto, el('span.numero', {},
        !g ? 'sem questões' : g.respondidas ? `${g.respondidas} de ${g.total} feitas · ${percentual(g)}` : `${g.total} questões`)));
    })),
    lembrar && el('p', {}, 'Faz uma semana ou mais sem cópia do progresso. ', el('a', { href: '#/progresso/copia' }, 'Salvar uma cópia')),
    !naConta && el('p', {}, el('a', { href: '#/conta' }, 'Entrar na conta'), ' para guardar o progresso e usar em outro aparelho.'),
    !instalado && !naConta && el('p.suave', {}, 'Para não perder o progresso, instale o app: no menu do navegador, escolha “Adicionar à tela de início”. Faça isso antes de começar a estudar.'),
  );
}

// filtro: { titulo, lei, assunto, nivel, tipo } com tipo novas, refazer ou todas
function escolher({ lei, assunto, nivel: x, tipo }) {
  return n.doNivel(naLei(lei), x).filter((q) => (!assunto || q.assunto === assunto)
    && (tipo === 'novas' ? !progresso.respostas[q.id] : tipo === 'refazer' ? progresso.respostas[q.id] : true));
}

const treinar = (filtro) => comecar(filtro.titulo, n.bloco(escolher(filtro), progresso, BLOCO, Math.random), filtro);

function telaLei(id) {
  const lei = catalogo.leis.find((l) => l.id === id);
  if (!lei) return inicio();
  const todas = naLei(id);
  const daLei = n.doNivel(todas, nivel);
  const base = { titulo: lei.curto, lei: id, nivel };
  const novas = escolher({ ...base, tipo: 'novas' });
  const feitas = daLei.length - novas.length;
  mostrar(
    el('h1', {}, lei.nome),
    el('p.suave', {}, `Texto conferido em ${lei.conferidoEm.split('-').reverse().join('/')}. ${feitas} de ${daLei.length} questões respondidas.`),
    el('div.niveis', { role: 'group', 'aria-label': 'Nível das questões' }, ['Todos', ...n.NIVEIS].map((x) => el('button', {
      type: 'button',
      'aria-pressed': String(x === nivel),
      onclick: () => {
        nivel = x;
        telaLei(id);
        tela.querySelector('.niveis [aria-pressed=true]').focus();
      },
    }, x, el('span.numero', {}, String(n.doNivel(todas, x).length))))),
    novas.length > 0 && botao(`Responder ${plural(Math.min(BLOCO, novas.length), 'questão nova', 'questões novas')}`, () => treinar({ ...base, tipo: 'novas' }), true),
    feitas > 0 && botao(`Refazer ${plural(Math.min(BLOCO, feitas), 'questão', 'questões')}, erradas primeiro`, () => treinar({ ...base, tipo: 'refazer' }), !novas.length),
    el('h2', {}, 'Por assunto'),
    el('ul.lista', {}, [...new Set(daLei.map((q) => q.assunto))].map((a) => {
      const total = daLei.filter((q) => q.assunto === a).length;
      const falta = novas.filter((q) => q.assunto === a).length;
      return el('li', {}, el('button.linha', { type: 'button', onclick: () => treinar({ ...base, titulo: a, assunto: a, tipo: 'todas' }) },
        a, el('span.numero', {}, falta ? `${plural(falta, 'nova', 'novas')} de ${total}` : `${total} feitas`)));
    })),
  );
}

function comecar(titulo, fila, filtro = null) {
  guardar({ ...progresso, lista: { titulo, ids: fila.map((q) => q.id), pos: 0, feitas: 0, certas: 0, erradas: [], corrigida: null, fim: false, filtro } });
  if (location.hash === '#/questao') telaQuestao();
  else location.hash = '#/questao';
}

function telaQuestao() {
  const l = listaAtual();
  if (!l) { location.replace('#/'); return; }
  if (!emAndamento(l)) { telaFim(l); return; }
  const mudar = (campos) => { guardar({ ...progresso, lista: { ...progresso.lista, ...campos } }); telaQuestao(); };
  const q = l.fila[l.pos];
  const cabeca = posicao(`${l.titulo === 'Revisão' ? 'Revisão · ' : ''}${curto(q.lei)} · Questão ${l.pos + 1} de ${l.fila.length}`);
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
  mostrar(cabeca,
    el(`p.resultado.${certa ? 'sim' : 'nao'}`, { tabindex: '-1' }, certa ? 'Você acertou' : 'Você errou'),
    !certa && opcao(q, letra, { errada: true, selo: 'Sua resposta' }),
    opcao(q, q.correta, { certa: true, selo: 'Resposta certa' }),
    el('p', {}, q.explicacao), trechoDaLei(q),
    el('p.suave', {}, `${q.assunto} · ${q.nivel}.${volta ? ` Esta questão volta na revisão ${quando(volta)}.` : ''}`),
    el('details', {}, el('summary', {}, 'Ver a questão completa'), alternativas(q, letra, true)),
    comentarQuestao(q),
    !ultima && el('button.discreto', { type: 'button', onclick: () => mudar({ fim: true }) }, 'Encerrar e ver resultado'),
    barra(botao(ultima ? 'Ver resultado' : 'Próxima questão', () => mudar({ pos: l.pos + 1, corrigida: null }), true)));
}

function telaFim(l) {
  const erradas = l.fila.filter((q) => l.erradas.includes(q.id));
  const mais = l.filtro && l.filtro.tipo !== 'refazer' ? escolher({ ...l.filtro, tipo: 'novas' }).length : 0;
  mostrar(
    el('h1', {}, `Você acertou ${l.certas} de ${l.feitas}`),
    el('p', {}, erradas.length ? `${erradas.length === 1 ? 'A que você errou volta' : 'As que você errou voltam'} amanhã na revisão.` : 'Nenhum erro nesta lista.'),
    mais > 0 && botao(`Mais ${plural(Math.min(BLOCO, mais), 'questão nova', 'questões novas')} de ${l.filtro.titulo}`, () => treinar({ ...l.filtro, tipo: 'novas' }), true),
    erradas.length > 0 && botao(erradas.length === 1 ? 'Refazer a que errei' : `Refazer as ${erradas.length} que errei`, () => comecar(l.titulo, erradas), !mais),
    l.filtro && link(`Voltar para ${curto(l.filtro.lei)}`, `#/lei/${l.filtro.lei}`),
    link('Voltar ao início', '#/', !mais && !erradas.length),
  );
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
  const feita = (x) => Boolean(progresso.simulado.letras[x.id]);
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
    el('nav.numeros', { 'aria-label': 'Questões do simulado' }, numeros),
    alternativas(q, s.letras[q.id], false, (letra) => {
      guardar({ ...progresso, simulado: { ...progresso.simulado, letras: { ...progresso.simulado.letras, [q.id]: letra } } });
      nomear(numeros[pos], pos);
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
    }, 'Descartar simulado'),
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
    simulados: [...(novo.simulados ?? []), { dia, hora: Date.now(), certas, total: fila.length }],
  });
  location.hash = '#/resultado';
}

const notaDe = (certas, total) => n.notaSimulado(certas, total, catalogo.concurso.notaMaxima).toLocaleString('pt-BR');

function telaResultado() {
  const r = progresso.resultado;
  const fila = r?.ids?.map((id) => questoes.find((q) => q.id === id)).filter(Boolean) ?? [];
  if (!fila.length) { location.replace('#/'); return; }
  const certas = fila.filter((q) => r.letras[q.id] === q.correta);
  const erradas = fila.filter((q) => r.letras[q.id] !== q.correta);
  const item = (q) => {
    const letra = r.letras[q.id];
    const certa = letra === q.correta;
    return el('section.item', {},
      el(`h3.resultado.${certa ? 'sim' : 'nao'}`, {}, `${fila.indexOf(q) + 1}. ${certa ? 'Certa' : letra ? 'Errada' : 'Sem resposta'}`),
      el('p.suave', {}, `${curto(q.lei)} · ${q.assunto} · ${q.nivel}`),
      alternativas(q, letra, true), el('p', {}, q.explicacao), trechoDaLei(q), comentarQuestao(q));
  };
  mostrar(
    el('h1', {}, 'Resultado do simulado'),
    el('p.nota', {}, `${notaDe(certas.length, fila.length)} de ${catalogo.concurso.notaMaxima} pontos`),
    el('p', {}, `${certas.length} de ${fila.length} questões certas. ${erradas.length ? 'As que faltaram voltam na revisão a partir do dia seguinte.' : 'Nada para revisar.'}`),
    erradas.length > 0 && [el('h2', {}, 'Para rever'), erradas.map(item)],
    certas.length > 0 && el('details', {}, el('summary', {}, `Ver ${plural(certas.length, 'questão certa', 'questões certas')}`), certas.map(item)),
    link('Voltar ao início', '#/', true),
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

function telaProgresso(secao) {
  const linha = (g, nome) => el('li.linha', {}, nome, el('span.numero', {}, `${g.certas}/${g.respondidas} · ${percentual(g)}`));
  const respondidos = (campo, lista = questoes) => n.desempenho(progresso, lista, campo).filter((g) => g.respondidas);
  const leis = respondidos('lei');
  const assuntos = leis.flatMap((l) => respondidos('assunto', naLei(l.chave)).map((g) => ({ ...g, lei: l.chave })))
    .sort((a, b) => a.percentual - b.percentual || b.respondidas - a.respondidas);
  const treino = (g) => el('li', {}, el('button.linha', {
    type: 'button', onclick: () => treinar({ titulo: g.chave, lei: g.lei, assunto: g.chave, nivel: 'Todos', tipo: 'todas' }),
  }, el('span', {}, g.chave, el('span.origem', {}, curto(g.lei))), el('span.numero', {}, `${g.certas}/${g.respondidas} · ${percentual(g)}`)));
  const simulados = (progresso.simulados ?? []).slice(-5).reverse();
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
    linkErradas(),
    leis.length
      ? [el('h2', {}, 'Por lei'), el('ul.lista', {}, leis.map((g) => linha(g, curto(g.chave)))),
        el('h2', {}, 'Assuntos mais fracos'), el('p.suave', {}, 'Toque em um assunto para treinar.'),
        el('ul.lista', {}, assuntos.slice(0, 5).map(treino)),
        assuntos.length > 5 && el('details', {}, el('summary', {}, `Ver os outros ${assuntos.length - 5}`), el('ul.lista', {}, assuntos.slice(5).map(treino))),
        el('h2', {}, 'Por nível'), el('ul.lista', {}, respondidos('nivel').map((g) => linha(g, g.chave)))]
      : el('p', {}, 'Nenhuma questão respondida ainda. Seus acertos por assunto aparecem aqui.'),
    simulados.length > 0 && [el('h2', {}, 'Simulados'),
      el('ul.lista', {}, simulados.map((x) => el('li.linha', {}, x.dia.split('-').reverse().join('/'), el('span.numero', {}, `${notaDe(x.certas, x.total)} pontos · ${x.certas} de ${x.total} certas`)))),
      progresso.resultado && link('Ver a correção do último', '#/resultado')],
    el('h2', {}, 'Conta'),
    conta.sessao(armazenamento)
      ? [el('p.suave', { id: 'estado-conta', role: 'status' }, estadoConta), link('Minha conta', '#/conta')]
      : [el('p.suave', {}, 'O progresso está só neste aparelho. Entre na sua conta para não perder.'), link('Entrar na conta', '#/conta')],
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
    botao('Restaurar cópia', () => arquivo.click()), arquivo, estado,
  );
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

function rota() {
  if (/^(#\/?)?$/.test(location.hash) && pedirEntrada()) { telaEntrar({ entrada: true }); return; }
  const [, nome, id] = location.hash.split('/');
  ({ lei: () => telaLei(id), questao: telaQuestao, simulado: telaSimulado, resultado: telaResultado, erradas: telaErradas, conta: telaConta, painel: telaPainel, progresso: () => telaProgresso(id), comentarios: telaComentarios, mensagens: telaMensagens }[nome] ?? inicio)();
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
  const volta = conta.lerVolta(location.href);
  if (volta) history.replaceState(null, '', location.pathname); // o código não fica no endereço nem no histórico
  if (!volta || await voltarDoGoogle(volta)) rota();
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
