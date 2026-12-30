// Comentários: ficam no aparelho até o banco confirmar que recebeu.
export const CHAVE = 'questoes-comentarios';
export const LIMITE = 2000;

export function ler(armazenamento) {
  try {
    const lista = JSON.parse(armazenamento.getItem(CHAVE));
    return Array.isArray(lista) ? lista.filter((c) => c && typeof c.id === 'string' && typeof c.texto === 'string') : [];
  } catch {
    return [];
  }
}

function gravar(armazenamento, lista) {
  try {
    armazenamento.setItem(CHAVE, JSON.stringify(lista));
    return true;
  } catch {
    return false;
  }
}

// Devolve o comentário guardado, ou null se o aparelho não deixou gravar.
export function acrescentar(armazenamento, { id, texto, questao = null, dia }) {
  const limpo = texto.trim();
  if (!limpo || limpo.length > LIMITE) throw new Error('Texto vazio ou longo demais.');
  const novo = { id, texto: limpo, questao, dia, enviado: false };
  return gravar(armazenamento, [...ler(armazenamento), novo]) ? novo : null;
}

async function enviar(c, { url, chave }, buscar) {
  const r = await buscar(`${url}/rest/v1/comentarios`, {
    method: 'POST',
    headers: { apikey: chave, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
    body: JSON.stringify({ id: c.id, texto: c.texto, questao: c.questao }),
    signal: AbortSignal.timeout(10000),
  });
  if (r.ok || r.status === 409) return; // 409: este id já chegou em uma tentativa anterior
  throw new Error(`envio recusado: ${r.status}`);
}

let emAndamento = null;

// Envia o que falta, um por vez, e devolve quantos continuam pendentes.
export function enviarPendentes(armazenamento, config, buscar = fetch) {
  emAndamento ??= (async () => {
    const tentados = new Set();
    let c;
    // relê a lista a cada volta, para incluir o que foi escrito durante o envio
    while ((c = ler(armazenamento).find((x) => !x.enviado && !tentados.has(x.id)))) {
      const { id } = c;
      tentados.add(id);
      try {
        await enviar(c, config, buscar);
        gravar(armazenamento, ler(armazenamento).map((x) => (x.id === id ? { ...x, enviado: true } : x)));
      } catch { /* continua pendente para a próxima tentativa */ }
    }
    return ler(armazenamento).filter((c) => !c.enviado).length;
  })().finally(() => { emAndamento = null; });
  return emAndamento;
}

// Respostas: vêm de dados/respostas.json, [{ id, comentario, dia, texto }]. O aparelho só guarda as dos seus comentários.
export const CHAVE_RESPOSTAS = 'questoes-respostas';

export function respostas(armazenamento) {
  try {
    const lista = JSON.parse(armazenamento.getItem(CHAVE_RESPOSTAS));
    return Array.isArray(lista) ? lista.filter((r) => r && typeof r.id === 'string' && typeof r.texto === 'string') : [];
  } catch {
    return [];
  }
}

const gravarRespostas = (armazenamento, lista) => {
  try { armazenamento.setItem(CHAVE_RESPOSTAS, JSON.stringify(lista)); } catch { /* tenta de novo na próxima abertura */ }
};

export const naoLidas = (armazenamento) => respostas(armazenamento).filter((r) => !r.lida).length;

export function marcarLidas(armazenamento) {
  if (naoLidas(armazenamento)) gravarRespostas(armazenamento, respostas(armazenamento).map((r) => ({ ...r, lida: true })));
}

export async function buscarRespostas(armazenamento, buscar = fetch) {
  const meus = new Set(ler(armazenamento).map((c) => c.id));
  if (!meus.size) return;
  try {
    const r = await buscar('dados/respostas.json', { cache: 'no-store', signal: AbortSignal.timeout(10000) });
    if (!r.ok) return;
    const todas = await r.json();
    if (!Array.isArray(todas)) return;
    const lidas = new Set(respostas(armazenamento).filter((x) => x.lida).map((x) => x.id));
    gravarRespostas(armazenamento, todas.filter((x) => meus.has(x?.comentario)).map((x) => ({ ...x, lida: lidas.has(x.id) })));
  } catch { /* sem internet: fica o que já chegou */ }
}
