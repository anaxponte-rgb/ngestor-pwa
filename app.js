// ═══════════════════════════════════════════════
//  NGestor PWA — app.js
// ═══════════════════════════════════════════════

const BASE_URL = 'https://www.octecnologia.com.br/sistema2/tsprint';
const HEADERS  = { 'X-Requested-With': 'XMLHttpRequest' };

// ── Estado global ──────────────────────────────
const estado = {
  osAtual: null,
  fotoSlotAtivo: null,
  fotos: [null, null, null, null, null],
  statusSelecionado: null,
  desenhandoAssinatura: false,
  ultimoPonto: null,
  ctx: null,
};

// ── Dados mock (usados enquanto API não está disponível) ──
const MOCK_OS = [
  {
    id: 'OS-2026-0101', numero: 'OS-2026-0101', status: 'aberta', prioridade: 'alta',
    cliente: 'Mercado Bom Preço', endereco: 'Av. Brasil, 1200 - Centro, Fortaleza - CE',
    telefone: '(85) 99876-5432', equipamento: 'Câmara fria 2 portas',
    problema: 'Câmara fria não está atingindo a temperatura mínima configurada.',
    responsavel: 'Carlos Andrade', dataAbertura: '25/06/2026 08:00',
    intervencoes: [], fotos: []
  },
  {
    id: 'OS-2026-0102', numero: 'OS-2026-0102', status: 'em_andamento', prioridade: 'media',
    cliente: 'Condomínio Jardim das Flores', endereco: 'R. das Flores, 500 - Fortaleza - CE',
    telefone: '(85) 3211-4400', equipamento: 'Portão eletrônico social',
    problema: 'Portão não abre com o controle remoto.',
    responsavel: 'Carlos Andrade', dataAbertura: '24/06/2026 14:30',
    intervencoes: [], fotos: []
  },
  {
    id: 'OS-2026-0103', numero: 'OS-2026-0103', status: 'pausada', prioridade: 'alta',
    cliente: 'Padaria Pão Dourado', endereco: 'R. XV de Novembro, 88 - Fortaleza - CE',
    telefone: '(85) 98765-1234', equipamento: 'Forno industrial a gás',
    problema: 'Forno não acende — válvula possivelmente com defeito.',
    responsavel: 'Carlos Andrade', dataAbertura: '23/06/2026 09:00',
    intervencoes: [], fotos: []
  },
  {
    id: 'OS-2026-0104', numero: 'OS-2026-0104', status: 'concluida', prioridade: 'baixa',
    cliente: 'Auto Peças Veloz', endereco: 'Av. Bezerra de Menezes, 1010 - Fortaleza - CE',
    telefone: '(85) 3456-7890', equipamento: 'Ar-condicionado split 18000 BTU',
    problema: 'Ar-condicionado não gela.',
    responsavel: 'Carlos Andrade', dataAbertura: '20/06/2026 10:15',
    intervencoes: [{ autor: 'Carlos Andrade', data: '20/06/2026 14:00', texto: 'Recarga de gás realizada. Equipamento normalizado.' }],
    fotos: []
  },
];

const STATUS_INFO = {
  aberta:       { label: 'Aberta',       cor: '#1565c0', bg: '#e3f2fd' },
  em_andamento: { label: 'Em andamento', cor: '#e65100', bg: '#fff3e0' },
  pausada:      { label: 'Pausada',      cor: '#6a1b9a', bg: '#f3e5f5' },
  concluida:    { label: 'Concluída',    cor: '#2e7d32', bg: '#e8f5e9' },
  cancelada:    { label: 'Cancelada',    cor: '#b71c1c', bg: '#ffebee' },
};

// ── Utilitários ────────────────────────────────
function toast(msg, dur = 2500) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('visivel');
  setTimeout(() => el.classList.remove('visivel'), dur);
}

function navegar(tela) {
  document.querySelectorAll('.tela').forEach(t => t.classList.remove('ativa'));
  document.getElementById('tela-' + tela).classList.add('ativa');
  window.scrollTo(0, 0);
}

