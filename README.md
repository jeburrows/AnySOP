# AnySOP

Create step-by-step instruction manuals and standard operating procedures (SOPs). Paste screenshots, annotate them, write Markdown instructions, reorder and nest steps, then export a polished PDF, HTML page or Markdown bundle. Works on macOS and Windows.

<p align="center">
  <img src="docs/screenshots/editor.png" alt="The AnySOP editor: step list on the left, Markdown instructions and screenshot area on the right" width="49%">
  <img src="docs/screenshots/export.png" alt="The AnySOP export dialog with template, layout, font, color and branding options" width="49%">
</p>

> Status: early development (0.1). Projects save as `.anysop` files (older `.sopit` files still open).

## Features

- **Screenshots in seconds:** take a screenshot with your system tool (macOS ⇧⌘4, Windows ⊞⇧S), then paste it into AnySOP (⌘/Ctrl+V) or drop image files onto the window. Each image becomes a step.
- **Annotations:** lines and arrows, rectangles, ovals, highlights, blur, text labels and numbered markers, plus crop, undo/redo and reorder-in-front/behind.
- **Markdown instructions:** a formatting toolbar and shortcuts (⌘/Ctrl+B, I, K), Tab to indent lists, list continuation, and Markdown, side-by-side or preview views.
- **Nested steps:** up to five levels, with drag-and-drop ordering and automatic numbering (1, 1.1, 1.1.1).
- **Three exports:** PDF, a single self-contained HTML file, and Markdown with images.
- **Branding:** Clean, Modern, Corporate and Technical templates; three page layouts (condensed, keep steps together, one step per page); separate Headline, Sub-headline and Body fonts, using fonts from your own .ttf/.otf files; colors; logo (PNG, JPEG or SVG); footer text; rounded screenshot corners and left/center alignment; and saved export presets.
- **Your theme color:** pick any accent color for the app; it follows your system's light or dark setting.

## Installing

Download the latest installer from the [Releases](https://github.com/jeburrows/AnySOP/releases) page.

The installers are not code-signed yet, so your computer will warn you the first time:

- **macOS:** if it says the app can't be opened, right-click AnySOP in Applications and choose **Open**, or go to System Settings → Privacy & Security and choose **Open Anyway**. If it says the app is "damaged", run `xattr -dr com.apple.quarantine /Applications/AnySOP.app` in Terminal.
- **Windows:** when SmartScreen says "Windows protected your PC", choose **More info → Run anyway**.

## Using it

New here? See the [Getting started guide](docs/getting-started.md) for a walkthrough.

1. **New** starts a manual. Give it a **Title** and an optional description (left panel).
2. Paste, drop or **Browse** for screenshots to add steps, or use **Add step** for a text-only step.
3. Select a step, annotate the screenshot, and write its instructions in Markdown.
4. Drag steps to reorder them; use the indent/outdent buttons to nest.
5. **Export** picks the format, template, layout, fonts, colors and logo. Save the combination as a preset to reuse it.

Fonts come from your own files: in **Export**, choose **Add font files…** for each of Headline, Sub-headline and Body and pick the `.ttf`/`.otf` files (Regular, Bold, Italic) of a family. They're kept in the app and embedded in PDF and HTML exports. Variable fonts use their default weight only; use static files for a specific weight. Make sure your font license allows embedding.

## Develop

```sh
npm install
npm test          # unit tests
npm run dev       # frontend only, in a browser (file dialogs need Tauri)
npm run tauri dev # full app (needs Rust: https://tauri.app/start/prerequisites/)
npm run tauri build
```

The app icon source is in `assets/`; regenerate the platform icons with `npx tauri icon assets/icon-1024.png`.

### Releasing

Update the version in `package.json` and `src-tauri/tauri.conf.json` (they must match), commit, then:

```sh
git tag v0.1.0
git push origin v0.1.0
```

GitHub Actions builds the macOS and Windows installers and attaches them to a **draft** release for you to review and publish.

## Acknowledgments

AnySOP was inspired by [Clarify-it](https://www.clarify-it.com), a screenshot-and-instructions manual creator that made documenting a process quick and enjoyable. When it was no longer being developed, AnySOP was started to carry the idea forward as free, open-source software for macOS and Windows. Thank you to the people behind Clarify-it for showing how good this kind of tool can be.

AnySOP is an independent project. It is not affiliated with or endorsed by Clarify-it or its makers, and it shares no code with it. "Clarify-it" is the name of its respective owners.

## License

AnySOP is free software, licensed under the [GNU General Public License v3.0 or later](LICENSE). Anyone, including businesses, may use, modify and share it. If you distribute a modified version, you must release it under the same license with its source code.

Copyright (C) 2026 Jason E. Burrows

This program is free software: you can redistribute it and/or modify it under the terms of the GNU General Public License as published by the Free Software Foundation, either version 3 of the License, or (at your option) any later version. It is distributed in the hope that it will be useful, but WITHOUT ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the GNU General Public License for more details.

## Support

AnySOP is free and open source. If it saves you time, you can [buy me a coffee](https://buymeacoffee.com/jeburrows).
