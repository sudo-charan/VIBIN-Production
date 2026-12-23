import {createClient} from 'npm:@supabase/supabase-js@2.120.0';
const response=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json','cache-control':'no-store'}});
Deno.serve(async request=>{
 if(request.method!=='POST')return response({error:'Method not allowed'},405);
 const token=request.headers.get('authorization')?.match(/^Bearer (.+)$/i)?.[1];
 const url=Deno.env.get('SUPABASE_URL'),anon=Deno.env.get('SUPABASE_ANON_KEY'),service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
 if(!token)return response({error:'Sign in required'},401);
 if(!url||!anon||!service)return response({error:'Server not configured'},503);
 try{
 const payload=await request.json();
 if(payload?.confirmation!=='DELETE MY ACCOUNT'||typeof payload?.password!=='string'||!payload.password)return response({error:'Password and deletion confirmation required'},400);
 const client=createClient(url,anon,{auth:{persistSession:false}});
 const {data:identity,error:identityError}=await client.auth.getUser(token);
 if(identityError||!identity.user||!identity.user.email)return response({error:'Sign in again'},401);
 const {data:verified,error:passwordError}=await client.auth.signInWithPassword({email:identity.user.email,password:payload.password});
 try {
 if(passwordError||verified.user?.id!==identity.user.id)return response({error:'Incorrect password'},403);
 const admin=createClient(url,service,{auth:{persistSession:false}});
 const {data,error}=await admin.rpc('submit_verified_account_deletion',{p_user_id:identity.user.id});
 if(error||!data)return response({error:'Unable to submit deletion request'},503);
 return response({requested:true,requestId:data,status:'requested'});
 } finally {
 // Password verification created its own session. Revoke it without touching
 // the caller's original session or obscuring a committed deletion request.
 if (verified.session) await client.auth.signOut({scope:'local'}).catch(()=>undefined);
 }
 }catch{return response({error:'Unable to process deletion request'},400);}
});
