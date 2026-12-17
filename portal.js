var KontabbPortal = (() => {
  const origin = 'https://www.nfse.gov.br';
  const listPath = '/EmissorNacional/Notas/Emitidas';
  const viewPath = '/EmissorNacional/Notas/Visualizar/Index/';
  const clean = (s) => (s || '').replace(/\s+/g, ' ').trim();
  const norm = (s) =>
    clean(s)
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  const br = (iso) => iso.split('-').reverse().join('/');
  const iso = (s) => {
    const m = clean(s).match(/^(\d{2})\/(\d{2})\/(\d{4})(?:\s|$)/);
    if (!m) return '';
    const value = m[3] + '-' + m[2] + '-' + m[1];
    const d = new Date(value);
    return Number.isFinite(+d) && d.toISOString().startsWith(value) ? value : '';
  };
  function ranges(from, to) {
    const out = [];
    for (let day = Date.parse(from); day <= Date.parse(to); day += 30 * 86400000) {
      const end = Math.min(day + 29 * 86400000, Date.parse(to));
      out.push([day, end].map((ms) => new Date(ms).toISOString().slice(0, 10)));
    }
    return out;
  }

  function account(doc) {
    const head = [...doc.querySelectorAll('li')]
      .map((el) => clean(el.textContent))
      .filter((s) => /^(?:REPRESENTANDO|LOGADO COMO):/i.test(s))
      .join(' ');
    const id =
      head.match(/REPRESENTANDO:\s*([\d./A-Z-]{11,18})/i) ||
      head.match(/LOGADO COMO:\s*([\d./A-Z-]{11,18})/i);
    return id?.[1].replace(/[./-]/g, '') || '';
  }
  function check(doc, expected) {
    if (
      doc.querySelector('input[type=password], #challenge-form, #challenge-running') ||
      (!doc.querySelector('table, #pessoas') &&
        doc.querySelector('.g-recaptcha,.h-captcha,.cf-turnstile,iframe[src*=captcha]')) ||
      /sessao expirada|confirme que voce e humano|verifique se voce e humano|acesso negado|resolva o captcha/.test(
        norm(doc.body.textContent),
      )
    ) {
      throw new Error(
        'Sessão expirada ou verificação solicitada. Confira o portal antes de repetir.',
      );
    }
    if (expected && account(doc) !== expected)
      throw new Error('O perfil mudou ou a sessão terminou. Confira o contribuinte.');
  }
  function dates(doc) {
    return ['datainicio', 'datafim'].map((id) => {
      const val = doc.getElementById(id)?.value || '';
      return iso(val) || (/^\d{4}-\d\d-\d\d$/.test(val) ? val : '');
    });
  }
  // A listagem e os links de paginação do emissor usam GET. A rota de
  // validação do formulário (FiltrarNotas) não retorna a lista de notas.
  function search(doc, range, page) {
    const url = new URL(listPath, origin);
    url.searchParams.set('pg', String(page));
    if (range) {
      url.searchParams.set('datainicio', br(range[0]));
      url.searchParams.set('datafim', br(range[1]));
    } else {
      const params = new URL(doc.URL).searchParams;
      for (const name of ['datainicio', 'datafim', 'busca', 'col']) {
        const value = params.get(name);
        if (value) url.searchParams.set(name, value);
      }
    }
    return { url };
  }

  // O popover do portal pode estar no HTML oculto, em data-content ou em um template.
  function rowKey(row) {
    const data = [
      row.outerHTML,
      ...[row, ...row.querySelectorAll('*')].flatMap((el) =>
        [...el.attributes].filter((a) => a.name.startsWith('data-')).map((a) => a.value),
      ),
    ].join(' ');
    const decoded = data.replaceAll('&#47;', '/').replace(/%2f/gi, '/').replaceAll('\\/', '/');
    const link = decoded.match(/\/Notas\/Visualizar\/(?:Index\/)?([A-Z0-9]{50})(?![A-Z0-9])/i);
    if (link) return link[1].toUpperCase();
    const keys = new Set(
      [...decoded.matchAll(/(?:^|[^A-Z0-9])(?:NFS)?(\d{7}[A-Z0-9]{43})(?![A-Z0-9])/gi)].map((m) =>
        m[1].toUpperCase(),
      ),
    );
    return keys.size === 1 ? [...keys][0] : '';
  }

  function listing(doc, page, range) {
    const text = clean(doc.body.textContent);
    const count = text.match(/Total de\s*([\d.]+)\s*registro/i);
    const total = count ? Number(count[1].replaceAll('.', '')) : null;
    const table = [...doc.querySelectorAll('table')].find((t) =>
      norm(t.rows[0]?.textContent).includes('competencia'),
    );
    const noRows =
      /nenhum[a]? (?:registro|nota|nfs|resultado)|nao (?:foi|foram) encontrad|nao ha (?:notas|registros|nfs)/.test(
        norm(text),
      );
    if (!table && !noRows && total !== 0)
      throw new Error('Tabela de emitidas não encontrada. Confira a sessão e o filtro.');
    const rows = [];
    if (table) {
      const headers = [...table.rows[0].cells].map((c) => norm(c.textContent));
      const index = (pattern) => headers.findIndex((s) => pattern.test(s));
      for (const tr of [...table.rows].slice(1)) {
        if (!tr.querySelector('td') || (tr.cells.length === 1 && noRows)) continue;
        const col = (re) => tr.cells[index(re)];
        const value = (re) => clean(col(re)?.textContent);
        const status = col(/situacao/);
        const comp = value(/competencia/).replace(/^Compet.ncia:?\s*/i, '');
        const month = comp.match(/(?:^|\/)(0[1-9]|1[0-2])\/(\d{4})$/);
        const issued = iso(value(/emissao/));
        rows.push({
          key: rowKey(tr),
          page,
          line: tr.rowIndex,
          issued,
          day: iso(comp),
          month: month ? month[2] + '-' + month[1] : '',
          city: value(/municipio emissor/),
          price: value(/preco|valor/),
          status: clean(
            [
              status?.textContent,
              ...[...(status?.querySelectorAll('[alt],[title]') || [])].map(
                (el) => el.alt || el.title,
              ),
            ].join(' '),
          ),
        });
      }
    }
    const echoed = dates(doc);
    if (
      range &&
      (doc.getElementById('busca')?.value.trim() ||
        echoed.some((v, i) => v && v !== range[i]) ||
        rows.some((r) => r.issued && (r.issued < range[0] || r.issued > range[1])) ||
        (!echoed.every(Boolean) && !rows.length))
    ) {
      throw new Error(
        'O portal não confirmou o intervalo. Aplique o filtro no portal e escolha “Filtro atual”.',
      );
    }
    const pages = [...doc.querySelectorAll('a[href]')].map((a) => {
      try {
        const url = new URL(a.getAttribute('href'), origin + listPath);
        return url.origin === origin && url.pathname.toLowerCase() === listPath.toLowerCase()
          ? Number(url.searchParams.get('pg'))
          : 0;
      } catch {
        return 0;
      }
    });
    return { rows, total, next: pages.some((n) => n > page) };
  }

  async function read({ url }, signal, expected) {
    if (
      url.origin !== origin ||
      !(
        url.pathname === listPath ||
        (url.pathname.startsWith(viewPath) &&
          /^[A-Z0-9]{50}$/.test(url.pathname.slice(viewPath.length)))
      )
    ) {
      throw new Error('Rota de consulta inválida.');
    }
    const res = await fetch(url, {
      method: 'GET',
      credentials: 'same-origin',
      mode: 'same-origin',
      cache: 'no-store',
      signal: AbortSignal.any([signal, AbortSignal.timeout(30000)]),
    });
    if (!res.ok)
      throw new Error(
        'Portal retornou HTTP ' + res.status + '. Verifique a sessão e tente novamente.',
      );
    if (res.url) {
      const final = new URL(res.url);
      const path = final.pathname.replace(/\/$/, '').toLowerCase();
      if (final.origin !== origin || path !== url.pathname.toLowerCase())
        throw new Error('O portal redirecionou a consulta. Verifique o login e o filtro.');
    }
    // Template inerte, sem executar scripts ou carregar imagens das páginas lidas.
    const doc = document.implementation.createHTMLDocument('');
    const template = doc.createElement('template');
    template.innerHTML = await res.text();
    doc.body.append(template.content);
    doc.querySelectorAll('script,style,noscript').forEach((node) => {
      if (!node.closest('tr')) node.remove();
    });
    check(doc, expected);
    return doc;
  }
  const detail = (key) => ({ url: new URL(viewPath + key, origin) });
  return { clean, norm, br, iso, ranges, account, dates, search, listing, read, detail, check };
})();
