const { getDefaultConfig } = require("expo/metro-config");

// SDK 52+ detects npm workspaces and tsconfig paths automatically.
module.exports = getDefaultConfig(__dirname);
