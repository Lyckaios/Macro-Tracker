
(function(){
'use strict';
var MEALS=['Breakfast','Lunch','Dinner','Snack'];
var WORKOUTS=['Run','Stair climber','Strength','Walk','Cycling','Other'];
var DEF={targets:{cal:1600,p:160,c:140,f:44},heightIn:68.5};

/* ---------- tiny DOM helper ---------- */
function put(n,c){ if(c==null||c===false) return; if(Array.isArray(c)){c.forEach(function(x){put(n,x)});return;} n.appendChild(c.nodeType?c:document.createTextNode(String(c))); }
function el(tag,attrs){
  var n=document.createElement(tag);
  if(attrs){ for(var k in attrs){ var v=attrs[k]; if(v==null||v===false) continue;
    if(k==='class') n.className=v; else if(k==='text') n.textContent=v;
    else if(k.slice(0,2)==='on') n.addEventListener(k.slice(2),v);
    else if(k==='value'||k==='checked'||k==='disabled'||k==='type'||k==='placeholder'||k==='id'||k==='min'||k==='max'||k==='step'||k==='title') n[k]=v;
    else n.setAttribute(k,v===true?'':v); } }
  for(var i=2;i<arguments.length;i++) put(n,arguments[i]);
  return n;
}
var ICONS={
  left:'<path d="M15 6l-6 6 6 6"/>', right:'<path d="M9 6l6 6-6 6"/>', plus:'<path d="M12 5v14M5 12h14"/>',
  close:'<path d="M6 6l12 12M18 6L6 18"/>', sliders:'<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
  today:'<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/>',
  trends:'<path d="M4 19V5M4 19h16M8 15l4-4 3 3 5-6"/>', foods:'<path d="M5 6h14M5 12h14M5 18h14"/>', check:'<path d="M5 12l5 5 9-10"/>'
};
function ico(name){ var s=el('span',{class:'ico','aria-hidden':'true'}); s.innerHTML='<svg viewBox="0 0 24 24">'+ICONS[name]+'</svg>'; return s; }

/* ---------- formatting & dates ---------- */
function num(v){ var n=parseFloat(v); return isFinite(n)?n:null; }
function fmt(n,d){ if(n==null||!isFinite(n)) return '\u2014'; d=d==null?0:d; var r=Number(n.toFixed(d)); return r.toLocaleString(undefined,{maximumFractionDigits:d}); }
function p2(n){ return n<10?'0'+n:''+n; }
function dateKey(d){ return d.getFullYear()+'-'+p2(d.getMonth()+1)+'-'+p2(d.getDate()); }
function parseKey(k){ var a=k.split('-'); return new Date(+a[0],+a[1]-1,+a[2]); }
function addDays(k,n){ var d=parseKey(k); d.setDate(d.getDate()+n); return dateKey(d); }
function todayKey(){ return dateKey(new Date()); }
function shortDay(k){ return parseKey(k).toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric'}); }
function monthDay(k){ return parseKey(k).toLocaleDateString(undefined,{month:'short',day:'numeric'}); }
function relLabel(k){ var t=todayKey(); if(k===t) return 'Today'; if(k===addDays(t,-1)) return 'Yesterday'; if(k===addDays(t,1)) return 'Tomorrow'; return parseKey(k).toLocaleDateString(undefined,{weekday:'long'}); }
function weekStart(k){ var d=parseKey(k); d.setDate(d.getDate()-((d.getDay()+6)%7)); return dateKey(d); }
function uid(){ return Date.now().toString(36)+Math.random().toString(36).slice(2,7); }
function clone(x){ return JSON.parse(JSON.stringify(x)); }
function defaultMeal(){ var h=new Date().getHours(); return h<11?'Breakfast':h<15?'Lunch':h<21?'Dinner':'Snack'; }

/* ---------- state & storage ---------- */
var S={foods:{},recipes:{},days:{},settings:clone(DEF)};
var ui={tab:'today',cur:todayKey(),mode:'local',synced:false,lastToday:todayKey(),fq:''};
var sheets=[];

function mergeSettings(s){ s=s||{}; return {targets:Object.assign({},DEF.targets,s.targets||{}),heightIn:num(s.heightIn)||DEF.heightIn}; }
function persist(){ scheduleSave(); }
function dayHas(d){ return !!(d&&((d.entries&&d.entries.length)||d.weight!=null||d.bf!=null||d.active!=null||d.total!=null||(d.workout&&d.workout.length)||d.minutes!=null||d.notes)); }
function saveDay(key,day){ if(dayHas(day)){ S.days[key]=day; persist('days/'+key,day); } else { delete S.days[key]; persist('days/'+key,null); } render(); refreshSheets(); }
function dayOf(key){ return S.days[key]?clone(S.days[key]):{entries:[]}; }
function saveFood(id,food){ S.foods[id]=food; persist('foods/'+id,food); render(); refreshSheets(); }
function delFood(id){ delete S.foods[id]; persist('foods/'+id,null); render(); refreshSheets(); }
function saveRecipe(id,r){ S.recipes[id]=r; persist('recipes/'+id,r); render(); refreshSheets(); }
function delRecipe(id){ delete S.recipes[id]; persist('recipes/'+id,null); render(); refreshSheets(); }
function saveSettings(){ persist('meta/settings',S.settings); render(); }

/* ---------- nutrition math ---------- */
function M(o){ return {cal:+o.cal||0,p:+o.p||0,c:+o.c||0,f:+o.f||0}; }
function recipePer(r){
  var t={cal:0,p:0,c:0,f:0}, n=Math.max(1,+r.makes||1);
  (r.items||[]).forEach(function(it){ var f=S.foods[it.fid], m=M(f||it), q=+it.qty||0; t.cal+=m.cal*q; t.p+=m.p*q; t.c+=m.c*q; t.f+=m.f*q; });
  return {cal:t.cal/n,p:t.p/n,c:t.c/n,f:t.f/n,total:t};
}
function allItems(){
  var out=[];
  Object.keys(S.foods).forEach(function(id){ var f=S.foods[id]; out.push({key:'f:'+id,type:'food',id:id,name:f.name||'Untitled',serving:f.serving||'1 serving',m:M(f)}); });
  Object.keys(S.recipes).forEach(function(id){ var r=S.recipes[id]; out.push({key:'r:'+id,type:'recipe',id:id,name:r.name||'Untitled recipe',serving:'1 serving \u00b7 makes '+(r.makes||1),m:M(recipePer(r))}); });
  return out;
}
function totals(day){ var t={cal:0,p:0,c:0,f:0}; (day.entries||[]).forEach(function(e){ var q=+e.servings||0; t.cal+=e.cal*q; t.p+=e.p*q; t.c+=e.c*q; t.f+=e.f*q; }); return t; }
function bmi(w){ var h=S.settings.heightIn; return (w&&h)?w*703/(h*h):null; }
function macroLine(m,q){ q=q||1; return fmt(m.p*q,1)+'P \u00b7 '+fmt(m.c*q,1)+'C \u00b7 '+fmt(m.f*q,1)+'F'; }
function recents(){
  var map={}, items={}; allItems().forEach(function(i){ items[i.key]=i; });
  var keys=Object.keys(S.days).sort().reverse().slice(0,30);
  keys.forEach(function(k){ (S.days[k].entries||[]).forEach(function(e){ if(!items[e.ref]) return; var r=map[e.ref]||(map[e.ref]={n:0,last:k}); r.n++; }); });
  return Object.keys(map).sort(function(a,b){ return map[b].n-map[a].n||(map[b].last<map[a].last?-1:1); }).slice(0,8).map(function(k){ return items[k]; });
}

/* ---------- toast ---------- */
var toastEl=null, toastT=null;
function toast(msg,undo){
  if(toastEl) toastEl.remove(); clearTimeout(toastT);
  toastEl=el('div',{class:'toast',role:'status'},el('span',{text:msg}), undo?el('button',{type:'button',text:'Undo',onclick:function(){ undo(); toastEl&&toastEl.remove(); }}):null);
  document.body.appendChild(toastEl); toastT=setTimeout(function(){ toastEl&&toastEl.remove(); },4500);
}

/* ---------- sheets ---------- */
function openSheet(title,build){
  var sh={}, body=el('div',{class:'sheetbody'}), foot=el('div',{class:'sheetfoot'});
  var scrim=el('div',{class:'scrim'});
  var box=el('div',{class:'sheet',role:'dialog','aria-modal':'true','aria-label':title},
    el('div',{class:'sheethead'},el('h2',{text:title}),el('button',{class:'iconbtn',type:'button','aria-label':'Close',onclick:function(){ sh.close(); }},ico('close'))),
    body,foot);
  scrim.appendChild(box);
  scrim.addEventListener('mousedown',function(e){ if(e.target===scrim) sh.close(); });
  sh.close=function(){ var i=sheets.indexOf(sh); if(i>=0) sheets.splice(i,1); scrim.remove(); if(sh.onclose) sh.onclose(); };
  sh.body=body; sh.foot=foot; sh.refresh=null;
  sheets.push(sh); $('layer').appendChild(scrim);
  build(sh); return sh;
}
function refreshSheets(){ sheets.slice().forEach(function(s){ if(s.refresh) s.refresh(); }); }
document.addEventListener('keydown',function(e){ if(e.key==='Escape'&&sheets.length) sheets[sheets.length-1].close(); });
function $(id){ return document.getElementById(id); }

/* ---------- small controls ---------- */
function stepper(val,step,min,onchange){
  var inp=el('input',{type:'number',value:String(val),step:'any',inputmode:'decimal','aria-label':'Servings'});
  function set(v){ v=Math.max(min,Math.round(v*100)/100); inp.value=String(v); onchange(v); }
  inp.addEventListener('input',function(){ var v=num(inp.value); if(v!=null&&v>=min) onchange(v); });
  inp.addEventListener('blur',function(){ var v=num(inp.value); set(v==null||v<min?min:v); });
  var node=el('div',{class:'stepper'},
    el('button',{type:'button','aria-label':'Less',text:'\u2212',onclick:function(){ set((num(inp.value)||min)-step); }}),inp,
    el('button',{type:'button','aria-label':'More',text:'+',onclick:function(){ set((num(inp.value)||0)+step); }}));
  return {node:node,get:function(){ var v=num(inp.value); return v==null||v<min?min:v; }};
}
function chipRow(options,selected,multi,onchange){
  var sel=multi?selected.slice():selected, wrap=el('div',{class:'chips'});
  function draw(){ wrap.textContent=''; options.forEach(function(o){
    var on=multi?sel.indexOf(o)>=0:sel===o;
    wrap.appendChild(el('button',{class:'chip',type:'button','aria-pressed':on?'true':'false',text:o,onclick:function(){
      if(multi){ var i=sel.indexOf(o); if(i>=0) sel.splice(i,1); else sel.push(o); } else sel=o; onchange(sel); draw(); }})); }); }
  draw(); return wrap;
}
function field(label,id,attrs,wrapClass){
  var inp=el(attrs&&attrs.tag==='textarea'?'textarea':'input',Object.assign({id:id},attrs||{}));
  return {node:el('div',{class:'field'+(wrapClass?' '+wrapClass:'')},el('label',{for:id,text:label}),inp),input:inp};
}
function numField(label,id,val,ph){ return field(label,id,{type:'number',inputmode:'decimal',step:'any',min:'0',value:val==null?'':String(val),placeholder:ph||''}); }
function armDelete(btn,label,fn){
  var armed=false,t=null;
  btn.addEventListener('click',function(){ if(!armed){ armed=true; btn.textContent='Tap again to delete'; t=setTimeout(function(){ armed=false; btn.textContent=label; },3000); } else { clearTimeout(t); fn(); } });
}

/* ---------- add food sheet ---------- */
function openAdd(meal){
  var key=ui.cur, st={meal:meal||defaultMeal(),q:'',open:null,qty:{},added:0};
  openSheet('Add food',function(sh){
    var done=el('button',{class:'btn primary',type:'button',text:'Done',onclick:function(){ sh.close(); }});
    var list=el('div');
    var search=el('input',{class:'search',type:'search',placeholder:'Search your foods and recipes','aria-label':'Search foods',
      oninput:function(){ st.q=search.value; st.open=null; draw(); }});
    sh.body.appendChild(el('div',{class:'note',style:'margin:0 0 4px;text-align:left',text:'Adding to '+relLabel(key)+' \u00b7 '+monthDay(key)}));
    sh.body.appendChild(chipRow(MEALS,st.meal,false,function(v){ st.meal=v; }));
    sh.body.appendChild(search);
    sh.body.appendChild(el('div',{class:'sbtns'},
      el('button',{class:'btn',type:'button',text:'+ New food',onclick:function(){ openFoodForm({after:function(f){ addEntry(key,st.meal,f,1); st.added++; counter(); }}); }}),
      el('button',{class:'btn',type:'button',text:'+ New recipe',onclick:function(){ openRecipeForm({}); }})));
    sh.body.appendChild(list); sh.foot.appendChild(done);
    function counter(){ done.textContent=st.added?'Done \u00b7 '+st.added+' added':'Done'; }
    function quick(it,q){ addEntry(key,st.meal,it,q); st.added++; counter(); }
    function row(it){
      var openRow=st.open===it.key, q=st.qty[it.key]||1;
      var r=el('div',{class:'row'},
        el('button',{class:'info',type:'button','aria-expanded':openRow?'true':'false',onclick:function(){ st.open=openRow?null:it.key; draw(); }},
          el('span',{class:'n'},it.name,it.type==='recipe'?el('span',{class:'pill',text:'Recipe'}):null),
          el('span',{class:'m',text:it.serving+' \u00b7 '+fmt(it.m.cal)+' cal \u00b7 '+macroLine(it.m)})),
        el('button',{class:'addbtn',type:'button','aria-label':'Add 1 serving of '+it.name,onclick:function(){ quick(it,1); }},ico('plus')));
      var frag=[r];
      if(openRow){
        var prev=el('span',{class:'preview'}), upd=function(v){ st.qty[it.key]=v; prev.textContent=fmt(it.m.cal*v)+' cal \u00b7 '+macroLine(it.m,v); };
        var sp=stepper(q,0.5,0.25,upd); upd(q);
        frag.push(el('div',{class:'row expand'},sp.node,prev,el('button',{class:'btn primary',type:'button',style:'flex:none;min-height:42px',text:'Add',onclick:function(){ quick(it,sp.get()); st.open=null; draw(); }})));
      }
      return frag;
    }
    function group(title,items){ if(!items.length) return null; return [el('div',{class:'h3',text:title}),items.map(row)]; }
    function draw(){
      list.textContent='';
      var items=allItems().sort(function(a,b){ return a.name.localeCompare(b.name); });
      if(!items.length){ list.appendChild(emptyFoods()); return; }
      var q=st.q.trim().toLowerCase();
      if(q){
        var toks=q.split(/\s+/), hit=items.filter(function(i){ var n=i.name.toLowerCase(); return toks.every(function(t){ return n.indexOf(t)>=0; }); });
        if(!hit.length) list.appendChild(el('div',{class:'empty'},el('div',{text:'Nothing matches \u201c'+st.q.trim()+'\u201d.'}),
          el('button',{class:'btn primary',type:'button',style:'margin-top:12px',text:'Create \u201c'+st.q.trim()+'\u201d',onclick:function(){ openFoodForm({name:st.q.trim(),after:function(f){ addEntry(key,st.meal,f,1); st.added++; counter(); }}); }})));
        else put(list,hit.map(row));
        return;
      }
      var rc=recents(); put(list,group('Recent',rc));
      put(list,group('Recipes',items.filter(function(i){ return i.type==='recipe'; })));
      put(list,group('Foods',items.filter(function(i){ return i.type==='food'; })));
    }
    sh.refresh=draw; draw();
  });
}
function addEntry(key,meal,item,qty){
  var d=dayOf(key), id=uid();
  d.entries.push({id:id,meal:meal,ref:item.key,name:item.name,serving:item.serving,servings:qty,cal:item.m.cal,p:item.m.p,c:item.m.c,f:item.m.f});
  saveDay(key,d);
  toast('Added '+item.name+' to '+meal.toLowerCase(),function(){ var dd=dayOf(key); dd.entries=dd.entries.filter(function(e){ return e.id!==id; }); saveDay(key,dd); });
}

/* ---------- food form ---------- */
function openFoodForm(o){
  o=o||{}; var ex=o.id?S.foods[o.id]:null;
  openSheet(ex?'Edit food':'New food',function(sh){
    var n=field('Name','ff-name',{value:ex?ex.name:(o.name||''),placeholder:'e.g. Cottage cheese, low-fat'});
    var sv=field('Serving size','ff-serv',{value:ex?ex.serving||'':'',placeholder:'e.g. 1 cup'});
    var cal=numField('Calories','ff-cal',ex?ex.cal:null), p=numField('Protein (g)','ff-p',ex?ex.p:null), c=numField('Carbs (g)','ff-c',ex?ex.c:null), f=numField('Fat (g)','ff-f',ex?ex.f:null);
    var err=el('p',{class:'err',hidden:true});
    sh.body.appendChild(el('p',{class:'note',style:'text-align:left;margin:0 0 12px',text:'Enter the numbers for ONE serving, as printed on the label.'}));
    put(sh.body,[n.node,sv.node,cal.node,el('div',{class:'three'},p.node,c.node,f.node),err]);
    var save=el('button',{class:'btn primary',type:'button',text:ex?'Save':(o.after?'Save & add':'Save food'),onclick:function(){
      var name=n.input.value.trim(), kc=num(cal.input.value);
      if(!name){ err.textContent='Give the food a name.'; err.hidden=false; n.input.focus(); return; }
      if(kc==null||kc<0){ err.textContent='Enter the calories for one serving (0 is fine).'; err.hidden=false; cal.input.focus(); return; }
      var food={name:name,serving:sv.input.value.trim()||'1 serving',cal:kc,p:num(p.input.value)||0,c:num(c.input.value)||0,f:num(f.input.value)||0};
      var id=o.id||uid(); saveFood(id,food); sh.close();
      if(!ex&&o.after) o.after({key:'f:'+id,type:'food',id:id,name:food.name,serving:food.serving,m:M(food)});
      else toast(ex?'Saved '+name:'Saved '+name);
    }});
    if(ex){ var del=el('button',{class:'btn danger',type:'button',text:'Delete'}); armDelete(del,'Delete',function(){ delFood(o.id); sh.close(); toast('Deleted '+ex.name); }); sh.foot.appendChild(del); }
    sh.foot.appendChild(save);
    setTimeout(function(){ if(!ex) n.input.focus(); },50);
  });
}

/* ---------- recipe form ---------- */
function openRecipeForm(o){
  o=o||{}; var ex=o.id?S.recipes[o.id]:null;
  var st=ex?{name:ex.name,makes:ex.makes||1,items:clone(ex.items||[])}:{name:'',makes:1,items:[]};
  openSheet(ex?'Edit recipe':'New recipe',function(sh){
    var n=field('Recipe name','rf-name',{value:st.name,placeholder:'e.g. Breakfast bowl',oninput:function(){ st.name=n.input.value; }});
    var mk=stepper(st.makes,1,1,function(v){ st.makes=v; sum(); });
    var list=el('div'), sumEl=el('div',{class:'sum'}), err=el('p',{class:'err',hidden:true});
    sh.body.appendChild(n.node);
    sh.body.appendChild(el('div',{class:'field'},el('label',{text:'This recipe makes (servings)'}),el('div',{style:'display:flex;gap:10px;align-items:center'},mk.node,el('span',{class:'preview',text:'A batch of 10 \u2192 enter 10. You log one serving at a time.'}))));
    sh.body.appendChild(el('div',{class:'h3',text:'Ingredients'}));
    put(sh.body,[list,el('button',{class:'btn',type:'button',style:'width:100%;margin-top:8px',text:'+ Add ingredient',onclick:function(){ openPicker(st,function(){ draw(); }); }}),err]);
    var save=el('button',{class:'btn primary',type:'button',text:ex?'Save recipe':'Save recipe',onclick:function(){
      var name=st.name.trim();
      if(!name){ err.textContent='Give the recipe a name.'; err.hidden=false; return; }
      if(!st.items.length){ err.textContent='Add at least one ingredient.'; err.hidden=false; return; }
      var r={name:name,makes:Math.max(1,+st.makes||1),items:st.items.map(function(it){ var f=S.foods[it.fid], m=M(f||it); return {fid:it.fid,name:f?f.name:it.name,qty:+it.qty||1,cal:m.cal,p:m.p,c:m.c,f:m.f}; })};
      saveRecipe(o.id||uid(),r); sh.close(); toast('Saved recipe '+name);
    }});
    sh.foot.textContent=''; 
    if(ex){ var del=el('button',{class:'btn danger',type:'button',text:'Delete'}); armDelete(del,'Delete',function(){ delRecipe(o.id); sh.close(); toast('Deleted '+ex.name); }); sh.foot.appendChild(del); }
    sh.foot.appendChild(save);
    function sum(){ var m=recipePer({makes:st.makes,items:st.items}); sumEl.textContent=''; put(sumEl,[el('span',{},'Per serving'),el('b',{text:fmt(m.cal)+' cal \u00b7 '+macroLine(m)})]); }
    function draw(){
      list.textContent='';
      if(!st.items.length) list.appendChild(el('div',{class:'empty',text:'No ingredients yet. Tap \u201c+ Add ingredient\u201d to pick from your saved foods.'}));
      st.items.forEach(function(it,i){
        var f=S.foods[it.fid], m=M(f||it);
        var sp=stepper(it.qty,0.5,0.25,function(v){ it.qty=v; sum(); });
        list.appendChild(el('div',{class:'row'},
          el('div',{class:'info'},el('span',{class:'n',text:f?f.name:it.name}),el('span',{class:'m',text:(f?f.serving:'serving')+' \u00b7 '+fmt(m.cal)+' cal each'})),
          sp.node,
          el('button',{class:'iconbtn',type:'button','aria-label':'Remove '+(f?f.name:it.name),onclick:function(){ st.items.splice(i,1); draw(); }},ico('close'))));
      });
      sum();
    }
    sh.body.appendChild(sumEl); draw();
    sh.refresh=null;
  });
}
function openPicker(st,onpick){
  var counts={}; st.items.forEach(function(it){ counts[it.fid]=it.qty; });
  openSheet('Add ingredient',function(sh){
    var list=el('div'), q='';
    var search=el('input',{class:'search',type:'search',placeholder:'Search your foods','aria-label':'Search foods',oninput:function(){ q=search.value.trim().toLowerCase(); draw(); }});
    put(sh.body,[el('p',{class:'note',style:'text-align:left;margin:0 0 8px',text:'Tap a food to add one serving. Tap again to add another; adjust amounts in the recipe.'}),search,list]);
    sh.foot.appendChild(el('button',{class:'btn primary',type:'button',text:'Done',onclick:function(){ sh.close(); }}));
    function draw(){
      list.textContent='';
      var ids=Object.keys(S.foods).sort(function(a,b){ return (S.foods[a].name||'').localeCompare(S.foods[b].name||''); });
      var toks=q?q.split(/\s+/):[];
      ids=ids.filter(function(id){ var n=(S.foods[id].name||'').toLowerCase(); return toks.every(function(t){ return n.indexOf(t)>=0; }); });
      if(!ids.length){ list.appendChild(el('div',{class:'empty',text:Object.keys(S.foods).length?'Nothing matches.':'Save some foods first, then build recipes from them.'})); return; }
      ids.forEach(function(id){
        var f=S.foods[id], m=M(f), c=counts[id];
        list.appendChild(el('div',{class:'row'},
          el('button',{class:'info',type:'button',onclick:function(){
            var ex=st.items.filter(function(i){ return i.fid===id; })[0];
            if(ex) ex.qty=(+ex.qty||0)+1; else st.items.push({fid:id,name:f.name,qty:1,cal:m.cal,p:m.p,c:m.c,f:m.f});
            counts[id]=ex?ex.qty:1; onpick(); draw(); }},
            el('span',{class:'n',text:f.name}),el('span',{class:'m',text:(f.serving||'1 serving')+' \u00b7 '+fmt(m.cal)+' cal \u00b7 '+macroLine(m)})),
          c?el('span',{class:'pill',text:'\u00d7'+fmt(c,2)}):null));
      });
    }
    draw();
  });
}

/* ---------- edit entry ---------- */
function openEntry(key,id){
  var d=dayOf(key), e=d.entries.filter(function(x){ return x.id===id; })[0]; if(!e) return;
  var st={q:+e.servings||1,meal:e.meal};
  openSheet('Edit entry',function(sh){
    var prev=el('p',{class:'preview',style:'margin:10px 0 0'}), upd=function(v){ st.q=v; prev.textContent=fmt(e.cal*v)+' cal \u00b7 '+macroLine(e,v); };
    var sp=stepper(st.q,0.5,0.25,upd); upd(st.q);
    put(sh.body,[el('div',{style:'font-weight:600;font-size:17px;overflow-wrap:anywhere',text:e.name}),el('div',{class:'note',style:'text-align:left;margin:2px 0 10px',text:e.serving||'1 serving'}),
      el('div',{class:'h3',text:'Servings'}),sp.node,prev,el('div',{class:'h3',text:'Meal'}),chipRow(MEALS,st.meal,false,function(v){ st.meal=v; })]);
    var del=el('button',{class:'btn danger',type:'button',text:'Delete'});
    armDelete(del,'Delete',function(){ var dd=dayOf(key); dd.entries=dd.entries.filter(function(x){ return x.id!==id; }); saveDay(key,dd); sh.close(); toast('Removed '+e.name,function(){ var d2=dayOf(key); d2.entries.push(e); saveDay(key,d2); }); });
    sh.foot.appendChild(del);
    sh.foot.appendChild(el('button',{class:'btn primary',type:'button',text:'Save',onclick:function(){
      var dd=dayOf(key); dd.entries.forEach(function(x){ if(x.id===id){ x.servings=sp.get(); x.meal=st.meal; } }); saveDay(key,dd); sh.close(); }}));
  });
}

/* ---------- activity & body ---------- */
function openBody(key){
  var d=dayOf(key), st={w:(d.workout||[]).slice()};
  openSheet('Activity & weigh-in',function(sh){
    var min=numField('Minutes','bd-min',d.minutes), act=numField('Active calories burned','bd-act',d.active), tot=numField('Total burned (watch)','bd-tot',d.total);
    var wt=numField('Weight (lb)','bd-w',d.weight), bf=numField('Body fat %','bd-bf',d.bf);
    var bmiEl=el('div',{class:'field'},el('label',{text:'BMI (automatic)'}),el('div',{style:'min-height:46px;display:flex;align-items:center;font-weight:600'}));
    var notes=field('Notes','bd-n',{tag:'textarea',value:d.notes||'',placeholder:'Optional'}); notes.input.value=d.notes||'';
    function bm(){ bmiEl.lastChild.textContent=fmt(bmi(num(wt.input.value)),1); }
    wt.input.addEventListener('input',bm); bm();
    put(sh.body,[el('div',{class:'note',style:'text-align:left;margin:0',text:relLabel(key)+' \u00b7 '+monthDay(key)}),
      el('div',{class:'h3',text:'Workout'}),chipRow(WORKOUTS,st.w,true,function(v){ st.w=v; }),
      el('div',{class:'three'},min.node,act.node),
      el('p',{class:'note',style:'text-align:left;margin:-4px 0 10px',text:'Active = calories above resting, from your watch. Total = the full day, entered at night.'}),
      tot.node,
      el('div',{class:'h3',text:'Weigh-in'}),
      el('div',{class:'two'},wt.node,bf.node),bmiEl,
      el('p',{class:'note',style:'text-align:left;margin:-4px 0 10px',text:'Best on Wed and Sun, first thing in the morning, before eating or exercise.'}),notes.node]);
    sh.foot.appendChild(el('button',{class:'btn primary',type:'button',text:'Save',onclick:function(){
      var dd=dayOf(key);
      dd.workout=st.w; dd.minutes=num(min.input.value); dd.active=num(act.input.value); dd.total=num(tot.input.value);
      dd.weight=num(wt.input.value); dd.bf=num(bf.input.value); dd.notes=notes.input.value.trim()||null;
      ['minutes','active','total','weight','bf'].forEach(function(k){ if(dd[k]==null) delete dd[k]; }); if(!dd.notes) delete dd.notes; if(!dd.workout.length) delete dd.workout;
      saveDay(key,dd); sh.close(); toast('Saved');
    }}));
  });
}

/* ---------- settings ---------- */
function openSettings(){
  openSheet('Targets',function(sh){
    var T=S.settings.targets;
    var cal=numField('Calories per day','st-cal',T.cal), p=numField('Protein (g)','st-p',T.p), c=numField('Carbs (g)','st-c',T.c), f=numField('Fat (g)','st-f',T.f), h=numField('Height (inches)','st-h',S.settings.heightIn);
    put(sh.body,[cal.node,el('div',{class:'three'},p.node,c.node,f.node),h.node,
      el('p',{class:'note',style:'text-align:left',text:'Height is only used to calculate BMI. 5\u20328.5\u2033 is 68.5.'}),
      el('button',{class:'btn',type:'button',style:'width:100%;margin-top:4px',text:'Privacy & backup',onclick:function(){ openPrivacy(); }})]);
    sh.foot.appendChild(el('button',{class:'btn primary',type:'button',text:'Save',onclick:function(){
      S.settings={targets:{cal:num(cal.input.value)||DEF.targets.cal,p:num(p.input.value)||0,c:num(c.input.value)||0,f:num(f.input.value)||0},heightIn:num(h.input.value)||DEF.heightIn};
      saveSettings(); sh.close(); toast('Targets saved'); }}));
  });
}

/* ---------- views ---------- */
function ring(eaten,target){
  var r=54,C=2*Math.PI*r,pct=target>0?Math.min(1,eaten/target):0, over=eaten>target&&target>0;
  var box=el('div',{class:'ringbox'}), left=target-eaten;
  box.innerHTML='<svg class="ring" viewBox="0 0 132 132" aria-hidden="true"><circle class="ring-bg" cx="66" cy="66" r="54"/>'+
    (pct>0?'<circle class="ring-fg'+(over?' over':'')+'" cx="66" cy="66" r="54" stroke-dasharray="'+(C*pct).toFixed(1)+' '+C.toFixed(1)+'" transform="rotate(-90 66 66)"/>':'')+'</svg>';
  box.appendChild(el('div',{class:'ringtxt'},el('b',{text:fmt(Math.abs(left)),style:over?'color:var(--over)':''}),el('span',{text:over?'cal over':'cal left'})));
  return box;
}
function macroRow(label,cls,v,t){
  var pct=t>0?Math.min(100,v/t*100):0, over=t>0&&v>t*1.0001;
  return el('div',{class:'mrow'},el('div',{class:'lab'},el('b',{text:label}),el('span',{text:fmt(v,0)+' / '+fmt(t,0)+' g'})),
    el('div',{class:'bar',role:'img','aria-label':label+' '+fmt(v)+' of '+fmt(t)+' grams'},el('i',{class:cls+(cls==='fat'&&over?' over':''),style:'width:'+pct.toFixed(1)+'%'})));
}
function viewToday(){
  var key=ui.cur, day=dayOf(key), t=totals(day), T=S.settings.targets, frag=[];
  if(key!==todayKey()) frag.push(el('div',{class:'banner'},el('span',{text:'Viewing '+shortDay(key)}),el('button',{type:'button',text:'Back to today',onclick:function(){ ui.cur=todayKey(); render(); }})));
  if(ui.slow) frag.push(el('div',{class:'note',text:'Can\u2019t reach your saved data yet. Changes will save once you\u2019re connected.'}));
  frag.push(el('div',{class:'card'},
    el('div',{class:'hero'},ring(t.cal,T.cal),el('div',{class:'heroside'},
      el('div',{class:'stat'},el('span',{text:'Eaten'}),el('b',{text:fmt(t.cal)})),
      el('div',{class:'stat'},el('span',{text:'Target'}),el('b',{text:fmt(T.cal)})),
      el('div',{class:'stat'},el('span',{text:'Active burn'}),el('b',{text:day.active!=null?fmt(day.active):'\u2014'})))),
    el('div',{class:'macros'},macroRow('Protein','pro',t.p,T.p),macroRow('Carbs','carb',t.c,T.c),macroRow('Fat','fat',t.f,T.f))));
  var def=(day.total!=null&&t.cal>0)?day.total-t.cal:null, bm=bmi(day.weight);
  frag.push(el('button',{class:'card bodycard',type:'button',onclick:function(){ openBody(key); }},
    el('div',{class:'cardhead'},el('h2',{text:'Activity & weigh-in'}),el('span',{class:'linkish',text:'Edit'})),
    el('div',{class:'grid'},
      cell('Active burn',day.active,0), cell('Total burned',day.total,0), cell('Est. deficit',def,0,'Total \u2212 eaten'),
      cell('Weight',day.weight,1,null,' lb'), cell('Body fat',day.bf,1,null,'%'), cell('BMI',bm,1)),
    (day.workout&&day.workout.length)?el('div',{class:'note',style:'text-align:left;margin:12px 0 0',text:day.workout.join(' \u00b7 ')+(day.minutes?' \u00b7 '+fmt(day.minutes)+' min':'')}):null));
  MEALS.forEach(function(m){
    var es=day.entries.filter(function(e){ return e.meal===m; }), kc=es.reduce(function(s,e){ return s+e.cal*e.servings; },0);
    frag.push(el('section',{class:'card meal'},
      el('div',{class:'mealhead'},el('div',{class:'l'},el('h2',{text:m}),el('span',{class:'kc',text:es.length?fmt(kc)+' cal':''})),
        el('button',{class:'mini',type:'button','aria-label':'Add to '+m,onclick:function(){ openAddFor(m); }},ico('plus'))),
      es.length?es.map(function(e){
        return el('button',{class:'entry',type:'button',onclick:function(){ openEntry(key,e.id); }},
          el('div',{},el('div',{class:'n',text:e.name}),el('div',{class:'m',text:(e.servings===1?'1 serving':fmt(e.servings,2)+' servings')+' \u00b7 '+macroLine(e,e.servings)})),
          el('div',{class:'k',text:fmt(e.cal*e.servings)}));
      }):el('div',{class:'empty-meal',text:'Nothing logged yet.'})));
  });
  return frag;
}
function cell(label,val,d,hint,suffix){
  var has=val!=null&&isFinite(val), neg=hint&&has&&val<0;
  return el('div',{class:'cell'},el('small',{text:label}),el('b',{class:has?'':'empty',text:has?fmt(val,d)+(suffix||''):'\u2014'}));
}
function openAddFor(m){ openAdd(m); }

/* trends */
function avg(a){ return a.length?a.reduce(function(s,x){ return s+x; },0)/a.length:null; }
function dayStats(keys){
  var cal=[],p=[],w=[],bf=[],tot=[],def=[],act=0,logged=0;
  keys.forEach(function(k){ var d=S.days[k]; if(!d) return; var t=totals(d);
    if(d.entries&&d.entries.length){ cal.push(t.cal); p.push(t.p); logged++; }
    if(d.weight!=null) w.push(d.weight); if(d.bf!=null) bf.push(d.bf); if(d.total!=null) tot.push(d.total);
    if(d.total!=null&&d.entries&&d.entries.length) def.push(d.total-t.cal); if(d.active!=null) act+=d.active; });
  return {cal:avg(cal),p:avg(p),w:avg(w),bf:avg(bf),tot:avg(tot),def:avg(def),act:act,logged:logged};
}
function lineChart(pts,o){
  var W=360,H=150,pl=36,pr=12,pt=12,pb=22;
  var ys=pts.map(function(p){ return p.y; }), lo=Math.min.apply(null,ys), hi=Math.max.apply(null,ys);
  if(hi-lo<1){ lo-=.5; hi+=.5; } var pad=(hi-lo)*.18; lo-=pad; hi+=pad;
  var t0=pts[0].t, t1=pts[pts.length-1].t, span=Math.max(1,t1-t0);
  function X(t){ return pts.length===1?(pl+(W-pl-pr)/2):pl+(t-t0)/span*(W-pl-pr); }
  function Y(v){ return pt+(1-(v-lo)/(hi-lo))*(H-pt-pb); }
  var s='<svg viewBox="0 0 '+W+' '+H+'" role="img" aria-label="'+o.label+'">';
  for(var i=0;i<3;i++){ var v=lo+(hi-lo)*i/2, y=Y(v); s+='<line class="gl" x1="'+pl+'" x2="'+(W-pr)+'" y1="'+y.toFixed(1)+'" y2="'+y.toFixed(1)+'"/><text x="'+(pl-6)+'" y="'+(y+3).toFixed(1)+'" text-anchor="end">'+v.toFixed(o.d)+'</text>'; }
  if(pts.length>1) s+='<path class="ln" style="stroke:'+o.color+'" d="'+pts.map(function(p,i){ return (i?'L':'M')+X(p.t).toFixed(1)+' '+Y(p.y).toFixed(1); }).join(' ')+'"/>';
  pts.forEach(function(p,i){ var last=i===pts.length-1; s+='<circle cx="'+X(p.t).toFixed(1)+'" cy="'+Y(p.y).toFixed(1)+'" r="'+(last?4.2:2.6)+'" style="fill:'+o.color+'"/>'; });
  s+='<text x="'+pl+'" y="'+(H-5)+'">'+monthDay(dateKey(new Date(t0)))+'</text>'+(pts.length>1?'<text x="'+(W-pr)+'" y="'+(H-5)+'" text-anchor="end">'+monthDay(dateKey(new Date(t1)))+'</text>':'')+'</svg>';
  return s;
}
function barChart(keys,target){
  var W=360,H=160,pl=36,pr=8,pt=12,pb=22, vals=keys.map(function(k){ var d=S.days[k]; return d&&d.entries&&d.entries.length?totals(d).cal:null; });
  var hi=Math.max(target,Math.max.apply(null,vals.map(function(v){ return v||0; })))*1.1, bw=(W-pl-pr)/keys.length;
  function Y(v){ return pt+(1-v/hi)*(H-pt-pb); }
  var s='<svg viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Calories eaten per day against target">';
  [0,.5,1].forEach(function(f){ var v=hi*f, y=Y(v); s+='<line class="gl" x1="'+pl+'" x2="'+(W-pr)+'" y1="'+y.toFixed(1)+'" y2="'+y.toFixed(1)+'"/><text x="'+(pl-6)+'" y="'+(y+3).toFixed(1)+'" text-anchor="end">'+Math.round(v/10)*10+'</text>'; });
  keys.forEach(function(k,i){ var v=vals[i], x=pl+i*bw+bw*.18, w=bw*.64;
    if(v!=null) s+='<rect x="'+x.toFixed(1)+'" y="'+Y(v).toFixed(1)+'" width="'+w.toFixed(1)+'" height="'+(H-pb-Y(v)).toFixed(1)+'" rx="3" style="fill:'+(v>target?'var(--over)':'var(--accent)')+'"/>';
    if(i%2===0||keys.length<8) s+='<text x="'+(x+w/2).toFixed(1)+'" y="'+(H-6)+'" text-anchor="middle">'+parseKey(k).getDate()+'</text>'; });
  var ty=Y(target); s+='<line x1="'+pl+'" x2="'+(W-pr)+'" y1="'+ty.toFixed(1)+'" y2="'+ty.toFixed(1)+'" style="stroke:var(--fg);stroke-width:1.2;stroke-dasharray:4 3"/>';
  return s+'</svg>';
}
function delta(cur,prev,unit,goodDown){
  if(cur==null||prev==null) return null; var d=cur-prev; if(Math.abs(d)<0.05) return el('em',{text:'no change'});
  return el('em',{class:(d<0)===goodDown?'good':'bad',text:(d>0?'+':'\u2212')+fmt(Math.abs(d),1)+unit});
}
function viewTrends(){
  var t=todayKey(), last7=[],prev7=[]; for(var i=0;i<7;i++){ last7.push(addDays(t,-i)); prev7.push(addDays(t,-7-i)); }
  var a=dayStats(last7), b=dayStats(prev7), frag=[];
  if(!Object.keys(S.days).length){ frag.push(el('div',{class:'card empty',text:'Log a few days and your trends will show up here.'})); return frag; }
  frag.push(el('h2',{style:'font-family:var(--display);font-size:16px;margin:4px 2px 8px',text:'Last 7 days'}));
  frag.push(el('div',{class:'tiles'},
    tile('Avg weight',a.w,1,' lb',delta(a.w,b.w,' lb',true)), tile('Avg calories',a.cal,0,'',null),
    tile('Avg protein',a.p,0,' g',null), tile('Avg daily deficit',a.def,0,'',el('em',{text:'total burned \u2212 eaten'}))));
  var wp=[],bp=[]; Object.keys(S.days).sort().forEach(function(k){ var d=S.days[k], tt=parseKey(k).getTime(); if(d.weight!=null) wp.push({t:tt,y:d.weight}); if(d.bf!=null) bp.push({t:tt,y:d.bf}); });
  frag.push(chartCard('Weight (lb)'+(wp.length?' \u00b7 latest '+wp[wp.length-1].y.toFixed(1):''),wp.length?lineChart(wp.slice(-60),{color:'var(--accent)',d:1,label:'Weight over time'}):null,'Log a weigh-in to see the trend.'));
  frag.push(chartCard('Body fat %'+(bp.length?' \u00b7 latest '+bp[bp.length-1].y.toFixed(1):''),bp.length?lineChart(bp.slice(-60),{color:'var(--fat)',d:1,label:'Body fat over time'}):null,'Add body fat % to a weigh-in to see the trend.'));
  var k14=[]; for(var j=13;j>=0;j--) k14.push(addDays(t,-j));
  frag.push(chartCard('Calories, last 14 days (dashed = target)',barChart(k14,S.settings.targets.cal),null));
  frag.push(el('h2',{style:'font-family:var(--display);font-size:16px;margin:18px 2px 8px',text:'Weekly averages'}));
  var map={}; Object.keys(S.days).forEach(function(k){ (map[weekStart(k)]=map[weekStart(k)]||[]).push(k); });
  var ws=Object.keys(map).sort().reverse().slice(0,12), stats=ws.map(function(w){ return {w:w,s:dayStats(map[w])}; });
  stats.forEach(function(x,i){
    var older=null; for(var j=i+1;j<stats.length;j++){ if(stats[j].s.w!=null){ older=stats[j].s; break; } }
    var olderBf=null; for(var q=i+1;q<stats.length;q++){ if(stats[q].s.bf!=null){ olderBf=stats[q].s; break; } }
    var s=x.s;
    frag.push(el('div',{class:'card week'},el('h3',{text:monthDay(x.w)+' \u2013 '+monthDay(addDays(x.w,6))+' \u00b7 '+s.logged+(s.logged===1?' day':' days')+' logged'}),
      el('div',{class:'grid'},
        wcell('Avg calories',s.cal,0,''), wcell('Avg protein',s.p,0,' g'), wcell('Active burn',s.act||null,0,''),
        wcell('Avg weight',s.w,1,' lb',delta(s.w,older&&older.w,' lb',true)), wcell('Body fat',s.bf,1,'%',delta(s.bf,olderBf&&olderBf.bf,'%',true)), wcell('Avg deficit',s.def,0,''))));
  });
  return frag;
}
function tile(l,v,d,u,sub){ return el('div',{class:'tile'},el('small',{text:l}),el('b',{text:v!=null?fmt(v,d)+u:'\u2014'}),sub||null); }
function wcell(l,v,d,u,sub){ return el('div',{class:'cell'},el('small',{text:l}),el('b',{class:v!=null?'':'empty',text:v!=null?fmt(v,d)+u:'\u2014'}),sub||null); }
function chartCard(title,svg,emptyMsg){
  var c=el('div',{class:'card chart'},el('h2',{text:title}));
  if(svg){ var d=el('div'); d.innerHTML=svg; c.appendChild(d); } else c.appendChild(el('div',{class:'empty',style:'padding:14px 0',text:emptyMsg}));
  return c;
}

/* foods tab (search box + list persist across renders so typing never loses focus) */
var fInput=null, fList=null;
function viewFoods(){
  if(!fInput){
    fInput=el('input',{class:'search',type:'search',placeholder:'Search foods and recipes','aria-label':'Search foods and recipes',oninput:function(){ ui.fq=fInput.value; drawFoods(); }});
    fList=el('div',{class:'card',style:'padding:6px 16px'});
  }
  drawFoods();
  return [el('div',{class:'sbtns'},
    el('button',{class:'btn',type:'button',text:'+ New food',onclick:function(){ openFoodForm({}); }}),
    el('button',{class:'btn',type:'button',text:'+ New recipe',onclick:function(){ openRecipeForm({}); }})),fInput,fList];
}
function drawFoods(){
  fList.textContent='';
  var items=allItems().sort(function(a,b){ return (a.type===b.type?0:a.type==='recipe'?-1:1)||a.name.localeCompare(b.name); });
  var toks=ui.fq.trim().toLowerCase().split(/\s+/).filter(Boolean);
  items=items.filter(function(i){ var n=i.name.toLowerCase(); return toks.every(function(t){ return n.indexOf(t)>=0; }); });
  if(!items.length){ fList.appendChild(Object.keys(S.foods).length||Object.keys(S.recipes).length?el('div',{class:'empty',text:'Nothing matches.'}):emptyFoods()); return; }
  items.forEach(function(it){
    fList.appendChild(el('div',{class:'row'},
      el('button',{class:'info',type:'button',onclick:function(){ if(it.type==='food') openFoodForm({id:it.id}); else openRecipeForm({id:it.id}); }},
        el('span',{class:'n'},it.name,it.type==='recipe'?el('span',{class:'pill',text:'Recipe'}):null),
        el('span',{class:'m',text:it.serving+' \u00b7 '+fmt(it.m.cal)+' cal \u00b7 '+macroLine(it.m)}))));
  });
}

/* ---------- shell ---------- */
var TABS=[['today','Today','today'],['trends','Trends','trends'],['foods','Foods','foods']];
function render(){
  var app=$('app'); app.textContent='';
  var key=ui.cur;
  if(ui.tab==='today'){
    var di=el('input',{type:'date',value:key,'aria-label':'Pick a date',onchange:function(){ if(di.value){ ui.cur=di.value; render(); } },
      onclick:function(){ try{ di.showPicker&&di.showPicker(); }catch(e){} }});
    app.appendChild(el('div',{class:'top'},
      el('button',{class:'iconbtn',type:'button','aria-label':'Previous day',onclick:function(){ ui.cur=addDays(ui.cur,-1); render(); }},ico('left')),
      el('div',{class:'datebtn'},el('span',{class:'big',text:relLabel(key)}),el('span',{class:'sub',text:parseKey(key).toLocaleDateString(undefined,{weekday:'short',month:'long',day:'numeric'})}),di),
      el('button',{class:'iconbtn',type:'button','aria-label':'Next day',onclick:function(){ ui.cur=addDays(ui.cur,1); render(); }},ico('right')),
      el('button',{class:'iconbtn',type:'button','aria-label':'Targets and settings',onclick:openSettings},ico('sliders'))));
    put(app,viewToday());
  } else {
    app.appendChild(el('div',{class:'top'},el('div',{class:'datebtn',style:'text-align:left;padding-left:8px'},el('span',{class:'big',text:ui.tab==='trends'?'Trends':'Foods & recipes'})),
      el('button',{class:'iconbtn',type:'button','aria-label':'Targets and settings',onclick:openSettings},ico('sliders'))));
    put(app,ui.tab==='trends'?viewTrends():viewFoods());
  }
  var tabs=$('tabs'); tabs.textContent='';
  TABS.forEach(function(t){ tabs.appendChild(el('button',{class:'tab',type:'button','aria-current':ui.tab===t[0]?'page':null,onclick:function(){ ui.tab=t[0]; render(); window.scrollTo(0,0); }},ico(t[2]),el('span',{text:t[1]}))); });
  var fab=$('fab'); fab.textContent=''; fab.appendChild(ico('plus')); fab.appendChild(el('span',{text:'Add food'}));
  fab.parentNode.parentNode.style.display=ui.tab==='today'?'':'none';
  fab.onclick=function(){ if(ui.tab!=='today'){ ui.tab='today'; ui.cur=todayKey(); render(); } openAdd(); };
}
document.addEventListener('visibilitychange',function(){ if(!document.hidden){ var t=todayKey(); if(t!==ui.lastToday){ if(ui.cur===ui.lastToday) ui.cur=t; ui.lastToday=t; render(); } } });

/* ---------- local storage with optional encryption ----------
   Nothing here talks to a network. Data lives in this browser's localStorage.
   With a passphrase set, the whole log is stored as AES-256-GCM ciphertext
   (key derived with PBKDF2-SHA256, 600,000 rounds) and never written in plain text. */
var KEY_DATA='macro-tracker-data', KEY_VAULT='macro-tracker-vault', KEY_BAD='macro-tracker-data-unreadable';
var ITER=600000, vault=null, locked=false, saveTimer=null, saveChain=Promise.resolve();

function b64(buf){ var a=new Uint8Array(buf),s=''; for(var i=0;i<a.length;i++) s+=String.fromCharCode(a[i]); return btoa(s); }
function unb64(t){ var b=atob(t),a=new Uint8Array(b.length); for(var i=0;i<b.length;i++) a[i]=b.charCodeAt(i); return a; }
function cryptoOK(){ return !!(window.crypto&&window.crypto.subtle); }
function deriveKey(pass,salt,iter){
  if(!cryptoOK()) return Promise.reject(new Error('Encryption isn\u2019t available in this browser. Open the app over https or from a local file.'));
  if(!(iter>=100000&&iter<=5000000)) return Promise.reject(new Error('That file uses unsupported encryption settings.'));
  return crypto.subtle.importKey('raw',new TextEncoder().encode(pass),'PBKDF2',false,['deriveKey']).then(function(km){
    return crypto.subtle.deriveKey({name:'PBKDF2',salt:salt,iterations:iter,hash:'SHA-256'},km,{name:'AES-GCM',length:256},false,['encrypt','decrypt']); });
}
function encryptText(text,key){
  var iv=crypto.getRandomValues(new Uint8Array(12));
  return crypto.subtle.encrypt({name:'AES-GCM',iv:iv},key,new TextEncoder().encode(text)).then(function(ct){ return {iv:b64(iv),ct:b64(ct)}; });
}
function decryptText(rec,key){
  return crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(rec.iv)},key,unb64(rec.ct)).then(function(pt){ return new TextDecoder().decode(pt); });
}

function cleanColl(o){
  var out={}; if(!o||typeof o!=='object'||Array.isArray(o)) return out;
  Object.keys(o).forEach(function(k){
    if(!/^[A-Za-z0-9_.:@+-]{1,200}$/.test(k)||k==='__proto__'||k==='constructor'||k==='prototype') return;
    if(o[k]&&typeof o[k]==='object'&&!Array.isArray(o[k])) out[k]=o[k];
  });
  return out;
}
function cleanData(d){
  d=d&&typeof d==='object'?d:{};
  var days=cleanColl(d.days);
  Object.keys(days).forEach(function(k){ if(!/^\d{4}-\d{2}-\d{2}$/.test(k)) delete days[k]; else if(!Array.isArray(days[k].entries)) days[k].entries=[]; });
  return {foods:cleanColl(d.foods),recipes:cleanColl(d.recipes),days:days,settings:mergeSettings(d.settings)};
}
function applyData(d,merge){
  var c=cleanData(d);
  if(merge){ Object.assign(S.foods,c.foods); Object.assign(S.recipes,c.recipes); Object.assign(S.days,c.days); if(d&&d.settings) S.settings=c.settings; }
  else { S.foods=c.foods; S.recipes=c.recipes; S.days=c.days; S.settings=c.settings; }
}
function payload(){ return {app:'macro-tracker',v:1,exportedAt:new Date().toISOString(),data:{foods:S.foods,recipes:S.recipes,days:S.days,settings:S.settings}}; }

function scheduleSave(){ clearTimeout(saveTimer); saveTimer=setTimeout(doSave,250); }
function doSave(){
  clearTimeout(saveTimer);
  if(locked) return saveChain;
  var snap=JSON.stringify(S);
  saveChain=saveChain.then(function(){
    if(vault){
      return encryptText(snap,vault.key).then(function(box){
        localStorage.setItem(KEY_VAULT,JSON.stringify({v:1,kdf:'PBKDF2-SHA256',iter:vault.iter,salt:vault.salt,iv:box.iv,ct:box.ct}));
      });
    }
    localStorage.setItem(KEY_DATA,snap);
  }).catch(function(){ toast('Couldn\u2019t save on this device. Storage may be full or blocked.'); });
  return saveChain;
}
document.addEventListener('visibilitychange',function(){ if(document.hidden) doSave(); });
window.addEventListener('pagehide',doSave);

function download(name,text){
  var u=URL.createObjectURL(new Blob([text],{type:'application/json'}));
  var a=el('a',{href:u,download:name}); document.body.appendChild(a); a.click();
  setTimeout(function(){ URL.revokeObjectURL(u); a.remove(); },1500);
}

/* ---------- passphrase sheet ---------- */
function openPass(title,confirm,note,cb){
  openSheet(title,function(sh){
    var a=field('Passphrase','pp-a',{type:'password',autocomplete:confirm?'new-password':'current-password'});
    var b=confirm?field('Repeat passphrase','pp-b',{type:'password',autocomplete:'new-password'}):null;
    var err=el('p',{class:'err',hidden:true});
    function show(m){ err.textContent=m; err.hidden=false; }
    put(sh.body,[note?el('p',{class:'note',style:'text-align:left;margin:0 0 12px',text:note}):null,a.node,b&&b.node,err]);
    var go=el('button',{class:'btn primary',type:'button',text:'Continue'});
    go.addEventListener('click',function(){
      var v=a.input.value;
      if(confirm){
        if(v.length<8){ show('Use at least 8 characters. Several random words work well.'); return; }
        if(v!==b.input.value){ show('The two passphrases don\u2019t match.'); return; }
      } else if(!v){ show('Enter the passphrase.'); return; }
      err.hidden=true; go.disabled=true; go.textContent='Working\u2026';
      Promise.resolve().then(function(){ return cb(v,sh); }).catch(function(e){
        show((e&&e.message)||'Something went wrong.'); go.disabled=false; go.textContent='Continue'; });
    });
    sh.foot.appendChild(go);
    setTimeout(function(){ a.input.focus(); },50);
  });
}

/* ---------- privacy & backup ---------- */
var importInput=null;
function openPrivacy(){
  openSheet('Privacy & backup',function(sh){
    function draw(){
      sh.body.textContent='';
      var enc=!!vault;
      put(sh.body,[
        el('p',{class:'note',style:'text-align:left;margin:0 0 4px',text:'Your log stays on this device. There are no accounts, servers, analytics or network requests.'}),
        el('div',{class:'h3',text:'App lock'}),
        el('p',{class:'note',style:'text-align:left;margin:0 0 8px',text:enc?
          'Your data is encrypted on this device with your passphrase. If you forget it, the data cannot be recovered, so keep a backup.':
          'Your data is stored unencrypted in this browser. A passphrase encrypts it, so it stays unreadable even if someone gets into the browser\u2019s storage.'}),
        el('div',{class:'sbtns'},
          el('button',{class:'btn',type:'button',text:enc?'Change passphrase':'Set passphrase',onclick:setPass}),
          enc?el('button',{class:'btn',type:'button',text:'Lock now',onclick:function(){ doSave().then(function(){ location.reload(); }); }}):null),
        enc?el('button',{class:'btn',type:'button',style:'width:100%',text:'Remove passphrase',onclick:removePass}):null,
        el('div',{class:'h3',text:'Backup'}),
        el('p',{class:'note',style:'text-align:left;margin:0 0 8px',text:'Backups are the only way to move your data between devices or recover it. Export one regularly.'}),
        el('div',{class:'sbtns'},
          el('button',{class:'btn',type:'button',text:'Export backup',onclick:exportPlain}),
          el('button',{class:'btn',type:'button',text:'Export encrypted',onclick:exportEnc})),
        el('button',{class:'btn',type:'button',style:'width:100%',text:'Import a backup',onclick:importFile}),
        el('div',{class:'h3',text:'Erase'}),
        eraseBtn()
      ]);
    }
    function setPass(){
      openPass(vault?'Change passphrase':'Set passphrase',true,'Choose something only you know. There is no reset: if you lose it and have no backup, the data is gone.',function(pass,psh){
        var salt=crypto.getRandomValues(new Uint8Array(16));
        return deriveKey(pass,salt,ITER).then(function(key){ vault={key:key,salt:b64(salt),iter:ITER}; return doSave(); }).then(function(){
          try{ localStorage.removeItem(KEY_DATA); }catch(e){}
          psh.close(); draw(); toast('Passphrase set. Your data is now encrypted.'); });
      });
    }
    function removePass(){
      vault=null;
      doSave().then(function(){ try{ localStorage.removeItem(KEY_VAULT); }catch(e){} draw(); toast('Passphrase removed. Data is stored unencrypted.'); });
    }
    function eraseBtn(){
      var b=el('button',{class:'btn danger',type:'button',style:'width:100%',text:'Erase all data on this device'});
      armDelete(b,'Erase all data on this device',function(){
        try{ localStorage.removeItem(KEY_DATA); localStorage.removeItem(KEY_VAULT); localStorage.removeItem(KEY_BAD); }catch(e){}
        S.foods={}; S.recipes={}; S.days={}; S.settings=mergeSettings(null); vault=null;
        sh.close(); render(); toast('All data erased');
      });
      return b;
    }
    sh.refresh=null; draw();
  });
}
function exportPlain(){ download('macro-tracker-backup-'+todayKey()+'.json',JSON.stringify(payload(),null,1)); toast('Backup saved to your downloads. It is not encrypted.'); }
function exportEnc(){
  openPass('Encrypt backup',true,'This passphrase protects the backup file. It can differ from your app lock.',function(pass,sh){
    var salt=crypto.getRandomValues(new Uint8Array(16));
    return deriveKey(pass,salt,ITER).then(function(key){ return encryptText(JSON.stringify(payload()),key); }).then(function(box){
      download('macro-tracker-backup-'+todayKey()+'.enc.json',JSON.stringify({app:'macro-tracker',v:1,enc:true,kdf:'PBKDF2-SHA256',iter:ITER,salt:b64(salt),iv:box.iv,ct:box.ct}));
      sh.close(); toast('Encrypted backup saved to your downloads');
    });
  });
}
function importFile(){
  if(!importInput){
    importInput=el('input',{type:'file',accept:'.json,application/json',style:'display:none','aria-hidden':'true'});
    importInput.addEventListener('change',function(){
      var f=importInput.files&&importInput.files[0]; importInput.value=''; if(!f) return;
      if(f.size>20000000){ toast('That file is too large to be a backup.'); return; }
      var rd=new FileReader();
      rd.onload=function(){
        var obj; try{ obj=JSON.parse(rd.result); }catch(e){ toast('That file isn\u2019t a valid backup.'); return; }
        if(!obj||obj.app!=='macro-tracker'){ toast('That file isn\u2019t a Macro tracker backup.'); return; }
        if(obj.enc){
          openPass('Unlock backup',false,'Enter the passphrase this backup was encrypted with.',function(pass,sh){
            return deriveKey(pass,unb64(obj.salt),obj.iter).then(function(key){ return decryptText(obj,key); })
              .then(function(txt){ var p=JSON.parse(txt); sh.close(); confirmImport(p.data); },
                    function(){ throw new Error('That passphrase didn\u2019t work.'); });
          });
        } else confirmImport(obj.data);
      };
      rd.readAsText(f);
    });
    document.body.appendChild(importInput);
  }
  importInput.click();
}
function confirmImport(data){
  var c=cleanData(data), nf=Object.keys(c.foods).length, nr=Object.keys(c.recipes).length, nd=Object.keys(c.days).length;
  if(!nf&&!nr&&!nd){ toast('That backup is empty.'); return; }
  openSheet('Import backup',function(sh){
    put(sh.body,[el('p',{style:'margin:4px 0 8px',text:'This backup has '+nf+' foods, '+nr+' recipes and '+nd+' logged days.'}),
      el('p',{class:'note',style:'text-align:left',text:'Merge adds it to what\u2019s here; where both have the same food or day, the backup wins. Replace swaps everything on this device for the backup.'})]);
    sh.foot.appendChild(el('button',{class:'btn',type:'button',text:'Replace',onclick:function(){ applyData(data,false); doSave(); sh.close(); render(); refreshSheets(); toast('Backup restored'); }}));
    sh.foot.appendChild(el('button',{class:'btn primary',type:'button',text:'Merge',onclick:function(){ applyData(data,true); doSave(); sh.close(); render(); refreshSheets(); toast('Backup merged'); }}));
  });
}

/* ---------- starter foods (approximate values) ---------- */
var STARTER=[
 ['Egg, large (cooked)','1 large',78,6.3,0.6,5.3],['Greek yogurt, nonfat plain','1 container (170 g)',100,17,6,0.7],
 ['Cottage cheese, 2%','1 cup',183,24,9,5],['Chicken breast, cooked','4 oz',187,35,0,4],['Salmon, cooked','4 oz',233,25,0,14],
 ['Brown rice, cooked','1 cup',218,4.5,46,1.6],['Oats, dry','1/2 cup',150,5,27,3],['Whole wheat bread','1 slice',80,4,14,1],
 ['Sweet potato, baked','1 medium',112,2,26,0.1],['Black beans, cooked','1/2 cup',114,7.6,20,0.5],['Banana','1 medium',105,1.3,27,0.4],
 ['Apple','1 medium',95,0.5,25,0.3],['Blueberries','1 cup',84,1.1,21,0.5],['Broccoli, chopped','1 cup',31,2.6,6,0.3],
 ['Avocado','1/2 fruit',120,1.5,6,11],['Almonds','1 oz (23 nuts)',164,6,6,14],['Peanut butter','2 tbsp',188,8,6,16],
 ['Olive oil','1 tbsp',119,0,0,13.5],['Milk, 2%','1 cup',122,8,12,4.8],['Protein powder (generic)','1 scoop',120,24,3,2]
];
function addStarterFoods(){
  STARTER.forEach(function(r,i){ S.foods['starter-'+i]={name:r[0],serving:r[1],cal:r[2],p:r[3],c:r[4],f:r[5]}; });
  scheduleSave(); render(); refreshSheets(); toast('Added 20 common foods. Check labels for exact numbers.');
}
function emptyFoods(){
  return el('div',{class:'empty'},el('div',{text:'No saved foods yet.'}),
    el('button',{class:'btn',type:'button',style:'margin-top:12px',text:'Add 20 common foods',onclick:addStarterFoods}),
    el('div',{style:'margin-top:8px;font-size:12px',text:'The values are approximate. You can also create your own with \u201c+ New food\u201d, using the numbers on the label.'}));
}

/* ---------- lock screen & startup ---------- */
function showLock(rec){
  locked=true;
  var inp=el('input',{class:'search',type:'password',placeholder:'Passphrase',autocomplete:'current-password','aria-label':'Passphrase'});
  var err=el('p',{class:'err',hidden:true}), btn=el('button',{class:'btn primary',type:'button',style:'width:100%',text:'Unlock'});
  var wrap=el('div',{class:'lockscreen'},el('div',{class:'lockbox'},el('h1',{text:'Macro tracker'}),el('p',{class:'note',text:'Your data is encrypted on this device.'}),inp,err,btn));
  function go(){
    btn.disabled=true; err.hidden=true; btn.textContent='Unlocking\u2026';
    deriveKey(inp.value,unb64(rec.salt),rec.iter).then(function(key){
      return decryptText(rec,key).then(function(txt){ applyData(JSON.parse(txt),false); vault={key:key,salt:rec.salt,iter:rec.iter}; locked=false; wrap.remove(); render(); });
    }).catch(function(e){
      err.textContent=(e&&e.name==='OperationError')||!e?'That passphrase didn\u2019t work.':(e.message||'That passphrase didn\u2019t work.'); err.hidden=false; btn.disabled=false; btn.textContent='Unlock'; inp.select(); });
  }
  btn.addEventListener('click',go); inp.addEventListener('keydown',function(e){ if(e.key==='Enter') go(); });
  document.body.appendChild(wrap); setTimeout(function(){ inp.focus(); },50);
}
function boot(){
  try{ if(navigator.storage&&navigator.storage.persist) navigator.storage.persist(); }catch(e){}
  render();
  var vraw=null, draw=null;
  try{ vraw=localStorage.getItem(KEY_VAULT); draw=localStorage.getItem(KEY_DATA); }catch(e){ toast('This browser is blocking storage, so nothing can be saved.'); }
  if(vraw){ try{ showLock(JSON.parse(vraw)); }catch(e){ locked=true; toast('The encrypted data on this device is unreadable.'); } }
  else if(draw){
    try{ applyData(JSON.parse(draw),false); render(); }
    catch(e){ locked=true; try{ localStorage.setItem(KEY_BAD,draw); }catch(x){} toast('Saved data couldn\u2019t be read. It has been kept aside, and nothing was overwritten.'); }
  }
  if('serviceWorker' in navigator&&/^https?:$/.test(location.protocol)){ navigator.serviceWorker.register('sw.js').catch(function(){}); }
}
boot();

})();
