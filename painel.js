(() => {
  if (globalThis.abrirBuscaKontabb) {
    globalThis.abrirBuscaKontabb();
    return;
  }
  const host = document.createElement('div');
  const root = host.attachShadow({ mode: 'closed' });
  document.documentElement.append(host);
  const template = document.createElement('template');
  template.innerHTML =
    '<style>' +
    ':host{all:initial;position:fixed;top:16px;right:16px;z-index:2147483646;color:#142e4a;font:14px/1.45 system-ui,sans-serif}' +
    '*{box-sizing:border-box}article{width:min(384px,94vw);max-height:94vh;overflow:auto;border:1px solid #d8e3ea;background:white;box-shadow:0 12px 54px #0f294440;border-radius:16px}' +
    'header{background:#102e4b;color:white;padding:19px 22px}strong{font-size:12px;letter-spacing:2px;color:#78e2cd}h2{font-size:21px;margin:5px 0 0;font-weight:650}' +
    'button,a{border:none;cursor:pointer;font:inherit;font-weight:600;color:white;background:#07695e;border-radius:9px;text-align:center;padding:11px 14px;display:block;width:100%;text-decoration:none}button:hover,a:hover{filter:brightness(1.15)}' +
    'header button{float:right;width:34px;font-size:20px;padding:0;background:#ffffff1a}form{padding:18px 22px}fieldset{padding:0;border:0;margin:0}label{display:block;font-weight:600;margin-bottom:12px}' +
    'input,select{display:block;padding:9px;color:inherit;font:inherit;border:1px solid #bccdd8;border-radius:7px;width:100%;margin-top:4px;background:white}input[type=checkbox]{width:auto;accent-color:#07695e}' +
    '.periodo{display:flex;gap:10px}.periodo label{flex:1;min-width:0}input[type=date]{font-size:13px;padding:8px 4px}' +
    '.check{display:flex;gap:6px;font-size:13px;font-weight:400}small{display:block;font-size:12px;color:#51677c}p{margin:10px 0;font-size:13px}' +
    '#status{padding:14px 22px;background:#f1f6fa;overflow-wrap:anywhere}#log{margin:0 0 6px}#log[data-error=true]{color:#933b1e}#cancel{background:#973c22}#save{margin-top:12px}[hidden]{display:none!important}' +
    '</style><article role="dialog" aria-label="Busca de NFS-e"><header><button type="button" id="close" aria-label="Minimizar">×</button><strong>KONTABB</strong><h2>Notas emitidas</h2></header>' +
    '<form><fieldset><label>Competência<input required type="month" id="month"></label>' +
    '<label>Período de emissão<select id="mode"><option value="auto">Consultar por datas</option><option value="current">Filtro atual do portal</option></select></label>' +
    '<div class="periodo"><label>De<input type="date" id="from" required></label><label>Até<input type="date" id="to" required></label></div>' +
    '<small id="hint"></small><p><b>XML para conferência.</b> Cópia sem assinatura digital. Campos ausentes na tela podem ficar de fora.</p>' +
    '<label class="check"><input type="checkbox" id="day" checked>Usar o dia 01 se o portal só informar mês e ano (necessário para importar no KONTABB). A estimativa ficará marcada no XML.</label></fieldset>' +
    '<button id="start">Buscar e baixar ZIP</button><button type="button" id="cancel" hidden>Parar busca</button></form>' +
    '<div id="status" aria-live="polite"><p id="log">Mantenha esta aba aberta durante a busca.</p><small id="stats"></small><a id="save" hidden>Baixar ZIP novamente</a></div></article>';
  root.append(template.content);
  const $ = (sel) => root.querySelector(sel),
    form = $('form'),
    month = $('#month'),
    from = $('#from'),
    to = $('#to'),
    mode = $('#mode');
  const today = new Date();
  const local = (d) =>
    [
      d.getFullYear(),
      String(d.getMonth() + 1).padStart(2, '0'),
      String(d.getDate()).padStart(2, '0'),
    ].join('-');
  month.max = local(today).slice(0, 7);
  month.value = local(new Date(today.getFullYear(), today.getMonth() - 1, 1)).slice(0, 7);
  function preset() {
    from.value = month.value + '-01';
    to.value = to.max = from.max = local(today);
  }
  function hint() {
    const current = mode.value === 'current';
    $('.periodo').hidden = from.disabled = to.disabled = current;
    const dates = KontabbPortal.dates(document);
    $('#hint').textContent = current
      ? 'Serão lidas todas as páginas do filtro aplicado' +
        (dates.every(Boolean) ? ' de ' + dates.map(KontabbPortal.br).join(' a ') : '') +
        '.'
      : 'Inclua emissões posteriores à competência. A consulta é dividida em períodos de até 30 dias.';
  }
  preset();
  hint();
  mode.onchange = hint;
  month.onchange = preset;
  let controller, link;
  globalThis.abrirBuscaKontabb = () => {
    host.style.display = 'block';
  };
  $('#close').onclick = () => {
    host.style.display = 'none';
  };
  $('#cancel').onclick = () => controller?.abort();
  function show(msg, error = false) {
    $('#log').textContent = msg;
    $('#log').dataset.error = String(error);
  }
  function progress(report, msg) {
    show(msg);
    $('#stats').textContent =
      report.linhas +
      ' linhas · ' +
      report.gerados +
      ' XML · ' +
      report.revisar +
      ' para revisar · ' +
      report.erros +
      ' erros';
  }
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (controller) return;
    const current = mode.value === 'current';
    if (!current && from.value > to.value)
      return show('A data inicial deve ser anterior ou igual à final.', true);
    const save = $('#save');
    if (link) URL.revokeObjectURL(link);
    save.hidden = true;
    controller = new AbortController();
    $('fieldset').disabled = $('#start').hidden = true;
    $('#cancel').hidden = false;
    try {
      const result = await KontabbBusca.run(
        {
          month: month.value,
          from: from.value,
          to: to.value,
          current,
          assumeDay: $('#day').checked,
        },
        controller.signal,
        progress,
      );
      const r = result.report;
      progress(r, '');
      const error = r.interrupcao || r.notas.find((x) => x.erro)?.erro;
      if (error) show('Busca parcial. ' + error + ' Veja o relatório.', true);
      else
        show(
          r.gerados
            ? 'ZIP preparado com ' + r.gerados + ' XML. Confira o relatório.'
            : 'Nenhuma nota dessa competência no período consultado.',
        );
      if (r.gerados || r.erros || r.interrupcao) {
        save.download = result.name;
        save.href = link = URL.createObjectURL(result.blob);
        save.hidden = false;
        save.textContent = r.gerados ? 'Baixar ZIP' : 'Baixar relatório';
        if (r.gerados && !controller.signal.aborted) {
          save.click();
          save.textContent = 'Baixar ZIP novamente';
        }
      }
    } catch (err) {
      show('Erro ao preparar a exportação. ' + err.message, true);
    } finally {
      controller = null;
      $('fieldset').disabled = $('#start').hidden = false;
      $('#cancel').hidden = true;
    }
  };
})();
