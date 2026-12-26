/** A file in public/, by its extension. All of them are open: none holds anything of the catalogue's. */
export const isStaticFile = (path: string) => /^\/[\w./-]+\.(js|css|png|ico|svg|woff2|webmanifest|txt)$/.test(path);
