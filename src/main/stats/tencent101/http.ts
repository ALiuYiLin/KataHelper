/**
 * 101 数据站的共享 HTTP 客户端与常量。
 *
 * `tencent101.ts` 里原本一个 `http` 实例被「统计榜」与「推荐出装/符文」两部分共用，
 * 拆文件时把它单独放这里，两边 import 同一个实例（行为与拆分前完全一致）。
 */
import axios from 'axios'

export const BASE = 'https://mlol.qt.qq.com/go/battle_info/odp_proxy'
/** 101 的英雄 id 是 `championId + 60000` */
export const HERO_ID_OFFSET = 60000
/** 缓存有效期：6 小时（榜单每日更新一次，6 小时足够且不会频繁打接口） */
export const CACHE_TTL_MS = 6 * 60 * 60 * 1000

export const http = axios.create({
  baseURL: BASE,
  timeout: 12000,
  headers: {
    'User-Agent':
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36',
    Referer: 'https://101.qq.com/',
    Accept: 'application/json'
  }
})