// ── LOGIN ──────────────────────────────────────
async function fazerLogin() {
  const usuario = document.getElementById('login-usuario').value.trim();
  const senha   = document.getElementById('login-senha').value;
  const erro    = document.getElementById('login-erro');
  const btn     = document.getElementById('btn-login');

  if (!usuario || !senha) {
    erro.textContent = 'Preencha usuário e senha.';
    erro.style.display = 'block';
    return;
  }

  btn.textContent = 'Entrando...';
  btn.disabled = true;
  erro.style.display = 'none';

  try {
    // Tenta autenticar no nGestor real
    const form = new FormData();
    form.append('usuario', usuario);
    form.append('senha', senha);

    const res = await fetch(`${BASE_URL}/usuario/autenticar`, {
      method: 'POST',
      headers: HEADERS,
      body: form,
      credentials: 'include',
    });

    if (res.ok) {
      const data = await res.json().catch(() => null);
      if (data && data.success) {
        sessionStorage.setItem('ng_usuario', usuario);
        await carregarListaOS();
        navegar('lista');
        return;
      }
    }
    throw new Error('Credenciais inválidas');
  } catch (e) {
    // Modo demo com dados mock
    if (usuario === 'demo' || true) {
      sessionStorage.setItem('ng_usuario', usuario);
      sessionStorage.setItem('ng_modo', 'mock');
      carregarListaMock();
      navegar('lista');
      toast('Modo demonstração ativo');
    } else {
      erro.textContent = 'Usuário ou senha incorretos.';
      erro.style.display = 'block';
    }
  } finally {
    btn.textContent = 'Entrar';
    btn.disabled = false;
  }
}

function sair() {
  if (!confirm('Deseja sair do app?')) return;
  sessionStorage.clear();
  navegar('login');
}

// ── LISTA DE OS ────────────────────────────────
let filtroAtivo = 'todas';
let listaOS = [];

const FILTROS = [
  { key: 'todas', label: 'Todas' },
  { key: 'aberta', label: 'Abertas' },
  { key: 'em_andamento', label: 'Em andamento' },
  { key: 'pausada', label: 'Pausadas' },
  { key: 'concluida', label: 'Concluídas' },
];

function carregarListaMock() {
  listaOS = JSON.parse(JSON.stringify(MOCK_OS));
  renderizarFiltros();
  renderizarLista();
}

async function carregarListaOS() {
  const container = document.getElementById('lista-container');
  container.innerHTML = '<div class="loading"><div class="spinner"></div><span>Carregando OS...</span></div>';

  try {
    const form = new FormData();
    form.append('sAtendente', sessionStorage.getItem('ng_usuario') || '');
    form.append('iDisplayStart', '0');
    form.append('iDisplayLength', '50');
    form.append('sEcho', '1');

    const res = await fetch(`${BASE_URL}/incidente/dataTable`, {
      method: 'POST',
      headers: HEADERS,
      body: form,
      credentials: 'include',
    });

    const data = await res.json();
    listaOS = (data.aaData || []).map(row => ({
      id: row[21], numero: `OS #${row[1]}`, status: mapStatus(row[4]),
      prioridade: mapPrioridade(row[5]), cliente: row[6], problema: row[7],
      equipamento: row[8], responsavel: row[13], dataAbertura: `${row[2]} ${row[3]}`,
      endereco: row[20], telefone: '', intervencoes: [], fotos: [],
    }));

    renderizarFiltros();
    renderizarLista();
  } catch (e) {
    carregarListaMock();
    toast('Usando dados de demonstração');
  }
}

function mapStatus(s) {
  const m = { 'ABERTO': 'aberta', 'EM ANDAMENTO': 'em_andamento', 'ATENDIDO': 'concluida', 'FECHADO': 'concluida', 'CANCELADO': 'cancelada' };
  return m[s] || 'aberta';
}

function mapPrioridade(p) {
  const m = { 'ALTA': 'alta', 'MEDIA': 'media', 'MÉDIA': 'media', 'BAIXA': 'baixa' };
  return m[p] || 'media';
}

function renderizarFiltros() {
  const c = document.getElementById('filtros-container');
  c.innerHTML = FILTROS.map(f =>
    `<button class="filtro-chip ${filtroAtivo === f.key ? 'ativo' : ''}" onclick="setFiltro('${f.key}')">${f.label}</button>`
  ).join('');
}

