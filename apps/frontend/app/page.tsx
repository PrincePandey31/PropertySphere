"use client";
import { useState, FormEvent, useEffect } from "react";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { z } from "zod";

type Row = Record<string, any>;
type Action = {
  label: string;
  path: string;
  method: string;
  fields: string[];
  body: Row;
};
const labels: Record<string, string> = {
  search: "Find a home",
  inventory: "Listings",
  rent: "Rent schedule",
  analytics: "Overview",
  maintenance: "Repairs",
  assignments: "Property team",
  "payment-intents": "Sandbox payments",
  signatures: "E-sign sandbox",
  documents: "Private documents",
};
const sales = ["inquiries", "visits", "applications"],
  finance = ["leases", "renewals", "rent", "payments", "deposits"];
const owner = [
  "analytics",
  "properties",
  "inventory",
  ...sales,
  ...finance,
  "maintenance",
  "payment-intents", "signatures", "documents", "notifications",
  "search",
];
const nav: Record<string, string[]> = {
  ADMIN: owner,
  OWNER: owner,
  BROKER: [...sales, "properties", "inventory", "search", "notifications"],
  TENANT: [...finance, "payment-intents", "signatures", "documents", "notifications", "maintenance", "search", ...sales],
  PROSPECT: ["search", ...sales, "leases", "deposits", "signatures", "notifications"],
  FACILITY: ["maintenance", "properties", "notifications"],
};
const names: Record<string, string> = {
  ADMIN: "Administrator",
  OWNER: "Property owner",
  BROKER: "Broker",
  TENANT: "Tenant",
  PROSPECT: "Home seeker",
  FACILITY: "Facility manager",
};
const words = (s: string) =>
  labels[s] ||
  s
    .replace(/([A-Z])/g, " $1")
    .replaceAll("_", " ")
    .replace(/^./, (x) => x.toUpperCase());
const money = (n: unknown) =>
  "₹" + Number(n).toLocaleString("en-IN", { maximumFractionDigits: 2 });
const numbers =
  "latitude longitude valuation areaSqFt bedrooms monthlyRent depositAmount amount askingRent cost".split(
    " ",
  );
