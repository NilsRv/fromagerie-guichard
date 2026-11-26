import type serverless from "serverless-http";

type LambdaResponse = {
  statusCode: number;
  headers?: Record<string, string>;
  multiValueHeaders?: Record<string, string[]>;
  body?: string;
  isBase64Encoded?: boolean;
};

/** Keep Express behind Netlify's native Request/Response (ES module) entry. */
export async function serveNetlifyRequest(
  request: Request,
  context: { ip?: string },
  invoke: serverless.Handler,
) {
  const url = new URL(request.url);
  const headers = Object.fromEntries(request.headers);
  headers.host ??= url.host;
  const query: Record<string, string[]> = {};
  for (const [key, value] of url.searchParams) (query[key] ??= []).push(value);
  const body = ["GET", "HEAD"].includes(request.method)
    ? null
    : Buffer.from(await request.arrayBuffer()).toString("base64");
  const result = (await invoke(
    {
      path: url.pathname,
      httpMethod: request.method,
      headers,
      multiValueQueryStringParameters: query,
      requestContext: { identity: { sourceIp: context.ip } },
      body,
      isBase64Encoded: body !== null,
    },
    {},
  )) as LambdaResponse;
  const responseHeaders = new Headers();
  const multi = result.multiValueHeaders ?? {};
  for (const [key, value] of Object.entries(result.headers ?? {})) {
    if (
      !Object.keys(multi).some(
        (name) => name.toLowerCase() === key.toLowerCase(),
      )
    )
      responseHeaders.set(key, value);
  }
  for (const [key, values] of Object.entries(multi))
    for (const value of values) responseHeaders.append(key, value);
  const empty =
    request.method === "HEAD" || [204, 205, 304].includes(result.statusCode);
  return new Response(
    empty
      ? null
      : result.isBase64Encoded
        ? Buffer.from(result.body ?? "", "base64")
        : (result.body ?? ""),
    { status: result.statusCode, headers: responseHeaders },
  );
}
