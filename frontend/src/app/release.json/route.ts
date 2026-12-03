import packageInfo from '../../../package.json';

export const dynamic = 'force-static';

export function GET() {
    return Response.json(
        { version: packageInfo.version },
        { headers: { 'Cache-Control': 'no-store' } },
    );
}
