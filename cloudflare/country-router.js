const STATIC_PATHS=new Set(["/","/index.html","/fr","/fr/","/fr/index.html","/favicon.svg","/robots.txt","/sitemap.xml","/404.html"]);
function withSecurityHeaders(res){
 const h=new Headers(res.headers);
 h.set("X-Content-Type-Options","nosniff");
 h.set("Referrer-Policy","strict-origin-when-cross-origin");
 h.set("Permissions-Policy","camera=(), microphone=(), geolocation=()");
 h.set("Cache-Control",h.get("Content-Type")?.includes("text/html")?"no-cache":"public, max-age=300");
 return new Response(res.body,{status:res.status,statusText:res.statusText,headers:h});
}
function isLegacyFinancePath(path){
 return path==="/blog"||path.startsWith("/blog/")||
        path==="/app"||path.startsWith("/app/")||
        path==="/experts-exchange.html";
}
export default {
 async fetch(request){
  const url=new URL(request.url);
  if(url.hostname==="www.technofront.org"){url.hostname="technofront.org";return Response.redirect(url.toString(),301);}
  if(url.hostname!=="technofront.org")return new Response("Not found",{status:404});
  if(isLegacyFinancePath(url.pathname))return Response.redirect("https://technofront.org/",301);
  if(url.pathname==="/fr")return Response.redirect("https://technofront.org/fr/",301);
  if(url.pathname==="/api/health"&&request.method==="GET")return new Response(JSON.stringify({ok:true,service:"TechnoFront Security",time:new Date().toISOString()}),{headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store"}});
  if(url.pathname.startsWith("/api/"))return new Response(JSON.stringify({error:"Not found"}),{status:404,headers:{"Content-Type":"application/json; charset=utf-8"}});
  if(!STATIC_PATHS.has(url.pathname)||request.method!=="GET")return new Response("This page has been retired.",{status:410,headers:{"Content-Type":"text/plain; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});
  try{return withSecurityHeaders(await fetch(request));}
  catch{return new Response("The website origin is temporarily unavailable.",{status:502});}
 }
};
