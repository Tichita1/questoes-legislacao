// Regras do app, sem depender da tela.
export const CHAVE = 'questoes-progresso';
const INTERVALOS = [1, 3, 7, 14];

export function diaLocal(data) {
  const d = (n) => String(n).padStart(2, '0');
  return `${data.getFullYear()}-${d(data.getMonth() + 1)}-${d(data.getDate())}`;
}

const emUTC = (dia) => {
  const [a, m, d] = dia.split('-').map(Number);
  return Date.UTC(a, m - 1, d);
};

export const somarDias = (dia, n) => new Date(emUTC(dia) + n * 864e5).toISOString().slice(0, 10);
export const diasAte = (dia, alvo) => Math.round((emUTC(alvo) - emUTC(dia)) / 864e5);

export const novoProgresso = () => ({ versao: 1, respostas: {}, lista: null, simulado: null, resultado: null, simulados: [], ultimaCopia: null });

export function responder(progresso, questao, letra, hoje) {
  const certa = letra === questao.correta;
  const antes = progresso.respostas[questao.id];
  let nivel = null;
  let volta = null;
  if (!certa) {
    nivel = 0;
    volta = somarDias(hoje, INTERVALOS[0]);
  } else if (antes?.volta && antes.volta > hoje) {
    ({ nivel, volta } = antes); // acertou antes do dia marcado: mantém a revisão
  } else if (antes?.volta && antes.nivel + 1 < INTERVALOS.length) {
    nivel = antes.nivel + 1;
    volta = somarDias(hoje, INTERVALOS[nivel]);
  }
  return {
    ...progresso,
    respostas: { ...progresso.respostas, [questao.id]: { letra, certa, dia: hoje, nivel, volta } },
  };
}

export const NIVEIS = ['Fácil', 'Médio', 'Difícil'];
export const doNivel = (questoes, nivel) => (NIVEIS.includes(nivel) ? questoes.filter((q) => q.nivel === nivel) : questoes);

export const revisoesDoDia = (progresso, questoes, hoje) =>
  questoes.filter((q) => {
    const volta = progresso.respostas[q.id]?.volta;
    return volta && volta <= hoje;
  });

// Próximo dia com revisão marcada e quantas voltam nele
export function proximaRevisao(progresso, questoes, hoje) {
  const dias = questoes.map((q) => progresso.respostas[q.id]?.volta).filter((d) => d && d > hoje).sort();
  return dias.length ? { dia: dias[0], quantas: dias.filter((d) => d === dias[0]).length } : null;
}

// Bloco de estudo: primeiro as novas, depois as erradas, por fim as certas
export function bloco(questoes, progresso, tamanho, aleatorio) {
  const ordem = (q) => { const r = progresso.respostas[q.id]; return !r ? 0 : r.certa ? 2 : 1; };
  return embaralhar(questoes, aleatorio).sort((a, b) => ordem(a) - ordem(b)).slice(0, tamanho);
}

export function embaralhar(lista, aleatorio) {
  const r = [...lista];
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(aleatorio() * (i + 1));
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
}

export function sortearSimulado(questoes, n, aleatorio) {
  const porLei = new Map();
  for (const q of embaralhar(questoes, aleatorio)) {
    if (!porLei.has(q.lei)) porLei.set(q.lei, []);
    porLei.get(q.lei).push(q);
  }
  const sorteadas = [];
  while (sorteadas.length < n) {
    const filas = embaralhar([...porLei.values()].filter((f) => f.length), aleatorio);
    if (!filas.length) break;
    for (const fila of filas) if (sorteadas.length < n) sorteadas.push(fila.pop());
  }
  return sorteadas;
}

export const notaSimulado = (certas, total, maxima) => (total ? Math.round((certas / total) * maxima * 10) / 10 : 0);

// Questões cuja última resposta foi errada, por lei e assunto, do que mais errou ao que menos errou
export function erradas(progresso, questoes) {
  const agrupar = (lista, campo) => {
    const grupos = new Map();
    for (const q of lista) grupos.set(q[campo], [...(grupos.get(q[campo]) ?? []), q]);
    return [...grupos].map(([chave, qs]) => ({ chave, questoes: qs })).sort((a, b) => b.questoes.length - a.questoes.length);
  };
  const lista = questoes.filter((q) => progresso.respostas[q.id]?.certa === false);
  return agrupar(lista, 'lei').map((l) => ({ ...l, assuntos: agrupar(l.questoes, 'assunto') }));
}

export function desempenho(progresso, questoes, campo) {
  const grupos = new Map();
  for (const q of questoes) {
    const g = grupos.get(q[campo]) ?? { chave: q[campo], certas: 0, respondidas: 0, total: 0 };
    const r = progresso.respostas[q.id];
    g.total++;
    if (r) g.respondidas++;
    if (r?.certa) g.certas++;
    grupos.set(q[campo], g);
  }
  return [...grupos.values()]
    .map((g) => ({ ...g, percentual: g.respondidas ? Math.round((g.certas / g.respondidas) * 100) : null }))
    .sort((a, b) => (a.percentual ?? 101) - (b.percentual ?? 101));
}

function conferir(p) {
  const objeto = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
  const dia = (x) => x === null || /^\d{4}-\d\d-\d\d$/.test(x);
  const ok = objeto(p) && p.versao === 1 && objeto(p.respostas)
    && Object.values(p.respostas).every((r) => objeto(r) && typeof r.certa === 'boolean' && typeof r.letra === 'string'
      && dia(r.dia) && dia(r.volta) && (r.nivel === null || Number.isInteger(r.nivel)));
  if (!ok) throw new Error('Este arquivo não é uma cópia do progresso.');
  return { ...novoProgresso(), ...p };
}

export const exportar = (progresso) => JSON.stringify(progresso);

export function importar(texto) {
  let p = null;
  try { p = JSON.parse(texto); } catch { /* tratado em conferir */ }
  return conferir(p);
}

export function carregar(armazenamento) {
  let texto;
  try {
    texto = armazenamento.getItem(CHAVE);
  } catch {
    return { progresso: novoProgresso(), aviso: 'Este navegador não permite salvar o progresso. Ele será perdido ao fechar a página.' };
  }
  if (!texto) return { progresso: novoProgresso(), aviso: null };
  try {
    return { progresso: importar(texto), aviso: null };
  } catch {
    try { armazenamento.setItem(CHAVE + '-corrompido', texto); } catch { /* sem espaço: segue com progresso novo */ }
    return { progresso: novoProgresso(), aviso: 'Não foi possível ler o progresso salvo. Se você tem uma cópia, restaure em Meu progresso.' };
  }
}

export function salvar(armazenamento, progresso) {
  try {
    armazenamento.setItem(CHAVE, exportar(progresso));
    return true;
  } catch {
    return false;
  }
}
