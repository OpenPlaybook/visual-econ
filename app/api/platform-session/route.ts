import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

function decodeName(value: string | null): string {
  if (!value) return "";
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export function GET(request: NextRequest) {
  const headers = request.headers;
  const rawRole = headers.get("x-rdfz-user-role");
  const allowedRoles = ["anonymous", "guest", "student", "teacher", "author"];
  const role = rawRole === null ? "local" : allowedRoles.includes(rawRole) ? rawRole : "anonymous";
  const id = headers.get("x-rdfz-user-id");
  const authenticated = Boolean(id) && ["guest", "student", "teacher", "author"].includes(role);
  const rawMode = headers.get("x-rdfz-mode");
  const mode = rawMode && ["standalone", "class", "shared"].includes(rawMode) ? rawMode : null;
  const kind = role === "guest" || headers.get("x-rdfz-user-kind") === "guest" ? "guest" : "student";

  return NextResponse.json(
    {
      role,
      mode,
      authenticated,
      user: authenticated
        ? {
            name: decodeName(headers.get("x-rdfz-user-name")) || (role === "teacher" || role === "author" ? "教师" : "学生"),
            kind,
          }
        : null,
    },
    { headers: { "Cache-Control": "private, no-store, max-age=0", Vary: "x-rdfz-user-role, x-rdfz-user-id, x-rdfz-user-name, x-rdfz-user-kind, x-rdfz-mode" } },
  );
}
