import { defineConfig } from "astro/config";
import node from "@astrojs/node";
import tailwind from "@tailwindcss/vite";

const checkOrigin = process.env.FLIX_CHECK_ORIGIN !== "false";
const allowedDomains = (process.env.FLIX_ALLOWED_DOMAINS ?? "")
  .split(",")
  .map((value) => value.trim())
  .filter(Boolean)
  .map((domain) => {
    const withProtocol = domain.includes("://") ? domain : `https://${domain}`;
    const url = new URL(withProtocol);

    return {
      protocol: url.protocol.replace(":", ""),
      hostname: url.hostname,
      ...(url.port ? { port: Number(url.port) } : {}),
    };
  });

export default defineConfig({
  output: "server",
  security: {
    checkOrigin,
    ...(allowedDomains.length > 0 ? { allowedDomains } : {}),
  },
  vite: {
    plugins: [tailwind()],
  },
  adapter: node({
    mode: "standalone",
  }),
});
