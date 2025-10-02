// This file holds the main code for plugins. Code in this file has access to
// the *figma document* via the figma global object.
// You can access browser APIs in the <script> tag inside "ui.html" which has a
// full browser environment (See https://www.figma.com/plugin-docs/how-plugins-run).

// Runs this code if the plugin is run in Figma
if (figma.editorType === 'figma') {
  // code.ts
  // Output each text node as: Index, Device, Section, Content, Size, Weight, Align
  // - Device inferred from PAGE name
  // - Section = nearest "Section #" frame, or "Footer"/"Nav Bar", else "None"
  // - SkipNames fully respected
  // - Nav Bar always index 1, Footer always last, others ordered by section number

  const frameNamesToInclude: string[] = ["Crawl"];

  const skipNames: string[] = [
    "Image",
    "Features",
    "Placeholder",
    "Download",
    "Imagenes",
    "Logo",
    "CTA Imagen",
    "Benefits Illustrations",
    "Imagen Parent",
    "Imagen Apps",
    "None", // skip actual layers named "None"
  ];

  interface TextEntry {
    device: string;
    section: string;
    content: string;
    fontSize: string;
    lineHeight: string;
    fontWeight: string;
    textAlign: string;
  }

  const rows: TextEntry[] = [];

  // ✅ Device from page name
  function detectDevice(pageName: string): string {
    const lower = pageName.toLowerCase();
    if (lower.includes("web")) return "Web";
    if (lower.includes("iphone")) return "iPhone";
    if (lower.includes("ipad")) return "iPad";
    return "Unknown";
  }

  // ✅ Section from nearest ancestor
  function findSection(node: BaseNode | null): string {
    while (node && "name" in node) {
      const name = node.name;
      if (/^Section\s+\d+/i.test(name)) return name; // e.g. "Section 2"
      if (/^(Footer|Nav Bar)$/i.test(name)) return name;
      node = node.parent as BaseNode | null;
    }
    return "None"; // fallback
  }

  function collectText(node: SceneNode, device: string): void {
    if (!node.visible) return;
    if (skipNames.indexOf(node.name) !== -1) return; // 🚫 ignore node + children

    if (node.type === "TEXT") {
      const textNode = node as TextNode;

      const fontSize =
        typeof textNode.fontSize === "number"
          ? `${Math.round(textNode.fontSize)}px`
          : "MIXED";

      let lineHeight: string;
      if (typeof textNode.lineHeight === "symbol") {
        lineHeight = "MIXED";
      } else if (textNode.lineHeight.unit === "PIXELS") {
        lineHeight = `${Math.round(textNode.lineHeight.value)}px`;
      } else {
        lineHeight = "AUTO";
      }

      const fontWeight =
        typeof textNode.fontWeight === "number"
          ? textNode.fontWeight.toString()
          : "MIXED";

      const textAlign = textNode.textAlignHorizontal || "UNKNOWN";

      const section = findSection(textNode.parent);

      // Sanitize commas in text
      let content = textNode.characters.trim();
      content = content.replace(/,/g, "·") || "(empty)";

      rows.push({
        device,
        section,
        content,
        fontSize,
        lineHeight,
        fontWeight,
        textAlign,
      });
    }

    if ("children" in node) {
      for (const child of node.children) {
        collectText(child, device);
      }
    }
  }

  async function main(): Promise<void> {
    await figma.loadAllPagesAsync();

    for (const page of figma.root.children) {
      const pageName = page.name;
      const device = detectDevice(pageName);

      const frames = page.children.filter(
        (node) => node.type === "FRAME" && frameNamesToInclude.indexOf(node.name) !== -1
      ) as FrameNode[];

      for (const frame of frames) {
        collectText(frame, device);
      }
    }

    // ✅ Build section order
    const uniqueSections = Array.from(new Set(rows.map((r) => r.section)));

    // Separate categories
    const navBar = uniqueSections.filter((s) => /^Nav Bar$/i.test(s));
    const footer = uniqueSections.filter((s) => /^Footer$/i.test(s));
    const numbered = uniqueSections
      .filter((s) => /^Section\s+\d+/i.test(s))
      .sort((a, b) => {
        const numA = parseInt(a.replace(/\D/g, ""), 10);
        const numB = parseInt(b.replace(/\D/g, ""), 10);
        return numA - numB;
      });
    const none = uniqueSections.filter((s) => s === "None");

    const orderedSections = [...navBar, ...numbered, ...none, ...footer];

    // Map to index
    const sectionIndexMap: Record<string, number> = {};
    orderedSections.forEach((sec, idx) => {
      sectionIndexMap[sec] = idx + 1;
    });

    // CSV output
    let output = "Index, Device, Section, Content, Size, Weight, Align\n";
    for (const entry of rows) {
      const index = sectionIndexMap[entry.section] ?? 0;
      output += `${index}, ${entry.device}, ${entry.section}, ${entry.content}, ${entry.fontSize} / ${entry.lineHeight}, weight ${entry.fontWeight}, align ${entry.textAlign}\n`;
    }

    console.log(output);
    figma.closePlugin("Collected text content → check the console.");
  }

  main();
}
