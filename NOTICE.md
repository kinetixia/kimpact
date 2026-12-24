# Sources and licences

The code is MIT. No models, textures or sounds of others are included.

- [Luau](https://github.com/luau-lang/luau), the language of Roblox, compiled to WebAssembly in `sim/`. Used only by the tests. Copyright (c) 2019-2025 Roblox Corporation, copyright (c) 1994-2019 Lua.org, PUC-Rio. MIT licence. It contains the [Emscripten](https://emscripten.org) runtime with musl (MIT, copyright (c) 2005-2020 Rich Felker, et al.) and LLVM's libc++ and libc++abi (Apache License 2.0 with LLVM exceptions).
- [Rapier](https://rapier.rs) (Apache License 2.0) and [three.js](https://threejs.org) (MIT, copyright three.js authors) are not part of this repository. Your game installs them itself. The page made by `npm run demo` contains both, so keep their notices if you publish it.
- Road test numbers of the hatchback: Auto Świat, linked in the README. They are measurements only. This project has no connection with Volkswagen, Roblox or the magazine.
- The injury model follows public measures from crash research, such as HIC15, chest acceleration and the risk for pedestrians by speed. The curves are simplified for games.

## MIT licence of Luau and musl

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
