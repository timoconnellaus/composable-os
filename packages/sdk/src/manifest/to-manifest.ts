// `toManifest`: an extension as written, turned into its manifest. Part of the extension manifest (`../manifest.ts`).

import { z } from "zod";
import type { Extension } from "../contract.ts";
import { type ExtensionManifest, manifestSchema } from "./schema.ts";

function normaliseOptions(options: readonly unknown[] | undefined) {
  return options?.map((option) =>
    typeof option === "string"
      ? { value: option, label: option }
      : {
          ...(option as { value: string; label?: string; color?: string }),
          label: (option as { label?: string }).label ?? (option as { value: string }).value ?? "",
        },
  );
}

function fieldToManifest(spec: Record<string, unknown>): Record<string, unknown> {
  const { options, ...rest } = spec;
  return {
    ...rest,
    ...(options ? { options: normaliseOptions(options as unknown[]) } : {}),
  };
}

function fieldsToManifest(fields: Record<string, unknown> | undefined) {
  return Object.fromEntries(
    Object.entries(fields ?? {}).map(([name, spec]) => [
      name,
      fieldToManifest(spec as Record<string, unknown>),
    ]),
  );
}

/**
 * Turns a live extension into its JSON manifest. Tool schemas become JSON Schema. Runs wherever
 * the extension is loaded (the sandbox, or the testing harness).
 */
