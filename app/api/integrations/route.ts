import { NextResponse } from "next/server";
import { integrationRegistry } from "@/lib/integrations";

export async function GET() {
  return NextResponse.json({ integrations: integrationRegistry });
}
