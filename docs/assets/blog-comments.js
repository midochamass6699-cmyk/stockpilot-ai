(function(){
  if(!/^\/blog(?:\/|$)/i.test(location.pathname))return;
  var main=document.querySelector('main')||document.body;
  var articleId=location.pathname.replace(/^\/blog\/?/,'').replace(/\/$/,'')||'blog-home';
  articleId=articleId.toLowerCase().replace(/[^a-z0-9/_-]/g,'-').slice(0,120);
  var section=document.createElement('section');
  section.id='tf-blog-comments';
  section.style.cssText='margin:28px 0 8px;padding:22px;background:#fff;border:1px solid #e8e1ce;border-radius:12px;color:#171717';
  section.innerHTML='<div style="display:flex;align-items:baseline;justify-content:space-between;gap:12px;flex-wrap:wrap"><h2 style="margin:0;font-size:24px">Join the conversation</h2><span style="font-size:12px;color:#686868">Respectful discussion is welcome</span></div><p style="margin:8px 0 16px;color:#555;font-size:14px">Share your thoughts or ask a question. Comments are reviewed before they appear publicly.</p><form id="tf-blog-comment-form" style="display:grid;gap:10px;max-width:720px"><label style="font-size:13px;font-weight:800">Nickname<input name="nickname" minlength="2" maxlength="30" required autocomplete="nickname" style="display:block;width:100%;margin-top:5px;padding:11px;border:1px solid #cfc8b8;border-radius:7px;font:inherit"></label><label style="font-size:13px;font-weight:800">Your comment<textarea name="body" minlength="3" maxlength="1200" required rows="4" style="display:block;width:100%;margin-top:5px;padding:11px;border:1px solid #cfc8b8;border-radius:7px;font:inherit;resize:vertical"></textarea></label><label aria-hidden="true" style="position:absolute;left:-10000px;width:1px;height:1px;overflow:hidden">Leave this field empty<input name="website" tabindex="-1" autocomplete="off"></label><button type="submit" style="justify-self:start;background:#101010;color:#ffd629;border:0;border-radius:7px;padding:11px 16px;font-weight:900;cursor:pointer">Submit comment</button><p id="tf-blog-comment-status" role="status" aria-live="polite" style="margin:0;font-size:13px;color:#555"></p></form><div style="height:1px;background:#e8e1ce;margin:20px 0"></div><h3 style="margin:0 0 12px;font-size:18px">Reader comments</h3><div id="tf-blog-comment-list" style="display:grid;gap:12px"><p style="margin:0;color:#686868;font-size:13px">Loading comments…</p></div>';
  main.appendChild(section);
  var form=section.querySelector('#tf-blog-comment-form'),list=section.querySelector('#tf-blog-comment-list'),status=section.querySelector('#tf-blog-comment-status');
  function node(tag,text,style){var el=document.createElement(tag);el.textContent=text;if(style)el.style.cssText=style;return el}
  function commentCard(c){
    var card=document.createElement('article');card.style.cssText='padding:13px;border:1px solid #e8e1ce;border-radius:9px;background:#fffdf7';
    var date=new Date(Number(c.created_at)*1000);
    card.append(node('strong',c.nickname,'font-size:14px'),node('time',isNaN(date.getTime())?'':date.toLocaleDateString(),'margin-left:9px;color:#777;font-size:11px'),node('p',c.body,'white-space:pre-wrap;overflow-wrap:anywhere;margin:8px 0 0;font-size:14px;line-height:1.55'));
    return card;
  }
  function showComments(rows){
    list.replaceChildren();
    if(!rows.length){list.append(node('p','No comments yet. Start the conversation.','margin:0;color:#686868;font-size:13px'));return}
    var roots=rows.filter(function(c){return !c.parent_id});
    roots.forEach(function(c){
      var card=commentCard(c);
      var reply=node('button','Reply','margin-top:9px;padding:5px 9px;border:1px solid #cfc8b8;border-radius:5px;background:#fff;font-weight:700;font-size:12px;cursor:pointer');
      reply.type='button';reply.addEventListener('click',function(){
        var old=card.querySelector('.tf-reply-form');if(old){old.remove();return}
        var rf=document.createElement('form');rf.className='tf-reply-form';rf.style.cssText='display:grid;gap:7px;margin-top:10px';
        rf.innerHTML='<input name="nickname" minlength="2" maxlength="30" required placeholder="Nickname" aria-label="Nickname" style="padding:9px;border:1px solid #cfc8b8;border-radius:6px"><textarea name="body" minlength="3" maxlength="1200" required rows="2" placeholder="Write a reply…" aria-label="Reply" style="padding:9px;border:1px solid #cfc8b8;border-radius:6px;font:inherit"></textarea><button style="justify-self:start;padding:7px 10px;border:0;border-radius:6px;background:#101010;color:#ffd629;font-weight:800">Submit reply</button><span role="status" style="font-size:12px"></span>';
        rf.addEventListener('submit',function(e){e.preventDefault();send(new FormData(rf),c.id,rf.querySelector('[role=status]'),rf.querySelector('button'));});
        card.append(rf);
      });
      card.append(reply);
      rows.filter(function(r){return Number(r.parent_id)===Number(c.id)}).forEach(function(r){var child=commentCard(r);child.style.margin='10px 0 0 18px';child.style.background='#fff';card.append(child)});
      list.append(card);
    });
  }
  function load(){fetch('/api/blog/comments?article='+encodeURIComponent(articleId),{cache:'no-store',credentials:'same-origin'}).then(function(r){if(!r.ok)throw Error();return r.json()}).then(function(d){showComments(d.comments||[])}).catch(function(){list.replaceChildren(node('p','Comments are temporarily unavailable. Please try again later.','margin:0;color:#686868;font-size:13px'))})}
  function send(data,parentId,target,button){
    button.disabled=true;target.textContent='Submitting…';
    fetch('/api/blog/comments',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({articleId:articleId,nickname:data.get('nickname'),body:data.get('body'),website:data.get('website')||'',parentId:parentId||null})})
    .then(function(r){return r.json().then(function(d){if(!r.ok)throw Error(d.error||'Could not submit comment.');return d})})
    .then(function(d){target.textContent=d.message||'Thanks. Your comment is waiting for approval.';if(target===status)form.reset();else target.closest('form').reset()})
    .catch(function(e){target.textContent=e.message||'Unable to submit right now.'})
    .finally(function(){button.disabled=false});
  }
  form.addEventListener('submit',function(e){e.preventDefault();send(new FormData(form),null,status,form.querySelector('button[type=submit]'))});
  load();
})();