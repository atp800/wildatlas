// Old public product URLs are retired. Buyers use the link in their order email.
export function onRequest() {
  return new Response('This public download link is no longer available.', {
    status: 410, headers: { 'Cache-Control': 'no-store' },
  });
}
