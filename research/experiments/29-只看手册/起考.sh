#!/bin/zsh
# 另起一个干净的 AI 搭应用。用法：起考.sh <甲|乙> <放好东西的目录> <记录写到哪>
# env -i：不把本会话的环境变量带过去；--safe-mode：不读使用者自己的说明、技能、钩子和 MCP
set -e
side=$1; dir=${2:A}; log=${3:A}
if [[ $side == 甲 ]]; then
  how='项目里已经装好一个叫 kineko 的引擎，用它来做，它的手册是 `手册.md`，先从头读一遍。不要读 `node_modules/kineko` 里的实现，类型文件可以看。不要装别的包。这次要验的是手册，不是你。'
else
  how='用什么库随你，可以装 npm 上的包。'
fi
say="你是一个平常写 React 的前端。照 \`需求单.md\` 搭一个小应用，图在 \`图/\`。
只改 \`src/\`。\`npm run build\` 要能通过；\`npm start\` 会起需求单里说的那个慢服务器。
$how
不要读这个目录以外的文件。
做完回我三样，直接说，不用客套：一、改了哪些文件，构建有没有通过。二、哪些地方你只能猜：在哪一节，想知道什么，最后怎么猜的，一条一条列。三、你原以为会有、但没有的东西。没有就写没有，不要凑数。"
cd $dir
exec env -i HOME="$HOME" USER="$USER" LOGNAME="$LOGNAME" SHELL=/bin/zsh PATH="$PATH" TMPDIR="$TMPDIR" LANG=zh_CN.UTF-8 TERM=xterm-256color HTTPS_PROXY="$HTTPS_PROXY" HTTP_PROXY="$HTTP_PROXY" NO_PROXY="$NO_PROXY" \
  ~/.local/bin/claude -p --safe-mode --model claude-sonnet-5-6 --permission-mode acceptEdits --allowedTools "Bash(npm *)" "Bash(npx *)" "Bash(node *)" --output-format stream-json --verbose "$say" > $log < /dev/null
