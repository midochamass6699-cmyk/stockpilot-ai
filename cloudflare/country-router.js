const BOC = "https://www.bankofcanada.ca/valet/observations/";
const FRED = "https://fred.stlouisfed.org/graph/fredgraph.csv";
const DB = "VISITOR_DB";

const SERIES = [
  { key:"ca_policy", country:"CA", provider:"boc", id:"V39079", unit:"percent", category:"policy", frequency:{en:"Business daily",fr:"Quotidien ouvrable"}, label:{en:"Bank of Canada overnight target",fr:"Taux cible du financement à un jour"}, source:"Bank of Canada", url:"https://www.bankofcanada.ca/core-functions/monetary-policy/key-interest-rate/", threshold:0.10, weight:1.5 },
  { key:"ca_prime", country:"CA", provider:"boc", id:"V80691311", unit:"percent", category:"banking", frequency:{en:"Weekly",fr:"Hebdomadaire"}, label:{en:"Typical major-bank prime rate",fr:"Taux préférentiel typique des grandes banques"}, source:"Bank of Canada", url:"https://www.bankofcanada.ca/rates/banking-and-financial-statistics/posted-interest-rates-offered-by-chartered-banks/", threshold:0.05, weight:1.0, note:{en:"Typical posted rate from major banks; not a personal offer.",fr:"Taux affiché typique des grandes banques; ce n'est pas une offre personnelle."} },
  { key:"ca_mortgage_1y", country:"CA", provider:"boc", id:"V80691333", unit:"percent", category:"mortgage", frequency:{en:"Weekly",fr:"Hebdomadaire"}, label:{en:"1-year conventional mortgage posted rate",fr:"Taux hypothécaire conventionnel affiché sur 1 an"}, source:"Bank of Canada", url:"https://www.bankofcanada.ca/rates/banking-and-financial-statistics/posted-interest-rates-offered-by-chartered-banks/", threshold:0.05, weight:0.9, note:{en:"Typical posted rate from major banks; not a personal offer.",fr:"Taux affiché typique des grandes banques; ce n'est pas une offre personnelle."} },
  { key:"ca_mortgage_3y", country:"CA", provider:"boc", id:"V80691334", unit:"percent", category:"mortgage", frequency:{en:"Weekly",fr:"Hebdomadaire"}, label:{en:"3-year conventional mortgage posted rate",fr:"Taux hypothécaire conventionnel affiché sur 3 ans"}, source:"Bank of Canada", url:"https://www.bankofcanada.ca/rates/banking-and-financial-statistics/posted-interest-rates-offered-by-chartered-banks/", threshold:0.05, weight:1.0, note:{en:"Typical posted rate from major banks; not a personal offer.",fr:"Taux affiché typique des grandes banques; ce n'est pas une offre personnelle."} },
  { key:"ca_mortgage_5y", country:"CA", provider:"boc", id:"V80691335", unit:"percent", category:"mortgage", frequency:{en:"Weekly",fr:"Hebdomadaire"}, label:{en:"5-year conventional mortgage posted rate",fr:"Taux hypothécaire conventionnel affiché sur 5 ans"}, source:"Bank of Canada", url:"https://www.bankofcanada.ca/rates/banking-and-financial-statistics/posted-interest-rates-offered-by-chartered-banks/", threshold:0.05, weight:1.3, note:{en:"Typical posted rate from major banks; not a personal offer.",fr:"Taux affiché typique des grandes banques; ce n'est pas une offre personnelle."} },
  { key:"ca_gic_1y", country:"CA", provider:"boc", id:"V80691339", unit:"percent", category:"savings", frequency:{en:"Weekly",fr:"Hebdomadaire"}, label:{en:"Typical 1-year GIC posted rate",fr:"Taux affiché typique d'un CPG de 1 an"}, source:"Bank of Canada", url:"https://www.bankofcanada.ca/rates/banking-and-financial-statistics/posted-interest-rates-offered-by-chartered-banks/", threshold:0.05, weight:0.8 },
  { key:"ca_gic_3y", country:"CA", provider:"boc", id:"V80691340", unit:"percent", category:"savings", frequency:{en:"Weekly",fr:"Hebdomadaire"}, label:{en:"Typical 3-year GIC posted rate",fr:"Taux affiché typique d'un CPG de 3 ans"}, source:"Bank of Canada", url:"https://www.bankofcanada.ca/rates/banking-and-financial-statistics/posted-interest-rates-offered-by-chartered-banks/", threshold:0.05, weight:0.7 },
  { key:"ca_gic_5y", country:"CA", provider:"boc", id:"V80691341", unit:"percent", category:"savings", frequency:{en:"Weekly",fr:"Hebdomadaire"}, label:{en:"Typical 5-year GIC posted rate",fr:"Taux affiché typique d'un CPG de 5 ans"}, source:"Bank of Canada", url:"https://www.bankofcanada.ca/rates/banking-and-financial-statistics/posted-interest-rates-offered-by-chartered-banks/", threshold:0.05, weight:0.7 },
  { key:"ca_savings_100k", country:"CA", provider:"boc", id:"V80691337", unit:"percent", category:"savings", frequency:{en:"Weekly",fr:"Hebdomadaire"}, label:{en:"Daily-interest savings rate (balances over CAD $100,000)",fr:"Taux d'épargne à intérêt quotidien (soldes de plus de 100 000 $ CA)"}, source:"Bank of Canada", url:"https://www.bankofcanada.ca/rates/banking-and-financial-statistics/posted-interest-rates-offered-by-chartered-banks/", threshold:0.01, weight:0.3, note:{en:"Applies to balances over CAD $100,000; not a general consumer account offer.",fr:"S'applique aux soldes de plus de 100 000 $ CA; ce n'est pas une offre générale de compte d'épargne."} },
  { key:"ca_savings_nonchequable", country:"CA", provider:"boc", id:"V80691338", unit:"percent", category:"savings", frequency:{en:"Weekly",fr:"Hebdomadaire"}, label:{en:"Non-chequable savings deposit rate",fr:"Taux des dépôts d'épargne non transférables par chèque"}, source:"Bank of Canada", url:"https://www.bankofcanada.ca/rates/banking-and-financial-statistics/posted-interest-rates-offered-by-chartered-banks/", threshold:0.01, weight:0.3 },
  { key:"ca_usdcad", country:"CA", provider:"boc", id:"FXUSDCAD", unit:"CAD_per_USD", category:"currency", frequency:{en:"Business daily",fr:"Quotidien ouvrable"}, label:{en:"USD/CAD daily exchange rate",fr:"Taux de change quotidien USD/CAD"}, source:"Bank of Canada", url:"https://www.bankofcanada.ca/rates/exchange/daily-exchange-rates/", threshold:0.01, weight:0.55, note:{en:"Indicative daily average; not a customer transaction quote.",fr:"Moyenne quotidienne indicative; ce n'est pas un taux de transaction offert au client."} },
  { key:"us_effr", country:"US", provider:"fred", id:"DFF", unit:"percent", category:"policy", frequency:{en:"Daily",fr:"Quotidien"}, label:{en:"Effective federal funds rate",fr:"Taux effectif des fonds fédéraux"}, source:"Federal Reserve Board via FRED", url:"https://fred.stlouisfed.org/series/DFF", threshold:0.05, weight:1.5 },
  { key:"us_prime", country:"US", provider:"fred", id:"DPRIME", unit:"percent", category:"banking", frequency:{en:"Daily",fr:"Quotidien"}, label:{en:"U.S. bank prime loan rate",fr:"Taux préférentiel des banques américaines"}, source:"Federal Reserve Board via FRED", url:"https://fred.stlouisfed.org/series/DPRIME", threshold:0.05, weight:1.0 },
  { key:"us_treasury_10y", country:"US", provider:"fred", id:"DGS10", unit:"percent", category:"bond", frequency:{en:"Business daily",fr:"Quotidien ouvrable"}, label:{en:"U.S. 10-year Treasury yield",fr:"Rendement des bons du Trésor américain à 10 ans"}, source:"U.S. Treasury via FRED", url:"https://fred.stlouisfed.org/series/DGS10", threshold:0.05, weight:0.9 },
  { key:"us_mortgage_30y", country:"US", provider:"fred", id:"MORTGAGE30US", unit:"percent", category:"mortgage", frequency:{en:"Weekly",fr:"Hebdomadaire"}, label:{en:"U.S. 30-year fixed mortgage average",fr:"Moyenne hypothécaire américaine fixe sur 30 ans"}, source:"Freddie Mac PMMS via FRED", url:"https://www.freddiemac.com/pmms", threshold:0.05, weight:1.3, note:{en:"Weekly survey average; not a personal rate quote.",fr:"Moyenne d'enquête hebdomadaire; ce n'est pas une offre personnelle."} },
  { key:"us_mortgage_15y", country:"US", provider:"fred", id:"MORTGAGE15US", unit:"percent", category:"mortgage", frequency:{en:"Weekly",fr:"Hebdomadaire"}, label:{en:"U.S. 15-year fixed mortgage average",fr:"Moyenne hypothécaire américaine fixe sur 15 ans"}, source:"Freddie Mac PMMS via FRED", url:"https://www.freddiemac.com/pmms", threshold:0.05, weight:1.0, note:{en:"Weekly survey average; not a personal rate quote.",fr:"Moyenne d'enquête hebdomadaire; ce n'est pas une offre personnelle."} }
];

