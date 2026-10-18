/**
 * LCU 端点探测器 —— 查某个端点到底存不存在、什么形状。
 *
 * 为什么需要它：自动化规则里「换位 / 点赞 / 发文案」三条之前标「未接入」，
 * 就是因为不知道端点是否存在、要什么 body。与其猜 URL，不如直接问客户端：
 * 1. `/swagger/v3/openapi.json`（新版）或 `/swagger/v2/swagger.json`（旧版）是**全部 REST 端点**索引
 * 2. 拿索引按关键字过滤 → 得到 method / path
 * 3. 对候选端点打一次 GET（read-only）确认真的通
 *
 * 注意：`/help` 返回的是 RCP 的 events/functions，**不带 paths**，不能当端点索引用。
 *
 * 用法（必须用 electron 跑，只有它能加载 electron 模块）：
 *   node_modules\electron\dist\electron.exe scripts\probe-lcu-endpoints.cjs honor
 *   node_modules\electron\dist\electron.exe scripts\probe-lcu-endpoints.cjs swap champ-select
 *   node_modules\electron\dist\electron.exe scripts\probe-lcu-endpoints.cjs --raw
 *   … scripts\probe-lcu-endpoints.cjs --get /lol-honor-v2/v1/ballot
 */
const { app } = require('electron')
const fs = require('fs')
const path = require('path')
const axios = require('axios')
const https = require('https')

const INSTALL = process.env.KATA_LEAGUE_PATH || 'E:\\WeGameApps\\英雄联盟'
const agent = new https.Agent({ rejectUnauthorized: false })
const argv = process.argv.slice(2)
const getIndex = argv.indexOf('--get')
const getPath = getIndex >= 0 ? argv[getIndex + 1] : ''
const keywords = argv.filter((arg, index) => {
  if (arg.startsWith('-')) return false
  if (getIndex >= 0 && index === getIndex + 1) return false
  return true
})

