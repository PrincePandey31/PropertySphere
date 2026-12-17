import { PrismaClient } from "@prisma/client";
import { enabled, provider } from "./integration-rules.js";
import { dateOnly } from "./lifecycle-rules.js";
export async function runJobs(db:PrismaClient) {
  const now=new Date();
  await db.rentSchedule.updateMany({where:{status:"PENDING",dueOn:{lt:dateOnly(now)},lease:{status:{in:["ACTIVE","ENDED"]}}},data:{status:"OVERDUE"}});
  // Each source/status is unique for each recipient; repeated scans are safe.
  await db.$executeRaw`INSERT INTO "Notification" ("id","userId","dedupeKey","kind","message")
    SELECT gen_random_uuid(), l."tenantId", 'rent:'||r.id, 'RENT_OVERDUE', 'A rent installment is overdue.'
    FROM "RentSchedule" r JOIN "Lease" l ON l.id=r."leaseId" WHERE r.status='OVERDUE'
    ON CONFLICT ("dedupeKey") DO NOTHING`;
  await db.$executeRaw`INSERT INTO "Notification" ("id","userId","dedupeKey","kind","message")
    SELECT gen_random_uuid(), "userId", 'payment:'||id, 'PAYMENT_STATUS', 'Sandbox payment: '||status::text
    FROM "PaymentIntent" WHERE status<>'PENDING' ON CONFLICT ("dedupeKey") DO NOTHING`;
  await db.$executeRaw`INSERT INTO "Notification" ("id","userId","dedupeKey","kind","message")
    SELECT gen_random_uuid(), "signerId", 'signature:'||id||':'||status::text, 'SIGNATURE_STATUS', 'Sandbox signature: '||status::text
    FROM "SignatureEnvelope" ON CONFLICT ("dedupeKey") DO NOTHING`;
  await db.$executeRaw`INSERT INTO "Notification" ("id","userId","dedupeKey","kind","message")
    SELECT gen_random_uuid(), "applicantId", 'application:'||id||':'||status::text, 'APPLICATION_STATUS', 'Rental application: '||status::text
    FROM "RentalApplication" WHERE status<>'SUBMITTED' ON CONFLICT ("dedupeKey") DO NOTHING`;
  await db.$executeRaw`INSERT INTO "Notification" ("id","userId","dedupeKey","kind","message")
    SELECT gen_random_uuid(), "requesterId", 'maintenance:'||id||':'||status::text, 'MAINTENANCE_STATUS', 'Repair request: '||status::text
    FROM "MaintenanceRequest" ON CONFLICT ("dedupeKey") DO NOTHING`;
  if(!enabled())return;
  const rows=await db.notification.findMany({where:{delivery:"PENDING",nextAttempt:{lte:now}},orderBy:{nextAttempt:"asc"},take:20});
  for(const n of rows){
    // Claim for 30 seconds (longer than provider timeout). Receipt is idempotent if the worker crashes.
    const claim=new Date(Date.now()+30000);
    const changed=await db.notification.updateMany({where:{id:n.id,delivery:"PENDING",nextAttempt:n.nextAttempt},data:{nextAttempt:claim}});
    if(!changed.count)continue;
    try{
      await provider("/deliver",{id:n.id,message:n.message});
      await db.notification.updateMany({where:{id:n.id,nextAttempt:claim},data:{delivery:"SENT",deliveredAt:new Date()}});
    } catch {
      const attempts=n.attempts+1;
      await db.notification.updateMany({where:{id:n.id,nextAttempt:claim},data:{attempts,delivery:attempts>=5?"FAILED":"PENDING",nextAttempt:new Date(Date.now()+Math.min(3600000,30000*2**attempts))}});
    }
  }
}
