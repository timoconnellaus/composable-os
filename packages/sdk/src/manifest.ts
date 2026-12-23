// The extension manifest: the JSON form of an extension (no handlers, tool schemas as JSON
// Schema). The host evaluates an extension in the sandbox to get its manifest, then validates,
// diffs and reconciles the manifest. `validateManifest` is the contract check `extension.check`
// runs; it returns structured issues a model can act on.
//
// The parts are in `manifest/`, by subject; this file is the one door to them, and exports what it
// always has.

export {
  ADDRESS_PARTS,
  type AddressPart,
  FIELD_FORMATS,
  type FieldFormat,
  type FieldManifest,
  fieldManifestSchema,
  onStep,
  PUBLISHED_FIELD_NAMES,
} from "./manifest/fields.ts";
export {
  CORE_FORMULA_FIELDS,
  formulaFields,
  objectFormulaEnvironment,
} from "./manifest/formula-fields.ts";
export {
  CORE_OBJECT_NAMES,
  CUSTOMER_READ_HOST_FIELDS,
  EXTENSION_ID_RE,
  FIELD_NAME_RE,
  FORBIDDEN_OPERATION_PREFIXES,
  OBJECT_NAME_RE,
  RELATION_CORE_TARGETS,
  RESERVED_FIELD_NAMES,
  TOOL_NAME_RE,
} from "./manifest/names.ts";
export {
  ackNotice,
  missingTabMessage,
  type ObjectManifest,
  PLACE_KEY_RE,
  type PlaceManifest,
  placeLabel,
  placeManifestSchema,
  RECORD_TAB_KEYS,
  type StagesManifest,
  stagesManifestSchema,
  TAB_KEY_RE,
  tabLabel,
  whenConditions,
} from "./manifest/objects.ts";
export { type ExtensionManifest, manifestSchema } from "./manifest/schema.ts";
export {
  deviceRoleIssues,
  MAX_SCREEN_VIEWS,
  PERSON_KEY_RE,
  personKeysOf,
  portalIssues,
  screenIssues,
  screenViewIssues,
  todayItemIssues,
} from "./manifest/surface-issues.ts";
export {
  type DashboardManifest,
  type DeviceRoleManifest,
  dashboardManifestSchema,
  deviceRoleManifestSchema,
  EXTENSION_PERMISSION_RE,
  MAX_PART_NEEDS,
  MAX_TODAY_ITEMS,
  PART_NAME_RE,
  type PartManifest,
  type PermissionsManifest,
  PORTAL_ORDER,
  type PortalSectionManifest,
  partManifestSchema,
  permissionsManifestSchema,
  portalSectionManifestSchema,
  type RecordActionManifest,
  type RecordViewManifest,
  type RoleManifest,
  recordActionManifestSchema,
  recordViewManifestSchema,
  roleManifestSchema,
  SCREEN_NAME_RE,
  type ScreenManifest,
  type ScreenViewManifest,
  type SettingManifest,
  screenManifestSchema,
  screenViewManifestSchema,
  settingManifestSchema,
  type TodayItemManifest,
  type ToolManifest,
  todayItemManifestSchema,
  toolManifestSchema,
  toolPermissions,
  type ViewManifest,
  viewManifestSchema,
} from "./manifest/surfaces.ts";
export { toManifest } from "./manifest/to-manifest.ts";
export {
  declaredModules,
  type ManifestIssue,
  type ValidateOptions,
  validateManifest,
} from "./manifest/validate.ts";
