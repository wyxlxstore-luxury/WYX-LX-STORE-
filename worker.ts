import {
  handleAdminApi,
  handlePublicApi,
  type ServerEnv,
} from './src/server/adminRouter';

interface AssetsFetcher {
  fetch(request: Request | string): Promise<Response>;
}

interface Env extends ServerEnv {
  ASSETS: AssetsFetcher;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    // Handle backend admin authentication & database proxy routes
    if (url.pathname.startsWith('/api/admin/')) {
      return handleAdminApi(request, env);
    }

    // Handle public backend API routes (health + active catalog sync)
    if (url.pathname.startsWith('/api/')) {
      return handlePublicApi(request, env);
    }

    // Normalize /admin or /admin/ to /admin.html
    if (url.pathname === '/admin' || url.pathname === '/admin/') {
      url.pathname = '/admin.html';
      return Response.redirect(url.toString(), 302);
    }

    const response = await env.ASSETS.fetch(request);

    // Apply hardening headers on the admin portal entry HTML
    if (url.pathname === '/admin.html') {
      const headers = new Headers(response.headers);
      headers.set('X-Content-Type-Options', 'nosniff');
      headers.set('X-Frame-Options', 'SAMEORIGIN');
      headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
      headers.set('Cache-Control', 'no-store');
      return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers,
      });
    }

    return response;
  },
};
