import { copyFile } from "node:fs/promises";
import process from "node:process";
import { context } from "esbuild";

const watch = process.argv.includes("--watch");
const build = await context({
  entryPoints: ["src/obsidian/main.tsx"],
  outfile: "dist/main.js",
  bundle: true,
  external: ["obsidian"],
  format: "cjs",
  platform: "browser",
  target: "es2021",
  minify: !watch,
  sourcemap: watch ? "inline" : false,
  logLevel: "info",
  plugins: [
    {
      name: "plugin-assets",
      setup(builder) {
        const assets = ["manifest.json", "styles.css"];
        builder.onLoad({ filter: /main\.tsx$/ }, () => ({
          watchFiles: assets,
        }));
        builder.onEnd(async ({ errors }) => {
          if (!errors.length)
            await Promise.all(
              assets.map((file) => copyFile(file, `dist/${file}`)),
            );
        });
      },
    },
  ],
});
if (watch) await build.watch();
else {
  try {
    await build.rebuild();
  } finally {
    await build.dispose();
  }
}
