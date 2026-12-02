/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  /** Required for the Tauri sidecar: a minimal Node server folder under .next/standalone. */
  output: "standalone",
};

export default nextConfig;
