import path from "path";
import { fileURLToPath } from "url";

const dir = path.dirname(fileURLToPath(import.meta.url));

/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: { serverComponentsExternalPackages: ["@prisma/client", "unpdf"], instrumentationHook: true },
  webpack(config) {
    config.resolve.alias["@"] = path.join(dir, "src");
    return config;
  },
};
export default nextConfig;
