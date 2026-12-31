// Conta pelo Google ou por e-mail e senha: guarda o progresso no Supabase e junta com o deste aparelho.
import { importar, juntar, iguais, novoProgresso } from './nucleo.js';

const SESSAO = 'questoes-conta';
const DONO = 'questoes-conta-dono';
const ADMIN = 'questoes-conta-admin';
const GOOGLE = 'questoes-conta-google';

const lerJson = (arm, chave) => { try { return JSON.parse(arm.getItem(chave)); } catch { return null; } };
export const sessao = (arm) => lerJson(arm, SESSAO);
export const dono = (arm) => lerJson(arm, DONO); // conta a que pertence o progresso deste aparelho
export const outroDono = (arm, id) => Boolean(dono(arm)) && dono(arm) !== id;
export const marcarDono = (arm, id) => arm.setItem(DONO, JSON.stringify(id));
const separado = (id) => `questoes-progresso-${id}`;
export const separar = (arm, id, progresso) => arm.setItem(separado(id), JSON.stringify(progresso));

// Outra conta entrou neste aparelho: separa o progresso da anterior, que pode ter respostas ainda não
// enviadas, e devolve o que a nova tinha deixado aqui.
export function trocarDono(arm, id, progresso) {
  let meu = progresso;
  if (outroDono(arm, id)) {
    separar(arm, dono(arm), progresso);
    try { meu = importar(arm.getItem(separado(id))); } catch { meu = novoProgresso(); }
    arm.removeItem(separado(id));
  }
  marcarDono(arm, id);
  return meu;
}

export class ErroConta extends Error {
  constructor(tipo) { super(tipo); this.tipo = tipo; }
}

async function pedir(buscar, config, caminho, { token, ...opcoes } = {}) {
  let r;
  try {
    r = await buscar(config.url + caminho, {
      ...opcoes,
      headers: { apikey: config.chave, 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }), ...opcoes.headers },
    });
  } catch { throw new ErroConta('rede'); }
  const corpo = await r.json().catch(() => null);
  return { ok: r.ok, status: r.status, corpo };
}

function gravar(arm, corpo) {
  const s = { acesso: corpo.access_token, renovacao: corpo.refresh_token, vence: Date.now() + corpo.expires_in * 1000, id: corpo.user.id, email: corpo.user.email,
    senha: corpo.user.app_metadata?.providers?.includes('email') ?? true };
  arm.setItem(SESSAO, JSON.stringify(s));
  return s;
}

const falha = (r) => new ErroConta(r.status === 429 ? 'espera' : r.status >= 500 ? 'servidor' : 'recusado');

export async function entrar(arm, config, email, senha, buscar = fetch) {
  const r = await pedir(buscar, config, '/auth/v1/token?grant_type=password', { method: 'POST', body: JSON.stringify({ email: email.trim(), password: senha }) });
  if (!r.ok) throw falha(r);
  return gravar(arm, r.corpo);
}

const base64url = (bytes) => btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');

// Entrada pelo Google (PKCE). O segredo fica neste aparelho e só o resumo dele viaja no endereço:
// quem visse o código de volta não conseguiria usá-lo sem o segredo.
export async function iniciarGoogle(arm, config, volta, buscar = fetch) {
  const r = await pedir(buscar, config, '/auth/v1/settings');
  if (!r.ok) throw falha(r);
  if (!r.corpo?.external?.google) throw new ErroConta('desligado');
  const segredo = base64url(crypto.getRandomValues(new Uint8Array(32)));
  const resumo = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(segredo));
  arm.setItem(GOOGLE, JSON.stringify(segredo));
  return `${config.url}/auth/v1/authorize?${new URLSearchParams({
    provider: 'google', redirect_to: volta, code_challenge: base64url(new Uint8Array(resumo)), code_challenge_method: 's256', prompt: 'select_account',
  })}`;
}

// O que o endereço diz quando a pessoa volta do Google; null se não é uma volta
export function lerVolta(endereco) {
  const u = new URL(endereco);
  const p = u.searchParams.has('error') ? u.searchParams : new URLSearchParams(u.hash.slice(1));
  if (p.has('error')) {
    if (p.get('error_code') === 'signup_disabled') return { erro: 'fechado' };
    return { erro: p.get('error') === 'access_denied' ? 'cancelou' : 'google' };
  }
  const codigo = u.searchParams.get('code');
  return codigo ? { codigo } : null;
}

export async function concluirGoogle(arm, config, codigo, buscar = fetch) {
  const segredo = lerJson(arm, GOOGLE);
  arm.removeItem(GOOGLE);
  if (!segredo) throw new ErroConta('vencido');
  const r = await pedir(buscar, config, '/auth/v1/token?grant_type=pkce', { method: 'POST', body: JSON.stringify({ auth_code: codigo, code_verifier: segredo }) });
  if (r.ok) return gravar(arm, r.corpo);
  throw r.status === 429 || r.status >= 500 ? falha(r) : new ErroConta('vencido');
}

