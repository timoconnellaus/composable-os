// Lambda for the deploy (stage 70 step 4): the sandbox functions' code (a zip) and the checks
// function's (an image in the fleet's ECR repository), each followed by a published version. The
// host is started with the version numbers, so a rollback is a restart and no alias is moved. The
// functions themselves are the infrastructure's (the module's) and the client commands' (one per
// client, stage 69 decision 13): this only changes their code.
import { AwsApiError, type AwsApiOptions, awsRest, base64, pause } from "./api.ts";

export interface FunctionState {
  /** base64 of the SHA-256 of the code. */
  codeSha256: string;
  lastUpdateStatus: string;
  state: string;
  packageType: string;
  /** The function's network: its subnets and groups (empty outside a VPC). */
  vpc: FunctionVpc;
  role: string;
}

export interface FunctionVpc {
  subnetIds: string[];
  securityGroupIds: string[];
}

/** Whether two networks are the same, in any order. */
export function sameVpc(a: FunctionVpc, b: FunctionVpc): boolean {
  const same = (x: string[], y: string[]) =>
    x.length === y.length && [...x].sort().join() === [...y].sort().join();
  return same(a.subnetIds, b.subnetIds) && same(a.securityGroupIds, b.securityGroupIds);
}

/** base64 of a zip's SHA-256, as Lambda names a function's code. */
export async function lambdaCodeSha256(bytes: Uint8Array): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes as BufferSource));
  return base64(digest);
}

const path = (name: string, rest = "") =>
  `/2015-03-31/functions/${encodeURIComponent(name)}${rest}`;

export class LambdaClient {
  readonly options: AwsApiOptions;
  readonly pollMs: number;
  constructor(options: AwsApiOptions & { pollMs?: number }) {
    this.options = options;
    this.pollMs = options.pollMs ?? 2_000;
  }

  /** The function's code and update state; null when there is no such function. */
  async getFunction(name: string): Promise<FunctionState | null> {
    try {
      const answer = await awsRest<{
        CodeSha256?: string;
        LastUpdateStatus?: string;
        State?: string;
        PackageType?: string;
        Role?: string;
        VpcConfig?: { SubnetIds?: string[]; SecurityGroupIds?: string[] };
      }>(this.options, "lambda", "GET", path(name, "/configuration"));
      return {
        codeSha256: answer.CodeSha256 ?? "",
        lastUpdateStatus: answer.LastUpdateStatus ?? "Successful",
        state: answer.State ?? "Active",
        packageType: answer.PackageType ?? "Zip",
        vpc: {
          subnetIds: answer.VpcConfig?.SubnetIds ?? [],
          securityGroupIds: answer.VpcConfig?.SecurityGroupIds ?? [],
        },
        role: answer.Role ?? "",
      };
    } catch (error) {
      if (error instanceof AwsApiError && error.status === 404) return null;
      throw error;
    }
  }

  /** Waits until the function's last update has finished; refuses one that failed. */
  async waitUpdated(name: string, attempts = 90): Promise<FunctionState> {
    for (let i = 0; i < attempts; i++) {
      const state = await this.getFunction(name);
      if (!state) throw new Error(`Lambda function ${name} does not exist`);
      if (state.lastUpdateStatus === "Failed") {
        throw new Error(`Lambda function ${name}'s last update failed`);
      }
      if (state.lastUpdateStatus !== "InProgress" && state.state !== "Pending") return state;
      await pause(this.pollMs);
    }
    throw new Error(`Lambda function ${name} is still updating`);
  }

  /** Uploads code (a zip, or an image by URI); a conflict with an update in progress waits. */
  async updateCode(name: string, code: { zip: Uint8Array } | { imageUri: string }): Promise<void> {
    const body =
      "zip" in code
        ? { ZipFile: base64(code.zip), Publish: false }
        : { ImageUri: code.imageUri, Publish: false };
    for (let i = 0; ; i++) {
      try {
        await awsRest(this.options, "lambda", "PUT", path(name, "/code"), body);
        return;
      } catch (error) {
        if (error instanceof AwsApiError && error.status === 409 && i < 30) {
          await this.waitUpdated(name);
          continue;
        }
        throw error;
      }
    }
  }

