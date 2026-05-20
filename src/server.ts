const publicRoot = new URL("../public/", import.meta.url);
const assetsOutdir = new URL("../public/assets/", import.meta.url);
const clientEntry = new URL("./client/main.ts", import.meta.url);
const preferredPort = Number(Bun.env.PORT ?? 3000);

await buildClient();

const server = startServer(preferredPort);

console.log(`Git Worktree tutorial running at http://localhost:${server.port}`);

function startServer(startPort: number): ReturnType<typeof Bun.serve> {
  for (let offset = 0; offset < 50; offset += 1) {
    const port = startPort + offset;
    try {
      return Bun.serve({
        port,
        fetch: handleRequest
      });
    } catch (error) {
      if (isAddressInUse(error)) {
        continue;
      }

      throw error;
    }
  }

  return Bun.serve({
    port: 0,
    fetch: handleRequest
  });
}

async function handleRequest(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const pathname = url.pathname === "/" ? "/index.html" : decodeURIComponent(url.pathname);

    if (pathname.includes("..")) {
      return new Response("Forbidden", { status: 403 });
    }

    const file = Bun.file(new URL(`.${pathname}`, publicRoot));
    if (await file.exists()) {
      return new Response(file, {
        headers: {
          "content-type": contentType(pathname)
        }
      });
    }

    const index = Bun.file(new URL("./index.html", publicRoot));
    return new Response(index, {
      headers: {
        "content-type": "text/html; charset=utf-8"
      }
    });
}

async function buildClient(): Promise<void> {
  const result = await Bun.build({
    entrypoints: [clientEntry.pathname],
    outdir: assetsOutdir.pathname,
    target: "browser",
    sourcemap: "external"
  });

  if (!result.success) {
    for (const log of result.logs) {
      console.error(log);
    }
    throw new Error("Client build failed");
  }
}

function contentType(pathname: string): string {
  if (pathname.endsWith(".html")) {
    return "text/html; charset=utf-8";
  }
  if (pathname.endsWith(".css")) {
    return "text/css; charset=utf-8";
  }
  if (pathname.endsWith(".js")) {
    return "text/javascript; charset=utf-8";
  }
  if (pathname.endsWith(".map")) {
    return "application/json; charset=utf-8";
  }
  if (pathname.endsWith(".svg")) {
    return "image/svg+xml";
  }
  return "application/octet-stream";
}

function isAddressInUse(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: string }).code === "EADDRINUSE"
  );
}
