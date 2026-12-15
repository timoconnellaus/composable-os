// SSM for the deploy (stage 70 step 4): the fleet's parameters, and Run Command on the box (the
// `AWS-RunShellScript` document), its output read back. The only way `cos` reaches the box: no SSH
// and no open port (ADR 1310 decision 24).
import { AwsApiError, type AwsApiOptions, awsJson, base64, pause } from "./api.ts";

/** What a script on the box answered. */
export interface BoxRun {
  ok: boolean;
  /** Success, Failed, TimedOut, Cancelled. */
  status: string;
  stdout: string;
  stderr: string;
  /** The script's exit code, -1 when it was not run. */
  code: number;
}

/** The line a box script (and the operator process) gives its answer on. */
export const RESULT_LINE = "COS-RESULT ";

/** The JSON a run printed on its `COS-RESULT` line, or null. */
export function resultOf<T>(run: Pick<BoxRun, "stdout">): T | null {
  const line = run.stdout
    .split("\n")
    .reverse()
    .find((l) => l.startsWith(RESULT_LINE));
  if (!line) return null;
  try {
    return JSON.parse(line.slice(RESULT_LINE.length)) as T;
  } catch {
    return null;
  }
}

const TERMINAL = new Set(["Success", "Failed", "TimedOut", "Cancelled", "Cancelling"]);

export interface RunOptions {
  /** What the command is, as the SSM console shows it (no secret: the comment is kept). */
  comment: string;
  /** How long the script may run on the box. */
  timeoutSeconds?: number;
  /** Between polls of its state. */
  pollMs?: number;
}

export class SsmClient {
  readonly options: AwsApiOptions;
  readonly pollMs: number;
  constructor(options: AwsApiOptions & { pollMs?: number }) {
    this.options = options;
    this.pollMs = options.pollMs ?? 2_000;
  }

  /** A parameter's value; null when it does not exist. SecureString values only with `decrypt`. */
  async getParameter(name: string, options: { decrypt?: boolean } = {}): Promise<string | null> {
    try {
      const answer = await awsJson<{ Parameter?: { Value?: string } }>(
        this.options,
        "ssm",
        "AmazonSSM.GetParameter",
        { Name: name, WithDecryption: options.decrypt === true },
      );
      return answer.Parameter?.Value ?? null;
    } catch (error) {
      if (error instanceof AwsApiError && error.type === "ParameterNotFound") return null;
      throw error;
    }
  }

  /** Writes a parameter: a SecureString with AWS's own key when `secure`. */
  async putParameter(
    name: string,
    value: string,
    options: { secure?: boolean; overwrite?: boolean } = {},
  ): Promise<void> {
    await awsJson(this.options, "ssm", "AmazonSSM.PutParameter", {
      Name: name,
      Value: value,
      Type: options.secure ? "SecureString" : "String",
      Tier: "Standard",
      Overwrite: options.overwrite === true,
    });
  }

  /** Every parameter's name under `path` (recursive), never a value. */
  async parameterNames(path: string): Promise<string[]> {
    const names: string[] = [];
    let token: string | undefined;
    do {
      const page = await awsJson<{ Parameters?: { Name: string }[]; NextToken?: string }>(
        this.options,
        "ssm",
        "AmazonSSM.GetParametersByPath",
        {
          Path: path,
          Recursive: true,
          WithDecryption: false,
          MaxResults: 10,
          ...(token ? { NextToken: token } : {}),
        },
      );
      for (const p of page.Parameters ?? []) names.push(p.Name);
      token = page.NextToken;
    } while (token);
    return names.sort();
  }

  /**
   * Runs `script` (bash) on the box as root and waits for it. The script travels base64-encoded
   * in the command, so nothing in it is read by a shell before bash; it holds no secret (a box
   * script fetches what it needs itself), since SSM keeps a command's text.
   */
  async run(instanceId: string, script: string, options: RunOptions): Promise<BoxRun> {
    const encoded = base64(new TextEncoder().encode(script));
    const sent = await awsJson<{ Command?: { CommandId?: string } }>(
      this.options,
      "ssm",
      "AmazonSSM.SendCommand",
      {
        InstanceIds: [instanceId],
        DocumentName: "AWS-RunShellScript",
        Comment: options.comment.slice(0, 100),
        TimeoutSeconds: 60,
        Parameters: {
          commands: [`echo ${encoded} | base64 -d | bash`],
          executionTimeout: [String(options.timeoutSeconds ?? 900)],
        },
      },
    );
    const commandId = sent.Command?.CommandId;
    if (!commandId) throw new Error("SSM SendCommand gave no command id");
    const deadline = Date.now() + ((options.timeoutSeconds ?? 900) + 120) * 1000;
    for (;;) {
      await pause(options.pollMs ?? this.pollMs);
      let answer: {
        Status?: string;
        StandardOutputContent?: string;
        StandardErrorContent?: string;
        ResponseCode?: number;
      };
      try {
        answer = await awsJson(this.options, "ssm", "AmazonSSM.GetCommandInvocation", {
          CommandId: commandId,
          InstanceId: instanceId,
        });
      } catch (error) {
        // Asked too soon after sending: the invocation is not there yet.
        if (error instanceof AwsApiError && error.type === "InvocationDoesNotExist") continue;
        throw error;
      }
      const status = answer.Status ?? "Pending";
      if (TERMINAL.has(status)) {
        return {
          ok: status === "Success",
          status,
          stdout: answer.StandardOutputContent ?? "",
          stderr: answer.StandardErrorContent ?? "",
          code: answer.ResponseCode ?? -1,
        };
      }
      if (Date.now() > deadline) {
        return { ok: false, status: "TimedOut", stdout: "", stderr: "", code: -1 };
      }
    }
  }
}
