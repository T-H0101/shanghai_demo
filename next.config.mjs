import { createRequire } from "module"

const require = createRequire(import.meta.url)
const { readAppConfig } = require("./scripts/config/load-config.cjs")
const appConfig = readAppConfig(process.cwd())

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "standalone",
  typescript: {
    ignoreBuildErrors: false,
  },
  images: {
    unoptimized: true,
  },
  webpack: (config) => {
    config.plugins.push({
      apply(compiler) {
        new compiler.webpack.DefinePlugin({
          "globalThis.__CONFIG_API_MODE__": JSON.stringify(appConfig.app.apiMode),
        }).apply(compiler)
      },
    })
    return config
  },
  async redirects() {
    return [
      {
        source: "/control",
        destination: "/tasks?view=commands",
        permanent: false,
      },
    ]
  },
}

export default nextConfig
