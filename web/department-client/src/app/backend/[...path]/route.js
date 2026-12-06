// Clean, reliable server-side proxy route forwarding client requests to the Node backend on port 5000.
// Avoids forwarding hop-by-hop headers (like transfer-encoding or content-length) that break Node's undici fetch.

import { auth } from "@/lib/auth";

const BACKEND_BASE = process.env.SERVER_INTERNAL_URL || "http://127.0.0.1:5000";
const INTERNAL_PROXY_SECRET =
  process.env.INTERNAL_PROXY_SECRET ||
  process.env.FACE_SERVICE_SECRET ||
  process.env.BETTER_AUTH_SECRET ||
  "";

async function proxyRequest(req, pathSegments) {
  const segments = Array.isArray(pathSegments) ? pathSegments : [];
  const targetPath = segments.join("/");

  // Prevent path traversal and limit proxy surface strictly to Express /api and /uploads
  const hasUnsafeSegment = segments.some((s) => !s || s === "." || s === ".." || s.includes("\\") || s.includes("\0"));
  const isAllowedRoot = targetPath.startsWith("api/") || targetPath === "api" || targetPath.startsWith("uploads/");
  if (hasUnsafeSegment || !isAllowedRoot) {
    return new Response(
      JSON.stringify({ success: false, error: "Invalid backend path.", code: "INVALID_PATH" }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }

  const search = req.nextUrl?.search || "";
  const targetUrl = `${BACKEND_BASE}/${targetPath}${search}`;

  // Protect sensitive static upload directories via verified Better Auth session
  const requiresSessionForUpload =
    targetPath.startsWith("uploads/assignments/") ||
    targetPath.startsWith("uploads/course-messages/");

  let hasVerifiedSession = false;
  if (requiresSessionForUpload) {
    try {
      const session = await auth.api.getSession({ headers: req.headers });
      hasVerifiedSession = Boolean(session?.user?.email && session?.user?.status !== "rejected");
    } catch {
      hasVerifiedSession = false;
    }
    if (!hasVerifiedSession && !req.headers.get("authorization")) {
      return new Response(
        JSON.stringify({ success: false, error: "Authentication required to access this file.", code: "UNAUTHORIZED" }),
        { status: 401, headers: { "Content-Type": "application/json" } }
      );
    }
  }

  // Forward only safe application headers (never forward untrusted client x-internal-* headers)
  const forwardHeaders = {};
  const authorization = req.headers.get("authorization");
  if (authorization) forwardHeaders["authorization"] = authorization;
  const contentType = req.headers.get("content-type");
  if (contentType) forwardHeaders["content-type"] = contentType;
  const accept = req.headers.get("accept");
  if (accept) forwardHeaders["accept"] = accept;
  if (hasVerifiedSession && INTERNAL_PROXY_SECRET) {
    forwardHeaders["x-internal-proxy-secret"] = INTERNAL_PROXY_SECRET;
  }

  const range = req.headers.get("range");
  if (range) forwardHeaders["range"] = range;

  const method = req.method;
  let body = undefined;
  if (method !== "GET" && method !== "HEAD") {
    try {
      const buffer = await req.arrayBuffer();
      if (buffer && buffer.byteLength > 0) {
        body = Buffer.from(buffer);
      }
    } catch (e) {
      console.warn("[/backend proxy] Could not read body:", e);
    }
  }

  try {
    const res = await fetch(targetUrl, {
      method,
      headers: forwardHeaders,
      body,
      cache: "no-store",
    });

    const responseHeaders = new Headers();
    const resContentType = res.headers.get("content-type");
    if (resContentType) {
      responseHeaders.set("content-type", resContentType);
    }
    const cacheControl = res.headers.get("cache-control");
    if (cacheControl) {
      responseHeaders.set("cache-control", cacheControl);
    }
    const acceptRanges = res.headers.get("accept-ranges");
    if (acceptRanges) {
      responseHeaders.set("accept-ranges", acceptRanges);
    }
    const contentRange = res.headers.get("content-range");
    if (contentRange) {
      responseHeaders.set("content-range", contentRange);
    }
    const contentLength = res.headers.get("content-length");
    if (contentLength) {
      responseHeaders.set("content-length", contentLength);
    }
    const contentDisposition = res.headers.get("content-disposition");
    if (contentDisposition) {
      responseHeaders.set("content-disposition", contentDisposition);
    }
    const nosniff = res.headers.get("x-content-type-options");
    if (nosniff) {
      responseHeaders.set("x-content-type-options", nosniff);
    }

    return new Response(res.body, {
      status: res.status,
      statusText: res.statusText,
      headers: responseHeaders,
    });
  } catch (err) {
    console.error(`[/backend proxy] Error forwarding to ${targetUrl}:`, err.message, err.cause?.message || "");
    return new Response(
      JSON.stringify({
        success: false,
        error: "Backend service is temporarily unavailable.",
        code: "BACKEND_UNREACHABLE",
      }),
      {
        status: 502,
        headers: { "Content-Type": "application/json" },
      }
    );
  }
}

export async function GET(req, { params }) {
  const resolved = await params;
  return proxyRequest(req, resolved.path);
}

export async function POST(req, { params }) {
  const resolved = await params;
  return proxyRequest(req, resolved.path);
}

export async function PUT(req, { params }) {
  const resolved = await params;
  return proxyRequest(req, resolved.path);
}

export async function PATCH(req, { params }) {
  const resolved = await params;
  return proxyRequest(req, resolved.path);
}

export async function DELETE(req, { params }) {
  const resolved = await params;
  return proxyRequest(req, resolved.path);
}

export const maxDuration = 60;

export async function OPTIONS() {
  const allowedOrigin =
    process.env.BETTER_AUTH_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : "http://localhost:3000");
  return new Response(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": allowedOrigin,
      "Access-Control-Allow-Methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type,Authorization",
    },
  });
}