const LESSONS = [
  {category:"Banking",title_en:"APR and interest rate are not the same",title_fr:"Le TAP et le taux d'intérêt ne sont pas la même chose",body_en:"An interest rate describes the cost of borrowing principal. An annual percentage rate can include certain fees and offers a broader view of borrowing costs. Check which measure a lender is showing and what it includes.",body_fr:"Le taux d'intérêt décrit le coût d'emprunt du capital. Le taux annuel en pourcentage peut inclure certains frais et donne une vue plus large du coût d'emprunt. Vérifiez la mesure présentée par le prêteur et ce qu'elle comprend."},
  {category:"Mortgages",title_en:"Mortgage term versus amortization",title_fr:"Terme hypothécaire et amortissement",body_en:"The term is the length of the current mortgage contract. Amortization is the full schedule used to repay the mortgage. In Canada, a borrower may renew several terms before the amortization is complete.",body_fr:"Le terme est la durée du contrat hypothécaire actuel. L'amortissement est la période prévue pour rembourser entièrement l'hypothèque. Au Canada, un emprunteur peut renouveler plusieurs termes avant la fin de l'amortissement."},
  {category:"Savings",title_en:"How compound interest works",title_fr:"Comment fonctionne l'intérêt composé",body_en:"Compound interest can be earned on the original deposit and on previously earned interest. The result depends on the rate, compounding frequency, fees and how long the money remains deposited.",body_fr:"Les intérêts composés peuvent être gagnés sur le dépôt initial et sur les intérêts déjà accumulés. Le résultat dépend du taux, de la fréquence de capitalisation, des frais et de la durée du dépôt."},
  {category:"Banking",title_en:"Read an account fee schedule",title_fr:"Lire le barème des frais d'un compte",body_en:"Compare monthly fees, minimum-balance requirements, included transactions, ATM access, transfer rules and overdraft charges. A no-monthly-fee account can still have transaction or service charges.",body_fr:"Comparez les frais mensuels, les soldes minimums, les opérations incluses, l'accès aux guichets, les règles de virement et les frais de découvert. Un compte sans frais mensuels peut tout de même comporter des frais d'opération ou de service."},
  {category:"Credit",title_en:"Credit report versus credit score",title_fr:"Rapport de crédit et cote de crédit",body_en:"A credit report records credit accounts and payment history. A credit score is a number calculated from information in a credit file. Lenders may use additional criteria beyond a score when assessing an application.",body_fr:"Un dossier de crédit répertorie les comptes et l'historique des paiements. Une cote de crédit est un nombre calculé à partir des renseignements du dossier. Les prêteurs peuvent utiliser d'autres critères que la cote pour évaluer une demande."},
  {category:"Mortgages",title_en:"Fixed and variable mortgage rates",title_fr:"Taux hypothécaires fixes et variables",body_en:"A fixed rate is set for the agreed term. A variable rate can move according to the lender's benchmark and contract rules. Payment structures differ, so borrowers should read their contract rather than compare labels alone.",body_fr:"Un taux fixe est établi pour la durée convenue. Un taux variable peut évoluer selon le taux de référence du prêteur et les règles du contrat. Les structures de paiement diffèrent; il faut lire le contrat et ne pas comparer uniquement les intitulés."},
  {category:"Savings",title_en:"What a GIC tells you",title_fr:"Ce qu'un CPG vous indique",body_en:"A guaranteed investment certificate generally holds a deposit for a set term under stated conditions. Check whether it is redeemable, when interest is paid, the minimum deposit and applicable deposit-insurance limits.",body_fr:"Un certificat de placement garanti immobilise généralement un dépôt pour une durée déterminée, selon des conditions précises. Vérifiez s'il est rachetable, la date de versement des intérêts, le dépôt minimum et les limites de protection des dépôts."},
  {category:"Home buying",title_en:"A mortgage payment is not the full cost of owning a home",title_fr:"Le paiement hypothécaire n'est pas le coût total d'une propriété",body_en:"Homeownership can also involve property tax, insurance, utilities, maintenance, condo fees and closing costs. A realistic budget accounts for recurring expenses as well as the mortgage payment.",body_fr:"Être propriétaire peut aussi entraîner des taxes foncières, une assurance, des services publics, de l'entretien, des frais de copropriété et des frais de clôture. Un budget réaliste tient compte de ces dépenses en plus du paiement hypothécaire."},
  {category:"Banking",title_en:"What deposit insurance protects",title_fr:"Ce que l'assurance-dépôts protège",body_en:"Deposit insurance has eligibility rules, coverage categories and limits. In Canada, CDIC coverage applies to eligible deposits at member institutions. In the U.S., FDIC insurance has separate rules and limits. Check the official insurer for details.",body_fr:"L'assurance-dépôts est assujettie à des règles d'admissibilité, à des catégories de protection et à des plafonds. Au Canada, la protection de la SADC vise les dépôts admissibles dans les institutions membres. Aux États-Unis, la FDIC applique ses propres règles et limites."},
  {category:"Currency",title_en:"Why the USD/CAD exchange rate changes",title_fr:"Pourquoi le taux de change USD/CAD varie",body_en:"Exchange rates respond to many influences, including interest-rate expectations, economic data, commodity prices and market demand. A published daily average is a reference rate, not necessarily the rate a bank or card provider will offer.",body_fr:"Les taux de change réagissent à de nombreux facteurs, notamment les attentes relatives aux taux d'intérêt, les données économiques, les prix des matières premières et la demande. Une moyenne quotidienne publiée est un taux de référence, pas nécessairement celui offert par une banque ou un fournisseur de carte."},
  {category:"Mortgages",title_en:"A benchmark mortgage rate is not a personal quote",title_fr:"Un taux hypothécaire de référence n'est pas une offre personnelle",body_en:"Published mortgage benchmarks describe a market or lender group at a point in time. A personal quote can vary by credit profile, down payment, loan-to-value ratio, property, term, lender and other conditions.",body_fr:"Les taux hypothécaires de référence publiés décrivent un marché ou un groupe de prêteurs à un moment donné. Une offre personnelle peut varier selon le dossier de crédit, la mise de fonds, le ratio prêt-valeur, la propriété, le terme, le prêteur et d'autres conditions."},
  {category:"Banking",title_en:"Overdraft protection is not free money",title_fr:"La protection contre les découverts n'est pas de l'argent gratuit",body_en:"Overdraft services can involve interest, monthly fees or per-use charges. Read the account agreement and understand what happens when a payment is larger than the available balance.",body_fr:"Les services de protection contre les découverts peuvent entraîner des intérêts, des frais mensuels ou des frais par utilisation. Lisez la convention et comprenez ce qui se passe lorsqu'un paiement dépasse le solde disponible."}
];