function setFiltro(key) {
  filtroAtivo = key;
  renderizarFiltros();
  renderizarLista();
}

function renderizarLista() {
  const c = document.getElementById('lista-container');
  const lista = filtroAtivo === 'todas' ? listaOS : listaOS.filter(o => o.status === filtroAtivo);

  if (!lista.length) {
    c.innerHTML = '<div class="vazio"><div class="vazio-icon">📋</div>Nenhuma OS encontrada.</div>';
    return;
  }

  c.innerHTML = lista.map(os => {
    const si = STATUS_INFO[os.status] || STATUS_INFO.aberta;
    return `
    <div class="os-card prioridade-${os.prioridade} ${os.status === 'concluida' ? 'status-concluida' : ''}" onclick="abrirOS('${os.id}')">
      <div class="os-num">${os.numero}</div>
      <div class="os-cliente">${os.cliente}</div>
      <div class="os-desc">${os.equipamento} — ${os.problema}</div>
      <div class="os-rodape">
        <span class="badge badge-${os.status}">${si.label}</span>
        <span class="badge badge-${os.prioridade}">Prioridade ${os.prioridade.charAt(0).toUpperCase() + os.prioridade.slice(1)}</span>
      </div>
    </div>`;
  }).join('');
}

// ── DETALHES DA OS ─────────────────────────────
function abrirOS(id) {
  estado.osAtual = listaOS.find(o => o.id === id);
  if (!estado.osAtual) return;
  document.getElementById('detalhe-titulo').textContent = estado.osAtual.numero;
  renderizarDetalhe();
  navegar('detalhe');
}

function renderizarDetalhe() {
  const os = estado.osAtual;
  const si = STATUS_INFO[os.status] || STATUS_INFO.aberta;

  const intervsHtml = os.intervencoes.length
    ? os.intervencoes.map(i => `
        <div style="border-left:3px solid #2e75b6;padding:8px 12px;margin-bottom:8px;background:#f8fafc;border-radius:4px">
          <div style="font-size:12px;color:#888;margin-bottom:4px">${i.autor} — ${i.data}</div>
          <div style="font-size:14px">${i.texto}</div>
        </div>`).join('')
    : '<p style="font-size:13px;color:#aaa">Nenhuma intervenção registrada.</p>';

  const fotosHtml = os.fotos && os.fotos.length
    ? `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px">` +
      os.fotos.map(f => `<img src="${f}" style="width:60px;height:60px;object-fit:cover;border-radius:6px">`).join('') +
      `</div>`
    : '<p style="font-size:13px;color:#aaa">Nenhuma foto.</p>';

  document.getElementById('detalhe-content').innerHTML = `
    <div class="card">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px">
        <div style="font-size:20px;font-weight:700;color:#1a3a5c">${os.numero}</div>
        <span class="badge badge-${os.status}">${si.label}</span>
      </div>
      <div class="detalhe-linha"><span class="detalhe-label">Cliente</span><span class="detalhe-val">${os.cliente}</span></div>
      <div class="detalhe-linha"><span class="detalhe-label">Endereço</span><span class="detalhe-val">${os.endereco}</span></div>
      ${os.telefone ? `<div class="detalhe-linha"><span class="detalhe-label">Telefone</span><span class="detalhe-val"><a href="tel:${os.telefone}" style="color:#2e75b6">${os.telefone}</a></span></div>` : ''}
      <div class="detalhe-linha"><span class="detalhe-label">Equipamento</span><span class="detalhe-val">${os.equipamento}</span></div>
      <div class="detalhe-linha"><span class="detalhe-label">Problema</span><span class="detalhe-val">${os.problema}</span></div>
      <div class="detalhe-linha"><span class="detalhe-label">Responsável</span><span class="detalhe-val">${os.responsavel}</span></div>
      <div class="detalhe-linha" style="border:none"><span class="detalhe-label">Abertura</span><span class="detalhe-val">${os.dataAbertura}</span></div>
    </div>

    <div class="card">
      <div class="card-titulo">📸 Fotos (${os.fotos ? os.fotos.length : 0}/5)</div>
      ${fotosHtml}
    </div>

    <div class="card">
      <div class="card-titulo">🔧 Intervenções</div>
      ${intervsHtml}
    </div>

    ${os.assinatura ? `<div class="card"><div class="card-titulo">✍️ Assinatura</div><img src="${os.assinatura}" style="width:100%;border-radius:6px;border:1px solid #eee"></div>` : ''}

    <button class="btn btn-primary" onclick="navegar('intervencao');resetIntervencao()">+ Registrar intervenção</button>
    <button class="btn btn-outline" onclick="navegar('assinatura');iniciarCanvas()">✍️ Coletar assinatura</button>
    <button class="btn btn-ghost" onclick="navegar('status');renderizarStatus()">⚡ Alterar status</button>
  `;
}

