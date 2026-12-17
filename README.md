# KONTABB • Busca NFS-e

Extensão local para Chrome e Edge (Manifest V3). A execução começa ao clicar no ícone da extensão na listagem autenticada. Não requer servidor, instalação de pacotes ou compilação.

## Como usar

1. No Chrome, abra `chrome://extensions`, ative **Modo do desenvolvedor** e selecione **Carregar sem compactação**. Escolha a pasta `D:\dev\kontabb\extensao-busca-nfse`, onde está o manifest.json. No Edge, a tela equivalente é `edge://extensions`.
2. Entre em [Notas emitidas](https://www.nfse.gov.br/EmissorNacional/Notas/Emitidas?pg=1) e confirme o contribuinte. Clique em **KONTABB • Busca NFS-e** no menu de extensões. Se clicar fora da listagem, a extensão abre o portal. Clique novamente ao chegar em Emitidas.
3. Escolha a competência. O padrão é o mês anterior. Em **Consultar por datas**, o intervalo padrão vai do primeiro dia da competência até hoje para incluir emissões retroativas. Para incluir notas emitidas antes do mês, antecipe o início. Para 11/2026, uma emissão de 02/12/2026 pode pertencer ao lote.
4. Clique em **Buscar e baixar ZIP**. Não navegue, altere o filtro nem mude de perfil durante a leitura. O botão × minimiza o painel. Clique no ícone para reabrir. **Parar busca** conserva os resultados já processados para download manual.
5. Confira `relatorio.json` dentro do ZIP, inclusive os intervalos consultados, ausências, erros e contagens. **Baixar ZIP novamente** permite salvar o resultado se o navegador não iniciar o download. A busca só cobre os períodos consultados e o que estiver disponível para o perfil.

## Filtro e sessão

O portal informa um limite de 30 dias por pesquisa de emissão. A extensão divide o período em intervalos consecutivos e confere a coluna **Competência** em cada linha. A consulta por datas usa os parâmetros de paginação do portal e mantém o filtro da aba. Se o portal não confirmar o período, aplique **Filtrar** na página, volte à primeira página, abra a extensão e escolha **Filtro atual do portal**. Nesse modo, repita para cada intervalo necessário e confira se há filtros de CPF/CNPJ. A listagem padrão pode mostrar apenas os últimos 30 dias.

A extensão segue as páginas de resultados e lê **Visualizar** em sequência. Não aciona **Download XML**, não resolve desafios e não envia as notas a outros serviços. Se o portal pedir autenticação ou verificação, conclua a etapa no portal e refaça a busca. O ZIP parcial indica a interrupção. Fechar ou recarregar a aba apaga o resultado em memória. Proteja os downloads, que contêm dados fiscais e pessoais.

## O que o XML representa

- `conferencia/` contém um XML reconstruído por chave. `revisar/` separa situações como cancelamento ou substituição identificadas na tela. A cópia não inclui o histórico de eventos.
- A estrutura usa o namespace nacional e os grupos NFSe/infNFSe/DPS/infDPS. A versão vem da visualização. A extensão cruza chave, número, prestador e preço, quando disponíveis. O código do município é consultado localmente pelo nome e UF. Não há cálculo de tributos ausentes.
- **Não é o XML autorizado e não passa no XSD integral da NFS-e.** A assinatura digital obrigatória, identificadores técnicos e outros campos não podem ser recuperados só pela tela. As versões e campos de referência estão na [documentação da NFS-e](https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/documentacao-atual). Para arquivo fiscal, validação ou escrituração que exija o original, obtenha o XML autorizado pelos canais oficiais.
- Sem o dia exato da competência, o padrão é omitir `dCompet`. A opção de usar 01 gera uma estimativa explícita no XML e no relatório. Não confunda esse dia com a data efetiva da prestação.
- O mapeamento cobre os principais campos de serviços nacionais emitidos pelo prestador. Não reproduz todos os grupos opcionais, operações especiais, endereços estrangeiros ou todas as regras das versões do XSD. Confira os dados antes de importar. A compatibilidade de importação depende do sistema de destino.

## Verificação local

Abra `teste.html` no navegador. O teste usa respostas fictícias em memória e não contata o portal. A saída esperada termina em **SUCESSO**. O teste cobre a leitura e o empacotamento. Para conferir a integração após mudanças no portal, compare uma competência de pequeno volume com os totais, as chaves, as datas, os serviços e as retenções visíveis na sessão autenticada.

A tabela de municípios é uma cópia local dos dados do IBGE usados pela API KONTABB. O empacotador em `vendor/zip.js` contém a função zipSync do fflate 0.8.3, com licença MIT em `vendor/fflate-LICENSE.txt`.