function torontoDate() {
  const parts = new Intl.DateTimeFormat("en-CA",{timeZone:"America/Toronto",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date());
  const m = Object.fromEntries(parts.map(p=>[p.type,p.value]));
  return m.year+"-"+m.month+"-"+m.day;
}
function dayNum(d){return Math.floor(Date.parse(d+"T12:00:00Z")/86400000);}
function num(v){if(v===null||v===undefined||v===""||v===".")return null;const n=Number(v);return Number.isFinite(n)?n:null;}
async function initDb(env) {
  const db=env[DB];
  if(!db) throw new Error("D1 binding VISITOR_DB is missing.");
  await db.batch([
    db.prepare("CREATE TABLE IF NOT EXISTS finance_observations (country TEXT NOT NULL, metric_key TEXT NOT NULL, observation_date TEXT NOT NULL, value REAL NOT NULL, unit TEXT NOT NULL, label_en TEXT NOT NULL, label_fr TEXT NOT NULL, category TEXT NOT NULL, frequency_en TEXT NOT NULL, frequency_fr TEXT NOT NULL, source_name TEXT NOT NULL, source_url TEXT NOT NULL, fetched_at TEXT NOT NULL, PRIMARY KEY(metric_key, observation_date))"),
    db.prepare("CREATE INDEX IF NOT EXISTS idx_finance_observations_date ON finance_observations(metric_key, observation_date DESC)"),
    db.prepare("CREATE TABLE IF NOT EXISTS finance_refresh_runs (id INTEGER PRIMARY KEY AUTOINCREMENT, run_at TEXT NOT NULL, successful_series INTEGER NOT NULL, total_series INTEGER NOT NULL, details_json TEXT NOT NULL)")
  ]);
}
async function getBocRows(series) {
  const url=BOC+encodeURIComponent(series.id)+"/json?recent=15";
  const response=await fetch(url,{headers:{"Accept":"application/json"}});
  if(!response.ok) throw new Error("Bank of Canada "+series.id+" returned HTTP "+response.status);
  const json=await response.json();
  return (json.observations||[]).map(o=>({date:o.d,value:num(o[series.id]?.v)})).filter(o=>o.date&&o.value!==null);
}
function parseCsv(text,id) {
  const lines=text.trim().split(/\r?\n/);
  if(lines.length<2)return [];
  const headers=lines[0].replace(/^\uFEFF/,"").split(",").map(x=>x.replace(/^"|"$/g,"").trim());
  let di=headers.findIndex(h=>h.toLowerCase()==="observation_date"||h.toLowerCase()==="date");
  let vi=headers.findIndex(h=>h===id);
  if(vi<0)vi=headers.length-1;
  return lines.slice(1).map(line=>{
    const cols=line.split(",").map(x=>x.replace(/^"|"$/g,"").trim());
    return {date:cols[di>=0?di:0],value:num(cols[vi])};
  }).filter(x=>x.date&&x.value!==null);
}
async function getFredRows(series) {
  const since=new Date(Date.now()-100*86400000).toISOString().slice(0,10);
  const url=FRED+"?id="+encodeURIComponent(series.id)+"&cosd="+since;
  const response=await fetch(url,{headers:{"Accept":"text/csv"}});
  if(!response.ok)throw new Error("FRED "+series.id+" returned HTTP "+response.status);
  return parseCsv(await response.text(),series.id).slice(-25);
}
async function refreshAll(env) {
  await initDb(env);
  const db=env[DB], fetchedAt=new Date().toISOString();
  const results=await Promise.all(SERIES.map(async s=>{
    try{
      const rows=s.provider==="boc"?await getBocRows(s):await getFredRows(s);
      if(!rows.length)throw new Error("Source returned no valid observations.");
      const statements=rows.map(r=>db.prepare("INSERT INTO finance_observations(country,metric_key,observation_date,value,unit,label_en,label_fr,category,frequency_en,frequency_fr,source_name,source_url,fetched_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(metric_key,observation_date) DO UPDATE SET value=excluded.value,fetched_at=excluded.fetched_at,source_name=excluded.source_name,source_url=excluded.source_url")
        .bind(s.country,s.key,r.date,r.value,s.unit,s.label.en,s.label.fr,s.category,s.frequency.en,s.frequency.fr,s.source,s.url,fetchedAt));
      await db.batch(statements);
      return {key:s.key,ok:true,observations:rows.length,latest:rows[rows.length-1].date};
    }catch(error){return {key:s.key,ok:false,error:String(error.message||error)};}
  }));
  await db.prepare("INSERT INTO finance_refresh_runs(run_at,successful_series,total_series,details_json) VALUES(?,?,?,?)")
    .bind(fetchedAt,results.filter(r=>r.ok).length,SERIES.length,JSON.stringify(results)).run();
  return {runAt:fetchedAt,results};
}
async function latestRows(env) {
  const result=await env[DB].prepare("SELECT country,metric_key,observation_date,value,unit,label_en,label_fr,category,frequency_en,frequency_fr,source_name,source_url,fetched_at FROM finance_observations ORDER BY metric_key,observation_date DESC").all();
  const groups=new Map();
  for(const row of result.results||[]){
    if(!groups.has(row.metric_key))groups.set(row.metric_key,[]);
    if(groups.get(row.metric_key).length<2)groups.get(row.metric_key).push(row);
  }
  const out=[];
  for(const s of SERIES){
    const hist=groups.get(s.key)||[];
    if(!hist.length)continue;
    const a=hist[0],b=hist[1]||null;
    out.push({
      key:s.key,country:s.country,unit:s.unit,category:s.category,
      label:{en:s.label.en,fr:s.label.fr},
      frequency_label:s.frequency,
      value:Number(a.value),observation_date:a.observation_date,
      previous_value:b?Number(b.value):null,previous_date:b?.observation_date||null,
      delta:b?Number(a.value)-Number(b.value):null,
      source_name:s.source,source_url:s.url,note:s.note||null,
      fetched_at:a.fetched_at
    });
  }
  return out;
}
function selectFeature(metrics) {
  const today=torontoDate();
  const dow=new Date(today+"T12:00:00-05:00").getDay();
  const candidates=metrics.filter(m=>{
    const cfg=SERIES.find(s=>s.key===m.key);
    if(m.delta===null||Math.abs(m.delta)<cfg.threshold)return false;
    const age=dayNum(today)-dayNum(m.observation_date);
    if(age<0)return false;
    if(cfg.frequency.en==="Weekly")return age<=(dow===5?1:0);
    return age<=(dow===6?1:0);
  }).map(m=>{
    const cfg=SERIES.find(s=>s.key===m.key);
    return {...m,score:Math.abs(m.delta)/cfg.threshold*cfg.weight};
  }).sort((a,b)=>b.score-a.score);
  if(!candidates.length)return null;
  const m=candidates[0],fx=m.unit==="CAD_per_USD";
  const decimals=fx?4:2, change=(m.delta>0?"+":"")+m.delta.toFixed(decimals);
  return {
    type:"movement",category:m.country==="CA"?"Canada":"United States",
    title_en:m.label.en+" changed",
    title_fr:m.label.fr+" : variation observée",
    summary_en:"The latest published observation is "+m.value.toFixed(decimals)+(fx?" CAD per USD":"%")+", compared with "+m.previous_value.toFixed(decimals)+(fx?" CAD per USD":"%")+". The change is "+change+(fx?" CAD per USD":" percentage points")+". This is a published benchmark, not an offer to an individual customer.",
    summary_fr:"La dernière observation publiée est de "+m.value.toFixed(decimals)+(fx?" $ CA par $ US":" %")+", comparativement à "+m.previous_value.toFixed(decimals)+(fx?" $ CA par $ US":" %")+". La variation est de "+change+(fx?" $ CA par $ US":" points de pourcentage")+". Il s'agit d'un repère publié, et non d'une offre destinée à un client particulier.",
    observation_date:m.observation_date,source_url:m.source_url,metric_key:m.key
  };
}
function selectLesson() {
  const today=torontoDate(),index=((dayNum(today)%LESSONS.length)+LESSONS.length)%LESSONS.length;
  return LESSONS[index];
}
async function buildDashboard(env) {
  await initDb(env);
  let last=await env[DB].prepare("SELECT run_at,successful_series,total_series FROM finance_refresh_runs ORDER BY id DESC LIMIT 1").first();
  const stale=!last||Date.now()-Date.parse(last.run_at)>20*60*60*1000;
  let refresh=null;
  if(stale)refresh=await refreshAll(env);
  const metrics=await latestRows(env);
  last=await env[DB].prepare("SELECT run_at,successful_series,total_series FROM finance_refresh_runs ORDER BY id DESC LIMIT 1").first();
  const featured=selectFeature(metrics);
  const lesson=selectLesson();
  const chosen=featured||{
    type:"lesson",category:lesson.category,title_en:lesson.title_en,title_fr:lesson.title_fr,
    summary_en:lesson.body_en,summary_fr:lesson.body_fr,observation_date:null,source_url:null
  };
  return {
    date:torontoDate(),last_refresh:last?.run_at||null,
    refresh_status:last?last.successful_series+"/"+last.total_series+" data series checked":"No successful refresh yet",
    metrics,featured:chosen,lesson,
    disclaimer:"Published reference data only. Not an individualized financial offer or personalized advice."
  };
}
function response(data,status=200,headers={}) {
  const h=new Headers(headers);
  h.set("Content-Type","application/json; charset=utf-8");
  h.set("Cache-Control","no-store");
  h.set("X-Content-Type-Options","nosniff");
  return new Response(JSON.stringify(data),{status,headers:h});
}
const STATIC_PATHS=new Set(["/","/index.html","/fr","/fr/","/fr/index.html","/favicon.svg","/robots.txt","/sitemap.xml","/404.html"]);
function withSecurityHeaders(res) {
  const h=new Headers(res.headers);
  h.set("X-Content-Type-Options","nosniff");
  h.set("Referrer-Policy","strict-origin-when-cross-origin");
  h.set("Permissions-Policy","camera=(), microphone=(), geolocation=()");
  h.set("Cache-Control",h.get("Content-Type")?.includes("text/html")?"no-cache":"public, max-age=300");
  return new Response(res.body,{status:res.status,statusText:res.statusText,headers:h});
}
export default {
  async fetch(request,env) {
    const url=new URL(request.url);
    if(url.hostname==="www.technofront.org"){
      url.hostname="technofront.org";
      return Response.redirect(url.toString(),301);
    }
    if(url.hostname!=="technofront.org")return new Response("Not found",{status:404});
    if(url.pathname==="/fr")return Response.redirect("https://technofront.org/fr/",301);
    if(url.pathname==="/api/health"&&request.method==="GET")return response({ok:true,service:"Canada Finance Daily",time:new Date().toISOString()});
    if(url.pathname==="/api/dashboard"&&request.method==="GET"){
      try{return response(await buildDashboard(env));}
      catch(error){return response({error:"Data service temporarily unavailable",detail:String(error.message||error)},503);}
    }
    if(url.pathname.startsWith("/api/"))return response({error:"Not found"},404);
    if(!STATIC_PATHS.has(url.pathname)||request.method!=="GET")return new Response("This page has been retired.",{status:410,headers:{"Content-Type":"text/plain; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});
    try{return withSecurityHeaders(await fetch(request));}
    catch{return new Response("The website origin is temporarily unavailable.",{status:502});}
  },
  async scheduled(event,env,ctx){ctx.waitUntil(refreshAll(env));}
};
