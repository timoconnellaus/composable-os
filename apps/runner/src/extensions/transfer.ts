// The runner's entry for carrying a client's extension workspace in an export and back (stage 87
// step 11; ADR 0615, amended 2026-12-03). Only the operator's Worker's binding reaches it: the
// deploy engine fixes that binding's props (`operatorCallerProps`), which a binding's caller cannot
// set, so a Worker that binds cos-runner itself has none. It reads the client from the registry
// itself, refuses unless the client is held still the way the transfer needs (`moving` for an
// export, `paused` and imported for an import), opens the client's workspace by the name its
// EXTENSION_WORKSPACE wrapper gives it, and calls the workspace's transfer method with a proof of
// this one transfer (`PROOF.workspaceTransfer`), which the workspace checks again before it runs.
import { WorkerEntrypoint } from "cloudflare:workers";
import { clientObjectName } from "@composable-os/db/client-bindings";
import { NoClientError, servesManyClients } from "@composable-os/db/client-entries";
import { generationPart, hostBindingKey, PROOF, propsProof } from "@composable-os/db/client-proofs";
import type { ClientId } from "@composable-os/db/registry";
import {
  isOperatorCaller,
  type TransferDirection,
  transferClient,
  WORKSPACE_OBJECT,
  type WorkspaceExportPage,
  type WorkspaceImportInput,
  type WorkspaceTransferRpc,
} from "@composable-os/db/workspace-transfer";

export class WorkspaceTransfer extends WorkerEntrypoint<Env> implements WorkspaceTransferRpc {
  /** The client's workspace and the proof of one transfer `direction`, once admitted. */
  async #open(client: string, direction: TransferDirection) {
    if (!servesManyClients(this.env)) {
      throw new NoClientError("A workspace is carried by a many-client host's export only");
    }
    if (!isOperatorCaller((this.ctx as { props?: unknown }).props, this.env)) {
      throw new NoClientError("WorkspaceTransfer is offered only to the operator's Worker");
    }
    // REGISTRY is bound by the deploy engine on a many-client host only: not in the generated Env.
    const host = this.env as unknown as { REGISTRY?: D1Database; COS_HOST_ENVIRONMENT?: string };
    const found = await transferClient(host, client, direction);
    if (!found.ok) throw new NoClientError(found.why);
    const generation = generationPart(found.client.secretGeneration);
    const name = clientObjectName(
      found.client.id as ClientId,
      generation,
      WORKSPACE_OBJECT,
      hostBindingKey(this.env),
    );
    return {
      workspace: this.env.EXTENSION_WORKSPACE.getByName(name),
      proof: propsProof(this.env, PROOF.workspaceTransfer, found.client.id, generation, direction),
    };
  }

  /** One page of `client`'s workspace, for `cos client export` (the client is `moving`). */
  async exportPage(client: string, cursor: string | null): Promise<WorkspaceExportPage> {
    if (cursor !== null && typeof cursor !== "string") throw new Error("a cursor is a path");
    const { workspace, proof } = await this.#open(client, "export");
    return workspace.exportTransfer(proof, cursor);
  }

  /** Files and flags into `client`'s workspace, for `cos client import` (paused, imported). */
  async importPage(client: string, input: WorkspaceImportInput): Promise<{ written: number }> {
    const { workspace, proof } = await this.#open(client, "import");
    return workspace.importTransfer(proof, input);
  }
}
