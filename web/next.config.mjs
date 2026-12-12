const preview = process.env.NEXT_PUBLIC_PAGES_PREVIEW === "1";

const config = preview ? {
  output: "export",
  basePath: process.env.NEXT_PUBLIC_BASE_PATH || "",
  trailingSlash: true,
} : {
  allowedDevOrigins: ["127.0.0.1"],
  async rewrites() {
    return [{ source: "/service/:path*", destination: (process.env.API_ORIGIN || "http://127.0.0.1:8000") + "/:path*" }];
  },
};
export default config;

