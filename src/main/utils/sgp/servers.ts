/**
 * SGP 的区服表：各服端点、区域别名、国服平台列表。
 *
 * 从 `main/utils/sgp.ts` 拆出来（原来 L19..226 + L332）。
 */

export interface ServerConfig {
  /** 普通端点（summoner-ledge / leagues-ledge / gsm / stats …） */
  common: string
  /** match-history-query 用的主机（国服与 common 相同） */
  matchHistory: string
  /** 少数区服要求路径里的 {subId} 与其他 id 不同（PBE1 / EUW1 / JP1） */
  regionPathParam?: string
}

function tencent(host: string): ServerConfig {
  const base = `https://${host}`
  return { common: base, matchHistory: base }
}

/** 服务器表：国服 8 个（实测 HN1 可用）+ 国际服（照 Akari 内置表整理） */
export const SERVERS: Record<string, ServerConfig> = {
  // ---- 国服（腾讯）：common 与 matchHistory 是同一台主机 ----
  TENCENT_HN1: tencent('hn1-k8s-sgp.lol.qq.com:21019'),
  TENCENT_HN10: tencent('hn10-k8s-sgp.lol.qq.com:21019'),
  TENCENT_TJ100: tencent('tj100-sgp.lol.qq.com:21019'),
  TENCENT_TJ101: tencent('tj101-sgp.lol.qq.com:21019'),
  TENCENT_NJ100: tencent('nj100-sgp.lol.qq.com:21019'),
  TENCENT_GZ100: tencent('gz100-sgp.lol.qq.com:21019'),
  TENCENT_CQ100: tencent('cq100-sgp.lol.qq.com:21019'),
  TENCENT_BGP2: tencent('bgp2-k8s-sgp.lol.qq.com:21019'),
  TENCENT_PBE: tencent('pbe-sgp.lol.qq.com:21019'),
  TENCENT_PREPBE: tencent('prepbe-sgp.lol.qq.com:21019'),
  // ---- 国际服 ----
  NA1: {
    common: 'https://na-red.lol.sgp.pvp.net',
    matchHistory: 'https://usw2-red.pp.sgp.pvp.net'
  },
  BR1: {
    common: 'https://br-red.lol.sgp.pvp.net',
    matchHistory: 'https://usw2-red.pp.sgp.pvp.net'
  },
  LA1: {
    common: 'https://lan-red.lol.sgp.pvp.net',
    matchHistory: 'https://usw2-red.pp.sgp.pvp.net'
  },
  LA2: {
    common: 'https://las-red.lol.sgp.pvp.net',
    matchHistory: 'https://usw2-red.pp.sgp.pvp.net'
  },
  PBE: {
    common: 'https://pbe-red.lol.sgp.pvp.net',
    matchHistory: 'https://usw2-red.pp.sgp.pvp.net',
    regionPathParam: 'PBE1'
  },
  EUW: {
    common: 'https://euw-red.lol.sgp.pvp.net',
    matchHistory: 'https://euc1-red.pp.sgp.pvp.net',
    regionPathParam: 'EUW1'
  },
  RU: { common: 'https://ru-red.lol.sgp.pvp.net', matchHistory: 'https://euc1-red.pp.sgp.pvp.net' },
  TR1: {
    common: 'https://tr-red.lol.sgp.pvp.net',
    matchHistory: 'https://euc1-red.pp.sgp.pvp.net'
  },
  JP: {
    common: 'https://jp-red.lol.sgp.pvp.net',
    matchHistory: 'https://apne1-red.pp.sgp.pvp.net',
    regionPathParam: 'JP1'
  },
  KR: {
    common: 'https://kr-red.lol.sgp.pvp.net',
    matchHistory: 'https://apne1-red.pp.sgp.pvp.net'
  },
  OC1: {
    common: 'https://oce-red.lol.sgp.pvp.net',
    matchHistory: 'https://apse1-red.pp.sgp.pvp.net'
  },
  TW2: {
    common: 'https://tw2-red.lol.sgp.pvp.net',
    matchHistory: 'https://apse1-red.pp.sgp.pvp.net'
  },
  SG2: {
    common: 'https://sg2-red.lol.sgp.pvp.net',
    matchHistory: 'https://apse1-red.pp.sgp.pvp.net'
  },
  PH2: {
    common: 'https://ph2-red.lol.sgp.pvp.net',
    matchHistory: 'https://apse1-red.pp.sgp.pvp.net'
  },
  VN2: {
    common: 'https://vn2-red.lol.sgp.pvp.net',
    matchHistory: 'https://apse1-red.pp.sgp.pvp.net'
  },
  TH2: {
    common: 'https://th2-red.lol.sgp.pvp.net',
    matchHistory: 'https://apse1-red.pp.sgp.pvp.net'
  }
}

const REGION_ALIASES: Record<string, string> = {
  NA: 'NA1',
  BR: 'BR1',
  TR: 'TR1',
  LAN: 'LA1',
  LAS: 'LA2',
  OCE: 'OC1',
  EUW1: 'EUW',
  JP1: 'JP'
}

/** 国服 platformId（ClientUx 里的 --rso_platform_id）→ 服务器 id 加 TENCENT_ 前缀 */
const TENCENT_PLATFORMS = ['HN1', 'HN10', 'TJ100', 'TJ101', 'NJ100', 'GZ100', 'CQ100', 'BGP2']

export function resolveServerId(raw: string): string | undefined {
  const id = (raw || '').toUpperCase()
  if (!id) return undefined
  if (SERVERS[id]) return id
  if (SERVERS[`TENCENT_${id}`]) return `TENCENT_${id}`
  if (TENCENT_PLATFORMS.includes(id)) return `TENCENT_${id}`
  const alias = REGION_ALIASES[id]
  if (alias && SERVERS[alias]) return alias
  return undefined
}

export function subIdOf(serverId: string, server: ServerConfig): string {
  if (serverId.startsWith('TENCENT_')) return serverId.slice('TENCENT_'.length)
  return server.regionPathParam ?? serverId
}

export function listSgpServers(): string[] {
  return Object.keys(SERVERS)
}
