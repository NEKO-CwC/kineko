#!/bin/zsh
# 搭一份考场。用法：搭考场.sh <甲|乙> <空目录> <题在哪，里面有 需求单.md 和 图/> [引擎的包.tgz] [手册.md]
# 两边都是起始项目加题；甲多一个装好的包和一本手册。目录放在仓库外面，名字不要露出是哪一边
set -e
side=$1; dir=$2; paper=${3:A}; here=${0:A:h}
[[ $side == 甲 && ( ! -f $4 || ! -f $5 ) ]] && { echo '甲要给引擎的包和手册'; exit 1 }
pack=${4:+${4:A}}; book=${5:+${5:A}}
[[ -e $dir && -n "$(ls -A $dir)" ]] && { echo "$dir 不是空的，换一个"; exit 1 }
mkdir -p $dir
rsync -a --exclude node_modules --exclude dist $here/起始项目/ $dir/
cp -R $paper/图 $paper/需求单.md $dir/
cd $dir
if [[ $side == 甲 ]]; then
  cp $book 手册.md; cp $pack ${pack:t}
  npm install --no-audit --no-fund ./${pack:t}
else
  npm install --no-audit --no-fund
fi
npm run build
