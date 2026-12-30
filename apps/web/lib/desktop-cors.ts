const DEFAULT_DESKTOP_ORIGINS = new Set([
  "http://tauri.localhost","https://tauri.localhost","tauri://localhost",
  "http://localhost:1420","http://127.0.0.1:1420"
]);

function allowedOrigins() {
  const configured=(process.env.DESKTOP_ALLOWED_ORIGINS||"").split(",").map(origin=>origin.trim()).filter(Boolean);
  return new Set([...DEFAULT_DESKTOP_ORIGINS,...configured]);
}
function corsHeaders(origin:string) {
  return new Headers({
    "Access-Control-Allow-Origin":origin,
    "Access-Control-Allow-Methods":"GET, OPTIONS",
    "Access-Control-Allow-Headers":"Content-Type",
    "Access-Control-Max-Age":"600",
    "Vary":"Origin"
  });
}
export function withDesktopCors(request:Request,response:Response) {
  const origin=request.headers.get("origin");
  if (!origin || !allowedOrigins().has(origin)) return response;
  const headers=new Headers(response.headers);
  corsHeaders(origin).forEach((value,key)=>headers.set(key,value));
  const vary=response.headers.get("Vary");
  if (vary && vary.toLowerCase()!=="origin") headers.set("Vary",vary+", Origin");
  return new Response(response.body,{status:response.status,statusText:response.statusText,headers});
}
export function desktopOptions(request:Request) {
  const origin=request.headers.get("origin");
  if (!origin) return new Response(null,{status:204});
  if (!allowedOrigins().has(origin)) return new Response(null,{status:403});
  return new Response(null,{status:204,headers:corsHeaders(origin)});
}
