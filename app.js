(function(){
var HABITS=['الصلوات في أوقاتها','3 صفحات قرآن','ركعة وتر','100 استغفار','3 ساعات مذاكرة'];
var NEW_DEF='العادة الجديدة اللي هضيفها',N=HABITS.length+1,TOTAL=30;
var DAYS=['الأربعاء','الخميس','الجمعة','السبت','الأحد','الاثنين','الثلاثاء'];
var START=new Date(2026,11,2);
var WEEKS=[0,1,2,3,4].map(function(w){return{first:w*7,last:Math.min(w*7+6,TOTAL-1)}});
var KEY='hasalha.v1';
function empty(){return{checks:Array.from({length:TOTAL},function(){return'0'.repeat(N)}),habit:'',notes:'',rev:{},week:0}}
var S;try{S=JSON.parse(localStorage.getItem(KEY))||empty()}catch(e){S=empty()}
var d0=empty();for(var k in d0)if(!(k in S))S[k]=d0[k];
var warn='';
function save(){try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){warn='تعذر الحفظ على المتصفح ده.'}}
function dn(i){return new Date(2026,11,2+i).getDate()}
function full(r){return r.indexOf('0')<0}
function cnt(r){return r.split('1').length-1}
function streaks(){var best=0,run=0;S.checks.forEach(function(r){run=full(r)?run+1:0;if(run>best)best=run});
 var t=Math.floor((Date.now()-START.getTime())/864e5),end=Math.min(t,TOTAL-1);if(end>=0&&!full(S.checks[end]))end--;
 var cur=0;for(var i=end;i>=0&&full(S.checks[i]);i--)cur++;return{best:best,cur:cur}}
function esc(s){return String(s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
function render(keepFocus){
 var ae=document.activeElement,fid=ae&&ae.id,pos=ae&&ae.selectionStart;
 var total=S.checks.reduce(function(a,r){return a+cnt(r)},0),fd=S.checks.filter(full).length,st=streaks();
 var pct=Math.round(total/(TOTAL*N)*100),w=WEEKS[S.week],hn=S.habit.trim()||NEW_DEF,labels=HABITS.concat([hn]);
 var wd=0;for(var i=w.first;i<=w.last;i++)wd+=cnt(S.checks[i]);var wa=(w.last-w.first+1)*N;
 var h='<h1>حصّلها</h1><p class="fact">خطة آخر 30 يوم في السنة، من الأربعاء 2 إلى الخميس 31 ديسمبر 2026</p><p class="intro">علّم على كل عادة كل يوم. أحب الأعمال إلى الله أدومها وإن قل.</p>';
 h+='<h2>تقدمك</h2><div class="stats"><div class="stat"><b>'+pct+'%</b><span>من الخطة</span></div><div class="stat"><b>'+fd+'</b><span>يوم كامل من 30</span></div><div class="stat"><b>'+st.cur+'</b><span>أيام ورا بعض</span></div><div class="stat"><b>'+st.best+'</b><span>أطول سلسلة</span></div></div>';
 h+='<div class="bar"><i style="width:'+pct+'%"></i></div><p class="note">اليوم الكامل = كل العادات الست متعلّم عليها.</p>';
 h+='<nav class="tabs">'+WEEKS.map(function(x,i){return'<button type="button" data-w="'+i+'" class="'+(i===S.week?'on':'')+'">الأسبوع '+(i+1)+'<small>'+dn(x.first)+(x.last>x.first?' - '+dn(x.last):'')+'</small></button>'}).join('')+'</nav>';
 h+='<h2>الأسبوع '+(S.week+1)+'</h2><p class="note">من '+dn(w.first)+' إلى '+dn(w.last)+' ديسمبر، '+wd+' من '+wa+' متعلّم عليها</p><div class="days">';
 for(var d=w.first;d<=w.last;d++){var r=S.checks[d];
  h+='<section class="day'+(full(r)?' full':'')+'"><h3><span>'+DAYS[d%7]+' '+dn(d)+' ديسمبر</span><em>'+cnt(r)+'/'+N+'</em></h3>';
  labels.forEach(function(l,j){h+='<label class="chk"><input type="checkbox" data-d="'+d+'" data-h="'+j+'"'+(r[j]==='1'?' checked':'')+'><span>'+esc(l)+'</span></label>'});
  h+='</section>'}
 h+='</div><h2>العادة الجديدة</h2><input type="text" id="habit" maxlength="60" placeholder="'+NEW_DEF+'" value="'+esc(S.habit)+'"><p class="note">اكتب العادة اللي هتضيفها، والاسم هيظهر في كل الأيام.</p>';
 h+='<h2>مراجعة الأسبوع '+(S.week+1)+'</h2>';
 [['ok','إيه اللي نجح؟'],['short','إيه اللي قصرت فيه؟'],['skip','إيه اللي معملتوش؟']].forEach(function(q){h+='<label class="fld"><span>'+q[1]+'</span><textarea rows="3" maxlength="250" id="r-'+q[0]+'" data-r="'+S.week+'-'+q[0]+'">'+esc(S.rev[S.week+'-'+q[0]]||'')+'</textarea></label>'});
 h+='<h2>ملاحظات</h2><textarea id="notes" rows="4" maxlength="500">'+esc(S.notes)+'</textarea>';
 h+='<p class="foot">'+(warn||'العلامات بتتحفظ على الموبايل ده بس. متمسحش بيانات المتصفح.')+'</p>';
 var y=window.scrollY;document.getElementById('app').innerHTML=h;window.scrollTo(0,y);
 if(keepFocus&&fid){var el=document.getElementById(fid);if(el){el.focus();try{el.setSelectionRange(pos,pos)}catch(e){}}}
}
var app=document.getElementById('app');
app.addEventListener('change',function(e){var t=e.target;if(t.dataset.d!==undefined){var d=+t.dataset.d,j=+t.dataset.h,c=S.checks[d].split('');c[j]=t.checked?'1':'0';S.checks[d]=c.join('');save();render()}});
app.addEventListener('click',function(e){var b=e.target.closest('[data-w]');if(b){S.week=+b.dataset.w;save();render();window.scrollTo(0,0)}});
app.addEventListener('input',function(e){var t=e.target;if(t.id==='habit'){S.habit=t.value;save();render(true)}else if(t.id==='notes'){S.notes=t.value;save()}else if(t.dataset.r){S.rev[t.dataset.r]=t.value;save()}});
render();
if('serviceWorker' in navigator)window.addEventListener('load',function(){navigator.serviceWorker.register('sw.js').catch(function(){})});
})();