const fields = {
  property: [
    "name",
    "slug",
    "address",
    "city",
    "state",
    "postalCode",
    "latitude?",
    "longitude?",
    "valuation?",
  ],
  unit: [
    "code",
    "bedrooms",
    "areaSqFt",
    "askingRent",
    "status:AVAILABLE|OFFLINE",
  ],
  listing: [
    "title",
    "description",
    "monthlyRent",
    "status:DRAFT|PUBLISHED|ARCHIVED",
  ],
};
async function api(path: string, method = "GET", body?: Row) {
  const r = await fetch("/api/" + path, {
    method,
    headers: { "Content-Type": "application/json", "X-Property": "web" },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
  });
  const d = r.status === 204 ? {} : await r.json().catch(()=>({error:{code:r.status===413?"PAYLOAD_TOO_LARGE":"REQUEST_FAILED"}}));
  if (!r.ok)
    throw Error((d.error?.code || "Request failed").replaceAll("_", " "));
  return d;
}
export default function Home() {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { retry: false, refetchOnWindowFocus: false },
        },
      }),
  );
  return (
    <QueryClientProvider client={client}>
      <Workspace />
    </QueryClientProvider>
  );
}
function Workspace() {
  const cache = useQueryClient();
  const [tab, setTab] = useState(""),
    [page, setPage] = useState(1),
    [filter, setFilter] = useState(""),
    [busy, setBusy] = useState(false),
    [msg, setMsg] = useState(""),
    [error, setError] = useState(""),
    [action, setAction] = useState<Action | null>(null),
    [selected, setSelected] = useState<Row | null>(null),
    [parent, setParent] = useState<Row>({});
  const me = useQuery({
    queryKey: ["identity"],
    queryFn: () => api("auth/me"),
  });
  const user = me.data,
    role = user?.role,
    sections = nav[role] || [],
    current = tab || sections[0] || "";
  const buyer = ["PROSPECT", "TENANT"].includes(role),
    own = role === "OWNER",
    staff = own || role === "BROKER";
  const path = ["units", "assignments"].includes(current)
    ? "properties/" + parent.id + "/" + current
    : current;
  const data = useQuery({
    queryKey: [user?.id, path, page, filter],
    enabled: !!user,
    queryFn: () =>
      api(path + "?page=" + page + (current === "search" ? filter : "")),
  });
  useEffect(() => {
    if (data.error?.message === "UNAUTHORIZED") {
      cache.clear();
      location.reload();
    }
  }, [data.error, cache]);
  function go(t: string, p: Row = {}) {
    setTab(t);
    setParent(p);
    setPage(1);
    setSelected(null);
    setError("");
    setMsg("");
    setAction(null);
  }
  function open(
    label: string,
    path: string,
    fields: string[] = [],
    body: Row = {},
    method = "POST",
  ) {
    setAction({ label, path, fields, body, method });
    setError("");
    setMsg("");
  }
  async function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const form = new FormData(e.currentTarget);
      if (!user) {
        const input = z
          .object({ email: z.string().email(), password: z.string().min(1) })
          .parse(Object.fromEntries(form));
        const login = await api("auth/login", "POST", input);
        cache.setQueryData(["identity"], login.user);
      } else if (action) {
        const body = { ...action.body };
        for (const [k, v] of form.entries()) {
          if (!v) continue;
          if(k==="pdf" && v instanceof File){
            if(!v.size || v.size>2*1024*1024) throw Error("Choose a PDF up to 2 MiB");
            const bytes=new Uint8Array(await v.arrayBuffer()); let binary="";
            for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
            body.filename=v.name;body.content=btoa(binary);continue;
          }
          body[k] = numbers.includes(k)
            ? z.coerce.number().finite().parse(v)
            : k === "scheduledAt"
              ? new Date(String(v)).toISOString()
              : v;
        }
        await api(action.path, action.method, body);
        setAction(null);
        setSelected(null);
        setMsg("Saved successfully");
        await cache.invalidateQueries();
      }
    } catch (e) {
      setError(
        e instanceof z.ZodError
          ? "Check the form fields"
          : (e as Error).message,
      );
    } finally {
      setBusy(false);
    }
  }
  const brand = (
    <strong className="brand">
      <b>⌂</b> PropertySphere
    </strong>
  );
  if (me.isPending) return <main>Opening workspace…</main>;
  if (!user)
    return (
      <div className="login">
        <section>
          {brand}
          <div>
            <small>PROPERTY MANAGEMENT</small>
            <h1>
              From first visit
              <br />
              to move-in.
            </h1>
            <p>Manage listings, leases and repairs in one place.</p>
          </div>
          <span>Indore · Rental workspace</span>
        </section>
        <form onSubmit={send}>
          <h2>Welcome back</h2>
          <p>Sign in to your workspace</p>
          <label>
            Email address
            <input
              name="email"
              type="email"
              autoComplete="username"
              required
              placeholder="owner@propertysphere.example"
            />
          </label>
          <label>
            Password
            <input
              name="password"
              type="password"
              autoComplete="current-password"
              required
            />
          </label>
          {error && <p role="alert">{error}</p>}
          <button disabled={busy}>{busy ? "Signing in…" : "Sign in →"}</button>
        </form>
      </div>
    );
  const result = data.data;
  const rows: Row[] =
    current === "search"
      ? result?.results || []
      : current === "assignments"
        ? [
            ...(result?.brokers || []).map((x: Row) => ({
              ...x.broker,
              team: "Broker",
            })),
            ...(result?.facility || []).map((x: Row) => ({
              ...x.manager,
              team: "Facility",
            })),
          ]
        : Array.isArray(result)
          ? result
          : [];
  function actions(x: Row) {
    const url = current + "/" + x.id,
      s = x.status;
    function btn(
      label: string,
      path: string,
      fields: string[] = [],
      body: Row = {},
      method = "POST",
    ) {
      return (
        <button onClick={() => open(label, path, fields, body, method)}>
          {label}
        </button>
      );
    }
    const status = (value: string, label: string) =>
      btn(label, url + "/status", [], { status: value }, "PATCH");
    return (
      <footer>
        {current === "properties" && (
          <>
            <button onClick={() => go("units", x)}>View units</button>
            {(own || role === "ADMIN") && (
              <button onClick={() => go("assignments", x)}>Team</button>
            )}
            {own &&
              btn(
                "Edit property",
                url,
                fields.property.map((v) => v.replace("?", "") + "?"),
                {},
                "PATCH",
              )}
          </>
        )}
        {current === "units" && own && (
          <>
            {btn("New listing", url + "/listings", fields.listing)}
            {btn(
              "Edit unit",
              url,
              fields.unit.map(
                (f) =>
                  f.split(":")[0] +
                  "?" +
                  (f.includes(":") ? ":" + f.split(":")[1] : ""),
              ),
              {},
              "PATCH",
            )}
            {btn("Report repair", "maintenance", ["title", "description"], {
              unitId: x.id,
            })}
          </>
        )}
        {current === "inventory" &&
          own &&
          btn("Update listing", "listings/" + x.id, fields.listing, {}, "PUT")}
        {current === "search" && (
          <>
            <button onClick={() => setSelected(x)}>View details</button>
            {buyer && (
              <>
                {btn("Inquire", "inquiries", ["message"], { listingId: x.id })}
                {btn("Schedule visit", "visits", ["scheduledAt"], {
                  listingId: x.id,
                })}
                {btn("Apply", "applications", [], { listingId: x.id })}
              </>
            )}
          </>
        )}
        {current === "inquiries" && s !== "CLOSED" && (
          <>
            {staff && s === "OPEN" && status("CONTACTED", "Mark contacted")}
            {buyer &&
              btn("Apply", "applications", [], {
                listingId: x.listingId,
                inquiryId: x.id,
              })}
            {(staff || buyer) && status("CLOSED", "Close inquiry")}
          </>
        )}
        {current === "visits" && s === "SCHEDULED" && (
          <>
            {staff && status("COMPLETED", "Complete visit")}
            {(staff || buyer) && status("CANCELLED", "Cancel visit")}
          </>
        )}
        {current === "applications" && s === "SUBMITTED" && (
          <>
            {own && (
              <>
                {status("APPROVED", "Approve")}
                {status("REJECTED", "Reject")}
              </>
            )}
            {buyer && status("WITHDRAWN", "Withdraw")}
          </>
        )}
        {current === "applications" &&
          own &&
          s === "APPROVED" &&
          !x.lease &&
          btn(
            "Draft lease",
            "leases",
            ["startsOn", "endsOn", "monthlyRent", "depositAmount"],
            { applicationId: x.id },
          )}
        {current === "leases" && (
          <>
            {own && s === "DRAFT" && btn("Issue sandbox signature",url+"/signatures")}
            {buyer && s === "DRAFT" && <button onClick={()=>go("signatures")}>Open signature inbox</button>}
            {own && btn("Upload PDF",url+"/documents",["pdf"])}
            {own && s === "SIGNED" && (
              <>
                {x.deposit?.status === "PENDING" &&
                  btn(
                    "Confirm deposit",
                    "deposits/" + x.deposit.id + "/status",
                    [],
                    { status: "HELD" },
                    "PATCH",
                  )}
                {btn("Activate", url + "/activate")}
              </>
            )}
            {own &&
              ["DRAFT", "SIGNED"].includes(s) &&
              btn("Cancel lease", url + "/cancel")}
            {s === "ACTIVE" && (
              <>
                {own && (
                  <>
                    {btn("Offer renewal", url + "/renewals", ["newEnd"])}
                    {btn("End lease", url + "/end")}
                  </>
                )}
                {(buyer || own) &&
                  btn(
                    "Report repair",
                    "maintenance",
                    ["title", "description"],
                    { unitId: x.unitId },
                  )}
              </>
            )}
          </>
        )}
        {current === "renewals" && s === "OFFERED" && (
          <>
            {buyer &&
              btn("Accept renewal", url + "/accept", [], { accept: true })}
            {own && btn("Cancel offer", url + "/cancel")}
          </>
        )}
        {current === "rent" &&
          own &&
          ["PENDING", "OVERDUE"].includes(s) &&
          btn(
            "Record sandbox payment",
            url + "/record-payment",
            ["reference"],
            { amount: Number(x.amount) },
          )}
        {current==="rent" && role==="TENANT" && ["PENDING","OVERDUE"].includes(s) && btn("Create sandbox payment",url+"/payment-intents")}
        {current==="payment-intents" && role==="TENANT" && s==="PENDING" && <>
          {btn("Simulate successful payment",url+"/simulate",[],{outcome:"SUCCEEDED"})}
          {btn("Simulate failed payment",url+"/simulate",[],{outcome:"FAILED"})}
        </>}
        {current==="signatures" && buyer && s==="PENDING" && <>
          {btn("Accept sandbox signature",url+"/simulate",[],{outcome:"SUCCEEDED"})}
          {btn("Decline sandbox signature",url+"/simulate",[],{outcome:"FAILED"})}
        </>}
        {current==="notifications" && !x.readAt && btn("Mark read",url+"/read",[],{},"PATCH")}
        {current==="documents" && x.filename && <button onClick={async()=>{
          try{const d=await api(url+"/content");const bytes=Uint8Array.from(atob(d.content),c=>c.charCodeAt(0));const link=document.createElement("a");const blob=URL.createObjectURL(new Blob([bytes],{type:"application/pdf"}));link.href=blob;link.download=d.filename;link.click();setTimeout(()=>URL.revokeObjectURL(blob),1000);}
          catch(e){setError((e as Error).message);}
        }}>Download PDF</button>}
        {current === "deposits" && own && (
          <>
            {s === "PENDING" &&
              x.lease.status === "SIGNED" &&
              status("HELD", "Confirm receipt")}
            {s === "HELD" &&
              ["ENDED", "CANCELLED"].includes(x.lease.status) && (
                <>
                  {status("REFUNDED", "Refund")}
                  {x.lease.status === "ENDED" &&
                    Number(x.amount) > 0 &&
                    status("FORFEITED", "Forfeit")}
                </>
              )}
          </>
        )}
        {current === "maintenance" && (
          <>
            {own && ["OPEN", "ASSIGNED", "IN_PROGRESS"].includes(s) && (
              <button
                onClick={async () => {
                  try {
                    const team = await api(
                      "properties/" + x.unit.property.id + "/assignments",
                    );
                    if (!team.facility.length)
                      throw Error(
                        "Add a facility manager under Properties → Team",
                      );
                    open("Assign repair", url + "/assign", [
                      "managerId:" +
                        team.facility
                          .map(
                            (a: Row) =>
                              a.manager.id + "~" + a.manager.displayName,
                          )
                          .join("|"),
                    ]);
                  } catch (e) {
                    setError((e as Error).message);
                  }
                }}
              >
                Assign
              </button>
            )}
            {(own || x.assigneeId === user.id) &&
              s === "ASSIGNED" &&
              status("IN_PROGRESS", "Start work")}
            {(own || x.assigneeId === user.id) &&
              s === "IN_PROGRESS" &&
              btn(
                "Resolve",
                url + "/status",
                ["cost?"],
                { status: "RESOLVED" },
                "PATCH",
              )}
            {s === "RESOLVED" &&
              (own || x.requesterId === user.id) &&
              status("CLOSED", "Close repair")}
          </>
        )}
      </footer>
    );
  }
  return (
    <div className="shell">
      <aside>
        {brand}
        <nav>
          {sections.map((t: string) => (
            <button
              key={t}
              className={current === t ? "active" : ""}
              onClick={() => go(t)}
            >
              {words(t)}
            </button>
          ))}
        </nav>
        <div>
          <p>
            {user.displayName}
            <br />
            {names[role]}
          </p>
          <button
            onClick={async () => {
              try {
                await api("auth/logout", "POST");
                location.reload();
              } catch {
                setError("Sign out failed. Try again.");
              }
            }}
          >
            Sign out
          </button>
        </div>
      </aside>
      <main>
        <header>
          <div>
            <small>{names[role].toUpperCase()}</small>
            <h2>
              {words(current)} {parent.name && "· " + parent.name}
            </h2>
          </div>
          {own && current === "properties" && (
            <button
              onClick={() =>
                open("Add property", "properties", fields.property)
              }
            >
              + Add property
            </button>
          )}
          {own && current === "units" && (
            <button onClick={() => open("Add unit", path, fields.unit)}>
              + Add unit
            </button>
          )}
          {own &&
            current === "assignments" &&
            [true, false].map((a) => (
              <button
                key={String(a)}
                onClick={() =>
                  open(
                    a ? "Add member" : "Remove member",
                    path,
                    ["email", "role:BROKER|FACILITY"],
                    { assigned: a },
                    "PUT",
                  )
                }
              >
                {a ? "Add" : "Remove"}
              </button>
            ))}
          <button className="ghost" onClick={() => data.refetch()}>
            Refresh
          </button>
        </header>
        {current === "search" && (
          <form
            className="filters"
            onSubmit={(e) => {
              e.preventDefault();
              const q = new URLSearchParams();
              new FormData(e.currentTarget).forEach((v, k) => {
                if (v) q.set(k, String(v));
              });
              setFilter("&" + q);
              setPage(1);
            }}
          >
            {["city", "max", "beds", "lat", "lon", "radius"].map((k, i) => (
              <label key={k}>
                {
                  [
                    "City",
                    "Max rent ₹",
                    "Min beds",
                    "Latitude",
                    "Longitude",
                    "Radius km",
                  ][i]
                }
                <input
                  name={k}
                  type={i ? "number" : "text"}
                  step="any"
                  defaultValue={new URLSearchParams(filter).get(k) || ""}
                />
              </label>
            ))}
            <button>Search</button>
            <button
              type="button"
              className="ghost"
              onClick={(e) => {
                const f = e.currentTarget.form!;
                navigator.geolocation?.getCurrentPosition(
                  (p) => {
                    f.lat.value = p.coords.latitude;
                    f.lon.value = p.coords.longitude;
                    f.radius.value = 10;
                    f.requestSubmit();
                  },
                  () => setError("Location unavailable. Enter coordinates."),
                );
              }}
            >
              Near me
            </button>
          </form>
        )}
        {msg && <p role="status">{msg}</p>}
        {error && !action && <p role="alert">{error}</p>}
        {data.isPending ? (
          <p>Loading…</p>
        ) : data.error ? (
          <p role="alert">
            {data.error.message} · Check API and analytics services.
          </p>
        ) : current === "analytics" ? (
          <>
            <div className="hero">
              <small>MONTHLY CONTRACT RENT</small>
              <h1>{money(result.monthly)}</h1>
              <p>
                {result.occupied} of {result.units} units occupied
              </p>
              <progress value={Number(result.occupancy)} max="100" />
            </div>
            <div className="cards">
              {Object.entries({
                occupancy: "Occupancy",
                arrears: "Overdue rent",
                maintenance: "Repair costs",
                grossYield: "Gross annual yield",
                indicativeValue: "Indicative value",
              }).map(([k, n]) => (
                <article key={k}>
                  <p>{n}</p>
                  <h3>
                    {result[k] === null
                      ? "Unavailable"
                      : ["occupancy", "grossYield"].includes(k)
                        ? result[k] + "%"
                        : money(result[k])}
                  </h3>
                </article>
              ))}
            </div>
            <p>
              Indicative value uses annual contract rent divided by 5%. Yield
              requires a valuation for every property.
            </p>
          </>
        ) : (
          <>
            {current === "search" && (
              <p>
                {result.total} homes · Average rent{" "}
                {result.meanRent ? money(result.meanRent) : "—"} ·{" "}
                {result.rentPerSqFt ? money(result.rentPerSqFt) : "—"} / sq ft
              </p>
            )}
            <div className="cards">
              {rows.map((x) => (
                <article key={x.id}>
                  {x.status && <small>{x.status.replaceAll("_", " ")}</small>}
                  <h3>
                    {x.title ||
                      x.name ||
                      x.displayName ||
                      x.listing?.title ||
                      x.unit?.property?.name ||
                      x.lease?.unit?.property?.name ||
                      x.code ||
                      x.reference || x.filename || x.kind ||
                      words(current) + " · " + x.id.slice(-6)}
                  </h3>
                  <p>
                    {[
                      x.team,
                      x.city,
                      x.unit?.code,
                      x.lease?.unit?.code,
                      x.unit?.property?.city,
                      x.prospect?.displayName,
                      x.applicant?.displayName,
                      x.tenant?.displayName,
                      x.assignee?.displayName,
                      x.unit?.bedrooms != null
                        ? x.unit.bedrooms + " BHK"
                        : null,
                      x.unit?.areaSqFt && x.unit.areaSqFt + " sq ft",
                      x.km != null ? x.km + " km" : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                  {x.message || x.description ? (
                    <p>{x.message || x.description}</p>
                  ) : null}
                  {[
                    "monthlyRent",
                    "askingRent",
                    "amount",
                    "cost",
                    "startsOn",
                    "endsOn",
                    "previousEnd",
                    "newEnd",
                    "dueOn",
                    "scheduledAt",
                    "leaseId",
                    "rentScheduleId", "rentId",
                  ].map(
                    (k) =>
                      x[k] != null && (
                        <div className="detail" key={k}>
                          {words(k)}{" "}
                          <b>
                            {[
                              "monthlyRent",
                              "askingRent",
                              "amount",
                              "cost",
                            ].includes(k)
                              ? money(x[k])
                              : k === "scheduledAt"
                                ? new Date(x[k]).toLocaleString()
                                : k.endsWith("Id")
                                  ? x[k].slice(-6)
                                  : x[k].slice(0, 10)}
                          </b>
                        </div>
                      ),
                  )}
                  {current==="signatures" && x.lease && <p>{x.lease.startsOn.slice(0,10)} to {x.lease.endsOn.slice(0,10)} · {money(x.lease.monthlyRent)}/month · Deposit {money(x.lease.deposit?.amount ?? 0)}</p>}
                  {current==="notifications" && <p>{x.readAt?"Read":"Unread"} · Delivery {x.delivery}</p>}
                  {x.deposit && (
                    <p>
                      Deposit {money(x.deposit.amount)} · {x.deposit.status}
                    </p>
                  )}
                  {actions(x)}
                </article>
              ))}
            </div>
            {!rows.length && <p>No records found.</p>}
            {current !== "assignments" && (
              <footer>
                <button disabled={page === 1} onClick={() => setPage(page - 1)}>
                  Previous
                </button>{" "}
                Page {page}{" "}
                <button
                  disabled={
                    current === "search"
                      ? page * 12 >= result.total
                      : rows.length < 20
                  }
                  onClick={() => setPage(page + 1)}
                >
                  Next
                </button>
              </footer>
            )}
          </>
        )}
        {selected && (
          <div className="overlay">
            <article>
              <h2>{selected.title}</h2>
              <p>
                {selected.unit.property.name} · {selected.unit.property.city}
              </p>
              <h3>{money(selected.monthlyRent)} / month</h3>
              <p>{selected.description}</p>
              <p>
                {selected.unit.bedrooms} bedrooms · {selected.unit.areaSqFt} sq
                ft
              </p>
              {selected.unit.property.latitude != null && (
                <a
                  target="_blank"
                  rel="noreferrer"
                  href={
                    "https://www.openstreetmap.org/?mlat=" +
                    selected.unit.property.latitude +
                    "&mlon=" +
                    selected.unit.property.longitude
                  }
                >
                  Open map ↗
                </a>
              )}
              <footer>
                <button onClick={() => setSelected(null)}>
                  Back to results
                </button>
              </footer>
            </article>
          </div>
        )}
        {action && (
          <div className="overlay">
            <form onSubmit={send}>
              <h2>{action.label}</h2>
              {!action.fields.length && (
                <p>
                  Confirm this action for record{" "}
                  {action.path.split("/")[1]?.slice(-6) ||
                    String(action.body.listingId).slice(-6)}
                  ?
                </p>
              )}
              {action.fields.map((f) => {
                const [key, opts] = f.split(":"),
                  k = key.replace("?", ""),
                  required = !key.includes("?");
                return (
                  <label key={f}>
                    {words(k)}
                    {!required && " (optional)"}
                    {k==="pdf" ? <input name="pdf" type="file" accept=".pdf,application/pdf" required/> : opts ? (
                      <select name={k} required={required}>
                        {!required && <option value="">Keep existing</option>}
                        {opts.split("|").map((o) => (
                          <option key={o} value={o.split("~")[0]}>
                            {o.split("~")[1] || o}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        name={k}
                        required={required}
                        step={numbers.includes(k) ? "any" : undefined}
                        type={
                          numbers.includes(k)
                            ? "number"
                            : ["startsOn", "endsOn", "newEnd"].includes(k)
                              ? "date"
                              : k === "scheduledAt"
                                ? "datetime-local"
                                : k === "email"
                                  ? "email"
                                  : "text"
                        }
                      />
                    )}
                  </label>
                );
              })}
              {error && <p role="alert">{error}</p>}
              <footer>
                <button disabled={busy}>Confirm</button>
                <button
                  className="ghost"
                  type="button"
                  onClick={() => {
                    setAction(null);
                    setError("");
                  }}
                >
                  Cancel
                </button>
              </footer>
            </form>
          </div>
        )}
      </main>
    </div>
  );
}
