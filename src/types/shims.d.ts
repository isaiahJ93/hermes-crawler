declare module "joplin-turndown-plugin-gfm" {
  const plugin: { gfm: unknown; tables: unknown; strikethrough: unknown; taskListItems: unknown };
  export default plugin;
}

declare module "robots-parser" {
  interface Robots {
    isAllowed(url: string, ua?: string): boolean | undefined;
    isDisallowed(url: string, ua?: string): boolean | undefined;
    getCrawlDelay(ua?: string): number | undefined;
    getSitemaps(): string[];
    getPreferredHost(): string | null;
  }
  function robotsParser(url: string, contents: string): Robots;
  export default robotsParser;
}
