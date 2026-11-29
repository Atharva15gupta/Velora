import { defineConfig } from "vite";
import { resolve } from "path";

export default defineConfig({
    build: {
        // Build straight into the widget app, which serves /widget.js,
        // so the deployed script can't drift from this source.
        outDir: resolve(__dirname, "../widget/public"),
        emptyOutDir: false,
        lib: {
            entry: resolve(__dirname, "embed.ts"),
            name: "VeloraWidget",
            fileName: () => "widget.js",
            formats: ["iife"],
        },
        rollupOptions: {
            output: {
                extend: true,
            },
        },
    },
    server: {
        port: 3002,
        open:"/demo.html",
    },
});
