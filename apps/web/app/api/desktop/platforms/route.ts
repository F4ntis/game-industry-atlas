import {getDatabasePool,isDatabaseConfigured} from "@gia/database";
import {desktopOptions,withDesktopCors} from "@/lib/desktop-cors";

export const runtime="nodejs";
export const dynamic="force-dynamic";

export function OPTIONS(request:Request) {
  return desktopOptions(request);
}

export async function GET(request:Request) {
  if (!isDatabaseConfigured()) {
    return withDesktopCors(request,Response.json(
      {error:"database_not_configured",message:"The GIA catalogue database is not configured."},
      {status:503,headers:{"Cache-Control":"no-store"}}
    ));
  }
  try {
    const result=await getDatabasePool().query<{
      platform_key:string;
      display_name:string;
      platform_family:string;
      manufacturer:string|null;
    }>(
      "SELECT platform_key,display_name,platform_family,manufacturer "+
      "FROM gia.platforms WHERE active=true "+
      "ORDER BY CASE platform_family WHEN 'pc' THEN 0 WHEN 'console' THEN 1 WHEN 'handheld' THEN 2 WHEN 'mobile' THEN 3 ELSE 4 END,lower(display_name)"
    );
    return withDesktopCors(request,Response.json({
      data:result.rows.map(row=>({
        platformKey:row.platform_key,
        displayName:row.display_name,
        platformFamily:row.platform_family,
        manufacturer:row.manufacturer
      }))
    },{status:200,headers:{"Cache-Control":"public, max-age=3600, stale-while-revalidate=86400"}}));
  } catch {
    return withDesktopCors(request,Response.json(
      {error:"platforms_unavailable",message:"The platform directory is temporarily unavailable."},
      {status:503,headers:{"Cache-Control":"no-store"}}
    ));
  }
}
