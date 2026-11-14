/** @type {import('next').NextConfig} */
export default {
  poweredByHeader: false,
  output: "standalone",
  experimental: { serverComponentsExternalPackages: ["pg"] },
  async headers() {
    return [{ source: "/:path*", headers: [
      { key: "X-Frame-Options", value: "DENY" },
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "no-referrer" },
      { key: "X-Robots-Tag", value: "noindex, nofollow" },
    ] }];
  },
};
