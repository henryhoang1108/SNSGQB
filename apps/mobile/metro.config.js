const path = require("node:path");
const { getDefaultConfig } = require("expo/metro-config");

const projectRoot = __dirname;
const workspaceRoot = path.resolve(projectRoot, "../..");
const config = getDefaultConfig(projectRoot);
config.watchFolders = [workspaceRoot];
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, "node_modules"),
  path.resolve(workspaceRoot, "node_modules"),
];
// Resolve the source alias explicitly for SDK 51 Metro on Windows and in exports.
config.resolver.resolveRequest = (context, moduleName, platform) => {
  const target = moduleName.startsWith("@/")
    ? path.resolve(projectRoot, "src", moduleName.slice(2))
    : moduleName;
  return context.resolveRequest(context, target, platform);
};
module.exports = config;
