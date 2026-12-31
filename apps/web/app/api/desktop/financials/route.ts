import {isDatabaseConfigured} from "@gia/database";
import {listFinancialObservations,listMarketSecurities} from "@gia/database/operations";
import {desktopOptions,withDesktopCors} from "@/lib/desktop-cors";

export const runtime="nodejs";
export const dynamic="force-dynamic";

const DATASETS=["observations","securities"] as const;
const MEASUREMENT_KINDS=["actual","estimate","forecast","range","not_disclosed"] as const;
const LISTING_STATUSES=["active","suspended","delisted","unknown"] as const;

function invalid(request:Request,message:string) {
  return withDesktopCors(request,Response.json(
    {error:"invalid_financial_query",message},
    {status:400,headers:{"Cache-Control":"no-store"}}
  ));
}

function pageNumber(value:string|null,fallback:number,maximum:number) {
  if(value===null||value==="") return fallback;
  const parsed=Number(value);
  return Number.isSafeInteger(parsed)&&parsed>=1&&parsed<=maximum?parsed:null;
}

export function OPTIONS(request:Request) {
  return desktopOptions(request);
}

export async function GET(request:Request) {
  const params=new URL(request.url).searchParams;
  const dataset=params.get("dataset")??"observations";
  if(!DATASETS.includes(dataset as (typeof DATASETS)[number])) {
    return invalid(request,"dataset must be observations or securities.");
  }

  const query=(params.get("q")??"").trim();
  if(query.length>100) return invalid(request,"Search queries are limited to 100 characters.");
  const page=pageNumber(params.get("page"),1,10_000);
  const pageSize=pageNumber(params.get("pageSize"),25,50);
  if(page===null||pageSize===null) {
    return invalid(request,"page must be between 1 and 10000 and pageSize between 1 and 50.");
  }

  let listingStatus:string|undefined;
  let measurementKind:string|undefined;
  if(dataset==="securities") {
    listingStatus=params.get("listingStatus")?.trim()||undefined;
    if(listingStatus&&!LISTING_STATUSES.includes(listingStatus as (typeof LISTING_STATUSES)[number])) {
      return invalid(request,"Unsupported listing status.");
    }
  } else {
    measurementKind=params.get("measurementKind")?.trim()||undefined;
    if(measurementKind&&!MEASUREMENT_KINDS.includes(measurementKind as (typeof MEASUREMENT_KINDS)[number])) {
      return invalid(request,"Unsupported financial measurement kind.");
    }
  }

  if(!isDatabaseConfigured()) {
    return withDesktopCors(request,Response.json(
      {error:"database_not_configured",message:"The GIA financial research database is not configured."},
      {status:503,headers:{"Cache-Control":"no-store"}}
    ));
  }

  try {
    const result=dataset==="securities"
      ? await listMarketSecurities({query,listingStatus,page,pageSize})
      : await listFinancialObservations({query,measurementKind,page,pageSize});
    return withDesktopCors(request,Response.json({
      dataset,
      data:result.items,
      pagination:{
        page:result.page,
        pageSize:result.pageSize,
        total:result.total,
        totalPages:result.totalPages
      }
    },{status:200,headers:{"Cache-Control":"no-store"}}));
  } catch {
    return withDesktopCors(request,Response.json(
      {error:"financial_data_unavailable",message:"The source-backed financial directory is temporarily unavailable."},
      {status:503,headers:{"Cache-Control":"no-store"}}
    ));
  }
}
