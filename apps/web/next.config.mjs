/** @type {import('next').NextConfig} */
const apiProxyTarget = process.env.API_PROXY_TARGET || "http://api:8000";

const nextConfig = {
  output: "standalone",
  experimental: {
    middlewareClientMaxBodySize: 100 * 1024 * 1024
  },
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: `${apiProxyTarget}/api/:path*`
      }
    ];
  }
};

export default nextConfig;
