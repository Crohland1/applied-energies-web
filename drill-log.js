
const $=s=>document.querySelector(s);
const fields=[...document.querySelectorAll('[data-field]')];
const rows='ABCDEFGHIJKLMN'.split('');
let currentId=null, report={layout:'straight',pages:[{holes:{}}],holes:{}}, pageIndex=0, dirty=false;
const key='appliedEnergiesReportsV1';
const recentKey='appliedEnergiesRecentValuesV1';
const getRecent=()=>{try{return JSON.parse(localStorage.getItem(recentKey)||'{}')}catch(e){return {}}};
const recentValues=getRecent();
const drillerKey='appliedEnergiesLocalDrillerV1';
function localDate(value=new Date()){const d=new Date(value);if(!Number.isFinite(d.getTime()))return '';return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;}
let createdAt=new Date().toISOString();
function newFields(){let driller='';try{driller=localStorage.getItem(drillerKey)??recentValues.drillers?.[0]??''}catch(e){}return {startDate:localDate(),blastingCo:'Applied Energies LLC',drillers:driller};}
$('[data-field="drillers"]').addEventListener('change',e=>{try{localStorage.setItem(drillerKey,e.target.value.trim())}catch(err){}});
function setupRecentSuggestions(){
 fields.forEach((field,index)=>{
  if(field.readOnly||field.type==='date')return;
  const id='recent-'+field.dataset.field;
  let dl=document.getElementById(id);
  if(!dl){dl=document.createElement('datalist');dl.id=id;document.body.appendChild(dl)}
  field.setAttribute('list',id);
  const refresh=()=>{dl.innerHTML='';(recentValues[field.dataset.field]||[]).forEach(value=>{const option=document.createElement('option');option.value=value;dl.appendChild(option)})};
  const remember=()=>{const value=field.value.trim();if(!value)return;const list=recentValues[field.dataset.field]||[];recentValues[field.dataset.field]=[value,...list.filter(v=>v!==value)].slice(0,12);try{localStorage.setItem(recentKey,JSON.stringify(recentValues))}catch(e){}refresh()};
  field.addEventListener('change',remember);
  field.addEventListener('blur',remember);
  refresh();
 });
}
const getStore=()=>{try{return JSON.parse(localStorage.getItem(key)||'{}')}catch(e){return {}}};
const setStore=o=>localStorage.setItem(key,JSON.stringify(o));
const cellKey=(r,c)=>r+'-'+c;
const thresholdColors=[['yellow','#fde047'],['orange','#fb923c'],['red','#f87171']];
function effectiveColor(h){
 if(h.ob===undefined||h.ob===null||String(h.ob).trim()==='')return '#fff';
 const ob=Number(h.ob);if(!Number.isFinite(ob))return '#fff';
 const matched=thresholdColors.map(([name,color])=>({value:report.thresholds?.[name],color})).filter(t=>t.value!==undefined&&t.value!==''&&Number.isFinite(Number(t.value))&&ob>Number(t.value));
 matched.sort((a,b)=>Number(b.value)-Number(a.value));
 return matched[0]?.color||'#fff';
}
function applyHoleColor(wrap,h){const color=effectiveColor(h);wrap.style.setProperty('--hole-color',color);wrap.style.backgroundColor=color;paintReportPattern(wrap,h);}
function refreshHoleColors(){document.querySelectorAll('#holeGrid .hole').forEach(wrap=>{const id=wrap.dataset.cell;applyHoleColor(wrap,report.pages[pageIndex]?.holes?.[id]||{})});}
function syncThresholdControls(){for(const [name] of thresholdColors)document.getElementById('threshold'+name[0].toUpperCase()+name.slice(1)).value=report.thresholds?.[name]??'';}
for(const [name] of thresholdColors){document.getElementById('threshold'+name[0].toUpperCase()+name.slice(1)).addEventListener('input',e=>{report.thresholds ||= {};if(e.target.value==='')delete report.thresholds[name];else report.thresholds[name]=e.target.value;refreshHoleColors();markDirty()});}


 // Report-only grouping: IDs are stored on existing hole records, never on a separate grid.
 const MAX_REPORT_PATTERNS=3; // Increase to 4 when the fourth group is released.
 const REPORT_PATTERN_STYLES=['','2px solid #9333ea','2px dashed #0891b2','2px dotted #b45309'];
 let patternAssignmentMode=0;
 function extraReportPatterns(){return Array.isArray(report.extraPatterns)?report.extraPatterns.slice(0,MAX_REPORT_PATTERNS-1):[]}
 function reportPatternId(h){const n=Number(h.patternGroup);return Number.isInteger(n)&&n>=2&&n<=extraReportPatterns().length+1?n:1}
 function reportPatternEntries(){return (report.pages||[{holes:report.holes||{}}]).flatMap(p=>Object.values(p.holes||{}))}
 function reportPatternSettings(){
  const f=k=>$('[data-field="'+k+'"]')?.value||'';
  return [{pattern:f('pattern'),diameter:f('diameter'),material:f('materialType')==='Custom'?f('customMaterial'):f('materialType'),weight:f('materialWeight'),manual:extraReportPatterns().length?report.primaryPatternManualTonnage??'':(f('tonnageManual')==='1'?f('tonnage'):'')},...extraReportPatterns()];
 }
 function reportPatternTotals(entries,configs){
  return configs.map((config,i)=>{
   const members=entries.filter(h=>{const n=Number(h.patternGroup);return (Number.isInteger(n)&&n>=2&&n<=configs.length?n:1)===i+1});
   const count=members.filter(h=>(h.depth!==undefined&&h.depth!=='')||(h.ob!==undefined&&h.ob!=='')).length;
   const depths=members.filter(h=>h.depth!==undefined&&h.depth!==''&&Number.isFinite(Number(h.depth))&&Number(h.depth)>0).map(h=>Number(h.depth));
   const footage=members.filter(h=>h.depth!==undefined&&h.depth!==''&&Number.isFinite(Number(h.depth))).reduce((a,h)=>a+Number(h.depth),0);
   const m=String(config.pattern||'').match(/(\d+(?:\.\d+)?)\s*(?:ft|feet|['’”"])?\s*(?:x|×|\*)\s*(\d+(?:\.\d+)?)/i);
   const weight=Number(config.weight),manual=String(config.manual??'').trim();
   let tons=null;
   if(manual!==''){if(Number.isFinite(Number(manual))&&Number(manual)>=0)tons=Number(manual)}
   else if(depths.length&&m&&Number(m[1])>0&&Number(m[2])>0&&Number.isFinite(weight)&&weight>0){
    // Same existing Drill Log material estimate, applied to the recorded group only.
    tons=Number(m[1])*Number(m[2])*depths.reduce((a,b)=>a+b,0)/27*weight;
   }
   return {id:i+1,count,footage,tons,incomplete:(depths.length>0||manual!=='')&&tons===null,config};
  });
 }
 function paintReportPattern(wrap,h){const id=reportPatternId(h);wrap.dataset.patternGroup=String(id);wrap.style.outline=REPORT_PATTERN_STYLES[id-1]||'';wrap.style.outlineOffset=id>1?'-2px':'';if(id>1)wrap.style.setProperty('print-color-adjust','exact')}
 function assignReportPattern(id,group){
  const holes=report.pages[pageIndex].holes;
  if(group===1){if(holes[id]){delete holes[id].patternGroup;if(!Object.keys(holes[id]).length)delete holes[id]}}
  else{holes[id] ||= {};holes[id].patternGroup=group}
 }
 function refreshReportPatternMarkers(){document.querySelectorAll('#holeGrid .hole').forEach(w=>paintReportPattern(w,report.pages[pageIndex].holes[w.dataset.cell]||{}))}
 function reportPatternSummary(print=false){
  const div=document.createElement('div');div.style.cssText=print?'display:flex;gap:5px;flex-wrap:wrap;font-size:8px;margin-top:3px;':'display:flex;gap:8px;flex-wrap:wrap;margin-top:8px;';
  const totals=reportPatternTotals(reportPatternEntries(),reportPatternSettings());
  totals.forEach(t=>{
   const item=document.createElement('div');item.style.cssText='flex:1 1 100px;padding:3px 5px;border:1px solid #999;border-radius:3px;';
   if(t.id>1)item.style.border=REPORT_PATTERN_STYLES[t.id-1];
   const name=document.createElement('strong');name.textContent='P'+t.id+' · '+(t.config.pattern||'Pattern not set');
   const desc=document.createElement('div');desc.textContent=[t.config.diameter?'Bit: '+String(t.config.diameter).trim():'Bit size not set',t.config.material||'',t.config.weight?String(t.config.weight)+' t/yd³':''].filter(Boolean).join(' · ');
   const totalsLine=document.createElement('div');totalsLine.textContent=t.count+' holes · '+fmt(t.footage)+' ft · '+(t.incomplete?'Tonnage pending':t.tons===null?'—':fmt(t.tons)+' tons'+(String(t.config.manual??'').trim()?' (manual)':''));
   item.append(name,desc,totalsLine);div.append(item);
  });return div;
 }
 function refreshReportPatternSummary(){
  const host=document.getElementById('reportPatternSummary');if(host){host.replaceChildren();if(extraReportPatterns().length)host.append(reportPatternSummary());}
 }
 function renderReportPatternControls(){
  const grid=$('#holeGrid'),tonnage=$('[data-field="tonnage"]');if(!grid)return;
  let host=document.getElementById('reportPatternControls');
  if(!host){host=document.createElement('div');host.id='reportPatternControls';host.className='no-print';host.style.cssText='border:1px solid #aaa;border-radius:6px;padding:8px;margin:6px 0;';grid.parentElement.before(host)}
  host.replaceChildren();
  const extras=extraReportPatterns();tonnage.readOnly=extras.length>0;
  const buttons=document.createElement('div');buttons.style.cssText='display:flex;gap:6px;flex-wrap:wrap;align-items:center;';
  const makeButton=(label,action)=>{const b=document.createElement('button');b.type='button';b.className='secondary';b.textContent=label;b.addEventListener('click',action);return b};
  if(extras.length<MAX_REPORT_PATTERNS-1)buttons.append(makeButton('Add Pattern '+(extras.length+2),()=>{
   if(!extras.length&&$('[data-field="tonnageManual"]').value==='1'){
    if(!confirm('Keep the existing manual tonnage as the Pattern 1 override? Review it after assigning holes.'))return;
    report.primaryPatternManualTonnage=tonnage.value;
   }
   const primary=reportPatternSettings()[0];
   report.extraPatterns=[...extras,{pattern:'',diameter:primary.diameter,material:primary.material,weight:primary.weight,manual:''}];
   $('[data-field="tonnageManual"]').value='0';markDirty();renderReportPatternControls();updateMetrics();
  }));
  if(extras.length){
   const hint=document.createElement('div');hint.textContent=patternAssignmentMode?'Assignment mode: tap individual squares or row letters (recorded holes only). Select P1 to reset.':'Select a pattern, then tap squares or row letters. Press Done to enter depths.';
   hint.style.cssText='margin:6px 0;font-size:12px;';
   for(let id=1;id<=extras.length+1;id++){
    const b=makeButton('Pattern '+id,()=>{patternAssignmentMode=id;document.activeElement?.blur();renderReportPatternControls()});
    if(id>1)b.style.border=REPORT_PATTERN_STYLES[id-1];b.setAttribute('aria-pressed',String(patternAssignmentMode===id));if(patternAssignmentMode===id)b.style.boxShadow='0 0 0 2px #111';buttons.append(b);
   }
   if(patternAssignmentMode)buttons.append(makeButton('Done',()=>{patternAssignmentMode=0;renderReportPatternControls()}));
   buttons.append(makeButton('Remove last pattern',()=>{
    const last=extras.length+1;
    if(reportPatternEntries().some(h=>Number(h.patternGroup)===last)){alert('Reassign the holes in Pattern '+last+' before removing it.');return}
    if(!confirm('Remove Pattern '+last+' and its settings?'))return;
    report.extraPatterns=extras.slice(0,-1);patternAssignmentMode=0;
    if(!report.extraPatterns.length){
     const saved=String(report.primaryPatternManualTonnage??'');tonnage.value=saved;
     $('[data-field="tonnageManual"]').value=saved.trim()?'1':'0';delete report.primaryPatternManualTonnage;delete report.extraPatterns;
    }
    renderReportPatternControls();markDirty();updateMetrics();
   }));
   host.append(buttons,hint);
   const form=document.createElement('div');form.style.cssText='display:flex;flex-wrap:wrap;gap:8px;';
   const inputFor=(parent,label,value,change,type='text')=>{
    const wrap=document.createElement('label');wrap.style.cssText='display:block;flex:1 1 95px;min-width:80px;font-size:12px;';
    wrap.textContent=label;const input=document.createElement('input');input.type=type;input.value=value??'';input.style.cssText='width:100%;box-sizing:border-box;';if(type==='number'){input.min='0';input.step='any';input.inputMode='decimal'}
    input.addEventListener('input',()=>{change(input.value);markDirty();updateMetrics()});wrap.append(input);parent.append(wrap);return input;
   };
   inputFor(form,'P1 manual tons (optional)',report.primaryPatternManualTonnage??'',value=>{report.primaryPatternManualTonnage=value},'number');
   extras.forEach((config,index)=>{
    const group=document.createElement('fieldset');group.style.cssText='display:flex;flex:1 1 260px;gap:5px;flex-wrap:wrap;border:1px solid #999;border-radius:4px;padding:5px;min-width:0;';
    const legend=document.createElement('legend');legend.textContent='Pattern '+(index+2);group.append(legend);
    inputFor(group,'Pattern (ft)',config.pattern,value=>{config.pattern=value});
    inputFor(group,'Bit size (in)',config.diameter,value=>{config.diameter=value});
    inputFor(group,'Material',config.material,value=>{config.material=value});
    inputFor(group,'Tons / yd³',config.weight,value=>{config.weight=value},'number');
    inputFor(group,'Manual tons (optional)',config.manual,value=>{config.manual=value},'number');
    form.append(group);
   });
   const summary=document.createElement('div');summary.id='reportPatternSummary';host.append(form,summary);refreshReportPatternSummary();
  }else host.append(buttons);
  if(!grid.dataset.patternEvents){
   grid.dataset.patternEvents='1';
   grid.addEventListener('pointerdown',event=>{if(patternAssignmentMode&&event.target.closest('.hole,.rowhead'))event.preventDefault()},true);
   grid.addEventListener('click',event=>{
    if(!patternAssignmentMode)return;
    const square=event.target.closest('.hole'),row=event.target.closest('.rowhead');
    if(!square&&!row)return;event.preventDefault();event.stopImmediatePropagation();
    if(square)assignReportPattern(square.dataset.cell,patternAssignmentMode);
    else{const prefix=row.textContent.trim()+'-';for(const id of Object.keys(report.pages[pageIndex].holes))if(id.startsWith(prefix))assignReportPattern(id,patternAssignmentMode)}
    refreshReportPatternMarkers();report.completed=false;markDirty();updateMetrics();
   },true);
  }
 }

function buildGrid(){
 const grid=$('#holeGrid');grid.innerHTML='';
 const page=report.pages?.[pageIndex]||{holes:{}};
 const holes=page.holes||{};
 const corner=document.createElement('div');corner.className='corner';grid.append(corner);
 for(let c=1;c<=25;c++){let d=document.createElement('div');d.className='colhead';d.textContent=c;grid.append(d)}
 rows.forEach((r,ri)=>{
  let rh=document.createElement('div');rh.className='rowhead';rh.textContent=r;grid.append(rh);
  for(let c=1;c<=25;c++){
   let wrap=document.createElement('div');wrap.className='hole';wrap.dataset.cell=cellKey(r,c);
   if(report.layout==='offset' && ri%2===1) wrap.style.transform='translateX(50%)';
   let ob=document.createElement('input');ob.className='ob';ob.type='text';ob.inputMode='numeric';ob.maxLength=2;ob.pattern='[0-9]{0,2}';ob.setAttribute('aria-label',`Row ${r} column ${c} overburden`);
   let extra=document.createElement('input');extra.className='extra';extra.type='text';extra.setAttribute('aria-label',`Row ${r} column ${c} additional note`);
   let dep=document.createElement('input');dep.className='depth';dep.type='number';dep.min='0';dep.step='0.1';dep.inputMode='decimal';dep.setAttribute('aria-label',`Row ${r} column ${c} depth drilled`);
   const h=holes[cellKey(r,c)]||{};
   applyHoleColor(wrap,h);
   ob.value=h.ob??'';extra.value=h.extra??'';dep.value=h.depth??'';
   ob.addEventListener('input',()=>{ob.value=ob.value.replace(/\D/g,'').slice(0,2);setHole(r,c,'ob',ob.value,pageIndex);applyHoleColor(wrap,report.pages[pageIndex].holes[cellKey(r,c)]||{});updateMetrics()});
   extra.addEventListener('input',()=>{setHole(r,c,'extra',extra.value,pageIndex)});
   dep.addEventListener('input',()=>{setHole(r,c,'depth',dep.value,pageIndex);updateMetrics()});
    const detailBtn=document.createElement('button');detailBtn.type='button';detailBtn.className='hole-detail-btn';
    const hasDetails=holeHasDetails(h);detailBtn.textContent=hasDetails?holeDetailMarker(h):'';detailBtn.title=holeDetailTitle(r,c,h);detailBtn.setAttribute('aria-label',detailBtn.title);
    detailBtn.classList.toggle('has-details',hasDetails);detailBtn.classList.toggle('wet',String(h.status||'').toLowerCase()==='wet');
    detailBtn.addEventListener('pointerdown',e=>e.stopPropagation());
    detailBtn.addEventListener('click',e=>{e.stopPropagation();openHoleDetails(r,c,pageIndex)});
    wrap.append(ob,extra,dep,detailBtn);grid.append(wrap);
  }
 });
 updatePageSelector();
 syncThresholdControls();
 loadPageComments();
 renderReportPatternControls();
}
function updatePageSelector(){
 const select=$('#pageSelect');if(!select)return;
 select.innerHTML='';(report.pages||[]).forEach((p,i)=>{const o=document.createElement('option');o.value=i;o.textContent=`${i+1}`;select.append(o)});
 select.value=String(pageIndex);select.disabled=(report.pages||[]).length<2;$('#deletePageBtn').disabled=pageIndex===0;
}
function setHole(r,c,k,v,whichPage=pageIndex){let id=cellKey(r,c);const holes=report.pages[whichPage].holes;holes[id] ||= {};if(v==='')delete holes[id][k];else holes[id][k]=v;if(!Object.keys(holes[id]).length)delete holes[id];markDirty()}
 function holeCoord(r,c){return `${r}-${String(c).padStart(2,'0')}`}
 function holeHasDetails(h){return Boolean((h.status||'').trim()||(h.geologyNotes||'').trim())}
 function holeDetailMarker(h){const map={'Complete':'✓','In progress':'D','Not drilled':'—','Wet':'W','Soft/void':'S','Caved / collapsing':'C','Blocked / refusal':'B','Redrill required':'R','Other':'O'};return map[h.status]||(h.geologyNotes?'N':'')}
 function holeDetailTitle(r,c,h){const bits=[h.status,h.geologyNotes?'geology note saved':''].filter(Boolean);return `Status and geology notes for hole ${holeCoord(r,c)}${bits.length?` — ${bits.join('; ')}`:''}`}
 let activeHoleDetails=null;
 function setHoleStatusForEdit(status,notes){
  const allowed=['','Not drilled','Wet','Soft/void','Caved / collapsing','Other'];
  const original=String(status||'');
  const legacy=!!original&&!allowed.includes(original);
  $('#holeStatusSelect').value=legacy?'Other':original;
  const text=String(notes||'');
  const legacyLine='Previous status: '+original;
  $('#holeGeologyNotes').value=legacy&&!text.split('\n').includes(legacyLine)?[text,legacyLine].filter(Boolean).join('\n'):text;
 }
 function openHoleDetails(r,c,whichPage=pageIndex){
  activeHoleDetails={page:whichPage,id:cellKey(r,c),row:r,column:c};
  const hole=report.pages[whichPage]?.holes?.[cellKey(r,c)]||{};
  $('#holeDetailsTitle').textContent=`Hole ${holeCoord(r,c)} · Status and geology notes`;
  setHoleStatusForEdit(hole.status,hole.geologyNotes);
  $('#holeDetailsOverlay').hidden=false;$('#holeStatusSelect').focus();
 }
 function closeHoleDetails(saveChanges=false){
  if(!activeHoleDetails)return;
  if(saveChanges){
   const {page,id}=activeHoleDetails;const holes=report.pages[page].holes;holes[id] ||= {};
   const status=$('#holeStatusSelect').value.trim(),notes=$('#holeGeologyNotes').value.trim();
   if(status)holes[id].status=status;else delete holes[id].status;
   if(notes)holes[id].geologyNotes=notes;else delete holes[id].geologyNotes;
   if(!Object.keys(holes[id]).length)delete holes[id];markDirty();
   if(page===pageIndex)buildGrid();
  }
  activeHoleDetails=null;$('#holeDetailsOverlay').hidden=true;
 }
 $('#holeStatusSelect').addEventListener('input',markDirty);$('#holeGeologyNotes').addEventListener('input',markDirty);$('#holeStatusSelect').addEventListener('change',markDirty);$('#holeGeologyNotes').addEventListener('change',markDirty);$('#saveHoleDetails').addEventListener('click',()=>closeHoleDetails(true));
 $('#cancelHoleDetails').addEventListener('click',()=>closeHoleDetails(false));
 $('#holeDetailsOverlay').addEventListener('click',e=>{if(e.target.id==='holeDetailsOverlay')closeHoleDetails(false)});
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('#holeDetailsOverlay').hidden)closeHoleDetails(false)});
function loadPageComments(){
 const box=$('[data-field="comments"]');
 box.value=report.pages[pageIndex]?.comments??'';
}
function syncPageComments(){
 if(report.pages[pageIndex])report.pages[pageIndex].comments=$('[data-field="comments"]').value;
}
function fieldData(){let o={};fields.forEach(f=>o[f.dataset.field]=f.value);return o}
function fillFields(data){
 patternAssignmentMode=0;
 fields.forEach(f=>f.value=f.dataset.field==='comments'?'':(data?.[f.dataset.field]??''));
 // Older saved reports predate the tonnage override flag. Preserve any saved
 // tonnage as a manual value so reopening the report cannot silently replace it.
 const manualTonnage=$('[data-field="tonnageManual"]');
 if(manualTonnage && data && !Object.prototype.hasOwnProperty.call(data,'tonnageManual') && String(data.tonnage??'').trim()) manualTonnage.value='1';
 const known=['Granite','Silica Sand','Limestone','Basalt'];
 const savedType=data?.materialType||'';
 if(savedType && !known.includes(savedType) && savedType!=='Custom'){
  $('[data-field="materialType"]').value='Custom';
  $('[data-field="customMaterial"]').value=savedType;
 }
 const isCustom=$('[data-field="materialType"]').value==='Custom';
 $('#customMaterialWrap').classList.toggle('hidden',!isCustom);
 const defaults={'Granite':2.3,'Silica Sand':1.77,'Limestone':2.2,'Basalt':2.4};
 const weightField=$('[data-field="materialWeight"]');
 if(data?.materialWeight!==undefined && data.materialWeight!=='') weightField.value=data.materialWeight;
 else if(data?.customWeight!==undefined && data.customWeight!=='') weightField.value=data.customWeight;
 else weightField.value=defaults[$('[data-field="materialType"]').value]??'';
}
const ACTIVE_DRAFT_KEY='appliedEnergiesDrillLogActiveDraftV1';let activeDraftTimer=null,restoredHoleDetailsDraft=null;
function clearActiveDraft(){if(activeDraftTimer)clearTimeout(activeDraftTimer);activeDraftTimer=null;try{localStorage.removeItem(ACTIVE_DRAFT_KEY)}catch(e){}}
function saveActiveDraft(){if(!dirty)return;try{syncPageComments();const savedReport=JSON.parse(JSON.stringify(report));delete savedReport.holes;savedReport.pages||=[{holes:{}}];const overlay=$('#holeDetailsOverlay');const modal=activeHoleDetails&&overlay&&!overlay.hidden?{...activeHoleDetails,status:$('#holeStatusSelect').value,notes:$('#holeGeologyNotes').value}:null;localStorage.setItem(ACTIVE_DRAFT_KEY,JSON.stringify({id:currentId||null,createdAt,updated:new Date().toISOString(),pageIndex,fields:fieldData(),report:savedReport,modal}));$('#saveStatus').textContent='Draft autosaved · '+new Date().toLocaleTimeString()}catch(e){$('#saveStatus').textContent='Autosave unavailable — check device storage'}}
function scheduleActiveDraftSave(){if(activeDraftTimer)clearTimeout(activeDraftTimer);activeDraftTimer=setTimeout(saveActiveDraft,350)}
function restoreActiveDraft(){try{const d=JSON.parse(localStorage.getItem(ACTIVE_DRAFT_KEY)||'null');if(!d||!d.report)return;currentId=d.id||null;createdAt=d.createdAt||(currentId?creationDate(getStore()[currentId]||d):d.updated)||new Date().toISOString();report=JSON.parse(JSON.stringify(d.report));delete report.holes;if(!Array.isArray(report.pages)||!report.pages.length)report.pages=[{holes:{}}];pageIndex=Math.max(0,Math.min(Number(d.pageIndex)||0,report.pages.length-1));fillFields(d.fields||{});$('#layoutSelect').value=report.layout||'straight';const saved=currentId?getStore()[currentId]:null;$('#reportTitle').textContent=saved?label(saved):'Recovered autosaved drilling draft';$('#saveStatus').textContent='Recovered autosaved draft · '+new Date(d.updated||Date.now()).toLocaleString();restoredHoleDetailsDraft=d.modal||null;dirty=true}catch(e){restoredHoleDetailsDraft=null}}
window.addEventListener('pagehide',saveActiveDraft);window.addEventListener('beforeunload',saveActiveDraft);
function markDirty(){dirty=true;$('#saveStatus').textContent='Changes pending autosave';scheduleActiveDraftSave()}
function updateMetrics(){
 const entries=(report.pages||[{holes:report.holes||{}}]).flatMap(p=>Object.values(p.holes||{}));
 const drilled=entries.filter(h=>h.depth!==undefined && h.depth!=='' && Number.isFinite(Number(h.depth)));
 const overburden=entries.filter(h=>h.ob!==undefined && h.ob!=='' && Number.isFinite(Number(h.ob)));
 const depths=drilled.map(h=>Number(h.depth));
 const obs=overburden.map(h=>Number(h.ob));
 const sumD=depths.reduce((a,b)=>a+b,0);
 const range=obs.length?`${Math.min(...obs)}–${Math.max(...obs)} ft`:'';
 $('#mHoles').textContent=entries.filter(h=>(h.depth!==undefined&&h.depth!=='')||(h.ob!==undefined&&h.ob!=='')).length;
 $('#mDepth').textContent=fmt(sumD);
 $('#mOB').textContent=range||'—';
 $('#mTotal').textContent=fmt(sumD);
 $('[data-field="holeCount"]').value=entries.filter(h=>(h.depth!==undefined&&h.depth!=='')||(h.ob!==undefined&&h.ob!=='')).length;
 $('[data-field="averageDepth"]').value=depths.length?fmt(sumD/depths.length):'';
 $('[data-field="totalFootage"]').value=fmt(sumD);
 // Keep the range current while drilling; do not wait for Finalize report.
 $('[data-field="overburdenRange"]').value=range;
 updateTonnage();
}
function updateTonnage(){
 const tonnage=$('[data-field="tonnage"]');
 const manual=$('[data-field="tonnageManual"]');
 if(!extraReportPatterns().length&&manual?.value==='1')return;
 const groups=reportPatternTotals(reportPatternEntries(),reportPatternSettings());
 const available=groups.filter(g=>g.tons!==null);
 tonnage.value=groups.some(g=>g.incomplete)||!available.length?'':fmt(available.reduce((a,g)=>a+g.tons,0));
 refreshReportPatternSummary();
}
function fmt(n){return Number(n.toFixed(1)).toString()}
function newReport(){
 if(dirty&&!confirm('Discard your unsaved changes and start a new document?'))return;
 let layout='straight';createdAt=new Date().toISOString();
 clearActiveDraft();currentId=null;pageIndex=0;report={layout,pages:[{holes:{},comments:''}],holes:{},completed:false};fillFields(newFields());$('#layoutSelect').value=layout;$('#reportTitle').textContent='New Drilling & Shot Report';$('#saveStatus').textContent='Not saved';buildGrid();updateMetrics();dirty=false;
}
function save(asNew=false){
 let store=getStore();if(asNew){createdAt=new Date().toISOString();currentId=null;}if(!currentId)currentId='r'+Date.now();
 syncPageComments();let savedReport=JSON.parse(JSON.stringify(report));delete savedReport.holes;savedReport.pages ||= [{holes:{}}];let data={id:currentId,createdAt,updated:new Date().toISOString(),fields:fieldData(),report:savedReport};
 store[currentId]=data;setStore(store);dirty=false;clearActiveDraft();$('#saveStatus').textContent='Saved';$('#reportTitle').textContent=label(data);renderSaved();
}
function creationDate(d){const m=String(d.id||'').match(/^r(\d{13})/);return d.createdAt||(m?new Date(Number(m[1])).toISOString():d.updated)||new Date().toISOString();}
function label(d){return [localDate(creationDate(d)).replace(/-/g,''),d.fields?.customerName||'Untitled'].join(' · ')}
function renderSaved(){
 let store=getStore(),list=$('#savedList');list.innerHTML='';
 let arr=Object.values(store).sort((a,b)=>b.updated.localeCompare(a.updated));
 $('#emptySaved').classList.toggle('hidden',arr.length>0);
  arr.forEach(d=>{let item=document.createElement('div');item.className='saved-item';let s=document.createElement('span');s.textContent=label(d);let edit=document.createElement('button');edit.textContent='Open / Edit';edit.className='secondary';edit.onclick=()=>load(d.id);let del=document.createElement('button');del.textContent='×';del.className='danger';del.title='Delete saved report';del.onclick=()=>{if(confirm('Delete this saved report?')){let x=getStore();delete x[d.id];setStore(x);if(currentId===d.id){dirty=false;newReport()}renderSaved()}};item.append(s,edit,del);list.append(item)});
}
function load(id){
 if(dirty&&!confirm('Discard your unsaved changes and open this saved report?'))return;
 let d=getStore()[id];if(!d)return;clearActiveDraft();currentId=id;createdAt=creationDate(d);report=JSON.parse(JSON.stringify(d.report||{layout:'straight',holes:{}}));if(!Array.isArray(report.pages))report.pages=[{holes:report.holes||{}}];if(!report.pages.length)report.pages=[{holes:{}}];delete report.holes;pageIndex=0;if(report.pages.every(p=>p.comments===undefined)&&d.fields?.comments)report.pages[report.pages.length-1].comments=d.fields.comments;fillFields(d.fields);$('#layoutSelect').value=report.layout||'straight';$('#reportTitle').textContent=label(d);$('#saveStatus').textContent='Saved';buildGrid();updateMetrics();dirty=false;
}
function addPage(){
 if(!Array.isArray(report.pages))report.pages=[{holes:report.holes||{}}];
 syncPageComments();report.pages.push({holes:{},comments:''});pageIndex=report.pages.length-1;buildGrid();markDirty();
}
function renderPrintPages(){
 const target=document.createElement('div');target.id='printPages';
 const infoPanel=document.querySelector('main>.panel:not(#savedPanel)');
 const title=document.querySelector('#reportTitle').textContent;
 syncPageComments();
 (report.pages||[{holes:{}}]).forEach((page,i)=>{
  const pageEl=document.createElement('section');pageEl.className='print-page';
  const main=document.createElement('main');
  const heading=document.createElement('div');heading.className='drill-print-brand';
  // Read the same embedded logo used by the working Time Log print header.
  // Its image has an alt attribute before src, so do not assume attribute order.
  const brandLogo=document.createElement('img');brandLogo.className='drill-print-logo';brandLogo.alt='Applied Energies logo';
  brandLogo.src='assets/report-art-13.png';
  const brandText=document.createElement('div');brandText.className='drill-print-company';
  brandText.innerHTML='<strong>APPLIED ENERGIES, LLC</strong><span>118 West Edgewater St · PO Box 517</span><span>Cambria, WI</span>';
  const brandTitle=document.createElement('div');brandTitle.className='drill-print-title';brandTitle.textContent=title;
  if(brandLogo.src)heading.append(brandLogo);
  heading.append(brandText,brandTitle);
  const info=infoPanel.cloneNode(true);info.querySelectorAll('.no-print').forEach(e=>e.remove());
  infoPanel.querySelectorAll('[data-field]').forEach(source=>{const copy=info.querySelector(`[data-field="${source.dataset.field}"]`);if(copy)copy.value=source.value});
  const pageNo=document.createElement('div');pageNo.className='page-number';pageNo.textContent=`Page ${i+1}`;
  const pattern=document.createElement('section');pattern.className='panel';
  const ph=document.createElement('div');ph.className='topline';ph.innerHTML='<h2>DRILL PATTERN</h2><span class="hint">Top-left = overburden (2 digits) · Top-right = note (no calculations) · Bottom-right = depth drilled</span>';
  const wrap=document.createElement('div');wrap.className='grid-wrap';
  const grid=document.createElement('div');grid.className='hole-grid';
  renderGridInto(grid,page.holes||{});wrap.append(grid);pattern.append(ph,wrap);
  const metrics=document.createElement('div');metrics.className='metrics';metrics.style.marginTop='5px';
  const all=(report.pages||[]).flatMap(p=>Object.values(p.holes||{}));
  const depthVals=all.filter(h=>h.depth!==undefined&&h.depth!=='').map(h=>Number(h.depth));
  const obVals=all.filter(h=>h.ob!==undefined&&h.ob!=='').map(h=>Number(h.ob));
  const total=depthVals.reduce((a,b)=>a+b,0);const range=obVals.length?`${Math.min(...obVals)}–${Math.max(...obVals)} ft`:'—';
  metrics.innerHTML=`<div>Holes: <span>${all.filter(h=>(h.depth!==undefined&&h.depth!=='')||(h.ob!==undefined&&h.ob!=='')).length}</span></div><div>Depth drilled (all pages): <span>${fmt(total)}</span> ft</div><div>Overburden: <span>${range}</span></div><div>Total footage: <span>${fmt(total)}</span> ft</div>`;
  pattern.append(metrics);if(extraReportPatterns().length)pattern.append(reportPatternSummary(true));
  main.append(heading,info,pageNo,pattern);
  if((page.comments||'').trim()) {const c=document.createElement('section');c.className='panel';const h=document.createElement('h2');h.textContent='COMMENTS';const t=document.createElement('div');t.style.cssText='white-space:pre-wrap;border:1px solid #555;padding:5px;min-height:28px;font-size:9px';t.textContent=page.comments;c.append(h,t);main.append(c)}
  const pageHoleNotes=Object.entries(page.holes||{}).filter(([,h])=>holeHasDetails(h)).sort(([a],[b])=>{const [ar,ac]=a.split('-'),[br,bc]=b.split('-');return rows.indexOf(ar)-rows.indexOf(br)||Number(ac)-Number(bc)});
  if(pageHoleNotes.length){
   const notesPanel=document.createElement('section');notesPanel.className='panel hole-notes-panel';
   const notesTitle=document.createElement('h2');notesTitle.textContent='HOLE STATUS & GEOLOGY NOTES';
   const table=document.createElement('table');table.className='hole-notes-table';
   const colgroup=document.createElement('colgroup');colgroup.innerHTML='<col class="hole-col"><col class="status-col"><col>';table.append(colgroup);
   const thead=document.createElement('thead'),headRow=document.createElement('tr');
   ['Hole','Status','Geology notes'].forEach(label=>{const th=document.createElement('th');th.textContent=label;headRow.append(th)});thead.append(headRow);table.append(thead);
   const tbody=document.createElement('tbody');
   pageHoleNotes.forEach(([id,h])=>{const [row,col]=id.split('-');const tr=document.createElement('tr');[holeCoord(row,col),(h.status||'').trim()||'—',(h.geologyNotes||'').trim()||'—'].forEach(value=>{const td=document.createElement('td');td.textContent=value;tr.append(td)});tbody.append(tr)});
   table.append(tbody);notesPanel.append(notesTitle,table);main.append(notesPanel);
  }
  pageEl.append(main);target.append(pageEl);
 });
  document.body.append(target);return target;
 }
