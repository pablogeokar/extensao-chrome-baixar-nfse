(async () => {
  const out = document.querySelector('#resultado');
  const assert = (ok, msg) => {
    if (!ok) throw new Error(msg);
    out.textContent += '\nOK ' + msg;
  };
  try {
    const p = KontabbPortal;
    const key = '2910800' + '2' + '2' + '12345678000190' + '0000000000008' + '26110000000000';
    const key2 = key.slice(0, -1) + '2';
    const tr = (k, comp = '11/2026', s = 'emitida') =>
      '<tr><td>02/12/2026</td><td>' +
      comp +
      '</td><td>Empresa</td><td>Feira de Santana/BA</td><td>1.250,99</td><td><img alt="NFS-e ' +
      s +
      '"></td><td><a href="javascript:void(0);" data-content="&lt;a href=&quot;/EmissorNacional/Notas/Visualizar/Index/' +
      k +
      '&quot;&gt;Visualizar&lt;/a&gt;"></a></td></tr>';
    const list = (rows, next) =>
      '<input id="datainicio" value="01/12/2026"><input id="datafim" value="15/12/2026"><table><tr><th>Emissão</th><th>Competência</th><th>Emitida para</th><th>Município Emissor</th><th>Preço Serviço (R$)</th><th>Situação</th></tr>' +
      rows +
      '</table>Total de 4 registros' +
      (next ? '<a href="?pg=2">2</a>' : '');
    const group = (title, fields) =>
      '<h4>' +
      title +
      '</h4>' +
      Object.entries(fields)
        .map(([k, v]) => '<div><label>' + k + '</label><span>' + v + '</span></div>')
        .join('');
    const html =
      group('Informações da NFS-e', {
        'Chave de acesso': key,
        'Município Emissor': 'Feira de Santana/BA',
        Número: '8',
        Situação: '100 - NFS-e gerada',
        Emitente: '1 - Prestador',
        'Ambiente Gerador': '2 - Sefin Nacional',
        'Versão da Aplicação': 'EmissorWeb_1.6.0.0',
        'Data de geração': '02/12/2026 às 08:45:01-03:00',
        'Versão do Leiaute': '1.01',
      }) +
      group('Informações da DPS', {
        Número: '42',
        Série: '900',
        'Data de emissão': '02/12/2026 às 08:45:00-03:00',
        Versão: '1.01',
      }) +
      group('Prestador/Fornecedor', {
        'Razão Social': 'Empresa &amp; Teste',
        CNPJ: '12.345.678/0001-90',
        'Situação Perante o Simples Nacional': 'Microempresa ou Empresa de Pequeno Porte (ME/EPP)',
        'Regime Especial de Tributação': 'Nenhum',
        'Endereço do Estabelecimento/Domicílio':
          'Rua Teste , 10 , Bairro Centro , CEP 44000000 , Feira de Santana/BA',
      }) +
      group('Tomador/Adquirente', { CPF: '000.000.000-00', 'Nome/Razão Social': 'Fictício' }) +
      group('Serviço Prestado', {
        Município: 'Feira de Santana/BA',
        'Código de Tributação Nacional': '010101 - Análise',
        'Descrição do serviço': 'Desenvolvimento &amp; suporte &lt;teste&gt;',
      }) +
      group('ISSQN', {
        'Número da NFS-e': '8',
        'Tributação do ISSQN': '1 - Operação Tributável',
        'Município de Incidência': 'Feira de Santana/BA',
        'Valor do Serviço': '<span>R$</span> 1.250,99',
        Retenção: '1 - Não Retido',
      }) +
      group('IBS/CBS', {
        'Código de Situação Tributária': '000 - Integral',
        'Código de Classificação Tributária': '000001 - Integral',
        'Valor CBS Total': '11,26',
      }) +
      group('Valores totais da NFS-e', { 'Valor Líquido': '1.250,99' });
    const responses = [
      list(tr(key) + tr(key.slice(0, -1) + '3', '12/2026'), true),
      html,
      list(tr(key) + tr(key2, '11/2026', 'cancelada'), false),
      html.replace(key, key2),
    ];
    const reqs = [];
    globalThis.fetch = async (url) => {
      reqs.push(url.href);
      return new Response(responses.shift());
    };
    const opts = { from: '2026-12-01', to: '2026-12-15', month: '2026-11', assumeDay: true };
    const signal = new AbortController().signal;
    const { blob, report } = await KontabbBusca.run(opts, signal, () => {}, p.read, 0);
    if (report.interrupcao || report.erros) out.textContent += JSON.stringify(report);
    assert(
      report.gerados === 2 && !report.interrupcao && !report.erros,
      'duas páginas e duas notas',
    );
    assert(
      report.fora === 1 && report.repetidas === 1 && report.revisar === 1,
      'competência, duplicata e cancelamento',
    );
    assert(
      reqs.length === 4 && !reqs.some((u) => /download/i.test(u)),
      'somente listagem e visualização',
    );
    assert(
      p.ranges('2026-11-01', '2026-12-15')[1][0] === '2026-12-01',
      'intervalos sem sobreposição',
    );
    const parse = (body) => new DOMParser().parseFromString(body, 'text/html');
    const portalForm = parse('<form id="formFiltros" method="post" action="/EmissorNacional/Notas/Emitidas/FiltrarNotas"><input id="datainicio" name="datainicio"><input id="datafim" name="datafim"></form>');
    const first = p.search(portalForm,['2026-11-01','2026-11-30'],1);
    assert(first.url.href === 'https://www.nfse.gov.br/EmissorNacional/Notas/Emitidas?pg=1&datainicio=01%2F11%2F2026&datafim=30%2F11%2F2026' && !first.options, 'rota de listagem do formulário FiltrarNotas');
    assert(reqs[2].includes('pg=2&datainicio=01%2F12%2F2026&datafim=15%2F12%2F2026'), 'datas na segunda página');
    const current = p.search({URL:first.url.href+'&busca=123&col=data_desc'},null,2);
    assert(current.url.searchParams.get('pg')==='2' && current.url.searchParams.get('busca')==='123' && current.url.searchParams.get('datafim')==='30/11/2026','filtro atual preservado');
    const row = p.listing(parse(list(tr(key))), 1).rows[0];
    const xml = KontabbNota.build(parse(html), row, true).xml;
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    const val = (tag) => doc.getElementsByTagName(tag)[0]?.textContent;
    assert(
      !doc.querySelector('parsererror') &&
        val('xDescServ') === 'Desenvolvimento & suporte <teste>' &&
        val('vServ') === '1250.99' &&
        val('vCBS') === '11.26',
      'XML, escapes e valores',
    );
    assert(
      val('cMun') === '2910800' &&
        val('dCompet') === '2026-11-01' &&
        val('dhEmi') === '2026-12-02T08:45:00-03:00',
      'IBGE, datas e fuso',
    );
    assert(
      !KontabbNota.build(parse(html), row, false).xml.includes('<dCompet>'),
      'não inventa o dia',
    );
    assert(
      KontabbNota.build(parse(html.replaceAll('1.01', '1.02')), row, true).xml.includes(
        'versao="1.02"',
      ),
      'leiaute 1.02',
    );
    let failures = 0;
    for (const attempt of [
      () => p.check(parse('<input type=password>')),
      () => KontabbNota.build(parse(html), { ...row, key: key2 }),
      () => KontabbNota.build(parse(html), { ...row, price: '99,00' }),
      () => p.listing(parse(list(tr(key))), 1, ['2026-11-01', '2026-11-30']),
    ]) {
      try {
        attempt();
      } catch {
        failures++;
      }
    }
    assert(failures === 4, 'sessão, chave, valor e filtro divergentes');
    const zip = Array.from(new Uint8Array(await blob.arrayBuffer()));
    assert(zip[0] === 80 && zip[1] === 75 && zip.at(-12) === 3, 'ZIP com três arquivos');
    responses.push(list(tr(key), true), html, list(tr(key), true));
    const partial = await KontabbBusca.run(opts, signal, () => {}, p.read, 0);
    assert(
      partial.report.gerados === 1 &&
        partial.report.interrupcao.includes('repetiu') &&
        partial.name.includes('parcial'),
      'preserva ZIP parcial ao repetir página',
    );
    const stopped = new AbortController();
    stopped.abort();
    const interrupted = await KontabbBusca.run(opts, stopped.signal, () => {}, p.read, 0);
    assert(
      interrupted.report.interrupcao.includes('usuário') && !interrupted.report.gerados,
      'interrupção pelo usuário',
    );
    let shadow;
    const attach = Element.prototype.attachShadow;
    Element.prototype.attachShadow = function (options) {
      shadow = attach.call(this, options);
      return shadow;
    };
    const panel = document.createElement('script');
    panel.src = 'painel.js';
    await new Promise((resolve, reject) => {
      panel.onload = resolve;
      panel.onerror = reject;
      document.body.append(panel);
    });
    Element.prototype.attachShadow = attach;
    const find = (q) => shadow.querySelector(q);
    find('#month').value = opts.month;
    find('#month').max = '2030-01';
    find('#from').max = find('#to').max = '2030-01-01';
    find('#from').value = opts.from;
    find('#to').value = opts.to;
    const one = list(tr(key), false).replace('4 registros', '1 registro');
    responses.push(one, html);
    const saved = new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(Error(find('#log').textContent)), 5000);
      find('#save').onclick = (e) => {
        e.preventDefault();
        clearTimeout(timer);
        resolve(e.target.download);
      };
    });
    find('#start').click();
    assert(
      (await saved) === 'KONTABB-NFSe-2026-11-conferencia.zip',
      'painel e solicitação de download',
    );
    find('#close').click();
    globalThis.abrirBuscaKontabb();
    assert(shadow.host.style.display === 'block', 'restaura painel');
    shadow.host.remove();
    out.textContent += '\nSUCESSO';
  } catch (e) {
    out.textContent += '\nFALHOU ' + e.stack;
  }
})();
