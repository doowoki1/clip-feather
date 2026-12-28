/* ClipFeather site extras: SW, settings memory, file notices, home filter. Plain JS. */
(function(){
'use strict';
var lang=(document.documentElement.lang||'ko').slice(0,2);
var L={
 ko:{mkv:'MKV는 브라우저에 따라 열리지 않을 수 있습니다. 안 열리면 MP4로 변환한 뒤 올려 주세요.',big:'큰 파일입니다. 처리가 오래 걸리거나 메모리 부족으로 실패할 수 있어 PC 사용을 권합니다. 긴 영상은 먼저 잘라 주세요.'},
 en:{mkv:'MKV may not open in every browser. If it fails, convert it to MP4 first.',big:'This is a large file. Processing may be slow or run out of memory — a PC is recommended. Trim long videos first.'},
 ja:{mkv:'MKVはブラウザによって開けない場合があります。開けない場合はMP4に変換してからお試しください。',big:'大きなファイルです。処理に時間がかかるかメモリ不足になる場合があるため、PCの使用をおすすめします。長い動画は先にカットしてください。'}
}[lang]||null;
/* Service Worker */
try{
  if('serviceWorker' in navigator){
    var me=document.querySelector('script[src$="assets/site-extra.js"]');
    var base=me?me.getAttribute('src').replace('assets/site-extra.js',''):'';
    navigator.serviceWorker.register(base+'sw.js').catch(function(){});
  }
}catch(e){}
/* Settings memory (select/number/range only, never files) */
try{
  var key='cf-settings:'+location.pathname;
  var saved={}; try{saved=JSON.parse(localStorage.getItem(key)||'{}')}catch(e){}
  var fields=document.querySelectorAll('select[id],input[type="number"][id],input[type="range"][id]');
  fields.forEach(function(f){
    if(saved[f.id]!=null && f.value!==String(saved[f.id])){ f.value=saved[f.id]; }
    var store=function(){ saved[f.id]=f.value; try{localStorage.setItem(key,JSON.stringify(saved))}catch(e){} };
    f.addEventListener('change',store); f.addEventListener('input',store);
    if(f.type==='range'&&!f.getAttribute('aria-label')) f.setAttribute('aria-label',f.id);
  });
}catch(e){}
/* MKV / large file notice */
document.querySelectorAll('input[type="file"]').forEach(function(inp){
  inp.addEventListener('change',function(){
    var old=document.querySelector('.file-notice'); if(old)old.remove();
    var f=inp.files&&inp.files[0]; if(!f||!L)return;
    var msgs=[];
    if(/\.mkv$/i.test(f.name))msgs.push(L.mkv);
    if(f.size>500*1024*1024)msgs.push(L.big);
    if(!msgs.length)return;
    var d=document.createElement('p'); d.className='file-notice'; d.setAttribute('role','status');
    d.textContent=msgs.join(' ');
    (inp.closest('label')||inp).insertAdjacentElement('afterend',d);
  });
});
/* Home search / chips / mobile collapse */
var grid=document.getElementById('tools-grid');
if(grid){
  var cards=[].slice.call(grid.querySelectorAll('.tool-card'));
  var search=document.getElementById('tool-search');
  var chips=[].slice.call(document.querySelectorAll('.cat-chip'));
  var more=document.getElementById('tools-more');
  var cat='all';
  function apply(){
    var q=(search&&search.value||'').trim().toLowerCase();
    var filtering=!!q||cat!=='all';
    cards.forEach(function(c){
      var ok=(cat==='all'||c.dataset.cat===cat)&&(!q||c.textContent.toLowerCase().indexOf(q)>-1);
      c.style.display=ok?'':'none';
    });
    grid.classList.toggle('is-collapsed',!filtering&&!(more&&more.getAttribute('aria-expanded')==='true'));
    if(more)more.style.display=filtering?'none':'';
  }
  if(search)search.addEventListener('input',apply);
  chips.forEach(function(ch){ch.addEventListener('click',function(){
    cat=ch.dataset.cat;
    chips.forEach(function(x){var on=x===ch;x.classList.toggle('is-on',on);x.setAttribute('aria-pressed',on?'true':'false')});
    apply();
  })});
  if(more)more.addEventListener('click',function(){
    var open=more.getAttribute('aria-expanded')==='true';
    more.setAttribute('aria-expanded',open?'false':'true');
    more.textContent=open?more.dataset.more:more.dataset.less;
    apply();
  });
}
})();