function renderGridInto(grid,holes){
 const corner=document.createElement('div');corner.className='corner';grid.append(corner);
 for(let c=1;c<=25;c++){const d=document.createElement('div');d.className='colhead';d.textContent=c;grid.append(d)}
 rows.forEach((r,ri)=>{const rh=document.createElement('div');rh.className='rowhead';rh.textContent=r;grid.append(rh);
  for(let c=1;c<=25;c++){const wrap=document.createElement('div');wrap.className='hole';if(report.layout==='offset'&&ri%2===1)wrap.style.transform='translateX(50%)';const h=holes[cellKey(r,c)]||{};applyHoleColor(wrap,h)
   const ob=document.createElement('div');ob.className='ob';ob.textContent=h.ob??'';const extra=document.createElement('div');extra.className='extra';extra.textContent=h.extra??'';const dep=document.createElement('div');dep.className='depth';dep.textContent=h.depth??'';wrap.append(ob,extra,dep);if(holeHasDetails(h)){const mark=document.createElement('div');mark.className='hole-print-detail'+(String(h.status||'').toLowerCase()==='wet'?' wet':'');mark.textContent=holeDetailMarker(h);mark.setAttribute('aria-label',`Hole status or geology note: ${h.status||'note saved'}`);wrap.append(mark)}grid.append(wrap)}
 });
}
function complete(){
 // Finalize without changing any blank overburden entries.
 report.completed=true;updateMetrics();markDirty();
 $('[data-field="overburdenRange"]').value=$('#mOB').textContent;
}
async function exportPDF(){
 if(dirty&&!confirm('This document has unsaved changes. Continue to print, or cancel and save first?'))return;
 document.querySelector('#printPages')?.remove();const pages=renderPrintPages();
 // Chrome can snapshot print preview before newly inserted images finish decoding.
 await Promise.all(Array.from(pages.querySelectorAll('.drill-print-logo')).map(img =>
   img.decode().catch(()=>new Promise(resolve=>{
     if(img.complete)resolve();else {img.onload=resolve;img.onerror=resolve;}
   }))
 ));

 if(window.AppliedAndroid && typeof window.AppliedAndroid.printReport==='function'){
   // Keep printable DOM mounted until the next print; Android renders asynchronously.
   setTimeout(()=>window.AppliedAndroid.printReport(),250);
 } else {
   const cleanup=()=>{pages.remove();window.removeEventListener('afterprint',cleanup)};
   window.addEventListener('afterprint',cleanup);window.print();
 }
}
$('#newBtn').onclick=newReport;
$('#saveBtn').onclick=()=>save(false);
$('#saveAsBtn').onclick=()=>save(true);
$('#pdfBtn').onclick=exportPDF;$('#pdfBtn2').onclick=exportPDF;
$('#deleteBtn').onclick=()=>{if(!currentId){alert('This document has not been saved yet.');return}if(confirm('Delete this document?')){let s=getStore();delete s[currentId];setStore(s);clearActiveDraft();currentId=null;dirty=false;newReport();renderSaved()}};
$('#completeBtn').onclick=complete;
$('#addPageBtn').onclick=addPage;
$('#deletePageBtn').onclick=()=>{
 if(pageIndex===0)return;
 if(!confirm(`Delete page ${pageIndex+1} and all of its entries and comments?`))return;
 report.pages.splice(pageIndex,1);pageIndex=Math.min(pageIndex,report.pages.length-1);
 report.completed=false;buildGrid();updateMetrics();markDirty();
};
function shiftHoles(direction){
 const holes=report.pages[pageIndex].holes||{};
 const delta={left:[0,-1],right:[0,1],up:[-1,0],down:[1,0]}[direction];
 if(!delta)return;
 const moved={};
 for(const [key,value] of Object.entries(holes)){
  const [r,c]=key.split('-');const nr=rows.indexOf(r)+delta[0],nc=Number(c)+delta[1];
  if(nr<0||nr>=rows.length||nc<1||nc>25){alert('Cannot shift: information would move outside the drill pattern.');return}
  moved[cellKey(rows[nr],nc)]=value;
 }
 report.pages[pageIndex].holes=moved;report.completed=false;buildGrid();updateMetrics();markDirty();
}
document.querySelectorAll('[data-shift]').forEach(b=>b.onclick=()=>shiftHoles(b.dataset.shift));
$('#pageSelect').onchange=e=>{syncPageComments();pageIndex=Number(e.target.value)||0;buildGrid()};
$('#clearGridBtn').onclick=()=>{if(confirm('Clear all hole entries on this page?')){report.pages[pageIndex].holes={};report.completed=false;buildGrid();updateMetrics();markDirty()}};
$('#layoutSelect').onchange=e=>{report.layout=e.target.value;buildGrid();markDirty()};
// Track a manual tonnage override separately so depth/pattern changes do not replace it.
const manualFlag=document.createElement('input');manualFlag.type='hidden';manualFlag.dataset.field='tonnageManual';document.body.appendChild(manualFlag);fields.push(manualFlag);
if($('[data-field="tonnage"]').value.trim() && !$('[data-field="tonnageManual"]').value) $('[data-field="tonnageManual"]').value='1';
fields.forEach(f=>{if(!f.readOnly)f.addEventListener('input',()=>{
 if(f.dataset.field==='tonnage') $('[data-field="tonnageManual"]').value=f.value.trim()?'1':'0';
 if(f.dataset.field==='materialType'){const custom=f.value==='Custom';$('#customMaterialWrap').classList.toggle('hidden',!custom);const defaults={'Granite':2.3,'Silica Sand':1.77,'Limestone':2.2,'Basalt':2.4};$('[data-field="materialWeight"]').value=defaults[f.value]??'';}
 markDirty();
 if(['materialType','materialWeight','pattern','customMaterial','tonnage','diameter'].includes(f.dataset.field))updateTonnage();
 })});
