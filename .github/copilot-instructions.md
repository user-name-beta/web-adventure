# Copilot 指令

## 仓库结构

这是一个 Colossal Cave Adventure 的 Python 3 移植版，带有两个前端：

- `adventure/__main__.py` 实现终端循环。用
  `python -m adventure [savefile]` 运行它；存档文件作为可选的位置参数传入。
- `adventure/__init__.py` 提供交互式 Python API：
  `adventure.play(seed=None)` 和 `adventure.resume(savefile, quiet=False)`。
- `adventure.html` 和 `adventure.js` 通过 Pyodide 在浏览器中运行同一个包。JavaScript 启动引导会获取 `adventure.tar.gz`，将其解包到
  `/modules`，在 `/mnt/saves` 挂载 IndexedDB 存储，并调用
  `adventure.__main__.main()`。

核心流程是 `Game` -> `do_command(words)` -> `_do_command()` /
`dispatch_command()` -> 某个移动或动作处理器 -> `finish_turn()` /
`move_to()` / 位置描述更新。`Game.output` 是一条命令执行后要返回的完整文本；请通过 `do_command()` 和
`write()` 来清空和追加内容，而不要直接打印。

## 数据与模型边界

- `adventure/data.py` 解析原始的基于分节的 `advent.dat` 格式。
  节号分别对应房间、移动表、词汇、对象、消息、位置、提示和液体资产。
- `adventure/model.py` 包含轻量级领域对象（`Room`、
  `Move`、`Word`、`Object`、`Message`、`Hint`、`Dwarf` 和 `Pirate`）。
- `adventure/game.py` 刻意采用有状态的、面向 FORTRAN 行的移植方式。
  诸如 `#2600` 和 `#19999` 的数字注释标识对应的原始
  程序节，在追踪行为时是有用的锚点。
- `adventure/__init__.py` 中的 `load_advent_dat()` 期望
  `adventure/advent.dat`。当前工作区中该受跟踪文件已被删除，
  因此在运行 Python 或浏览器游戏之前，请恢复或以其他方式提供 `adventure/advent.dat`。
- 浏览器分发包必须包含一个可解包的 `adventure.tar.gz`，其中含有
  `adventure` 包。仓库中目前没有打包或归档生成脚本。

## 运行

当前仓库中没有 `pyproject.toml`、`setup.py`、包锁文件、Makefile 或活动的
测试/lint 配置。

在 `adventure/advent.dat` 存在之后：

```sh
python -m adventure
python -m adventure save-file
```

要进行浏览器冒烟测试，请通过 HTTP 提供仓库根目录：

```sh
python3 -m http.server 8000
```

然后打开 `http://localhost:8000/adventure.html`。浏览器还需要
仓库根目录中存在 `adventure.tar.gz`。

目前没有自动化测试套件或 lint 命令可运行。不要恢复或引用历史上的 `unittest` 套件作为当前命令；该
套件及其数据文件已从此分支中移除。

## 代码约定

- 保留现有的 `Data`/`Game`/`model` 对象图。解析过程从 `Data` 填充
  `Game`；命令处理器操作这些共享对象。
- 保持命令输入为小写单词列表。CLI 使用
  `\w+` 将输入转为小写并分词；JavaScript 前端只是将输入的
  文本转发给该循环。
- 对解析后的词汇以及在 Python 提示符命名空间中，使用五字母截断。`Game.start()` 和
  `prompt.install_words()` 都刻意安装缩短后的名称。
- 将直接命令行为保留在 `Game.dispatch_command()` 或它所选择的
  `i_*`/`t_*` 处理器中。`i_*` 方法处理不带对象的动词；
  `t_*` 方法处理动词加对象。
- 本项目中的输出是累积的，而不是从 `Game` 流式输出的。一条命令
  应使 `Game.output` 包含完整响应，而
  `do_command()` 应是重置并返回它的公共调用。
- 是/否交互是回调：用 `yesno()` 设置回调，通过
  `_do_command()` 回答它，并使用 `YESNO_ANSWERS`。
- 存档使用压缩 pickle 加上当前的 `random.Random` 状态。
  `t_suspend()`/`resume()` 在 pickle 时必须保持随机生成器状态独立，
  并在之后恢复它。
- 来自 `advent.dat` 的文本惯例上是大写；`write()` 会将其输入转为大写。保留该行为，而不要引入混合大小写的游戏
  输出。
- 浏览器的存档目录是 `/mnt/saves`；保存的文件名由
  `adventure.js` 呈现，并原样传递给 `main()`。
