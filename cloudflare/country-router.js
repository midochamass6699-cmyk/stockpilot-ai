/**
 * StockPilot AI country edition router + shared visitor counter.
 *
 * Cloudflare Worker route: technofront.org/*
 * D1 binding required on THIS Worker: VISITOR_DB
 */
const COOKIE_NAME = "sp_country_choice";

async function blogHash(value) {
  const bytes = new TextEncoder().encode("technofront-blog-rate-v1:" + value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, "0")).join("");
}

function blogJson(data, status = 200) {
  return Response.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store, no-cache, must-revalidate",
      "X-Content-Type-Options": "nosniff"
    }
  });
}

async function handleBlogApi(request, env, url) {
  if (!env.VISITOR_DB) return blogJson({ error: "Blog database is not configured." }, 503);
  const db = env.VISITOR_DB;
  const admin = url.pathname === "/api/blog/moderation";
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: { "Allow": "GET, POST, OPTIONS" } });

  if (admin) {
    const expected = env.BLOG_ADMIN_TOKEN;
    const supplied = (request.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    if (!expected || supplied.length !== expected.length || supplied !== expected) {
      return blogJson({ error: "Unauthorized." }, 401);
    }
    if (request.method === "GET") {
      const rows = await db.prepare(
        "SELECT id, article_id, parent_id, nickname, body, created_at FROM blog_comments WHERE status = 'pending' ORDER BY created_at ASC LIMIT 100"
      ).all();
      return blogJson({ comments: rows.results || [] });
    }
    if (request.method === "POST") {
      let data;
      try { data = await request.json(); } catch { return blogJson({ error: "Invalid JSON." }, 400); }
      const id = Number(data.id);
      const action = data.action;
      if (!Number.isSafeInteger(id) || id < 1 || !["approve", "reject"].includes(action)) {
        return blogJson({ error: "Invalid moderation request." }, 400);
      }
      const result = await db.prepare(
        "UPDATE blog_comments SET status = ? WHERE id = ? AND status = 'pending'"
      ).bind(action === "approve" ? "approved" : "rejected", id).run();
      return blogJson({ updated: result.meta?.changes || 0 });
    }
    return blogJson({ error: "Method not allowed." }, 405);
  }

  if (request.method === "GET") {
    const article = (url.searchParams.get("article") || "").toLowerCase();
    if (!/^[a-z0-9][a-z0-9/_-]{0,119}$/.test(article)) return blogJson({ error: "Invalid article identifier." }, 400);
    const rows = await db.prepare(
      "SELECT id, parent_id, nickname, body, created_at FROM blog_comments WHERE article_id = ? AND status = 'approved' ORDER BY created_at ASC LIMIT 100"
    ).bind(article).all();
    return blogJson({ comments: rows.results || [] });
  }

  if (request.method === "POST") {
    const origin = request.headers.get("Origin");
    if (origin !== url.origin) return blogJson({ error: "Request origin not allowed." }, 403);
    let data;
    try { data = await request.json(); } catch { return blogJson({ error: "Invalid JSON." }, 400); }
    if (typeof data.website === "string" && data.website.trim()) return blogJson({ received: true });
    const article = String(data.articleId || "").toLowerCase().trim();
    const nickname = String(data.nickname || "").trim().replace(/\s+/g, " ");
    const body = String(data.body || "").trim();
    const parentId = data.parentId == null ? null : Number(data.parentId);
    if (!/^[a-z0-9][a-z0-9/_-]{0,119}$/.test(article)) return blogJson({ error: "Invalid article identifier." }, 400);
    if (nickname.length < 2 || nickname.length > 30) return blogJson({ error: "Nickname must be 2–30 characters." }, 400);
    if (body.length < 3 || body.length > 1200) return blogJson({ error: "Comment must be 3–1,200 characters." }, 400);
    if (parentId !== null) {
      if (!Number.isSafeInteger(parentId) || parentId < 1) return blogJson({ error: "Invalid reply target." }, 400);
      const parent = await db.prepare(
        "SELECT id FROM blog_comments WHERE id = ? AND article_id = ? AND status = 'approved' AND parent_id IS NULL"
      ).bind(parentId, article).first();
      if (!parent) return blogJson({ error: "That comment is not available for replies." }, 400);
    }
    const ip = request.headers.get("CF-Connecting-IP") || "unknown";
    const ipHash = await blogHash(ip);
    const now = Math.floor(Date.now() / 1000);
    const limit = await db.prepare(
      "INSERT INTO blog_rate_limits (ip_hash, window_start, count) VALUES (?, ?, 1) " +
      "ON CONFLICT(ip_hash) DO UPDATE SET " +
      "count = CASE WHEN blog_rate_limits.window_start < ? THEN 1 ELSE blog_rate_limits.count + 1 END, " +
      "window_start = CASE WHEN blog_rate_limits.window_start < ? THEN ? ELSE blog_rate_limits.window_start END " +
      "RETURNING count"
    ).bind(ipHash, now, now - 3600, now - 3600, now).first();
    if (!limit || limit.count > 3) return blogJson({ error: "Please wait before submitting another comment. The limit is three per hour." }, 429);
    await db.prepare(
      "INSERT INTO blog_comments (article_id, parent_id, nickname, body, status, created_at, ip_hash) VALUES (?, ?, ?, ?, 'pending', ?, ?)"
    ).bind(article, parentId, nickname, body, now, ipHash).run();
    return blogJson({ received: true, message: "Thanks. Your comment is waiting for approval." }, 201);
  }
  return blogJson({ error: "Method not allowed." }, 405);
}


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

    if (url.pathname === "/api/blog/comments" || url.pathname === "/api/blog/moderation") {
      try { return await handleBlogApi(request, env, url); }
      catch { return blogJson({ error: "Blog service temporarily unavailable." }, 503); }
    }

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

    // Promote the separate security-camera service only on English and French homepages.
    // Other language editions and all existing stock-market sections remain unchanged.
    if ((pagePath === "/" || pagePath === "/fr") && !html.includes("tf-security-camera-promo-v1")) {
      const isFrench = pagePath === "/fr";
      const securityPromo = `<style id="tf-security-camera-promo-v1">
.tf-security-promo{background:linear-gradient(90deg,#102d3d,#123d43);border-bottom:1px solid #2b6b67;color:#f4fffc}
.tf-security-promo-inner{max-width:1180px;margin:auto;padding:10px 20px;display:flex;align-items:center;justify-content:center;gap:12px;flex-wrap:wrap;text-align:center;font:600 13px/1.4 Inter,Arial,sans-serif}
.tf-security-promo strong{color:#7df0ca}
.tf-security-promo a{display:inline-block;padding:5px 11px;border-radius:6px;background:#39d6a5;color:#06131b;text-decoration:none;font-weight:900}
@media(max-width:600px){.tf-security-promo-inner{padding:9px 12px;gap:7px;font-size:12px}}
</style>
<script>
(function(){
  var fr=${JSON.stringify(isFrench)};
  function addSecurityPromotion(){
    var nav=document.querySelector(".navlinks");
    if(nav && !nav.querySelector('a[href="/security-cameras/"]')){
      var link=document.createElement("a");
      link.href="/security-cameras/";
      link.textContent=fr?"CAMÉRAS DE SÉCURITÉ":"SECURITY CAMERAS";
      nav.appendChild(link);
    }
    if(document.querySelector(".tf-security-promo"))return;
    var header=document.querySelector("header.topbar");
    if(!header)return;
    var bar=document.createElement("div");
    bar.className="tf-security-promo";
    bar.innerHTML=fr
      ?'<div class="tf-security-promo-inner"><span><strong>Nouveau service :</strong> installation de caméras de sécurité à Montréal et Laval.</span><a href="/security-cameras/">En savoir plus</a></div>'
      :'<div class="tf-security-promo-inner"><span><strong>New service:</strong> security camera installation in Montréal and Laval.</span><a href="/security-cameras/">Learn more</a></div>';
    header.insertAdjacentElement("afterend",bar);
  }
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",addSecurityPromotion,{once:true});
  else addSecurityPromotion();
})();
</script>`;
      html = html.replace(/<\/head>/i, securityPromo + "\n</head>");
    }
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
      html = html.replace(/<\/head>/i, blogNavScript + "\n</head>");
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
