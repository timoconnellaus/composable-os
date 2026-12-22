// A fake of the AWS APIs the deploy engine calls (stage 70 step 4): SSM's parameters and Run
// Command, Lambda's functions, ECR's login, and an OCI registry for the image copies. One `fetch`
// answers them all, by host (`<service>.fake.aws`, `registry.fake.aws`, `source.fake.aws`): the
// engine's endpoint option points each service at it. What a command does on the box is the test's:
// `box` is given the script's text and answers as the box would. Nothing here checks a signature.
import { PACKED_RESULT_LINE } from "../aws/box.ts";
import { RESULT_LINE } from "../aws/ssm.ts";

export interface FakeBoxAnswer {
  stdout?: string;
  stderr?: string;
  code?: number;
}

export interface FakeLambdaFunction {
  codeSha256: string;
  imageUri?: string;
  /** What CreateFunction was given (a function the client commands made). */
  created?: Record<string, unknown>;
  versions: string[];
  vpc: { subnetIds: string[]; securityGroupIds: string[] };
  configurationChanges: unknown[];
}

export interface FakeAws {
  fetch: typeof fetch;
  endpoint: (service: string) => string;
  parameters: Map<string, { value: string; secure: boolean }>;
  /** Every script sent to the box, decoded, in order. */
  commands: { step: string; script: string }[];
  functions: Map<string, FakeLambdaFunction>;
  /** Blobs and manifests by repository, in the fleet's registry and the release's. */
  registries: Record<"source" | "target", Map<string, Map<string, Uint8Array>>>;
  /** Every call, as `<service> <action>`. */
  calls: string[];
  /** The fleet registry's host, as ECR names it. */
  registryHost: string;
  /** CloudWatch log groups, with their retention. */
  logGroups: Map<string, { retention: number | null; tags: Record<string, string> }>;
  /** SES identities by domain. */
  identities: Map<
    string,
    { tags: Record<string, string>; verified: boolean; tokens: string[]; mailFrom: string | null }
  >;
  /** CloudFront distribution tenants by id. */
  tenants: Map<
    string,
    {
      name: string;
      domain: string;
      enabled: boolean;
      fleet: string;
      certificate: string;
      /** The certificate the tenant names (`Customizations`), null until attached. */
      attached?: string | null;
      etag: number;
      distributionId: string;
      connectionGroupId: string;
    }
  >;
  /** CloudFront connection groups' routing endpoints by id. */
  connectionGroups: Map<string, string>;
  /**
   * Domains that do not point at CloudFront yet: a tenant for one is refused, as CloudFront
   * refuses a CloudFront-validated certificate's tenant before the domain's CNAME is in place.
   */
  notPointing: Set<string>;
  /** Objects' keys and times by bucket (S3's listing). */
  objects: Map<string, { key: string; at: string }[]>;
  /** SES's account: production access. */
  sesProduction: boolean;
}

export interface FakeAwsOptions {
  /** What the box answers to a script: by default, `COS-RESULT {"ok":true}`. */
  box?: (step: string, script: string) => FakeBoxAnswer | Promise<FakeBoxAnswer>;
}

/** The step a box script names on its second line (box.ts boxScript). */
export function stepOf(script: string): string {
  return /# cos-step: (.*)/.exec(script)?.[1] ?? "unknown";
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/x-amz-json-1.1" },
  });
const awsError = (type: string, status = 400, message = "") =>
  json({ __type: type, message }, status);

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes as BufferSource));
  return [...digest].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function sha256Base64(bytes: Uint8Array): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes as BufferSource));
  return btoa(String.fromCharCode(...digest));
}

function fromBase64(text: string): Uint8Array {
  return Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
}

/** Puts an image (one manifest and its blobs) in a registry of the fake; returns its digest. */
export async function putFakeImage(
  aws: FakeAws,
  which: "source" | "target",
  repository: string,
  layers: Uint8Array[],
): Promise<string> {
  const store = aws.registries[which];
  const repo = store.get(repository) ?? new Map<string, Uint8Array>();
  store.set(repository, repo);
  const config = new TextEncoder().encode(JSON.stringify({ architecture: "arm64", os: "linux" }));
  const blobs = [config, ...layers];
  const digests: string[] = [];
  for (const blob of blobs) {
    const d = `sha256:${await sha256Hex(blob)}`;
    repo.set(`blob:${d}`, blob);
    digests.push(d);
  }
  const manifest = new TextEncoder().encode(
    JSON.stringify({
      schemaVersion: 2,
      mediaType: "application/vnd.oci.image.manifest.v1+json",
      config: { digest: digests[0], mediaType: "application/vnd.oci.image.config.v1+json" },
      layers: digests.slice(1).map((digest) => ({ digest })),
    }),
  );
  const digest = `sha256:${await sha256Hex(manifest)}`;
  repo.set(`manifest:${digest}`, manifest);
  return digest;
}

