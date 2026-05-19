const { getDefaultConfig, mergeConfig } = require('@react-native/metro-config');
const exclusionList = require('metro-config/private/defaults/exclusionList').default;
const { withNativeWind } = require('nativewind/metro');

const defaultConfig = getDefaultConfig(__dirname);

const escapePath = (path) => path.replace(/[/\\]+/g, '[/\\\\]');

const config = mergeConfig(defaultConfig, {
  transformer: {
    babelTransformerPath: require.resolve('react-native-svg-transformer'),
  },
  resolver: {
    assetExts: defaultConfig.resolver.assetExts.filter((ext) => ext !== 'svg'),
    blockList: exclusionList([
      new RegExp(`${escapePath(__dirname)}[/\\\\]\\.bundle[/\\\\].*`),
      new RegExp(`${escapePath(__dirname)}[/\\\\]\\.idea[/\\\\].*`),
      new RegExp(`${escapePath(__dirname)}[/\\\\]\\.vscode[/\\\\].*`),
      new RegExp(`${escapePath(__dirname)}[/\\\\]android[/\\\\]\\.gradle[/\\\\].*`),
      new RegExp(`${escapePath(__dirname)}[/\\\\]android[/\\\\]app[/\\\\]build[/\\\\].*`),
      new RegExp(`${escapePath(__dirname)}[/\\\\]android[/\\\\]build[/\\\\].*`),
      new RegExp(`${escapePath(__dirname)}[/\\\\]ios[/\\\\]build[/\\\\].*`),
      new RegExp(`${escapePath(__dirname)}[/\\\\]ios[/\\\\]Pods[/\\\\].*`),
      new RegExp(`${escapePath(__dirname)}[/\\\\]coverage[/\\\\].*`),
      new RegExp(`${escapePath(__dirname)}[/\\\\]dist[/\\\\].*`),
      new RegExp(`${escapePath(__dirname)}[/\\\\]metro\\.(stdout|stderr)\\.log$`),
    ]),
    sourceExts: [...defaultConfig.resolver.sourceExts, 'svg'],
  },
});

module.exports = withNativeWind(config, {
  input: './global.css',
  forceWriteFileSystem: true,
});