function readCreds() {
  const dir = path.join(INSTALL, 'LeagueClient')
  const files = fs
    .readdirSync(dir)
    .filter((file) => /_LeagueClientUx\.log$/.test(file))
    .map((file) => ({ file, mtime: fs.statSync(path.join(dir, file)).mtimeMs }))
    .sort((a, b) => b.mtime - a.mtime)
  const text = fs.readFileSync(path.join(dir, files[0].file), 'utf8')
  return {
    appPort: /--app-port=["']?(\d+)/.exec(text)[1],
    remotingAuthToken: /--remoting-auth-token=["']?([^\s"']+)/.exec(text)[1]
  }
}

app.whenReady().then(async () => {
  const creds = readCreds()
  const client = axios.create({
    baseURL: `https://127.0.0.1:${creds.appPort}`,
    auth: { username: 'riot', password: creds.remotingAuthToken },
    httpsAgent: agent,
    timeout: 15000,
    validateStatus: () => true
  })

  let spec = null
  let specUrl = ''
  for (const url of ['/swagger/v3/openapi.json', '/swagger/v2/swagger.json']) {
    const response = await client.get(url)
    if (response.status === 200 && response.data?.paths) {
      spec = response.data
      specUrl = url
      break
    }
  }

  if (argv.includes('--raw')) {
    console.log(
      JSON.stringify(
        {
          port: creds.appPort,
          specUrl: specUrl || '（没有 swagger 索引）',
          pathCount: spec ? Object.keys(spec.paths).length : 0,
          samplePaths: spec ? Object.keys(spec.paths).slice(0, 12) : []
        },
        null,
        2
      )
    )
    app.exit(0)
    return
  }

  /*
   * 安全写入探测：--replay <METHOD> <path1,path2>
   * 先 GET 拿到当前内容，再用指定方法把它原样送回去（幂等，不会改变现状），
   * 用来确定「哪个路径 + 哪个方法」才是真正的写入通道。
   */
  const replayIndex = argv.indexOf('--replay')
  if (replayIndex >= 0) {
    const method = (argv[replayIndex + 1] || 'POST').toUpperCase()
    const targets = argv[replayIndex + 2].split(',').filter(Boolean)
    const results = []
    for (const target of targets) {
      const before = await client.get(target)
      const body = before.status === 200 ? before.data : undefined
      const response = await client.request({ url: target, method, data: body })
      results.push({
        path: target,
        getStatus: before.status,
        method,
        status: response.status,
        message: String(response.data?.message ?? '').slice(0, 60),
        body: JSON.stringify(response.data ?? null).slice(0, 100)
      })
    }
    console.log(JSON.stringify({ ok: true, results }, null, 2))
    app.exit(0)
    return
  }

  // 安全写入探测：GET → PUT 同样的内容（幂等，不会改变现状），用来确认端点是否可写
  const putSameIndex = argv.indexOf('--put-same')
  if (putSameIndex >= 0) {
    const targets = argv[putSameIndex + 1].split(',').filter(Boolean)
    const results = []
    for (const target of targets) {
      const before = await client.get(target)
      if (before.status !== 200) {
        results.push({ path: target, getStatus: before.status, putStatus: null })
        continue
      }
      const put = await client.put(target, before.data)
      results.push({
        path: target,
        getStatus: 200,
        bytes: JSON.stringify(before.data).length,
        putStatus: put.status,
        putBody: JSON.stringify(put.data ?? null).slice(0, 120)
      })
    }
    console.log(JSON.stringify({ ok: true, results }, null, 2))
    app.exit(0)
    return
  }

  // 通用调用：--call <METHOD> <path> [jsonBody]，用来核对/清理（例如符文页 DELETE）
  const callIndex = argv.indexOf('--call')
  if (callIndex >= 0) {
    const method = (argv[callIndex + 1] || 'GET').toUpperCase()
    const target = argv[callIndex + 2]
    const bodyArg = argv[callIndex + 3]
    const response = await client.request({
      url: target,
      method,
      data: bodyArg ? JSON.parse(bodyArg) : undefined
    })
    console.log(
      JSON.stringify(
        { call: `${method} ${target}`, status: response.status, data: response.data ?? null },
        null,
        2
      )
    )
    app.exit(0)
    return
  }

  // 批量 POST 探候选路径：路径不存在 → 404 "Invalid URI format"；
  // 路径存在但当前无上下文 → 404 "No active delegate" / 400 其它。靠这个区分。
  const postIndex = argv.indexOf('--post')
  if (postIndex >= 0) {
    const list = argv[postIndex + 1].split(',').filter(Boolean)
    const body = '{}'
    const results = []
    for (const candidate of list) {
      const response = await client.post(candidate, JSON.parse(body))
      results.push({
        path: candidate,
        status: response.status,
        message: String(response.data?.message ?? ''),
        body: JSON.stringify(response.data ?? null).slice(0, 120)
      })
    }
    console.log(JSON.stringify({ ok: true, port: creds.appPort, results }, null, 2))
    app.exit(0)
    return
  }

  // 批量探候选路径（read-only GET）：200=存在可用，404=不存在，405=存在但方法不对
  const probeIndex = argv.indexOf('--probe')
  if (probeIndex >= 0) {
    const list = argv[probeIndex + 1].split(',').filter(Boolean)
    const results = []
    for (const candidate of list) {
      const response = await client.get(candidate)
      results.push({
        path: candidate,
        status: response.status,
        body: JSON.stringify(response.data ?? null).slice(0, 160)
      })
    }
    console.log(JSON.stringify({ ok: true, port: creds.appPort, results }, null, 2))
    app.exit(0)
    return
  }

  if (getPath) {
    const response = await client.get(getPath)
    console.log(
      JSON.stringify(
        {
          get: getPath,
          status: response.status,
          data: JSON.stringify(response.data ?? null).slice(0, 900)
        },
        null,
        2
      )
    )
    app.exit(0)
    return
  }

  if (!spec) {
    console.log(JSON.stringify({ ok: false, error: '没有 swagger 索引' }))
    app.exit(1)
    return
  }

  const matches = []
  for (const [routePath, methods] of Object.entries(spec.paths ?? {})) {
    const haystack = routePath.toLowerCase()
    if (keywords.length && !keywords.some((keyword) => haystack.includes(keyword.toLowerCase()))) {
      continue
    }
    for (const [method, op] of Object.entries(methods ?? {})) {
      matches.push({
        method: method.toUpperCase(),
        path: routePath,
        summary: String(op?.summary ?? op?.description ?? '').slice(0, 70),
        hasBody: Boolean(op?.requestBody)
      })
    }
  }

  console.log(
    JSON.stringify(
      {
        ok: true,
        port: creds.appPort,
        specUrl,
        totalPaths: Object.keys(spec.paths ?? {}).length,
        keywords,
        matchCount: matches.length,
        matches: matches.slice(0, 120)
      },
      null,
      2
    )
  )
  app.exit(0)
})

setTimeout(() => {
  console.log(JSON.stringify({ ok: false, error: '超时' }))
  app.exit(3)
}, 60000)
