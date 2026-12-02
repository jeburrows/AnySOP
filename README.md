# AnySOP

Create step-by-step instruction manuals and standard operating procedures: paste screenshots, annotate them, write Markdown instructions, reorder (and nest) steps, and export to PDF, HTML and Markdown with your own fonts, colors, logo and layout. Windows and macOS, built with Tauri 2 + React/TypeScript.

> Status: early development (0.1). Projects save as `.anysop` files (older `.sopit` files still open).

## Develop

```sh
npm install
npm test          # unit tests
npm run dev       # frontend only, in a browser (file dialogs need Tauri)
npm run tauri dev # full app (needs Rust: https://tauri.app/start/prerequisites/)
```

First run of `npm run tauri build` needs icons: `npx tauri icon path/to/1024x1024.png`.

## License

AnySOP is free software, licensed under the [GNU General Public License v3.0 or later](LICENSE). Anyone, including businesses, may use, modify and share it. If you distribute a modified version, you must release it under the same license with its source code.

Copyright (C) 2026 Jason E. Burrows

This program is free software: you can redistribute it and/or modify it under the terms of the GNU General Public License as published by the Free Software Foundation, either version 3 of the License, or (at your option) any later version. It is distributed in the hope that it will be useful, but WITHOUT ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the GNU General Public License for more details.
