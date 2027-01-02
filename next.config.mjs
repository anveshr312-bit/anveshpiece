import { createHash } from "node:crypto";
import fs from "fs";
import path from "path";

const pkg = JSON.parse(
  fs.readFileSync(path.join(process.cwd(), "package.json"), "utf8")
);

// Any replacement invalidates the versioned URLs, including dynamic port names.
const art = createHash("sha256");
for (const name of fs.readdirSync("public", { recursive: true }).sort()) {
  if (/\.(webp|glb|mp3|gif|png|jpe?g)$/i.test(name)) {
    art.update(name.replaceAll("\\", "/")).update(fs.readFileSync(path.join("public",name)));
  }
}
const revision = art.digest("hex").slice(0,16);

/** @type {import('next').NextConfig} */
const nextConfig = {
  env: {
    NEXT_PUBLIC_ART_REVISION: revision,
    NEXT_PUBLIC_APP_VERSION: pkg.version,
  },
  images: {
    unoptimized: true,
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
  webpack: (config) => {
    config.resolve.alias = {
      ...config.resolve.alias,
      three: path.resolve(process.cwd(), "node_modules/three"),
    };
    return config;
  },
  async rewrites() {
    return [{source: `/art/${revision}/:path*`, destination: "/:path*"}];
  },
  async headers() {
    return [
      {
        source: "/fonts/:path*",
        headers: [
          { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
        ],
      },
      {
        source: `/art/${revision}/:path*`,
        headers: [
          { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
        ],
      },
      {
        source: "/draco/:path*",
        headers: [
          { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
        ],
      },
    ];
  },
};

export default nextConfig;
