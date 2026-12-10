(function () {
  const $ = (id) => document.getElementById(id);
  const NS = 'http://www.w3.org/2000/svg';
  const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const CARTOES = [
    { id: 'ipca_12m', rotulo: 'Inflação em 12 meses', mensal: true },
    { id: 'selic', rotulo: 'Selic (meta)', mensal: false },
    { id: 'dolar', rotulo: 'Dólar (PTAX)', mensal: false },
    { id: 'desemprego', rotulo: 'Desemprego', mensal: true }
  ];
  const SETORES = {
    Total: 'Todos os setores', G: 'Comércio', C: 'Indústria de transformação', F: 'Construção', I: 'Alojamento e alimentação',
    J: 'Informação e comunicação', M: 'Serviços profissionais e técnicos', N: 'Serviços administrativos', P: 'Educação',
    Q: 'Saúde e serviços sociais', H: 'Transporte e armazenagem', K: 'Finanças e seguros', L: 'Atividades imobiliárias',
    R: 'Artes, cultura e esporte', S: 'Outros serviços', A: 'Agropecuária', B: 'Indústrias extrativas',
    D: 'Eletricidade e gás', E: 'Água, esgoto e resíduos'
  };

  let selecionado = 'ipca_12m';
  let meses = 12;

  const num = (v, casas = 2) => Number(v).toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas });
  const fmt = (v, unidade) => (unidade === 'R$' ? 'R$ ' + num(v, v < 100 ? 2 : 2) : num(v) + (unidade === '%' ? '%' : '% a.a.'));
  const data = (iso, mensal) => {
    const [a, m, d] = iso.split('-').map(Number);
    return mensal ? `${MESES[m - 1]}/${a}` : `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${a}`;
  };
  const el = (tag, attrs = {}, texto) => {
    const n = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    if (texto !== undefined) n.textContent = texto;
    return n;
  };

  async function consultar(ferramenta, params) {
    const q = new URLSearchParams({ ferramenta, ...params });
    const r = await fetch('/api/consulta?' + q);
    const corpo = await r.json().catch(() => ({ ok: false, erro: 'Resposta inválida do servidor.' }));
    if (!corpo.ok) throw new Error(corpo.erro || 'Não foi possível consultar.');
    return corpo;
  }

  function escala(min, max, divisoes = 4) {
    if (min === max) { min -= 1; max += 1; }
    const bruto = (max - min) / divisoes;
    const mag = Math.pow(10, Math.floor(Math.log10(bruto)));
    const passo = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((p) => p >= bruto);
    return { de: Math.floor(min / passo) * passo, ate: Math.ceil(max / passo) * passo, passo };
  }

  const dica = $('dica');
  function mostrarDica(ev, html) {
    dica.innerHTML = html;
    dica.hidden = false;
    dica.style.left = Math.min(ev.pageX + 14, window.scrollX + window.innerWidth - dica.offsetWidth - 8) + 'px';
    dica.style.top = ev.pageY + 14 + 'px';
  }
  window.addEventListener('scroll', () => { dica.hidden = true; }, { passive: true });

  function graficoLinha(alvo, serie, unidade, mensal) {
    alvo.innerHTML = '';
    const L = 720, A = 280, m = { t: 14, r: 16, b: 30, l: 70 };
    const w = L - m.l - m.r, h = A - m.t - m.b;
    const svg = el('svg', { viewBox: `0 0 ${L} ${A}`, role: 'img', 'aria-label': 'Evolução do indicador' });
    const valores = serie.map((p) => p.valor);
    const e = escala(Math.min(...valores), Math.max(...valores));
    const t0 = Date.parse(serie[0].data), t1 = Date.parse(serie[serie.length - 1].data);
    const x = (iso) => m.l + (t1 === t0 ? w / 2 : ((Date.parse(iso) - t0) / (t1 - t0)) * w);
    const y = (v) => m.t + h - ((v - e.de) / (e.ate - e.de)) * h;
    const casas = e.passo >= 1 ? 0 : Number.isInteger(Math.round(e.passo * 1000) / 100) ? 1 : 2;
    for (let i = 0; e.de + i * e.passo <= e.ate + e.passo / 1000; i++) {
      const v = e.de + i * e.passo;
      svg.append(el('line', { class: 'grade', x1: m.l, x2: L - m.r, y1: y(v), y2: y(v) }));
      svg.append(el('text', { class: 'eixo', x: m.l - 8, y: y(v) + 4, 'text-anchor': 'end' }, (unidade === 'R$' ? 'R$ ' : '') + num(v, unidade === 'R$' ? Math.max(casas, 2) : casas) + (unidade === 'R$' ? '' : '%')));
    }
    const marcas = 6;
    for (let i = 0; i < marcas; i++) {
      const p = serie[Math.round((i * (serie.length - 1)) / (marcas - 1))];
      svg.append(el('text', { class: 'eixo', x: x(p.data), y: A - 8, 'text-anchor': i === 0 ? 'start' : i === marcas - 1 ? 'end' : 'middle' }, data(p.data, true)));
    }
    svg.append(el('path', { d: serie.map((p, i) => `${i ? 'L' : 'M'}${x(p.data).toFixed(1)},${y(p.valor).toFixed(1)}`).join(' '), fill: 'none', stroke: 'var(--serie-1)', 'stroke-width': 2, 'stroke-linejoin': 'round' }));
    const ultimo = serie[serie.length - 1];
    svg.append(el('circle', { cx: x(ultimo.data), cy: y(ultimo.valor), r: 4, fill: 'var(--serie-1)', stroke: 'var(--superficie)', 'stroke-width': 2 }));
    const mira = el('line', { class: 'mira', y1: m.t, y2: m.t + h, visibility: 'hidden' });
    const ponto = el('circle', { r: 4, fill: 'var(--serie-1)', stroke: 'var(--superficie)', 'stroke-width': 2, visibility: 'hidden' });
    svg.append(mira, ponto);
    const area = el('rect', { class: 'alvo', x: m.l, y: m.t, width: w, height: h });
    area.addEventListener('mousemove', (ev) => {
      const caixa = svg.getBoundingClientRect();
      const px = ((ev.clientX - caixa.left) / caixa.width) * L;
      let melhor = serie[0];
      for (const p of serie) if (Math.abs(x(p.data) - px) < Math.abs(x(melhor.data) - px)) melhor = p;
      mira.setAttribute('x1', x(melhor.data)); mira.setAttribute('x2', x(melhor.data)); mira.setAttribute('visibility', 'visible');
      ponto.setAttribute('cx', x(melhor.data)); ponto.setAttribute('cy', y(melhor.valor)); ponto.setAttribute('visibility', 'visible');
      mostrarDica(ev, `<strong>${fmt(melhor.valor, unidade)}</strong><br>${data(melhor.data, mensal)}`);
    });
    area.addEventListener('mouseleave', () => { dica.hidden = true; mira.setAttribute('visibility', 'hidden'); ponto.setAttribute('visibility', 'hidden'); });
    svg.append(area);
    alvo.append(svg);
  }

  async function carregarCartoes() {
    $('cartoes').innerHTML = CARTOES.map((c) => `<button type="button" role="tab" class="indicador carregando" data-id="${c.id}" aria-selected="${c.id === selecionado}"><span class="rotulo">${c.rotulo}</span><strong>...</strong><span class="data">buscando</span></button>`).join('');
    $('cartoes').querySelectorAll('.indicador').forEach((b) => b.addEventListener('click', () => {
      selecionado = b.dataset.id;
      $('cartoes').querySelectorAll('.indicador').forEach((o) => o.setAttribute('aria-selected', String(o === b)));
      carregarLinha();
    }));
    await Promise.all(CARTOES.map(async (c) => {
      const b = $('cartoes').querySelector(`[data-id="${c.id}"]`);
      try {
        const { dados } = await consultar('indicador_economico', { indicador: c.id, meses: 12 });
        b.querySelector('strong').textContent = fmt(dados.ultimo.valor, dados.unidade);
        b.querySelector('.data').textContent = data(dados.ultimo.data, c.mensal);
      } catch (e) {
        b.querySelector('strong').textContent = 'indisponível';
        b.querySelector('.data').textContent = e.message;
      }
      b.classList.remove('carregando');
    }));
  }

  async function carregarLinha() {
    const c = CARTOES.find((x) => x.id === selecionado);
    $('tituloLinha').textContent = c.rotulo;
    $('textoLinha').textContent = 'Buscando no Banco Central...';
    try {
      const { dados, texto } = await consultar('indicador_economico', { indicador: selecionado, meses });
      $('tituloLinha').textContent = dados.nome;
      graficoLinha($('graficoLinha'), dados.serie, dados.unidade, c.mensal);
      $('textoLinha').textContent = texto;
    } catch (e) {
      $('graficoLinha').innerHTML = '';
      $('textoLinha').textContent = e.message;
    }
  }

  function graficoSobrevivencia(alvo, d) {
    alvo.innerHTML = '';
    const L = 720, A = 280, m = { t: 22, r: 16, b: 30, l: 50 };
    const w = L - m.l - m.r, h = A - m.t - m.b;
    const svg = el('svg', { viewBox: `0 0 ${L} ${A}`, role: 'img', 'aria-label': 'Percentual de empresas ainda abertas por anos de vida' });
    const anos = 10, col = w / anos;
    const x = (t) => m.l + col * (t - 0.5);
    const y = (v) => m.t + h - (v / 100) * h;
    for (let v = 0; v <= 100; v += 25) {
      svg.append(el('line', { class: v ? 'grade' : 'base', x1: m.l, x2: L - m.r, y1: y(v), y2: y(v) }));
      svg.append(el('text', { class: 'eixo', x: m.l - 8, y: y(v) + 4, 'text-anchor': 'end' }, v + '%'));
    }
    const larg = Math.min(44, col * 0.6);
    for (const p of d.sobrevivencia) {
      if (p.percentual === null) continue;
      const yt = y(p.percentual), alt = m.t + h - yt, r = Math.min(4, alt), x0 = x(p.anos) - larg / 2;
      const barra = el('path', { d: `M${x0},${m.t + h} V${yt + r} Q${x0},${yt} ${x0 + r},${yt} H${x0 + larg - r} Q${x0 + larg},${yt} ${x0 + larg},${yt + r} V${m.t + h} Z`, fill: 'var(--serie-1)' });
      barra.addEventListener('mousemove', (ev) => mostrarDica(ev, `<strong>${num(p.percentual, 1)}%</strong> ainda abertas após ${p.anos} ano${p.anos > 1 ? 's' : ''}<br>dado do IBGE`));
      barra.addEventListener('mouseleave', () => { dica.hidden = true; });
      svg.append(barra);
      svg.append(el('text', { class: 'rotulo-valor', x: x(p.anos), y: yt - 6, 'text-anchor': 'middle' }, num(p.percentual, 0) + '%'));
    }
    const mw = d.modelo_weibull;
    if (mw) {
      const prever = (t) => 100 * Math.exp(-Math.pow(t / mw.lambda, mw.k));
      const pts = [];
      for (let t = 1; t <= anos; t += 0.1) pts.push(`${pts.length ? 'L' : 'M'}${x(t).toFixed(1)},${y(prever(t)).toFixed(1)}`);
      svg.append(el('path', { d: pts.join(' '), fill: 'none', stroke: 'var(--serie-2)', 'stroke-width': 2, 'stroke-dasharray': '6 4' }));
      for (let t = 6; t <= anos; t++) {
        const alvoPonto = el('circle', { cx: x(t), cy: y(prever(t)), r: 10, fill: 'transparent' });
        alvoPonto.addEventListener('mousemove', (ev) => mostrarDica(ev, `<strong>${num(prever(t), 1)}%</strong> após ${t} anos<br>projeção do modelo`));
        alvoPonto.addEventListener('mouseleave', () => { dica.hidden = true; });
        svg.append(alvoPonto);
      }
      svg.append(el('text', { class: 'rotulo-valor', x: x(anos), y: y(prever(anos)) - 10, 'text-anchor': 'middle' }, num(prever(anos), 0) + '%'));
    }
    for (let t = 1; t <= anos; t++) svg.append(el('text', { class: 'eixo', x: x(t), y: A - 8, 'text-anchor': 'middle' }, `${t} ano${t > 1 ? 's' : ''}`));
    alvo.append(svg);
  }

  async function carregarSobrevivencia() {
    $('textoSobrevivencia').textContent = 'Buscando no IBGE...';
    $('legendaSobrevivencia').innerHTML = '<span><i style="background:var(--serie-1)"></i>Dado do IBGE</span><span><i class="linha"></i>Projeção (modelo de Weibull)</span>';
    try {
      const { dados, texto } = await consultar('sobrevivencia_empresas', { setor: $('setor').value, porte: $('porte').value });
      graficoSobrevivencia($('graficoSobrevivencia'), dados);
      $('textoSobrevivencia').textContent = texto;
    } catch (e) {
      $('graficoSobrevivencia').innerHTML = '';
      $('textoSobrevivencia').textContent = e.message;
    }
  }

  $('formCorrecao').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const f = new FormData(ev.target);
    const saida = $('resultadoCorrecao');
    saida.innerHTML = '<p>Calculando...</p>';
    try {
      const { dados, texto } = await consultar('inflacao_acumulada', { indice: f.get('indice'), de: f.get('de'), valor: f.get('valor') });
      saida.innerHTML = `<span class="grande">R$ ${num(dados.valor_corrigido)}</span><p></p>`;
      saida.querySelector('p').textContent = texto;
    } catch (e) {
      saida.innerHTML = '<p class="erro"></p>';
      saida.querySelector('p').textContent = e.message;
    }
  });

  $('formPopulacao').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const f = new FormData(ev.target);
    const saida = $('resultadoPopulacao');
    saida.innerHTML = '<p>Buscando...</p>';
    try {
      const params = { municipio: f.get('municipio') };
      if (f.get('uf')) params.uf = f.get('uf');
      const { dados } = await consultar('populacao_municipio', params);
      saida.innerHTML = `<span class="grande">${Number(dados.populacao).toLocaleString('pt-BR')} habitantes</span><p></p>`;
      saida.querySelector('p').textContent = `${dados.local}, estimativa de ${dados.ano}. Fonte: ${dados.fonte}.`;
    } catch (e) {
      saida.innerHTML = '<p class="erro"></p>';
      saida.querySelector('p').textContent = e.message;
    }
  });

  document.querySelectorAll('.periodos button').forEach((b) => b.addEventListener('click', () => {
    meses = Number(b.dataset.meses);
    document.querySelectorAll('.periodos button').forEach((o) => o.classList.toggle('ativo', o === b));
    carregarLinha();
  }));

  for (const [k, v] of Object.entries(SETORES)) $('setor').add(new Option(v, k));
  $('setor').value = 'G';
  $('setor').addEventListener('change', carregarSobrevivencia);
  $('porte').addEventListener('change', carregarSobrevivencia);

  $('enderecoMcp').textContent = location.origin + '/api/mcp';
  $('copiarPrompt').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText($('promptMuse').textContent);
      $('copiado').textContent = 'Copiado.';
    } catch {
      $('copiado').textContent = 'Selecione o texto e copie.';
    }
    setTimeout(() => { $('copiado').textContent = ''; }, 3000);
  });

  carregarCartoes();
  carregarLinha();
  carregarSobrevivencia();
  $('formCorrecao').requestSubmit();
  $('formPopulacao').requestSubmit();
})();
