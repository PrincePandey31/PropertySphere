import { Router, type Request, type Response } from "express";
import { PrismaClient, Prisma } from "@prisma/client";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import { ensure, requireRecord, dateOnly } from "./lifecycle-rules.js";
import { authenticate, enabled, eventSchema, provider, sha, terms, type GatewayEvent } from "./integration-rules.js";
import * as storage from "./document-store.js";
const uuid=z.string().uuid();
const user=(res:Response)=>res.locals.session.user as {id:string;role:string};
const isOwner=(u:ReturnType<typeof user>)=>ensure(u.role==="OWNER","FORBIDDEN",403);
const isSigner=(u:ReturnType<typeof user>)=>ensure(["TENANT","PROSPECT"].includes(u.role),"FORBIDDEN",403);
const outcome=z.object({outcome:z.enum(["SUCCEEDED","FAILED"])}).strict();
const leaseScope=(u:ReturnType<typeof user>):Prisma.LeaseWhereInput =>u.role==="ADMIN"?{}:u.role==="OWNER"?{unit:{property:{ownerId:u.id}}}:["PROSPECT","TENANT"].includes(u.role)?{tenantId:u.id}:{id:{in:[]}};
const docScope=(u:ReturnType<typeof user>):Prisma.DocumentWhereInput => u.role==="ADMIN"?{}:u.role==="OWNER"?{lease:leaseScope(u)}:u.role==="TENANT"?{lease:{tenantId:u.id,status:"ACTIVE",startsOn:{lte:new Date()},endsOn:{gt:new Date()}}}:{id:{in:[]}};
const docSelect={id:true,leaseId:true,filename:true,size:true,sha256:true,contentType:true,createdAt:true} as const;
const paging=(req:Request)=>({take:20,skip:(z.coerce.number().int().min(1).max(10000).default(1).parse(req.query.page)-1)*20});
export async function applyEvent(db:PrismaClient, event:GatewayEvent, rawHash:string) {
  for(let i=0;i<4;i++) {
    try {
      return await db.$transaction(async tx=>{
        const old=await tx.gatewayEvent.findUnique({where:{id:event.eventId}});
        if(old){ensure(old.payloadHash===rawHash,"EVENT_ID_REUSED");return {outcome:old.outcome,replayed:true};}
        let result:string=event.outcome;
        if(event.kind==="PAYMENT") {
          const p=requireRecord(await tx.paymentIntent.findUnique({where:{id:event.intentId},include:{rent:{include:{lease:true}}}}));
          ensure(p.amount.toFixed(2)===event.amount && p.currency===event.currency,"PAYMENT_MISMATCH",400);
          if(p.status!=="PENDING") result=p.status;
          else {
            if(event.outcome==="SUCCEEDED"){
              const count=await tx.rentSchedule.updateMany({where:{id:p.rentId,status:{in:["PENDING","OVERDUE"]},lease:{tenantId:p.userId,status:{in:["ACTIVE","ENDED"]}},amount:p.amount},data:{status:"PAID"}});
              if(count.count===1) await tx.payment.create({data:{rentScheduleId:p.rentId,provider:"sandbox-gateway",reference:p.id,amount:p.amount,currency:p.currency,status:"SUCCEEDED"}});
              else result="CONFLICT";
            }
            await tx.paymentIntent.update({where:{id:p.id},data:{status:result as "SUCCEEDED"|"FAILED"|"CONFLICT",completedAt:new Date()}});
          }
        } else {
          const s=requireRecord(await tx.signatureEnvelope.findUnique({where:{id:event.intentId},include:{lease:{include:{deposit:true}}}}));
          ensure(event.termsDigest===s.termsDigest,"TERMS_MISMATCH",400);
          if(s.status!=="PENDING") result=s.status;
          else {
            if(event.outcome==="SUCCEEDED"){
              if(s.lease.tenantId!==s.signerId || terms(s.lease)!==s.termsDigest || s.lease.endsOn<=dateOnly(new Date())) result="CONFLICT";
              else {const count=await tx.lease.updateMany({where:{id:s.leaseId,status:"DRAFT"},data:{status:"SIGNED",signedAt:new Date()}});if(!count.count)result="CONFLICT";}
            }
            await tx.signatureEnvelope.update({where:{id:s.id},data:{status:result as "SUCCEEDED"|"FAILED"|"CONFLICT",completedAt:new Date()}});
          }
        }
        await tx.gatewayEvent.create({data:{id:event.eventId,payloadHash:rawHash,outcome:result}});
        return {outcome:result,replayed:false};
      },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable});
    } catch(e) {if(i===3 || !["P2034","P2002"].includes((e as {code?:string}).code ?? ""))throw e;}
  }
}
export const webhook=(db:PrismaClient)=>async(req:Request,res:Response)=>{
  ensure(Buffer.isBuffer(req.body),"INVALID_BODY",400);
  authenticate(req.body,req.get("X-Sandbox-Timestamp")??"",req.get("X-Sandbox-Signature")??"");
  let json:unknown;try{json=JSON.parse(req.body.toString("utf8"));}catch{ensure(false,"INVALID_JSON",400);}
  const event=eventSchema.parse(json);
  res.json(await applyEvent(db,event,sha(req.body)));
};
export function integrations(db:PrismaClient){
  const r=Router();
  r.get("/integrations/status",(_req,res)=>res.json({sandbox:enabled(),documents:true}));
  r.get("/payment-intents",async(req,res)=>res.json(await db.paymentIntent.findMany({where:{rent:{lease:leaseScope(user(res))}},orderBy:{createdAt:"desc"},...paging(req)})));
  r.post("/rent/:id/payment-intents",async(req,res)=>{
    const u=user(res);ensure(u.role==="TENANT","FORBIDDEN",403);ensure(enabled(),"SANDBOX_DISABLED",503);
    const p=await db.$transaction(async tx=>{
      const rent=requireRecord(await tx.rentSchedule.findFirst({where:{id:uuid.parse(req.params.id),lease:{tenantId:u.id,status:{in:["ACTIVE","ENDED"]}}},include:{lease:true}}));
      ensure(["PENDING","OVERDUE"].includes(rent.status),"RENT_NOT_PAYABLE");
      return await tx.paymentIntent.findFirst({where:{rentId:rent.id,status:"PENDING"}}) ?? await tx.paymentIntent.create({data:{rentId:rent.id,userId:u.id,amount:rent.amount,currency:rent.lease.currency}});
    },{isolationLevel:"Serializable"});res.status(201).json(p);
  });
  r.post("/payment-intents/:id/simulate",async(req,res)=>{
    const u=user(res);ensure(u.role==="TENANT","FORBIDDEN",403);
    const p=requireRecord(await db.paymentIntent.findFirst({where:{id:uuid.parse(req.params.id),userId:u.id}}));
    ensure(p.status==="PENDING","INTENT_COMPLETE");
    const eventId=randomUUID();res.json({...await provider("/events",{eventId,intentId:p.id,kind:"PAYMENT",amount:p.amount.toFixed(2),currency:p.currency,...outcome.parse(req.body)}),eventId});
  });
  r.get("/signatures",async(req,res)=>res.json(await db.signatureEnvelope.findMany({where:{lease:leaseScope(user(res))},include:{lease:{select:{startsOn:true,endsOn:true,monthlyRent:true,currency:true,deposit:{select:{amount:true}},unit:{select:{code:true,property:{select:{name:true}}}}}}},orderBy:{createdAt:"desc"},...paging(req)})));
  r.post("/leases/:id/signatures",async(req,res)=>{
    const u=user(res);isOwner(u);ensure(enabled(),"SANDBOX_DISABLED",503);
    const s=await db.$transaction(async tx=>{
      const l=requireRecord(await tx.lease.findFirst({where:{id:uuid.parse(req.params.id),...leaseScope(u)},include:{deposit:true}}));
      ensure(l.status==="DRAFT" && l.endsOn>dateOnly(new Date()),"LEASE_NOT_SIGNABLE");
      return await tx.signatureEnvelope.findFirst({where:{leaseId:l.id,status:"PENDING"}}) ?? await tx.signatureEnvelope.create({data:{leaseId:l.id,signerId:l.tenantId,termsDigest:terms(l)}});
    },{isolationLevel:"Serializable"});res.status(201).json(s);
  });
  r.post("/signatures/:id/simulate",async(req,res)=>{
    const u=user(res);isSigner(u);
    const s=requireRecord(await db.signatureEnvelope.findFirst({where:{id:uuid.parse(req.params.id),signerId:u.id}}));
    ensure(s.status==="PENDING","ENVELOPE_COMPLETE");
    const eventId=randomUUID();res.json({...await provider("/events",{eventId,intentId:s.id,kind:"SIGNATURE",termsDigest:s.termsDigest,...outcome.parse(req.body)}),eventId});
  });
  r.get("/documents",async(req,res)=>res.json(await db.document.findMany({where:docScope(user(res)),select:docSelect,orderBy:{createdAt:"desc"},...paging(req)})));
  r.post("/leases/:id/documents",async(req,res)=>{
    const u=user(res);isOwner(u);
    const l=requireRecord(await db.lease.findFirst({where:{id:uuid.parse(req.params.id),...leaseScope(u)}}));
    const d=z.object({filename:z.string().max(124),content:z.string().max(2796204)}).strict().parse(req.body);
    const bytes=storage.decode(d.filename,d.content),key=randomUUID();
    await storage.put(key,bytes);
    try {res.status(201).json(await db.document.create({data:{leaseId:l.id,ownerId:u.id,filename:d.filename,storageKey:key,sha256:sha(bytes),size:bytes.length,contentType:"application/pdf"},select:docSelect}));}
    catch(e){await storage.remove(key).catch(()=>{});throw e;}
  });
  r.get("/documents/:id/content",async(req,res)=>{
    const d=requireRecord(await db.document.findFirst({where:{id:uuid.parse(req.params.id),...docScope(user(res))}}));
    ensure(d.filename && d.sha256 && d.size,"LEGACY_DOCUMENT_UNAVAILABLE",404);
    const bytes=await storage.get(d.storageKey);
    ensure(bytes.length===d.size && sha(bytes)===d.sha256,"DOCUMENT_INTEGRITY_ERROR",409);
    res.json({filename:d.filename,contentType:d.contentType,content:bytes.toString("base64")});
  });
  r.get("/notifications",async(req,res)=>res.json(await db.notification.findMany({where:{userId:user(res).id},orderBy:{createdAt:"desc"},...paging(req)})));
  r.patch("/notifications/:id/read",async(req,res)=>{
    const id=uuid.parse(req.params.id),u=user(res);
    const n=requireRecord(await db.notification.findFirst({where:{id,userId:u.id}}));
    res.json(await db.notification.update({where:{id},data:{readAt:n.readAt??new Date()}}));
  });
  return r;
}
