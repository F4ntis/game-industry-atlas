import {createHmac} from "node:crypto";
import {readBoundedJson,BoundedJsonError} from "@/lib/bounded-json";
import {trustedClientAddress} from "@/lib/trusted-client-address";
import {isDatabaseConfigured} from "@gia/database";
import {listVerifiedSteamAppIds} from "@gia/database/store-prices";
import {reserveGgDealsUsage} from "@gia/database/api-usage";
import {desktopOptions,withDesktopCors} from "@/lib/desktop-cors";

export const runtime="nodejs";
export const dynamic="force-dynamic";
const regions=new Set(["au","be","br","ca","ch","de","dk","es","eu","fi","fr","gb","ie","it","nl","no","pl","se","us"]);
const uuidPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
type ProviderGame={title?:string;url?:string;prices?:{currentRetail?:string|null;historicalRetail?:string|null;currency?:string}};
type ProviderResponse={success?:boolean;data?:Record<string,ProviderGame|null>};
const MAX_GG_DEALS_RESPONSE_BYTES = 1024 * 1024;

function respond(request:Request,body:unknown,status=200,extraHeaders:Record<string,string>={}) {
  return withDesktopCors(request,Response.json(body,{
    status,
    headers:{"Cache-Control":"private, max-age=60, stale-while-revalidate=300",...extraHeaders}
  }));
}

function hashClientAddress(request:Request,secret:string) {
  // Only trust an IP header when the deployment explicitly configures the
  // trusted edge header and prevents direct unproxied access to this endpoint.
  // Without that guarantee, every caller shares the global "unknown" bucket.
  const address=trustedClientAddress(
    request,
    process.env.GIA_TRUSTED_CLIENT_IP_HEADER,
  );
  return createHmac("sha256",secret).update(address).digest("hex");
}
function validGgDealsGameUrl(value:unknown):string|null {
  if (typeof value!=="string") return null;
  try {
    const url=new URL(value);
    if (url.protocol!=="https:"||!["gg.deals","www.gg.deals"].includes(url.hostname)) return null;
    return url.toString();
  } catch { return null; }
}
export function OPTIONS(request:Request) { return desktopOptions(request); }

export async function GET(request:Request) {
  const url=new URL(request.url);
  const rawIds=url.searchParams.get("gameIds")||"";
  const gameIds=[...new Set(rawIds.split(",").map(id=>id.trim().toLowerCase()).filter(Boolean))];
  if (!gameIds.length||gameIds.length>10||gameIds.some(id=>!uuidPattern.test(id))) {
    return respond(request,{error:"invalid_query",message:"Provide 1–10 valid GIA game UUIDs using gameIds."},400);
  }
  const region=(url.searchParams.get("region")||"pl").toLowerCase();
  if (!regions.has(region)) return respond(request,{error:"invalid_query",message:"The requested GG.deals region is not supported."},400);
  if (!isDatabaseConfigured()) return respond(request,{error:"database_not_configured",message:"The GIA database is not configured."},503);
  const apiKey=process.env.GG_DEALS_API_KEY;
  if (!apiKey) return respond(request,{error:"gg_deals_not_configured",message:"The GG.deals provider is not configured on the GIA backend."},503);

  try {
    const identifiers=await listVerifiedSteamAppIds(gameIds);
    if (!identifiers.length) {
      return respond(request,{data:[],unmatchedGameIds:gameIds,region,attribution:{provider:"GG.deals",url:"https://gg.deals/"}});
    }

    const usageSecret=process.env.API_RATE_LIMIT_SALT||apiKey;
    const reservation=await reserveGgDealsUsage(
      identifiers.length,
      hashClientAddress(request,usageSecret)
    );
    if (!reservation.allowed) {
      return respond(
        request,
        {error:"gg_deals_rate_limited",message:"The GIA price lookup limit has been reached. Try again after the indicated interval."},
        429,
        {"Cache-Control":"no-store","Retry-After":String(reservation.retryAfterSeconds)}
      );
    }

    const providerUrl=new URL("https://api.gg.deals/v1/prices/by-steam-app-id/");
    providerUrl.searchParams.set("key",apiKey);
    providerUrl.searchParams.set("ids",identifiers.map(item=>item.steamAppId).join(","));
    providerUrl.searchParams.set("region",region);
    const upstream=await fetch(providerUrl.toString(),{
      headers:{Accept:"application/json"},next:{revalidate:3600},signal:AbortSignal.timeout(12000)
    });
    if (upstream.status===429) return respond(request,{error:"gg_deals_rate_limited",message:"GG.deals API rate limit reached. Try again after the provider limit resets."},429);
    if (!upstream.ok) return respond(request,{error:"gg_deals_unavailable",message:"GG.deals could not return price data right now."},502);
    const payload=await readBoundedJson(upstream,MAX_GG_DEALS_RESPONSE_BYTES,"GG.deals") as ProviderResponse;
    if (payload.success!==true||!payload.data) return respond(request,{error:"gg_deals_invalid_response",message:"GG.deals returned an unexpected response."},502);
    const data=identifiers.flatMap(identifier=>{
      const providerGame=payload.data?.[identifier.steamAppId];
      if (!providerGame) return [];
      const currency=/^[A-Z]{3}$/.test(providerGame.prices?.currency||"")?providerGame.prices!.currency!:"PLN";
      const numericPrice=(value:string|null|undefined)=>
        value!==null&&value!==undefined&&/^\d{1,8}(?:\.\d{1,4})?$/.test(value)?value:null;
      return [{
        gameId:identifier.gameId,steamAppId:identifier.steamAppId,
        title:typeof providerGame.title==="string"?providerGame.title.slice(0,200):"",
        ggDealsUrl:validGgDealsGameUrl(providerGame.url),
        currentRetailPrice:numericPrice(providerGame.prices?.currentRetail),
        historicalRetailPrice:numericPrice(providerGame.prices?.historicalRetail),
        currency
      }];
    });
    return respond(request,{data,region,attribution:{provider:"GG.deals",url:"https://gg.deals/"},priceScope:"lowest_official_retail_only"});
  } catch (error) {
    if (error instanceof BoundedJsonError && error.code === "response_too_large") {
      return respond(request,{error:"gg_deals_response_too_large",message:"GG.deals returned an oversized response."},502);
    }
    if (error instanceof BoundedJsonError) {
      return respond(request,{error:"gg_deals_invalid_response",message:"GG.deals returned invalid JSON."},502);
    }
    if (error instanceof Error&&error.name==="TimeoutError") return respond(request,{error:"gg_deals_timeout",message:"GG.deals did not respond within the allowed time."},504);
    return respond(request,{error:"price_lookup_unavailable",message:"Price information is temporarily unavailable."},503);
  }
}
