# Contributing to AnySOP

Thanks for helping! Bug reports, ideas and pull requests are welcome.

## Setup

```sh
npm install
npm test
npm run tauri dev   # needs Rust: https://tauri.app/start/prerequisites/
```

Before opening a pull request, make sure `npm test` and `npm run build` pass. CI also checks that the Rust side compiles on macOS and Windows.

## Guidelines

- Keep changes focused, and add or update tests for behavior you change (`tests/`).
- The app targets macOS and Windows. Please note which you tested on.
- By contributing, you agree that your contribution is licensed under the project's license, GPL-3.0-or-later.
