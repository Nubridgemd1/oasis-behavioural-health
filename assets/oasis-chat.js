/* Oasis Behavioral Health — visitor chat widget with automated FAQ.
   Visitors get instant answers to common questions (no details needed), and
   can leave their name + email to reach a real person. Conversations are
   saved to the practice's own Supabase store (via OasisSync, the same table
   the site already uses) and appear in Admin -> Website Chats for a reply.
   No data leaves the practice's own store. Load AFTER oasis-sync.js +
   oasis-data.js on public pages. */
(function(){
  if(window.__oasisChat) return; window.__oasisChat = true;

  var TID_KEY='oasis_chat_tid';
  var tid=null; try{ tid=localStorage.getItem(TID_KEY); }catch(e){}
  var thread=null, pollTimer=null, preMsgs=[], cfg={};

  var FAQ=[
    {q:'Do you take my insurance?',a:'We are in-network with Aetna, Cigna / Evernorth, Optum and UnitedHealthcare, with Blue Cross Blue Shield of Texas, Humana, Molina and Behavioral Health Systems in progress. Tell us your plan when you book and we will verify your benefits for free.'},
    {q:'How much is a visit?',a:'Initial consultation is $220 and follow-up visits are $175 (self-pay). We also accept most insurance plus HSA/FSA, and a sliding scale is available.'},
    {q:'How do I book an appointment?',a:'Tap "Book Now" at the top of the page, choose Initial Consultation or Follow-Up, and send your request. Prefer to talk first? Leave your name and email below and we will reach out.'},
    {q:'Where are you located?',a:'Care is 100% online (telehealth). We serve all of Texas, plus Washington, New York and New Mexico.'},
    {q:'What do you treat?',a:'Anxiety, depression, ADHD, trauma/PTSD, bipolar and mood disorders, OCD, and more — with thoughtful, collaborative medication management.'},
    {q:'Is it private?',a:'Yes — visits are confidential, secure and HIPAA-conscious. If you are in crisis, call or text 988 any time.'}
  ];

  var css=''+
  '.ochat-btn{position:fixed;right:20px;bottom:20px;z-index:2147483000;display:flex;align-items:center;gap:9px;'+
    'background:linear-gradient(135deg,#1a73b5,#2ba6da);color:#fff;border:none;border-radius:40px;'+
    'padding:13px 19px 13px 15px;font-family:Montserrat,Arial,sans-serif;font-size:14.5px;font-weight:700;'+
    'cursor:pointer;box-shadow:0 10px 28px rgba(20,66,95,.34);transition:.2s}'+
  '.ochat-btn:hover{transform:translateY(-2px);box-shadow:0 14px 32px rgba(20,66,95,.42)}'+
  '.ochat-btn svg{width:22px;height:22px;flex:none}'+
  '.ochat-btn .dot{position:absolute;top:-3px;right:-3px;width:14px;height:14px;border-radius:50%;background:#e8584f;border:2px solid #fff;display:none}'+
  '.ochat-btn.has-reply .dot{display:block}'+
  '@media(max-width:560px){.ochat-btn{right:14px;bottom:14px;padding:12px 16px 12px 13px;font-size:13.5px}}'+
  '.ochat-panel{position:fixed;right:20px;bottom:20px;z-index:2147483001;width:360px;max-width:calc(100vw - 28px);'+
    'height:560px;max-height:calc(100vh - 36px);background:#fff;border-radius:18px;overflow:hidden;display:none;'+
    'flex-direction:column;box-shadow:0 24px 70px rgba(10,30,45,.4);font-family:Montserrat,Arial,sans-serif}'+
  '.ochat-panel.show{display:flex;animation:ochat-pop .22s ease}'+
  '@keyframes ochat-pop{from{transform:translateY(16px);opacity:0}to{transform:none;opacity:1}}'+
  '.ochat-head{background:linear-gradient(135deg,#17463f,#123a34);color:#fff;padding:16px 18px;display:flex;align-items:center;gap:11px}'+
  '.ochat-head .av{width:40px;height:40px;border-radius:50%;background:rgba(255,255,255,.16);display:flex;align-items:center;justify-content:center;font-size:20px;flex:none}'+
  '.ochat-head .ht{font-weight:700;font-size:15.5px;line-height:1.2}'+
  '.ochat-head .hs{font-size:12px;color:#cfe3da;margin-top:1px}'+
  '.ochat-head .x{margin-left:auto;background:none;border:none;color:#fff;font-size:24px;cursor:pointer;line-height:1;opacity:.85}'+
  '.ochat-head .x:hover{opacity:1}'+
  '.ochat-body{flex:1;overflow-y:auto;padding:16px;background:#f3f8fb;display:flex;flex-direction:column;gap:10px}'+
  '.ochat-msg{max-width:84%;padding:10px 13px;border-radius:14px;font-size:14px;line-height:1.5;white-space:pre-wrap;word-wrap:break-word}'+
  '.ochat-msg.them{background:#fff;color:#1d3a34;border:1px solid #e0ebf1;align-self:flex-start;border-bottom-left-radius:4px}'+
  '.ochat-msg.me{background:#1a73b5;color:#fff;align-self:flex-end;border-bottom-right-radius:4px}'+
  '.ochat-msg .mt{display:block;font-size:10.5px;opacity:.6;margin-top:4px}'+
  '.ochat-intro{background:#fff;border:1px solid #e0ebf1;border-radius:14px;padding:14px;font-size:13.5px;color:#4a5f6a;line-height:1.55}'+
  '.ochat-faq{display:flex;flex-wrap:wrap;gap:7px}'+
  '.ochat-faq button{background:#eaf4fb;border:1px solid #cfe4f3;color:#155a86;font-family:inherit;font-size:12.5px;font-weight:600;'+
    'padding:8px 12px;border-radius:16px;cursor:pointer;text-align:left;transition:.15s}'+
  '.ochat-faq button:hover{background:#1a73b5;color:#fff;border-color:#1a73b5}'+
  '.ochat-foot{border-top:1px solid #e6eef3;background:#fff;padding:11px}'+
  '.ochat-gate .fr{display:flex;flex-direction:column;gap:8px}'+
  '.ochat-gate input,.ochat-gate textarea,.ochat-reply textarea{width:100%;font-family:inherit;font-size:14px;padding:10px 12px;border:1px solid #d7e3ec;border-radius:10px;color:#1d3a34;resize:none}'+
  '.ochat-gate input:focus,.ochat-gate textarea:focus,.ochat-reply textarea:focus{outline:none;border-color:#1a73b5}'+
  '.ochat-send{background:linear-gradient(135deg,#1a73b5,#2ba6da);color:#fff;border:none;border-radius:10px;padding:11px;font-weight:700;font-size:14px;cursor:pointer;font-family:inherit}'+
  '.ochat-send:hover{filter:brightness(1.05)}'+
  '.ochat-reply{display:flex;gap:8px;align-items:flex-end}'+
  '.ochat-reply textarea{flex:1;max-height:96px}'+
  '.ochat-reply button{flex:none;width:44px;height:44px;border-radius:12px;border:none;background:linear-gradient(135deg,#1a73b5,#2ba6da);color:#fff;font-size:18px;cursor:pointer}'+
  '.ochat-note{font-size:11.5px;color:#7d94a2;text-align:center;margin-top:7px}'+
  '.ochat-divider{display:flex;align-items:center;gap:8px;color:#9fb3c1;font-size:11px;letter-spacing:.08em;text-transform:uppercase;margin:4px 0}'+
  '.ochat-divider:before,.ochat-divider:after{content:"";flex:1;height:1px;background:#e0ebf1}';

  function injectCss(){ var s=document.createElement('style'); s.textContent=css; document.head.appendChild(s); }
  function el(tag,cls,html){ var e=document.createElement(tag); if(cls)e.className=cls; if(html!=null)e.innerHTML=html; return e; }
  function esc(s){ return String(s==null?'':s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];}); }
  function timeStr(iso){ try{ return new Date(iso).toLocaleString([], {month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}); }catch(e){ return ''; } }

  var btn, panel, bodyEl, footEl, headSub;

  function build(){
    injectCss();
    btn=el('button','ochat-btn','<span class="dot"></span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.38 8.38 0 0 1-8.5 8.5 8.4 8.4 0 0 1-4-1L3 20l1.1-4.5A8.38 8.38 0 0 1 3 11.5 8.5 8.5 0 0 1 11.5 3 8.5 8.5 0 0 1 21 11.5z"/></svg><span>Chat with us</span>');
    btn.setAttribute('aria-label','Open chat'); btn.onclick=open;
    document.body.appendChild(btn);
    panel=el('div','ochat-panel');
    panel.innerHTML=
      '<div class="ochat-head"><div class="av">&#128172;</div><div><div class="ht">Oasis Behavioral Health</div><div class="hs" id="ochatSub">We&rsquo;re here to help</div></div><button class="x" aria-label="Close">&times;</button></div>'+
      '<div class="ochat-body" id="ochatBody"></div>'+
      '<div class="ochat-foot" id="ochatFoot"></div>';
    document.body.appendChild(panel);
    panel.querySelector('.x').onclick=close;
    bodyEl=panel.querySelector('#ochatBody'); footEl=panel.querySelector('#ochatFoot'); headSub=panel.querySelector('#ochatSub');
    if(window.OasisSync && OasisSync.getConfig){ OasisSync.getConfig().then(function(c){ if(c){ cfg=c; patchFaqFromCfg(); } }); }
  }
  function patchFaqFromCfg(){
    var cp=cfg.consultPrice||'220', fp=cfg.followupPrice||'175';
    FAQ[1].a='Initial consultation is $'+cp+' and follow-up visits are $'+fp+' (self-pay). We also accept most insurance plus HSA/FSA, and a sliding scale is available.';
  }

  function open(){ panel.classList.add('show'); btn.style.display='none'; btn.classList.remove('has-reply');
    if(tid){ loadThread(true); startPoll(); } else { renderGate(); } }
  function close(){ panel.classList.remove('show'); btn.style.display='flex'; if(pollTimer){ clearInterval(pollTimer); pollTimer=null; } }

  function renderGate(){
    headSub.textContent='Ask us anything';
    var html='<div class="ochat-intro">&#128075; Hi! Tap a question below for a quick answer, or leave your name and email and a member of our team will get back to you.</div>';
    preMsgs.forEach(function(m){ html+='<div class="ochat-msg '+(m.bot?'them':'me')+'">'+esc(m.text)+(m.bot?'<span class="mt">Oasis Assistant</span>':'')+'</div>'; });
    html+='<div class="ochat-faq">'+FAQ.map(function(f,i){ return '<button onclick="window.__ochatFaq('+i+')">'+esc(f.q)+'</button>'; }).join('')+'</div>';
    bodyEl.className='ochat-body'; bodyEl.innerHTML=html; bodyEl.scrollTop=bodyEl.scrollHeight;
    footEl.className='ochat-foot ochat-gate';
    footEl.innerHTML='<div class="ochat-divider">Talk to a person</div><div class="fr">'+
      '<input id="ochatName" placeholder="Your name" autocomplete="name">'+
      '<input id="ochatEmail" type="email" placeholder="Your email" autocomplete="email">'+
      '<textarea id="ochatMsg" rows="2" placeholder="How can we help?"></textarea>'+
      '<button class="ochat-send" id="ochatStart">Start chat</button>'+
      '<div class="ochat-note">We use your email only to reply to you.</div></div>';
    footEl.querySelector('#ochatStart').onclick=startChat;
  }
  window.__ochatFaq=function(i){ var f=FAQ[i]; if(!f) return; preMsgs.push({text:f.q}); preMsgs.push({text:f.a,bot:true});
    if(preMsgs.length>12) preMsgs=preMsgs.slice(-12); renderGate(); };

  function startChat(){
    var name=(document.getElementById('ochatName').value||'').trim();
    var email=(document.getElementById('ochatEmail').value||'').trim();
    var msg=(document.getElementById('ochatMsg').value||'').trim();
    if(!name){ document.getElementById('ochatName').focus(); return; }
    if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)){ document.getElementById('ochatEmail').focus(); return; }
    if(!msg){ document.getElementById('ochatMsg').focus(); return; }
    var now=new Date().toISOString();
    var id='c'+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
    var msgs=[];
    preMsgs.forEach(function(m){ msgs.push({from:m.bot?'admin':'visitor',text:m.text,at:now,bot:!!m.bot}); });
    msgs.push({from:'visitor',text:msg,at:now});
    thread={ id:id, name:name, email:email, page:(location.pathname.split('/').pop()||'index.html'), created:now, updated:now, messages:msgs };
    tid=id; try{ localStorage.setItem(TID_KEY,id); }catch(e){}
    var b=document.getElementById('ochatStart'); if(b){ b.textContent='Sending…'; b.disabled=true; }
    saveNewThread(thread).then(function(){ renderConversation(); startPoll(); });
  }

  function saveNewThread(t){ if(!(window.OasisSync && OasisSync.get && OasisSync.set)) return Promise.resolve();
    return OasisSync.get('chats').then(function(arr){ arr=Array.isArray(arr)?arr:[]; arr.push(t); return OasisSync.set('chats',arr); }).catch(function(){}); }
  function appendVisitorMsg(text){ var at=new Date().toISOString();
    if(thread){ thread.messages.push({from:'visitor',text:text,at:at}); thread.updated=at; }
    if(!(window.OasisSync && OasisSync.get && OasisSync.set)) return Promise.resolve();
    return OasisSync.get('chats').then(function(arr){ arr=Array.isArray(arr)?arr:[];
      for(var i=0;i<arr.length;i++){ if(arr[i].id===tid){ arr[i].messages=arr[i].messages||[]; arr[i].messages.push({from:'visitor',text:text,at:at}); arr[i].updated=at; break; } }
      return OasisSync.set('chats',arr); }).catch(function(){}); }

  function loadThread(scroll){ if(!(window.OasisSync && OasisSync.get)){ renderGate(); return; }
    OasisSync.get('chats').then(function(arr){ arr=Array.isArray(arr)?arr:[]; var found=null;
      for(var i=0;i<arr.length;i++){ if(arr[i].id===tid){ found=arr[i]; break; } }
      if(!found){ tid=null; try{localStorage.removeItem(TID_KEY);}catch(e){} preMsgs=[]; renderGate(); return; }
      thread=found; renderConversation(scroll);
    }).catch(function(){ if(thread) renderConversation(scroll); else renderGate(); }); }

  function renderConversation(scroll){
    headSub.textContent='Usually replies within a day';
    bodyEl.className='ochat-body';
    var html='<div class="ochat-intro">Hi '+esc((thread.name||'').split(' ')[0])+' &mdash; thanks for reaching out. We&rsquo;ll reply right here.</div>';
    (thread.messages||[]).forEach(function(m){ var side=(m.from==='admin')?'them':'me';
      var who=(m.from==='admin')?(m.bot?'Oasis Assistant':'Oasis &middot; '):'';
      html+='<div class="ochat-msg '+side+'">'+esc(m.text)+'<span class="mt">'+who+timeStr(m.at)+'</span></div>'; });
    bodyEl.innerHTML=html;
    footEl.className='ochat-foot ochat-reply';
    footEl.innerHTML='<textarea id="ochatInput" rows="1" placeholder="Type a message…"></textarea><button id="ochatSendBtn" aria-label="Send">&#10148;</button>';
    var input=footEl.querySelector('#ochatInput');
    footEl.querySelector('#ochatSendBtn').onclick=sendReply;
    input.addEventListener('keydown',function(e){ if(e.key==='Enter'&&!e.shiftKey){ e.preventDefault(); sendReply(); } });
    input.addEventListener('input',function(){ this.style.height='auto'; this.style.height=Math.min(this.scrollHeight,96)+'px'; });
    if(scroll!==false) bodyEl.scrollTop=bodyEl.scrollHeight;
    markSeen();
  }
  function sendReply(){ var input=document.getElementById('ochatInput'); if(!input) return; var text=(input.value||'').trim(); if(!text) return;
    input.value=''; input.style.height='auto'; appendVisitorMsg(text).then(function(){ renderConversation(); }); }

  function startPoll(){ if(pollTimer) clearInterval(pollTimer);
    pollTimer=setInterval(function(){ if(panel.classList.contains('show')) loadThread(false); }, 12000); }

  function seenKey(){ return 'oasis_chat_seen_'+tid; }
  function markSeen(){ try{ localStorage.setItem(seenKey(), String((thread.messages||[]).length)); }catch(e){} }
  function checkUnread(){ if(!tid || !(window.OasisSync && OasisSync.get)) return;
    OasisSync.get('chats').then(function(arr){ arr=Array.isArray(arr)?arr:[];
      for(var i=0;i<arr.length;i++){ if(arr[i].id===tid){ var msgs=arr[i].messages||[]; var last=msgs[msgs.length-1];
        var seen=0; try{ seen=parseInt(localStorage.getItem(seenKey())||'0',10); }catch(e){}
        if(msgs.length>seen && last && last.from==='admin' && !last.bot && btn && panel && !panel.classList.contains('show')){ btn.classList.add('has-reply'); } return; } }
    }).catch(function(){}); }

  function init(){ build();
    try{ var k='oasis_tracked_'+(location.pathname.split('/').pop()||'index.html');
      if(!sessionStorage.getItem(k) && window.OasisSync && OasisSync.trackVisit){ OasisSync.trackVisit(); sessionStorage.setItem(k,'1'); } }catch(e){}
    if(tid) checkUnread();
  }
  if(document.readyState==='loading'){ document.addEventListener('DOMContentLoaded',init); } else { init(); }
})();
