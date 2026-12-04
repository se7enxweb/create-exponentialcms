/**
 * create-exponentialcms as a library: the same steps as the command, for tools and tests.
 *
 *   import { renderProject } from 'create-exponentialcms';
 *   const files = renderProject({ name: 'my-site', framework: 'vue', url: 'https://www.example.com', siteaccess: '',
 *     codegen: false, webhooks: false, aiTools: false, packageManager: 'npm', sdkSource: 'npm' });
 */

export { runCreate, readKeyFile } from './create.js';
export type { CreateIo } from './create.js';
export {
  checkDir,
  checkSiteaccess,
  checkUrl,
  DEFAULTS,
  detectPackageManager,
  FRAMEWORKS,
  isFullStack,
  packageName,
  parseCreateArgs,
  redact,
  USAGE,
  UsageError,
} from './options.js';
export type { Framework, FullStackFramework, PackageManager, ParsedArgs, ProjectOptions } from './options.js';
export { askMissing, terminalAsk } from './prompts.js';
export type { Ask } from './prompts.js';
export { runProgram } from './run.js';
export type { RunOptions, RunResult, Runner } from './run.js';
export { FULL_STACK_TYPESCRIPT, SDK_COMMITS, SDK_RANGE, sdkSpec, TOOL_VERSIONS } from './sdk.js';
export type { SdkPackage, SdkSource } from './sdk.js';
export {
  ADMIN_PASSWORD_FILE,
  checkOrigin,
  dockerRunArgs,
  extractKey,
  IMAGES,
  parseServerArgs,
  ADMIN_KEY_NAME,
  API_KEYS_GUIDE,
  checkImage,
  IMAGE_REPOSITORY,
  KEY_NAME_PREFIX,
  madeKeys,
  PUBLIC_KEY_COMMAND,
  publicKeyManualSteps,
  runServer,
  SERVER_USAGE,
} from './server.js';
export type { Engine, MadeKey, ServerIo, ServerOptions } from './server.js';
export { CONTENT_TYPES_FILE, codegenCommand, contentTypesFile, installCommand, renderProject, runCommand } from './templates.js';
export { renderStarter, starterCodegenCommand, STARTERS } from './starters.js';
export type { StarterOptions, StarterSpec } from './starters.js';
export type { ProjectFile, TemplateOptions } from './templates.js';
export { VERSION } from './version.js';
export { checkRelativePath, prepareTarget, TargetError, writeProject } from './write.js';
