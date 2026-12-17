var KontabbNota = (() => {
  const { norm, clean, iso } = KontabbPortal;
  const cities = new Map(
    Object.entries(KontabbIBGE).map(([id, [name, uf]]) => [
      norm(name + " " + uf),
      { id, name, uf },
    ]),
  );
  function city(s) {
    const name = clean(s).replace(/^\d{7}\s*[-–]?\s*/, "");
    return cities.get(norm(name)) || { name: name.split(/\s*\/\s*/)[0] };
  }
  function decimal(value) {
    const s = clean(value).replace(/R\$|%|\s/g, "");
    if (/^(?:\d{1,3}(?:\.\d{3})+|\d+)(?:,\d+)?$/.test(s))
      return s.replaceAll(".", "").replace(",", ".");
    return /^\d+\.\d{1,2}$/.test(s) ? s : "";
  }
  function dateTime(s) {
    const d = iso(s),
      t = s.match(/(\d\d:\d\d:\d\d)\s*([+-]\d\d:\d\d|Z)?/);
    return d && t ? d + "T" + t[1] + (t[2] || "") : "";
  }
  const code = (s) => s.match(/^(\d+)\b/)?.[1] || "";
  const desc = (s) => s.replace(/^[\d.]+\s*[-–:]?\s*/, "");
  const sections = {
    nf: ["Informações da NFS-e", "Identificação da NFS-e"],
    dps: ["Informações da DPS", "Identificação do DPS", "Identificação da DPS"],
    prest: ["Prestador/Fornecedor", "Prestador de Serviços", "Prestador"],
    toma: ["Tomador/Adquirente", "Tomador", "Tomador de Serviços"],
    other: ["Intermediário", "Destinatário"],
    serv: ["Serviço Prestado", "Dados do Serviço"],
    extra: ["Informações Complementares"],
    iss: ["ISSQN", "Tributação Municipal"],
    ibs: ["IBS/CBS"],
    fed: ["Outros Tributos", "Tributação Federal"],
    totals: ["Valores totais da NFS-e", "Valor total da NFS-e"],
    taxes: ["Total dos tributos"],
    end: ["Eventos", "Eventos da NFS-e"],
  };
  const headings = new Map(
    Object.entries(sections).flatMap(([k, v]) => v.map((x) => [norm(x), k])),
  );
  function fields(doc) {
    const root = doc.body;
    const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const parts = [];
    while (walker.nextNode()) {
      const node = walker.currentNode,
        el = node.parentElement;
      if (el.closest("script,style,nav,footer,button,select,svg")) continue;
      const content = clean(node.data);
      if (content && content !== ":" && content !== "%" && content !== "R$")
        parts.push({ el, content });
    }
    const groups = {};
    let section = "nf";
    for (let i = 0; i < parts.length; i++) {
      const { el, content } = parts[i];
      const label = norm(content);
      const title = headings.get(label);
      if (
        title &&
        (section !== title || el.closest("h1,h2,h3,h4,h5,h6,legend"))
      ) {
        section = title;
        continue;
      }
      if (
        section === "nf" &&
        label === "emitente" &&
        norm(parts[i + 1]?.content) === "razao social"
      )
        section = "prest";
      const next = parts[i + 1];
      if (!next || !label) continue;
      let value = next.content;
      // Campos longos podem conter várias linhas ou formatação inline.
      if (
        /^(descricao do servico|informacoes complementares|endereco do estabelecimento domicilio|codigo de tributacao nacional|item da nbs correspondente ao servico prestado)$/.test(
          label,
        )
      ) {
        const wrap =
          next.el.closest("dd,td,p,.form-control-static,div") || next.el;
        if (!wrap.contains(el) && !wrap.querySelector("label,dt,h3,h4,h5")) {
          value = clean(
            [...parts.slice(i + 1).filter((p) => wrap.contains(p.el))]
              .map((p) => p.content)
              .join(" "),
          );
        }
      }
      const group = (groups[section] ||= new Map());
      if (!group.has(label)) group.set(label, value);
    }
    return (group, ...names) => {
      for (const name of names) {
        const s = groups[group]?.get(norm(name));
        if (s && !/^(-+|não informado|não informada)$/i.test(s)) return s;
      }
      return "";
    };
  }
  function address(str) {
    const m = str.match(
      /^(.+?)\s*,\s*([^,]+?)\s*,\s*(?:(.+?)\s*,\s*)?Bairro\s+(.+?)\s*,\s*CEP\s*([\d.-]+)\s*,\s*(.+)$/i,
    );
    if (!m) return {};
    const place = city(m[6]);
    return {
      xLgr: m[1],
      nro: m[2],
      xCpl: m[3]?.replace(/^Complemento\s*/i, ""),
      xBairro: m[4],
      cMun: place.id,
      UF: place.uf,
      CEP: m[5].replace(/\D/g, ""),
    };
  }
  function person(get, k) {
    const read = (...labels) => get(k, ...labels);
    const id = read("CPF", "CNPJ", "CPF/CNPJ", "CNPJ/CPF")
      .replace(/[^A-Z0-9]/gi, "")
      .toUpperCase();
    const addr = address(
      read("Endereço do Estabelecimento/Domicílio", "Endereço"),
    );
    const { cMun, CEP, UF, ...street } = addr;
    const contact = {
      fone: read("Telefone").replace(/\D/g, ""),
      email: read("Email", "E-mail"),
    };
    const ids = {
      CNPJ: id.length === 14 ? id : "",
      CPF: id.length === 11 ? id : "",
      IM: read("Inscrição Municipal", "Indicador Municipal"),
    };
    const xNome = read("Razão Social", "Nome/Razão Social", "Nome");
    if (k === "toma")
      return {
        ...ids,
        xNome,
        end: { endNac: { cMun, CEP }, ...street },
        ...contact,
      };
    const sn = norm(
      read("Situação Perante o Simples Nacional", "Simples Nacional"),
    );
    const regime = read("Regime Especial de Tributação");
    const opSimpNac = /nao optante/.test(sn)
      ? "1"
      : /microempreendedor|\bmei\b/.test(sn)
        ? "2"
        : /microempresa|\bepp\b/.test(sn)
          ? "3"
          : code(sn);
    const regEspTrib = norm(regime) === "nenhum" ? "0" : code(regime);
    return {
      emit: { ...ids, xNome, enderNac: addr, ...contact },
      prest: {
        ...ids,
        ...contact,
        regTrib: {
          opSimpNac,
          regApTribSN: code(read("Regime de Apuração Tributária pelo SN")),
          regEspTrib,
        },
      },
    };
  }

  // Somente nomes de elementos definidos localmente. O conteúdo do portal é sempre texto.
  function serialize(data) {
    const esc = (s) =>
      String(s)
        .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;");
    function tag(name, value, depth) {
      if (value == null || value === "") return "";
      const space = "  ".repeat(depth);
      if (typeof value !== "object")
        return space + "<" + name + ">" + esc(value) + "</" + name + ">\n";
      const { attrs, ...children } = value;
      const content = Object.entries(children)
        .map(([k, v]) => tag(k, v, depth + 1))
        .join("");
      if (!content) return "";
      const attr = Object.entries(attrs || {})
        .filter(([, v]) => v)
        .map(([k, v]) => " " + k + '="' + esc(v) + '"')
        .join("");
      return (
        space +
        "<" +
        name +
        attr +
        ">\n" +
        content +
        space +
        "</" +
        name +
        ">\n"
      );
    }
    return (
      '<?xml version="1.0" encoding="UTF-8"?>\n<!-- KONTABB: copia reconstruida para conferencia, sem assinatura digital. Nao substitui o XML autorizado. -->\n' +
      tag("NFSe", data, 0)
    );
  }
  function build(doc, row, assumeDay) {
    const get = fields(doc);
    const nf = (...n) => get("nf", ...n),
      dps = (...n) => get("dps", ...n),
      service = (...n) => get("serv", ...n);
    const money = (k, ...names) => decimal(get(k, ...names));
    const iss = (...n) => money("iss", ...n),
      fed = (...n) => money("fed", ...n),
      ibs = (...n) => money("ibs", ...n);
    const key = nf("Chave de acesso", "Chave de acesso da NFS-e")
      .replace(/\s/g, "")
      .toUpperCase();
    if (key !== row.key)
      throw new Error("Chave ausente ou divergente na visualização.");
    const nNFSe =
      nf("Número", "Número da NFS-e") || get("iss", "Número da NFS-e");
    if (
      !/^\d{1,13}$/.test(nNFSe) ||
      nNFSe.padStart(13, "0") !== key.slice(23, 36)
    )
      throw new Error("Número divergente da chave.");
    const version = nf("Versão do Leiaute", "Versão"),
      vDps = dps("Versão", "Versão do Leiaute") || version;
    if (!["1.00", "1.01", "1.02"].includes(version))
      throw new Error("Versão do leiaute desconhecida.");
    const modern = vDps === "1.02";
    const { emit, prest } = person(get, "prest"),
      toma = person(get, "toma");
    const id = emit.CNPJ || emit.CPF;
    if (!id || !emit.xNome || id.padStart(14, "0") !== key.slice(9, 23))
      throw new Error("Prestador ausente ou diferente do emitente da chave.");
    const loc = city(nf("Município Emissor") || row.city);
    if (loc.id && loc.id !== key.slice(0, 7))
      throw new Error("Município emissor divergente.");
    const inc = city(
      get("iss", "Município de Incidência", "Município de Incidência do ISSQN"),
    );
    const place = city(service("Município", "Local da prestação"));
    const trib = service("Código de Tributação Nacional");
    const cTribNac = trib
      .match(/^(?:\d{2}\.?){3}(?!\d)/)?.[0]
      .replaceAll(".", "");
    const xDescServ = service("Descrição do serviço", "Descrição dos serviços");
    const vServ =
      iss("Valor do Serviço", "Valor dos Serviços") ||
      money("totals", "Valor do Serviço");
    if (!cTribNac || !xDescServ || !vServ)
      throw new Error(
        "Dados do serviço incompletos. Confira as abas Serviço e Valores.",
      );
    if (decimal(row.price) && Number(vServ) !== Number(decimal(row.price)))
      throw new Error("Preço divergente da listagem.");
    const notes = [];
    const exact =
      iso(dps("Data de competência", "Competência")) ||
      iso(nf("Competência", "Data de competência", "Competência da NFS-e")) ||
      row.day;
    if (exact && exact.slice(0, 7) !== row.month)
      throw new Error("Competência divergente.");
    const dCompet = exact || (assumeDay ? row.month + "-01" : "");
    if (!exact)
      notes.push(
        assumeDay
          ? "dCompet estimada no dia 01"
          : "dCompet ausente (somente mês e ano)",
      );
    const dhProc = dateTime(
      nf("Data de geração", "Data e Hora da emissão da NFS-e"),
    );
    const dhEmi = dateTime(
      dps("Data de emissão", "Data e Hora da emissão da DPS"),
    );
    const serie = dps("Série"),
      nDPS = dps("Número", "Número da DPS"),
      cLocEmi = key.slice(0, 7);
    const tpEmit = code(nf("Emitente"));
    if (tpEmit && tpEmit !== "1")
      throw new Error(
        "Emissão por tomador ou intermediário exige conferência individual.",
      );
    const dpsId =
      tpEmit === "1" && /^\d{1,5}$/.test(serie) && /^\d{1,15}$/.test(nDPS)
        ? "DPS" +
          cLocEmi +
          key.slice(8, 23) +
          serie.padStart(5, "0") +
          nDPS.padStart(15, "0")
        : "";
    const nbs =
      service("Item da NBS correspondente ao serviço prestado", "Código NBS") ||
      get("ibs", "Item da NBS correspondente ao serviço prestado");
    const cNBS = nbs.match(/^[\d.]+/)?.[0].replaceAll(".", "");
    const cTribMun = code(service("Código de Tributação Municipal"));
    const cServ = {
      cTribNac,
      cTribMun,
      ...(modern ? { cNBS, xDescServ } : { xDescServ, cNBS }),
    };
    const infoCompl = {
      idDocTec: get("extra", "Número de documento de responsabilidade técnica"),
      docRef: get("extra", "Documento de referência"),
      xInfComp: get("extra", "Informações complementares"),
    };
    const serv = { locPrest: { cLocPrestacao: place.id }, cServ, infoCompl };
    const vDescCondIncond = {
      vDescIncond: iss("Desconto incondicionado"),
      vDescCond: iss("Desconto condicionado"),
    };
    const tribMun = {
      tribISSQN: code(get("iss", "Tributação do ISSQN")),
      tpImunidade: code(get("iss", "Tipo de Imunidade")),
      tpRetISSQN: code(get("iss", "Retenção", "Retenção do ISSQN")),
      pAliq: iss("Alíquota"),
    };
    const CST = code(get("fed", "Situação tributária do PIS/COFINS"));
    const tpRetPisCofins = code(
      get(
        "fed",
        "Tipo de Retenção do PIS/Cofins",
        "Descrição Contribuições Sociais - Retidas",
      ),
    );
    const piscofins = {
      CST,
      vBCPisCofins: fed("Base de cálculo PIS/COFINS"),
      pAliqPis: fed("PIS - Alíquota"),
      pAliqCofins: fed("COFINS - Alíquota"),
      vPis: fed("PIS - Valor do imposto", "PIS - Débito Apuração Própria"),
      vCofins: fed(
        "COFINS - Valor do imposto",
        "COFINS - Débito Apuração Própria",
      ),
      tpRetPisCofins,
    };
    const tribFed = {
      piscofins,
      vRetCP: fed("Valor Retido CP", "Contribuição Previdenciária - Retida"),
      vRetIRRF: fed("Valor Retido IRRF", "IRRF"),
      vRetCSLL: fed("Valor Retido CSLL", "Contribuições Sociais - Retidas"),
    };
    const totTrib = {
      pTotTribSN: money(
        "taxes",
        "Valor percentual aproximado do total dos tributos da alíquota do Simples Nacional",
      ),
    };
    const ajuste = iss("Total Ajustes BC ISSQN", "Total Deduções/Reduções");
    const valores = {
      vServPrest: { vServ },
      vDescCondIncond,
      ...(modern
        ? { vAjusteBC: { vAjusteBCISSQN: ajuste } }
        : { vDedRed: { vDR: ajuste } }),
      trib: { tribMun, tribFed, totTrib },
    };
    const group = {
      CST: code(get("ibs", "Código de Situação Tributária")),
      cClassTrib: code(get("ibs", "Código de Classificação Tributária")),
    };
    const IBSCBS = {
      cIndOp: code(get("ibs", "Código indicador da operação")),
      valores: { trib: modern ? group : { gIBSCBS: group } },
    };
    const infDPS = {
      attrs: { Id: dpsId },
      tpAmb: "1",
      dhEmi,
      serie,
      nDPS,
      dCompet,
      tpEmit,
      finNFSe: modern ? code(nf("Finalidade")) : "",
      cLocEmi,
      prest,
      toma,
      serv,
      valores,
      IBSCBS,
    };
    // Optantes do Simples exibem base 0,00 quando o ISS não é apurado na nota.
    // Declarar 0,00 contra um serviço positivo gera divergência de integridade
    // na importação do KONTABB; omitida, a base é derivada de vServ.
    const vBCIss = iss("Base de cálculo");
    const semBaseIss =
      Number(vBCIss) === 0 &&
      Number(iss("Valor do ISSQN")) === 0 &&
      Number(vServ) > 0;
    const totals = {
      vBC: semBaseIss ? "" : vBCIss,
      pAliqAplic: iss("Alíquota", "Alíquota aplicada"),
      vISSQN: iss("Valor do ISSQN"),
      vTotalRet: money("totals", "Total Retido"),
      vLiq: money("totals", "Valor Líquido", "Valor líquido da NFS-e"),
    };
    const rtc = {
      valores: {
        vBC: ibs("Base de cálculo para IBS/CBS"),
        uf: {
          pIBSUF: ibs("Alíquota IBS Estadual"),
          pRedAliqUF: ibs("Redução Alíquota IBS Estadual"),
          pAliqEfetUF: ibs("Alíquota Efetiva IBS Estadual"),
        },
        mun: {
          pIBSMun: ibs("Alíquota IBS Municipal"),
          pRedAliqMun: ibs("Redução Alíquota IBS Municipal"),
          pAliqEfetMun: ibs("Alíquota Efetiva IBS Municipal"),
        },
        fed: {
          pCBS: ibs("Alíquota CBS"),
          pRedAliqCBS: ibs("Redução Alíquota CBS"),
          pAliqEfetCBS: ibs("Alíquota Efetiva CBS"),
        },
      },
      totCIBS: {
        vTotNF: money("totals", "Valor total NFS-e"),
        gIBS: {
          vIBSTot: ibs("Valor IBS Total"),
          gIBSUFTot: { vIBSUF: ibs("Valor IBS Estadual") },
          gIBSMunTot: { vIBSMun: ibs("Valor IBS Municipal") },
        },
        gCBS: { vCBS: ibs("Valor CBS Total") },
      },
    };
    const cStat = code(nf("Situação", "Situação da NFS-e"));
    const infNFSe = {
      attrs: { Id: "NFS" + key },
      xLocEmi: loc.name,
      xLocPrestacao: place.name,
      nNFSe,
      cLocIncid: inc.id,
      xLocIncid: inc.name,
      xTribNac: desc(trib),
      xTribMun: desc(service("Código de Tributação Municipal")),
      xNBS: desc(nbs),
      verAplic: nf("Versão da Aplicação"),
      ambGer: code(nf("Ambiente Gerador")),
      tpEmis: code(nf("Tipo de emissão")),
      procEmi: code(nf("Processo de emissão")),
      cStat,
      dhProc,
      nDFSe: code(nf("Número da DFSe", "Número do DFSe")),
      emit,
      valores: totals,
      IBSCBS: rtc,
      DPS: { attrs: { versao: vDps }, infDPS },
    };
    const absent = Object.entries({
      dhEmi,
      dhProc,
      cStat,
      serie,
      nDPS,
      IdDPS: dpsId,
      cLocPrestacao: place.id,
      vLiq: totals.vLiq,
      tpEmis: infNFSe.tpEmis,
      nDFSe: infNFSe.nDFSe,
      "DPS.verAplic": infDPS.verAplic,
      "emit.enderNac": emit.enderNac.cMun,
    })
      .filter(([, v]) => !v)
      .map(([k]) => k);
    if (absent.length)
      notes.push("Não exibidos ou não reconhecidos: " + absent.join(", "));
    if (toma.xNome && !(toma.CPF || toma.CNPJ))
      notes.push("Tomador sem CPF/CNPJ reconhecido");
    if (!CST && tpRetPisCofins) notes.push("CST de PIS/COFINS não informado");
    const status = clean(
      row.status + " " + nf("Situação", "Situação da NFS-e"),
    );
    const review =
      /cancelad|substituid|suspens|bloquead/.test(norm(status)) ||
      !["100", "101", "107"].includes(cStat);
    if (review) notes.push("Revisar situação antes de usar");
    const xml = serialize({
      attrs: { xmlns: "http://www.sped.fazenda.gov.br/nfse", versao: version },
      infNFSe,
    }).replace(
      "<NFSe ",
      "<!-- Competencia " +
        row.month +
        (exact
          ? ""
          : assumeDay
            ? " (dia 01 estimado)"
            : " (dia desconhecido)") +
        (review ? " | REVISAR SITUACAO" : "") +
        " -->\n<NFSe ",
    );
    return { xml, nNFSe, vServ, notes, review, status };
  }
  return { build, decimal, fields };
})();
