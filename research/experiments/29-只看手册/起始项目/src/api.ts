// 服务器给的东西和它们的格式。用什么办法取，你定。时间是大概，每次不一样。

/** GET /api/notice/:track，约 250 毫秒 */
export type Notice = {
  /** 此刻有几个人在听 */
  listeners: number
}

/** GET /api/tracks/:track，约 600 毫秒 */
export type Sections = {
  /** 四行 */
  sections: { name: string; at: string }[]
}

/** GET /api/goods/:goods，约 400 毫秒 */
export type GoodsDetail = {
  description: string
}

/** GET /api/people/lin，约 800 毫秒 */
export type Feed = {
  feed: { id: number; text: string; when: string }[]
}

/** GET /api/posts/1/comments，马上到，2000 条 */
export type Comments = {
  comments: { id: number; author: string; text: string }[]
}

// 图片：/photos/:goods.png 800×600，马上到；/photos/:goods-large.png 1600×1200，约 500 毫秒。
// 不认识的歌曲、商品，接口回 404。
