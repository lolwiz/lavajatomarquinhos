/* Lava Jato do Marquinhos – Agenda e Financeiro
   Dados: arquivo marquinhos-dados.json no repositório PRIVADO do GitHub (via token).
   Cópia local em cada aparelho para funcionar sem internet. */
'use strict';

const APP_VERSAO = 'v4';
const ARQ_DADOS = 'marquinhos-dados.json';
const ARQ_ACESSO = 'acesso.json'; // Controle central de pagamento
const REPO_ACESSO = 'lavajatomarquinhos'; // Repositório do site; os dados continuam em marquinhos-dados
const K_DADOS = 'mk_dados', K_GH = 'mk_gh', K_SESSAO = 'mk_sessao', K_PEND = 'mk_pendente', K_OCULTO = 'mk_oculto';

/* Tabela InfinitePay (Visa/Mastercard, recebimento em 1 dia útil) */
const FAIXAS = {
  ate20:   { nome: 'Plano inicial – até R$ 20 mil/mês', deb: 1.37, cred: [3.15, 5.39, 6.12, 6.85, 7.57, 8.28, 8.99, 9.69, 10.38, 11.06, 11.74, 12.40] },
  de20a40: { nome: 'Acima de R$ 20 mil/mês',            deb: 0.85, cred: [2.89, 4.22, 4.83, 5.44, 6.05, 6.64, 7.24, 7.82, 8.41, 8.98, 9.56, 10.12] },
  de40a80: { nome: 'Acima de R$ 40 mil/mês',            deb: 0.79, cred: [2.79, 4.08, 4.65, 5.21, 5.77, 6.32, 6.87, 7.42, 7.96, 8.49, 9.03, 9.56] },
  acima80: { nome: 'Acima de R$ 80 mil/mês',            deb: 0.75, cred: [2.69, 3.94, 4.46, 4.98, 5.49, 5.99, 6.51, 6.99, 7.51, 7.99, 8.49, 8.99] }
};

const MSG_LEMBRETE = 'Olá, {nome}! 🚗💦\nPassando para lembrar do seu horário no *Lava Jato do Marquinhos* {quando}, *{data}*, às *{hora}*.\nServiço: {servico}\nVeículo: {veiculo}\n\nPor favor, confirme respondendo esta mensagem. Até lá! ✨';
const MSG_PRONTO = 'Olá, {nome}! ✨\nSeu {veiculo} já está pronto e brilhando aqui no *Lava Jato do Marquinhos*. 🚗💦\nServiço: {servico}\nValor: {valor}\n\nPode vir buscar quando quiser. Obrigado pela preferência!';

function formasPadrao() {
  const f = FAIXAS.ate20;
  const l = [{ id: 'pix', nome: 'Pix', taxa: 0 }, { id: 'dinheiro', nome: 'Dinheiro', taxa: 0 }, { id: 'debito', nome: 'Débito', taxa: 0 }];
  f.cred.forEach((t, i) => l.push({ id: 'c' + (i + 1), nome: i === 0 ? 'Crédito 1x (à vista)' : 'Crédito ' + (i + 1) + 'x', taxa: 0 }));
  return l.map((x, i) => ({ ...x, ordem: i, atualizadoEm: 0 }));
}
function dadosPadrao() {
  return {
    atendimentos: [], movimentos: [],
    servicos: [
      { id: 's1', nome: 'Lavagem normal', preco: 30, ordem: 0, atualizadoEm: 0 },
      { id: 's2', nome: 'Lavagem com cera', preco: 50, ordem: 1, atualizadoEm: 0 }
    ],
    formas: formasPadrao(),
    config: { faixa: '', msgLembrete: MSG_LEMBRETE, msgPronto: MSG_PRONTO, atualizadoEm: 0 }
  };
}

