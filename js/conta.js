// Conta por e-mail e senha: guarda o progresso no Supabase e junta com o deste aparelho.
import { importar, juntar, iguais } from './nucleo.js';

const SESSAO = 'questoes-conta';
const DONO = 'questoes-conta-dono';
const ADMIN = 'questoes-conta-admin';

const lerJson = (arm, chave) => { try { return JSON.parse(arm.getItem(chave)); } catch { return null; } };
export const sessao = (arm) => lerJson(arm, SESSAO);
export const outroDono = (arm, id) => { const d = lerJson(arm, DONO); return Boolean(d) && d !== id; };
export const marcarDono = (arm, id) => arm.setItem(DONO, JSON.stringify(id));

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
  const s = { acesso: corpo.access_token, renovacao: corpo.refresh_token, vence: Date.now() + corpo.expires_in * 1000, id: corpo.user.id, email: corpo.user.email };
  arm.setItem(SESSAO, JSON.stringify(s));
  return s;
}

const falha = (r) => new ErroConta(r.status === 429 ? 'espera' : r.status >= 500 ? 'servidor' : 'recusado');

export async function entrar(arm, config, email, senha, buscar = fetch) {
  const r = await pedir(buscar, config, '/auth/v1/token?grant_type=password', { method: 'POST', body: JSON.stringify({ email: email.trim(), password: senha }) });
  if (!r.ok) throw falha(r);
  return gravar(arm, r.corpo);
}

export async function criar(arm, config, email, senha, buscar = fetch) {
  const r = await pedir(buscar, config, '/auth/v1/signup', { method: 'POST', body: JSON.stringify({ email: email.trim(), password: senha }) });
  if (r.ok && r.corpo?.access_token) return gravar(arm, r.corpo);
  if (r.ok) throw new ErroConta('confirmar'); // o projeto ainda exige confirmação por e-mail
  const tipo = { user_already_exists: 'existe', email_exists: 'existe', signup_disabled: 'fechado', weak_password: 'fraca', email_address_invalid: 'email', validation_failed: 'email' }[r.corpo?.error_code];
  throw tipo ? new ErroConta(tipo) : falha(r);
}

async function valida(arm, config, buscar, forcar = false) {
  const s = sessao(arm);
  if (!s) throw new ErroConta('sair');
  if (!forcar && s.vence - Date.now() > 60_000) return s;
  const r = await pedir(buscar, config, '/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: JSON.stringify({ refresh_token: s.renovacao }) });
  if (r.ok) return gravar(arm, r.corpo);
  const agora = sessao(arm);
  if (agora && agora.renovacao !== s.renovacao) return agora; // outra aba já renovou
  if (r.status === 429 || r.status >= 500) throw falha(r);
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
  for (let i = 0; i < 4; i++) {
    const lido = await comToken(arm, config, buscar, () => `${TABELA}?select=dados,versao`);
    if (!lido.ok) throw falha(lido);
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
