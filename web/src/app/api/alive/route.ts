// Activity ping from the open page. proxy.ts does the work (refreshes the idle-lock cookie).
export function POST() {
  return new Response(null, { status: 204 });
}
