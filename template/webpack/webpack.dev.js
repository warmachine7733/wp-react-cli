const path = require("path");
const { merge } = require("webpack-merge");
const common = require("./webpack.common.js");
const ReactRefreshWebpackPlugin = require('@pmmmwh/react-refresh-webpack-plugin');

module.exports = merge(common, {
  entry: "./src/index.tsx",
  mode: "development",
  devServer: {
    historyApiFallback: true,
    hot: true,
    port: 4000,
    server: 'http',
    static: {
      directory: './public',
    }
  },
  module: {
    rules: [
      {
        // Fast Refresh, development only. Runs after babel-loader/ts-loader.
        test: /\.(js|jsx|ts|tsx)$/,
        enforce: "post",
        include: path.resolve("src"),
        loader: "babel-loader",
        options: {
          babelrc: false,
          configFile: false,
          plugins: [require.resolve("react-refresh/babel")],
        },
      },
    ],
  },
  plugins: [new ReactRefreshWebpackPlugin()],
  output: {
    publicPath: "/",
    filename: "main.js",
  },
});
