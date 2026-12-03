(function () {
  if (window.__stockPilotUnifiedSymbolSearch) return;
  window.__stockPilotUnifiedSymbolSearch = true;

  var API = 'https://stockpilot-lookup.midochamass6699.workers.dev/';
  var cache = new Map();
  var language = (document.documentElement.lang || 'en').toLowerCase().slice(0, 2);
  var regionParam = new URLSearchParams(location.search).get('region');
  var region = regionParam === 'us' || location.pathname.indexOf('/us/') === 0 ? 'us' : 'ca';

  var messages = {
    en: {edit:'CHANGE SEARCH',label:'Check any stock',placeholder:'Company name or ticker (e.g. Microsoft, MSFT)',button:'CHECK STOCK →',search:'Searching company and exchange listings…',empty:'No matching listing was found. Try the full company name or ticker.',error:'The stock search service is temporarily unavailable. Please try again.',choose:'Choose the correct company and exchange:',direct:'Opening the selected stock…',unknown:'Exchange not confirmed — choose another listing or enter EXCHANGE:TICKER.'},
    fr: {edit:'MODIFIER LA RECHERCHE',label:'Vérifier une action',placeholder:'Nom de l’entreprise ou symbole (ex. Microsoft, MSFT)',button:'EXPLORER L’ACTION →',search:'Recherche des entreprises et des bourses…',empty:'Aucune inscription trouvée. Essayez le nom complet ou le symbole.',error:'Le service de recherche est temporairement indisponible. Réessayez.',choose:'Choisissez la bonne entreprise et la bonne bourse :',direct:'Ouverture de l’action sélectionnée…',unknown:'Bourse non confirmée. Choisissez une autre inscription ou saisissez BOURSE:SYMBOLE.'},
    de: {edit:'SUCHE ÄNDERN',label:'Aktie prüfen',placeholder:'Unternehmensname oder Ticker (z. B. Microsoft, MSFT)',button:'AKTIE PRÜFEN →',search:'Unternehmen und Börsen werden gesucht…',empty:'Keine passende Notierung gefunden. Bitte vollständigen Firmennamen oder Ticker versuchen.',error:'Die Aktiensuche ist vorübergehend nicht verfügbar. Bitte erneut versuchen.',choose:'Passendes Unternehmen und Börse auswählen:',direct:'Ausgewählte Aktie wird geöffnet…',unknown:'Börse nicht bestätigt. Andere Notierung wählen oder BÖRSE:TICKER eingeben.'},
    es: {edit:'CAMBIAR BÚSQUEDA',label:'Consultar una acción',placeholder:'Nombre de empresa o ticker (p. ej., Microsoft, MSFT)',button:'CONSULTAR ACCIÓN →',search:'Buscando empresas y bolsas…',empty:'No se encontró una cotización. Prueba el nombre completo o el ticker.',error:'El servicio de búsqueda no está disponible temporalmente. Inténtalo de nuevo.',choose:'Elige la empresa y la bolsa correctas:',direct:'Abriendo la acción seleccionada…',unknown:'Bolsa no confirmada. Elige otra cotización o introduce BOLSA:TICKER.'},
    ar: {edit:'تغيير البحث',label:'ابحث عن سهم',placeholder:'اسم الشركة أو رمز السهم',button:'ابحث عن السهم ←',search:'جارٍ البحث عن الشركات والبورصات…',empty:'لم يتم العثور على إدراج مطابق. جرّب اسم الشركة الكامل أو رمز السهم.',error:'خدمة البحث غير متاحة مؤقتاً. حاول مرة أخرى.',choose:'اختر الشركة والبورصة الصحيحتين:',direct:'جارٍ فتح السهم المحدد…',unknown:'لم يتم تأكيد البورصة. اختر إدراجاً آخر أو أدخل EXCHANGE:TICKER.'}
  };
  var t = messages[language] || messages.en;

  function clean(value) {
    return String(value || '').toUpperCase().normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/&/g, ' AND ')
      .replace(/[’']/g, '')
      .replace(/[.,]/g, ' ')
      .replace(/\b(THE|INCORPORATED|INC|CORPORATION|CORP|LIMITED|LTD|PLC|HOLDINGS|HOLDING|COMPANY|CO)\b/g, ' ')
      .replace(/[^A-Z0-9. _-]/g, ' ')
      .replace(/\s+/g, ' ').trim();
  }

  function venue(value, symbol, country) {
    var raw = String(value || '').toUpperCase();
    var ticker = String(symbol || '').toUpperCase();
    var suffix = ticker.match(/\.(TO|TSE|V|VN)$/);
    if (suffix) return suffix[1] === 'TO' || suffix[1] === 'TSE' ? 'TSX' : 'TSXV';
    if (/NASDAQ|XNAS|NASDAQGS|NASDAQGM|NASDAQCM/.test(raw)) return 'NASDAQ';
    if (/NYSE AMERICAN|NYSE MKT|AMEX|XASE/.test(raw)) return 'AMEX';
    if (/NYSE|NEW YORK|XNYS/.test(raw)) return 'NYSE';
    if (/TSX VENTURE|VENTURE|XTSX|TSXV/.test(raw)) return 'TSXV';
    if (/TORONTO|XTSE|(^|\W)TSX($|\W)/.test(raw)) return 'TSX';
    if (/CSE|CANADIAN SECURITIES/.test(raw)) return 'CSE';
    if (/NEO EXCHANGE|CBOE CANADA|XNEO|(^|\W)NEO($|\W)/.test(raw)) return 'NEO';
    if (/OTC|PINK SHEETS|OTCMKTS/.test(raw)) return 'OTC';
    if (/LONDON|XLON|LSE/.test(raw)) return 'LSE';
    if (/XETRA|XFRA|FRANKFURT/.test(raw)) return 'XETR';
    if (/STOCKHOLM|XSTO/.test(raw)) return 'OMXSTO';
    if (/BINANCE/.test(raw)) return 'BINANCE';
    if (/UNITED STATES|UNITED STATES OF AMERICA/.test(String(country || '').toUpperCase())) return '';
    return '';
  }

  function fields(item) {
    return {
      symbol: String(item.symbol || item.ticker || item.code || '').trim().toUpperCase(),
      name: String(item.name || item.company_name || item.instrument_name || item.description || item.title || '').trim(),
      exchange: item.exchange || item.mic_code || item.exchange_short_name || item.exchange_name || item.primary_exchange || item.market || '',
      country: item.country || item.country_name || '',
      tv: item.tradingview_symbol || item.tv_symbol || item.proName || ''
    };
  }

  function extract(payload) {
    if (Array.isArray(payload)) return payload;
    var candidates = [
      payload && payload.data,
      payload && payload.results,
      payload && payload.result,
      payload && payload.matches,
      payload && payload.items,
      payload && payload.data && payload.data.results,
      payload && payload.data && payload.data.items,
      payload && payload.result && payload.result.data
    ];
    for (var i = 0; i < candidates.length; i++) {
      if (Array.isArray(candidates[i])) return candidates[i];
    }
    if (payload && payload.data && typeof payload.data === 'object') {
      var nested = extract(payload.data);
      if (nested.length) return nested;
    }
    return [];
  }

  function getRegionPreferred(item) {
    var v = venue(item.exchange, item.symbol, item.country);
    if (region === 'us') return ['NASDAQ','NYSE','AMEX','OTC'].indexOf(v) >= 0 ? 1 : 0;
    return ['TSX','TSXV','CSE','NEO'].indexOf(v) >= 0 ? 1 : 0;
  }

  function rank(item, query) {
    var f = fields(item), q = clean(query), sym = clean(f.symbol), name = clean(f.name);
    if (!f.symbol) return -1;
    if (sym === q) return 1200 + getRegionPreferred(item);
    if (name && name === q) return 1100 + getRegionPreferred(item);
    if (sym && sym.indexOf(q) === 0) return 900 + getRegionPreferred(item);
    if (name && name.indexOf(q) === 0) return 800 + getRegionPreferred(item);
    var words = q.split(' ').filter(Boolean);
    if (words.length && words.every(function (word) { return name.indexOf(word) >= 0; })) return 700 + getRegionPreferred(item);
    if (name && name.indexOf(q) >= 0) return 600 + getRegionPreferred(item);
    if (sym && sym.indexOf(q) >= 0) return 500 + getRegionPreferred(item);
    return -1;
  }

  function dedupe(items) {
    var seen = new Set();
    return items.filter(function (item) {
      var f = fields(item), key = f.symbol + '|' + venue(f.exchange, f.symbol, f.country);
      if (!f.symbol || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }
  function supportedMatches(items, query, aliasItems) {
    var candidates = dedupe((aliasItems || []).concat(items || []));
    var ranked = candidates.map(function (item) {
      var f = fields(item);
      return {item:item, score:rank(item, query), exchange:venue(f.exchange, f.symbol, f.country)};
    }).filter(function (entry) {
      return entry.score >= 700 && ['TSX','NASDAQ'].indexOf(entry.exchange) >= 0 && !!tvSymbol(entry.item);
    }).sort(function (a,b) { return b.score - a.score; });
    var byExchange = Object.create(null);
    ranked.forEach(function (entry) {
      var current = byExchange[entry.exchange];
      if (!current || entry.score > current.score) byExchange[entry.exchange] = entry;
    });
    return ['TSX','NASDAQ'].filter(function (exchange) { return !!byExchange[exchange]; })
      .map(function (exchange) { return byExchange[exchange].item; });
  }

  function searchListings(query) {
    var q = String(query || '').trim();
    if (!q) return Promise.resolve([]);
    var key = clean(q);
    if (cache.has(key)) return cache.get(key);
    var promise = (async function () {
      var url = new URL(API);
      url.searchParams.set('action', 'search');
      url.searchParams.set('q', q);
      var controller = new AbortController();
      var timeout = setTimeout(function () { controller.abort(); }, 12000);
      try {
        var response = await fetch(url.toString(), {
          method: 'GET',
          headers: { Accept: 'application/json' },
          cache: 'no-store',
          signal: controller.signal
        });
        if (!response.ok) throw new Error('HTTP ' + response.status);
        var payload = await response.json();
        if (payload && (payload.error || payload.status === 'error')) {
          throw new Error(payload.message || payload.error || 'Search provider error');
        }
        return dedupe(extract(payload));
      } finally {
        clearTimeout(timeout);
      }
    })();
    cache.set(key, promise);
    promise.catch(function () { cache.delete(key); });
    return promise;
  }

  var aliases = {
    'APPLE': [{symbol:'AAPL',name:'Apple Inc.',exchange:'NASDAQ'}],
    'MICROSOFT': [{symbol:'MSFT',name:'Microsoft Corporation',exchange:'NASDAQ'}],
    'NVIDIA': [{symbol:'NVDA',name:'NVIDIA Corporation',exchange:'NASDAQ'}],
    'AMAZON': [{symbol:'AMZN',name:'Amazon.com, Inc.',exchange:'NASDAQ'}],
    'GOOGLE': [{symbol:'GOOGL',name:'Alphabet Inc.',exchange:'NASDAQ'},{symbol:'GOOG',name:'Alphabet Inc.',exchange:'NASDAQ'}],
    'ALPHABET': [{symbol:'GOOGL',name:'Alphabet Inc.',exchange:'NASDAQ'},{symbol:'GOOG',name:'Alphabet Inc.',exchange:'NASDAQ'}],
    'META': [{symbol:'META',name:'Meta Platforms, Inc.',exchange:'NASDAQ'}],
    'TESLA': [{symbol:'TSLA',name:'Tesla, Inc.',exchange:'NASDAQ'}],
    'BOMBARDIER': [{symbol:'BBD.B',name:'Bombardier Inc.',exchange:'TSX'}],
    'BBD.B': [{symbol:'BBD.B',name:'Bombardier Inc.',exchange:'TSX'}],
    'AIR CANADA': [{symbol:'AC',name:'Air Canada',exchange:'TSX'}],
    'DELTA AIR LINES': [{symbol:'DAL',name:'Delta Air Lines, Inc.',exchange:'NYSE'}],
    'TELUS': [{symbol:'T',name:'TELUS Corporation',exchange:'TSX'},{symbol:'TU',name:'TELUS Corporation',exchange:'NYSE'}],
    'SHOPIFY': [{symbol:'SHOP',name:'Shopify Inc.',exchange:'TSX'},{symbol:'SHOP',name:'Shopify Inc.',exchange:'NASDAQ'}]
  };

  function aliasMatches(query) {
    var list = aliases[clean(query)];
    if (!list) return [];
    if (list.length === 1) return list;
    var preferred = list.filter(function (item) {
      var v = venue(item.exchange, item.symbol);
      return region === 'us' ? ['NASDAQ','NYSE','AMEX','OTC'].indexOf(v) >= 0 : ['TSX','TSXV','CSE','NEO'].indexOf(v) >= 0;
    });
    return preferred.length ? preferred : list;
  }

  function tvSymbol(item) {
    var f = fields(item);
    if (f.tv && String(f.tv).indexOf(':') >= 0) return String(f.tv).trim().toUpperCase();
    if (!f.symbol) return '';
    var ex = venue(f.exchange, f.symbol, f.country);
    if (!ex) return '';
    var ticker = f.symbol.replace(/\.(TO|TSE|V|VN)$/, '');
    return ex + ':' + ticker;
  }

  function resolve(value, preferredExchange) {
    var raw = String(value || '').trim();
    if (!raw) return Promise.reject(new Error('Enter a company name or ticker.'));
    if (raw.indexOf(':') > 0) {
      var parts = raw.split(':');
      var prefix = parts.shift().trim().toUpperCase();
      var ticker = parts.join(':').trim().toUpperCase();
      var map = {XTSE:'TSX',XTSX:'TSXV',XNAS:'NASDAQ',XNYS:'NYSE',XASE:'AMEX',TSX:'TSX',TSXV:'TSXV',NASDAQ:'NASDAQ',NYSE:'NYSE',AMEX:'AMEX',CSE:'CSE',NEO:'NEO',OTC:'OTC',BINANCE:'BINANCE',LSE:'LSE',XETR:'XETR'};
      if (!ticker) return Promise.reject(new Error('Enter a ticker after the exchange.'));
      return Promise.resolve((map[prefix] || prefix) + ':' + ticker.replace(/\s+/g, ''));
    }
    var aliased = aliasMatches(raw);
    if (aliased.length === 1 && ['TSX','NASDAQ'].indexOf(venue(fields(aliased[0]).exchange, fields(aliased[0]).symbol)) >= 0) {
      return Promise.resolve(tvSymbol(aliased[0]));
    }
    return searchListings(raw).then(function (matches) {
      var supported = supportedMatches(matches, raw, aliased);
      var preferred = String(preferredExchange || '').toUpperCase();
      if (preferred === 'TSX' || preferred === 'NASDAQ') {
        var preferredHits = supported.filter(function (item) {
          var f = fields(item);
          return venue(f.exchange, f.symbol, f.country) === preferred;
        });
        if (preferredHits.length === 1) return tvSymbol(preferredHits[0]);
      }
      if (supported.length === 1) return tvSymbol(supported[0]);
      if (!supported.length) throw new Error(t.empty);
      throw new Error('More than one supported listing matches "' + raw + '". Choose TSX or NASDAQ from the search results.');
    });
  }

  window.StockPilotSearchListings = searchListings;
  window.StockPilotResolveSymbol = resolve;

  function formFor(eventTarget) {
    var form = eventTarget && eventTarget.closest
      ? eventTarget.closest('#tf-company-quick-form,#tf-fr-company-form,#stock-check-entry')
      : null;
    return form && form.tagName === 'FORM' ? form : null;
  }

  function prepareFormLayout(form) {
    if (!form || form.dataset.spSearchLayout === 'ready') return;
    var status = form.querySelector('[role="status"]');
    if (!status) {
      status = document.createElement('div');
      status.setAttribute('role', 'status');
      status.setAttribute('aria-live', 'polite');
    }
    var inputColumn = document.createElement('div');
    inputColumn.className = 'sp-stock-search-inputs';
    var resultsColumn = document.createElement('div');
    resultsColumn.className = 'sp-stock-search-results';
    Array.prototype.slice.call(form.children).forEach(function (child) {
      if (child !== status) inputColumn.appendChild(child);
    });
    resultsColumn.appendChild(status);
    form.appendChild(inputColumn);
    form.appendChild(resultsColumn);
    form.classList.add('sp-stock-search-layout');
    form.dataset.spSearchLayout = 'ready';

    if (!document.getElementById('sp-stock-search-layout-style')) {
      var style = document.createElement('style');
      style.id = 'sp-stock-search-layout-style';
      style.textContent = '.sp-stock-search-layout{display:grid!important;grid-template-columns:minmax(0,1fr) minmax(125px,.8fr)!important;align-items:start!important;gap:10px!important;flex:1 1 100%!important;width:100%!important;max-width:none!important;min-width:0!important;box-sizing:border-box!important}.tf-welcome-actions{width:100%!important}.sp-stock-search-inputs{display:grid;gap:9px;min-width:0}.sp-stock-search-results{grid-column:2;grid-row:1;min-width:0;min-height:66px;padding:8px;border:1px solid rgba(130,165,185,.35);border-radius:10px;background:rgba(255,255,255,.07);color:inherit;box-sizing:border-box}.sp-stock-search-results [role=status]{display:block;min-height:24px;margin:0;color:inherit;font-size:12px;line-height:1.45}.sp-stock-search-matches{display:grid;gap:7px;text-align:start}.sp-stock-search-choice{display:flex;align-items:flex-start;gap:8px;width:100%;padding:8px 9px;border:1px solid #8ba1b4;border-radius:8px;background:#fff;color:#172333;font:12px/1.35 Arial,sans-serif;cursor:pointer;text-align:left}.sp-stock-search-choice input{flex:0 0 auto;margin:2px 0 0}.sp-stock-search-choice span{min-width:0;overflow-wrap:anywhere}.sp-stock-search-best,.sp-stock-search-use{width:100%;min-height:38px;padding:9px 11px;border:0;border-radius:8px;background:#087f78;color:#fff;font-weight:900;font-size:11px;cursor:pointer}.sp-stock-search-use{background:#173b59}.sp-stock-search-best:disabled,.sp-stock-search-use:disabled{opacity:.55;cursor:wait}.sp-stock-search-inputs>label{grid-area:auto!important}.sp-stock-search-inputs>input{grid-area:auto!important;min-width:0!important;width:100%!important}.sp-stock-search-inputs>button{grid-area:auto!important}.sp-stock-search-inputs>.tf-stock-tool-links{grid-area:auto!important}.sp-stock-search-inputs>p{grid-area:auto!important}@media(max-width:700px){.sp-stock-search-layout{grid-template-columns:minmax(0,1fr)!important;width:100%!important;max-width:100%!important;flex-basis:100%!important}.sp-stock-search-results{grid-column:1;grid-row:2}.sp-stock-search-inputs{width:100%}}';
      style.textContent += '#live-trading-desk #tf-company-quick-form.sp-stock-search-layout,.fr-welcome-banner #tf-company-quick-form.sp-stock-search-layout,#tf-company-quick-form.sp-stock-search-layout{display:grid!important;grid-template-columns:minmax(0,1fr) minmax(125px,.8fr)!important;width:100%!important;max-width:none!important;min-width:0!important;box-sizing:border-box!important;flex-direction:initial!important}.sp-stock-search-layout .sp-stock-search-results{grid-column:2!important;grid-row:1!important}.sp-stock-search-layout .sp-stock-search-inputs{grid-column:1!important;grid-row:1!important;min-width:0!important}@media(max-width:700px){#live-trading-desk #tf-company-quick-form.sp-stock-search-layout,.fr-welcome-banner #tf-company-quick-form.sp-stock-search-layout,#tf-company-quick-form.sp-stock-search-layout{grid-template-columns:minmax(0,1fr)!important}.sp-stock-search-layout .sp-stock-search-results{grid-column:1!important;grid-row:2!important}.sp-stock-search-layout .sp-stock-search-inputs{grid-column:1!important;grid-row:1!important}}';
      document.head.appendChild(style);
    }
  }

  function openListing(item, form, status, button) {
    var symbol = tvSymbol(item);
    if (!symbol) {
      status.textContent = t.unknown;
      return;
    }
    var f = fields(item);
    // Open the dedicated Stock Explorer from its standalone lookup page;
    // keep the homepage lookup connected to the Market Terminal.
    var standaloneCheckPage = location.pathname.replace(/\/+$/, '') === '/check-any-stock';
    var target = new URL(standaloneCheckPage ? '/stock-explorer.html' : (location.pathname || '/'), location.origin);
    target.searchParams.set('symbol', symbol);
    if (f.name) target.searchParams.set('name', f.name);
    target.searchParams.set('lang', language);
    target.searchParams.set('region', region);
    target.hash = standaloneCheckPage ? 'chart-panel' : (/^\/us(?:\/|$)/.test(location.pathname) ? '' : 'market-terminal');
    status.textContent = t.direct;
    window.location.assign(target.toString());
  }

  function addChangeSearch(form, status) {
    if (!status || status.querySelector('.sp-stock-search-edit')) return;
    var input = form.querySelector('input[type="search"],input[name="company"],input');
    var edit = document.createElement('button');
    edit.type = 'button';
    edit.className = 'sp-stock-search-edit';
    edit.textContent = t.edit || 'CHANGE SEARCH';
    edit.style.cssText = 'display:inline-flex;align-items:center;justify-content:center;min-height:34px;margin-top:8px;padding:7px 11px;border:1px solid currentColor;border-radius:7px;background:transparent;color:inherit;font:800 11px Arial,sans-serif;cursor:pointer';
    edit.addEventListener('click', function () {
      status.replaceChildren();
      if (input) { input.focus(); input.select(); }
    });
    status.appendChild(edit);
  }

  function showMatches(items, form, status) {
    var wrap = document.createElement('div');
    wrap.className = 'sp-stock-search-matches';
    var heading = document.createElement('strong');
    heading.textContent = t.choose;
    wrap.appendChild(heading);
    items.forEach(function (item) {
      var f = fields(item), exchange = venue(f.exchange, f.symbol, f.country);
      var choice = document.createElement('button');
      choice.type = 'button';
      choice.className = 'sp-stock-search-choice';
      choice.textContent = (f.name || f.symbol) + ' · ' + f.symbol + ' · ' + exchange;
      choice.addEventListener('click', function () { openListing(item, form, status); });
      wrap.appendChild(choice);
    });
    status.replaceChildren(wrap);
    addChangeSearch(form, status);
  }

  document.addEventListener('submit', function (event) {
    var form = formFor(event.target);
    if (!form) return;
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
    var input = form.querySelector('input[type="search"],input[name="company"],input');
    var button = form.querySelector('button[type="submit"],button');
    var status = form.querySelector('[role="status"]');
    if (!input) return;
    prepareFormLayout(form);
    status = form.querySelector('[role="status"]');
    var query = input.value.trim();
    if (query.length < 1) { input.focus(); return; }
    if (form.dataset.spSearchPending === 'true') return;
    form.dataset.spSearchPending = 'true';
    if (button) button.disabled = true;
    status.textContent = t.search;
    var explicit = query.indexOf(':') > 0;
    var alias = aliasMatches(query);
    (async function () {
      try {
        if (explicit) {
          var canonical = await resolve(query);
          var pieces = canonical.split(':');
          openListing({symbol:pieces.slice(1).join(':'),exchange:pieces[0],name:pieces.slice(1).join(':')}, form, status);
          return;
        }
        var matches = await searchListings(query);
        var rankedItems = supportedMatches(matches, query, alias);
        if (!rankedItems.length) {
          status.textContent = t.empty;
          addChangeSearch(form, status);
          return;
        }
        showMatches(rankedItems, form, status);
      } catch (error) {
        if (alias.length) { var fallback = supportedMatches([], query, alias); if (fallback.length) { showMatches(fallback, form, status); return; } }
        status.textContent = (error && error.message) || t.error;
        addChangeSearch(form, status);
      } finally {
        form.dataset.spSearchPending = 'false';
        if (button) button.disabled = false;
      }
    })();
  }, true);

  document.addEventListener('keydown', function (event) {
    if (event.key !== 'Escape') return;
    var form = formFor(event.target);
    if (!form) return;
    var input = form.querySelector('input[type="search"],input[name="company"],input');
    var status = form.querySelector('[role="status"]');
    if (status) status.replaceChildren();
    if (input) { input.focus(); input.select(); }
  }, true);

  function initializeSearchForms() {
    var forms = document.querySelectorAll('#tf-company-quick-form,#tf-fr-company-form,#stock-check-entry');
    Array.prototype.forEach.call(forms, function (form) {
      prepareFormLayout(form);
      var input = form.querySelector('input[type="search"],input[name="company"],input');
      var label = form.querySelector('label');
      var button = form.querySelector('button[type="submit"],button');
      if (label) label.textContent = t.label;
      if (input && !input.placeholder) input.placeholder = t.placeholder;
      if (button && !button.textContent.trim()) button.textContent = t.button;
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initializeSearchForms, { once: true });
  else initializeSearchForms();
})();