export function fakeAws(options: FakeAwsOptions = {}): FakeAws {
  const aws: FakeAws = {
    fetch: null as unknown as typeof fetch,
    endpoint: (service) => `https://${service}.fake.aws`,
    parameters: new Map(),
    commands: [],
    functions: new Map(),
    registries: { source: new Map(), target: new Map() },
    calls: [],
    registryHost: "111122223333.dkr.ecr.ap-southeast-2.amazonaws.com",
    logGroups: new Map(),
    identities: new Map(),
    tenants: new Map(),
    connectionGroups: new Map(),
    notPointing: new Set(),
    objects: new Map(),
    sesProduction: true,
  };
  let tenantCount = 0;
  const invocations = new Map<string, FakeBoxAnswer & { status: string }>();
  let commandCount = 0;
  let uploadCount = 0;
  const box =
    options.box ??
    ((): FakeBoxAnswer => ({ stdout: `${RESULT_LINE}${JSON.stringify({ ok: true })}\n` }));

  const ssm = async (target: string, body: Record<string, unknown>): Promise<Response> => {
    const action = target.replace("AmazonSSM.", "");
    aws.calls.push(`ssm ${action}`);
    if (action === "GetParameter") {
      const p = aws.parameters.get(String(body.Name));
      if (!p) return awsError("ParameterNotFound");
      const value = p.secure && body.WithDecryption !== true ? "(encrypted)" : p.value;
      return json({ Parameter: { Name: body.Name, Value: value } });
    }
    if (action === "PutParameter") {
      const name = String(body.Name);
      if (aws.parameters.has(name) && body.Overwrite !== true) {
        return awsError("ParameterAlreadyExists");
      }
      aws.parameters.set(name, { value: String(body.Value), secure: body.Type === "SecureString" });
      return json({ Version: 1 });
    }
    if (action === "GetParametersByPath") {
      const path = String(body.Path);
      const prefix = path.endsWith("/") ? path : `${path}/`;
      const all = [...aws.parameters.entries()].filter(([n]) => n.startsWith(prefix));
      const start = body.NextToken ? Number(body.NextToken) : 0;
      const size = Number(body.MaxResults ?? 10);
      const page = all.slice(start, start + size);
      return json({
        Parameters: page.map(([Name, p]) => ({
          Name,
          Value: p.secure && body.WithDecryption !== true ? "(encrypted)" : p.value,
        })),
        ...(start + size < all.length ? { NextToken: String(start + size) } : {}),
      });
    }
    if (action === "SendCommand") {
      const params = body.Parameters as { commands: string[] };
      const line = params.commands[0] ?? "";
      const encoded = /^echo (\S+) \| base64 -d \| bash$/.exec(line)?.[1];
      if (!encoded) return awsError("InvalidParameters");
      const script = new TextDecoder().decode(fromBase64(encoded));
      const step = stepOf(script);
      aws.commands.push({ step, script });
      const answer = await box(step, script);
      const id = `cmd-${++commandCount}`;
      const code = answer.code ?? 0;
      invocations.set(id, { ...answer, code, status: code === 0 ? "Success" : "Failed" });
      return json({ Command: { CommandId: id } });
    }
    if (action === "GetCommandInvocation") {
      const got = invocations.get(String(body.CommandId));
      if (!got) return awsError("InvocationDoesNotExist");
      return json({
        Status: got.status,
        StandardOutputContent: got.stdout ?? "",
        StandardErrorContent: got.stderr ?? "",
        ResponseCode: got.code,
      });
    }
    return awsError("UnknownOperation");
  };

  const lambda = async (method: string, url: URL, body: string): Promise<Response> => {
    if (method === "POST" && url.pathname === "/2015-03-31/functions") {
      const parsed = JSON.parse(body) as Record<string, unknown> & {
        FunctionName: string;
        Code: { ZipFile: string };
        VpcConfig?: { SubnetIds: string[]; SecurityGroupIds: string[] };
      };
      aws.calls.push(`lambda POST create ${parsed.FunctionName}`);
      if (aws.functions.has(parsed.FunctionName)) {
        return awsError("ResourceConflictException", 409);
      }
      if (!parsed.VpcConfig) return awsError("AccessDeniedException", 403, "no VpcConfig");
      aws.functions.set(parsed.FunctionName, {
        codeSha256: await sha256Base64(fromBase64(parsed.Code.ZipFile)),
        versions: [],
        vpc: {
          subnetIds: parsed.VpcConfig.SubnetIds,
          securityGroupIds: parsed.VpcConfig.SecurityGroupIds,
        },
        configurationChanges: [],
        created: { ...parsed, Code: "(zip)" },
      });
      return json({ FunctionName: parsed.FunctionName }, 201);
    }
    const match = /^\/2015-03-31\/functions\/([^/]+)(\/.*)?$/.exec(url.pathname);
    if (!match) return awsError("ResourceNotFoundException", 404);
    const name = decodeURIComponent(match[1] as string);
    const rest = match[2] ?? "";
    aws.calls.push(`lambda ${method} ${rest || "/"} ${name}`);
    const fn = aws.functions.get(name);
    if (!fn) return awsError("ResourceNotFoundException", 404, `Function not found: ${name}`);
    if (method === "DELETE" && rest === "") {
      aws.functions.delete(name);
      return new Response(null, { status: 204 });
    }
    if (method === "GET" && rest === "/configuration") {
      return json({
        CodeSha256: fn.codeSha256,
        LastUpdateStatus: "Successful",
        State: "Active",
        PackageType: fn.imageUri ? "Image" : "Zip",
        VpcConfig: { SubnetIds: fn.vpc.subnetIds, SecurityGroupIds: fn.vpc.securityGroupIds },
      });
    }
    const parsed = body ? (JSON.parse(body) as Record<string, unknown>) : {};
    if (method === "PUT" && rest === "/code") {
      if (typeof parsed.ZipFile === "string") {
        fn.codeSha256 = await sha256Base64(fromBase64(parsed.ZipFile));
      } else if (typeof parsed.ImageUri === "string") {
        fn.imageUri = parsed.ImageUri;
        fn.codeSha256 = parsed.ImageUri.split("@sha256:")[1] ?? "image";
      }
      return json({ CodeSha256: fn.codeSha256 });
    }
    if (method === "PUT" && rest === "/configuration") {
      const vpc = parsed.VpcConfig as
        | { SubnetIds: string[]; SecurityGroupIds: string[] }
        | undefined;
      // The deployer's IAM condition: a configuration change names the sandbox network.
      if (!vpc) return awsError("AccessDeniedException", 403, "no VpcConfig");
      fn.vpc = { subnetIds: vpc.SubnetIds, securityGroupIds: vpc.SecurityGroupIds };
      fn.configurationChanges.push(parsed);
      return json({});
    }
    if (method === "POST" && rest === "/versions") {
      if (parsed.CodeSha256 && parsed.CodeSha256 !== fn.codeSha256) {
        return awsError("PreconditionFailedException", 412);
      }
      // As Lambda does: unchanged code since the last version publishes none, answering that one.
      if (fn.versions.at(-1) === fn.codeSha256)
        return json({ Version: String(fn.versions.length) });
      const version = String(fn.versions.length + 1);
      fn.versions.push(fn.codeSha256);
      return json({ Version: version });
    }
    return awsError("UnknownOperation", 404);
  };

  const registry = async (
    which: "source" | "target",
    method: string,
    url: URL,
    body: Uint8Array | null,
  ): Promise<Response> => {
    const m = /^\/v2\/(.+?)\/(manifests|blobs)\/(.+)$/.exec(url.pathname);
    aws.calls.push(`registry ${which} ${method} ${url.pathname}`);
    if (!m) return new Response("not found", { status: 404 });
    const [, repository, kind, ref] = m as unknown as [string, string, string, string];
    const store = aws.registries[which];
    const repo = store.get(repository) ?? new Map<string, Uint8Array>();
    store.set(repository, repo);
    if (kind === "blobs" && ref === "uploads/" && method === "POST") {
      return new Response(null, {
        status: 202,
        headers: { location: `/v2/${repository}/blobs/uploads/${++uploadCount}` },
      });
    }
    if (kind === "blobs" && ref.startsWith("uploads/") && method === "PUT") {
      const digest = url.searchParams.get("digest") ?? "";
      const bytes = body ?? new Uint8Array();
      if (`sha256:${await sha256Hex(bytes)}` !== digest) {
        return new Response("digest mismatch", { status: 400 });
      }
      repo.set(`blob:${digest}`, bytes);
      return new Response(null, { status: 201 });
    }
    if (kind === "blobs") {
      const blob = repo.get(`blob:${ref}`);
      if (!blob) return new Response(null, { status: 404 });
      return new Response(method === "HEAD" ? null : (blob as BodyInit), { status: 200 });
    }
    if (method === "PUT") {
      const bytes = body ?? new Uint8Array();
      const digest = `sha256:${await sha256Hex(bytes)}`;
      repo.set(`manifest:${digest}`, bytes);
      if (!ref.startsWith("sha256:")) repo.set(`tag:${ref}`, new TextEncoder().encode(digest));
      return new Response(null, { status: 201 });
    }
    const manifest = repo.get(`manifest:${ref}`);
    if (!manifest) return new Response(null, { status: 404 });
    return new Response(manifest as BodyInit, {
      headers: { "content-type": "application/vnd.oci.image.manifest.v1+json" },
    });
  };

  const ses = async (method: string, url: URL, body: string): Promise<Response> => {
    aws.calls.push(`ses ${method} ${url.pathname}`);
    if (url.pathname === "/v2/email/account") {
      return json({ ProductionAccessEnabled: aws.sesProduction, SendingEnabled: true });
    }
    if (method === "POST" && url.pathname === "/v2/email/identities") {
      const parsed = JSON.parse(body) as {
        EmailIdentity: string;
        Tags?: { Key: string; Value: string }[];
      };
      if (aws.identities.has(parsed.EmailIdentity)) return awsError("AlreadyExistsException", 400);
      aws.identities.set(parsed.EmailIdentity, {
        tags: Object.fromEntries((parsed.Tags ?? []).map((t) => [t.Key, t.Value])),
        verified: false,
        tokens: ["tok1", "tok2", "tok3"].map((t) => `${t}${aws.identities.size}`),
        mailFrom: null,
      });
      return json({ IdentityType: "DOMAIN" });
    }
    const m = /^\/v2\/email\/identities\/([^/]+)(\/mail-from)?$/.exec(url.pathname);
    if (!m) return awsError("NotFoundException", 404);
    const domain = decodeURIComponent(m[1] as string);
    const identity = aws.identities.get(domain);
    if (!identity) return awsError("NotFoundException", 404);
    if (m[2] && method === "PUT") {
      identity.mailFrom = (JSON.parse(body) as { MailFromDomain: string }).MailFromDomain;
      return json({});
    }
    if (method === "DELETE") {
      aws.identities.delete(domain);
      return json({});
    }
    return json({
      VerifiedForSendingStatus: identity.verified,
      DkimAttributes: {
        Status: identity.verified ? "SUCCESS" : "PENDING",
        Tokens: identity.tokens,
      },
      MailFromAttributes: { MailFromDomainStatus: identity.verified ? "SUCCESS" : "PENDING" },
      Tags: Object.entries(identity.tags).map(([Key, Value]) => ({ Key, Value })),
    });
  };

  const xml = (body: string, status = 200, etag?: number) =>
    new Response(body, {
      status,
      headers: { "content-type": "text/xml", ...(etag ? { etag: `E${etag}` } : {}) },
    });
  const cfError = (code: string, status: number, message = code) =>
    xml(
      `<ErrorResponse><Error><Code>${code}</Code><Message>${message}</Message></Error></ErrorResponse>`,
      status,
    );
  const tenantXml = (id: string) => {
    const t = aws.tenants.get(id);
    if (!t) return cfError("EntityNotFound", 404);
    return xml(
      `<DistributionTenant><Id>${id}</Id><Name>${t.name}</Name><DistributionId>${t.distributionId}</DistributionId><Domains><DomainResult><Domain>${t.domain}</Domain><Status>active</Status></DomainResult></Domains><Tags><Items><Tag><Key>cos-fleet</Key><Value>${t.fleet}</Value></Tag></Items></Tags><ConnectionGroupId>${t.connectionGroupId}</ConnectionGroupId>${t.attached ? `<Customizations><Certificate><Arn>${t.attached}</Arn></Certificate></Customizations>` : ""}<Enabled>${t.enabled}</Enabled><Status>Deployed</Status></DistributionTenant>`,
      200,
      t.etag,
    );
  };
  const cloudfront = async (
    method: string,
    url: URL,
    body: string,
    headers: Headers,
  ): Promise<Response> => {
    const path = url.pathname.replace("/2020-05-31", "");
    aws.calls.push(`cloudfront ${method} ${path}${url.search}`);
    const group = /^\/connection-group\/(.+)$/.exec(path);
    if (group) {
      const endpoint = aws.connectionGroups.get(decodeURIComponent(group[1] as string));
      if (!endpoint) return cfError("EntityNotFound", 404);
      return xml(
        `<ConnectionGroup><RoutingEndpoint>${endpoint}</RoutingEndpoint></ConnectionGroup>`,
      );
    }
    const find = (key: string) =>
      [...aws.tenants.entries()].find(([id, t]) => id === key || t.name === key)?.[0];
    if (path === "/distribution-tenant" && method === "GET") {
      const domain = url.searchParams.get("domain");
      const id = [...aws.tenants.entries()].find(([, t]) => t.domain === domain)?.[0];
      return id ? tenantXml(id) : cfError("EntityNotFound", 404);
    }
    if (path === "/distribution-tenant" && method === "POST") {
      const value = (name: string) =>
        new RegExp(`<${name}>([^<]*)</${name}>`).exec(body)?.[1] ?? "";
      const domain = value("Domain");
      if ([...aws.tenants.values()].some((t) => t.domain === domain)) {
        return cfError("CNAMEAlreadyExists", 409);
      }
      if ([...aws.tenants.values()].some((t) => t.name === value("Name"))) {
        return cfError("EntityAlreadyExists", 409);
      }
      if (aws.notPointing.has(domain)) {
        return cfError(
          "InvalidArgument",
          400,
          "The provided Domain Name is not valid. Could not verify Domain Name ownership. It may not be pointing to a valid CloudFront resource.",
        );
      }
      const id = `DT${++tenantCount}`;
      aws.tenants.set(id, {
        name: value("Name"),
        domain,
        enabled: true,
        fleet: /<Key>cos-fleet<\/Key><Value>([^<]*)<\/Value>/.exec(body)?.[1] ?? "",
        certificate: "pending-validation",
        etag: 1,
        distributionId: value("DistributionId"),
        connectionGroupId: value("ConnectionGroupId"),
      });
      const made = tenantXml(id);
      return new Response(await made.text(), { status: 201, headers: made.headers });
    }
    const cert = /^\/managed-certificate\/(.+)$/.exec(path);
    if (cert) {
      const id = find(decodeURIComponent(cert[1] as string));
      const t = id ? aws.tenants.get(id) : undefined;
      if (!t) return cfError("EntityNotFound", 404);
      return xml(
        `<ManagedCertificateDetails><CertificateArn>arn:aws:acm:us-east-1:111122223333:certificate/${id}</CertificateArn><CertificateStatus>${t.certificate}</CertificateStatus><ValidationTokenHost>cloudfront</ValidationTokenHost></ManagedCertificateDetails>`,
      );
    }
    const one = /^\/distribution-tenant\/(.+)$/.exec(path);
    if (one) {
      const id = find(decodeURIComponent(one[1] as string));
      const t = id ? aws.tenants.get(id) : undefined;
      if (!id || !t) return cfError("EntityNotFound", 404);
      if (method === "GET") return tenantXml(id);
      if (headers.get("if-match") !== `E${t.etag}`) return cfError("PreconditionFailed", 412);
      if (method === "PUT") {
        t.enabled = /<Enabled>true<\/Enabled>/.test(body);
        const arn = /<Certificate><Arn>([^<]*)<\/Arn><\/Certificate>/.exec(body)?.[1];
        if (arn) t.attached = arn;
        t.etag += 1;
        return tenantXml(id);
      }
      if (method === "DELETE") {
        if (t.enabled) return cfError("ResourceNotDisabled", 409);
        aws.tenants.delete(id);
        return new Response(null, { status: 204 });
      }
    }
    return cfError("InvalidArgument", 400);
  };

  aws.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : new Request(String(input), init);
    const url = new URL(request.url);
    const method = request.method;
    const raw =
      method === "GET" || method === "HEAD" ? null : new Uint8Array(await request.arrayBuffer());
    const text = raw ? new TextDecoder().decode(raw) : "";
    if (url.host === "ssm.fake.aws") {
      return ssm(request.headers.get("x-amz-target") ?? "", text ? JSON.parse(text) : {});
    }
    if (url.host === "lambda.fake.aws") return lambda(method, url, text);
    if (url.host === "logs.fake.aws") {
      const action = (request.headers.get("x-amz-target") ?? "").replace("Logs_20140328.", "");
      const body = JSON.parse(text || "{}") as {
        logGroupName: string;
        retentionInDays?: number;
        tags?: Record<string, string>;
      };
      aws.calls.push(`logs ${action} ${body.logGroupName}`);
      const group = aws.logGroups.get(body.logGroupName);
      if (action === "CreateLogGroup") {
        if (group) return awsError("ResourceAlreadyExistsException");
        aws.logGroups.set(body.logGroupName, { retention: null, tags: body.tags ?? {} });
        return json({});
      }
      if (!group) return awsError("ResourceNotFoundException");
      if (action === "PutRetentionPolicy") group.retention = body.retentionInDays ?? null;
      if (action === "DeleteLogGroup") aws.logGroups.delete(body.logGroupName);
      return json({});
    }
    if (url.host === "email.fake.aws") return ses(method, url, text);
    if (url.host === "cloudfront.fake.aws") return cloudfront(method, url, text, request.headers);
    if (url.host === "s3.fake.aws") {
      const [, bucket] = url.pathname.split("/");
      const prefix = url.searchParams.get("prefix") ?? "";
      aws.calls.push(`s3 list ${bucket} ${prefix}`);
      const items = (aws.objects.get(bucket ?? "") ?? []).filter((o) => o.key.startsWith(prefix));
      const xml = `<ListBucketResult>${items.map((o) => `<Contents><Key>${o.key}</Key><LastModified>${o.at}</LastModified></Contents>`).join("")}<IsTruncated>false</IsTruncated></ListBucketResult>`;
      return new Response(xml, { headers: { "content-type": "application/xml" } });
    }
    if (url.host === "ecr.fake.aws") {
      aws.calls.push("ecr GetAuthorizationToken");
      return json({
        authorizationData: [
          {
            authorizationToken: btoa("AWS:token"),
            proxyEndpoint: `https://${aws.registryHost}`,
          },
        ],
      });
    }
    if (url.host === aws.registryHost) return registry("target", method, url, raw);
    if (url.host === "source.fake.aws") return registry("source", method, url, raw);
    return new Response(`the fake AWS does not answer ${url.host}`, { status: 599 });
  }) as typeof fetch;
  return aws;
}

