// The checks image into the fleet's ECR repository (stage 70 step 4, stage 69 step 8): Lambda runs
// an image only from ECR in its own account, so the deploy copies the release's checks image, by
// digest, from GHCR to the fleet's repository over the registry API (OCI distribution), and points
// the checks function at it. Nothing is pulled to a disk and no Docker is needed where `cos` runs.
// The digest is the content's: a copy that arrives changed is refused by the registry.
import { type AwsApiOptions, awsJson } from "./api.ts";

/** How a registry is reached: its origin, and a header that authorises (or a token exchange). */
export interface RegistryAccess {
  /** `https://ghcr.io` */
  origin: string;
  /** Basic credentials (`user:secret`), exchanged for a bearer token when the registry asks. */
  basic?: string;
  /** A ready `Authorization` header (ECR's `Basic …`). */
  authorization?: string;
}

const MANIFEST_TYPES = [
  "application/vnd.oci.image.index.v1+json",
  "application/vnd.oci.image.manifest.v1+json",
  "application/vnd.docker.distribution.manifest.list.v2+json",
  "application/vnd.docker.distribution.manifest.v2+json",
].join(", ");

interface Manifest {
  mediaType?: string;
  config?: { digest: string };
  layers?: { digest: string }[];
  manifests?: { digest: string }[];
}

/** A client of one registry, holding the bearer tokens it was given per repository. */
class Registry {
  readonly tokens = new Map<string, string>();
  readonly access: RegistryAccess;
  readonly fetcher: typeof fetch;
  // No parameter properties: the release scripts run this file with Node's type stripping.
  constructor(access: RegistryAccess, fetcher: typeof fetch) {
    this.access = access;
    this.fetcher = fetcher;
  }

  private async authorise(repository: string): Promise<Record<string, string>> {
    if (this.access.authorization) return { authorization: this.access.authorization };
    const token = this.tokens.get(repository);
    return token ? { authorization: `Bearer ${token}` } : {};
  }

  /** One call, with the token exchange a registry asks for on a 401. */
  async call(
    repository: string,
    path: string,
    init: RequestInit & { push?: boolean } = {},
  ): Promise<Response> {
    const url = path.startsWith("http") ? path : `${this.access.origin}/v2/${repository}${path}`;
    const send = async () =>
      this.fetcher(url, {
        ...init,
        headers: {
          ...(init.headers as Record<string, string>),
          ...(await this.authorise(repository)),
        },
      });
    let response = await send();
    const challenge = response.headers.get("www-authenticate");
    if (response.status === 401 && challenge?.startsWith("Bearer ") && !this.access.authorization) {
      const params = Object.fromEntries(
        [...challenge.slice(7).matchAll(/(\w+)="([^"]*)"/g)].map((m) => [m[1], m[2]]),
      );
      const realm = new URL(params.realm ?? `${this.access.origin}/token`);
      if (params.service) realm.searchParams.set("service", params.service);
      realm.searchParams.set(
        "scope",
        params.scope ?? `repository:${repository}:${init.push ? "pull,push" : "pull"}`,
      );
      const exchanged = await this.fetcher(realm, {
        headers: this.access.basic ? { authorization: `Basic ${btoa(this.access.basic)}` } : {},
      });
      if (!exchanged.ok)
        throw new Error(`${this.access.origin} refused a token (${exchanged.status})`);
      const body = (await exchanged.json()) as { token?: string; access_token?: string };
      const token = body.token ?? body.access_token;
      if (!token) throw new Error(`${this.access.origin} gave no token`);
      this.tokens.set(repository, token);
      response = await send();
    }
    return response;
  }
}

async function ok(response: Response, what: string): Promise<Response> {
  if (response.ok) return response;
  throw new Error(`${what}: ${response.status} ${(await response.text()).slice(0, 200)}`);
}

/**
 * Copies the image `digest` (an index and its images, or one image) from `from` to `to`, blob by
 * blob, skipping what is there already, and tags it `tag` in `to`. Returns the digest.
 */
export async function copyImage(input: {
  from: { access: RegistryAccess; repository: string };
  to: { access: RegistryAccess; repository: string };
  digest: string;
  tag: string;
  fetch?: typeof fetch;
  log?: (line: string) => void;
}): Promise<string> {
  const fetcher = input.fetch ?? fetch;
  const source = new Registry(input.from.access, fetcher);
  const target = new Registry(input.to.access, fetcher);
  const copied = { blobs: 0, kept: 0 };
  const copyManifest = async (digest: string, tag: string | null) => {
    const got = await ok(
      await source.call(input.from.repository, `/manifests/${digest}`, {
        headers: { accept: MANIFEST_TYPES },
      }),
      `reading ${input.from.repository}@${digest}`,
    );
    const type = got.headers.get("content-type") ?? "application/vnd.oci.image.manifest.v1+json";
    const bytes = new Uint8Array(await got.arrayBuffer());
    const manifest = JSON.parse(new TextDecoder().decode(bytes)) as Manifest;
    for (const child of manifest.manifests ?? []) await copyManifest(child.digest, null);
    for (const blob of [manifest.config, ...(manifest.layers ?? [])].filter(Boolean)) {
      const d = (blob as { digest: string }).digest;
      const head = await target.call(input.to.repository, `/blobs/${d}`, {
        method: "HEAD",
        push: true,
      });
      if (head.ok) {
        copied.kept++;
        continue;
      }
      const data = await ok(
        await source.call(input.from.repository, `/blobs/${d}`),
        `reading blob ${d}`,
      );
      const content = new Uint8Array(await data.arrayBuffer());
      const started = await ok(
        await target.call(input.to.repository, "/blobs/uploads/", { method: "POST", push: true }),
        `starting an upload to ${input.to.repository}`,
      );
      const location = started.headers.get("location");
      if (!location) throw new Error(`${input.to.repository} gave no upload location`);
      const at = new URL(location, input.to.access.origin);
      at.searchParams.set("digest", d);
      await ok(
        await target.call(input.to.repository, at.toString(), {
          method: "PUT",
          push: true,
          headers: { "content-type": "application/octet-stream" },
          body: content,
        }),
        `uploading blob ${d}`,
      );
      copied.blobs++;
    }
    await ok(
      await target.call(input.to.repository, `/manifests/${tag ?? digest}`, {
        method: "PUT",
        push: true,
        headers: { "content-type": type },
        body: bytes,
      }),
      `writing ${input.to.repository}@${digest}`,
    );
  };
  await copyManifest(input.digest, input.tag);
  input.log?.(`  copied ${copied.blobs} blobs, ${copied.kept} already there`);
  return input.digest;
}

/** ECR's registry for the account the credentials are of: its origin and a Basic header. */
export async function ecrAccess(
  options: AwsApiOptions,
): Promise<RegistryAccess & { host: string }> {
  const answer = await awsJson<{
    authorizationData?: { authorizationToken?: string; proxyEndpoint?: string }[];
  }>(options, "ecr", "AmazonEC2ContainerRegistry_V20150921.GetAuthorizationToken", {});
  const data = answer.authorizationData?.[0];
  if (!data?.authorizationToken || !data.proxyEndpoint) {
    throw new Error("ECR gave no authorisation token");
  }
  return {
    origin: data.proxyEndpoint,
    host: new URL(data.proxyEndpoint).host,
    authorization: `Basic ${data.authorizationToken}`,
  };
}
