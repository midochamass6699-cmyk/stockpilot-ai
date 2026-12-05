/**
 * StockPilot AI country edition router + shared visitor counter.
 *
 * Cloudflare Worker route: technofront.org/*
 * D1 binding required on THIS Worker: VISITOR_DB
 */
const COOKIE_NAME = "sp_country_choice";

function readCookie(header, name) {
  if (!header) return "";
  const prefix = name + "=";
  const entry = header.split(";").map(part => part.trim()).find(part => part.startsWith(prefix));
  if (!entry) return "";
  try { return decodeURIComponent(entry.slice(prefix.length)); }
  catch { return ""; }
}

function json(data, status = 200) {
  return Response.json(data, {
    status,
    headers: { "Cache-Control": "no-store, no-cache, must-revalidate", "X-Content-Type-Options": "nosniff" }
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // The country-router Worker receives this route before the Pages project.
    // Serve the counter here so /api/visitor-number is not sent to the static origin.
    if (url.pathname === "/api/visitor-number") {
      if (request.method !== "GET") {
        return new Response("Method not allowed", { status: 405, headers: { "Allow": "GET" } });
      }
      if (!env.VISITOR_DB) return json({ error: "Visitor counter database binding is missing on the country-router Worker." }, 503);
      try {
        const row = await env.VISITOR_DB
          .prepare("UPDATE visitor_counter SET value = value + 1 WHERE id = 1 RETURNING value")
          .first();
        if (!row) return json({ error: "Visitor counter table is not initialized." }, 503);
        return json({ visitorNumber: row.value });
      } catch {
        return json({ error: "Visitor counter database error." }, 503);
      }
    }

    if (url.hostname !== "technofront.org" && url.hostname !== "www.technofront.org") {
      return fetch(request);
    }

    // Normalize language homepages to their trailing-slash canonical URLs.
    // Keep the query string and use a permanent redirect for search engines.
    if (url.pathname === "/fr" || url.pathname === "/es") {
      url.pathname += "/";
      return Response.redirect(url.toString(), 301);
    }

    // Only route the Canadian/US root homepage by visitor country.
    if (url.pathname === "/" || url.pathname === "/index.html") {
      const savedChoice = readCookie(request.headers.get("Cookie"), COOKIE_NAME);
      const detectedCountry = request.cf && request.cf.country;
      let edition = "";

      // A visitor's explicit edition choice always wins over geolocation.
      // Canada defaults to the Canadian English homepage, including Quebec.
      // French remains available through the FR language link.
      if (savedChoice === "ca" || savedChoice === "us") {
        edition = savedChoice;
      } else if (detectedCountry === "US") {
        edition = "us";
      } else if (detectedCountry === "CA") {
        edition = "ca";
      }

      if (edition) {
        const destination = edition === "us" ? "/us/" : edition === "fr" ? "/fr/" : "/";
        if (url.pathname !== destination) {
          url.pathname = destination;
          return Response.redirect(url.toString(), 302);
        }
      }
    }

    const response = await fetch(request);
    const contentType = response.headers.get("content-type") || "";
    if (!response.ok || !contentType.includes("text/html")) return response;
    let html = await response.text();

    // Apply one shared visual theme to every public HTML page.
    // Preview mockups are intentionally excluded; page copy, layout and scripts remain untouched.
    if (!/^\/(?:design-preview|preview|preview-phone)(?:\.html)?\/?$/i.test(url.pathname) && !url.pathname.startsWith("/app/") && !html.includes("technofront-theme.css")) {
      html = html.replace(/<\/head>/i, '<link rel="stylesheet" href="/assets/technofront-theme.css?v=20261130c">\n</head>');
    }

    const pagePath = url.pathname.replace(/index\.html$/i, "").replace(/\/$/, "") || "/";
    // Animate a restrained golden highlight travelling around the Check Any Stock input on every language homepage.
    if (["/", "/fr", "/es", "/de", "/us", "/ar"].includes(pagePath) && !html.includes("tf-check-stock-gold-flow-v2")) {
      const goldInputStyle = `<style id="tf-check-stock-gold-flow-v2">
@property --tf-stock-gold-angle {
  syntax: "<angle>";
  inherits: false;
  initial-value: 0deg;
}
.tf-company-quick-form input{
  position:relative;
  border:2px solid transparent!important;
  border-radius:7px!important;
  background:
    linear-gradient(#fff,#fff) padding-box,
    conic-gradient(from var(--tf-stock-gold-angle),
      #c9972e 0deg,
      #c9972e 235deg,
      rgba(255,232,166,.18) 258deg,
      #fff1b8 278deg,
      #e6b94f 294deg,
      #c9972e 315deg,
      #c9972e 360deg) border-box!important;
  box-shadow:0 0 5px rgba(218,169,58,.18),0 0 10px rgba(218,169,58,.10)!important;
  animation:tfStockGoldFlow 5.5s linear infinite;
  transition:box-shadow .25s ease,border-color .25s ease;
}
.tf-company-quick-form input:focus{
  box-shadow:0 0 7px rgba(226,181,75,.28),0 0 14px rgba(226,181,75,.18)!important;
  outline:none;
}
@keyframes tfStockGoldFlow {
  to { --tf-stock-gold-angle: 360deg; }
}
@media(prefers-reduced-motion:reduce){
  .tf-company-quick-form input{animation:none}
}
</style>`;
      html = html.replace(/<\/head>/i, goldInputStyle + "\n</head>");
    }

    // Add BLOG to the primary navigation on every language homepage.
    // This is the active Wrangler Worker entrypoint for technofront.org.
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

    // Add Statcounter to every HTML page served by this domain.
    // Keep existing page-level copies, and avoid adding a duplicate tracker.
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

    // Label the existing homepage stock-check button for both stocks and ETFs.
    // This is the active Wrangler entrypoint (cloudflare/country-router.js).
    if (["/", "/fr", "/es", "/de", "/us", "/ar"].includes(pagePath)) {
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
  var locale=${JSON.stringify(locale)};
  var etfLabel=({en:"CHECK ETF →",fr:"VÉRIFIER FNB →",es:"CONSULTAR ETF →",de:"ETF PRÜFEN →",ar:"افحص ETF ←"})[locale] || "CHECK ETF →";
  function updateButtonLabels(){
    document.querySelectorAll('.tf-company-quick-form,#tf-company-quick-form,#tf-fr-company-form,#tf-fr-company-start-form,#stock-check-entry').forEach(function(form){
      var button=form.querySelector('button[type="submit"],#tf-company-submit');
      if(!button)return;
      if(button.getAttribute('data-tf-stock-etf-label')!==label){
        button.textContent=label;
        button.setAttribute('data-tf-stock-etf-label',label);
      }
      if(!form.querySelector('[data-tf-etf-submit]')){
        var etf=button.cloneNode(false);
        etf.removeAttribute('id');
        etf.type='submit';
        etf.textContent=etfLabel;
        etf.setAttribute('data-tf-etf-submit','1');
        etf.addEventListener('click',function(){form.setAttribute('data-tf-lookup-mode','etf');});
        var holder=button.parentNode;
        if(holder===form){
          holder=document.createElement('div');
          holder.className='tf-stock-submit-row';
          holder.style.cssText='display:flex;align-items:stretch;gap:8px;width:100%;';
          form.insertBefore(holder,button);
          holder.appendChild(button);
        }else{
          holder.style.display='flex';
          holder.style.alignItems='stretch';
          holder.style.gap='8px';
          holder.style.width='100%';
        }
        button.style.flex='1 1 0';
        button.style.minWidth='0';
        etf.style.flex='1 1 0';
        etf.style.minWidth='0';
        holder.insertBefore(etf,button.nextSibling);
      }
    });
  }
  function start(){
    updateButtonLabels();
    if(document.body && window.MutationObserver){
      new MutationObserver(updateButtonLabels).observe(document.body,{childList:true,subtree:true});
    }
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});
  else start();
})();
</script>`;
      html = html.replace(/<\/body>/i, labelScript + "\n</body>");
    }

    // Populate the existing visitor counter only on the language homepages.
    // Do not create a second counter beside the language selector.
    if (["/", "/fr", "/es", "/de", "/us"].includes(pagePath)) {
      const visitorCounterScript = '<script id="tf-visitor-counter-script">(function(){var el=document.getElementById("tf-visitor-counter");if(!el)return;fetch("/api/visitor-number",{cache:"no-store",credentials:"same-origin"}).then(function(r){if(!r.ok)throw new Error("counter unavailable");return r.json()}).then(function(data){var n=Number(data&&data.visitorNumber);if(Number.isSafeInteger(n)&&n>0){el.textContent="YOU ARE VISITOR NUMBER "+n.toLocaleString("en-CA")}else{throw new Error("invalid counter value")}}).catch(function(){el.textContent="VISITOR COUNT UNAVAILABLE"})})();</script>';
      html = html.replace("</body>", visitorCounterScript + "</body>");
    }

    const headers = new Headers(response.headers);
    headers.delete("content-length");
    headers.delete("content-encoding");
    headers.delete("etag");
    return new Response(html, { status: response.status, statusText: response.statusText, headers });
  }
};
