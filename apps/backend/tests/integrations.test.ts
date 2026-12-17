import "../src/env.js";
import { PrismaClient, Role } from "@prisma/client";
import { createApp } from "../src/app.js";
import { token, digest } from "../src/security.js";
import { dateOnly, monthFrom } from "../src/lifecycle-rules.js";
import { runJobs } from "../src/jobs.js";
import { createHmac, randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { fileURLToPath } from "node:url";
import request from "supertest";
import { expect,it,afterAll } from "vitest";
const db=new PrismaClient();
afterAll(()=>db.$disconnect());
it("runs scoped sandbox payment, callback replay, signatures and private PDF flow",async()=>{
  const ids:string[]=[];const events:string[]=[];let propertyId:string|undefined;
  const dir=await mkdtemp(join(tmpdir(),"propertysphere-test-"));
  Object.assign(process.env,{DOCUMENT_STORAGE:"local",DOCUMENT_STORAGE_DIR:dir,SANDBOX_ENABLED:"true",SANDBOX_INTERNAL_SECRET:token(),SANDBOX_WEBHOOK_SECRET:token()});
  const server=createApp({database:async()=>true,redis:async()=>true},db).listen(0,"127.0.0.1");
  await new Promise<void>(r=>server.once("listening",r));
  const port=(server.address() as {port:number}).port;
  const probe=createServer().listen(0,"127.0.0.1");
  await new Promise<void>(r=>probe.once("listening",r));
  const sandboxPort=(probe.address() as {port:number}).port;
  await new Promise<void>(r=>probe.close(()=>r()));
  const sandbox=spawn(process.execPath,[fileURLToPath(new URL("../../../services/integration-sandbox/server.mjs",import.meta.url))],{env:{...process.env,SANDBOX_PORT:String(sandboxPort),SANDBOX_CALLBACK_URL:"http://127.0.0.1:"+port,SANDBOX_RECEIPTS_DIR:join(dir,"receipts")},stdio:"ignore"});
  process.env.SANDBOX_URL="http://127.0.0.1:"+sandboxPort;
  const api=request(server),p="/api/v1";
  async function person(role:Role){
    const u=await db.user.create({data:{email:token()+"@tests.propertysphere.example",displayName:"Integration test",role}});
    ids.push(u.id);const t=token();
    await db.session.create({data:{digest:digest(t),userId:u.id,expires:new Date(Date.now()+3600000)}});
    return {id:u.id,auth:{Authorization:"Bearer "+t}};
  }
  async function callback(payload:object,valid=true,timestamp=String(Date.now())){
    const raw=JSON.stringify(payload);
    const signature=valid?createHmac("sha256",process.env.SANDBOX_WEBHOOK_SECRET!).update(timestamp+"."+raw).digest("hex"):"0".repeat(64);
    return api.post(p+"/webhooks/sandbox").set("Content-Type","application/json").set("X-Sandbox-Timestamp",timestamp).set("X-Sandbox-Signature",signature).send(raw);
  }
  try{
    let ready=false;for(let i=0;i<40;i++){try{ready=(await fetch(process.env.SANDBOX_URL+"/health")).ok;}catch{}if(ready)break;await new Promise(r=>setTimeout(r,100));}
    expect(ready).toBe(true);
    const owner=await person("OWNER"),tenant=await person("TENANT"),other=await person("TENANT");
    const property=await db.property.create({data:{ownerId:owner.id,slug:token(),name:"Integration synthetic",city:"Indore",state:"MP",postalCode:"000000",address:"Test"}});
    propertyId=property.id;
    const unit=await db.unit.create({data:{propertyId,code:"TEST",areaSqFt:800,bedrooms:2,askingRent:1000}});
    const a=await db.rentalApplication.create({data:{unitId:unit.id,applicantId:tenant.id,status:"APPROVED"}});
    const today=dateOnly(new Date());
    const lease=await db.lease.create({data:{unitId:unit.id,tenantId:tenant.id,applicationId:a.id,startsOn:today,endsOn:monthFrom(today,1),monthlyRent:1000,deposit:{create:{amount:0,status:"HELD"}}}});
    const envelope=(await api.post(p+"/leases/"+lease.id+"/signatures").set(owner.auth).send({}).expect(201)).body;
    await api.post(p+"/leases/"+lease.id+"/sign").set(tenant.auth).send({accept:true}).expect(409);
    await api.post(p+"/signatures/"+envelope.id+"/simulate").set(other.auth).send({outcome:"SUCCEEDED"}).expect(404);
    events.push((await api.post(p+"/signatures/"+envelope.id+"/simulate").set(tenant.auth).send({outcome:"SUCCEEDED"}).expect(200)).body.eventId);
    expect((await db.lease.findUniqueOrThrow({where:{id:lease.id}})).status).toBe("SIGNED");
    await api.post(p+"/leases/"+lease.id+"/activate").set(owner.auth).send({}).expect(200);
    const rent=await db.rentSchedule.findFirstOrThrow({where:{leaseId:lease.id}});
    const url=p+"/rent/"+rent.id+"/payment-intents";
    await api.post(url).set(other.auth).send({}).expect(404);
    const intent=(await api.post(url).set(tenant.auth).send({}).expect(201)).body;
    expect((await api.post(url).set(tenant.auth).send({}).expect(201)).body.id).toBe(intent.id);
    events.push((await api.post(p+"/payment-intents/"+intent.id+"/simulate").set(tenant.auth).send({outcome:"FAILED"}).expect(200)).body.eventId);
    expect((await db.rentSchedule.findUniqueOrThrow({where:{id:rent.id}})).status).toBe("PENDING");
    const fresh=(await api.post(url).set(tenant.auth).send({}).expect(201)).body;
    const event={eventId:randomUUID(),kind:"PAYMENT",intentId:fresh.id,outcome:"SUCCEEDED",amount:"1000.00",currency:"INR"};
    events.push(event.eventId);
    expect((await callback(event,false)).status).toBe(401);
    expect((await callback(event,true,String(Date.now()-600000))).status).toBe(401);
    expect((await callback({...event,amount:"1.00"})).status).toBe(400);
    expect((await callback(event)).body.outcome).toBe("SUCCEEDED");
    expect((await callback(event)).body.replayed).toBe(true);
    expect((await callback({...event,outcome:"FAILED"})).status).toBe(409);
    expect(await db.payment.count({where:{rentScheduleId:rent.id}})).toBe(1);
    const content=Buffer.from("%PDF-1.4\nSynthetic test").toString("base64");
    await api.post(p+"/leases/"+lease.id+"/documents").set(owner.auth).send({filename:"../test.pdf",content}).expect(400);
    const doc=(await api.post(p+"/leases/"+lease.id+"/documents").set(owner.auth).send({filename:"sample.pdf",content}).expect(201)).body;
    expect(doc.storageKey).toBeUndefined();
    await api.get(p+"/documents/"+doc.id+"/content").set(other.auth).expect(404);
    expect((await api.get(p+"/documents/"+doc.id+"/content").set(tenant.auth).expect(200)).body.content).toBe(content);
    if(process.env.RUN_WORKER_TESTS==="true"){
      await runJobs(db);await runJobs(db);
      const inbox=(await api.get(p+"/notifications").set(tenant.auth).expect(200)).body;
      expect(inbox.length).toBeGreaterThan(0);
      expect(inbox.every((n:{delivery:string})=>n.delivery==="SENT")).toBe(true);
      await api.patch(p+"/notifications/"+inbox[0].id+"/read").set(other.auth).send({}).expect(404);
      await api.patch(p+"/notifications/"+inbox[0].id+"/read").set(tenant.auth).send({}).expect(200);
    }
  }finally{
    sandbox.kill();await new Promise<void>(r=>server.close(()=>r()));
    if(propertyId){const unit={propertyId},lease={unit};
      await db.paymentIntent.deleteMany({where:{rent:{lease}}});await db.signatureEnvelope.deleteMany({where:{lease}});
      await db.payment.deleteMany({where:{rentSchedule:{lease}}});await db.rentSchedule.deleteMany({where:{lease}});
      await db.document.deleteMany({where:{lease}});await db.occupant.deleteMany({where:{lease}});await db.deposit.deleteMany({where:{lease}});
      await db.lease.deleteMany({where:{unit}});await db.rentalApplication.deleteMany({where:{unit}});await db.unit.deleteMany({where:unit});await db.property.delete({where:{id:propertyId}});
    }
    await db.gatewayEvent.deleteMany({where:{id:{in:events}}});
    await db.notification.deleteMany({where:{userId:{in:ids}}});await db.user.deleteMany({where:{id:{in:ids}}});
    await rm(dir,{recursive:true,force:true});
  }
},45000);
