# Getting started with AnySOP

This guide takes you from a blank window to an exported manual in about ten minutes.

## 1. Install

Download the installer for your system from the [Releases](https://github.com/jeburrows/AnySOP/releases) page. The installers aren't code-signed yet, so the first launch shows a warning; the [README](../README.md#installing) explains how to get past it on macOS and Windows.

## 2. Start a manual

Click **New**. In the left panel, give the manual a **Title** and, if you like, a short description. These appear at the top of every export.

![The AnySOP editor](screenshots/editor.png)

## 3. Add steps

Each step is a screenshot plus its instructions. There are four ways to add one:

- **Paste:** take a screenshot with your system tool (macOS ⇧⌘4 or ⇧⌃⌘4 to copy to the clipboard, Windows ⊞⇧S), then press ⌘/Ctrl+V in AnySOP.
- **Drop:** drag image files onto the window.
- **Browse:** in a step's screenshot area, choose **Browse** to pick an existing image.
- **Add step:** creates a text-only step with no screenshot.

## 4. Annotate the screenshot

Pick a tool from the toolbar above the screenshot (or press its key):

| Tool | Key | Use it to |
| --- | --- | --- |
| Select / move | V | Move, resize or edit an existing annotation |
| Rectangle | R | Box a button or field |
| Oval | O | Circle something |
| Highlight | H | Tint an area like a highlighter |
| Line / arrow | L | Point at something (choose arrow ends in the options strip) |
| Text | T | Add a label (optional shadow for readability) |
| Numbered badge | N | Number things in the order to click them |
| Blur | B | Hide sensitive information |

Also available: **Crop**, color (presets, a picker, or a hex code), five sizes (your choice is remembered between tools), Undo/Redo (⌘/Ctrl+Z, ⇧⌘Z / Ctrl+Y), Delete, and Forward/Back to reorder overlapping annotations. Annotations stay editable; they are only flattened into the image when you export.

## 5. Write the instructions

Instructions use Markdown. The toolbar and shortcuts cover the basics:

- **Bold** ⌘/Ctrl+B, *italic* ⌘/Ctrl+I, link ⌘/Ctrl+K
- Lists continue when you press Enter. **Tab** indents a list item and ⇧Tab outdents it.
- Switch between **Markdown**, **Side by side** and **Preview** with the view toggle (⇧⌘M / Ctrl+Shift+M cycles them).

## 6. Organize

Drag steps in the list to reorder them. Use the indent and outdent buttons to nest steps up to five levels deep; numbering (1, 1.1, 1.1.1) updates automatically.

## 7. Save

⌘/Ctrl+S saves a `.anysop` file. It contains your steps, images and annotations, so you can reopen and keep editing later (⌘/Ctrl+O). Older `.sopit` files open too.

## 8. Export

Click **Export** and choose PDF, HTML or Markdown. For PDF and HTML you can set:

- **Template:** Clean, Modern, Corporate or Technical.
- **Layout:** condensed, keep each step together, or one step per page.
- **Fonts:** separate Headline, Sub-headline and Body fonts. Choose built-in styles or **Add font files…** to use your own `.ttf`/`.otf` files (Regular, Bold, Italic). Variable fonts embed at their default weight only, so for a specific weight use a static file. Make sure your font license allows embedding.
- **Colors, logo, footer text, step numbers, screenshot corner rounding and alignment.**

![The export dialog](screenshots/export.png)

Use **Preview** to check the result before saving. When you have a look you like, save it as a **preset** (for example, your company name) and reuse it on every manual. Presets don't store your accent color.

## Tips

- Use Blur on anything private (names, tokens, addresses) before sharing a manual.
- Keep one action per step; short steps read well in print and on screen.
- The app follows your system's light or dark setting, and you can change its accent color from the theme picker.
- Markdown export writes the `.md` file plus an images folder, ready for a wiki or repo.

## Need help?

Open an issue at [github.com/jeburrows/AnySOP/issues](https://github.com/jeburrows/AnySOP/issues).
