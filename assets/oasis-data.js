/* Oasis Behavioral Health — chat + analytics data helpers.
   Extends window.OasisSync (from oasis-sync.js) using its public get/set,
   so all shared state lives in the same Supabase `site_content` table.
   Load this AFTER oasis-sync.js on every page (public site + admin). */
(function(){
  if(!window.OasisSync){ return; }
  var S = window.OasisSync;

  function uid(){ return 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2,7); }

  /* ---------- Website chat (visitor <-> admin) ----------
     'chats' = array of threads:
       { id, name, email, page, created, updated, messages:[{from,text,at}] } */
  function startChat(thread){
    return S.get('chats').then(function(arr){
      arr = Array.isArray(arr) ? arr : [];
      arr.push(thread);
      return S.set('chats', arr).then(function(){ return thread; });
    });
  }
  function addChatMessage(threadId, msg){
    return S.get('chats').then(function(arr){
      arr = Array.isArray(arr) ? arr : [];
      for(var i=0;i<arr.length;i++){
        if(arr[i].id===threadId){
          arr[i].messages = arr[i].messages || [];
          arr[i].messages.push(msg);
          arr[i].updated = new Date().toISOString();
          break;
        }
      }
      return S.set('chats', arr).then(function(){ return arr; });
    });
  }
  function getThread(threadId){
    return S.get('chats').then(function(arr){
      arr = Array.isArray(arr) ? arr : [];
      for(var i=0;i<arr.length;i++){ if(arr[i].id===threadId) return arr[i]; }
      return null;
    });
  }

  /* ---------- Visitor analytics (admin-only) ----------
     'analytics' = { total, unique, days:{'YYYY-MM-DD':n}, pages:{file:n}, refs:{host:n}, updated }
     trackVisit() is throttled by the caller to one count per page per session. */
  function trackVisit(){
    var isNew = false;
    try{
      var vid = localStorage.getItem('oasis_vid');
      if(!vid){ isNew = true; localStorage.setItem('oasis_vid','v'+Date.now().toString(36)+Math.random().toString(36).slice(2,7)); }
    }catch(e){}
    return S.get('analytics').then(function(a){
      a = (a && typeof a==='object') ? a : {};
      a.total = (a.total||0) + 1;
      if(isNew) a.unique = (a.unique||0) + 1;
      var d = new Date().toISOString().slice(0,10);
      a.days = a.days || {}; a.days[d] = (a.days[d]||0) + 1;
      var p = (location.pathname.split('/').pop() || 'index.html'); if(!p) p = 'index.html';
      a.pages = a.pages || {}; a.pages[p] = (a.pages[p]||0) + 1;
      try{
        if(document.referrer){
          var h = new URL(document.referrer).hostname.replace(/^www\./,'');
          if(h && h !== location.hostname.replace(/^www\./,'')){ a.refs = a.refs || {}; a.refs[h] = (a.refs[h]||0) + 1; }
        }
      }catch(e){}
      a.updated = new Date().toISOString();
      return S.set('analytics', a);
    });
  }

  S.uid = uid;
  S.startChat = startChat;
  S.addChatMessage = addChatMessage;
  S.getThread = getThread;
  S.getChats = function(){ return S.get('chats'); };
  S.setChats = function(v){ return S.set('chats', v); };
  S.trackVisit = trackVisit;
  S.getAnalytics = function(){ return S.get('analytics'); };
})();
