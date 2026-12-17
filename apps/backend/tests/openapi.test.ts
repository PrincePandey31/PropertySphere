import SwaggerParser from "@apidevtools/swagger-parser";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { it,expect } from "vitest";
it("validates OpenAPI and covers every registered versioned operation",async()=>{
  const spec=await SwaggerParser.validate(fileURLToPath(new URL("../../../docs/api/openapi.json",import.meta.url)));
  if(!("paths" in spec) || !spec.paths)throw Error("No paths");
  for(const name of ["routes","lifecycle","insights","integrations"]){
    const source=readFileSync(new URL("../src/"+name+".ts",import.meta.url),"utf8");
    for(const [,method,route] of source.matchAll(/r\.(get|post|patch|put|delete)\(\s*"([^"]+)"/g)){
      const p="/api/v1"+route.replace(/:(\w+)/g,"{$1}");
      expect((spec.paths[p] as Record<string,unknown>)[method],method+" "+p).toBeTruthy();
    }
  }
  expect(spec.paths["/api/v1/webhooks/sandbox"]?.post).toBeTruthy();
});