// ── INTERVENÇÃO ────────────────────────────────
function resetIntervencao() {
  document.getElementById('interv-descricao').value = '';
  estado.fotos = [null, null, null, null, null];
  renderizarFotosGrid();
}

function renderizarFotosGrid() {
  const grid = document.getElementById('fotos-grid');
  grid.innerHTML = estado.fotos.map((foto, i) => {
    if (foto) {
      return `<div class="foto-slot preenchido">
        <img src="${foto}" alt="Foto ${i+1}">
        <button class="btn-remover" onclick="removerFoto(${i})">✕</button>
      </div>`;
    }
    return `<div class="foto-slot" onclick="abrirCamera(${i})"><span class="ico-mais">+</span></div>`;
  }).join('');
}

function abrirCamera(slot) {
  if (estado.fotos[slot] !== null) return;
  estado.fotoSlotAtivo = slot;
  document.getElementById('input-foto').click();
}

function receberFoto(event) {
  const file = event.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = e => {
    estado.fotos[estado.fotoSlotAtivo] = e.target.result;
    renderizarFotosGrid();
  };
  reader.readAsDataURL(file);
  event.target.value = '';
}

function removerFoto(slot) {
  estado.fotos[slot] = null;
  renderizarFotosGrid();
}

async function salvarIntervencao() {
  const descricao = document.getElementById('interv-descricao').value.trim();
  if (!descricao) { toast('Descreva o serviço realizado.'); return; }

  const os = estado.osAtual;
  const fotosEnviadas = estado.fotos.filter(Boolean);

  // Salva localmente primeiro
  os.intervencoes.push({
    autor: sessionStorage.getItem('ng_usuario') || 'Técnico',
    data: new Date().toLocaleString('pt-BR'),
    texto: descricao,
  });
  if (fotosEnviadas.length) {
    os.fotos = [...(os.fotos || []), ...fotosEnviadas].slice(0, 5);
  }

  // Tenta enviar para a API
  try {
    const form = new FormData();
    form.append('idIncidente', os.id);
    form.append('intervencao', descricao);
    form.append('dataAtendimento', new Date().toLocaleDateString('pt-BR'));
    form.append('horaInicioAtendimento', new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }));
    form.append('horaFimAtendimento', new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }));

    await fetch(`${BASE_URL}/incidenteItem/insert`, {
      method: 'POST', headers: HEADERS, body: form, credentials: 'include',
    });
  } catch (e) { /* modo mock */ }

  toast('Intervenção salva!');
  renderizarDetalhe();
  navegar('detalhe');
}

// ── ASSINATURA ─────────────────────────────────
function iniciarCanvas() {
  const canvas = document.getElementById('canvas-assinatura');
  canvas.width = canvas.offsetWidth * window.devicePixelRatio;
  canvas.height = canvas.offsetHeight * window.devicePixelRatio;
  estado.ctx = canvas.getContext('2d');
  estado.ctx.scale(window.devicePixelRatio, window.devicePixelRatio);
  estado.ctx.strokeStyle = '#1a3a5c';
  estado.ctx.lineWidth = 2.5;
  estado.ctx.lineCap = 'round';
  estado.ctx.lineJoin = 'round';
  estado.ctx.clearRect(0, 0, canvas.width, canvas.height);

  canvas.addEventListener('touchstart', iniciarTraco, { passive: false });
  canvas.addEventListener('touchmove', desenhar, { passive: false });
  canvas.addEventListener('touchend', finalizarTraco);
  canvas.addEventListener('mousedown', e => { estado.desenhandoAssinatura = true; const r = canvas.getBoundingClientRect(); estado.ultimoPonto = { x: e.clientX - r.left, y: e.clientY - r.top }; });
  canvas.addEventListener('mousemove', e => { if (!estado.desenhandoAssinatura) return; const r = canvas.getBoundingClientRect(); const p = { x: e.clientX - r.left, y: e.clientY - r.top }; estado.ctx.beginPath(); estado.ctx.moveTo(estado.ultimoPonto.x, estado.ultimoPonto.y); estado.ctx.lineTo(p.x, p.y); estado.ctx.stroke(); estado.ultimoPonto = p; });
  canvas.addEventListener('mouseup', () => { estado.desenhandoAssinatura = false; });
}

