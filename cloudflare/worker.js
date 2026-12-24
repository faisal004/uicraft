// Cloudflare's static hosting ignores Range requests, which Safari needs to play video
// and every browser needs to seek. Only .mp4 files reach this (run_worker_first in
// wrangler.jsonc); everything else is served as a plain file.
const worker = {
  async fetch(request, env) {
    const response = await env.ASSETS.fetch(request);
    if (response.status !== 200) return response;

    const headers = new Headers(response.headers);
    headers.set("Accept-Ranges", "bytes");

    const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get("Range") ?? "");
    if (request.method !== "GET" || !range || (!range[1] && !range[2])) {
      return new Response(response.body, { status: 200, headers });
    }

    const bytes = await response.arrayBuffer();
    const size = bytes.byteLength;
    // "bytes=-500" means the last 500 bytes.
    const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
    const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;

    if (start > end) {
      return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
    }

    headers.set("Content-Range", `bytes ${start}-${end}/${size}`);
    headers.set("Content-Length", String(end - start + 1));
    return new Response(bytes.slice(start, end + 1), { status: 206, headers });
  },
};

export default worker;