export function toManifest(extension: Extension): ExtensionManifest {
  const raw = {
    id: extension.id,
    version: extension.version,
    contractVersion: extension.contractVersion,
    ...(extension.label ? { label: extension.label } : {}),
    ...(extension.description ? { description: extension.description } : {}),
    ...(extension.tier ? { tier: extension.tier } : {}),
    permissions: extension.permissions ?? {},
    objects: Object.fromEntries(
      Object.entries(extension.objects ?? {}).map(([name, object]) => [
        name,
        { ...object, fields: fieldsToManifest(object.fields as Record<string, unknown>) },
      ]),
    ),
    fields: Object.fromEntries(
      Object.entries(extension.fields ?? {}).map(([target, fields]) => [
        target,
        fieldsToManifest(fields as Record<string, unknown>),
      ]),
    ),
    views: extension.views ?? {},
    dashboards: extension.dashboards ?? {},
    recordTabs: extension.recordTabs ?? {},
    recordPanels: extension.recordPanels ?? {},
    ...(extension.settingsPlace !== undefined ? { settingsPlace: extension.settingsPlace } : {}),
    settings: Object.fromEntries(
      Object.entries(extension.settings ?? {}).map(([name, setting]) => [
        name,
        fieldToManifest(setting as unknown as Record<string, unknown>),
      ]),
    ),
    tools: Object.fromEntries(
      Object.entries(extension.tools ?? {}).map(([name, tool]) => [
        name,
        {
          description: tool.description,
          risk: tool.risk ?? "write",
          ...(tool.recordAction ? { recordAction: tool.recordAction } : {}),
          ...(tool.audiences ? { audiences: [...tool.audiences] } : {}),
          ...(tool.permission
            ? {
                permission:
                  typeof tool.permission === "string" ? tool.permission : [...tool.permission],
              }
            : {}),
          ...(tool.humanOnly ? { humanOnly: true as const } : {}),
          ...(tool.personApproves ? { personApproves: true as const } : {}),
          ...(tool.grantLiftsRoleLimits ? { grantLiftsRoleLimits: true as const } : {}),
          ...(tool.anyStaff ? { anyStaff: true as const } : {}),
          ...(tool.corePermission ? { corePermission: tool.corePermission } : {}),
          ...(tool.redact?.length ? { redact: [...tool.redact] } : {}),
          ...(tool.redactResult?.length ? { redactResult: [...tool.redactResult] } : {}),
          ...(tool.live ? { live: true as const } : {}),
          ...(tool.auditReads ? { auditReads: true as const } : {}),
          ...(tool.testOnly ? { testOnly: true as const } : {}),
          ...(tool.waits ? { waits: { ...tool.waits } } : {}),
          ...(tool.customerFields
            ? {
                customerFields: Object.fromEntries(
                  Object.entries(tool.customerFields).map(([object, fields]) => [
                    object,
                    [...fields],
                  ]),
                ),
              }
            : {}),
          inputSchema: z.toJSONSchema(tool.input, { io: "input", unrepresentable: "any" }),
          outputSchema: z.toJSONSchema(tool.output, { io: "output", unrepresentable: "any" }),
        },
      ]),
    ),
    automations: Object.fromEntries(
      Object.entries(extension.automations ?? {}).map(([name, automation]) => [
        name,
        {
          label: automation.label,
          description: automation.description,
          trigger: automation.trigger,
          ...(automation.conditions ? { conditions: automation.conditions } : {}),
          steps: automation.steps,
          ...(automation.onRejected ? { onRejected: automation.onRejected } : {}),
          ...(automation.rails ? { rails: automation.rails } : {}),
          ...(automation.connections?.length ? { connections: automation.connections } : {}),
          ...(automation.enabled === false ? { enabled: false } : {}),
          ...(automation.onlyWith?.length ? { onlyWith: [...automation.onlyWith] } : {}),
        },
      ]),
    ),
    ...(extension.grantable ? { grantable: [...extension.grantable] } : {}),
    ...(extension.grantableLabels ? { grantableLabels: { ...extension.grantableLabels } } : {}),
    ...(extension.restricted ? { restricted: [...extension.restricted] } : {}),
    ...(extension.staffing
      ? {
          staffing: {
            rosters: extension.staffing.rosters,
            ...(extension.staffing.pays ? { pays: extension.staffing.pays } : {}),
            ...(extension.staffing.settings
              ? { settings: { ...extension.staffing.settings } }
              : {}),
          },
        }
      : {}),
    ...(extension.screens && Object.keys(extension.screens).length
      ? {
          screens: Object.fromEntries(
            Object.entries(extension.screens).map(([name, screen]) => [
              name,
              {
                label: screen.label,
                block: screen.block,
                export: screen.export,
                // A pack compiled before ADR 1316 names no width: the check says what to write.
                ...(screen.width !== undefined ? { width: screen.width } : {}),
                // Nor one from before ADR 2900 the shape it loads as.
                ...(screen.skeleton !== undefined ? { skeleton: screen.skeleton } : {}),
                // `nav` (before ADR 1000) is carried only so the check can refuse it by name.
                ...("nav" in screen ? { nav: (screen as { nav?: unknown }).nav } : {}),
                ...(screen.place
                  ? {
                      place: {
                        key: screen.place.key,
                        ...(screen.place.order !== undefined ? { order: screen.place.order } : {}),
                      },
                    }
                  : {}),
                ...(screen.onToday
                  ? {
                      onToday: {
                        ...(screen.onToday.lead !== undefined ? { lead: screen.onToday.lead } : {}),
                        ...(screen.onToday.order !== undefined
                          ? { order: screen.onToday.order }
                          : {}),
                      },
                    }
                  : {}),
                ...(screen.onSettings ? { onSettings: true } : {}),
                opens: [...(screen.opens ?? [])],
                ...(screen.writes?.length ? { writes: [...screen.writes] } : {}),
                ...(screen.uses?.length ? { uses: [...screen.uses] } : {}),
                ...(screen.usesIfInstalled?.length
                  ? { usesIfInstalled: [...screen.usesIfInstalled] }
                  : {}),
                ...(screen.page ? { page: { object: screen.page.object } } : {}),
                ...(screen.record
                  ? {
                      record: {
                        object: screen.record.object,
                        as: screen.record.as,
                        // A pack compiled before ADR 1000 names no tab: the check says what to write.
                        ...(screen.record.tab !== undefined ? { tab: screen.record.tab } : {}),
                        ...(screen.record.at !== undefined ? { at: screen.record.at } : {}),
                        ...(screen.record.order !== undefined
                          ? { order: screen.record.order }
                          : {}),
                        ...(screen.record.covers?.length
                          ? { covers: [...screen.record.covers] }
                          : {}),
                      },
                    }
                  : {}),
              },
            ]),
          ),
        }
      : {}),
    ...(extension.deviceRoles && Object.keys(extension.deviceRoles).length
      ? {
          deviceRoles: Object.fromEntries(
            Object.entries(extension.deviceRoles).map(([name, role]) => [
              name,
              {
                label: role.label,
                description: role.description,
                permissions: [...role.permissions],
                screen: { block: role.screen.block, export: role.screen.export },
              },
            ]),
          ),
        }
      : {}),
    ...(extension.screenViews && Object.keys(extension.screenViews).length
      ? {
          screenViews: Object.fromEntries(
            Object.entries(extension.screenViews).map(([name, view]) => [
              name,
              {
                label: view.label,
                ...(view.description !== undefined ? { description: view.description } : {}),
                block: view.block,
                export: view.export,
                read: view.read,
                ...(view.selfSelect ? { selfSelect: true as const } : {}),
                ...(view.over ? { over: true as const } : {}),
              },
            ]),
          ),
        }
      : {}),
    ...(extension.screenPage
      ? { screenPage: { block: extension.screenPage.block, export: extension.screenPage.export } }
      : {}),
    ...(extension.todayItems && Object.keys(extension.todayItems).length
      ? {
          todayItems: Object.fromEntries(
            Object.entries(extension.todayItems).map(([name, item]) => [
              name,
              {
                label: item.label,
                ...(item.order !== undefined ? { order: item.order } : {}),
                format: item.format,
                sql: item.sql,
                ...(item.compare ? { compare: item.compare } : {}),
                ...(item.attention ? { attention: { ...item.attention } } : {}),
                ...(item.rows
                  ? {
                      rows: {
                        sql: item.rows.sql,
                        label: item.rows.label,
                        ...(item.rows.detail ? { detail: item.rows.detail } : {}),
                        record: { object: item.rows.record.object, id: item.rows.record.id },
                      },
                    }
                  : {}),
                opens: [...item.opens],
                ...(item.web ? { web: { screen: item.web.screen } } : {}),
              },
            ]),
          ),
        }
      : {}),
    ...(extension.portal && Object.keys(extension.portal).length
      ? {
          portal: Object.fromEntries(
            Object.entries(extension.portal).map(([key, section]) => [
              key,
              {
                label: section.label,
                ...(section.web
                  ? { web: { block: section.web.block, export: section.web.export } }
                  : {}),
                ...(section.native
                  ? { native: { block: section.native.block, export: section.native.export } }
                  : {}),
                order: section.order,
                has: [...section.has],
              },
            ]),
          ),
        }
      : {}),
    ...(extension.requires?.length ? { requires: [...extension.requires] } : {}),
    ...(extension.routineMail && Object.keys(extension.routineMail).length
      ? { routineMail: extension.routineMail }
      : {}),
    ...(extension.journeySignals && Object.keys(extension.journeySignals).length
      ? { journeySignals: extension.journeySignals }
      : {}),
    ...(extension.measures && Object.keys(extension.measures).length
      ? { measures: extension.measures }
      : {}),
    ...(extension.messageBlanks && Object.keys(extension.messageBlanks).length
      ? { messageBlanks: extension.messageBlanks }
      : {}),
    roles: Object.fromEntries(
      Object.entries(extension.roles ?? {}).map(([name, role]) => [
        name,
        {
          label: role.label,
          description: role.description,
          permissions: [...role.permissions],
          read: [...role.read],
          ...(role.today ? { today: { ...role.today } } : {}),
          ...(role.people ? { people: role.people } : {}),
          ...(role.uploads ? { uploads: true as const } : {}),
          ...(role.writes ? { writes: JSON.parse(JSON.stringify(role.writes)) } : {}),
          ...(role.looksAfter ? { looksAfter: { ...role.looksAfter } } : {}),
          // Plain data: copied so the manifest shares nothing with the definition.
          ...(role.mine ? { mine: JSON.parse(JSON.stringify(role.mine)) } : {}),
        },
      ]),
    ),
    ...(extension.parts && Object.keys(extension.parts).length
      ? { parts: partsToManifest(extension) }
      : {}),
  };
  const parsed = manifestSchema.safeParse(raw);
  if (!parsed.success) {
    // Return what we have; validateManifest reports the structural issues.
    return raw as unknown as ExtensionManifest;
  }
  return parsed.data;
}

