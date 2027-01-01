import { createServer } from "node:http";
import { readFile, realpath, stat } from "node:fs/promises";
import {
  extname,
  isAbsolute,
  relative,
  resolve,
  sep,
} from "node:path";

const PORT = Number(process.env.GIA_E2E_PORT || 4173);
const HOST = "127.0.0.1";
const PROJECT_ROOT = await realpath(resolve(process.cwd(), "../.."));
const SITE_ROOT = await realpath(resolve(PROJECT_ROOT, "site"));

// GitHub Pages creates this asset immediately before packaging the site.
// The E2E server serves that same source file at the generated public URL.
const GENERATED_PUBLIC_FILES = new Map([
  ["/assets/logo.webp", resolve(PROJECT_ROOT, "docs/product/assets/game-industry-atlas-logo.webp")],
]);

const CONTENT_TYPES = new Map([
  [".css", "text/css; charset=utf-8"],
  [".html", "text/html; charset=utf-8"],
  [".ico", "image/x-icon"],
  [".js", "text/javascript; charset=utf-8"],
  [".json", "application/json; charset=utf-8"],
  [".map", "application/json; charset=utf-8"],
  [".svg", "image/svg+xml"],
  [".webmanifest", "application/manifest+json; charset=utf-8"],
  [".webp", "image/webp"],
  [".xml", "application/xml; charset=utf-8"],
  [".txt", "text/plain; charset=utf-8"],
]);

function isWithinRoot(root, candidate) {
  const relativePath = relative(root, candidate);
  return relativePath === "" ||
    (relativePath !== ".." &&
      !relativePath.startsWith(`..${sep}`) &&
      !isAbsolute(relativePath));
}

function send(response, status, body, contentType = "text/plain; charset=utf-8") {
  const payload = Buffer.from(body);
  response.writeHead(status, {
    "Cache-Control": "no-store",
    "Content-Length": String(payload.byteLength),
    "Content-Type": contentType,
    "X-Content-Type-Options": "nosniff",
  });
  response.end(payload);
}

const server = createServer(async (request, response) => {
  if (request.method !== "GET" && request.method !== "HEAD") {
    response.setHeader("Allow", "GET, HEAD");
    send(response, 405, "Method not allowed");
    return;
  }

  let pathname;
  try {
    pathname = decodeURIComponent(new URL(request.url || "/", `http://${HOST}`).pathname);
  } catch {
    send(response, 400, "Invalid URL path");
    return;
  }

  if (pathname.includes("\0")) {
    send(response, 400, "Invalid URL path");
    return;
  }

  const generatedFile = GENERATED_PUBLIC_FILES.get(pathname);
  const allowedRoot = generatedFile ? PROJECT_ROOT : SITE_ROOT;
  let candidate = generatedFile || resolve(SITE_ROOT, `.${pathname}`);
  if (!isWithinRoot(allowedRoot, candidate)) {
    send(response, 403, "Forbidden");
    return;
  }

  try {
    let details = await stat(candidate);
    if (details.isDirectory()) {
      candidate = resolve(candidate, "index.html");
      if (!isWithinRoot(allowedRoot, candidate)) {
        send(response, 403, "Forbidden");
        return;
      }
      details = await stat(candidate);
    }

    if (!details.isFile()) {
      send(response, 404, "Not found");
      return;
    }

    const actualPath = await realpath(candidate);
    if (!isWithinRoot(allowedRoot, actualPath)) {
      send(response, 403, "Forbidden");
      return;
    }

    const body = await readFile(actualPath);
    response.writeHead(200, {
      "Cache-Control": "no-store",
      "Content-Length": String(body.byteLength),
      "Content-Type": CONTENT_TYPES.get(extname(actualPath).toLowerCase()) ||
        "application/octet-stream",
      "X-Content-Type-Options": "nosniff",
    });
    response.end(request.method === "HEAD" ? undefined : body);
  } catch (error) {
    if (error?.code === "ENOENT" || error?.code === "ENOTDIR") {
      send(response, 404, "Not found");
      return;
    }
    send(response, 500, "Static test server error");
  }
});

server.listen(PORT, HOST, () => {
  process.stdout.write(`GIA static browser-test server listening on http://${HOST}:${PORT}/\n`);
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.once(signal, () => {
    server.close(() => process.exit(0));
  });
}
