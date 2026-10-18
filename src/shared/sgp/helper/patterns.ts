export const URL_PLACEHOLDER_SUB_ID = '{subId}'
export const KATA_HEADER_SGP_SERVER_ID = 'x-kata-sgp-server-id'
export const KATA_HEADER_TOKEN_TYPE = 'x-kata-token-type'

/**
 * 部分接口用 Transfer-Encoding: chunked 会出错
 *
 * 故用此 Header 来标记应该强制收集流并发送
 */
export const KATA_HEADER_FORCE_STREAM_COLLECT = 'x-kata-force-stream-collect'
