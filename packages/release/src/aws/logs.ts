// CloudWatch Logs for the client commands (stage 70 step 5): a client's sandbox function's own log
// group, made with the function (kept 30 days, tagged with the fleet) and deleted with it.
import { AwsApiError, type AwsApiOptions, awsJson } from "./api.ts";

/** How long a client's sandbox function's log is kept. */
export const SANDBOX_LOG_DAYS = 30;

export class LogsClient {
  readonly options: AwsApiOptions;
  constructor(options: AwsApiOptions) {
    this.options = options;
  }

  /** Makes the group if it is not there, with its retention; true when it was made now. */
  async ensureGroup(name: string, tags: Record<string, string>): Promise<boolean> {
    let made = true;
    try {
      await awsJson(this.options, "logs", "Logs_20140328.CreateLogGroup", {
        logGroupName: name,
        tags,
      });
    } catch (error) {
      if (!(error instanceof AwsApiError && error.type === "ResourceAlreadyExistsException")) {
        throw error;
      }
      made = false;
    }
    await awsJson(this.options, "logs", "Logs_20140328.PutRetentionPolicy", {
      logGroupName: name,
      retentionInDays: SANDBOX_LOG_DAYS,
    });
    return made;
  }

  /** Deletes the group; true when there was one. */
  async deleteGroup(name: string): Promise<boolean> {
    try {
      await awsJson(this.options, "logs", "Logs_20140328.DeleteLogGroup", { logGroupName: name });
      return true;
    } catch (error) {
      if (error instanceof AwsApiError && error.type === "ResourceNotFoundException") return false;
      throw error;
    }
  }
}
