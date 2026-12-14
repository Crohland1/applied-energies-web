import { PDFDocument, StandardFonts, rgb } from "npm:pdf-lib@1.17.1";
const origin="https://applied-energies-dev.vercel.app",recipient="rohlandrollin@yahoo.com";
const cors={"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin"};
const reply=(status:number,body:unknown)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json","Cache-Control":"no-store"}});
const labels:Record<string,string>={drill_log:"Drill Log",time_log:"Time Log",vehicle_inspection:"Vehicle Inspection",site_condition:"Site Condition",maintenance_repairs:"Maintenance & Repairs"};
const clean=(v:unknown)=>String(v??"").replace(/[^\x20-\x7e\u00a0-\u00ff\n]/g,c=>({"–":"-","—":"-","’":"'","“":'"',"”":'"',"…":"...","✓":"Yes"}[c]||"?"));
const display=(k:string)=>k.replace(/([a-z])([A-Z])/g,"$1 $2").replaceAll("_"," ").replace(/^./,c=>c.toUpperCase());
const skip=new Set(["emailRequested","emailDeliveryStatus","finalizedAt","updated","updatedAt","savedAt"]);
function canonical(v:any):any{if(Array.isArray(v))return v.map(canonical);if(v&&typeof v==="object")return Object.fromEntries(Object.keys(v).sort().filter(k=>!skip.has(k)).map(k=>[k,canonical(v[k])]));return v;}
async function hash(s:string){return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s))),x=>x.toString(16).padStart(2,"0")).join("");}
function uuid(h:string){return h.slice(0,8)+"-"+h.slice(8,12)+"-4"+h.slice(13,16)+"-a"+h.slice(17,20)+"-"+h.slice(20,32);}
function b64(bytes:Uint8Array){let s="";for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(s);}
async function makePDF(module:string,title:string,person:string,finalized:string,payload:any){
 const pdf=await PDFDocument.create(),font=await pdf.embedFont(StandardFonts.Helvetica),bold=await pdf.embedFont(StandardFonts.HelveticaBold);
 const landscape=module==="drill_log"||module==="time_log",w=landscape?792:612,h=landscape?612:792;
 let page:any,y=0;
 const black=rgb(.13,.13,.13),red=rgb(.70,.10,.14);
 function text(s:any,x:number,yy:number,size=9,strong=false,color=black){page.drawText(clean(s),{x,y:yy,size,font:strong?bold:font,color});}
 function newPage(){page=pdf.addPage([w,h]);y=h-30;text("APPLIED ENERGIES, LLC",26,y,13,true,red);text("118 West Edgewater St / PO Box 517 / Cambria, WI 53923",26,y-13,8);text("TEST - "+labels[module],w-230,y,11,true);page.drawLine({start:{x:26,y:y-20},end:{x:w-26,y:y-20},thickness:1,color:red});y-=34;}
 function line(s:any,strong=false,size=9,indent=0){const max=w-52-indent,words=clean(s).split("\n");for(const raw of words){let cur="";for(const word of raw.split(/\s+/)){let part=word;while(font.widthOfTextAtSize(part,size)>max){let n=Math.max(1,Math.floor(part.length*max/font.widthOfTextAtSize(part,size)));if(cur){emit(cur);cur="";}emit(part.slice(0,n));part=part.slice(n);}const next=cur?cur+" "+part:part;if(font.widthOfTextAtSize(next,size)>max&&cur){emit(cur);cur=part;}else cur=next;}emit(cur);}function emit(t:string){if(y<35)newPage();text(t,26+indent,y,size,strong);y-=size+4;}}
 function block(v:any,depth=0){if(depth>12){line(JSON.stringify(v),false,8);return;}if(Array.isArray(v)){v.forEach((item,i)=>{line("Entry "+(i+1),true,9,Math.min(depth*9,65));block(item,depth+1);});return;}if(v&&typeof v==="object"){for(const [k,val] of Object.entries(v)){if(skip.has(k)||k==="id"||val===null||val==="")continue;const indent=Math.min(depth*9,65);if(typeof val==="object"){line(display(k),true,10,indent);block(val,depth+1);}else line(display(k)+": "+String(val),false,9,indent);}}else line(v,false,9,Math.min(depth*9,65));}
 newPage();line(title,true,14);line("Submitted by: "+person+" | Finalized: "+finalized);line("Development copy - not for official distribution",true,9);
 const data=payload.data||payload;
 if(module==="drill_log"){
  const report=data.report||{};block(data.fields||{});const pages=Array.isArray(report.pages)?report.pages:[];
  for(let pi=0;pi<pages.length;pi++){newPage();line(title+" - Archived page "+(pi+1)+" of "+pages.length,true,12);line("Top left: overburden | Top right: note | Bottom right: depth",false,8);const holes=pages[pi].holes||{},cw=(w-76)/25,ch=21,x0=46,top=y-10;const colors:any={yellow:rgb(.99,.88,.28),orange:rgb(.98,.57,.24),red:rgb(.97,.45,.45)};
   for(let c=1;c<=25;c++)text(c,x0+(c-1)*cw+8,top+3,7,true);
   for(let ri=0;ri<14;ri++){const row="ABCDEFGHIJKLMN"[ri],yy=top-(ri+1)*ch;text(row,29,yy+7,8,true);for(let c=1;c<=25;c++){const item=holes[row+"-"+c]||{},x=x0+(c-1)*cw;let color=rgb(1,1,1);const valid=Object.entries(report.thresholds||{}).filter(([k,v])=>colors[k]&&v!==""&&v!==null&&Number.isFinite(Number(v))&&item.ob!==""&&item.ob!==undefined&&Number(item.ob)>Number(v)).sort((a,b)=>Number(b[1])-Number(a[1]));if(valid.length)color=colors[valid[0][0]];if(typeof item.color==="string"&&/^#[0-9a-f]{6}$/i.test(item.color)){color=rgb(parseInt(item.color.slice(1,3),16)/255,parseInt(item.color.slice(3,5),16)/255,parseInt(item.color.slice(5,7),16)/255);}page.drawRectangle({x,y:yy,width:cw,height:ch,color,borderColor:rgb(.35,.35,.35),borderWidth:.4});text(item.ob??"",x+2,yy+13,7,true);text(item.extra??"",x+cw-9,yy+13,6);text(item.depth??"",x+cw-15,yy+2,8,true);if(item.status||item.geologyNotes)text(item.status==="Wet"?"W":"*",x+2,yy+2,6,true,item.status==="Wet"?rgb(.1,.3,.8):red);}}
   y=top-14*ch-16;line("Comments: "+(pages[pi].comments||""),true,9);for(const [id,item] of Object.entries<any>(holes)){if(item.status||item.geologyNotes||item.notes||item.comment||item.comments)line(id+" | "+(item.status||"")+" | "+[item.geologyNotes,item.notes,item.comment,item.comments].filter(Boolean).join(" / "),false,9);}
  }
 }else block(data);
 const all=pdf.getPages();all.forEach((p,i)=>p.drawText("Page "+(i+1)+" of "+all.length,{x:w-100,y:15,size:8,font,color:black}));return await pdf.save();
}
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
 if(req.method!=="POST"||req.headers.get("origin")!==origin)return reply(403,{error:"Development website only."});
 let archived=false,deliveryFilter="",adminHeaders:any,base="";
 try{
 const authorization=req.headers.get("authorization")||"";
 if(!/^Bearer [^ ]+\.[^ ]+\.[^ ]+$/.test(authorization))return reply(401,{error:"Sign in required."});
 base=Deno.env.get("SUPABASE_URL")||"";const key=Deno.env.get("SUPABASE_ANON_KEY")||"",service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"";
 if(!base||!key||!service)return reply(503,{error:"Server configuration unavailable."});
 const headers={authorization,apikey:key,"Content-Type":"application/json"};adminHeaders={authorization:"Bearer "+service,apikey:service,"Content-Type":"application/json"};
 const auth=await fetch(base+"/auth/v1/user",{headers});if(!auth.ok)return reply(401,{error:"Session could not be verified."});const user=await auth.json();
 const body=await req.json();const module=body.module,localId=String(body.localId||""),payload=body.payload,title=String(body.title||"").trim().slice(0,180),finalized=String(body.finalizedAt||"");
 if(!labels[module]||!localId||localId.length>180||!title||!payload||typeof payload!=="object"||body.emailRequested!==true||!Number.isFinite(Date.parse(finalized))||Date.parse(finalized)>Date.now()+300000||JSON.stringify(payload).length>1000000)return reply(400,{error:"Invalid finalized report."});
 if(body.ownerId!==user.id)return reply(403,{error:"Report belongs to another employee."});
 const [employee,permission,config,feature]=await Promise.all([fetch(base+"/rest/v1/employees?select=display_name,active&id=eq."+user.id,{headers}),fetch(base+"/rest/v1/rpc/can_module",{method:"POST",headers,body:JSON.stringify({mid:module,perm:"create"})}),fetch(base+"/rest/v1/report_email_release?select=delivery_live,test_recipient&singleton=eq.true",{headers:adminHeaders}),fetch(base+"/rest/v1/feature_controls?select=enabled&module_id=eq."+module,{headers})]);
 if(!employee.ok||!permission.ok||await permission.json()!==true||!feature.ok)return reply(403,{error:"Module access denied."});
 const [profile]=await employee.json(),[featureRow]=await feature.json();if(!profile?.active||!featureRow?.enabled)return reply(403,{error:"Account or module is disabled."});
 const [settings]=config.ok?await config.json():[];if(settings?.delivery_live!==false||settings.test_recipient!==recipient)return reply(409,{error:"Test-only safety lock did not match."});
 const name=String(profile.display_name||"").replace(/[\r\n<>"]/g," ").trim().slice(0,100);if(!name)return reply(403,{error:"Employee name unavailable."});
 const reportId=uuid(await hash(user.id+"|"+module+"|"+localId)),revision=await hash(JSON.stringify(canonical(payload)));
 const row={id:reportId,owner_id:user.id,module_id:module,title,payload,updated_at:finalized,finalized_at:finalized};
 const filter="id=eq."+reportId;const previous=await fetch(base+"/rest/v1/reports?select=id,updated_at&"+filter,{headers});if(!previous.ok)return reply(403,{error:"Unable to read report archive."});
 const [old]=await previous.json();if(old&&Date.parse(old.updated_at)>Date.parse(finalized))return reply(200,{archived:true,status:"superseded",reportId});
 const archive=await fetch(base+"/rest/v1/reports"+(old?"?"+filter+"&updated_at=lte."+encodeURIComponent(finalized):""),{method:old?"PATCH":"POST",headers:{...headers,Prefer:"return=representation"},body:JSON.stringify(row)});
 if(!archive.ok)return reply(409,{error:"Cloud save failed. Retry from the report center."});if(!(await archive.json()).length)return reply(200,{archived:true,status:"superseded",reportId});archived=true;
 deliveryFilter="report_id=eq."+reportId+"&revision=eq."+revision;
 const deliveryUrl=base+"/rest/v1/report_email_deliveries";
 const insert=await fetch(deliveryUrl+"?on_conflict=report_id,revision",{method:"POST",headers:{...adminHeaders,Prefer:"resolution=ignore-duplicates,return=minimal"},body:JSON.stringify({report_id:reportId,revision,owner_id:user.id,recipient,employee_name:name})});if(!insert.ok)return reply(503,{archived,error:"Delivery record unavailable."});
 const read=await fetch(deliveryUrl+"?"+deliveryFilter,{headers:adminHeaders});if(!read.ok)return reply(503,{archived,error:"Delivery record unavailable."});const [delivery]=await read.json();
 if(delivery.status==="accepted")return reply(200,{archived,status:"accepted",reportId,providerId:delivery.provider_id});
 const apiKey=Deno.env.get("RESEND_API_KEY");if(!apiKey)return reply(503,{archived,error:"Email key missing."});
 if(delivery.status==="uncertain"||((delivery.status==="sending"||delivery.status==="failed")&&delivery.attempted_at&&Date.now()-Date.parse(delivery.attempted_at)>23*3600000))return reply(409,{archived,error:"Previous delivery requires administrator review to avoid duplicates."});
 if(delivery.status==="sending"&&Date.now()-Date.parse(delivery.attempted_at)<120000)return reply(409,{archived,error:"Delivery is already in progress. Retry shortly."});
 const claim=await fetch(deliveryUrl+"?"+deliveryFilter+"&status=eq."+delivery.status+(delivery.attempted_at?"&attempted_at=eq."+encodeURIComponent(delivery.attempted_at):"&attempted_at=is.null"),{method:"PATCH",headers:{...adminHeaders,Prefer:"return=representation"},body:JSON.stringify({status:"sending",attempted_at:delivery.attempted_at||new Date().toISOString(),error:null})});
 if(!claim.ok||!(await claim.json()).length)return reply(409,{archived,error:"Delivery already claimed."});
 const pdf=await makePDF(module,title,name,finalized,payload),filename=title.replace(/[^a-zA-Z0-9 _.-]/g,"_").slice(0,100)+".pdf";
 const provider=await fetch("https://api.resend.com/emails",{method:"POST",headers:{"Authorization":"Bearer "+apiKey,"Content-Type":"application/json","Idempotency-Key":"ae-report-"+reportId+"-"+revision},body:JSON.stringify({from:name+" - Applied Energies <onboarding@resend.dev>",to:[recipient],subject:"[TEST] "+labels[module]+" - "+name+" - "+title,text:"Submitted by: "+name+"\nAttached is the finalized development report. Company email delivery remains disabled.",attachments:[{filename,content:b64(pdf)}]})});
 const result=await provider.json().catch(()=>({}));const accepted=provider.ok&&!!result.id;const update=await fetch(deliveryUrl+"?"+deliveryFilter,{method:"PATCH",headers:adminHeaders,body:JSON.stringify(accepted?{status:"accepted",provider_id:result.id,accepted_at:new Date().toISOString(),error:null}:{status:"failed",error:"Provider HTTP "+provider.status})});
 if(!update.ok)return reply(503,{archived,error:"Delivery status could not be recorded. Retry uses the same idempotency key."});
 return accepted?reply(200,{archived,status:"accepted",reportId,providerId:result.id}):reply(502,{archived,error:"Email provider rejected the PDF ("+provider.status+")."});
 }catch{return reply(503,{archived,error:"Report service temporarily unavailable. The saved report can be retried."});}
});