import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // This app lives in a subfolder of a larger repository with its own lockfile.
  turbopack: { root: path.resolve(__dirname) },
};

export default nextConfig;
