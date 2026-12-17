var KontabbBusca = (() => {
  const p = KontabbPortal;
  async function run(
    { month, from, to, assumeDay, current },
    signal,
    progress,
    read = p.read,
    pause = 550,
  ) {
    const expected = p.account(document);
    const ranges = current ? [null] : p.ranges(from, to);
    const report = {
      competencia: month,
      origem:
        'Cópias reconstruídas sem assinatura. Não substituem XML autorizado. Conferir com o portal.',
      intervalos: [],
      linhas: 0,
      fora: 0,
      repetidas: 0,
      gerados: 0,
      erros: 0,
      revisar: 0,
      notas: [],
      interrupcao: '',
    };
    const files = Object.create(null),
      keys = new Set(),
      enc = new TextEncoder();
    async function load(req) {
      signal.throwIfAborted();
      if (pause) await new Promise((resolve) => setTimeout(resolve, pause));
      signal.throwIfAborted();
      return read(req, signal, expected);
    }
    try {
      for (const range of ranges) {
        const period = { emissao: range || p.dates(document), paginas: 0, linhas: 0, total: null };
        report.intervalos.push(period);
        const seen = new Set();
        for (let page = 1; ; page++) {
          signal.throwIfAborted();
          progress(
            report,
            'Consultando página ' +
              page +
              ' · período ' +
              report.intervalos.length +
              ' de ' +
              ranges.length,
          );
          const doc = await load(p.search(document, range, page));
          p.check(doc, expected);
          if (current && p.dates(document).some((d, i) => d && d !== p.dates(doc)[i]))
            throw new Error('O filtro da sessão mudou. Reaplique as datas no portal.');
          const { rows, total, next } = p.listing(doc, page, range);
          if (period.total !== null && total !== null && total !== period.total)
            throw new Error('A quantidade mudou durante a busca. Confira o filtro.');
          period.total ??= total;
          const fingerprint = rows.map((r) => r.key).join(',');
          if (rows.some((r) => r.key) && seen.has(fingerprint))
            throw new Error('O portal repetiu uma página. Confira a paginação.');
          seen.add(fingerprint);
          period.paginas++;
          for (const row of rows) {
            signal.throwIfAborted();
            period.linhas++;
            report.linhas++;
            if (row.month && row.month !== month) {
              report.fora++;
              continue;
            }
            if (row.key && keys.has(row.key)) {
              report.repetidas++;
              continue;
            }
            const item = {
              intervalo: report.intervalos.length,
              pagina: page,
              linha: row.line,
              chave: row.key,
              emissao: row.issued,
              situacao: row.status,
            };
            report.notas.push(item);
            if (!row.month || !row.key) {
              item.erro = !row.month
                ? 'Competência não reconhecida'
                : 'Chave não encontrada no menu Visualizar';
              report.erros++;
              continue;
            }
            keys.add(row.key);
            progress(
              report,
              'Página ' + page + ' · lendo nota ' + period.linhas + (total ? ' de ' + total : ''),
            );
            const detail = await load(p.detail(row.key));
            signal.throwIfAborted();
            try {
              const note = KontabbNota.build(detail, row, assumeDay);
              const file =
                (note.review ? 'revisar/' : 'conferencia/') +
                'NFSe-' +
                row.key +
                '-reconstruida.xml';
              files[file] = enc.encode(note.xml);
              report.gerados++;
              if (note.review) report.revisar++;
              Object.assign(item, {
                arquivo: file,
                numero: note.nNFSe,
                valor: note.vServ,
                situacao: note.status,
                avisos: note.notes,
              });
            } catch (e) {
              report.erros++;
              item.erro = e.message;
            }
          }
          if (!next) {
            if (period.total !== null && period.linhas !== period.total)
              throw new Error('A contagem difere do total informado pelo portal.');
            break;
          }
          if (!rows.length || !rows.some((r) => r.key))
            throw new Error('Página sem chaves reconhecíveis. Confira o formato da tabela.');
        }
      }
    } catch (e) {
      report.interrupcao = signal.aborted
        ? 'Busca interrompida pelo usuário.'
        : e.name === 'TimeoutError'
          ? 'Tempo de consulta esgotado.'
          : e.message;
    }
    const partial = !!(report.interrupcao || report.erros);
    const name = 'KONTABB-NFSe-' + month + '-conferencia' + (partial ? '-parcial' : '') + '.zip';
    files['relatorio.json'] = enc.encode(JSON.stringify(report, null, 2));
    return {
      report,
      name,
      blob: new Blob([KontabbZip.zipSync(files, { level: 3 })], { type: 'application/zip' }),
    };
  }
  return { run };
})();
