import { NextRequest, NextResponse } from "next/server";
async function proxy(
  req: NextRequest,
  ctx: { params: Promise<{ path: string[] }> },
) {
  const path = (await ctx.params).path;
  if (!path.every((x) => /^[a-zA-Z0-9-]+$/.test(x)))
    return new Response(null, { status: 400 });
  if (
    req.method !== "GET" &&
    (req.headers.get("x-property") !== "web" ||
      req.headers.get("origin") !==
        req.nextUrl.protocol + "//" + req.headers.get("host"))
  )
    return new Response(null, { status: 403 });
  const token = req.cookies.get("ps_session")?.value;
  const route = path.join("/");
  try {
    let body:string|undefined;
    if(req.method!=="GET"){
      const max=/^leases\/[a-f0-9-]+\/documents$/.test(route)?3*1024*1024:32768;
      if(Number(req.headers.get("content-length"))>max)return new Response(null,{status:413});
      const reader=req.body?.getReader();const chunks:Uint8Array[]=[];let size=0;
      if(reader){while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>max){await reader.cancel();return new Response(null,{status:413});}chunks.push(value);}}
      body=Buffer.concat(chunks).toString("utf8");
    }
    const result = await fetch(
      (process.env.API_INTERNAL_URL || "http://127.0.0.1:5286") +
        "/api/v1/" +
        route +
        req.nextUrl.search,
      {
        method: req.method,
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + (token || ""),
        },
        body,
        cache: "no-store",
        signal: AbortSignal.timeout(9000),
      },
    );
    const raw = await result.text();
    let data;
    try {
      data = JSON.parse(raw);
    } catch {
      data = { error: { code: raw } };
    }
    const key = data?.accessToken;
    if (key) delete data.accessToken;
    const response = new NextResponse(
      result.status === 204 ? null : JSON.stringify(data),
      {
        status: result.status,
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": "no-store",
        },
      },
    );
    if (key)
      response.cookies.set("ps_session", key, {
        httpOnly: true,
        sameSite: "strict",
        secure: req.nextUrl.protocol === "https:",
        path: "/",
        maxAge: 3600,
      });
    if (route === "auth/logout" || result.status === 401)
      response.cookies.delete("ps_session");
    return response;
  } catch {
    return NextResponse.json(
      { error: { code: "API_UNAVAILABLE" } },
      { status: 503 },
    );
  }
}
export { proxy as GET, proxy as POST, proxy as PATCH, proxy as PUT };
