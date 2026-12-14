/* Shared explicit finalization confirmation. Development only; no mail requests are dispatched. */
(function(){
'use strict';
let pending=null;
window.aeConfirmFinalizeEmail=function(){
 if(pending)return pending;
 pending=new Promise(resolve=>{
  const previous=document.activeElement;
  const dialog=document.createElement('dialog');
  dialog.setAttribute('aria-labelledby','ae-finalize-question');
  dialog.style.cssText='max-width:min(420px,calc(100vw - 32px));border:1px solid #888;border-radius:12px;padding:20px;background:#232323;color:white;font:16px system-ui;box-sizing:border-box;';
  const question=document.createElement('h2');question.id='ae-finalize-question';question.textContent='Would you like to finalize and email this report automatically?';question.style.cssText='font-size:20px;margin:0 0 12px;line-height:1.4';
  const note=document.createElement('p');note.textContent='Testing mode: Yes finalizes the report, but no email will be sent. No keeps the report as a draft.';note.style.cssText='font-size:14px;color:#ddd;margin:0 0 16px';
  const actions=document.createElement('div');actions.style.cssText='display:flex;gap:10px;justify-content:flex-end';
  let answered=false;
  function finish(value){if(answered)return;answered=true;dialog.close();dialog.remove();pending=null;previous?.focus?.();resolve(value);}
  for(const [label,value] of [['No',false],['Yes',true]]){const b=document.createElement('button');b.type='button';b.textContent=label;b.style.cssText='min-width:90px;padding:12px 18px;border:0;border-radius:7px;color:#fff;background:'+(value?'#b92127':'#555')+';font:inherit;font-weight:700;cursor:pointer';b.onclick=()=>finish(value);actions.append(b);}
  dialog.addEventListener('cancel',e=>{e.preventDefault();finish(false);});
  dialog.append(question,note,actions);document.body.append(dialog);dialog.showModal();
 });return pending;
};
window.aeReportFinalization=function(yes){return {finalizedAt:yes?new Date().toISOString():null,emailRequested:!!yes,emailDeliveryStatus:yes?'testing_suppressed':'not_requested'};};
const script=document.currentScript,build=script?.dataset.build;
function footer(){if(!build)return;const f=document.createElement('footer');f.textContent='Build '+build;f.className='ae-build-footer';f.style.cssText='padding:12px 8px;text-align:center;font:11px system-ui;color:inherit;opacity:.7';document.body.append(f);}
const style=document.createElement('style');style.textContent='dialog::backdrop{background:rgba(0,0,0,.65)} @media print{.ae-build-footer,dialog{display:none!important}}';document.head.append(style);
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',footer,{once:true});else footer();
})();