// O código de renovação só vale uma vez: pedidos simultâneos esperam a mesma renovação
const renovando = new WeakMap();

async function valida(arm, config, buscar, forcar = false) {
  const s = sessao(arm);
  if (!s) throw new ErroConta('sair');
  if (!forcar && s.vence - Date.now() > 60_000) return s;
  if (!renovando.has(arm)) renovando.set(arm, renovar(arm, config, buscar, s).finally(() => renovando.delete(arm)));
  return renovando.get(arm);
}

async function renovar(arm, config, buscar, s) {
  const r = await pedir(buscar, config, '/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: JSON.stringify({ refresh_token: s.renovacao }) });
  if (r.ok) return gravar(arm, r.corpo);
  const agora = sessao(arm);
  if (agora && agora.renovacao !== s.renovacao) return agora; // outra aba já renovou
  // Só o próprio serviço de contas encerra a sessão. Bloqueio de rede (página no lugar da resposta) é passageiro.
  const recusou = r.corpo && ([400, 401].includes(r.status) || (r.status === 403 && r.corpo.error_code));
  if (!recusou) throw new ErroConta(r.status === 429 ? 'espera' : 'servidor');
  arm.removeItem(SESSAO);
  throw new ErroConta('sair');
}

async function comToken(arm, config, buscar, caminho, opcoes) {
  let s = await valida(arm, config, buscar);
  let r = await pedir(buscar, config, caminho(s), { ...opcoes, token: s.acesso });
  if (r.status === 401) {
    s = await valida(arm, config, buscar, true);
    r = await pedir(buscar, config, caminho(s), { ...opcoes, token: s.acesso });
  }
  return r;
}

export async function sair(arm, config, buscar = fetch) {
  const s = sessao(arm);
  arm.removeItem(SESSAO);
  arm.removeItem(ADMIN);
  if (s) await pedir(buscar, config, '/auth/v1/logout?scope=local', { method: 'POST', token: s.acesso }).catch(() => {});
}

export async function trocarSenha(arm, config, senha, buscar = fetch) {
  const r = await comToken(arm, config, buscar, () => '/auth/v1/user', { method: 'PUT', body: JSON.stringify({ password: senha }) });
  if (!r.ok) throw falha(r);
}

// Só mostra o botão do painel. Quem decide o acesso é o banco (ver supabase/painel.sql).
export const ehAdmin = (arm) => Boolean(sessao(arm)) && lerJson(arm, ADMIN) === sessao(arm).id;

// Devolve null para quem não é administrador
export async function painel(arm, config, buscar = fetch) {
  const r = await comToken(arm, config, buscar, () => '/rest/v1/rpc/painel', { method: 'POST', body: '{}' });
  if (!r.ok && r.status !== 404) throw falha(r);
  const dados = r.ok ? r.corpo : null;
  const s = sessao(arm);
  if (dados && s) arm.setItem(ADMIN, JSON.stringify(s.id)); else arm.removeItem(ADMIN);
  return dados;
}

// Lê a cópia da conta, junta com o progresso daqui e grava o resultado.
// `versao` impede que um aparelho escreva por cima do que o outro acabou de gravar.
export async function sincronizar(arm, config, progressoAtual, buscar = fetch) {
  const TABELA = '/rest/v1/progresso';
  const devolver = { Prefer: 'return=representation' };
  const id = sessao(arm)?.id;
  // Outra aba pode trocar a conta no meio do caminho: nunca mistura o progresso de duas pessoas
  const mesmaPessoa = () => { if (sessao(arm) && (sessao(arm).id !== id || outroDono(arm, id))) throw new ErroConta('dono'); };
  mesmaPessoa();
  for (let i = 0; i < 4; i++) {
    const lido = await comToken(arm, config, buscar, () => `${TABELA}?select=dados,versao`);
    if (!lido.ok) throw falha(lido);
    mesmaPessoa();
    const [linha] = lido.corpo;
    const remoto = linha && importar(JSON.stringify(linha.dados));
    const junto = remoto ? juntar(progressoAtual(), remoto) : progressoAtual();
    if (remoto && iguais(junto, remoto)) return junto;
    const body = JSON.stringify({ dados: junto });
    const r = linha
      ? await comToken(arm, config, buscar, (s) => `${TABELA}?usuario=eq.${s.id}&versao=eq.${linha.versao}&select=versao`, { method: 'PATCH', headers: devolver, body })
      : await comToken(arm, config, buscar, () => `${TABELA}?select=versao`, { method: 'POST', headers: devolver, body });
    if (r.ok && r.corpo?.length) return junto;
    if (!r.ok && r.status !== 409) throw falha(r);
  }
  throw new ErroConta('servidor');
}
