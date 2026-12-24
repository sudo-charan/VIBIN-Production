import { createClient } from 'npm:@supabase/supabase-js@2.120.0';
const json=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json','cache-control':'no-store'}});
Deno.serve(async(request)=>{
 if(request.method!=='POST')return json({error:'Method not allowed'},405);
 const bearer=request.headers.get('authorization')?.match(/^Bearer (.+)$/i)?.[1];
 if(!bearer)return json({error:'Sign in required'},401);
 const url=Deno.env.get('SUPABASE_URL'),anon=Deno.env.get('SUPABASE_ANON_KEY'),service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
 if(!url||!anon||!service)return json({error:'Server configuration missing'},503);
 try{
  const body=await request.json();
  const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if(!body||typeof body.activityId!=='string'||typeof body.userId!=='string'||!uuid.test(body.activityId)||!uuid.test(body.userId))return json({error:'Invalid request'},400);
  const authClient=createClient(url,anon,{global:{headers:{Authorization:`Bearer ${bearer}`}},auth:{persistSession:false}});
  const {data:auth,error:authError}=await authClient.auth.getUser(bearer);
  if(authError||!auth.user)return json({error:'Sign in required'},401);
  const {data:path,error:visibilityError}=await authClient.rpc('get_member_avatar_path',{p_activity_id:body.activityId,p_user_id:body.userId});
  if(visibilityError)return json({error:'Profile unavailable'},404);
  if(path!==body.userId+'/avatar.jpg')return json({url:null});
  const admin=createClient(url,service,{auth:{persistSession:false}});
  const signed=await admin.storage.from('vibin-avatars').createSignedUrl(path,120);
  if(signed.error||!signed.data?.signedUrl)return json({error:'Photo unavailable'},503);
  return json({url:signed.data.signedUrl});
 }catch{return json({error:'Invalid request'},400);}
});
