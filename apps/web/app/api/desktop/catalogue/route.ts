import {isDatabaseConfigured} from "@gia/database";
import {listGames,listOrganizations,type GameDevelopmentStatus} from "@gia/database/directory";
import {desktopOptions,withDesktopCors} from "@/lib/desktop-cors";

export const runtime="nodejs";
export const dynamic="force-dynamic";
const gameStatuses=new Set<GameDevelopmentStatus>(["rumoured","announced","in_development","early_access","released","cancelled","unknown"]);
export function OPTIONS(request:Request) { return desktopOptions(request); }
function respond(request:Request,body:unknown,status=200) {
  return withDesktopCors(request,Response.json(body,{status,headers:{"Cache-Control":"no-store"}}));
}
export async function GET(request:Request) {
  const url=new URL(request.url);
  const kind=url.searchParams.get("kind")||"games";
  if (!["games","developers","publishers"].includes(kind)) {
    return respond(request,{error:"invalid_query",message:"kind must be games, developers or publishers"},400);
  }
  const query=url.searchParams.get("q")?.trim()||undefined;
  if (query && query.length>100) return respond(request,{error:"invalid_query",message:"q must be 100 characters or fewer"},400);
  const page=Number(url.searchParams.get("page")||"1");
  const pageSize=Number(url.searchParams.get("pageSize")||"25");
  if (!Number.isSafeInteger(page)||page<1||page>10000||!Number.isSafeInteger(pageSize)||pageSize<1||pageSize>50) {
    return respond(request,{error:"invalid_query",message:"page must be 1–10000 and pageSize must be 1–50"},400);
  }
  const status=url.searchParams.get("status")||undefined;
  if (status && (kind!=="games" || !gameStatuses.has(status as GameDevelopmentStatus))) {
    return respond(request,{error:"invalid_query",message:"status is supported only for games and must be a valid development status"},400);
  }
  const country=url.searchParams.get("country")?.trim().toUpperCase()||undefined;
  if (country && !/^[A-Z]{2}$/.test(country)) {
    return respond(request,{error:"invalid_query",message:"country must be an ISO 3166-1 alpha-2 code"},400);
  }
  const platform=url.searchParams.get("platform")?.trim()||undefined;
  if (platform && (kind!=="games" || !/^[a-z0-9][a-z0-9._-]{1,79}$/.test(platform))) {
    return respond(request,{error:"invalid_query",message:"platform must be a valid game platform key"},400);
  }
  if (!isDatabaseConfigured()) return respond(request,{error:"database_not_configured",message:"The GIA catalogue database is not configured."},503);
  try {
    const result=kind==="games"
      ? await listGames({query,page,pageSize,status:status as GameDevelopmentStatus|undefined,countryCode:country,platformKey:platform})
      : await listOrganizations({role:kind==="developers"?"developer":"publisher",query,page,pageSize,countryCode:country});
    return respond(request,{
      data:result.items,
      pagination:{page:result.page,pageSize:result.pageSize,total:result.total,totalPages:result.totalPages},
      filters:{kind,q:query??null,status:status??null,country:country??null,platform:platform??null}
    });
  } catch {
    return respond(request,{error:"catalogue_unavailable",message:"The GIA catalogue is temporarily unavailable."},503);
  }
}