  /**
   * Changes a function's configuration. The network is always sent: the deployer's role may change
   * a sandbox function's configuration only with the fleet's sandbox subnets and group (an IAM
   * condition on them), so a change without them is refused.
   */
  async updateConfiguration(
    name: string,
    change: { vpc: FunctionVpc; role?: string; environment?: Record<string, string> },
  ): Promise<void> {
    const body = {
      VpcConfig: {
        SubnetIds: change.vpc.subnetIds,
        SecurityGroupIds: change.vpc.securityGroupIds,
      },
      ...(change.role ? { Role: change.role } : {}),
      ...(change.environment ? { Environment: { Variables: change.environment } } : {}),
    };
    for (let i = 0; ; i++) {
      try {
        await awsRest(this.options, "lambda", "PUT", path(name, "/configuration"), body);
        return;
      } catch (error) {
        if (error instanceof AwsApiError && error.status === 409 && i < 30) {
          await this.waitUpdated(name);
          continue;
        }
        throw error;
      }
    }
  }

  /**
   * Publishes the function's current code as a version, only if it is `codeSha256`; Lambda
   * answers with the version that has it when nothing changed since it was published.
   */
  async publishVersion(name: string, codeSha256: string): Promise<string> {
    const answer = await awsRest<{ Version?: string }>(
      this.options,
      "lambda",
      "POST",
      path(name, "/versions"),
      { CodeSha256: codeSha256, Description: "cos fleet deploy" },
    );
    if (!answer.Version) throw new Error(`Lambda gave ${name} no version`);
    return answer.Version;
  }

  /**
   * Makes a client's sandbox function (stage 69 decision 13): the release's package, in the fleet's
   * sandbox subnets with its group, running as the fleet's sandbox role, logging to its own group,
   * tagged with the fleet. Answers with its state once Lambda has it ready.
   */
  async createFunction(
    name: string,
    input: {
      zip: Uint8Array;
      role: string;
      vpc: FunctionVpc;
      logGroup: string;
      tags: Record<string, string>;
      description: string;
    },
  ): Promise<FunctionState> {
    await awsRest(this.options, "lambda", "POST", "/2015-03-31/functions", {
      FunctionName: name,
      Description: input.description,
      Runtime: SANDBOX_RUNTIME.runtime,
      Handler: SANDBOX_RUNTIME.handler,
      Architectures: [SANDBOX_RUNTIME.architecture],
      MemorySize: SANDBOX_RUNTIME.memoryMb,
      Timeout: SANDBOX_RUNTIME.timeoutSeconds,
      Role: input.role,
      Code: { ZipFile: base64(input.zip) },
      PackageType: "Zip",
      Publish: false,
      VpcConfig: {
        SubnetIds: input.vpc.subnetIds,
        SecurityGroupIds: input.vpc.securityGroupIds,
      },
      LoggingConfig: { LogFormat: "Text", LogGroup: input.logGroup },
      Tags: input.tags,
    });
    return this.waitUpdated(name);
  }

  /** Deletes a function and every version of it; true when there was one. */
  async deleteFunction(name: string): Promise<boolean> {
    try {
      await awsRest(this.options, "lambda", "DELETE", path(name));
      return true;
    } catch (error) {
      if (error instanceof AwsApiError && error.status === 404) return false;
      throw error;
    }
  }
}

/**
 * How a client's sandbox function runs (stage 69: the package's handler `index.handler`, Node 24
 * like the host, arm64 like the box). Memory and the timeout are stage 69's spike's to choose; until
 * it does, these, the timeout above the longest run's limit.
 */
export const SANDBOX_RUNTIME = {
  runtime: "nodejs24.x",
  handler: "index.handler",
  architecture: "arm64",
  memoryMb: 1024,
  timeoutSeconds: 300,
} as const;

/** A client's sandbox function's log group: Lambda's own name for it. */
export function functionLogGroup(functionName: string): string {
  return `/aws/lambda/${functionName}`;
}
