import { readFileSync } from "fs";

const { version } = JSON.parse(
  readFileSync(new URL("./package.json", import.meta.url), "utf8")
);

/** @type {import('next').NextConfig} */
const nextConfig = {
  env: {
    // Sent to the API with each request so "logged-in devices" can show
    // which web version a browser last used.
    NEXT_PUBLIC_APP_VERSION: version,
    // Cloudflare Turnstile public sitekey for the "CYO" widget so vinext /
    // Cloudflare Workers builds don't silently disable Turnstile when
    // .env / .env.local omit NEXT_PUBLIC_TURNSTILE_SITE_KEY. Setting
    // NEXT_PUBLIC_TURNSTILE_SITE_KEY="" explicitly still turns it off.
    NEXT_PUBLIC_TURNSTILE_SITE_KEY:
      process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "0x4AAAAAAFOT3XX1ItDa2qD9",
  },
  experimental: {
    optimizePackageImports: ["lucide-react", "antd", "react-icons"],
  },
  modularizeImports: {
    "react-ionicons": {
      transform: "react-ionicons/lib/{{member}}",
      preventFullImport: true,
    },
  },
  images: {
    formats: ["image/avif", "image/webp"],
    remotePatterns: [
      {
        protocol: "https",
        hostname: "api.chuyenbienhoa.com",
        port: "",
        pathname: "/**",
      },
      {
        protocol: "http",
        hostname: "cbh-youth-online-api.test",
        port: "",
        pathname: "/**",
      },
    ],
  },
  reactStrictMode: false,
  eslint: {
    ignoreDuringBuilds: false,
    dirs: ['src', 'pages', 'components', 'lib', 'app'],
  },
  // The site lives on www. The bare domain used to be redirected there by a
  // domain-level redirect in Vercel, which also redirected
  // /.well-known/apple-app-site-association and /.well-known/assetlinks.json.
  // iOS and Android read those two from chuyenbienhoa.com itself (the
  // passkeys' relying party) and do not follow redirects, so the mobile app
  // could not use passkeys. The redirect is done here instead, for everything
  // except /.well-known - once the bare domain is set to serve this project
  // in Vercel (no redirect), these rules take over. Query strings are kept.
  async redirects() {
    const bareDomain = [{ type: "host", value: "chuyenbienhoa.com" }];
    return [
      // Ezoic's Ads.txt Manager serves the seller list (keep the AdSense line
      // in it from the Ezoic dashboard). Only once Ezoic is on, so until then
      // public/ads.txt stays in force. Redirects run before public files.
      ...(process.env.NEXT_PUBLIC_EZOIC_ENABLED === "true"
        ? [
            {
              source: "/ads.txt",
              destination: "https://srv.adstxtmanager.com/19390/chuyenbienhoa.com",
              permanent: true,
            },
          ]
        : []),
      {
        source: "/",
        has: bareDomain,
        destination: "https://www.chuyenbienhoa.com/",
        permanent: true,
      },
      {
        // Any first path segment other than ".well-known" and "ads.txt"
        // (crawlers read ads.txt on the bare domain and must get a 200 there;
        // the catch-all also appended a trailing slash: /ads.txt -> /ads.txt/).
        source: "/:first((?!\\.well-known(?:/|$)|ads\\.txt$)[^/]+)/:rest*",
        has: bareDomain,
        destination: "https://www.chuyenbienhoa.com/:first/:rest*",
        permanent: true,
      },
      // Redirects for routes moved under /explore so old links never 404.
      {
        source: "/lookup",
        destination: "/explore/lookup",
        permanent: true,
      },
      {
        source: "/lookup/:path+",
        destination: "/explore/lookup/:path+",
        permanent: true,
      },
      {
        source: "/users/ranking",
        destination: "/explore/ranking",
        permanent: true,
      },
      // Short alias for the confession form (easy to share on Facebook)
      {
        source: "/cfs",
        destination: "/confession",
        permanent: true,
      },
      {
        source: "/confessions",
        destination: "/confession",
        permanent: true,
      },
    ];
  },
  async headers() {
    const securityHeaders = [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "X-Frame-Options", value: "SAMEORIGIN" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=()" },
      { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
      {
        key: "Content-Security-Policy",
        value: "object-src 'none'; base-uri 'self'; frame-ancestors 'self'; upgrade-insecure-requests",
      },
    ];
    return [
      {
        source: "/(.*)",
        headers: securityHeaders,
      },
      {
        source: "/.well-known/apple-app-site-association",
        headers: [
          {
            key: "Content-Type",
            value: "application/json",
          },
        ],
      },
      {
        source: "/.well-known/assetlinks.json",
        headers: [
          {
            key: "Content-Type",
            value: "application/json",
          },
        ],
      },
    ];
  },
  async rewrites() {
    return [
      {
        source: "/egg",
        destination: "/egg.html",
      },
    ];
  },
};

export default nextConfig;