$('[data-field="tonnage"]').addEventListener('change',()=>{if(!$('[data-field="tonnage"]').value)$('[data-field="tonnageManual"]').value='0';updateTonnage()});
setupRecentSuggestions();
if(!Array.isArray(report.pages))report.pages=[{holes:{}}];
$('[data-field="materialType"]').addEventListener('change',e=>{const defaults={'Granite':2.3,'Silica Sand':1.77,'Limestone':2.2,'Basalt':2.4};$('[data-field="materialWeight"]').value=defaults[e.target.value]??'';updateTonnage();});
$('[data-field="materialWeight"]').addEventListener('input',updateTonnage);
// Offline backup format v1: report records and recent-entry suggestions.
// Backup downloads in a regular browser; Android's native document picker
// must be wired up and tested before this is considered production-ready.
function exportBackup(){
 const data={format:'applied-energies-backup',version:1,exportedAt:new Date().toISOString(),reports:getStore(),recentValues:getRecent()};
 const json=JSON.stringify(data,null,2);
 const filename='Applied_Energies_Backup_'+new Date().toISOString().slice(0,10)+'.json';
 if(window.AppliedAndroid && typeof window.AppliedAndroid.saveBackup==='function'){
   window.AppliedAndroid.saveBackup(json,filename);
   return;
 }
 const blob=new Blob([json],{type:'application/json'});
 const url=URL.createObjectURL(blob),a=document.createElement('a');
 a.href=url;a.download=filename;
 document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
// Accept current backups and legacy AppliedEnergiesBackupV1 exports.
// Validate every report before changing local storage.
function normalizeBackup(data){
 if(!data||typeof data!=='object'||Array.isArray(data))throw Error('Backup must be a JSON object');
 const current=data.format==='applied-energies-backup'&&Number(data.version)===1;
 const legacy=data.format==='AppliedEnergiesBackupV1'||data.type==='AppliedEnergiesBackupV1'||data.backupFormat==='AppliedEnergiesBackupV1'||data.version==='AppliedEnergiesBackupV1';
 if(!current&&!legacy)throw Error('Unsupported backup format. Please provide the original backup JSON for compatibility.');
 let source=data.reports??data.appliedEnergiesReportsV1??data.documents??data.savedReports;
 if(!source||typeof source!=='object'||Array.isArray(source)&&source.length===0)throw Error('No reports found in backup');
 const entries=Array.isArray(source)?source.map((r,i)=>[String(r?.id||'legacy-'+i),r]):Object.entries(source);
 if(!entries.length)throw Error('No reports found in backup');
 const reports={};
 for(const [key,raw] of entries){
  if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('Invalid report record');
  const fields=raw.fields??raw.data?.fields;
  const body=raw.report??raw.data?.report;
  if(!fields||typeof fields!=='object'||Array.isArray(fields)||!body||typeof body!=='object'||Array.isArray(body))throw Error('Legacy report structure differs. Upload the backup JSON so it can be converted safely.');
  const pages=Array.isArray(body.pages)?body.pages:[{holes:body.holes||{}}];
  if(!pages.length||pages.some(p=>!p||typeof p!=='object'||!p.holes||typeof p.holes!=='object'||Array.isArray(p.holes)))throw Error('Invalid drill-pattern pages');
  const id=String(raw.id||key);
  if(!id||id==='__proto__'||id==='constructor'||id==='prototype')throw Error('Invalid report ID');
  reports[id]={id,updated:raw.updated||new Date().toISOString(),fields:{...fields},report:{...body,pages}};
 }
 return {reports,recentValues:data.recentValues??data.appliedEnergiesRecentValuesV1??data.recent??null};
}
async function restoreBackup(file){
 if(!file)return;
 try{
  const parsed=JSON.parse(await file.text());
  const {reports,recentValues:importedRecent}=normalizeBackup(parsed);
  const incoming=Object.values(reports);
  const existing=getStore();
  const collisions=incoming.filter(r=>Object.prototype.hasOwnProperty.call(existing,r.id));
  if(!confirm('Restore '+incoming.length+' report(s)? '+(collisions.length?collisions.length+' existing report ID(s) will be preserved by importing as copies. ':'')+'No existing reports will be deleted.'))return;
  for(const item of incoming){
   let id=item.id;
   if(Object.prototype.hasOwnProperty.call(existing,id)){
    let n=1;while(Object.prototype.hasOwnProperty.call(existing,id+'-import-'+n))n++;
    id=id+'-import-'+n;
   }
   existing[id]={...item,id};
  }
  setStore(existing);
  if(importedRecent&&typeof importedRecent==='object'&&!Array.isArray(importedRecent)){
   const mergedRecent=getRecent();
   Object.entries(importedRecent).forEach(([k,values])=>{
    if(Array.isArray(values)){
     const old=Array.isArray(mergedRecent[k])?mergedRecent[k]:[];
     mergedRecent[k]=[...new Set([...old,...values.filter(v=>typeof v==='string')])].slice(0,12);
     recentValues[k]=mergedRecent[k];
    }
   });
   localStorage.setItem(recentKey,JSON.stringify(mergedRecent));
  }
  renderSaved();alert('Restored '+incoming.length+' report(s). Open a saved report to view it.');
 }catch(err){alert('Restore failed: '+err.message)}
 finally{$('#restoreFile').value=''}
}
$('#backupBtn').onclick=exportBackup;
$('#restoreBtn').onclick=()=>$('#restoreFile').click();
$('#restoreFile').addEventListener('change',e=>restoreBackup(e.target.files?.[0]));


// Interoperable single-report format. Never overwrite an existing report on import.
function snapshotEditableReport(){
 syncPageComments();
 const data={id:currentId||'draft',createdAt,updated:new Date().toISOString(),fields:fieldData(),report:JSON.parse(JSON.stringify(report))};
 delete data.report.holes;
 return {format:'applied-energies-editable-report',version:1,exportedAt:new Date().toISOString(),data};
}
function downloadJsonFile(json,filename){
 const blob=new Blob([json],{type:'application/json'}),url=URL.createObjectURL(blob);
 const a=document.createElement('a');a.href=url;a.download=filename;document.body.append(a);a.click();a.remove();
 setTimeout(()=>URL.revokeObjectURL(url),15000);
}
async function shareEditableReport(){
 const payload=snapshotEditableReport();
 const json=JSON.stringify(payload,null,2);
 const name=label(payload.data).replace(/[\\/:*?"<>|]/g,'_')+'.json';
 const file=new File([json],name,{type:'application/json'});
 try{
   if(navigator.share&&navigator.canShare&&navigator.canShare({files:[file]})){
     await navigator.share({files:[file],title:'Applied Energies Editable Report'});return;
   }
 }catch(err){if(err.name==='AbortError')return;}
 downloadJsonFile(json,name);
 alert('Editable report downloaded. Share the JSON file using email, Messages, AirDrop, or your preferred file-sharing app.');
}
async function importEditableReport(file){
 if(!file)return;
 try{
  if(file.size>10*1024*1024)throw Error('File is too large');
  const payload=JSON.parse(await file.text());
  if(payload?.format!=='applied-energies-editable-report'||payload.version!==1)throw Error('This is not an Applied Energies editable report file');
  const incoming=payload.data;
  if(!incoming||typeof incoming.fields!=='object'||!incoming.fields||Array.isArray(incoming.fields)||typeof incoming.report!=='object'||!incoming.report||!Array.isArray(incoming.report.pages)||!incoming.report.pages.length)throw Error('Report data is incomplete');
  if(!incoming.report.pages.every(p=>p&&typeof p==='object'&&p.holes&&typeof p.holes==='object'&&!Array.isArray(p.holes)))throw Error('Invalid pattern page');
  if(!confirm('Import this report as a NEW editable copy? Your existing reports will not be replaced.'))return;
  const store=getStore();let id;
  do{id='r'+Date.now()+'-'+Math.random().toString(36).slice(2,8)}while(store[id]);
  store[id]={id,createdAt:creationDate(incoming),updated:new Date().toISOString(),fields:incoming.fields,report:incoming.report};
  setStore(store);renderSaved();load(id);
  alert('Imported as a new editable copy. Original reports were not changed.');
 }catch(err){alert('Import failed: '+err.message)}
 finally{$('#importEditableFile').value='';}
}
$('#shareEditableBtn').onclick=shareEditableReport;
$('#importEditableBtn').onclick=()=>$('#importEditableFile').click();
$('#importEditableFile').addEventListener('change',e=>importEditableReport(e.target.files?.[0]));
if('serviceWorker' in navigator && location.protocol==='https:')navigator.serviceWorker.register('./sw.js').catch(()=>{});

fillFields(newFields());restoreActiveDraft();buildGrid();updateMetrics();renderSaved();if(restoredHoleDetailsDraft){const d=restoredHoleDetailsDraft;openHoleDetails(d.row,d.column,d.page);setHoleStatusForEdit(d.status,d.notes);}


// Module navigation. Existing drill report data remains stored under its original keys.
let sharedReportReturnDivision='home';
function openSharedReportFromBlasting(moduleName){sharedReportReturnDivision='blasting';if(moduleName==='vehicle')openVehicleInspection();else if(moduleName==='site')openSiteInspection();else if(moduleName==='maintenance')openMaintenance();}
function returnFromSharedReport(){showModule(sharedReportReturnDivision);}
let appHistoryInitialized=false,currentModule=null;
function showModule(name,options={}){
 const appState=history.state&&typeof history.state==='object'?history.state:{};
 if(!appHistoryInitialized){history.replaceState({...appState,aeReportCenterModule:name},'');appHistoryInitialized=true;}
 else if(options.fromHistory){currentModule=name;}
 else if(name!==currentModule){history.pushState({...appState,aeReportCenterModule:name},'');}
 currentModule=name;
 const home=name==='home',drill=name==='drill',vehicle=name==='vehicle',site=name==='site',time=name==='time',role=name==='role',blasting=name==='blasting',maintenance=name==='maintenance';
 document.body.classList.toggle('report-home',home||role||blasting);
 document.getElementById('roleSelectionPage').hidden=!role;
 document.getElementById('blastingPage').hidden=!blasting;
 document.getElementById('timeLogPage').hidden=!time;
 document.getElementById('landingPage').hidden=!home;
 document.getElementById('drillLogPage').hidden=!drill;
 document.getElementById('vehicleInspectionPage').hidden=!vehicle;document.getElementById('maintenancePage').hidden=!maintenance;
 document.getElementById('siteInspectionPage').hidden=!site;
 document.querySelector('header').hidden=!drill;
 document.querySelector('header .toolbar').hidden=!drill;
 document.getElementById('backToHome').hidden=!drill;
 document.title=role?'Applied Energies — Choose Division':home?'Applied Energies — Drilling Report Center':time?'Applied Energies — Time Log':blasting?'Applied Energies — Blasting':vehicle?'Applied Energies — Vehicle Inspection':site?'Applied Energies — Site Condition Report':'Applied Energies — Drill Log';
 window.scrollTo(0,0);
}
window.addEventListener('popstate',event=>{
 const previousModule=event.state?.aeReportCenterModule;
 if(['role','home','drill','vehicle','site','time','blasting','maintenance'].includes(previousModule))showModule(previousModule,{fromHistory:true});
});
// Load the full standalone V6 inspection module into a same-origin embedded document.
// It retains independent inspection/fleet storage and its own print stylesheet.


let siteLoaded=false;
function openSiteInspection(){
 if(!siteLoaded){document.getElementById('siteInspectionFrame').src='modules/site-condition.html';siteLoaded=true;}
 showModule('site');
}
let vehicleLoaded=false;
function openVehicleInspection(){
 if(!vehicleLoaded){document.getElementById('vehicleInspectionFrame').src='modules/vehicle-inspection.html';vehicleLoaded=true;}
 showModule('vehicle');
}
document.getElementById('openDrillLog').addEventListener('click',()=>{showModule('drill');showDrillHelpIfEnabled();});
document.getElementById('vehiclePlaceholder').addEventListener('click',()=>{sharedReportReturnDivision='home';openVehicleInspection();});
document.getElementById('vehicleBackHome').addEventListener('click',returnFromSharedReport);
document.getElementById('backToHome').addEventListener('click',()=>showModule('home'));
let timeLoaded=false;

function openTimeLog(){if(!timeLoaded){document.getElementById('timeLogFrame').src='modules/time-log.html';timeLoaded=true;}showModule('time');}
document.getElementById('timeLogPlaceholder').addEventListener('click',openTimeLog);
document.getElementById('timeBackHome').addEventListener('click',()=>showModule('home'));
document.getElementById('chooseDrilling').addEventListener('click',()=>showModule('home'));
document.getElementById('chooseBlasting').addEventListener('click',()=>showModule('blasting'));
document.getElementById('blastingBack').addEventListener('click',()=>showModule('role'));
document.getElementById('blastingVehicle').addEventListener('click',()=>openSharedReportFromBlasting('vehicle'));
document.getElementById('blastingSite').addEventListener('click',()=>openSharedReportFromBlasting('site'));
document.getElementById('blastingMaintenance').addEventListener('click',()=>openSharedReportFromBlasting('maintenance'));
document.getElementById('returnRole').addEventListener('click',()=>showModule('role'));
document.getElementById('roleInstallHelp').addEventListener('click',openIphoneHelp);
document.getElementById('sitePlaceholder').addEventListener('click',()=>{sharedReportReturnDivision='home';openSiteInspection();});
let maintenanceLoaded=false;function openMaintenance(){const frame=document.getElementById('maintenanceFrame');if(!maintenanceLoaded){frame.src='modules/maintenance-repairs.html';maintenanceLoaded=true;}else{frame.contentWindow.postMessage('ae-refresh-maintenance','*');}showModule('maintenance');}document.getElementById('maintenancePlaceholder').addEventListener('click',()=>{sharedReportReturnDivision='home';openMaintenance();});document.getElementById('maintenanceBackHome').addEventListener('click',returnFromSharedReport);
document.getElementById('siteBackHome').addEventListener('click',returnFromSharedReport);
document.getElementById('homeHelpBtn').addEventListener('click',openIphoneHelp);
showModule('role');

// Separate help dialogs: iPhone installation on landing, drill instructions on Drill Log.
const helpOverlay=document.getElementById('helpOverlay');
const iphoneOverlay=document.getElementById('iphoneOverlay');
const helpPreferenceKey='appliedEnergiesHideWelcomeV1';
const iphonePreferenceKey='appliedEnergiesHideIphoneWelcomeV1';
function getPref(key){try{return localStorage.getItem(key)==='1'}catch(e){return false}}
function setPref(key,checked){try{localStorage.setItem(key,checked?'1':'0')}catch(e){}}
function openHelp(){document.getElementById('helpDontShow').checked=getPref(helpPreferenceKey);helpOverlay.hidden=false;document.getElementById('helpClose').focus();}
function closeHelp(){setPref(helpPreferenceKey,document.getElementById('helpDontShow').checked);helpOverlay.hidden=true;document.getElementById('helpBtn').focus();}
function openIphoneHelp(){document.getElementById('iphoneDontShow').checked=getPref(iphonePreferenceKey);iphoneOverlay.hidden=false;document.getElementById('iphoneClose').focus();}
function closeIphoneHelp(){setPref(iphonePreferenceKey,document.getElementById('iphoneDontShow').checked);iphoneOverlay.hidden=true;(document.getElementById('roleSelectionPage').hidden?document.getElementById('homeHelpBtn'):document.getElementById('roleInstallHelp')).focus();}
function showDrillHelpIfEnabled(){if(!getPref(helpPreferenceKey))openHelp();}
function showIphoneHelpIfEnabled(){if(!getPref(iphonePreferenceKey))openIphoneHelp();}
document.getElementById('helpBtn').addEventListener('click',openHelp);
document.getElementById('helpClose').addEventListener('click',closeHelp);
document.getElementById('iphoneClose').addEventListener('click',closeIphoneHelp);
document.addEventListener('keydown',e=>{if(e.key==='Escape'){if(!helpOverlay.hidden)closeHelp();else if(!iphoneOverlay.hidden)closeIphoneHelp();}});
showIphoneHelpIfEnabled();

