Deno.serve(() => {
  return new Response(
    JSON.stringify({
      service: 'my-money-edge',
      status: 'ok',
      timezone: 'Asia/Kolkata',
      timestamp: new Date().toISOString(),
    }),
    { status: 200, headers: { 'Content-Type': 'application/json' } },
  );
});
