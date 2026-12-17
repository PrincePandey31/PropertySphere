import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";
import { mkdir, writeFile, readFile, unlink } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { ensure } from "./lifecycle-rules.js";
const max=2*1024*1024;
export function decode(filename:string, content:string) {
  ensure(/^[a-zA-Z0-9][a-zA-Z0-9 ._-]{0,119}\.pdf$/i.test(filename),"INVALID_FILENAME",400);
  ensure(/^[A-Za-z0-9+/]+={0,2}$/.test(content),"INVALID_CONTENT",400);
  const data=Buffer.from(content,"base64");
  ensure(data.length<=max && data.length>=5 && data.subarray(0,5).toString()==="%PDF-" && data.toString("base64")===content,"INVALID_PDF",400);
  return data;
}
function local(key:string) {
  ensure(/^[a-f0-9-]{36}$/.test(key),"INVALID_STORAGE_KEY",409);
  return resolve(process.env.DOCUMENT_STORAGE_DIR || fileURLToPath(new URL("../../../.private-documents",import.meta.url)),key);
}
function s3() {
  return new S3Client({endpoint:process.env.S3_ENDPOINT,region:"us-east-1",forcePathStyle:true,credentials:{accessKeyId:process.env.S3_ACCESS_KEY!,secretAccessKey:process.env.S3_SECRET_KEY!}});
}
const bucket=()=>process.env.S3_BUCKET || "property-documents";
export async function put(key:string, data:Buffer) {
  if(process.env.DOCUMENT_STORAGE==="s3") {
    const client=s3(); try {await client.send(new PutObjectCommand({Bucket:bucket(),Key:key,Body:data,ContentType:"application/pdf"}));} finally {client.destroy();}
  } else {const p=local(key); await mkdir(resolve(p,".."),{recursive:true,mode:0o700}); await writeFile(p,data,{flag:"wx",mode:0o600});}
}
export async function get(key:string) {
  if(process.env.DOCUMENT_STORAGE==="s3") {
    const client=s3(); try {const result=await client.send(new GetObjectCommand({Bucket:bucket(),Key:key})); ensure(result.Body && (result.ContentLength ?? max+1)<=max,"INVALID_STORED_DOCUMENT",409); return Buffer.from(await result.Body.transformToByteArray());} finally {client.destroy();}
  }
  return readFile(local(key));
}
export async function remove(key:string) {
  if(process.env.DOCUMENT_STORAGE==="s3") {const client=s3();try {await client.send(new DeleteObjectCommand({Bucket:bucket(),Key:key}));}finally{client.destroy();}}
  else await unlink(local(key));
}
