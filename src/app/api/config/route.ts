import { NextResponse } from "next/server";
import { barikoiConfig } from "@/lib/server/config";

export const dynamic = "force-dynamic";

/** Public, non-secret settings for the app (never the API key). */
export async function GET() {
  const { config, linked, usedToday } = await barikoiConfig();
  return NextResponse.json(
    {
      localFirst: config.localFirst,
      barikoi: config.provider === "barikoi" && !!config.apiKey,
      /** The server can read the dashboard's settings (service account set up). */
      linked,
      budgetLeft: Math.max(0, config.dailyLimit - usedToday),
    },
    { headers: { "cache-control": "public, s-maxage=60, stale-while-revalidate=300" } },
  );
}
