import {getDatabaseHealth,isDatabaseConfigured} from "@gia/database";
import {normalizeSecUserAgent} from "@/lib/sec-edgar";
import {desktopOptions,withDesktopCors} from "@/lib/desktop-cors";

export const runtime="nodejs";
export const dynamic="force-dynamic";
export function OPTIONS(request:Request) { return desktopOptions(request); }

export async function GET(request:Request) {
  let secEdgarConfigured=false;
  try { normalizeSecUserAgent(process.env.SEC_EDGAR_USER_AGENT); secEdgarConfigured=true; } catch {}
  const providers={ggDeals:{configured:Boolean(process.env.GG_DEALS_API_KEY)},secEdgar:{configured:secEdgarConfigured}};
  if (!isDatabaseConfigured()) {
    return withDesktopCors(request,Response.json({
      status:"ok",application:"game-industry-atlas",
      database:{status:"not_configured"},providers
    },{status:200,headers:{"Cache-Control":"no-store"}}));
  }
  try {
    const database=await getDatabaseHealth();
    return withDesktopCors(request,Response.json({
      status:"ok",application:"game-industry-atlas",
      database:{status:"connected",postgresVersion:database.postgresVersion,postgisVersion:database.postgisVersion},
      providers
    },{status:200,headers:{"Cache-Control":"no-store"}}));
  } catch {
    return withDesktopCors(request,Response.json({
      status:"degraded",application:"game-industry-atlas",
      database:{status:"unavailable"},providers
    },{status:503,headers:{"Cache-Control":"no-store"}}));
  }
}
