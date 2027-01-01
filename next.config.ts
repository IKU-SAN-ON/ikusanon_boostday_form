import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  output: "standalone",
  experimental: {
    authInterrupts: true,
  },
  agentRules: false,
};

export default nextConfig;
