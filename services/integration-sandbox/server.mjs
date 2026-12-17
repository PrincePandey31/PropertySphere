import {createServer} from "node:http";
import {createHmac,timingSafeEqual} from "node:crypto";
import {mkdir,writeFile} from "node:fs/promises";
import {resolve} from "node:path";
const internal=process.env.SANDBOX_INTERNAL_SECRET||"", signing=process.env.SANDBOX_WEBHOOK_SECRET||"";
if(process.env.SANDBOX_ENABLED!=="true"||internal.length<32||signing.length<32)throw Error("Set sandbox secrets first");
const receipts=resolve(process.env.SANDBOX_RECEIPTS_DIR||".sandbox-receipts");
await mkdir(receipts,{recursive:true,mode:0o700});
const server=createServer(async(req,res)=>{
  const respond=(status,payload)=>{res.writeHead(status,{"Content-Type":"application/json","Cache-Control":"no-store"});res.end(JSON.stringify(payload));};
  if(req.method==="GET"&&req.url==="/health")return respond(200,{status:"ok",mode:"sandbox"});
  const got=Buffer.from(req.headers.authorization||""), expected=Buffer.from("Bearer "+internal);
  if(got.length!==expected.length||!timingSafeEqual(got,expected))return respond(401,{error:"unauthorized"});
  if(req.method!=="POST")return respond(404,{error:"not_found"});
  try {
    let bytes=0;const chunks=[];
    for await(const chunk of req){bytes+=chunk.length;if(bytes>32768)return respond(413,{error:"too_large"});chunks.push(chunk);}
    const raw=Buffer.concat(chunks),payload=JSON.parse(raw);
    if(req.url==="/events"){
      const timestamp=String(Date.now()),signature=createHmac("sha256",signing).update(timestamp+".").update(raw).digest("hex");
      const response=await fetch((process.env.SANDBOX_CALLBACK_URL||"http://127.0.0.1:5286")+"/api/v1/webhooks/sandbox",{method:"POST",headers:{"Content-Type":"application/json","X-Sandbox-Timestamp":timestamp,"X-Sandbox-Signature":signature},body:raw,signal:AbortSignal.timeout(3500)});
      return respond(response.status,await response.json());
    }
    if(req.url==="/deliver"){
      if(!/^[a-f0-9-]{36}$/.test(payload.id)||typeof payload.message!=="string"||payload.message.length>500)return respond(400,{error:"invalid"});
      try{await writeFile(resolve(receipts,payload.id+".json"),JSON.stringify({id:payload.id,message:payload.message,deliveredAt:new Date()}),{flag:"wx",mode:0o600});}catch(e){if(e.code!=="EEXIST")throw e;}
      return respond(200,{status:"delivered"});
    }
    respond(404,{error:"not_found"});
  } catch {respond(503,{error:"sandbox_failure"});}
});
server.listen(Number(process.env.SANDBOX_PORT||8386),process.env.SANDBOX_HOST||"127.0.0.1");
process.on("SIGTERM",()=>server.close());process.on("SIGINT",()=>server.close());
