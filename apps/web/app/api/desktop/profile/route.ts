import {isDatabaseConfigured} from "@gia/database";
import {getGameProfile,getOrganizationProfile} from "@gia/database/profiles";
import {desktopOptions,withDesktopCors} from "@/lib/desktop-cors";

export const runtime="nodejs";
export const dynamic="force-dynamic";

export function OPTIONS(request:Request) {
  return desktopOptions(request);
}

function respond(request:Request,body:unknown,status=200) {
  return withDesktopCors(request,Response.json(body,{
    status,
    headers:{"Cache-Control":status===200?"private, max-age=60, stale-while-revalidate=300":"no-store"}
  }));
}

export async function GET(request:Request) {
  const url=new URL(request.url);
  const kind=url.searchParams.get("kind")||"";
  const identifier=url.searchParams.get("id")?.trim()||"";
  if (!["games","developers","publishers","organizations"].includes(kind)) {
    return respond(request,{error:"invalid_query",message:"kind must be games, developers, publishers or organizations"},400);
  }
  if (!identifier || identifier.length>200 || /[\u0000-\u001f]/.test(identifier)) {
    return respond(request,{error:"invalid_query",message:"id must contain a valid game or organisation slug/UUID"},400);
  }
  if (!isDatabaseConfigured()) {
    return respond(request,{error:"database_not_configured",message:"The GIA catalogue database is not configured."},503);
  }
  try {
    const requiredRole=kind==="developers"?"developer":kind==="publishers"?"publisher":undefined;
    const data=kind==="games"
      ? await getGameProfile(identifier)
      : await getOrganizationProfile(identifier,requiredRole);
    if (!data) return respond(request,{error:"profile_not_found",message:"No public profile is available for this record."},404);
    return respond(request,{data,kind});
  } catch {
    return respond(request,{error:"profile_unavailable",message:"The public profile is temporarily unavailable."},503);
  }
}
