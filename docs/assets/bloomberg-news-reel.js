(function(){
  'use strict';
  const banner=document.getElementById('free-right-banner');
  const viewport=banner&&banner.querySelector('.tf-edge-viewport');
  if(!viewport||viewport.dataset.bloombergReady==='1')return;
  viewport.dataset.bloombergReady='1';
  const fr=(document.documentElement.lang||'').toLowerCase().startsWith('fr');
  const words=fr?{kicker:'Bloomberg · marchés',tag:'À LA UNE',loading:'Les titres Bloomberg se mettent à jour…',read:'Lire chez Bloomberg',source:'Source : Bloomberg Markets'}:{kicker:'Bloomberg · Markets',tag:'TOP STORY',loading:'Refreshing Bloomberg headlines…',read:'Read at Bloomberg',source:'Source: Bloomberg Markets'};
  const feed='https://www.bloomberg.com/markets';
  const esc=s=>String(s||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const safeUrl=s=>{try{const u=new URL(s);return /^https?:$/.test(u.protocol)&&/(^|\.)bloomberg\.com$/i.test(u.hostname)?u.href:feed}catch(e){return feed}};
  const host=document.createElement('div');host.className='tf-bloomberg-reel';
  host.innerHTML='<div class="tf-bloomberg-kicker"><span><i class="tf-bloomberg-dot"></i>'+words.kicker+'</span><span>' + (fr?'MISE À JOUR AUTO':'AUTO UPDATING') + '</span></div><div class="tf-bloomberg-fallback">'+words.loading+'</div><div class="tf-bloomberg-bottom"><span>'+words.source+'</span><a href="'+feed+'" target="_blank" rel="noopener noreferrer">'+words.read+'</a></div>';
  viewport.replaceChildren(host);
  let stories=[],index=0,timer=0;
  function show(){
    if(!stories.length)return;
    const item=stories[index%stories.length],slide=document.createElement('div');slide.className='tf-bloomberg-slide is-entering';
    const tag=document.createElement('div');tag.className='tf-bloomberg-tag';tag.textContent=words.tag;
    const link=document.createElement('a');link.className='tf-bloomberg-headline';link.href=safeUrl(item.url);link.target='_blank';link.rel='noopener noreferrer';link.textContent=item.title;
    const date=document.createElement('div');date.className='tf-bloomberg-date';date.textContent=item.published||'Bloomberg Markets';
    const progress=document.createElement('div');progress.className='tf-bloomberg-progress';const bar=document.createElement('span');progress.append(bar);
    slide.append(tag,link,date,progress);
    const old=host.querySelector('.tf-bloomberg-fallback,.tf-bloomberg-slide');if(old)old.replaceWith(slide);else host.insertBefore(slide,host.lastElementChild);
    index=(index+1)%stories.length;clearTimeout(timer);if(stories.length>1)timer=setTimeout(show,7000);
  }
  fetch('/data/news.json?bloomberg='+Date.now(),{cache:'no-store'}).then(r=>{if(!r.ok)throw Error('news cache unavailable');return r.json()}).then(data=>{
    const rows=data&&data.sections&&data.sections.bloomberg;if(!Array.isArray(rows)||!rows.length)throw Error('Bloomberg feed is refreshing');
    stories=rows.filter(x=>x&&typeof x.title==='string'&&x.title.trim()).slice(0,20);if(!stories.length)throw Error('No Bloomberg headlines');show();
  }).catch(()=>{const fallback=document.createElement('a');fallback.className='tf-bloomberg-fallback';fallback.href=feed;fallback.target='_blank';fallback.rel='noopener noreferrer';fallback.textContent=fr?'Ouvrir les dernières actualités de Bloomberg Markets':'Open the latest Bloomberg Markets headlines';const old=host.querySelector('.tf-bloomberg-fallback');if(old)old.replaceWith(fallback)});
})();