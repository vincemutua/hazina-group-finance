import "server-only";

// The download response for a report: PDF or Excel, chosen with ?format=pdf|xlsx.

const TYPES = {
  pdf: "application/pdf",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
} as const;

export type Format = keyof typeof TYPES;

export function formatOf(request: Request): Format | null {
  const f = new URL(request.url).searchParams.get("format") ?? "pdf";
  return f in TYPES ? (f as Format) : null;
}

/** "Team Building 2026" -> "team-building-2026" */
export const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export function download(bytes: Uint8Array, format: Format, name: string) {
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": TYPES[format],
      "Content-Disposition": `attachment; filename="${name}.${format}"`,
      // Group finances: never cached by a browser or CDN.
      "Cache-Control": "private, no-store",
    },
  });
}

export const badRequest = (message: string) => new Response(message, { status: 400 });
export const notFound = () => new Response("Report not found.", { status: 404 });
