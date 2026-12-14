const origin="https://applied-energies-dev.vercel.app";
const cors={"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin"};
const reply=(status:number,body:unknown)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json","Cache-Control":"no-store"}});
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
 if(req.method!=="POST"||req.headers.get("origin")!==origin)return reply(403,{error:"Development website only."});
 try{
 const authorization=req.headers.get("authorization")||"";
 if(!/^Bearer [^ ]+\.[^ ]+\.[^ ]+$/.test(authorization))return reply(401,{error:"Employee sign-in required."});
 const base=Deno.env.get("SUPABASE_URL"),key=Deno.env.get("SUPABASE_ANON_KEY");
 if(!base||!key)return reply(503,{error:"Database configuration unavailable."});
 const headers={authorization,apikey:key,"Content-Type":"application/json"};
 const auth=await fetch(base+"/auth/v1/user",{headers});
 if(!auth.ok)return reply(401,{error:"Session could not be verified."});
 const user=await auth.json();
 if(!user.id)return reply(401,{error:"Employee sign-in required."});
 const admin=await fetch(base+"/rest/v1/rpc/is_admin1",{method:"POST",headers,body:"{}"});
 if(!admin.ok||await admin.json()!==true)return reply(403,{error:"Admin1 access required."});
 const config=await fetch(base+"/rest/v1/report_email_release?select=delivery_live,test_recipient&singleton=eq.true",{headers});
 if(!config.ok)return reply(503,{error:"Email configuration unavailable."});
 const [settings]=await config.json();
 const recipient="rohlandrollin@yahoo.com";
 if(!settings||settings.delivery_live!==false||settings.test_recipient!==recipient)return reply(409,{error:"Test-only safety lock did not match."});
 const body=await req.json().catch(()=>({}));
 const apiKey=Deno.env.get("RESEND_API_KEY");
 if(body.action==="status")return reply(200,{configured:!!apiKey,testRecipient:recipient,liveDelivery:false});
 if(body.action!=="send_test")return reply(400,{error:"Unknown test action."});
 if(!apiKey)return reply(503,{error:"RESEND_API_KEY has not been configured in Edge Function Secrets."});
 const employee=await fetch(base+"/rest/v1/employees?select=display_name&id=eq."+encodeURIComponent(user.id),{headers});
 if(!employee.ok)return reply(403,{error:"Employee profile unavailable."});
 const [profile]=await employee.json();
 const name=String(profile?.display_name||"").replace(/[\r\n<>"]/g," ").trim().slice(0,100);
 if(!name)return reply(403,{error:"Employee name unavailable."});
 const provider=await fetch("https://api.resend.com/emails",{method:"POST",headers:{"Authorization":"Bearer "+apiKey,"Content-Type":"application/json","Idempotency-Key":"ae-test-"+user.id+"-"+Math.floor(Date.now()/60000)},body:JSON.stringify({from:name+" - Applied Energies <onboarding@resend.dev>",to:[recipient],subject:"[TEST] Applied Energies email service — "+name,text:"This is a development email connection test. Submitted by: "+name+". No report is attached. Production delivery remains disabled."})});
 if(!provider.ok){const error=await provider.json().catch(()=>({}));return reply(502,{error:"Email provider rejected the test ("+provider.status+"). "+(typeof error.message==="string"?error.message.slice(0,500):"Check Resend settings.")});}
 const result=await provider.json();
 return reply(200,{accepted:true,id:result.id,testRecipient:recipient,liveDelivery:false});
 }catch{return reply(500,{error:"Test email service unavailable. Check function logs."});}
});