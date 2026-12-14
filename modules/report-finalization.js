/* Shared explicit finalization confirmation and durable test-only submission queue. */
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
  const note=document.createElement('p');note.textContent='Testing mode: Yes finalizes the report and sends a test PDF to the configured test inbox. No keeps the report as a draft.';note.style.cssText='font-size:14px;color:#ddd;margin:0 0 16px';
  const actions=document.createElement('div');actions.style.cssText='display:flex;gap:10px;justify-content:flex-end';
  let answered=false;
  function finish(value){if(answered)return;answered=true;dialog.close();dialog.remove();pending=null;previous?.focus?.();resolve(value);}
  for(const [label,value] of [['No',false],['Yes',true]]){const b=document.createElement('button');b.type='button';b.textContent=label;b.style.cssText='min-width:90px;padding:12px 18px;border:0;border-radius:7px;color:#fff;background:'+(value?'#b92127':'#555')+';font:inherit;font-weight:700;cursor:pointer';b.onclick=()=>finish(value);actions.append(b);}
  dialog.addEventListener('cancel',e=>{e.preventDefault();finish(false);});
  dialog.append(question,note,actions);document.body.append(dialog);dialog.showModal();
 });return pending;
};
window.aeReportFinalization=function(yes){return {finalizedAt:yes?new Date().toISOString():null,emailRequested:!!yes,emailDeliveryStatus:yes?'pending_test':'not_requested'};};
const script=document.currentScript,build=script?.dataset.build;
function footer(){if(!build)return;const f=document.createElement('footer');f.textContent='Build '+build;f.className='ae-build-footer';f.style.cssText='padding:12px 8px;text-align:center;font:11px system-ui;color:inherit;opacity:.7';document.body.append(f);}
const style=document.createElement('style');style.textContent='dialog::backdrop{background:rgba(0,0,0,.65)} @media print{.ae-build-footer,dialog{display:none!important}}';document.head.append(style);
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',footer,{once:true});else footer();

