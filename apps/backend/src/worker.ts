import "./env.js";
import { PrismaClient } from "@prisma/client";
import { runJobs } from "./jobs.js";
const db=new PrismaClient();
let stop=false;
process.on("SIGTERM",()=>{stop=true;});process.on("SIGINT",()=>{stop=true;});
while(!stop){
  try{await runJobs(db);console.log(JSON.stringify({service:"notification-worker",status:"ok"}));}
  catch{console.error(JSON.stringify({service:"notification-worker",status:"failed"}));}
  for(let i=0;i<15&&!stop;i++)await new Promise(r=>setTimeout(r,1000));
}
await db.$disconnect();
