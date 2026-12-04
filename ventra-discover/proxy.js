import { timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';

export function proxy(request) {
  if (['GET', 'HEAD'].includes(request.method) &&
      /^\/products\/[0-9a-f-]{36}$/i.test(request.nextUrl.pathname)) {
    return NextResponse.next();
  }
  const password = process.env.VENTRA_PASSWORD;
  if (!password && /^(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/.test(request.headers.get('host') || '')) {
    return NextResponse.next();
  }
  if (password?.length >= 16) {
    const authorization = Buffer.from(request.headers.get('authorization') || '');
    const expected = Buffer.from('Basic ' + Buffer.from('ventra:' + password).toString('base64'));
    if (authorization.length === expected.length && timingSafeEqual(authorization, expected)) {
      return NextResponse.next();
    }
  }
  return new NextResponse('Reikalinga privati „Ventra“ prieiga.', {
    status: 401,
    headers: { 'WWW-Authenticate': 'Basic realm="Ventra", charset="UTF-8"', 'Cache-Control': 'no-store' },
  });
}
export const config = { matcher: ['/((?!_next/static|_next/image).*)'] };