/* Durable per-account development submission queue. */
const endpoint='https://jspaqbafmnmnuedrkumf.supabase.co',publicKey='eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImpzcGFxYmFmbW5tbnVlZHJrdW1mIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTcwMTE2MDgsImV4cCI6MjExMjU4NzYwOH0.kydpCTIxa6LuPAN_BtogSJcdWwihB76RXBNdW87q7nE',sessionKey='sb-jspaqbafmnmnuedrkumf-auth-token';
let dbPromise,clientPromise,running=false;
function currentUser(){try{return JSON.parse(localStorage.getItem(sessionKey)||'null')?.user?.id||null;}catch{return null;}}
function db(){return dbPromise||=(new Promise((resolve,reject)=>{const r=indexedDB.open('ae-finalization-queue',1);r.onupgradeneeded=()=>r.result.createObjectStore('pending',{keyPath:'key'});r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);}));}
async function transaction(mode,fn){const d=await db();return new Promise((resolve,reject)=>{const t=d.transaction('pending',mode),q=fn(t.objectStore('pending'));t.oncomplete=()=>resolve(q?.result);t.onerror=()=>reject(t.error);t.onabort=()=>reject(t.error);});}
async function client(){return clientPromise||=(import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.105.0/+esm').then(({createClient})=>createClient(endpoint,publicKey,{auth:{storageKey:sessionKey,persistSession:true,autoRefreshToken:true}})).catch(e=>{clientPromise=null;throw e;}));}
let message,refreshButton,forwardStatus=false;
function showMessage(t){if(!message){message=document.createElement('div');message.setAttribute('role','status');message.style.cssText='padding:10px;font:13px system-ui;text-align:center;overflow-wrap:anywhere';refreshButton=document.createElement('button');refreshButton.type='button';refreshButton.textContent='Retry report sync';refreshButton.style.cssText='margin:6px;padding:6px 12px';refreshButton.onclick=()=>flush();message.append(refreshButton);document.body.append(message);}let text=message.querySelector('span');if(!text){text=document.createElement('span');message.prepend(text);}text.textContent=t;if(forwardStatus&&window.parent!==window){try{window.parent.aeShowSubmissionStatus?.(t);}catch{}}}
window.aeShowSubmissionStatus=showMessage;
const returnButtons={drill_log:'backToHome',time_log:'timeBackHome',vehicle_inspection:'vehicleBackHome',site_condition:'siteBackHome',maintenance_repairs:'maintenanceBackHome'};
function closeSubmittedReport(module,localId){
 const host=window.parent,embedded=host!==window;
 try{
  if(embedded&&(!window.frameElement||window.frameElement.closest('[hidden]')))return;
  const back=host.document.getElementById(returnButtons[module]);
  if(back&&back.closest('[hidden]'))return;
  if(module==='drill_log'){window.newReport?.();}
  if(module==='site_condition'){
   window.openRecord?.(localId,true);window.showHistory?.();
   try{const key='aeAutoDraft:embeddedSiteHtml',draft=JSON.parse(localStorage.getItem(key)||'null');if(draft?.currentId===localId)localStorage.removeItem(key);}catch{}
  }
  if(module==='maintenance_repairs'){window.newRecord?.();}
  if(module==='time_log'){window.switchTab?.('jobs');}
  // Vehicle inspection already clears the completed form and opens history.
  if(back){back.click();host.scrollTo(0,0);}
  if(embedded&&back){forwardStatus=true;host.aeShowSubmissionStatus?.(message?.querySelector('span')?.textContent||'Finalized report queued for submission.');}
 }catch(e){console.warn('Report saved; automatic return unavailable',e);}
}
function notify(key,status){window.dispatchEvent(new CustomEvent('ae-report-sync',{detail:{key,status}}));}
async function flush(){if(running)return;const uid=currentUser();if(!uid)return;running=true;try{const rows=(await transaction('readonly',s=>s.getAll())).filter(r=>r.ownerId===uid).sort((a,b)=>a.finalizedAt.localeCompare(b.finalizedAt));if(!rows.length)return;if(!navigator.onLine){showMessage(rows.length+' finalized report(s) saved locally — waiting for internet.');return;}const c=await client();const {data:{session}}=await c.auth.getSession();if(session?.user?.id!==uid){showMessage('Sign in to synchronize your finalized reports.');return;}for(const item of rows){if(currentUser()!==uid)break;try{const response=await fetch(endpoint+'/functions/v1/report-finalize-dev',{method:'POST',headers:{authorization:'Bearer '+session.access_token,apikey:publicKey,'Content-Type':'application/json'},body:JSON.stringify(item)});const result=await response.json();if(!response.ok||!['accepted','superseded'].includes(result.status))throw Error(result.error||result.message||'Sync failed ('+response.status+')');await transaction('readwrite',s=>s.delete(item.key));showMessage(result.status==='accepted'?'Cloud saved · test email accepted by provider.':'Older revision superseded by a newer report.');notify(item.key,result.status);}catch(e){showMessage('Report retained for retry: '+e.message);notify(item.key,'pending');break;}}}catch(e){showMessage('Report sync unavailable: '+e.message);}finally{running=false;}}
window.aeQueueFinalReport=async function(module,localId,title,payload,finalizedAt){const ownerId=currentUser();if(!ownerId){alert('Report saved locally, but no account session is available for synchronization. Sign in and finalize again.');return false;}try{const key=ownerId+'|'+module+'|'+localId+'|'+finalizedAt;await transaction('readwrite',s=>s.put({key,ownerId,module,localId:String(localId),title,payload:structuredClone(payload),finalizedAt,emailRequested:true}));showMessage('Finalized report queued for cloud storage and test email.');setTimeout(()=>closeSubmittedReport(module,String(localId)),0);void flush();return true;}catch(e){alert('Local report saved, but the synchronization queue could not be written. Finalize again when storage is available.');return false;}};
window.addEventListener('online',()=>flush());window.addEventListener('storage',e=>{if(e.key===sessionKey)void flush();});window.addEventListener('focus',()=>flush());if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>flush(),{once:true});else void flush();

})();