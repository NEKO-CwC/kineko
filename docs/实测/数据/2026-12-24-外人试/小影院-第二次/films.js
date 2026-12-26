export const films = {
  lighthouse: { title: "灯塔看守人", blurb: "暴风雨夜里，一个人守着最后一盏灯。", color: "bg-sky-600" },
  orange: { title: "橘子汽水", blurb: "一个夏天，两个少年和一台旧冰柜。", color: "bg-orange-500" },
  forest: { title: "林中来信", blurb: "护林员收到了二十年前寄出的信。", color: "bg-emerald-700" },
  night: { title: "末班电车", blurb: "终点站之后，车还在往前开。", color: "bg-indigo-700" },
  paper: { title: "纸飞机", blurb: "她把没说出口的话都折了起来。", color: "bg-rose-600" },
  desert: { title: "沙上电台", blurb: "沙漠深处，有个电台每晚准时开播。", color: "bg-amber-600" },
}

const cache = new Map()

// 假装从网上取场次，600 毫秒后到
export function fetchShows(id) {
  if (!cache.has(id)) {
    cache.set(
      id,
      new Promise((resolve) =>
        setTimeout(
          () =>
            resolve([
              { time: "13:20", hall: "1 号厅", price: 38 },
              { time: "16:05", hall: "3 号厅", price: 45 },
              { time: "19:30", hall: "2 号厅", price: 52 },
              { time: "21:50", hall: "1 号厅", price: 40 },
            ]),
          600
        )
      )
    )
  }
  return cache.get(id)
}