/**
 * A live extension's declared parts as manifest JSON (stage 78 step 5): each part's fields, tools,
 * automations, screens, Today items and sections converted as the extension's own are (the same
 * conversion, on the part's contents alone), the rest copied as plain data.
 */
function partsToManifest(extension: Extension): Record<string, unknown> {
  const plain = (value: unknown) => JSON.parse(JSON.stringify(value)) as unknown;
  return Object.fromEntries(
    Object.entries(extension.parts ?? {}).map(([name, part]) => {
      const inner = toManifest({
        id: extension.id,
        version: extension.version,
        contractVersion: extension.contractVersion,
        ...(part.fields ? { fields: part.fields } : {}),
        ...(part.tools ? { tools: part.tools } : {}),
        ...(part.automations ? { automations: part.automations } : {}),
        ...(part.screens ? { screens: part.screens } : {}),
        ...(part.todayItems ? { todayItems: part.todayItems } : {}),
        ...(part.portal ? { portal: part.portal } : {}),
      } as Extension);
      const copied = (
        [
          "permissions",
          "grantable",
          "grantableLabels",
          "restricted",
          "roles",
          "views",
          "recordTabs",
          "recordPanels",
          "dashboards",
          "documentVariants",
          // Carried only so the check refuses it by name: a part holds no whole objects.
          "objects",
        ] as const
      ).flatMap((key) => {
        const value = (part as unknown as Record<string, unknown>)[key];
        return value === undefined ? [] : [[key, plain(value)] as const];
      });
      return [
        name,
        {
          label: part.label,
          description: part.description,
          ...(part.needs ? { needs: [...part.needs] } : {}),
          ...(part.switchable !== undefined ? { switchable: part.switchable } : {}),
          ...(part.fields ? { fields: inner.fields } : {}),
          ...(part.tools ? { tools: inner.tools } : {}),
          ...(part.automations ? { automations: inner.automations } : {}),
          ...(part.screens ? { screens: inner.screens ?? {} } : {}),
          ...(part.todayItems ? { todayItems: inner.todayItems ?? {} } : {}),
          ...(part.portal ? { portal: inner.portal ?? {} } : {}),
          ...Object.fromEntries(copied),
        },
      ];
    }),
  );
}
