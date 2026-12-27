#!/bin/zsh
# 搭一份考场。用法：搭考场.sh <甲|乙> <空目录> [引擎的包.tgz] [手册.md]。题在同目录的 考题/ 里，只拿 需求单.md 和 图/，判卷不给他看
# 两边都是起始项目加题；甲多一个装好的包和一本手册。目录放在仓库外面，名字不要露出是哪一边
# 要重跑已经交的一份：照样搭好，把 答卷/<名字>/ 里的文件盖到 src/ 上，再 npm run build
set -e
side=$1; dir=$2; here=${0:A:h}; paper=$here/考题
[[ $side == 甲 && ( ! -f $3 || ! -f $4 ) ]] && { echo '甲要给引擎的包和手册'; exit 1 }
pack=${3:+${3:A}}; book=${4:+${4:A}}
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
