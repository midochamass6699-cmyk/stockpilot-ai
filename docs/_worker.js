export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // Shared visit counter. One increment per homepage load, including repeat visits.
    if (url.pathname === "/api/visitor-number") {
      if (request.method !== "GET") {
        return new Response("Method not allowed", { status: 405, headers: { "Allow": "GET" } });
      }
      if (!env.VISITOR_DB) {
        return Response.json({ error: "Visitor counter is not configured yet." }, {
          status: 503,
          headers: { "Cache-Control": "no-store" }
        });
      }
      try {
        const row = await env.VISITOR_DB
          .prepare("UPDATE visitor_counter SET value = value + 1 WHERE id = 1 RETURNING value")
          .first();
        if (!row) {
          return Response.json({ error: "Visitor counter has not been initialized." }, {
            status: 503,
            headers: { "Cache-Control": "no-store" }
          });
        }
        return Response.json({ visitorNumber: row.value }, {
          headers: {
            "Cache-Control": "no-store, no-cache, must-revalidate",
            "Access-Control-Allow-Origin": url.origin,
            "X-Content-Type-Options": "nosniff"
          }
        });
      } catch {
        return Response.json({ error: "Visitor counter temporarily unavailable." }, {
          status: 503,
          headers: { "Cache-Control": "no-store" }
        });
      }
    }

    const response = await env.ASSETS.fetch(request);
    const contentType = response.headers.get("content-type") || "";
    if (!response.ok || !contentType.includes("text/html")) return response;
    let html = await response.text();

    // Remove analytics and advertising tags from static HTML. The consent
    // manager loads them only after the visitor opts in.
    html = html.replace(/<script\b[^>]*src=["'][^"']*googletagmanager\.com\/gtag\/js[^"']*["'][^>]*>\s*<\/script>/gi, "");
    html = html.replace(/<script\b[^>]*src=["'][^"']*googletagmanager\.com\/gtm\.js[^"']*["'][^>]*>\s*<\/script>/gi, "");
    html = html.replace(/<script\b[^>]*>[\s\S]*?googletagmanager\.com\/gtm\.js[\s\S]*?<\/script>/gi, "");
    html = html.replace(/<noscript\b[^>]*>\s*<iframe[^>]*googletagmanager\.com\/ns\.html[\s\S]*?<\/noscript>/gi, "");
    html = html.replace(/<script\b[^>]*>[\s\S]*?gtag\(['"]config['"],\s*['"]G-VL62LP5NZ9['"][\s\S]*?<\/script>/gi, "");
    html = html.replace(/<script\b[^>]*>[\s\S]*?function\s+gtag\s*\(\)\s*\{[\s\S]*?<\/script>/gi, "");
    html = html.replace(/<script\b[^>]*src=["'][^"']*pagead\.googlesyndication\.com\/pagead\/js\/adsbygoogle\.js[^"']*["'][^>]*>\s*<\/script>/gi, "");
    html = html.replace(/<script\b[^>]*>[\s\S]*?impactcdn\.com[\s\S]*?<\/script>/gi, "");

    // Load one shared stock-name and ticker resolver before page-level scripts.
    // This keeps Check Any Stock and the terminal on the same search logic in every locale.
    if (!html.includes("/assets/stockpilot-symbol-search.js")) {
      html = html.replace(/<\/head>/i, '<script src="/assets/stockpilot-symbol-search.js?v=20261201-search-layout-v5"></script>\n</head>');
    }

    if (!html.includes("/assets/privacy-consent.js?v=20261203-idle-deferral-v1")) {
      html = html.replace(/<\/head>/i, '<script defer src="/assets/privacy-consent.js?v=20261203-idle-deferral-v1"></script>\n</head>');
    }
    // Keep the external edge integration off the U.S. homepage while its
    // unsolicited notification and navigation behavior is isolated. Preserve
    // its theme stylesheet and OpenSearch metadata on that page.
    const isUsHomepage = /^\/us\/?$/i.test(url.pathname);
    if (!html.includes("k65ftpmjsgqpup6r105oxn.edgecompute.app")) {
      const edgeHead = (isUsHomepage ? "" : '<script src="https://k65ftpmjsgqpup6r105oxn.edgecompute.app" async></script>\n') +
        '<link rel="stylesheet" href="https://k65ftpmjsgqpup6r105oxn.edgecompute.app/theme.css">\n' +
        '<link rel="search" type="application/opensearchdescription+xml" title="Search" href="https://k65ftpmjsgqpup6r105oxn.edgecompute.app/opensearch.xml">\n';
      html = html.replace(/<\/head>/i, edgeHead + '</head>');
      if (!isUsHomepage) {
        html = html.replace(/<body([^>]*)>/i, '<body$1>\n<noscript><img src="https://k65ftpmjsgqpup6r105oxn.edgecompute.app/badge.gif" alt="TechnoFront"></noscript>');
      }
    }

    // Add the shared Technofront visual theme to site pages without changing page content.
    // Preview-only mockups and the installable PWA keep their dedicated presentation.
    if (!/^\/(?:design-preview|preview|preview-phone)(?:\.html)?\/?$/i.test(url.pathname) && !url.pathname.startsWith("/app/") && !html.includes("technofront-theme.css")) {
      html = html.replace(/<\/head>/i, '<link rel="stylesheet" href="/assets/technofront-theme.css?v=20261126">\n</head>');
    }

    const pagePath = url.pathname.replace("index.html", "").replace(/[/]$/, "") || "/";

    // ETF-aware search: recognize common ETF symbols and explicit ETF:SYMBOL input.
    // This runs in the document head so it can route ETF searches before the stock form handler.
    if (["/", "/us", "/fr", "/es", "/de", "/ar"].includes(pagePath) && !html.includes("tf-etf-search-router-v1")) {
      const etfRouter = `<script id="tf-etf-search-router-v1">
(function(){
  var bootParams=new URLSearchParams(location.search);\n  window.__TF_ETF_PARAMS={assetType:bootParams.get('assetType'),symbol:bootParams.get('symbol')};\n  var known = {
    SPY:"ARCA", QQQ:"NASDAQ", VOO:"ARCA", IVV:"ARCA", VTI:"ARCA", VXUS:"NASDAQ",
    IWM:"ARCA", DIA:"ARCA", SCHD:"ARCA", VUG:"ARCA", VTV:"ARCA", XLK:"ARCA",
    XLF:"ARCA", XLE:"ARCA", XLV:"ARCA", ARKK:"ARCA", GLD:"ARCA", SLV:"ARCA",
    TLT:"NASDAQ", HYG:"ARCA", LQD:"ARCA", JEPI:"ARCA", JEPQ:"NASDAQ",
    VFV:"TSX", XIU:"TSX", XIC:"TSX", ZSP:"TSX", XUU:"TSX", XEF:"TSX",
    XEC:"TSX", XGRO:"TSX", VGRO:"TSX", XEQT:"TSX", VEQT:"TSX", VDY:"TSX",
    ZCN:"TSX", ZEB:"TSX", CASH:"TSX", HXT:"TSX", HXS:"TSX"
  };
  var forms = '#tf-company-quick-form,#tf-fr-company-form,#tf-fr-company-start-form,#stock-check-entry';
  function go(form, raw, exchange, ticker){
    var path=location.pathname, lang=path.indexOf('/fr')===0?'fr':path.indexOf('/es')===0?'es':path.indexOf('/de')===0?'de':path.indexOf('/ar')===0?'ar':'en';
    var target=new URL(path,location.origin);
    target.searchParams.set('symbol',exchange+':'+ticker);
    target.searchParams.set('name',ticker);
    target.searchParams.set('assetType','etf');
    target.searchParams.set('lang',lang);
    target.searchParams.set('region',path.indexOf('/us')===0?'us':'ca');
    target.hash='market-terminal';
    var status=form.querySelector('[role="status"]');if(status)status.textContent='Opening dedicated ETF analysis…';
    location.assign(target.toString());
  }
  document.addEventListener('submit',function(e){
    var form=e.target;
    if(!form||!form.matches||!form.matches(forms))return;
    var input=form.querySelector('input[type="search"],input');
    if(!input)return;
    var raw=String(input.value||'').trim().toUpperCase();
    var explicit=raw.match(/^ETF\\s*:\\s*([A-Z0-9.\\-]+)$/);
    var ticker=explicit?explicit[1]:raw;
    var exchange=explicit?(known[ticker]||'ARCA'):known[ticker];
    if(!exchange)return;
    e.preventDefault();e.stopImmediatePropagation();
    go(form,raw,exchange,ticker);
  },true);
})();
</script>`;
      html = html.replace(new RegExp("</head>", "i"), etfRouter + "\\n</head>");
    }

    // Update the existing stock-search button label to include ETFs on localized homepages.
    // Keep one button only; do not add a second control or change page layout.
    if (["/", "/us", "/fr", "/es", "/de", "/ar"].includes(pagePath) && !html.includes("tf-stock-etf-button-label-v1")) {
      const buttonCopy = {
        en: "CHECK STOCK / ETF →",
        fr: "VÉRIFIER ACTION / FNB →",
        es: "CONSULTAR ACCIÓN / ETF →",
        de: "AKTIE / ETF PRÜFEN →",
        ar: "افحص الأسهم / ETF ←"
      };
      const locale = pagePath === "/fr" ? "fr" : pagePath === "/es" ? "es" : pagePath === "/de" ? "de" : pagePath === "/ar" ? "ar" : "en";
      const labelScript = `<script id="tf-stock-etf-button-label-v1">
(function(){
  var label=${JSON.stringify(buttonCopy[locale])};
  function updateButtonLabels(){
    document.querySelectorAll('#tf-company-quick-form,#tf-fr-company-form,#tf-fr-company-start-form,#stock-check-entry').forEach(function(form){
      var button=form.querySelector('button[type="submit"],#tf-company-submit');
      if(!button||button.getAttribute('data-tf-stock-etf-label')===label)return;
      button.textContent=label;
      button.setAttribute('data-tf-stock-etf-label',label);
    });
  }
  function watchForms(){
    updateButtonLabels();
    if(!document.body||!window.MutationObserver)return;
    var observer=new MutationObserver(updateButtonLabels);
    observer.observe(document.body,{childList:true,subtree:true});
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',watchForms,{once:true});
  else watchForms();
})();
</script>`;
      html = html.replace(new RegExp("</body>", "i"), labelScript + "</body>");
    }
    if (["/", "/fr", "/es", "/de", "/us"].includes(pagePath) && !/\bdata-site-advertising=/i.test(html.slice(0, html.indexOf(">") + 1))) {
      html = html.replace(/<html\b/i, '<html data-site-advertising="true"');
    }
    if (["/", "/de", "/us"].includes(pagePath)) {
      html = html.replace(/<html\b/i, '<html data-site-impact="true"');
    }


    // Add a restrained gold edge glow to the Check Any Stock input on every localized homepage.
    // The slow, low-intensity pulse keeps the field noticeable without distracting from the page.
    if (["/", "/fr", "/es", "/de", "/us", "/ar"].includes(pagePath) && !html.includes("tf-check-stock-gold-glow-v1")) {
      const goldInputStyle = `<style id="tf-check-stock-gold-glow-v1">
.tf-company-quick-form input[type="search"]{
  border:1.5px solid #d6a83f!important;
  box-shadow:0 0 0 1px rgba(232,190,83,.28),0 0 9px rgba(224,174,55,.34),inset 0 0 0 1px rgba(255,245,205,.35)!important;
  animation:tfStockGoldGlow 4.8s ease-in-out infinite;
  transition:border-color .25s ease,box-shadow .25s ease;
}
.tf-company-quick-form input[type="search"]:focus{
  border-color:#f0c65b!important;
  box-shadow:0 0 0 2px rgba(232,190,83,.22),0 0 13px rgba(224,174,55,.48),inset 0 0 0 1px rgba(255,245,205,.5)!important;
  outline:none;
}
@keyframes tfStockGoldGlow{
  0%,100%{box-shadow:0 0 0 1px rgba(232,190,83,.22),0 0 7px rgba(224,174,55,.25),inset 0 0 0 1px rgba(255,245,205,.3)}
  50%{box-shadow:0 0 0 1.5px rgba(232,190,83,.38),0 0 11px rgba(224,174,55,.4),inset 0 0 0 1px rgba(255,245,205,.42)}
}
@media(prefers-reduced-motion:reduce){.tf-company-quick-form input[type="search"]{animation:none}}
</style>`;
      html = html.replace(/<\/head>/i, goldInputStyle + "\n</head>");
    }

    // Show the Ask Trader welcome bubble on the six localized homepages only.
    const homepagePaths = ["/", "/us", "/fr", "/es", "/de", "/ar"];
    if (homepagePaths.includes(pagePath) && pagePath !== "/us" && !html.includes("tf-ask-trader-welcome-v1")) {
      const locale = pagePath === "/fr" ? "fr" : pagePath === "/es" ? "es" : pagePath === "/de" ? "de" : pagePath === "/ar" ? "ar" : "en";
      const copy = {
        en: { title: "What would you like to do next?", intro: "Choose where you'd like to start. You can explore everything at your own pace.", stock: "Check a stock", growth: "Explore Growth Sectors", research: "Advanced Research", ask: "Ask Trader", sub: "Here to help you explore" },
        fr: { title: "Que souhaitez-vous faire ensuite ?", intro: "Choisissez par où commencer. Explorez à votre rythme.", stock: "Vérifier une action", growth: "Explorer les secteurs de croissance", research: "Recherche avancée", ask: "Ask Trader", sub: "Là pour vous guider" },
        es: { title: "¿Qué te gustaría hacer ahora?", intro: "Elige por dónde empezar. Explora a tu propio ritmo.", stock: "Consultar una acción", growth: "Explorar sectores de crecimiento", research: "Investigación avanzada", ask: "Ask Trader", sub: "Aquí para ayudarte" },
        de: { title: "Was möchten Sie als Nächstes tun?", intro: "Wählen Sie Ihren Einstieg und entdecken Sie alles in Ihrem eigenen Tempo.", stock: "Aktie prüfen", growth: "Wachstumssektoren entdecken", research: "Erweiterte Recherche", ask: "Ask Trader", sub: "Wir helfen Ihnen beim Einstieg" },
        ar: { title: "ماذا تريد أن تفعل بعد ذلك؟", intro: "اختر من أين تريد البدء واستكشف الموقع بالوتيرة التي تناسبك.", stock: "ابحث عن سهم", growth: "استكشف قطاعات النمو", research: "بحث متقدم", ask: "Ask Trader", sub: "نحن هنا لمساعدتك" }
      }[locale];
      const welcomeStyle = `
<style id="tf-ask-trader-welcome-style-v1">
#tf-ask-trader-welcome-v1{position:fixed;right:24px;bottom:22px;z-index:99990;width:min(365px,calc(100vw - 28px));font-family:inherit;color:#173454}
#tf-ask-trader-welcome-v1[dir="rtl"]{right:auto;left:24px}
#tf-ask-trader-welcome-v1 .tf-at-bubble{background:#fff;border:1px solid #cbd9e8;border-radius:18px;padding:18px;box-shadow:0 16px 48px #071a3330;position:relative;transform-origin:88% 100%;animation:tfAtPop .5s cubic-bezier(.2,.9,.25,1.15) both;margin-bottom:12px}
#tf-ask-trader-welcome-v1 .tf-at-bubble:after{content:"";position:absolute;right:30px;bottom:-9px;width:17px;height:17px;background:#fff;border-right:1px solid #cbd9e8;border-bottom:1px solid #cbd9e8;transform:rotate(45deg)}
#tf-ask-trader-welcome-v1[dir="rtl"] .tf-at-bubble:after{right:auto;left:30px}
#tf-ask-trader-welcome-v1 .tf-at-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px}
#tf-ask-trader-welcome-v1 .tf-at-head strong{font-size:16px;line-height:1.3;color:#142a45}
#tf-ask-trader-welcome-v1 .tf-at-close{border:0;border-radius:50%;width:27px;height:27px;background:#eef3f8;color:#52657b;font-size:18px;cursor:pointer;flex:0 0 27px}
#tf-ask-trader-welcome-v1 p{margin:0 0 13px;color:#5d6c7d;font-size:13px;line-height:1.45}
#tf-ask-trader-welcome-v1 .tf-at-choices{display:grid;gap:8px}
#tf-ask-trader-welcome-v1 .tf-at-choice{display:flex;align-items:center;justify-content:space-between;gap:10px;width:100%;padding:11px 12px;border:1px solid #dce6f1;border-radius:11px;background:#f7faff;color:#173454;text-align:start;font-family:inherit;font-size:14px;font-weight:700;line-height:1.35;cursor:pointer;transition:background .18s,border-color .18s,transform .18s}
#tf-ask-trader-welcome-v1 .tf-at-choice:hover{background:#eaf3ff;border-color:#8bb9e8;transform:translateX(-2px)}
#tf-ask-trader-welcome-v1 .tf-at-choice span:last-child{font-size:20px;color:#2879c8}
#tf-ask-trader-welcome-v1 .tf-at-launch{background:#102b4b;color:#fff;border:1px solid #31577f;border-radius:15px;padding:10px 15px;box-shadow:0 8px 25px #06132644;font-weight:850;display:flex;align-items:center;gap:10px;cursor:pointer;margin-inline-start:auto}
#tf-ask-trader-welcome-v1 .tf-at-icon{width:36px;height:36px;border-radius:50%;background:#2879c8;display:grid;place-items:center;font-size:19px;color:#fff}
#tf-ask-trader-welcome-v1 .tf-at-launch small{display:block;color:#c8d7ec;font-weight:500;font-size:11px}
#tf-ask-trader-welcome-v1.tf-at-closed .tf-at-bubble{display:none}
#tf-ask-trader-welcome-v1.tf-at-closed .tf-at-bubble{animation:none}
@keyframes tfAtPop{from{opacity:0;transform:translateY(12px) scale(.94)}to{opacity:1;transform:translateY(0) scale(1)}}
@media(max-width:760px){#tf-ask-trader-welcome-v1{right:12px;bottom:12px;width:min(365px,calc(100vw - 24px))}#tf-ask-trader-welcome-v1[dir="rtl"]{right:auto;left:12px}}
@media(prefers-reduced-motion:reduce){#tf-ask-trader-welcome-v1 *{animation:none!important;transition:none!important}}
</style>`;
      html = html.replace(/<\/head>/i, welcomeStyle + "\\n</head>");
      const welcomeMarkup = `
<div id="tf-ask-trader-welcome-v1" ${locale === "ar" ? 'dir="rtl"' : ""} aria-label="Ask Trader welcome">
  <div class="tf-at-bubble" role="dialog" aria-label="${copy.title}">
    <div class="tf-at-head"><strong>${copy.title}</strong><button class="tf-at-close" type="button" aria-label="Close">×</button></div>
    <p>${copy.intro}</p>
    <div class="tf-at-choices">
      <button class="tf-at-choice" type="button" data-target="stock"><span>${copy.stock}</span><span>›</span></button>
      <button class="tf-at-choice" type="button" data-target="growth"><span>${copy.growth}</span><span>›</span></button>
      <button class="tf-at-choice" type="button" data-target="research"><span>${copy.research}</span><span>›</span></button>
    </div>
  </div>
  <button class="tf-at-launch" type="button"><span class="tf-at-icon">✦</span><span>${copy.ask}<small>${copy.sub}</small></span></button>
</div>
<script id="tf-ask-trader-welcome-script">
(function(){
 const root=document.getElementById("tf-ask-trader-welcome-v1");if(!root)return;
 const bubble=root.querySelector(".tf-at-bubble"),launch=root.querySelector(".tf-at-launch");
 function close(){root.classList.add("tf-at-closed");launch.setAttribute("aria-expanded","false")}
 function open(){root.classList.remove("tf-at-closed");launch.setAttribute("aria-expanded","true")}
 root.querySelector(".tf-at-close").addEventListener("click",close);
 launch.addEventListener("click",()=>root.classList.contains("tf-at-closed")?open():close());
 root.querySelectorAll(".tf-at-choice").forEach(btn=>btn.addEventListener("click",()=>{
   const key=btn.dataset.target;
   const selectors=key==="stock"?["#quick-stock-lookup","#stock-check-entry","#quick-stock-lookup","#sp-terminal-market"]:key==="growth"?["#growth-sectors","#growth-sectors-section","#tf-growth-sectors-nav","[id*=growth-sector]"]:["#market-terminal","#sp-terminal-market","#stockpilot-free-tools"];
   let target=null;for(const sel of selectors){target=document.querySelector(sel);if(target)break}
   if(target){target.scrollIntoView({behavior:"smooth",block:"start"});close()}
 }));
})();
</script>`;
      html = html.replace(/<\/body>/i, welcomeMarkup + "\\n</body>");
    }

    // The standalone calendar page has been retired; do not serve a separate product page.
    if (url.pathname === "/calendar" || url.pathname.startsWith("/calendar/")) {
      return new Response("This page has been retired.", {
        status: 410,
        headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" }
      });
    }

    // Add the direct calendar checkout link to each page's existing header/navigation.
    if (!html.includes("tf-sitewide-calendar-nav-v1")) {
      const calendarNavScript = `<script id="tf-sitewide-calendar-nav-v1">
(function () {
  var nav = document.querySelector(".navlinks");
  var target = nav || document.querySelector("header, .top, .page-header, .header, .topbar");
  if (!target) return;
  var lang = (document.documentElement.getAttribute("lang") || "en").toLowerCase();
  var labels = {
    fr: "ACHETEZ VOTRE CALENDRIER",
    es: "COMPRA TU CALENDARIO",
    de: "KALENDER KAUFEN",
    ar: "اشترِ تقويمك",
    en: "BUY YOUR CALENDAR"
  };
  var key = lang.indexOf("fr") === 0 ? "fr" :
    lang.indexOf("es") === 0 ? "es" :
    lang.indexOf("de") === 0 ? "de" :
    lang.indexOf("ar") === 0 ? "ar" : "en";
  var link = target.querySelector("a.tf-calendar-nav-link");
  if (!link) {
    link = document.createElement("a");
    link.className = "tf-calendar-nav-link";
    if (nav) {
      var appLink = nav.querySelector("a.nav-cta");
      if (appLink) nav.insertBefore(link, appLink);
      else nav.appendChild(link);
    } else {
      target.appendChild(link);
    }
  }
  link.href = "https://www.paypal.com/ncp/payment/2DJ9HSJEXKXQ8";
  link.textContent = labels[key];
  link.setAttribute("aria-label", labels[key]);
  link.setAttribute("rel", "noopener noreferrer");
  link.style.cssText = "display:inline-flex;align-items:center;justify-content:center;margin:6px 8px;padding:7px 11px;border:1px solid #d6ad55;border-radius:7px;color:#d6ad55!important;text-decoration:none;font:800 12px Arial,sans-serif;white-space:nowrap";
})();
</script>`;
      html = html.replace(/<\\/body>/i, calendarNavScript + "\\n</body>");
    }

    // Render a dedicated ETF analysis workspace when the ETF-aware search routes here.
    if (["/", "/us", "/fr", "/es", "/de", "/ar"].includes(pagePath) && !html.includes("tf-etf-analysis-workspace-v1")) {
      const etfAnalysis = `<script id="tf-etf-analysis-workspace-v1">
(function(){
  var params=new URLSearchParams(location.search);
  if(params.get('assetType')!=='etf')return;
  var raw=params.get('symbol')||'',parts=raw.split(':'),exchange=(parts.shift()||'ARCA').toUpperCase(),ticker=parts.join(':').toUpperCase();
  if(!ticker)return;
  var panel=document.getElementById('sp-terminal-tool-panel-3');
  if(!panel)return;
  var tabs=document.querySelector('#market-terminal [data-sp-tool="3"]');
  if(tabs)tabs.click();
  var host=document.createElement('section');host.id='tf-etf-analysis-panel';host.style.cssText='margin:14px 0;padding:16px;border:1px solid #8baac7;border-radius:12px;background:#f5f9fe;color:#142a43';
  var title=document.createElement('h3');title.textContent='ETF ANALYSIS · '+ticker;title.style.cssText='margin:0 0 6px;font-size:18px;color:#123451';
  var intro=document.createElement('p');intro.textContent='Dedicated fund research for '+exchange+':'+ticker+'. Quote and chart data may be delayed; fund-specific facts should be checked against the issuer’s latest documents.';intro.style.cssText='margin:0 0 12px;line-height:1.45;font-size:13px';
  var quote=document.createElement('div');quote.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px;margin:10px 0 14px';
  var chart=document.createElement('div');chart.style.cssText='height:360px;min-height:300px;border:1px solid #c8d7e7;border-radius:9px;overflow:hidden;background:#fff';
  var research=document.createElement('div');research.style.cssText='display:flex;flex-wrap:wrap;gap:8px;margin-top:12px';
  var note=document.createElement('p');note.textContent='Fund research checklist: holdings and concentration · sector allocation · expense ratio · assets under management · NAV versus market price · distributions and yield · performance and risk. These values are not guessed or filled with stale estimates; verify them in the linked fund documents.';note.style.cssText='font-size:12px;line-height:1.5;color:#40556c;margin:12px 0 0';
  function link(label,url){var a=document.createElement('a');a.href=url;a.target='_blank';a.rel='noopener noreferrer';a.textContent=label;a.style.cssText='display:inline-flex;padding:9px 11px;border:1px solid #9bb2c9;border-radius:8px;background:#fff;color:#16456d;font-size:12px;font-weight:800;text-decoration:none';return a;}
  research.append(link('ETF.com fund profile','https://www.etf.com/'+encodeURIComponent(ticker)),link('Yahoo Finance fund profile','https://finance.yahoo.com/quote/'+encodeURIComponent(ticker)+'/profile/'),link('TradingView ETF overview','https://www.tradingview.com/symbols/'+encodeURIComponent(exchange)+ '-'+encodeURIComponent(ticker)+'/'));
  host.append(title,intro,quote,chart,research,note);
  var facts=panel.querySelector('#sp-terminal-company-facts');if(facts)facts.insertAdjacentElement('afterend',host);else panel.append(host);
  var metricNames=['LATEST PRICE','DAY CHANGE','VOLUME','QUOTE TIME'];
  function metric(k,v){var box=document.createElement('div');box.style.cssText='padding:10px;border:1px solid #d3e0ed;border-radius:8px;background:#fff';var small=document.createElement('small');small.textContent=k;small.style.cssText='display:block;font-size:10px;font-weight:800;color:#60758b';var strong=document.createElement('strong');strong.textContent=v;strong.style.cssText='display:block;margin-top:4px;font-size:14px;color:#153b5c';box.append(small,strong);return box;}
  quote.append(metric('FUND SYMBOL',exchange+':'+ticker));
  var apiExchange=exchange==='ARCA'?'AMEX':exchange;
  var url=new URL('https://stockpilot-lookup.midochamass6699.workers.dev/');url.searchParams.set('action','quote');url.searchParams.set('symbol',ticker);url.searchParams.set('exchange',apiExchange);
  fetch(url.toString()).then(function(r){if(!r.ok)throw Error('Quote endpoint unavailable');return r.json();}).then(function(q){
    if(q.status==='error'||q.code||!Number.isFinite(Number(q.close)))throw Error(q.message||'No quote available');
    quote.append(metric('LATEST PRICE',(q.currency||'USD')+' '+Number(q.close).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:4})));
    var change=q.percent_change??q.change_percent;
    quote.append(metric('DAY CHANGE',Number.isFinite(Number(change))?Number(change).toFixed(2)+'%':'Not supplied by quote provider'));
    quote.append(metric('VOLUME',Number.isFinite(Number(q.volume))?Number(q.volume).toLocaleString():'Not supplied by quote provider'));
    quote.append(metric('QUOTE TIME',q.datetime|| (q.last_quote_at?new Date(Number(q.last_quote_at)*1000).toLocaleString():'Not supplied')));
  }).catch(function(error){quote.append(metric('LIVE QUOTE','Unavailable: '+String(error.message||error)));});
  var box=document.createElement('div');box.className='tradingview-widget-container';box.style.cssText='height:100%;width:100%';
  var widget=document.createElement('div');widget.className='tradingview-widget-container__widget';widget.style.cssText='height:calc(100% - 32px);width:100%';box.append(widget);
  var attribution=document.createElement('div');attribution.style.cssText='font-size:10px;padding:5px;text-align:center';var attributionLink=document.createElement('a');attributionLink.href='https://www.tradingview.com/';attributionLink.target='_blank';attributionLink.rel='noopener noreferrer';attributionLink.textContent='Chart by TradingView';attribution.append(attributionLink);box.append(attribution);
  var script=document.createElement('script');script.async=true;script.src='https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js';script.textContent=JSON.stringify({autosize:true,symbol:(exchange==='ARCA'?'AMEX':exchange)+':'+ticker,interval:'D',timezone:'Etc/UTC',theme:'light',style:'1',locale:'en',allow_symbol_change:false,calendar:false,support_host:'https://www.tradingview.com'});box.append(script);chart.append(box);
  panel.scrollIntoView({behavior:'smooth',block:'start'});
})();
</script>`;
      html = html.replace(new RegExp("</body>", "i"), etfAnalysis + "\\n</body>");
    }

    // Add Statcounter to every HTML page served by this Pages Worker.
    // Existing page-level copies are left untouched to prevent duplicate tracking.
    if (!html.includes("sc_project=13368384")) {
      const statcounterCode = `<!-- Default Statcounter code for technofront https://technofront.org -->
<script type="text/javascript">
var sc_project=13368384;
var sc_invisible=1;
var sc_security="58d29d99";
</script>
<script type="text/javascript"
src="https://secure.statcounter.com/counter/counter.js" async></script>
<noscript><div class="statcounter"><a title="Web Analytics"
href="https://statcounter.com/" target="_blank"><img class="statcounter"
src="https://c.statcounter.com/13368384/0/58d29d99/1/" alt="Web Analytics"
referrerPolicy="no-referrer-when-downgrade"></a></div></noscript>
<!-- End of Statcounter Code -->`;
      html = html.replace(/<\/body>/i, statcounterCode + "\n</body>");
    }

    // The homepage HTML owns the single centered visitor counter.
    // Avoid injecting a second header/mobile counter.
    // Add one shared BLOG link to the primary navigation in every language edition.
    // The label stays BLOG across locales, as requested; the page URL is language-neutral.
    if (!html.includes("tf-blog-nav-link-v1")) {
      const blogNavScript = `<script id="tf-blog-nav-link-v1">
(function(){
  function addBlogLink(){
    document.querySelectorAll(".navlinks").forEach(function(nav){
      if(nav.querySelector('a[href="/blog/"]')) return;
      var link=document.createElement("a");
      link.href="/blog/";
      link.textContent="BLOG";
      nav.appendChild(link);
    });
  }
  if(document.readyState==="loading") document.addEventListener("DOMContentLoaded",addBlogLink,{once:true});
  else addBlogLink();
})();
</script>`;
      html = html.replace(/<\\/head>/i, blogNavScript + "\\n</head>");
    }

    const headers = new Headers(response.headers);
    headers.delete("content-length");
    headers.delete("content-encoding");
    headers.delete("etag");
    return new Response(html, { status: response.status, statusText: response.statusText, headers });
  }
};