/** A sandbox function as the client commands make it (stage 70 step 5), in the fake. */
export function addFakeFunction(
  aws: FakeAws,
  name: string,
  vpc: FakeLambdaFunction["vpc"] = { subnetIds: [], securityGroupIds: [] },
): FakeLambdaFunction {
  const fn: FakeLambdaFunction = {
    codeSha256: "initial",
    versions: [],
    vpc,
    configurationChanges: [],
  };
  aws.functions.set(name, fn);
  return fn;
}

/** The call an operator call script sends (box.ts operatorCallScript), or null for another script. */
export function operatorCallOf(
  script: string,
): { command: string; args: string[]; input: string } | null {
  const encoded = /printf '%s' '([A-Za-z0-9+/=]+)' \| base64 -d/.exec(script)?.[1];
  if (!encoded || !script.includes("# cos-step: operator call")) return null;
  return JSON.parse(new TextDecoder().decode(fromBase64(encoded))) as {
    command: string;
    args: string[];
    input: string;
  };
}

/** A box's answer to an operator call: the operator's answer, packed as the script prints it. */
export async function packedAnswer(answer: unknown): Promise<FakeBoxAnswer> {
  const stream = new Blob([
    new TextEncoder().encode(JSON.stringify(answer)) as Uint8Array<ArrayBuffer>,
  ])
    .stream()
    .pipeThrough(new CompressionStream("deflate"));
  const packed = new Uint8Array(await new Response(stream).arrayBuffer());
  return { stdout: `${PACKED_RESULT_LINE}${btoa(String.fromCharCode(...packed))}\n` };
}
