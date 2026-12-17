const portal = 'https://www.nfse.gov.br/EmissorNacional/Notas/Emitidas';
chrome.action.onClicked.addListener(async (tab) => {
  const url = new URL(tab.url || 'about:blank');
  if ((url.origin + url.pathname.replace(/\/$/, '')).toLowerCase() !== portal.toLowerCase()) {
    await chrome.tabs.create({ url: portal + '?pg=1' });
    return;
  }
  await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    files: ['vendor/zip.js', 'municipios.js', 'portal.js', 'nota.js', 'busca.js', 'painel.js'],
  });
});