/* Utilidades */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const agora = () => Date.now();
const r2 = n => Math.round((Number(n) || 0) * 100) / 100;
const num = s => { if (typeof s === 'number') return s; s = String(s || '').replace(/[R$\s]/g, ''); if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.'); return parseFloat(s) || 0; };
const brl = n => 'R$ ' + r2(n).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const V = n => '<span class="v">' + brl(n) + '</span>';
const pct = n => (Number(n) || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '%';
const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const hoje = () => iso(new Date());
const pDate = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDias = (s, n) => { const d = pDate(s); d.setDate(d.getDate() + n); return iso(d); };
const dBR = s => s ? s.slice(8, 10) + '/' + s.slice(5, 7) : '';
const dBRano = s => s ? dBR(s) + '/' + s.slice(0, 4) : '';
const cap = t => t.charAt(0).toUpperCase() + t.slice(1);
const SEM = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const semana = s => SEM[pDate(s).getDay()];
const inicioSemana = s => { const d = pDate(s); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return iso(d); };
const hashTxt = s => { let h = 5381; for (const c of String(s)) h = ((h << 5) + h + c.codePointAt(0)) >>> 0; return 'h' + h.toString(36); };
const STATUS = { pendente: 'Pendente', confirmado: 'Confirmado', concluido: 'Concluído', falta: 'Faltou', cancelado: 'Cancelado' };
function toast(t, ms = 2600) { const d = document.createElement('div'); d.className = 'toast'; d.textContent = t; document.body.appendChild(d); setTimeout(() => d.remove(), ms); }

/* Estado */
let D = carregarLocal();
let GH = JSON.parse(localStorage.getItem(K_GH) || 'null');
let aba = 'agenda', mesCal = hoje().slice(0, 7), diaSel = hoje();
let periodo = 'semana', perDe = inicioSemana(hoje()), perAte = addDias(inicioSemana(hoje()), 6);
let mesCaixa = hoje().slice(0, 7);

function carregarLocal() {
  try { const x = JSON.parse(localStorage.getItem(K_DADOS) || 'null'); if (x && x.atendimentos) return merge(x, dadosPadrao()); } catch (e) { }
  return dadosPadrao();
}
function migrarTaxas() {
  if (D.config.taxasV3) return;
  for (const f of D.formas) { f.taxa = 0; f.atualizadoEm = agora(); }
  D.config.taxasV3 = true; D.config.faixa = ''; D.config.atualizadoEm = agora();
}
function salvarLocal() { localStorage.setItem(K_DADOS, JSON.stringify(D)); }
const vivos = arr => arr.filter(x => !x.excluido);
const servicos = () => vivos(D.servicos).sort((a, b) => (a.ordem ?? 0) - (b.ordem ?? 0));
const formas = () => vivos(D.formas).sort((a, b) => (a.ordem ?? 0) - (b.ordem ?? 0));
const atends = () => vivos(D.atendimentos);

/* Junção de dados entre aparelhos */
function mergeArr(a = [], b = []) {
  const m = new Map();
  for (const x of [...a, ...b]) { if (!x || !x.id) continue; const o = m.get(x.id); if (!o || (x.atualizadoEm || 0) > (o.atualizadoEm || 0)) m.set(x.id, x); }
  return [...m.values()].sort((x, y) => (x.id < y.id ? -1 : x.id > y.id ? 1 : 0));
}
function merge(A, B) {
  A = A || {}; B = B || {};
  const ca = A.config || {}, cb = B.config || {};
  const cfg = (ca.atualizadoEm || 0) >= (cb.atualizadoEm || 0) ? { ...cb, ...ca } : { ...ca, ...cb };
  return { atendimentos: mergeArr(A.atendimentos, B.atendimentos), movimentos: mergeArr(A.movimentos, B.movimentos), servicos: mergeArr(A.servicos, B.servicos), formas: mergeArr(A.formas, B.formas), config: cfg };
}

/* GitHub */
function b64enc(str) { const b = new TextEncoder().encode(str); let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(s); }
function b64dec(x) { const s = atob(x.replace(/\s/g, '')); const b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return new TextDecoder().decode(b); }
const ghHead = g => ({ 'Authorization': 'Bearer ' + g.token, 'Accept': 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' });
const ghRepo = g => `https://api.github.com/repos/${encodeURIComponent(g.user)}/${encodeURIComponent(g.repo)}`;
const ghUrl = g => ghRepo(g) + '/contents/' + ARQ_DADOS;
function erroGH(st) {
  if (st === 401) return 'Token inválido ou vencido. Gere outro no GitHub.';
  if (st === 403) return 'O token não tem permissão de escrita (Contents: Read and write).';
  if (st === 404) return 'Repositório não encontrado. Confira o usuário, o nome do repositório e se o token tem acesso a ele.';
  return 'Erro do GitHub (' + st + ').';
}
async function ghGet() {
  const r = await fetch(ghUrl(GH) + '?t=' + agora(), { headers: ghHead(GH), cache: 'no-store' });
  if (r.status === 404) { const rr = await fetch(ghRepo(GH), { headers: ghHead(GH), cache: 'no-store' }); if (rr.ok) return null; throw new Error(erroGH(rr.status)); }
  if (!r.ok) throw new Error(erroGH(r.status));
  const j = await r.json();
  return { sha: j.sha, data: JSON.parse(b64dec(j.content || '') || '{}') };
}
function ghPut(dados, sha) {
  const body = { message: 'Atualização do painel ' + new Date().toLocaleString('pt-BR'), content: b64enc(JSON.stringify(dados, null, 1)) };
  if (sha) body.sha = sha;
  return fetch(ghUrl(GH), { method: 'PUT', headers: { ...ghHead(GH), 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
}

let sincronizando = false, deNovo = false, timerPush = null, renderAdiado = false;
let acessoLiberado = false, painelAberto = false, verificandoAcesso = false;
function selo(t) { const s = $('#selo'); if (s) s.textContent = t; }
function atualizarSelo() { if (!GH || GH.local) return selo('📱 Só neste aparelho'); selo(localStorage.getItem(K_PEND) ? '🟡 Salvando…' : '🟢 Sincronizado'); }
async function sincronizar() {
  if (!acessoLiberado) return;
  if (!GH || GH.local) { if (!D.config.taxasV3) { migrarTaxas(); salvarLocal(); render(); } atualizarSelo(); return; }
  if (sincronizando) { deNovo = true; return; }
  sincronizando = true; selo('🔄 Sincronizando…');
  const antes = JSON.stringify(D);
  try {
    for (let t = 0; t < 4; t++) {
      const rem = await ghGet();
      const remNorm = rem ? merge(rem.data, rem.data) : null;
      D = merge(merge(D, rem ? rem.data : null), dadosPadrao());
      migrarTaxas();
      salvarLocal();
      if (remNorm && JSON.stringify(remNorm) === JSON.stringify(D)) { localStorage.removeItem(K_PEND); break; }
      const res = await ghPut(D, rem && rem.sha);
      if (res.ok) { localStorage.removeItem(K_PEND); break; }
      if (res.status === 409 || res.status === 422) continue;
      throw new Error(erroGH(res.status));
    }
    atualizarSelo();
  } catch (e) {
    selo(navigator.onLine === false ? '📴 Sem internet – salvo no aparelho' : '🔴 Erro ao sincronizar');
    window.__ultimoErro = e.message;
  }
  sincronizando = false;
  if (JSON.stringify(D) !== antes) renderSeguro();
  if (deNovo) { deNovo = false; sincronizar(); }
}
function renderSeguro() {
  const a = document.activeElement;
  if ((a && $('#conteudo').contains(a) && /INPUT|TEXTAREA|SELECT/.test(a.tagName)) || $('#modal').innerHTML) { renderAdiado = true; return; }
  render();
}
function agendarSync(ms = 700) { salvarLocal(); localStorage.setItem(K_PEND, '1'); atualizarSelo(); clearTimeout(timerPush); timerPush = setTimeout(sincronizar, ms); }
function salvar() { agendarSync(); render(); }
function upsert(lista, obj) { obj.atualizadoEm = agora(); const i = D[lista].findIndex(x => x.id === obj.id); if (i >= 0) D[lista][i] = obj; else D[lista].push(obj); }
function excluir(lista, id) { const o = D[lista].find(x => x.id === id); if (o) { o.excluido = true; o.atualizadoEm = agora(); } }

/* Controle central de acesso */
function telaControleAcesso(titulo, mensagem) {
  let el = $('#bloqueioAcesso');
  if (!el) {
    el = document.createElement('div');
    el.id = 'bloqueioAcesso';
    el.style.cssText = 'position:fixed;inset:0;z-index:2147483647;display:flex;align-items:center;justify-content:center;padding:22px;background:rgba(10,14,20,.97);color:#fff;font-family:Arial,sans-serif;text-align:center;';
    document.body.appendChild(el);
  }
  el.innerHTML = `<div style="width:min(100%,440px);padding:30px 24px;border:1px solid #394452;border-radius:18px;background:#171e28;box-shadow:0 18px 60px #0008"><div style="font-size:48px;margin-bottom:14px">🔒</div><div style="font-size:12px;letter-spacing:2px;color:#e2b65c;font-weight:700;margin-bottom:12px">LAVA JATO DO MARQUINHOS</div><h1 style="font-size:22px;line-height:1.25;margin:0 0 14px">${esc(titulo)}</h1><p style="font-size:15px;line-height:1.65;color:#d4dbe4;margin:0">${esc(mensagem)}</p><div style="font-size:12px;color:#8793a3;margin-top:24px">O acesso será verificado automaticamente.</div></div>`;
}
function removerTelaControleAcesso() {
  const el = $('#bloqueioAcesso');
  if (el) el.remove();
}
async function verificarAcesso() {
  if (verificandoAcesso) return false;
  verificandoAcesso = true;
  try {
    if (!GH || GH.local) throw new Error('Este painel precisa estar conectado ao GitHub para validar o acesso central. O modo somente local não está disponível com a trava de pagamento.');
    const url = `https://api.github.com/repos/${encodeURIComponent(GH.user)}/${encodeURIComponent(REPO_ACESSO)}/contents/${ARQ_ACESSO}?ref=main&t=${agora()}`;
    const r = await fetch(url, { headers: ghHead(GH), cache: 'no-store' });
    if (r.status === 404) throw new Error(`O GitHub não encontrou acesso.json em ${GH.user}/${REPO_ACESSO}, na branch main. Confirme se o arquivo está na raiz desse repositório e se o token tem acesso a ele.`);
    if (!r.ok) throw new Error('Não foi possível validar o acesso no GitHub. ' + erroGH(r.status));
    const j = await r.json();
    const controle = JSON.parse(b64dec(j.content || '') || '{}');
    if (controle.liberado !== true) {
      acessoLiberado = false;
      telaControleAcesso('ACESSO TEMPORARIAMENTE BLOQUEADO', controle.mensagem || 'O acesso a este painel está temporariamente suspenso por falta de pagamento. Assim que o pagamento for identificado, seu acesso será liberado.');
      return false;
    }
    acessoLiberado = true;
    removerTelaControleAcesso();
    return true;
  } catch (e) {
    acessoLiberado = false;
    telaControleAcesso('NÃO FOI POSSÍVEL VALIDAR O ACESSO', e.message || 'Verifique sua conexão com a internet e tente novamente.');
    return false;
  } finally {
    verificandoAcesso = false;
  }
}
async function verificarEAtualizar() {
  const estavaLiberado = acessoLiberado;
  const ok = await verificarAcesso();
  if (ok && !estavaLiberado && painelAberto) {
    render(); atualizarSelo(); sincronizar();
  } else if (ok && painelAberto) {
    sincronizar();
  }
}

/* Entrada */
function mostrar(id) { ['telaSenha', 'telaGit', 'app'].forEach(t => $('#' + t).classList.toggle('hide', t !== id)); }
function iniciar() {
  const h = hashTxt(typeof SENHA_PAINEL !== 'undefined' ? SENHA_PAINEL : '');
  if (localStorage.getItem(K_SESSAO) !== h && sessionStorage.getItem(K_SESSAO) !== h) { mostrar('telaSenha'); setTimeout(() => $('#inSenha').focus(), 50); return; }
  if (!GH) { mostrar('telaGit'); return; }
  abrirPainel();
}
$('#btEntrar').onclick = () => {
  if ($('#inSenha').value !== SENHA_PAINEL) { $('#erroSenha').textContent = 'Senha incorreta.'; return; }
  const h = hashTxt(SENHA_PAINEL);
  sessionStorage.setItem(K_SESSAO, h);
  if ($('#chkManter').checked) localStorage.setItem(K_SESSAO, h); else localStorage.removeItem(K_SESSAO);
  $('#inSenha').value = ''; $('#erroSenha').textContent = '';
  iniciar();
};
$('#inSenha').addEventListener('keydown', e => { if (e.key === 'Enter') $('#btEntrar').click(); });
$('#btConectar').onclick = async () => {
  const erro = $('#erroGit'); erro.textContent = '';
  if ($('#chkLocal').checked) { GH = { local: true }; localStorage.setItem(K_GH, JSON.stringify(GH)); abrirPainel(); return; }
  const g = { user: $('#inUser').value.trim().replace(/^@/, ''), repo: $('#inRepo').value.trim(), token: $('#inToken').value.trim() };
  if (!g.user || !g.repo || !g.token) { erro.textContent = 'Preencha os três campos.'; return; }
  const bt = $('#btConectar'); bt.disabled = true; bt.textContent = 'Conectando…';
  try {
    const r = await fetch(ghRepo(g), { headers: ghHead(g), cache: 'no-store' });
    if (!r.ok) throw new Error(erroGH(r.status));
    const j = await r.json();
    if (!j.private) throw new Error('Esse repositório está PÚBLICO. Os dados dos clientes precisam ficar num repositório privado.');
    if (j.permissions && !j.permissions.push) throw new Error('O token não tem permissão de escrita (Contents: Read and write).');
    GH = g; localStorage.setItem(K_GH, JSON.stringify(GH)); abrirPainel();
  } catch (e) { erro.textContent = e.message; }
  bt.disabled = false; bt.textContent = 'Conectar e entrar';
};
async function abrirPainel() {
  painelAberto = true;
  acessoLiberado = false;
  mostrar('app');
  telaControleAcesso('VERIFICANDO ACESSO', 'Aguarde enquanto confirmamos a situação do seu acesso.');
  const ok = await verificarAcesso();
  if (!ok) return;
  const o = localStorage.getItem(K_OCULTO) === '1';
  document.body.classList.toggle('oculto', o);
  $('#btOcultar').textContent = o ? '👁️ Mostrar valores' : '🙈 Ocultar valores';
  $('#versao').textContent = 'Versão ' + APP_VERSAO; $('#versaoMenu').textContent = 'Versão ' + APP_VERSAO;
  render(); atualizarSelo(); sincronizar();
}

/* Cálculos */
function totaisAt(a) {
  const pg = a.pagamentos || [];
  const bruto = r2(pg.reduce((s, p) => s + p.valor, 0));
  const taxa = r2(pg.reduce((s, p) => s + p.valor * (p.taxa || 0) / 100, 0));
  return { bruto, taxa, liquido: r2(bruto - taxa) };
}
const ativo = a => a.status === 'pendente' || a.status === 'confirmado';
function resumoPeriodo(de, ate) {
  let liq = 0, prev = 0, n = 0;
  for (const a of atends()) {
    if (a.data < de || a.data > ate) continue;
    if (a.status === 'concluido') { liq += totaisAt(a).liquido; n++; } else if (ativo(a)) prev += a.valor || 0;
  }
  return { liq: r2(liq), prev: r2(prev), n };
}
function emAberto() {
  const h = hoje(), hm = new Date().toTimeString().slice(0, 5);
  return atends().filter(a => ativo(a) && (a.data < h || (a.data === h && (a.hora || '00:00') < hm))).sort((a, b) => (a.data + a.hora).localeCompare(b.data + b.hora));
}
function proximoDiaLembrete() { const h = hoje(); return [...new Set(atends().filter(a => ativo(a) && a.data > h).map(a => a.data))].sort()[0] || null; }
function clientesConhecidos() {
  const m = new Map();
  for (const a of atends().sort((x, y) => (x.atualizadoEm || 0) - (y.atualizadoEm || 0))) if (a.cliente) m.set(a.cliente.trim().toLowerCase(), a);
  return [...m.values()];
}

/* WhatsApp */
function foneZap(t) { let d = String(t || '').replace(/\D/g, '').replace(/^0+/, ''); if (!d) return ''; if (d.length <= 11) d = '55' + d; return d; }
function preencherMsg(mod, a) {
  const h = hoje();
  const quando = a.data === addDias(h, 1) ? 'amanhã' : a.data === h ? 'hoje' : semana(a.data).toLowerCase();
  const v = { nome: (a.cliente || '').split(' ')[0], nomecompleto: a.cliente || '', data: dBR(a.data), hora: a.hora || '', quando, servico: a.servicoNome || '', veiculo: a.veiculo || 'carro', placa: a.placa || '', valor: brl(a.valor || 0) };
  return String(mod || '').replace(/\{(\w+)\}/g, (m, k) => (k in v ? v[k] : m));
}
function janelaZap(a, tipo) {
  const mod = tipo === 'pronto' ? D.config.msgPronto : D.config.msgLembrete;
  const fone = foneZap(a.telefone);
  const titulo = tipo === 'pronto' ? '🚗 Avisar que está pronto' : '📲 Lembrete para ' + esc((a.cliente || '').split(' ')[0]);
  abrirModal(`
    <h3><span>${titulo}</span><button class="x" data-fechar>✕</button></h3>
    <div class="muted">${esc(a.cliente)} · ${esc(a.telefone || 'sem telefone')}</div>
    <label>Mensagem (pode editar antes de enviar)</label>
    <textarea id="zTxt" rows="8">${esc(preencherMsg(mod, a))}</textarea>
    <div class="row" style="margin-top:10px">
      <button class="btn" id="zCopiar">📋 Copiar</button>
      <button class="btn verde" id="zAbrir" ${fone ? '' : 'disabled'}>📲 Abrir conversa</button>
    </div>
    ${navigator.share ? '<button class="btn full" style="margin-top:8px" id="zShare">📤 Compartilhar</button>' : ''}
    <p class="muted">Se o WhatsApp abrir sem o texto, toque e segure no campo de digitar e escolha <b>Colar</b>.</p>
    <details><summary>Ver o link</summary><div id="zLink" style="word-break:break-all;margin-top:6px"></div></details>`);
  const link = () => 'https://wa.me/' + fone + '?text=' + encodeURIComponent($('#zTxt').value);
  const marcar = () => { const at = D.atendimentos.find(x => x.id === a.id); if (!at) return; if (tipo === 'pronto') at.prontoAvisadoEm = agora(); else at.avisadoEm = agora(); upsert('atendimentos', at); agendarSync(); };
  const copiar = async () => { try { await navigator.clipboard.writeText($('#zTxt').value); return true; } catch (e) { $('#zTxt').select(); try { return document.execCommand('copy'); } catch (_) { return false; } } };
  $('#zLink').textContent = link();
  $('#zTxt').oninput = () => { $('#zLink').textContent = link(); };
  $('#zCopiar').onclick = async () => { if (await copiar()) toast('Mensagem copiada ✅'); marcar(); };
  $('#zAbrir').onclick = async () => { await copiar(); marcar(); window.open(link(), '_blank'); toast('Mensagem copiada. Se vier vazio, é só colar.'); };
  if ($('#zShare')) $('#zShare').onclick = async () => { try { await navigator.share({ text: $('#zTxt').value }); marcar(); } catch (e) { } };
}

/* Janela */
function abrirModal(html) {
  $('#modal').innerHTML = `<div class="fundo"><div class="janela">${html}</div></div>`;
  $('#modal .fundo').addEventListener('click', e => { if (e.target.classList.contains('fundo') || e.target.hasAttribute('data-fechar')) fecharModal(); });
}
function fecharModal() { $('#modal').innerHTML = ''; render(); }

/* Agendamento */
function janelaAtendimento(id, dataPadrao) {
  const s0 = servicos()[0];
  const a = id ? { ...D.atendimentos.find(x => x.id === id) } : { id: uid(), data: dataPadrao || diaSel, hora: '', status: 'pendente', servicoId: s0?.id, valor: s0?.preco || 0 };
  const cl = clientesConhecidos();
  abrirModal(`
    <h3><span>${id ? '✏️ Editar agendamento' : '＋ Novo agendamento'}</span><button class="x" data-fechar>✕</button></h3>
    <div class="row"><div><label>Data</label><input id="fData" type="date" value="${a.data}"></div>
      <div><label>Horário</label><input id="fHora" type="time" value="${esc(a.hora)}"></div></div>
    <label>Cliente</label><input id="fCli" list="lCli" value="${esc(a.cliente)}" autocomplete="off" placeholder="Nome do cliente">
    <datalist id="lCli">${cl.map(c => `<option value="${esc(c.cliente)}">`).join('')}</datalist>
    <label>Telefone (WhatsApp)</label><input id="fTel" type="tel" inputmode="tel" value="${esc(a.telefone)}" placeholder="(43) 99999-9999">
    <div class="row"><div><label>Veículo</label><input id="fVei" value="${esc(a.veiculo)}" placeholder="ex.: Onix prata"></div>
      <div><label>Placa</label><input id="fPla" value="${esc(a.placa)}" placeholder="ABC1D23" style="text-transform:uppercase"></div></div>
    <div class="row"><div><label>Serviço</label><select id="fSer">${servicos().map(s => `<option value="${s.id}" ${s.id === a.servicoId ? 'selected' : ''}>${esc(s.nome)} – ${brl(s.preco)}</option>`).join('')}</select></div>
      <div><label>Valor (R$)</label><input id="fVal" inputmode="decimal" value="${r2(a.valor).toFixed(2).replace('.', ',')}"></div></div>
    <label>Situação</label><select id="fSta">${['pendente', 'confirmado'].concat(id ? ['concluido', 'falta', 'cancelado'] : []).map(s => `<option value="${s}" ${s === a.status ? 'selected' : ''}>${STATUS[s]}</option>`).join('')}</select>
    <label>Observações</label><input id="fObs" value="${esc(a.obs)}" placeholder="ex.: aspirar porta-malas">
    <div id="fErro" class="erro"></div>
    <button class="btn ouro full" id="fSalvar">Salvar</button>`);
  $('#fSer').onchange = () => { const s = servicos().find(x => x.id === $('#fSer').value); if (s) $('#fVal').value = s.preco.toFixed(2).replace('.', ','); };
  $('#fCli').onchange = () => {
    const c = cl.find(x => x.cliente.trim().toLowerCase() === $('#fCli').value.trim().toLowerCase());
    if (c) { if (!$('#fTel').value) $('#fTel').value = c.telefone || ''; if (!$('#fVei').value) $('#fVei').value = c.veiculo || ''; if (!$('#fPla').value) $('#fPla').value = c.placa || ''; }
  };
  $('#fSalvar').onclick = () => {
    const cli = $('#fCli').value.trim();
    if (!cli) { $('#fErro').textContent = 'Coloque o nome do cliente.'; return; }
    if (!$('#fData').value) { $('#fErro').textContent = 'Escolha a data.'; return; }
    const s = servicos().find(x => x.id === $('#fSer').value);
    Object.assign(a, { data: $('#fData').value, hora: $('#fHora').value, cliente: cli, telefone: $('#fTel').value.trim(), veiculo: $('#fVei').value.trim(), placa: $('#fPla').value.trim().toUpperCase(), servicoId: s?.id, servicoNome: s?.nome || a.servicoNome, valor: r2(num($('#fVal').value)), status: $('#fSta').value, obs: $('#fObs').value.trim() });
    if (a.status !== 'concluido') delete a.pagamentos;
    if (!a.criadoEm) a.criadoEm = agora();
    upsert('atendimentos', a);
    diaSel = a.data; mesCal = a.data.slice(0, 7);
    $('#modal').innerHTML = ''; salvar(); toast('Agendamento salvo ✅');
  };
}

/* Pagamento */
function janelaPagamento(id) {
  const a = D.atendimentos.find(x => x.id === id); if (!a) return;
  const linhas = (a.pagamentos && a.pagamentos.length) ? a.pagamentos.map(p => ({ forma: p.formaId, valor: p.valor })) : [{ forma: 'pix', valor: a.valor }];
  const opts = sel => formas().map(f => `<option value="${f.id}" ${f.id === sel ? 'selected' : ''}>${esc(f.nome)}${f.taxa ? ' (' + pct(f.taxa) + ')' : ''}</option>`).join('');
  const calc = () => {
    let bruto = 0, taxa = 0;
    linhas.forEach(l => { const f = formas().find(x => x.id === l.forma) || { taxa: 0 }; bruto += l.valor; taxa += l.valor * f.taxa / 100; });
    const falta = r2(a.valor - bruto);
    $('#pgTot').innerHTML = `<div><span>Valor do serviço</span><b>${brl(a.valor)}</b></div><div><span>Recebido</span><span>${brl(bruto)}</span></div>
      <div><span>Taxa da maquininha</span><span class="sai">− ${brl(taxa)}</span></div><div><span>Líquido</span><b class="ent">${brl(bruto - taxa)}</b></div>
      ${Math.abs(falta) >= 0.01 ? `<div><span>${falta > 0 ? 'Falta receber' : 'Recebido a mais'}</span><b class="${falta > 0 ? 'sai' : 'aj'}">${brl(Math.abs(falta))}</b></div>` : ''}`;
  };
  const desenhar = () => {
    $('#pgLinhas').innerHTML = linhas.map((l, i) => `<div class="pg-linha"><select data-i="${i}" class="pgF">${opts(l.forma)}</select>
      <input data-i="${i}" class="pgV" inputmode="decimal" value="${r2(l.valor).toFixed(2).replace('.', ',')}">
      <button class="btn peq verm" data-i="${i}" ${linhas.length < 2 ? 'disabled' : ''}>✕</button></div>`).join('');
    calc();
  };
  abrirModal(`
    <h3><span>💰 Pagamento</span><button class="x" data-fechar>✕</button></h3>
    <div class="muted">${esc(a.cliente)} · ${esc(a.servicoNome)} · ${dBR(a.data)} ${esc(a.hora)}</div>
    <label>Forma de pagamento e valor</label><div id="pgLinhas"></div>
    <button class="btn peq" id="pgMais">＋ Dividir em outra forma</button>
    <div class="totais" id="pgTot"></div>
    <button class="btn verde full" id="pgOk">✅ Finalizar atendimento</button>
    <div class="row" style="margin-top:8px"><button class="btn verm" id="pgFalta">Marcar falta</button>${a.status === 'concluido' ? '<button class="btn" id="pgReabrir">↩️ Reabrir comanda</button>' : ''}</div>`);
  desenhar();
  $('#pgLinhas').addEventListener('change', e => { if (e.target.classList.contains('pgF')) { linhas[+e.target.dataset.i].forma = e.target.value; calc(); } });
  $('#pgLinhas').addEventListener('input', e => { if (e.target.classList.contains('pgV')) { linhas[+e.target.dataset.i].valor = r2(num(e.target.value)); calc(); } });
  $('#pgLinhas').addEventListener('click', e => { if (e.target.tagName === 'BUTTON') { linhas.splice(+e.target.dataset.i, 1); desenhar(); } });
  $('#pgMais').onclick = () => { const tot = linhas.reduce((s, l) => s + l.valor, 0); linhas.push({ forma: 'dinheiro', valor: Math.max(0, r2(a.valor - tot)) }); desenhar(); };
  $('#pgOk').onclick = () => {
    const pg = linhas.filter(l => l.valor > 0).map(l => { const f = formas().find(x => x.id === l.forma); return { formaId: l.forma, forma: f?.nome || l.forma, valor: r2(l.valor), taxa: f?.taxa || 0 }; });
    if (!pg.length) { toast('Coloque o valor recebido.'); return; }
    a.pagamentos = pg; a.status = 'concluido'; a.pagoEm = agora();
    upsert('atendimentos', a); $('#modal').innerHTML = ''; salvar(); toast('Atendimento finalizado ✅');
  };
  $('#pgFalta').onclick = () => { if (!confirm('Marcar que o cliente faltou?')) return; a.status = 'falta'; delete a.pagamentos; upsert('atendimentos', a); $('#modal').innerHTML = ''; salvar(); };
  if ($('#pgReabrir')) $('#pgReabrir').onclick = () => { a.status = 'confirmado'; delete a.pagamentos; upsert('atendimentos', a); $('#modal').innerHTML = ''; salvar(); };
}

/* Render */
function render() {
  renderAdiado = false;
  document.querySelectorAll('#abas button').forEach(b => b.classList.toggle('ativo', b.dataset.aba === aba));
  $('#fab').classList.toggle('hide', aba !== 'agenda');
  $('#abaNome').textContent = { agenda: 'AGENDA', financeiro: 'FINANCEIRO', caixa: 'CAIXA', valores: 'VALORES E TAXAS' }[aba];
  $('#conteudo').innerHTML = aba === 'agenda' ? htmlAgenda() : aba === 'financeiro' ? htmlFinanceiro() : aba === 'caixa' ? htmlCaixa() : htmlValores();
  if (aba === 'valores') ligarValores();
  if (aba === 'caixa') ligarCaixa();
  if (aba === 'financeiro') ligarFinanceiro();
}

function cardAt(a, mostrarData) {
  const t = a.status === 'concluido' ? totaisAt(a) : null;
  const bts = [];
  if (ativo(a)) {
    bts.push(`<button class="btn peq verde" data-act="pagar" data-id="${a.id}">💰 Pagamento</button>`);
    bts.push(`<button class="btn peq" data-act="pronto" data-id="${a.id}">🚗 Avisar pronto${a.prontoAvisadoEm ? ' ✓' : ''}</button>`);
    if (a.status === 'pendente') bts.push(`<button class="btn peq" data-act="confirmar" data-id="${a.id}">👍 Confirmar</button>`);
  } else if (a.status === 'concluido') {
    bts.push(`<button class="btn peq" data-act="pagar" data-id="${a.id}">💰 Ver pagamento</button>`);
    bts.push(`<button class="btn peq" data-act="pronto" data-id="${a.id}">🚗 Avisar pronto${a.prontoAvisadoEm ? ' ✓' : ''}</button>`);
  }
  bts.push(`<button class="btn peq" data-act="editar" data-id="${a.id}">✏️</button>`);
  bts.push(`<button class="btn peq verm" data-act="apagar" data-id="${a.id}">🗑</button>`);
  return `<div class="at s-${a.status}">
    <div class="l1"><span class="hora">${esc(a.hora || '--:--')}</span><span class="nome">${esc(a.cliente)}</span><span class="tag ${a.status}">${STATUS[a.status]}</span></div>
    <div class="l2">${mostrarData ? `📅 ${semana(a.data)} ${dBR(a.data)} · ` : ''}🧽 ${esc(a.servicoNome)} · ${V(a.valor)}${t ? ` · líquido ${V(t.liquido)} (${esc(a.pagamentos.map(p => p.forma).join(' + '))})` : ''}</div>
    <div class="l2">🚘 ${esc(a.veiculo || 'veículo não informado')} ${a.placa ? `<span class="placa">${esc(a.placa)}</span>` : ''}${a.telefone ? ' · 📞 ' + esc(a.telefone) : ''}</div>
    ${a.obs ? `<div class="l2">📝 ${esc(a.obs)}</div>` : ''}
    <div class="bts">${bts.join('')}</div></div>`;
}

function htmlAgenda() {
  const h = hoje(); let out = '';
  const ab = emAberto();
  if (ab.length) out += `<div class="card alerta"><h3>⚠️ <span class="grow">Comandas em aberto – fazer o pagamento</span><span class="tag falta">${ab.length}</span></h3>
    <div class="muted" style="margin-bottom:8px">Atendimentos que já passaram e ainda não foram fechados. Toque em 💰 Pagamento ou marque falta.</div>
    ${ab.map(a => cardAt(a, true)).join('')}</div>`;
  const dl = proximoDiaLembrete();
  if (dl) {
    const lista = atends().filter(a => a.data === dl && ativo(a)).sort((a, b) => (a.hora || '').localeCompare(b.hora || ''));
    const faltam = lista.filter(a => !a.avisadoEm).length;
    out += `<div class="card zap"><h3>📲 <span class="grow">Lembretes no WhatsApp</span>${faltam ? `<span class="tag pendente">faltam ${faltam}</span>` : '<span class="tag concluido">todos avisados</span>'}</h3>
      <div class="muted" style="margin-bottom:8px">${dl === addDias(h, 1) ? 'Amanhã' : 'Próximo dia'} · ${dBR(dl)} (${semana(dl)})</div>
      ${lista.map(a => `<div class="at s-${a.status}"><div class="l1"><span class="hora">${esc(a.hora || '--:--')}</span><span class="nome">${esc(a.cliente)}</span><span class="tag ${a.status}">${STATUS[a.status]}</span></div>
        <div class="l2">🧽 ${esc(a.servicoNome)} · 🚘 ${esc(a.veiculo || '-')}${a.avisadoEm ? ' · ✅ avisado ' + new Date(a.avisadoEm).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : ''}</div>
        <div class="bts">${a.telefone ? `<button class="btn peq verde" data-act="lembrar" data-id="${a.id}">📲 Enviar</button>` : `<button class="btn peq" data-act="editar" data-id="${a.id}">✏️ Pôr telefone</button>`}
        ${a.status === 'pendente' ? `<button class="btn peq" data-act="confirmar" data-id="${a.id}">👍 Cliente confirmou</button>` : ''}</div></div>`).join('')}</div>`;
  }
  const [y, m] = mesCal.split('-').map(Number);
  const prim = new Date(y, m - 1, 1);
  const ini = new Date(prim); ini.setDate(1 - ((prim.getDay() + 6) % 7));
  const porDia = {};
  for (const a of atends()) (porDia[a.data] = porDia[a.data] || []).push(a);
  let cel = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'].map(d => `<div class="dsem">${d}</div>`).join('');
  for (let i = 0; i < 42; i++) {
    const d = new Date(ini); d.setDate(ini.getDate() + i); const s = iso(d);
    if (i % 7 === 0 && i >= 28 && d.getMonth() !== m - 1) break;
    const l = (porDia[s] || []).filter(a => a.status !== 'cancelado');
    let q = '';
    if (l.length) {
      const pend = l.some(ativo) && s < h;
      const ok = l.every(a => a.status === 'concluido' || a.status === 'falta');
      q = `<span class="q ${pend ? 'pend' : ok ? 'ok' : ''}">${pend ? '💰' : ok ? '✓' : ''}${l.length}</span>`;
    }
    cel += `<div class="dia ${d.getMonth() !== m - 1 ? 'fora' : ''} ${s === h ? 'hoje' : ''} ${s === diaSel ? 'sel' : ''}" data-dia="${s}"><span class="n">${d.getDate()}</span>${q}</div>`;
  }
  const iS = inicioSemana(h), rs = resumoPeriodo(iS, addDias(iS, 6));
  const rm = resumoPeriodo(h.slice(0, 7) + '-01', iso(new Date(+h.slice(0, 4), +h.slice(5, 7), 0)));
  out += `<div class="card"><div class="cal-nav"><button class="btn" data-act="mes" data-d="-1">◀</button><button class="btn" data-act="mesHoje">Hoje</button><b>${cap(prim.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }))}</b><button class="btn" data-act="mes" data-d="1">▶</button></div>
    <div class="cal">${cel}</div>
    <div class="legenda">Toque em um dia para ver os atendimentos. Verde ✓ = todos concluídos · Vermelho 💰 = com pendência.</div>
    <div class="resumo">
      <div><div class="t">Esta semana</div><div class="l"><span>Liquidado</span><b class="ent">${V(rs.liq)}</b></div><div class="l"><span>Previsto</span><span>${V(rs.prev)}</span></div><div class="l"><span>Carros lavados</span><span>${rs.n}</span></div></div>
      <div><div class="t">Este mês</div><div class="l"><span>Liquidado</span><b class="ent">${V(rm.liq)}</b></div><div class="l"><span>Previsto</span><span>${V(rm.prev)}</span></div><div class="l"><span>Carros lavados</span><span>${rm.n}</span></div></div>
    </div></div>`;
  const doDia = (porDia[diaSel] || []).sort((a, b) => (a.hora || '').localeCompare(b.hora || ''));
  out += `<div class="card"><h3>🗓️ <span class="grow">${semana(diaSel)}, ${dBRano(diaSel)}</span><button class="btn peq ouro" data-act="novoDia">＋ Agendar</button></h3>
    ${doDia.length ? doDia.map(a => cardAt(a)).join('') : '<div class="vazio">Nenhum agendamento neste dia.</div>'}</div>`;
  return out;
}

function htmlFinanceiro() {
  const lista = atends().filter(a => a.data >= perDe && a.data <= perAte);
  const conc = lista.filter(a => a.status === 'concluido');
  let bruto = 0, taxa = 0; const porServ = {}, porForma = {};
  for (const a of conc) {
    const t = totaisAt(a); bruto += t.bruto; taxa += t.taxa;
    const s = porServ[a.servicoNome] = porServ[a.servicoNome] || { q: 0, v: 0 }; s.q++; s.v += t.bruto;
    for (const p of a.pagamentos) { const f = porForma[p.forma] = porForma[p.forma] || { q: 0, b: 0, t: 0 }; f.q++; f.b += p.valor; f.t += p.valor * p.taxa / 100; }
  }
  const liq = bruto - taxa;
  const prev = lista.filter(ativo).reduce((s, a) => s + (a.valor || 0), 0);
  const faltas = lista.filter(a => a.status === 'falta').length;
  const movs = vivos(D.movimentos).filter(x => x.data >= perDe && x.data <= perAte);
  const saidas = movs.filter(x => x.tipo === 'saida').reduce((s, x) => s + x.valor, 0);
  const entradas = movs.filter(x => x.tipo === 'entrada').reduce((s, x) => s + x.valor, 0);
  const resultado = liq + entradas - saidas;
  const bt = (k, t) => `<button data-per="${k}" class="${periodo === k ? 'ativo' : ''}">${t}</button>`;
  const vazio = n => `<tr><td colspan="${n}" class="vazio">Nada no período.</td></tr>`;
  return `<div class="card"><h3>📊 Financeiro</h3>
    <div class="seg">${bt('hoje', 'Hoje')}${bt('semana', 'Esta semana')}${bt('mes', 'Este mês')}${bt('mesAnt', 'Mês anterior')}${bt('pers', 'Escolher datas')}</div>
    <div class="row ${periodo === 'pers' ? '' : 'hide'}"><div><label>De</label><input type="date" id="perDe" value="${perDe}"></div><div><label>Até</label><input type="date" id="perAte" value="${perAte}"></div></div>
    <div class="muted" style="margin:6px 0 10px">Período: ${dBRano(perDe)} a ${dBRano(perAte)}</div>
    <div class="kpis">
      <div class="kpi"><small>Faturamento bruto</small><b>${V(bruto)}</b></div>
      <div class="kpi neg"><small>Taxas da maquininha</small><b>${V(taxa)}</b></div>
      <div class="kpi dest"><small>Líquido recebido</small><b>${V(liq)}</b></div>
      <div class="kpi"><small>Previsto (agendado)</small><b>${V(prev)}</b></div>
      <div class="kpi"><small>Carros lavados</small><b>${conc.length}</b></div>
      <div class="kpi"><small>Ticket médio</small><b>${V(conc.length ? bruto / conc.length : 0)}</b></div>
      <div class="kpi"><small>Faltas</small><b>${faltas}</b></div>
      <div class="kpi neg"><small>Despesas (saídas do caixa)</small><b>${V(saidas)}</b></div>
      <div class="kpi ${resultado >= 0 ? 'pos' : 'neg'}"><small>Resultado do período</small><b>${V(resultado)}</b></div>
    </div>
    <div class="muted" style="margin-top:8px">Resultado = líquido dos atendimentos + outras entradas do caixa (${V(entradas)}) − despesas.</div></div>
  <div class="card"><h3>🧽 Por serviço</h3><div class="tab-scroll"><table><tr><th>Serviço</th><th class="n">Qtd</th><th class="n">Bruto</th></tr>
    ${Object.entries(porServ).map(([k, v]) => `<tr><td>${esc(k)}</td><td class="n">${v.q}</td><td class="n">${V(v.v)}</td></tr>`).join('') || vazio(3)}</table></div></div>
  <div class="card"><h3>💳 Por forma de pagamento</h3><div class="tab-scroll"><table><tr><th>Forma</th><th class="n">Qtd</th><th class="n">Bruto</th><th class="n">Taxa</th><th class="n">Líquido</th></tr>
    ${Object.entries(porForma).map(([k, v]) => `<tr><td>${esc(k)}</td><td class="n">${v.q}</td><td class="n">${V(v.b)}</td><td class="n sai">${V(v.t)}</td><td class="n ent">${V(v.b - v.t)}</td></tr>`).join('') || vazio(5)}</table></div></div>
  <div class="card"><h3>📋 Atendimentos concluídos</h3><div class="tab-scroll"><table><tr><th>Data</th><th>Cliente</th><th>Serviço</th><th class="n">Líquido</th></tr>
    ${conc.sort((a, b) => (b.data + b.hora).localeCompare(a.data + a.hora)).map(a => `<tr><td>${dBR(a.data)}</td><td>${esc(a.cliente)}${a.placa ? ` <span class="placa">${esc(a.placa)}</span>` : ''}</td><td>${esc(a.servicoNome)}</td><td class="n">${V(totaisAt(a).liquido)}</td></tr>`).join('') || vazio(4)}</table></div></div>`;
}
function ligarFinanceiro() {
  document.querySelectorAll('[data-per]').forEach(b => b.onclick = () => {
    periodo = b.dataset.per; const h = hoje();
    if (periodo === 'hoje') { perDe = perAte = h; }
    if (periodo === 'semana') { perDe = inicioSemana(h); perAte = addDias(perDe, 6); }
    if (periodo === 'mes') { perDe = h.slice(0, 7) + '-01'; perAte = iso(new Date(+h.slice(0, 4), +h.slice(5, 7), 0)); }
    if (periodo === 'mesAnt') { const d = new Date(+h.slice(0, 4), +h.slice(5, 7) - 2, 1); perDe = iso(d); perAte = iso(new Date(d.getFullYear(), d.getMonth() + 1, 0)); }
    render();
  });
  const de = $('#perDe'), ate = $('#perAte');
  if (de) de.onchange = () => { perDe = de.value || perDe; render(); };
  if (ate) ate.onchange = () => { perAte = ate.value || perAte; render(); };
}

/* Caixa */
function movimentosCaixa() {
  const l = [];
  for (const a of atends()) if (a.status === 'concluido') l.push({ id: 'at-' + a.id, auto: true, data: a.data, tipo: 'entrada', descricao: `🚗 ${a.servicoNome} – ${a.cliente}`, valor: totaisAt(a).liquido, cat: (a.pagamentos || []).map(p => p.forma).join(' + ') });
  for (const x of vivos(D.movimentos)) l.push(x);
  return l.sort((a, b) => (b.data || '').localeCompare(a.data || '') || (b.atualizadoEm || 0) - (a.atualizadoEm || 0));
}
const efeito = x => x.tipo === 'saida' ? -x.valor : x.valor;
function htmlCaixa() {
  const todos = movimentosCaixa();
  const saldo = todos.reduce((s, x) => s + efeito(x), 0);
  const doMes = todos.filter(x => (x.data || '').slice(0, 7) === mesCaixa);
  const ent = doMes.filter(x => x.tipo === 'entrada').reduce((s, x) => s + x.valor, 0);
  const sai = doMes.filter(x => x.tipo === 'saida').reduce((s, x) => s + x.valor, 0);
  return `<div class="card"><h3>💵 <span class="grow">Saldo do caixa</span><button class="btn peq" data-act="ajustarSaldo">✏️ Ajustar saldo</button></h3>
    <div class="saldo">${V(saldo)}</div>
    <div class="muted">O líquido de cada lavagem finalizada entra sozinho. Use "Ajustar saldo" para acertar com o dinheiro real.</div></div>
  <div class="card"><h3>➕ Lançar entrada ou saída</h3>
    <div class="seg" id="cxTipo"><button data-t="entrada" class="ativo">⬆️ Entrada</button><button data-t="saida">⬇️ Saída</button></div>
    <div class="row"><div><label>Data</label><input type="date" id="cxData" value="${hoje()}"></div><div><label>Valor (R$)</label><input id="cxValor" inputmode="decimal" placeholder="0,00"></div></div>
    <label>Descrição</label><input id="cxDesc" placeholder="ex.: compra de shampoo automotivo">
    <label>Categoria</label><select id="cxCat">${['Produtos de limpeza', 'Água e luz', 'Aluguel', 'Funcionários', 'Manutenção de equipamento', 'Retirada do dono', 'Venda avulsa', 'Outros'].map(c => `<option>${c}</option>`).join('')}</select>
    <button class="btn ouro full" style="margin-top:12px" id="cxSalvar">Lançar</button></div>
  <div class="card"><div class="cal-nav"><button class="btn" data-act="mesCx" data-d="-1">◀</button><b>${cap(pDate(mesCaixa + '-01').toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }))}</b><button class="btn" data-act="mesCx" data-d="1">▶</button></div>
    <div class="kpis"><div class="kpi pos"><small>Entradas no mês</small><b>${V(ent)}</b></div><div class="kpi neg"><small>Saídas no mês</small><b>${V(sai)}</b></div><div class="kpi dest"><small>Saldo do mês</small><b>${V(ent - sai)}</b></div></div>
    <div class="tab-scroll" style="margin-top:10px"><table><tr><th>Data</th><th>Descrição</th><th class="n">Valor</th><th></th></tr>
    ${doMes.map(x => `<tr><td>${dBR(x.data)}</td><td>${esc(x.descricao)}<div class="muted">${esc(x.cat || '')}${x.tipo === 'ajuste' ? 'Ajuste de saldo' : ''}</div></td>
      <td class="n ${x.tipo === 'entrada' ? 'ent' : x.tipo === 'saida' ? 'sai' : 'aj'}">${x.tipo === 'saida' ? '− ' : x.tipo === 'ajuste' && x.valor < 0 ? '' : '+ '}${V(x.valor)}</td>
      <td class="n">${x.auto ? '' : `<button class="btn peq verm" data-act="apagarMov" data-id="${x.id}">🗑</button>`}</td></tr>`).join('') || '<tr><td colspan="4" class="vazio">Nenhum lançamento neste mês.</td></tr>'}</table></div></div>`;
}
function ligarCaixa() {
  let tipo = 'entrada';
  document.querySelectorAll('#cxTipo button').forEach(b => b.onclick = () => { tipo = b.dataset.t; document.querySelectorAll('#cxTipo button').forEach(x => x.classList.toggle('ativo', x === b)); });
  $('#cxSalvar').onclick = () => {
    const v = r2(num($('#cxValor').value));
    if (v <= 0) { toast('Coloque o valor.'); return; }
    upsert('movimentos', { id: uid(), data: $('#cxData').value || hoje(), tipo, valor: v, descricao: $('#cxDesc').value.trim() || $('#cxCat').value, cat: $('#cxCat').value });
    salvar(); toast(tipo === 'entrada' ? 'Entrada lançada ✅' : 'Saída lançada ✅');
  };
}

/* Valores e taxas */
const exemplo = () => atends().find(a => ativo(a) && a.data > hoje()) || { cliente: 'João Silva', data: addDias(hoje(), 1), hora: '09:00', servicoNome: 'Lavagem com cera', veiculo: 'Onix prata', placa: 'ABC1D23', valor: 50 };
function htmlValores() {
  const c = D.config, ex = exemplo();
  return `<div class="card"><h3>🧽 Serviços e preços</h3>
    <table>${servicos().map(s => `<tr><td><input class="svNome" data-id="${s.id}" value="${esc(s.nome)}"></td><td class="n"><input class="preco-in svPreco" data-id="${s.id}" inputmode="decimal" value="${s.preco.toFixed(2).replace('.', ',')}"></td><td class="n"><button class="btn peq verm" data-act="apagarServ" data-id="${s.id}">🗑</button></td></tr>`).join('')}</table>
    <div class="row" style="margin-top:10px"><input id="nvServ" placeholder="Novo serviço (ex.: Higienização interna)"><input id="nvServPreco" class="preco-in" style="flex:0 0 110px" inputmode="decimal" placeholder="R$"><button class="btn ouro" style="flex:0" id="btNvServ">＋</button></div>
    <div class="muted" style="margin-top:6px">Mudar o preço vale para os próximos agendamentos. Os já marcados mantêm o valor deles.</div></div>
  <div class="card"><h3>💳 Taxas da maquininha <span class="muted">(opcional)</span></h3>
    <div class="muted" style="margin-bottom:8px">Deixe em branco enquanto não usar maquininha de cartão. Se um dia usar, é só digitar a taxa de cada forma (salva sozinho).</div>
    <table>${formas().map(f => `<tr><td><input class="fmNome" data-id="${f.id}" value="${esc(f.nome)}"></td><td class="n"><input class="taxa-in fmTaxa" data-id="${f.id}" inputmode="decimal" placeholder="—" value="${f.taxa ? String(f.taxa).replace('.', ',') : ''}"> %</td><td class="n"><button class="btn peq verm" data-act="apagarForma" data-id="${f.id}">🗑</button></td></tr>`).join('')}</table>
    <div class="row" style="margin-top:10px"><input id="nvForma" placeholder="Nova forma (ex.: Elo Crédito 1x)"><input id="nvFormaTaxa" class="taxa-in" style="flex:0 0 84px" inputmode="decimal" placeholder="%"><button class="btn ouro" style="flex:0" id="btNvForma">＋</button></div>
    <details><summary>Preencher com a tabela da InfinitePay</summary>
      <div class="row" style="margin-top:8px"><select id="selFaixa">${Object.entries(FAIXAS).map(([k, f]) => `<option value="${k}" ${k === c.faixa ? 'selected' : ''}>${f.nome}</option>`).join('')}</select><button class="btn ouro" style="flex:0" id="btFaixa">Aplicar</button></div>
      <div style="margin-top:6px">Visa e Mastercard, recebendo em 1 dia útil.</div>
      <button class="btn peq verm" style="margin-top:8px" id="btZerar">Limpar todas as taxas</button>
    </details>
    <div class="muted" style="margin-top:6px">Mudar uma taxa não altera os atendimentos já finalizados.</div></div>
  <div class="card"><h3>📲 Mensagem de lembrete (WhatsApp)</h3>
    <textarea id="txLembrete">${esc(c.msgLembrete)}</textarea>
    <div class="muted">Campos: {nome} {data} {hora} {quando} {servico} {veiculo} {placa} {valor}</div>
    <div class="msg-prev" id="pvLembrete">${esc(preencherMsg(c.msgLembrete, ex))}</div>
    <button class="btn peq" data-act="msgPadrao" data-k="msgLembrete">↩️ Voltar ao texto padrão</button></div>
  <div class="card"><h3>🚗 Mensagem "carro pronto"</h3>
    <textarea id="txPronto">${esc(c.msgPronto)}</textarea>
    <div class="msg-prev" id="pvPronto">${esc(preencherMsg(c.msgPronto, ex))}</div>
    <button class="btn peq" data-act="msgPadrao" data-k="msgPronto">↩️ Voltar ao texto padrão</button></div>
  <div class="card"><h3>⚙️ Este aparelho</h3>
    <div class="muted">${GH && !GH.local ? `Sincronizando com <b>${esc(GH.user)}/${esc(GH.repo)}</b> (arquivo ${ARQ_DADOS}).` : 'Usando só neste aparelho, sem sincronizar.'}${window.__ultimoErro ? '<br>Último erro: ' + esc(window.__ultimoErro) : ''}</div>
    <div class="row" style="margin-top:10px"><button class="btn" data-act="backup">💾 Baixar cópia dos dados</button><button class="btn verm" data-act="desconectar">Desconectar do GitHub</button></div></div>`;
}
function ligarValores() {
  const ex = exemplo();
  document.querySelectorAll('.svNome,.svPreco').forEach(i => i.onchange = () => {
    const s = D.servicos.find(x => x.id === i.dataset.id); if (!s) return;
    if (i.classList.contains('svNome')) s.nome = i.value.trim() || s.nome; else s.preco = r2(num(i.value));
    upsert('servicos', s); agendarSync(1200); toast('Serviço salvo ✅');
  });
  $('#btNvServ').onclick = () => { const n = $('#nvServ').value.trim(); if (!n) return; upsert('servicos', { id: 's' + uid(), nome: n, preco: r2(num($('#nvServPreco').value)), ordem: servicos().length }); salvar(); };
  document.querySelectorAll('.fmNome,.fmTaxa').forEach(i => i.onchange = () => {
    const f = D.formas.find(x => x.id === i.dataset.id); if (!f) return;
    if (i.classList.contains('fmNome')) f.nome = i.value.trim() || f.nome; else f.taxa = r2(num(i.value));
    upsert('formas', f); agendarSync(1200); toast('Taxa salva ✅');
  });
  $('#btNvForma').onclick = () => { const n = $('#nvForma').value.trim(); if (!n) return; upsert('formas', { id: 'f' + uid(), nome: n, taxa: r2(num($('#nvFormaTaxa').value)), ordem: formas().length + 1 }); salvar(); };
  $('#btFaixa').onclick = () => {
    const k = $('#selFaixa').value, F = FAIXAS[k];
    if (!confirm('Aplicar as taxas da faixa "' + F.nome + '"?')) return;
    const set = (id, t) => { const f = D.formas.find(x => x.id === id); if (f) { f.taxa = t; f.excluido = false; upsert('formas', f); } };
    set('debito', F.deb); F.cred.forEach((t, i) => set('c' + (i + 1), t));
    D.config.faixa = k; D.config.atualizadoEm = agora(); salvar(); toast('Tabela aplicada ✅');
  };
  $('#btZerar').onclick = () => {
    if (!confirm('Deixar todas as taxas em branco?')) return;
    for (const f of D.formas) { f.taxa = 0; upsert('formas', f); }
    D.config.faixa = ''; D.config.atualizadoEm = agora(); salvar(); toast('Taxas limpas ✅');
  };
  const msg = (id, k, pv) => { const t = $(id); t.oninput = () => { $(pv).textContent = preencherMsg(t.value, ex); }; t.onchange = () => { D.config[k] = t.value; D.config.atualizadoEm = agora(); agendarSync(1200); toast('Mensagem salva ✅'); }; };
  msg('#txLembrete', 'msgLembrete', '#pvLembrete'); msg('#txPronto', 'msgPronto', '#pvPronto');
}

/* Menu lateral */
function fecharMenu() { document.body.classList.remove('menu-aberto'); }
document.addEventListener('keydown', e => { if (e.key === 'Escape') fecharMenu(); });
let toqueX = null;
document.addEventListener('touchstart', e => { toqueX = document.body.classList.contains('menu-aberto') ? e.touches[0].clientX : null; }, { passive: true });
document.addEventListener('touchend', e => { if (toqueX !== null && toqueX - e.changedTouches[0].clientX > 60) fecharMenu(); toqueX = null; }, { passive: true });

/* Cliques */
document.addEventListener('click', e => {
  const ab = e.target.closest('#abas button');
  if (ab) { aba = ab.dataset.aba; fecharMenu(); render(); window.scrollTo(0, 0); return; }
  const dia = e.target.closest('[data-dia]');
  if (dia) { diaSel = dia.dataset.dia; mesCal = diaSel.slice(0, 7); render(); return; }
  const b = e.target.closest('[data-act]'); if (!b) return;
  const id = b.dataset.id, act = b.dataset.act;
  const at = id ? D.atendimentos.find(x => x.id === id) : null;
  switch (act) {
    case 'novo': janelaAtendimento(null, diaSel < hoje() ? hoje() : diaSel); break;
    case 'novoDia': janelaAtendimento(null, diaSel); break;
    case 'editar': janelaAtendimento(id); break;
    case 'pagar': janelaPagamento(id); break;
    case 'lembrar': janelaZap(at, 'lembrete'); break;
    case 'pronto': if (!at.telefone) { toast('Coloque o telefone do cliente primeiro (✏️).'); break; } janelaZap(at, 'pronto'); break;
    case 'confirmar': at.status = 'confirmado'; upsert('atendimentos', at); salvar(); toast('Confirmado 👍'); break;
    case 'apagar': if (confirm('Apagar o agendamento de ' + at.cliente + '?')) { excluir('atendimentos', id); salvar(); } break;
    case 'mes': { const [y, m] = mesCal.split('-').map(Number); mesCal = iso(new Date(y, m - 1 + (+b.dataset.d), 1)).slice(0, 7); render(); break; }
    case 'mesHoje': mesCal = hoje().slice(0, 7); diaSel = hoje(); render(); break;
    case 'mesCx': { const [y, m] = mesCaixa.split('-').map(Number); mesCaixa = iso(new Date(y, m - 1 + (+b.dataset.d), 1)).slice(0, 7); render(); break; }
    case 'ajustarSaldo': {
      const atual = r2(movimentosCaixa().reduce((s, x) => s + efeito(x), 0));
      const r = prompt('Quanto tem no caixa agora? (saldo atual: ' + brl(atual) + ')', atual.toFixed(2).replace('.', ','));
      if (r === null) break;
      const dif = r2(num(r) - atual);
      if (!dif) { toast('O saldo já está certo.'); break; }
      upsert('movimentos', { id: uid(), data: hoje(), tipo: 'ajuste', valor: dif, descricao: 'Ajuste de saldo (' + brl(atual) + ' → ' + brl(num(r)) + ')' });
      salvar(); toast('Saldo ajustado ✅'); break;
    }
    case 'apagarMov': if (confirm('Apagar este lançamento?')) { excluir('movimentos', id); salvar(); } break;
    case 'apagarServ': if (servicos().length < 2) { toast('Deixe pelo menos um serviço.'); break; } if (confirm('Apagar este serviço?')) { excluir('servicos', id); salvar(); } break;
    case 'apagarForma': if (confirm('Apagar esta forma de pagamento?')) { excluir('formas', id); salvar(); } break;
    case 'msgPadrao': D.config[b.dataset.k] = b.dataset.k === 'msgPronto' ? MSG_PRONTO : MSG_LEMBRETE; D.config.atualizadoEm = agora(); salvar(); break;
    case 'atualizar': fecharMenu(); sincronizar().then(() => toast('Atualizado 🔄')); break;
    case 'ocultar': { const o = document.body.classList.toggle('oculto'); localStorage.setItem(K_OCULTO, o ? '1' : '0'); b.textContent = o ? '👁️ Mostrar valores' : '🙈 Ocultar valores'; break; }
    case 'sair': fecharMenu(); painelAberto = false; acessoLiberado = false; removerTelaControleAcesso(); localStorage.removeItem(K_SESSAO); sessionStorage.removeItem(K_SESSAO); mostrar('telaSenha'); break;
    case 'backup': { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(D, null, 1)], { type: 'application/json' })); a.download = 'lava-jato-backup-' + hoje() + '.json'; a.click(); break; }
    case 'desconectar': if (confirm('Desconectar este aparelho do GitHub? Os dados continuam no GitHub.')) { painelAberto = false; acessoLiberado = false; removerTelaControleAcesso(); localStorage.removeItem(K_GH); GH = null; mostrar('telaGit'); } break;
  }
});

document.addEventListener('visibilitychange', () => { if (!document.hidden && painelAberto) verificarEAtualizar(); });
setInterval(() => { if (!document.hidden && painelAberto) verificarEAtualizar(); }, 60000);
document.addEventListener('focusout', () => setTimeout(() => { if (renderAdiado && acessoLiberado) renderSeguro(); }, 300));
window.addEventListener('online', () => { if (painelAberto) verificarEAtualizar(); });
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => { });
iniciar();