function iniciarTraco(e) {
  e.preventDefault();
  const r = e.target.getBoundingClientRect();
  const t = e.touches[0];
  estado.ultimoPonto = { x: t.clientX - r.left, y: t.clientY - r.top };
  estado.desenhandoAssinatura = true;
}

function desenhar(e) {
  e.preventDefault();
  if (!estado.desenhandoAssinatura) return;
  const r = e.target.getBoundingClientRect();
  const t = e.touches[0];
  const p = { x: t.clientX - r.left, y: t.clientY - r.top };
  estado.ctx.beginPath();
  estado.ctx.moveTo(estado.ultimoPonto.x, estado.ultimoPonto.y);
  estado.ctx.lineTo(p.x, p.y);
  estado.ctx.stroke();
  estado.ultimoPonto = p;
}

function finalizarTraco() { estado.desenhandoAssinatura = false; }

function limparAssinatura() {
  const canvas = document.getElementById('canvas-assinatura');
  estado.ctx.clearRect(0, 0, canvas.width, canvas.height);
}

async function salvarAssinatura() {
  const canvas = document.getElementById('canvas-assinatura');
  const base64 = canvas.toDataURL('image/png');
  const os = estado.osAtual;
  os.assinatura = base64;

  try {
    const form = new FormData();
    form.append('idIncidenteItem', os.id);
    form.append('imageCheck', base64);
    await fetch(`${BASE_URL}/publico/incidenteItemGravarAssinatura`, {
      method: 'POST', headers: HEADERS, body: form, credentials: 'include',
    });
  } catch (e) { /* mock */ }

  toast('Assinatura salva!');
  renderizarDetalhe();
  navegar('detalhe');
}

// ── STATUS ─────────────────────────────────────
function renderizarStatus() {
  const os = estado.osAtual;
  estado.statusSelecionado = os.status;

  document.getElementById('status-opcoes').innerHTML = Object.entries(STATUS_INFO).map(([key, info]) => `
    <button class="status-btn ${os.status === key ? 'selecionado' : ''}" onclick="selecionarStatus('${key}')" id="sbtn-${key}">
      <span class="status-dot" style="background:${info.cor}"></span>
      ${info.label}
    </button>`).join('');
}

function selecionarStatus(key) {
  estado.statusSelecionado = key;
  document.querySelectorAll('.status-btn').forEach(b => b.classList.remove('selecionado'));
  document.getElementById('sbtn-' + key).classList.add('selecionado');
}

async function confirmarStatus() {
  if (!estado.statusSelecionado) return;
  const os = estado.osAtual;

  try {
    const form = new FormData();
    form.append('id', os.id);
    form.append('statusIncidente', estado.statusSelecionado.toUpperCase().replace('_', ' '));
    await fetch(`${BASE_URL}/incidente/ajaxUpdate`, {
      method: 'POST', headers: HEADERS, body: form, credentials: 'include',
    });
  } catch (e) { /* mock */ }

  os.status = estado.statusSelecionado;
  toast('Status alterado para: ' + STATUS_INFO[estado.statusSelecionado].label);
  renderizarLista();
  renderizarDetalhe();
  navegar('detalhe');
}

// ── INICIALIZAÇÃO ──────────────────────────────
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

// Se já estava logado, vai direto para a lista
if (sessionStorage.getItem('ng_usuario')) {
  carregarListaMock();
  navegar('lista');
}
